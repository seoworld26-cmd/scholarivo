import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { processSequentially } from "../supabase/functions/_shared/orcidBatchService.ts";
import { enrichPublicationFromOrcid, planOrcidPublicationSync, publicationPayloadFromOrcid } from "../supabase/functions/_shared/orcidPublications.ts";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [personal, ownerFunction, batchService, runner, syncService, migration, ownerPage, repository, docs] = await Promise.all([
  read("../supabase/functions/orcid-sync/index.ts"), read("../supabase/functions/orcid-batch-sync/index.ts"),
  read("../supabase/functions/_shared/orcidBatchService.ts"), read("../supabase/functions/_shared/orcidSyncRunner.ts"),
  read("../supabase/functions/_shared/orcidSyncService.ts"), read("../supabase/migrations/202608030003_orcid_owner_batch_sync.sql"),
  read("../src/pages/owner/OwnerOrcidSync.tsx"), read("../src/lib/orcidOwnerSyncRepository.ts"),
  read("../docs/ORCID_SANDBOX_SETUP.md"),
]);
const work = (overrides = {}) => ({ id: "1", putCode: "1", title: "New work", subtitle: "", source: "Journal", workType: "journal-article", year: 2026, month: null, day: null, doi: "10.1000/new", externalIdentifiers: [], workUrl: "", contributors: [{ name: "Researcher", role: "author" }], citationFormatted: "Formatted reference", sourceVisibility: "PUBLIC", ...overrides });

test("one researcher manual sync stays JWT-owned and uses the shared server runner", () => {
  assert.match(personal, /authenticatedUser\(request\)/);
  assert.match(personal, /\.eq\("auth_user_id", user\.id\)/);
  assert.match(personal, /synchronizeConnectedOrcidProfile\(admin, profile\)/);
  assert.doesNotMatch(personal, /scholarId/);
});

test("owner can request one selected account or all connected accounts through the server", () => {
  assert.match(ownerFunction, /action === "sync_selected"/);
  assert.match(ownerFunction, /action === "sync_all"/);
  assert.match(repository, /syncOwnerOrcidAccount/);
  assert.match(repository, /syncAllOwnerOrcidAccounts/);
  assert.match(ownerPage, /Sync ORCID now/);
  assert.match(ownerPage, /Sync all connected ORCID accounts/);
});

test("owner authorization is verified server-side and non-owners are rejected", () => {
  assert.match(ownerFunction, /authenticatedUser\(request\)[\s\S]*account_role,status[\s\S]*\["platform_owner", "platform_admin"\][\s\S]*owner_authorization_required[\s\S]*runOrcidSyncBatch\(admin/);
});

test("batch processing is sequential and one failure does not stop later accounts", async () => {
  const events = [];
  const outcomes = await processSequentially([1, 2, 3], async value => {
    events.push(`start-${value}`);
    if (value === 2) throw new Error("expected");
    await Promise.resolve(); events.push(`end-${value}`); return value;
  });
  assert.deepEqual(events, ["start-1", "end-1", "start-2", "start-3", "end-3"]);
  assert.deepEqual(outcomes.map(item => item.ok), [true, false, true]);
  assert.match(batchService, /orcid_sync_batch_accounts/);
});

test("duplicate batches and accounts already synchronizing fail closed", () => {
  assert.match(migration, /pg_advisory_xact_lock/);
  assert.match(migration, /orcid_one_running_batch_idx/);
  assert.match(ownerFunction, /batch_already_running/);
  assert.match(runner, /status: "already_running"/);
  assert.match(personal, /orcid_sync_already_running/);
  assert.match(migration, /orcid_last_sync_at < now\(\) - interval '20 minutes'/);
});

test("empty batches complete safely and summaries contain every required counter", async () => {
  assert.deepEqual(await processSequentially([], async value => value), []);
  for (const field of ["accountsSelected", "accountsProcessed", "accountsUpdated", "newPublicationsAdded", "existingPublicationsMatched", "publicationsRequiringReview", "failedAccounts", "startedAt", "completedAt"]) {
    assert.match(batchService, new RegExp(field));
    assert.match(ownerPage, new RegExp(field));
  }
});

test("new and repeated works use existing idempotent matching while preserving metadata and citations", () => {
  const now = "2026-08-03T00:00:00Z";
  assert.equal(planOrcidPublicationSync("orcid", [work()], []).items[0].action, "ready");
  const existing = { id: "p1", sourceRecordId: "manual:p1", visibility: "public", publicationStatus: "published", payload: { title: "Corrected title", year: 2026, doi: "10.1000/new", citations: 17, googleScholarCitations: 17, researcherApproved: true } };
  assert.equal(planOrcidPublicationSync("orcid", [work()], [existing]).items[0].action, "matched");
  const incoming = publicationPayloadFromOrcid("orcid", work(), now);
  const enriched = enrichPublicationFromOrcid(existing.payload, incoming, "orcid", "1", now);
  assert.equal(enriched.title, "Corrected title"); assert.equal(enriched.citations, 17); assert.equal(enriched.googleScholarCitations, 17);
  assert.equal(incoming.citations, undefined); assert.equal(incoming.googleScholarCitations, undefined);
});

test("scheduled synchronization is one flagged entry point selecting only due opted-in accounts", () => {
  assert.match(ownerFunction, /action === "scheduled_due"/);
  assert.match(ownerFunction, /ORCID_DAILY_SYNC_ENABLED/);
  assert.match(ownerFunction, /automatic_sync_disabled/);
  assert.match(batchService, /mode === "due"/);
  assert.match(batchService, /\.eq\("orcid_auto_sync_enabled", true\)/);
  assert.match(batchService, /orcid_next_sync_at\.is\.null,orcid_next_sync_at\.lte/);
  assert.match(docs, /single daily Supabase Cron job/);
});

test("new status fields, source retention, and non-destructive behavior remain server-controlled", () => {
  for (const field of ["orcid_last_success_at", "orcid_sync_error", "orcid_next_sync_at", "orcid_auto_sync_enabled"]) assert.match(migration, new RegExp(field));
  assert.match(migration, /revoke update/); assert.match(migration, /enable row level security/);
  assert.match(syncService, /last_seen_at|lastSeenAt/); assert.doesNotMatch(syncService, /\.delete\(/);
});

test("owner responses and sanitized logs contain no ORCID credentials or tokens", () => {
  assert.doesNotMatch(ownerPage + repository, /SERVICE_ROLE|CLIENT_SECRET|access_token|refresh_token|Authorization/);
  assert.doesNotMatch(ownerFunction, /return json\([^\n]*(?:SERVICE_ROLE|CLIENT_SECRET|access_token|refresh_token)/);
  assert.doesNotMatch(runner + ownerFunction, /console\.error\([^\n]*(?:Authorization|access_token|refresh_token|client_secret)/i);
  assert.match(ownerFunction, /operation: "run_orcid_sync_batch"/);
  assert.match(runner, /operation: "synchronize_public_works"/);
  assert.match(batchService, /publications: _researcherOnlyPublications, \.\.\.sanitizedResult/);
  assert.match(batchService, /result: sanitizedResult/);
});
