import type { NormalizedOrcidWork } from "./orcid.ts";

export interface ExistingPublication {
  id: string;
  sourceRecordId: string;
  payload: Record<string, any>;
  visibility: string;
  publicationStatus: string;
}

export type OrcidPublicationAction = "ready" | "matched" | "review";
export interface OrcidPublicationPlanItem { work: NormalizedOrcidWork; action: OrcidPublicationAction; match?: ExistingPublication; matchedBy?: string }
export interface OrcidImportSummary { worksFound: number; worksMatched: number; worksReady: number; worksRequiringReview: number }

export const PUBLICATION_METADATA_SOURCE_PRIORITY = [
  "manually_approved", "doi_verified_canonical", "structured_scopus",
  "trusted_doi", "orcid", "google_scholar",
] as const;
type PublicationMetadataSource = typeof PUBLICATION_METADATA_SOURCE_PRIORITY[number];

export function publicationMetadataSource(publication: Record<string, any>): PublicationMetadataSource {
  const source = String(publication.sourceImportedFrom || publication.sourceDatabase || publication.metadataSource || "").toLowerCase();
  if (publication.manuallyCorrected === true || publication.researcherApproved === true || publication.metadataApproved === true || /manual|researcher/.test(source)) return "manually_approved";
  if (publication.doiVerified === true || /doi.?verified|canonical.?doi/.test(source)) return "doi_verified_canonical";
  if (/scopus/.test(source) || publication.scopusEid) return "structured_scopus";
  if (publication.doi && /crossref|datacite|trusted.?doi/.test(`${source} ${publication.journalMetadataSource || ""}`.toLowerCase())) return "trusted_doi";
  if (/orcid/.test(source) || Array.isArray(publication.orcidSources) && publication.orcidSources.length > 0) return "orcid";
  if (/google.?scholar|scholarsync/.test(source) || publication.syncLensAdded === true) return "google_scholar";
  return "manually_approved";
}

const sourceRank = (source: PublicationMetadataSource) => PUBLICATION_METADATA_SOURCE_PRIORITY.indexOf(source);

export const normalizeDoi = (value: unknown) => String(value || "").trim().toLowerCase()
  .replace(/^https?:\/\/(dx\.)?doi\.org\//, "").replace(/^doi:\s*/, "").replace(/[\s.]+$/, "");
export const normalizeTitle = (value: unknown) => String(value || "").normalize("NFKD").toLowerCase()
  .replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
const firstAuthor = (value: unknown) => {
  if (Array.isArray(value)) return normalizeTitle(typeof value[0] === "string" ? value[0] : value[0]?.name);
  return normalizeTitle(String(value || "").split(/,|&|\band\b/i)[0]);
};
const sourceKey = (orcidId: string, putCode: string) => `${orcidId}:${putCode}`;
const existingSourceKeys = (publication: ExistingPublication) => (Array.isArray(publication.payload.orcidSources) ? publication.payload.orcidSources : [])
  .map((source: any) => sourceKey(String(source.orcidId || ""), String(source.putCode || "")));

export function planOrcidPublicationSync(orcidId: string, works: NormalizedOrcidWork[], existing: ExistingPublication[]) {
  const items: OrcidPublicationPlanItem[] = works.map(work => {
    const doi = normalizeDoi(work.doi);
    const title = normalizeTitle(work.title);
    const workFirstAuthor = firstAuthor(work.contributors);
    const strategies: Array<[string, (publication: ExistingPublication) => boolean]> = [
      ["doi", publication => Boolean(doi) && normalizeDoi(publication.payload.doi) === doi],
      ["orcid_put_code", publication => Boolean(work.putCode) && existingSourceKeys(publication).includes(sourceKey(orcidId, work.putCode))],
      ["title_year", publication => Boolean(title && work.year) && normalizeTitle(publication.payload.title) === title && Number(publication.payload.year) === work.year],
      ["title_first_author", publication => Boolean(title && workFirstAuthor) && normalizeTitle(publication.payload.title) === title && firstAuthor(publication.payload.contributors || publication.payload.authors) === workFirstAuthor],
    ];
    for (const [matchedBy, matches] of strategies) {
      const candidates = existing.filter(matches);
      if (candidates.length === 1) return { work, action: "matched" as const, match: candidates[0], matchedBy };
      if (candidates.length > 1) return { work, action: "review" as const, matchedBy };
    }
    return work.putCode && title ? { work, action: "ready" as const } : { work, action: "review" as const };
  });
  const summary: OrcidImportSummary = {
    worksFound: works.length,
    worksMatched: items.filter(item => item.action === "matched").length,
    worksReady: items.filter(item => item.action === "ready").length,
    worksRequiringReview: items.filter(item => item.action === "review").length,
  };
  return { items, summary };
}

const missing = (value: unknown) => value == null || value === "" || Array.isArray(value) && value.length === 0;
const comparable = (value: unknown) => Array.isArray(value)
  ? value.map(item => typeof item === "object" ? JSON.stringify(item) : String(item).trim().toLowerCase()).sort().join("|")
  : String(value ?? "").normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
export function findOrcidMetadataConflicts(existing: Record<string, any>, incoming: Record<string, any>) {
  const preserveExisting = sourceRank(publicationMetadataSource(existing)) <= sourceRank("orcid");
  if (!preserveExisting) return [];
  return ["title", "subtitle", "journal", "sourceTitle", "year", "publicationDate", "doi", "authors"]
    .filter(key => !missing(existing[key]) && !missing(incoming[key]) && comparable(existing[key]) !== comparable(incoming[key]));
}
export function publicationNeedsOrcidUpdate(existing: Record<string, any>, incoming: Record<string, any>, orcidId: string, putCode: string) {
  const metadataAddsValue = Object.entries(incoming).some(([key, value]) =>
    missing(existing[key]) && !missing(value) && !["citations", "googleScholarCitations", "scopusCitations", "citationSnapshots", "lastSynchronizedAt", "orcidSources"].includes(key));
  const alreadyLinked = (Array.isArray(existing.orcidSources) ? existing.orcidSources : [])
    .some((source: any) => source.orcidId === orcidId && String(source.putCode) === String(putCode));
  const sourceUpgrade = sourceRank("orcid") < sourceRank(publicationMetadataSource(existing)) &&
    ["title", "subtitle", "journal", "sourceTitle", "year", "publicationDate", "doi", "authors"]
      .some(key => !missing(incoming[key]) && comparable(existing[key]) !== comparable(incoming[key]));
  const unrecordedConflict = findOrcidMetadataConflicts(existing, incoming).length > 0 && existing.enrichmentStatus !== "metadata_conflict";
  return metadataAddsValue || !alreadyLinked || sourceUpgrade || unrecordedConflict;
}
export function publicationPayloadFromOrcid(orcidId: string, work: NormalizedOrcidWork, now: string): Record<string, any> {
  const publicationDate = work.year ? [work.year, work.month || 1, work.day || 1].map((part, index) => index ? String(part).padStart(2, "0") : String(part)).join("-") : "";
  return {
    id: crypto.randomUUID(), title: work.title, subtitle: work.subtitle, journal: work.source, sourceTitle: work.source,
    type: work.workType || "Other", publicationType: work.workType || "Other", year: work.year,
    publicationDate, doi: normalizeDoi(work.doi), externalIdentifiers: work.externalIdentifiers,
    url: work.workUrl, contributors: work.contributors, authors: work.contributors.map(item => item.name).join(", "),
    citationFormattedMetadata: work.citationFormatted, source: "ORCID", sourceDatabase: "ORCID",
    sourceImportedFrom: "ORCID", sourceVisibility: work.sourceVisibility, importedAt: now,
    lastSynchronizedAt: now, status: "Published", visibility: "public",
    enrichmentStatus: "enrichment_pending",
    orcidSources: [{ orcidId, putCode: work.putCode, available: true, firstSeenAt: now, lastSeenAt: now }],
  };
}

export function enrichPublicationFromOrcid(existing: Record<string, any>, incoming: Record<string, any>, orcidId: string, putCode: string, now: string) {
  const enriched = { ...existing };
  const conflicts = findOrcidMetadataConflicts(existing, incoming);
  const orcidOutranksExisting = sourceRank("orcid") < sourceRank(publicationMetadataSource(existing));
  const replaceableMetadata = new Set(["title", "subtitle", "journal", "sourceTitle", "year", "publicationDate", "doi", "authors", "contributors", "externalIdentifiers", "url"]);
  for (const [key, value] of Object.entries(incoming)) {
    const protectedCitation = ["citations", "googleScholarCitations", "scopusCitations", "citationSnapshots"].includes(key);
    if (!protectedCitation && !missing(value) && (missing(enriched[key]) || orcidOutranksExisting && replaceableMetadata.has(key) && comparable(enriched[key]) !== comparable(value))) enriched[key] = value;
  }
  const sources = (Array.isArray(existing.orcidSources) ? [...existing.orcidSources] : [])
    .filter((source, sourceIndex, all) => all.findIndex(candidate => candidate.orcidId === source.orcidId && String(candidate.putCode) === String(source.putCode)) === sourceIndex);
  const index = sources.findIndex(source => source.orcidId === orcidId && String(source.putCode) === String(putCode));
  const relationship = { ...(index >= 0 ? sources[index] : {}), orcidId, putCode, available: true, lastSeenAt: now, firstSeenAt: index >= 0 ? sources[index].firstSeenAt || now : now };
  if (index >= 0) sources[index] = relationship; else sources.push(relationship);
  enriched.orcidSources = sources; enriched.lastSynchronizedAt = now;
  if (conflicts.length > 0) {
    enriched.enrichmentStatus = "metadata_conflict";
    enriched.enrichmentConflicts = [...new Set([...(Array.isArray(existing.enrichmentConflicts) ? existing.enrichmentConflicts : []), ...conflicts])];
    enriched.requiresResearcherReview = true;
  } else if (!enriched.enrichmentStatus) {
    enriched.enrichmentStatus = "enrichment_pending";
  }
  return enriched;
}
