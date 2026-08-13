import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { normalizeOrcidRecord, randomState, sha256 } from "../supabase/functions/_shared/orcid.ts";
import { consumeOrcidState, createOrcidState } from "../supabase/functions/_shared/orcidState.ts";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const fixture = JSON.parse(await read("./fixtures/orcid-full.json"));
const [page, repository, migration, stateFixMigration, authorize, callback, disconnect, docs] = await Promise.all([
  read("../src/pages/onboarding/ScholarOnboardingPage.tsx"), read("../src/lib/supabaseOnboardingRepository.ts"),
  read("../supabase/migrations/202608020001_sprint_9b_orcid_onboarding.sql"), read("../supabase/migrations/202608030001_fix_orcid_state_creation.sql"), read("../supabase/functions/orcid-authorize/index.ts"),
  read("../supabase/functions/orcid-callback/index.ts"), read("../supabase/functions/orcid-disconnect/index.ts"), read("../docs/ORCID_SANDBOX_SETUP.md"),
]);

test("state is cryptographically random, hashed, expiring, one-time, and owner-associated", async () => {
  const first = randomState(); const second = randomState();
  assert.notEqual(first, second); assert.equal(first.length >= 43, true); assert.notEqual(await sha256(first), first);
  assert.match(authorize, /crypto|randomState/); assert.match(authorize, /authUserId: user\.id/); assert.match(authorize, /10 \* 60_000/);
  assert.match(stateFixMigration, /state\.used_at is null/); assert.match(stateFixMigration, /state\.expires_at > now\(\)/); assert.match(callback, /eq\("auth_user_id", stateRow\.auth_user_id\)/);
});

test("authorized state creation succeeds through the narrow service-role RPC", async () => {
  const calls = [];
  const client = { rpc: async (name, parameters) => { calls.push({ name, parameters }); return { data: null, error: null }; } };
  const created = await createOrcidState(client, { stateHash: "a".repeat(64), scholarId: "scholar", authUserId: "user", expiresAt: "2026-08-03T01:10:00Z" });
  assert.equal(created, true); assert.equal(calls.length, 1); assert.equal(calls[0].name, "create_orcid_oauth_state");
  assert.match(stateFixMigration, /grant execute on function public\.create_orcid_oauth_state[\s\S]*to service_role/);
  assert.match(stateFixMigration, /revoke all on function public\.create_orcid_oauth_state[\s\S]*from public, anon, authenticated/);
  assert.doesNotMatch(`${authorize}\n${callback}`, /\.schema\("private"\)/);
  assert.match(stateFixMigration, /insert into private\.orcid_oauth_states/);
});

test("database state creation failure is generic to the browser and diagnostic logs are sanitized", async () => {
  const stateHash = "b".repeat(64); const logs = [];
  const client = { rpc: async () => ({ data: null, error: { code: "PGRST106", message: "schema rejected", details: `state_hash=${stateHash}`, hint: "Use an exposed RPC" } }) };
  const created = await createOrcidState(client, { stateHash, scholarId: "scholar", authUserId: "user", expiresAt: "2026-08-03T01:10:00Z" }, (event, fields) => logs.push({ event, fields }));
  assert.equal(created, false); assert.equal(logs.length, 1); assert.doesNotMatch(JSON.stringify(logs), new RegExp(stateHash));
  assert.match(authorize, /if \(!created\) return json\(\{ error: "state_creation_failed" \}, 503\)/);
});

test("unauthorized requests cannot reach privileged state creation", () => {
  const authCheck = authorize.indexOf("authenticatedUser(request)");
  const rejection = authorize.indexOf('if (!user) return json({ error: "authentication_required" }, 401)');
  const adminCreation = authorize.indexOf("serviceClient()");
  assert.ok(authCheck >= 0 && rejection > authCheck && adminCreation > rejection);
  assert.doesNotMatch(docs, /deploy orcid-authorize --no-verify-jwt/);
});

test("expired and replayed state cannot be consumed twice", async () => {
  const calls = [];
  const client = { rpc: async (name) => { calls.push(name); return { data: [], error: null }; } };
  assert.equal(await consumeOrcidState(client, "c".repeat(64)), null);
  assert.deepEqual(calls, ["consume_orcid_oauth_state"]);
  assert.match(stateFixMigration, /set used_at = now\(\)[\s\S]*used_at is null[\s\S]*expires_at > now\(\)/);
  assert.match(migration, /state_hash text not null unique/);
});

test("full public ORCID record keeps all works for sync while the UI limits its preview", () => {
  const profile = normalizeOrcidRecord("0000-0002-1825-0097", fixture, "2026-08-02T00:00:00Z");
  assert.equal(profile.fullName, "Dr Aisha Rahman"); assert.equal(profile.affiliation, "Universiti Malaya");
  assert.equal(profile.country, "MY"); assert.deepEqual(profile.researchAreas, ["Machine learning", "Research integrity"]);
  assert.equal(profile.works.length, 3); assert.equal(profile.works[0].title, "Recent work"); assert.equal(profile.works[0].putCode, "2"); assert.equal(profile.works[0].doi, "10.1/recent");
  assert.match(page, /works\.slice\(0, 2\)/);
});

test("partially public records normalize without failing", () => {
  const base = { person: { name: { "given-names": { value: "Lin" } } }, "activities-summary": {} };
  const profile = normalizeOrcidRecord("0000-0002-1825-0097", base);
  assert.equal(profile.affiliation, ""); assert.deepEqual(profile.researchAreas, []); assert.deepEqual(profile.works, []);
  assert.match(page, /Affiliation not identified/); assert.match(page, /Research areas not identified/); assert.match(page, /No public publications were found/);
});

test("callback and disconnect handle duplicate, cancellation, replay, and protected confirmation", () => {
  assert.match(callback, /access_denied/); assert.match(callback, /appRedirect\("duplicate"\)/); assert.match(page, /already connected to another Scholarivo account/);
  assert.match(disconnect, /neq\("onboarding_status", "completed"\)/); assert.match(disconnect, /is\("imported_profile_confirmed_at", null\)/);
  assert.match(repository, /disconnectPendingOrcid/); assert.match(page, /Cancel connection/);
});

test("review is editable, ORCID is read-only, works removable, and completion is controlled", () => {
  assert.match(page, /id="review-name"/); assert.match(page, /id="review-affiliation"/); assert.match(page, /id="review-areas"/);
  assert.match(page, /id="review-orcid"[\s\S]*readOnly/); assert.match(page, /Remove \$\{work\.title\} from preview/);
  assert.match(page, /Confirm and continue/); assert.match(repository, /complete_own_onboarding_after_verified_identity/);
  assert.match(migration, /imported_profile_confirmed_at is not null/); assert.match(migration, /auth_user_id = \(select auth\.uid\(\)\)/);
});

test("required Google Scholar, optional Scopus, routing resilience, and accessible controls are present", () => {
  assert.match(page, /Google Scholar Profile URL/); assert.match(page, /Scopus Author ID or author-profile URL \(Optional\)/);
  assert.match(page, /Add a valid Google Scholar profile URL to continue\./);
  assert.match(page, /aria-invalid=\{Boolean\(googleScholarError\)\}/);
  assert.match(page, /loadOnboardingReview/); assert.match(page, /min-h-11/); assert.match(page, /overflow-x-hidden/); assert.match(page, /aria-live="polite"/);
  assert.match(page, /aria-label="Onboarding progress"/); assert.match(page, /Complete Profile and Bio/); assert.match(page, /Add or Import Publications/);
  assert.match(docs, /no ORCID requests/); assert.doesNotMatch(`${page}\n${repository}`, /ORCID_CLIENT_SECRET|access_token|localStorage|sessionStorage/);
});
