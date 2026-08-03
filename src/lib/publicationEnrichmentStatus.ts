import type { PublicationQualityResolution } from "./journalQualityResolver";

export type PublicationEnrichmentState =
  | "matched"
  | "enrichment_pending"
  | "metadata_conflict"
  | "requires_review"
  | "no_matching_journal_record";

export interface PublicationEnrichmentStatus {
  state: PublicationEnrichmentState;
  label: string;
  description: string;
  className: string;
}

export const PUBLICATION_METADATA_SOURCE_PRIORITY = [
  "manually_approved",
  "doi_verified_canonical",
  "structured_scopus",
  "trusted_doi",
  "orcid",
  "google_scholar",
] as const;

const hasOrcidRelationship = (publication: Record<string, any>) =>
  String(publication.sourceImportedFrom || publication.sourceDatabase || publication.source || "").toLowerCase().includes("orcid") ||
  Array.isArray(publication.orcidSources) && publication.orcidSources.length > 0;

export function derivePublicationEnrichmentStatus(
  publication: Record<string, any>,
  quality: PublicationQualityResolution,
): PublicationEnrichmentStatus | null {
  if (!hasOrcidRelationship(publication)) return null;

  if (publication.enrichmentStatus === "metadata_conflict" || quality.legacyConflict) {
    return {
      state: "metadata_conflict",
      label: "Metadata conflict",
      description: "Scholarivo retained the stronger canonical metadata. Review the conflicting ORCID fields.",
      className: "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-400/40 dark:bg-amber-400/10 dark:text-amber-200",
    };
  }
  if (publication.enrichmentStatus === "requires_review" || publication.requiresResearcherReview === true || publication.authorOwnershipStatus === "needs_review") {
    return {
      state: "requires_review",
      label: "Review needed",
      description: "This publication needs researcher review before its enrichment can be confirmed.",
      className: "border-orange-300 bg-orange-50 text-orange-800 dark:border-orange-400/40 dark:bg-orange-400/10 dark:text-orange-200",
    };
  }
  if (quality.canonicalJournalId) {
    return {
      state: "matched",
      label: "Journal matched",
      description: "The publication is linked to Scholarivo's canonical journal record. Quality badges remain evidence-based.",
      className: "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-400/40 dark:bg-emerald-400/10 dark:text-emerald-200",
    };
  }
  if (quality.unresolved) {
    return {
      state: "no_matching_journal_record",
      label: "Journal unmatched",
      description: "No canonical journal record matches the available source title or identifiers.",
      className: "border-slate-300 bg-slate-50 text-slate-700 dark:border-slate-500/50 dark:bg-slate-400/10 dark:text-slate-200",
    };
  }
  return {
    state: "enrichment_pending",
    label: "Enrichment pending",
    description: "ORCID metadata is present; verified Scopus and journal-quality evidence has not been attached.",
    className: "border-blue-300 bg-blue-50 text-blue-800 dark:border-cyan-400/40 dark:bg-cyan-400/10 dark:text-cyan-200",
  };
}
