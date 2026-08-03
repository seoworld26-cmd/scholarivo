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
export function publicationNeedsOrcidUpdate(existing: Record<string, any>, incoming: Record<string, any>, orcidId: string, putCode: string) {
  const metadataAddsValue = Object.entries(incoming).some(([key, value]) =>
    missing(existing[key]) && !missing(value) && !["citations", "googleScholarCitations", "scopusCitations", "citationSnapshots", "lastSynchronizedAt", "orcidSources"].includes(key));
  const alreadyLinked = (Array.isArray(existing.orcidSources) ? existing.orcidSources : [])
    .some((source: any) => source.orcidId === orcidId && String(source.putCode) === String(putCode));
  return metadataAddsValue || !alreadyLinked;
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
    orcidSources: [{ orcidId, putCode: work.putCode, available: true, firstSeenAt: now, lastSeenAt: now }],
  };
}

export function enrichPublicationFromOrcid(existing: Record<string, any>, incoming: Record<string, any>, orcidId: string, putCode: string, now: string) {
  const enriched = { ...existing };
  for (const [key, value] of Object.entries(incoming)) {
    if (missing(enriched[key]) && !missing(value) && !["citations", "googleScholarCitations", "scopusCitations", "citationSnapshots"].includes(key)) enriched[key] = value;
  }
  const sources = (Array.isArray(existing.orcidSources) ? [...existing.orcidSources] : [])
    .filter((source, sourceIndex, all) => all.findIndex(candidate => candidate.orcidId === source.orcidId && String(candidate.putCode) === String(source.putCode)) === sourceIndex);
  const index = sources.findIndex(source => source.orcidId === orcidId && String(source.putCode) === String(putCode));
  const relationship = { ...(index >= 0 ? sources[index] : {}), orcidId, putCode, available: true, lastSeenAt: now, firstSeenAt: index >= 0 ? sources[index].firstSeenAt || now : now };
  if (index >= 0) sources[index] = relationship; else sources.push(relationship);
  enriched.orcidSources = sources; enriched.lastSynchronizedAt = now;
  return enriched;
}
