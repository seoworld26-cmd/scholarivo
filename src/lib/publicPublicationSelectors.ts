export interface PublicPublicationQualityResolution {
  scopus?: boolean;
  quartile?: "Q1" | "Q2" | "Q3" | "Q4";
  quartileVerified?: boolean;
  canonicalJournalId?: string;
  scopusStatus?: string;
  scopusEvidence?: string[];
  scopusEvidenceLevel?: string;
}

export interface PublicPublicationQualitySummary {
  totalPublications: number;
  q1Count: number;
  q2Count: number;
  q3Count: number;
  q4Count: number;
  scopusIndexedCount: number;
  sjrRankedCount: number;
  scopusUnrankedCount: number;
  noSjrQuartileCount: number;
}

const normalized = (value: unknown) => String(value ?? "").trim().toLowerCase();

export function normalizePublicPublicationKeywords(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(item => String(item ?? "").trim()).filter(Boolean);
  if (typeof value === "string") return value.split(/[;,|]/).map(item => item.trim()).filter(Boolean);
  return [];
}

export function isDeletedPublication(publication: any) {
  return publication?.deleted === true
    || publication?.isDeleted === true
    || publication?.deletedAt != null
    || ["deleted", "trashed"].includes(normalized(publication?.status))
    || ["deleted", "trashed"].includes(normalized(publication?.recordStatus));
}

export function isDraftPublication(publication: any) {
  return normalized(publication?.status) === "draft";
}

export function isHiddenPublication(publication: any) {
  return publication?.showOnHomepage === false
    || publication?.hidden === true
    || publication?.isHidden === true
    || normalized(publication?.status) === "hidden";
}

export function isPrivatePublication(publication: any) {
  if (publication?.audienceVisibilityAuthorized === true) return false;
  const visibility = normalized(publication?.visibility);
  return publication?.isPublic === false
    || publication?.publicVisibility === false
    || (visibility !== "" && visibility !== "public");
}

export function getPublicPublicationExclusionReason(publication: any): string | null {
  if (isDeletedPublication(publication)) return "Deleted";
  if (isDraftPublication(publication)) return "Draft";
  if (isHiddenPublication(publication)) return "Hidden";
  if (isPrivatePublication(publication)) return "Private visibility";
  if (publication?.authorOwnershipStatus === "blocked") return "Blocked ownership validation";
  return null;
}

export function getAllAdminPublications(publications: any[]) {
  if (!Array.isArray(publications)) return [];
  return publications.filter(publication => publication && typeof publication === "object" && publication.id != null && publication.id !== "" && !isDeletedPublication(publication));
}

export function getPublishedPublications(publications: any[]) {
  return getAllAdminPublications(publications).filter(publication => !isDraftPublication(publication));
}

/** The sole portfolio selector used by the public Publications page. */
export function getPubliclyVisiblePublications(publications: any[]) {
  return getPublishedPublications(publications).filter(publication => getPublicPublicationExclusionReason(publication) === null);
}

export function derivePublicPublicationQualitySummary(
  publiclyVisiblePublications: any[],
  resolutions: Map<string | number, PublicPublicationQualityResolution>,
): PublicPublicationQualitySummary {
  const counts = { Q1: 0, Q2: 0, Q3: 0, Q4: 0 };
  let scopusIndexedCount = 0;
  let scopusUnrankedCount = 0;

  const safePublications = Array.isArray(publiclyVisiblePublications) ? publiclyVisiblePublications : [];
  const safeResolutions = resolutions instanceof Map ? resolutions : new Map<string | number, PublicPublicationQualityResolution>();
  safePublications.forEach(publication => {
    const resolution = safeResolutions.get(publication.id);
    if (resolution?.scopus) scopusIndexedCount += 1;
    if (resolution?.quartile && resolution.quartileVerified !== false && resolution.quartile in counts) counts[resolution.quartile] += 1;
    else if (resolution?.scopus) scopusUnrankedCount += 1;
  });

  const sjrRankedCount = counts.Q1 + counts.Q2 + counts.Q3 + counts.Q4;
  return {
    totalPublications: safePublications.length,
    q1Count: counts.Q1,
    q2Count: counts.Q2,
    q3Count: counts.Q3,
    q4Count: counts.Q4,
    scopusIndexedCount,
    sjrRankedCount,
    scopusUnrankedCount,
    noSjrQuartileCount: Math.max(safePublications.length - sjrRankedCount, 0),
  };
}

export function getPublicationCollectionDiagnostics(
  publications: any[],
  publiclyVisiblePublications: any[],
  renderedPublications: any[],
  summary: PublicPublicationQualitySummary,
  resolutions: Map<string | number, PublicPublicationQualityResolution> = new Map(),
) {
  const idCounts = new Map<unknown, number>();
  publications.forEach(publication => idCounts.set(publication?.id, (idCounts.get(publication?.id) || 0) + 1));
  const duplicateIds = [...idCounts.entries()].filter(([id, count]) => id != null && id !== "" && count > 1).map(([id]) => id);
  const missingIdCount = publications.filter(publication => publication?.id == null || publication.id === "").length;
  const arithmeticValid = summary.totalPublications === summary.sjrRankedCount + summary.noSjrQuartileCount;
  const scopusClassification = publiclyVisiblePublications.map(publication => {
    const resolution = resolutions.get(publication.id);
    const rawEvidence = [
      publication.isScopusIndexed === true ? "isScopusIndexed" : "",
      publication.scopusEid ? "Scopus EID" : "",
      publication.scopusLink ? "Scopus link" : "",
      publication.scopusCitations !== undefined || publication.scopusCitationCount !== undefined ? "Scopus citation field" : "",
      /scopus/i.test(`${publication.indexing ?? ""} ${publication.indexingCategory ?? ""} ${publication.sourceDatabase ?? ""} ${publication.sourceImportedFrom ?? ""}`) ? "Scopus source metadata" : "",
    ].filter(Boolean);
    return {
      id: publication.id,
      sequenceNumber: publication.publicationSequenceNumber,
      title: publication.title,
      scopusIndexed: resolution?.scopus === true,
      quartile: resolution?.quartile || null,
      evidenceLevel: resolution?.scopusEvidenceLevel || "none",
      evidence: resolution?.scopusEvidence || rawEvidence,
      reason: resolution?.scopus
        ? `verified Scopus evidence: ${(resolution.scopusEvidence || rawEvidence).join(", ")}`
        : resolution?.scopusStatus === "provisional" ? `provisional Scopus evidence: ${(resolution.scopusEvidence || rawEvidence).join(", ")}`
        : resolution?.scopusStatus === "unverified" ? `insufficient Scopus evidence: ${(resolution.scopusEvidence || rawEvidence).join(", ")}`
        : (resolution ? "no verified Scopus evidence" : "quality resolution unavailable"),
    };
  });

  return {
    totalAdminRecords: publications.length,
    publiclyVisibleRecords: publiclyVisiblePublications.length,
    draftRecords: publications.filter(isDraftPublication).length,
    hiddenRecords: publications.filter(isHiddenPublication).length,
    privateRecords: publications.filter(isPrivatePublication).length,
    deletedRecords: publications.filter(isDeletedPublication).length,
    renderedRecordsBeforeFilters: publiclyVisiblePublications.length,
    renderedRecordsAfterFilters: renderedPublications.length,
    publicationsWithoutSjrQuartile: summary.noSjrQuartileCount,
    duplicateIds,
    missingIdCount,
    scopusClassification,
    ...summary,
    arithmeticValid,
  };
}
