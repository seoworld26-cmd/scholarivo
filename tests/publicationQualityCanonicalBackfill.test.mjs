import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const read = path => fs.readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const migration = read("supabase/migrations/202608130001_add_canonical_publication_quality_backfill.sql");
const repairMigration = read("supabase/migrations/202608130003_fix_scholar_publication_numbering_quality.sql");
const repository = read("src/lib/publicationQualityBackfillRepository.ts");
const resolver = read("src/lib/journalQualityResolver.ts");
const ownerReview = read("src/pages/owner/OwnerJournalMatchReview.tsx");

test("pre-existing ScholarSync publications have an owner-authorized canonical backfill", () => {
  assert.match(migration, /backfill_owner_scholar_publication_quality/);
  assert.match(migration, /account_role='platform_owner'/);
  assert.match(migration, /content_type='publication'/);
  assert.match(repository, /publishVerifiedBrowserJournalRegistry/);
});

test("registry and match persistence are idempotent and never create publication records", () => {
  assert.match(migration, /on conflict \(id\) do update/);
  assert.match(migration, /on conflict\(publication_record_id\) do update/);
  const backfill = migration.slice(migration.indexOf("backfill_owner_scholar_publication_quality"));
  assert.doesNotMatch(backfill, /insert into public\.scholar_content_records|delete from|truncate/);
});

test("matching is deterministic and unmatched journals remain unidentified", () => {
  assert.match(migration, /exact_issn[\s\S]*approved_alias[\s\S]*normalized_exact_title/);
  assert.match(migration, /v_candidates=1/);
  assert.match(migration, /NO REGISTRY MATCH/);
  assert.doesNotMatch(migration, /similarity\(|levenshtein|word_similarity/);
});

test("publication-year SJR precedes an explicitly labelled Current fallback", () => {
  assert.match(migration, /editionYear'\)::integer=v_year/);
  assert.match(migration, /MATCHED CURRENT FALLBACK/);
  assert.match(resolver, /currentFallback[\s\S]*Current/);
});

test("backfill preserves citations, visibility, status and ScholarSync history", () => {
  const update = migration.slice(migration.indexOf("update public.scholar_content_records set payload"));
  assert.doesNotMatch(update, /citation_count\s*=|visibility\s*=|publication_status\s*=|google_scholar_last_synced_at\s*=|google_scholar_next_sync_at\s*=/i);
});

test("admin and public resolvers consume the same persisted canonical journalQuality projection", () => {
  assert.match(migration, /'journalQuality',jsonb_build_object/);
  assert.match(resolver, /publication\?\.journalQuality/);
  assert.match(resolver, /persistedQuality\?\.quartile/);
});

test("automatic unresolved matches enter a durable owner queue without fabricated quality", () => {
  assert.match(repairMigration, /list_owner_unresolved_publication_quality/);
  assert.match(repairMigration, /journalMatchStatus'='unresolved'/);
  assert.match(repository, /listUnresolvedPublicationQuality/);
  assert.match(ownerReview, /Canonical unresolved queue/);
});
