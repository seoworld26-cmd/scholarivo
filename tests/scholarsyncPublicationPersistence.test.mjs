import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { normalizeScholarDoi, normalizeScholarPublicationType, normalizeScholarSyncPublications } from "../supabase/functions/_shared/scholarSync.ts";

const read = path => fs.readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const migration = read("supabase/migrations/202608100001_fix_scholarsync_publication_transaction.sql");
const qualityRepairMigration = read("supabase/migrations/202608130003_fix_scholar_publication_numbering_quality.sql");
const submit = read("supabase/functions/scholarsync-submit/index.ts");
const session = read("supabase/functions/scholarsync-session/index.ts");
const repository = read("src/lib/scholarSyncRepository.ts");
const citationSync = read("src/pages/admin/AdminCitationSync.tsx");
const context = read("src/context/ScholarDataContext.tsx");
const publicRepository = read("src/lib/supabaseScholarRepository.ts");

const scholarAPublications = Array.from({ length: 15 }, (_, index) => ({
  title: `Scholar A publication ${index + 1}`,
  authors: "Scholar A, Coauthor",
  sourceTitle: "Journal of Finance",
  year: 2026 - index,
  googleScholarCitations: [50, 30, 20, 15, 10, 8, 6, 5, 4, 3, 2, 1, 0, 0, 0][index],
  googleScholarUrl: `https://scholar.google.com/citations?view_op=view_citation&citation_for_view=Scholar-A:${index}`,
}));

test("15-publication SyncLens payload is bounded and preserved for canonical persistence", () => {
  const normalized = normalizeScholarSyncPublications(scholarAPublications);
  assert.equal(normalized?.length, 15);
  assert.equal(normalized?.reduce((sum, item) => sum + item.citations, 0), 154);
  assert.match(submit, /p_publications: publications/);
  assert.match(migration, /for v_item in select value from jsonb_array_elements\(p_publications\)/);
  assert.match(migration, /insert into public\.scholar_content_records/);
});

test("ScholarSync preserves deterministic publication type through canonical persistence", () => {
  const normalized = normalizeScholarSyncPublications([
    { ...scholarAPublications[0], publicationType: "Review" },
    { ...scholarAPublications[1], googleScholarUrl: "https://scholar.google.com/citations?view_op=view_citation&citation_for_view=Scholar-A:type2", documentType: "Book Chapter" },
  ]);
  assert.deepEqual(normalized?.map(item => item.publicationType), ["Journal Article", "Book Chapter"]);
  assert.equal(normalizeScholarPublicationType("Conference Proceeding"), "Conference Paper");
  assert.match(qualityRepairMigration, /'publicationType', v_publication_type/);
  assert.match(qualityRepairMigration, /normalize_canonical_publication_type/);
});

test("automatic quality enrichment excludes explicit non-journal publication types", () => {
  const automaticMigration = read("supabase/migrations/202608130002_centralize_new_scholar_defaults.sql");
  assert.match(automaticMigration, /v_raw_type is not null and v_type not in \('Journal Article','Other'\)/);
  assert.match(automaticMigration, /'status','NOT APPLICABLE'/);
  assert.ok(automaticMigration.indexOf("normalized_title=v_normalized") < automaticMigration.indexOf("v_normalized=any(normalized_aliases)"));
});

test("aggregate metrics and publication writes share the same atomic RPC", () => {
  const submissionRpc = migration.slice(
    migration.indexOf("create or replace function public.consume_scholarsync_publication_session"),
    migration.indexOf("create or replace function public.publish_own_scholarsync_drafts"),
  );
  const publicationWrite = submissionRpc.indexOf("insert into public.scholar_content_records");
  const metricWrite = submissionRpc.lastIndexOf("insert into public.scholar_metric_summaries");
  const consume = submissionRpc.indexOf("status = 'consumed'", metricWrite);
  assert.ok(publicationWrite > 0 && metricWrite > publicationWrite && consume > metricWrite);
  assert.match(migration, /citation_count, h_index, i10_index/);
  assert.match(migration, /google_scholar_last_synced_at, google_scholar_next_sync_at/);
  assert.doesNotMatch(submit, /from\("scholar_metric_summaries"\)\.upsert/);
});

test("unmatched and ambiguous publications create durable owner-scoped Review Matches", () => {
  assert.match(migration, /create table if not exists public\.scholarsync_publication_reviews/);
  assert.match(migration, /review_reason in \('new_publication','possible_match','ambiguous_match'\)/);
  assert.match(migration, /scholarsync_reviews_owner_select[\s\S]*private\.current_scholar_id/);
  assert.match(repository, /from\("scholarsync_publication_reviews"\)[\s\S]*eq\("status", "pending"\)/);
  assert.doesNotMatch(repository, /matched:scholar_content_records/);
  assert.match(citationSync, /setParsedRecords\(result\.reviewMatches\)/);
});

test("new Google Scholar publications remain canonical private drafts until owner approval", () => {
  assert.match(migration, /p_scholar_id, 'publication', v_source_record_id, 'private', 'draft'/);
  assert.match(migration, /create or replace function public\.publish_own_scholarsync_drafts/);
  assert.match(migration, /v_scholar_id uuid := private\.current_scholar_id\(\)/);
  assert.match(migration, /r\.review_reason = 'new_publication'/);
  assert.match(migration, /visibility = 'public', publication_status = 'published'/);
  assert.match(migration, /publication_count = excluded\.publication_count/);
  assert.match(repository, /publishOwnScholarSyncDrafts/);
  assert.match(citationSync, /Select All New/);
  assert.match(citationSync, /Publish Selected/);
});

test("repeat sync is idempotent and cannot blindly duplicate canonical publications or reviews", () => {
  assert.match(migration, /unique \(scholar_id, google_scholar_user_id, source_key\)/);
  assert.match(migration, /v_source_record_id := 'google-scholar:'[\s\S]*md5\(v_source_key\)/);
  assert.match(migration, /on conflict \(scholar_id, google_scholar_user_id, source_key\) do update/);
  assert.match(migration, /pg_advisory_xact_lock\(hashtext\(p_scholar_id::text\)\)/);
});

test("DOI matching precedes conservative normalized-title and year matching", () => {
  assert.equal(normalizeScholarDoi("https://doi.org/10.1000/Example.DOI."), "10.1000/example.doi");
  const normalized = normalizeScholarSyncPublications([{ ...scholarAPublications[0], doi: "DOI: 10.1000/SCHOLAR-A.1" }]);
  assert.equal(normalized?.[0].doi, "10.1000/scholar-a.1");
  const doiMatch = migration.indexOf("private.scholarsync_normalize_doi(c.payload->>'doi') = v_doi");
  const titleYearMatch = migration.indexOf("private.scholarsync_normalize_title(c.payload->>'title') = v_normalized_title");
  assert.ok(doiMatch > 0 && titleYearMatch > doiMatch);
});

test("another scholar cannot select the ScholarSync publication owner", () => {
  assert.match(submit, /eq\("auth_user_id", user\.id\)/);
  assert.match(submit, /p_scholar_id: profile\.id/);
  assert.doesNotMatch(submit, /body\.(scholarId|userId)/);
  assert.match(migration, /v_session\.scholar_id <> p_scholar_id/);
  assert.match(migration, /v_identity\.external_id <> p_google_scholar_user_id/);
});

test("partial publication persistence cannot commit success timestamp or cooldown", () => {
  assert.match(migration, /then raise exception 'invalid_scholarsync_publication'/);
  assert.match(migration, /insert into public\.scholar_metric_summaries[\s\S]*update public\.scholarsync_sessions set status = 'consumed'/);
  assert.doesNotMatch(submit, /google_scholar_sync_status: "error"/);
  assert.match(submit, /return json\(\{ error: "scholarsync_rejected" \}, 409\)/);
});

test("successful complete sync activates the canonical three-day cooldown", () => {
  assert.match(migration, /google_scholar_next_sync_at = excluded\.google_scholar_next_sync_at/);
  assert.match(migration, /v_next_sync_at := case when v_cooldown_enabled and v_cooldown_hours > 0/);
  assert.match(migration, /make_interval\(hours => v_cooldown_hours\)/);
  assert.match(session, /google_scholar_next_sync_at/);
  assert.match(session, /scholarsync_cooldown_active/);
});

test("localhost cooldown bypass is explicit, server-side, and still authenticated", () => {
  assert.match(session, /authenticatedUser\(request\)/);
  assert.match(session, /SCHOLARSYNC_DEV_COOLDOWN_BYPASS/);
  assert.match(session, /hostname === "localhost"/);
  assert.match(session, /configuredBypass && localApplication/);
  assert.match(session, /body\?\.action === "status" \? "status" : "create"/);
  assert.doesNotMatch(session, /body\.(bypass|scholarId|userId)/);
});

test("admin and public pages reload publications and metrics from canonical Supabase rows", () => {
  assert.match(context, /from\("scholar_content_records"\)[\s\S]*content_type === "publication"/);
  assert.match(context, /google_scholar_last_synced_at/);
  assert.match(publicRepository, /googleScholarTotalCitations: metrics\.citation_count/);
  assert.match(publicRepository, /publications: backfillPublicationSequenceNumbers\(array\(content\.publication\)/);
  assert.match(citationSync, /setPubs\(result\.publications\)/);
});

test("existing publications remain compatible and receive only Google Scholar source/citation enrichment", () => {
  assert.match(migration, /private\.scholarsync_normalize_title\(c\.payload->>'title'\) = v_normalized_title/);
  assert.match(migration, /googleScholarCitations/);
  assert.match(migration, /googleScholarSources/);
  assert.match(migration, /'doi', coalesce\(nullif\(v_record_payload->>'doi', ''\), v_doi, ''\)/);
  assert.match(migration, /'authors', coalesce\(nullif\(v_record_payload->>'authors', ''\)/);
  assert.match(migration, /v_record_payload \|\| jsonb_build_object/);
  assert.doesNotMatch(migration, /delete from public\.scholar_content_records|truncate|drop table/i);
});

test("diagnostics log counts and canonical IDs without tokens or complete payloads", () => {
  assert.match(submit, /publicationCount: publications\.length/);
  assert.match(submit, /googleScholarUserId: externalId/);
  assert.doesNotMatch(submit, /console\.(info|log)\([^\n]*payload|authorization|access_token|service.role/i);
});
