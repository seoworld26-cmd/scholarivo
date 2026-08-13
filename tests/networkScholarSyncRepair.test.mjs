import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { resolveGoogleScholarSyncStatus } from "../src/lib/googleScholarSyncStatus.ts";
import { validateGoogleScholarProfileUrl, validateOptionalScopus } from "../src/lib/onboarding.ts";

const read = path => fs.readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const migration = read("supabase/migrations/202608080002_fix_network_and_scholarsync.sql");
const sessionFunction = read("supabase/functions/scholarsync-session/index.ts");
const submitFunction = read("supabase/functions/scholarsync-submit/index.ts");
const shared = read("supabase/functions/_shared/scholarSync.ts");
const context = read("src/context/ScholarDataContext.tsx");
const publicRepository = read("src/lib/supabaseScholarRepository.ts");
const gateway = read("src/lib/scholarNetworkGateway.ts");
const receiver = read("extension/scholarivo-synclens/app_receiver.js");
const citationSync = read("src/pages/admin/AdminCitationSync.tsx");

test("Network repair includes the viewer and scholars with sparse profiles or zero metrics", () => {
  assert.match(migration, /replace\(v_definition, E'\\n      and p\.id <> v_viewer', ''\)/);
  assert.match(migration, /cardinality\(ns\.research_interests\) > 0/);
  assert.match(migration, /nullif\(trim\(p\.designation\)/);
  assert.match(migration, /public_enabled and network_visible only/);
  assert.doesNotMatch(migration, /allow_public_search[^\n]*where|allow_search_engine_indexing[^\n]*where/);
  assert.match(gateway, /if \(repositoryMode === "local-development"\) return queryLocalDirectory\(input\)/);
  assert.match(gateway, /client\.rpc\("search_scholar_network"/);
});

test("Network keeps public and network flags authoritative and metrics optional", () => {
  assert.match(migration, /No scholar\/profile\/content row is removed/);
  assert.doesNotMatch(migration, /delete from|drop table|disable row level security/i);
  assert.match(migration, /empty metrics, public search and indexing settings do not affect Network membership/);
});

test("Google Scholar validator accepts profiles, extracts IDs, rejects general/search URLs, and Scopus stays optional", () => {
  const valid = validateGoogleScholarProfileUrl("https://scholar.google.com/citations?hl=en&user=AbCd_123");
  assert.equal(valid.valid, true);
  assert.equal(valid.valid && valid.identity.userId, "AbCd_123");
  assert.equal(validateGoogleScholarProfileUrl("https://scholar.google.com/").valid, false);
  assert.equal(validateGoogleScholarProfileUrl("https://scholar.google.com/scholar?q=test").valid, false);
  assert.deepEqual(validateOptionalScopus(""), { valid: true, normalizedValue: "" });
});

test("ScholarSync session is random, hashed, expiring, one-time, and bound to canonical identity", () => {
  assert.match(shared, /crypto\.getRandomValues/);
  assert.match(shared, /SHA-256/);
  assert.match(sessionFunction, /authenticatedUser\(request\)/);
  assert.match(sessionFunction, /eq\("auth_user_id", user\.id\)/);
  assert.match(sessionFunction, /scholar_research_identities[\s\S]*google_scholar/);
  assert.match(migration, /status <> 'pending'[\s\S]*expires_at <= now\(\)[\s\S]*challenge_hash <> p_challenge_hash/);
  assert.match(migration, /status = 'consumed'/);
  assert.match(migration, /v_session\.scholar_id <> p_scholar_id/);
  assert.match(migration, /v_identity\.external_id <> p_google_scholar_user_id/);
});

test("payload-supplied scholar IDs cannot select the persistence target", () => {
  assert.match(submitFunction, /authenticatedUser\(request\)/);
  assert.match(submitFunction, /eq\("auth_user_id", user\.id\)/);
  assert.match(submitFunction, /p_scholar_id: profile\.id/);
  assert.doesNotMatch(submitFunction, /body\.(scholarId|userId)/);
  assert.match(migration, /grant execute[\s\S]*to service_role/);
  assert.match(migration, /revoke all[\s\S]*from public, anon, authenticated/);
});

test("successful metrics persist canonically, survive reload, and default zero payloads cannot reset them", () => {
  assert.match(migration, /insert into public\.scholar_metric_summaries/);
  assert.match(migration, /greatest\(coalesce\(public\.scholar_metric_summaries\.citation_count, 0\), excluded\.citation_count\)/);
  assert.match(context, /hasCanonicalGoogleScholarSync[\s\S]*googleScholarTotalCitations/);
  assert.match(context, /google_scholar_last_synced_at/);
  assert.match(publicRepository, /lastGoogleScholarSyncAt: metrics\.google_scholar_last_synced_at/);
  assert.match(migration, /mark_google_scholar_identity_ready/);
  assert.doesNotMatch(submitFunction, /google_scholar_sync_status: "error"/);
  assert.match(submitFunction, /consume_scholarsync_publication_session/);
});

test("extension uses the authenticated handshake and never places citation payloads in page storage", () => {
  assert.match(receiver, /SCHOLARIVO_SYNCLENS_SESSION_REQUEST/);
  assert.match(receiver, /SCHOLARIVO_SYNCLENS_SESSION_READY/);
  assert.match(citationSync, /createScholarSyncSession/);
  assert.match(citationSync, /submitScholarSyncPayload/);
  assert.doesNotMatch(receiver, /window\.localStorage|sessionStorage/);
  assert.doesNotMatch(citationSync, /scholarivo_pending_synclens_import/);
});

test("metrics UI never claims a successful sync without canonical success metadata", () => {
  assert.equal(resolveGoogleScholarSyncStatus({}).state, "not-connected");
  assert.equal(resolveGoogleScholarSyncStatus({ profileUrl: "https://scholar.google.com/citations?user=AbCd_123" }).state, "ready");
  assert.equal(resolveGoogleScholarSyncStatus({ profileUrl: "x", status: "error" }).state, "error");
  assert.equal(resolveGoogleScholarSyncStatus({ profileUrl: "x", status: "synced", lastSyncedAt: "2026-08-08T00:00:00Z" }).state, "synced");
  assert.doesNotMatch(resolveGoogleScholarSyncStatus({ profileUrl: "x" }).message, /Last synced/);
});
