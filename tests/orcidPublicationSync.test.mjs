import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { normalizeOrcidWorks } from "../supabase/functions/_shared/orcid.ts";
import { enrichPublicationFromOrcid, findOrcidMetadataConflicts, planOrcidPublicationSync, publicationMetadataSource, publicationNeedsOrcidUpdate, publicationPayloadFromOrcid, PUBLICATION_METADATA_SOURCE_PRIORITY } from "../supabase/functions/_shared/orcidPublications.ts";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [syncFunction, syncService, migration, onboarding, admin] = await Promise.all([
  read("../supabase/functions/orcid-sync/index.ts"), read("../supabase/functions/_shared/orcidSyncService.ts"),
  read("../supabase/migrations/202608030002_orcid_publication_sync.sql"), read("../src/pages/onboarding/ScholarOnboardingPage.tsx"),
  read("../src/pages/admin/AdminPublications.tsx"),
]);
const work = (overrides = {}) => ({ id: "1", putCode: "1", title: "Public article", subtitle: "", source: "Journal", workType: "journal-article", year: 2026, month: 7, day: 2, doi: "10.1000/Test", externalIdentifiers: [{ type: "doi", value: "10.1000/Test", url: "https://doi.org/10.1000/Test" }], workUrl: "https://example.test/work", contributors: [{ name: "A. Researcher", role: "author" }], citationFormatted: "Researcher (2026). Public article.", sourceVisibility: "PUBLIC", ...overrides });
const existing = (payload, id = "record-1") => ({ id, sourceRecordId: `manual:${id}`, payload, visibility: "public", publicationStatus: "published" });

test("ORCID parser retains all public works and full mapped metadata", () => {
  const records = normalizeOrcidWorks({ group: [{ ...work(), "put-code": "1", title: { title: { value: "One" }, subtitle: { value: "Sub" } }, "journal-title": { value: "J" }, type: "journal-article", "publication-date": { year: { value: "2026" }, month: { value: "7" }, day: { value: "2" } }, "external-ids": { "external-id": [{ "external-id-type": "doi", "external-id-value": "10.1/a", "external-id-url": { value: "https://doi.org/10.1/a" } }] }, visibility: "PUBLIC", url: { value: "https://example.test/1" }, citation: { "citation-value": "Citation text" }, contributors: { contributor: [{ "credit-name": { value: "Author One" }, "contributor-attributes": { "contributor-role": "author" } }] } }, { "put-code": "2", title: { title: { value: "Two" } }, visibility: "PUBLIC" }, { "put-code": "3", title: { title: { value: "Private" } }, visibility: "PRIVATE" }] });
  assert.equal(records.length, 2); assert.equal(records[0].subtitle, "Sub"); assert.equal(records[0].month, 7); assert.equal(records[0].day, 2);
  assert.equal(records[0].externalIdentifiers[0].url, "https://doi.org/10.1/a"); assert.equal(records[0].contributors[0].name, "Author One"); assert.equal(records[0].citationFormatted, "Citation text");
});

test("deduplication follows DOI, put-code, title-year, and title-first-author order", () => {
  const orcidId = "0000-0002-1825-0097";
  assert.equal(planOrcidPublicationSync(orcidId, [work()], [existing({ doi: "https://doi.org/10.1000/test" })]).items[0].matchedBy, "doi");
  assert.equal(planOrcidPublicationSync(orcidId, [work({ doi: "" })], [existing({ orcidSources: [{ orcidId, putCode: "1" }] })]).items[0].matchedBy, "orcid_put_code");
  assert.equal(planOrcidPublicationSync(orcidId, [work({ doi: "", putCode: "9" })], [existing({ title: "PUBLIC ARTICLE", year: 2026 })]).items[0].matchedBy, "title_year");
  assert.equal(planOrcidPublicationSync(orcidId, [work({ doi: "", putCode: "9", year: null })], [existing({ title: "Public Article", authors: "A. Researcher, B. Author" })]).items[0].matchedBy, "title_first_author");
});

test("ambiguous duplicate DOI requires review and DOI-less novel work remains importable", () => {
  const duplicates = [existing({ doi: "10.1000/test" }, "a"), existing({ doi: "10.1000/test" }, "b")];
  assert.equal(planOrcidPublicationSync("orcid", [work()], duplicates).items[0].action, "review");
  assert.equal(planOrcidPublicationSync("orcid", [work({ doi: "", putCode: "2" })], []).items[0].action, "ready");
});

test("manual metadata and ScholarSync citations survive enrichment and repeat sync is idempotent", () => {
  const now = "2026-08-03T00:00:00Z"; const incoming = publicationPayloadFromOrcid("orcid", work(), now);
  const manual = { id: "manual", title: "Researcher corrected title", journal: "Corrected Journal", doi: "10.1000/test", googleScholarCitations: 42, scopusCitations: 12, citations: 42, citationSnapshots: [{ source: "Google Scholar", citationCount: 42 }], orcidSources: [] };
  const enriched = enrichPublicationFromOrcid(manual, incoming, "orcid", "1", now);
  assert.equal(enriched.title, "Researcher corrected title"); assert.equal(enriched.journal, "Corrected Journal"); assert.equal(enriched.googleScholarCitations, 42); assert.equal(enriched.scopusCitations, 12);
  assert.equal(enriched.enrichmentStatus, "metadata_conflict"); assert.ok(enriched.enrichmentConflicts.includes("title"));
  assert.equal(enriched.orcidSources.length, 1); assert.equal(publicationNeedsOrcidUpdate(enriched, incoming, "orcid", "1"), false);
  assert.equal(incoming.googleScholarCitations, undefined); assert.equal(incoming.citations, undefined);
  const repeated = enrichPublicationFromOrcid(enriched, incoming, "orcid", "1", "2026-08-04T00:00:00Z");
  assert.equal(repeated.orcidSources.length, 1); assert.equal(repeated.externalIdentifiers.length, 1); assert.equal(repeated.contributors.length, 1);
});

test("ORCID conflict auditing retains the canonical source priority without changing citations", () => {
  assert.deepEqual(PUBLICATION_METADATA_SOURCE_PRIORITY, ["manually_approved", "doi_verified_canonical", "structured_scopus", "trusted_doi", "orcid", "google_scholar"]);
  const current = { title: "Approved title", journal: "Verified journal", doi: "10.1000/test", googleScholarCitations: 9, scopusCitations: 4 };
  const incoming = publicationPayloadFromOrcid("orcid", work({ title: "Different ORCID title", source: "Different ORCID journal" }), "2026-08-03T00:00:00Z");
  assert.deepEqual(findOrcidMetadataConflicts(current, incoming).filter(field => ["title", "journal"].includes(field)), ["title", "journal"]);
  const enriched = enrichPublicationFromOrcid(current, incoming, "orcid", "1", "2026-08-03T00:00:00Z");
  assert.equal(enriched.title, "Approved title"); assert.equal(enriched.journal, "Verified journal");
  assert.equal(enriched.googleScholarCitations, 9); assert.equal(enriched.scopusCitations, 4);
  assert.equal(publicationMetadataSource({ sourceImportedFrom: "Scopus CSV" }), "structured_scopus");
  const googleScholar = { title: "Google Scholar title", sourceImportedFrom: "Google Scholar CSV", googleScholarCitations: 15, scopusCitations: 3 };
  const preferredOrcid = enrichPublicationFromOrcid(googleScholar, incoming, "orcid", "1", "2026-08-03T00:00:00Z");
  assert.equal(preferredOrcid.title, incoming.title); assert.equal(preferredOrcid.googleScholarCitations, 15); assert.equal(preferredOrcid.scopusCitations, 3);
  assert.equal(publicationNeedsOrcidUpdate(preferredOrcid, incoming, "orcid", "1"), false);
});

test("new works are discovered later, empty ORCID records are safe, and removals are retained", () => {
  const first = planOrcidPublicationSync("orcid", [work()], []); const later = planOrcidPublicationSync("orcid", [work(), work({ id: "2", putCode: "2", title: "Newly added" })], []);
  assert.equal(first.summary.worksFound, 1); assert.equal(later.summary.worksFound, 2); assert.equal(planOrcidPublicationSync("orcid", [], []).summary.worksFound, 0);
  assert.match(syncService, /available: false, unavailable_at/); assert.doesNotMatch(syncService, /\.delete\(/);
});

test("manual sync is owner-authenticated and writes the canonical publication collection", () => {
  const auth = syncFunction.indexOf("authenticatedUser(request)"); const reject = syncFunction.indexOf("authentication_required"); const service = syncFunction.indexOf("synchronizeConnectedOrcidProfile(admin, profile)");
  assert.ok(auth >= 0 && reject > auth && service > reject); assert.match(syncService, /from\("scholar_content_records"\)/);
  assert.match(syncService, /content_type: "publication"/); assert.match(syncService, /publication_count/);
  assert.match(admin, /Sync ORCID/); assert.match(admin, /worksRequiringReview/); assert.match(onboarding, /All approved public works/);
  assert.match(migration, /orcid_sync_runs/); assert.match(migration, /enable row level security/);
});
