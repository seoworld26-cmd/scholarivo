import { metric, normalizeScholarDoi, normalizeScholarPublicationType, normalizeScholarTitle } from "./scholarSync.ts";

const bounded = (value: unknown, length: number) => String(value ?? "").trim().replace(/\s+/g, " ").slice(0, length);

export const scopusAuthorId = (value: unknown): string | null => {
  const direct = bounded(value, 100);
  if (/^\d{8,12}$/.test(direct)) return direct;
  try {
    const url = new URL(direct);
    if (!/(^|\.)scopus\.com$/i.test(url.hostname)) return null;
    for (const [key, candidate] of url.searchParams.entries()) {
      if (key.toLowerCase() === "authorid" && /^\d{8,12}$/.test(candidate)) return candidate;
    }
    return url.pathname.match(/\/pages\/authors\/(\d{8,12})/i)?.[1] || null;
  } catch { return null; }
};

export const nullableScopusMetric = (value: unknown): number | null => value === null || value === undefined || value === ""
  ? null : metric(value);

export interface NormalizedScopusPublication {
  sourceKey: string; title: string; normalizedTitle: string; authors: string; normalizedFirstAuthor: string;
  sourceTitle: string; year: number | null; citations: number | null; scopusUrl: string; scopusEid: string;
  doi: string; publicationType: string; documentType: string; volume: string; issue: string; pages: string; articleNumber: string;
  issn: string; eissn: string; sourceIdentifier: string; openAccess: boolean | null;
}

export function normalizeScopusPublications(value: unknown): NormalizedScopusPublication[] | null {
  if (!Array.isArray(value) || value.length > 500) return null;
  const currentYear = new Date().getUTCFullYear();
  const rows: NormalizedScopusPublication[] = [];
  const keys = new Set<string>();
  for (const raw of value) {
    if (!raw || typeof raw !== "object") return null;
    const item = raw as Record<string, unknown>;
    const title = bounded(item.title, 500);
    const normalizedTitle = normalizeScholarTitle(title);
    if (!title || !normalizedTitle) return null;
    const parsedYear = Number(item.year);
    const year = Number.isInteger(parsedYear) && parsedYear >= 1000 && parsedYear <= currentYear + 1 ? parsedYear : null;
    const scopusEid = /^2-s2\.0-\d+$/i.test(bounded(item.scopusEid, 100)) ? bounded(item.scopusEid, 100) : "";
    const doi = normalizeScholarDoi(item.doi ?? item.DOI);
    const authors = bounded(item.authors, 1000);
    const normalizedFirstAuthor = normalizeScholarTitle(authors.split(/[,;]/)[0]);
    const sourceKey = scopusEid || doi || `${normalizedTitle}:${year || "unknown"}`;
    if (keys.has(sourceKey)) return null;
    keys.add(sourceKey);
    let scopusUrl = "";
    try { const url = new URL(bounded(item.scopusUrl ?? item.scopusLink, 1000)); if (/(^|\.)scopus\.com$/i.test(url.hostname)) scopusUrl = url.toString(); } catch { /* optional */ }
    const publicationType = normalizeScholarPublicationType(item.publicationType ?? item.documentType ?? item.type);
    rows.push({
      sourceKey,title,normalizedTitle,authors,normalizedFirstAuthor,sourceTitle:bounded(item.sourceTitle ?? item.source,500),year,
      citations:nullableScopusMetric(item.scopusCitations ?? item.scopusCitationCount),scopusUrl,scopusEid,doi,
      publicationType,documentType:publicationType,volume:bounded(item.volume,100),issue:bounded(item.issue,100),
      pages:bounded(item.pages,100),articleNumber:bounded(item.articleNumber,100),
      issn:/^\d{4}-?\d{3}[\dX]$/i.test(bounded(item.issn,20))?bounded(item.issn,20):"",
      eissn:/^\d{4}-?\d{3}[\dX]$/i.test(bounded(item.eissn,20))?bounded(item.eissn,20):"",
      sourceIdentifier:/^\d{1,20}$/.test(bounded(item.sourceIdentifier,20))?bounded(item.sourceIdentifier,20):"",
      openAccess:typeof item.openAccess==="boolean"?item.openAccess:null,
    });
  }
  return rows;
}
