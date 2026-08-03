import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { derivePublicationEnrichmentStatus, PUBLICATION_METADATA_SOURCE_PRIORITY } from "../src/lib/publicationEnrichmentStatus.ts";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [admin, popover, context, qualityResolver, syncService, syncPlanner, dropdown] = await Promise.all([
  read("../src/pages/admin/AdminPublications.tsx"),
  read("../src/components/publications/OrcidSyncStatusPopover.tsx"),
  read("../src/context/CurrentUserContext.tsx"),
  read("../src/lib/journalQualityResolver.ts"),
  read("../supabase/functions/_shared/orcidSyncService.ts"),
  read("../supabase/functions/_shared/orcidPublications.ts"),
  read("../src/components/ui/dropdown-menu.tsx"),
]);

const quality = overrides => ({ canonicalJournalId: undefined, legacyConflict: false, unresolved: false, ...overrides });

test("successful ORCID synchronization uses a compact hover, click, and tap status popover", () => {
  assert.match(admin, /OrcidSyncStatusPopover/);
  assert.doesNotMatch(admin, /Last successful ORCID synchronization:/);
  for (const label of ["Works found", "Publications added", "Publications matched", "Publications updated", "Requiring review", "Automatic synchronization", "Next synchronization"]) assert.match(popover, new RegExp(label));
  assert.match(popover, /onMouseEnter/); assert.match(popover, /PopoverTrigger asChild/);
  assert.match(popover, /aria-label="View ORCID synchronization status"/);
});

test("manual success is temporary while failure and review alerts persist until dismissed", () => {
  assert.match(admin, /sonnerToast\.success[\s\S]*duration: 5000/);
  assert.match(admin, /ORCID synchronization needs attention/);
  assert.match(admin, /orcidLastSyncStatus === "reconnect_required"/);
  assert.match(admin, /setOrcidAttentionDismissed\(true\)/);
  assert.doesNotMatch(admin, /aria-live="polite" className="rounded-xl border border-emerald/);
});

test("responsive toolbar keeps primary actions visible and moves secondary actions into More", () => {
  for (const label of ["Add Publication", "Import Records", "Citation Sync", "Sync ORCID"]) assert.match(admin, new RegExp(label));
  assert.match(admin, /grid w-full grid-cols-2 gap-2 sm:flex sm:flex-wrap/);
  assert.match(admin, /overflow-x-clip px-4 py-5 sm:p-6/);
  assert.match(admin, /DropdownMenuLabel>More publication actions/);
  assert.match(admin, /DropdownMenuItem onSelect=\{runOwnershipAudit\}/);
  assert.match(admin, /Request WoS verification/);
  assert.match(dropdown, /DropdownMenuPrimitive\.Trigger/);
  assert.match(dropdown, /DropdownMenuPrimitive\.Item/);
});

test("canonical sync scheduling fields feed the status popover without exposing credentials", () => {
  for (const field of ["orcid_last_success_at", "orcid_sync_error", "orcid_next_sync_at", "orcid_auto_sync_enabled"]) assert.match(context, new RegExp(field));
  assert.doesNotMatch(admin + popover, /access_token|refresh_token|service_role/i);
});

test("existing canonical journal architecture provides evidence-backed enrichment states", () => {
  for (const feature of ["publication_journal_matches", "canonicalJournalId", "SjrEditionResolution", "ScopusEvidence", "resolvePublicationWosStatus", "resolvePublicationAbdcStatus", "resolvePublicationAbsStatus"]) assert.match(qualityResolver, new RegExp(feature));
  const publication = { sourceImportedFrom: "ORCID", orcidSources: [{ orcidId: "0000", putCode: "1" }] };
  assert.equal(derivePublicationEnrichmentStatus(publication, quality({}))?.state, "enrichment_pending");
  assert.equal(derivePublicationEnrichmentStatus(publication, quality({ canonicalJournalId: "journal-1" }))?.state, "matched");
  assert.equal(derivePublicationEnrichmentStatus(publication, quality({ unresolved: true }))?.state, "no_matching_journal_record");
  assert.equal(derivePublicationEnrichmentStatus({ ...publication, enrichmentStatus: "metadata_conflict" }, quality({}))?.state, "metadata_conflict");
  assert.equal(derivePublicationEnrichmentStatus({ ...publication, requiresResearcherReview: true }, quality({}))?.state, "requires_review");
});

test("matching priority is explicit and ORCID remains a source relationship on canonical matches", () => {
  assert.deepEqual(PUBLICATION_METADATA_SOURCE_PRIORITY, ["manually_approved", "doi_verified_canonical", "structured_scopus", "trusted_doi", "orcid", "google_scholar"]);
  assert.match(syncPlanner, /\["doi"[\s\S]*\["orcid_put_code"[\s\S]*\["title_year"[\s\S]*\["title_first_author"/);
  assert.match(syncService, /orcid_publication_sources"\)\.upsert/);
  assert.match(syncService, /item\.match[\s\S]*enrichPublicationFromOrcid/);
  assert.doesNotMatch(syncService, /\.delete\(/);
});

test("citation preservation and repeated synchronization safeguards remain intact", () => {
  assert.match(syncPlanner, /protectedCitation = \["citations", "googleScholarCitations", "scopusCitations", "citationSnapshots"\]\.includes\(key\)/);
  assert.match(syncPlanner, /if \(!protectedCitation/);
  assert.match(syncPlanner, /all\.findIndex/);
  assert.match(syncPlanner, /publicationNeedsOrcidUpdate/);
  assert.match(syncService, /onConflict: "scholar_id,orcid_id,orcid_put_code"/);
});
