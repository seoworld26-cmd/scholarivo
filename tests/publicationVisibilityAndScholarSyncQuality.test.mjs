import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const read = path => fs.readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const context = read("src/context/ScholarDataContext.tsx");
const admin = read("src/pages/admin/AdminPublications.tsx");
const repository = read("src/lib/supabaseScholarRepository.ts");
const publicSelectors = read("src/lib/publicPublicationSelectors.ts");
const resolver = read("src/lib/journalQualityResolver.ts");
const syncMigration = read("supabase/migrations/202608100001_fix_scholarsync_publication_transaction.sql");

test("owner hydration retains canonical publication visibility while public selectors exclude hidden records", () => {
  assert.match(context, /select\("id,content_type,visibility,publication_status,payload"\)/);
  assert.match(context, /canonicalRecordId: row\.id/);
  assert.match(publicSelectors, /isHiddenPublication[\s\S]*showOnHomepage === false/);
  assert.match(publicSelectors, /getPubliclyVisiblePublications[\s\S]*getPublicPublicationExclusionReason/);
});

test("Hide and Show persist canonical row visibility and publication status under scholar ownership", () => {
  assert.match(admin, /setOwnPublicationPublicVisibility/);
  assert.match(repository, /from\("scholar_content_records"\)\.update/);
  assert.match(repository, /publication_status: makePublic \? "published" : "draft"/);
  assert.match(repository, /\.eq\("id", canonicalRecordId\)\.eq\("scholar_id", scholarId\)/);
  assert.doesNotMatch(repository, /localStorage|sessionStorage/);
});

test("published state reverses hidden state and is reconstructed from Supabase after reload", () => {
  assert.match(context, /showOnHomepage: row\.visibility === "public" && row\.publication_status === "published"/);
  assert.match(repository, /showOnHomepage: result\.data\.visibility === "public" && result\.data\.publication_status === "published"/);
});

test("ScholarSync persists source text and DOI for the canonical journal quality pipeline", () => {
  assert.match(syncMigration, /'journal', coalesce\(v_item->>'sourceTitle', ''\)/);
  assert.match(syncMigration, /'sourceTitle', coalesce\(v_item->>'sourceTitle', ''\)/);
  assert.match(syncMigration, /'doi', coalesce\(v_doi, ''\)/);
});

test("quality matching prefers canonical IDs and exact identifiers before an unambiguous normalized journal title", () => {
  assert.match(resolver, /byId\.get\(canonicalSourceId\)[\s\S]*identifierMatches\.length === 1[\s\S]*byTitle\.get\(journalTitle\)/);
  assert.match(resolver, /new Set\(candidates\.map\(item => item\.id\)\)\.size === 1/);
  assert.match(resolver, /publication\.journal \|\| publication\.sourceTitle/);
  assert.doesNotMatch(resolver, /International Journal of Banking and Finance|Rabia Bashir/);
});
