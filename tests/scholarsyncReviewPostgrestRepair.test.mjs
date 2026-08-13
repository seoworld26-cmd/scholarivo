import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const read = path => fs.readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const repository = read("src/lib/scholarSyncRepository.ts");
const migration = read("supabase/migrations/202608100001_fix_scholarsync_publication_transaction.sql");
const citationSync = read("src/pages/admin/AdminCitationSync.tsx");
const session = read("supabase/functions/scholarsync-session/index.ts");

test("review loading does not issue the invalid PostgREST embedded relationship", () => {
  assert.doesNotMatch(repository, /matched:scholar_content_records|scholarsync_publication_reviews_matched_publication_record_id_fkey/);
  assert.match(repository, /from\("scholarsync_publication_reviews"\)[\s\S]*select\("id,incoming_payload,review_reason,publication_record_id,matched_publication_record_id"\)/);
});

test("canonical review-to-content relationships exist and related rows load separately", () => {
  assert.match(migration, /publication_record_id uuid references public\.scholar_content_records\(id\)/);
  assert.match(migration, /matched_publication_record_id uuid references public\.scholar_content_records\(id\)/);
  assert.match(repository, /from\("scholar_content_records"\)\.select\("id,payload"\)\.in\("id", matchedIds\)/);
  assert.match(repository, /matchedPayloads = new Map/);
});

test("Review Matches supports zero rows and multiple canonical matches", () => {
  assert.match(repository, /const matchedIds = \[\.\.\.new Set/);
  assert.match(repository, /if \(matchedIds\.length > 0\)/);
  assert.match(repository, /return \(data \|\| \[\]\)\.map/);
});

test("review loading cannot mutate existing citation metrics or publications", () => {
  const loader = repository.slice(repository.indexOf("export async function loadScholarSyncReviewMatches"), repository.indexOf("export async function rejectScholarSyncReview"));
  assert.doesNotMatch(loader, /\.update\(|\.upsert\(|\.insert\(|\.delete\(/);
  assert.doesNotMatch(loader, /scholar_metric_summaries|citation_count|h_index|i10_index/);
});

test("owner unlock remains eligible despite historical last successful sync", () => {
  const next = citationSync.slice(citationSync.indexOf("const getGSNextSyncAvailable"), citationSync.indexOf("const getGSSyncLockStatus"));
  assert.match(next, /scholarSyncEligibility\?\.nextSyncAt \|\| ""/);
  assert.doesNotMatch(next, /lastGoogleScholarSyncAt|getGSLastSync|setDate|3/);
  assert.match(citationSync, /loadScholarSyncEligibility\(\)/);
  assert.match(session, /action === "status"/);
  assert.match(session, /eligible: !cooldownActive/);
  assert.match(session, /nextSyncAt: cooldownActive \? nextSyncAt : null/);
});
