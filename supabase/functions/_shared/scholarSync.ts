export const SCHOLARSYNC_SESSION_TTL_MS = 10 * 60 * 1000;

export const randomChallenge = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, value => value.toString(16).padStart(2, "0")).join("");
};

export async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

export function googleScholarUserId(profileUrl: unknown): string | null {
  if (typeof profileUrl !== "string") return null;
  try {
    const url = new URL(profileUrl);
    if (!/^scholar\.google\.[a-z.]+$/i.test(url.hostname) || url.pathname !== "/citations") return null;
    const value = url.searchParams.get("user") || "";
    return /^[A-Za-z0-9_-]{6,64}$/.test(value) ? value : null;
  } catch { return null; }
}

export function metric(value: unknown): number | null {
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= 0 ? number : null;
}

export interface NormalizedScholarSyncPublication {
  sourceKey: string;
  title: string;
  normalizedTitle: string;
  authors: string;
  sourceTitle: string;
  year: number | null;
  citations: number;
  googleScholarUrl: string;
  doi: string;
  publicationType: string;
  documentType: string;
}

const bounded = (value: unknown, length: number) => String(value || "").trim().replace(/\s+/g, " ").slice(0, length);
export const normalizeScholarTitle = (value: unknown) => bounded(value, 500).normalize("NFKD").toLowerCase()
  .replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
export const normalizeScholarDoi = (value: unknown) => bounded(value, 300).toLowerCase()
  .replace(/^https?:\/\/(?:dx\.)?doi\.org\//, "").replace(/^doi:\s*/, "").replace(/[\s.]+$/, "");

export function normalizeScholarPublicationType(value: unknown): string {
  const type = bounded(value, 100).toLowerCase();
  if (!type) return "Other";
  if (type.includes("book chapter") || type.includes("chapter")) return "Book Chapter";
  if (type.includes("conference") || type.includes("proceedings")) return "Conference Paper";
  if (type.includes("article") || type.includes("journal") || type.includes("review")) return "Journal Article";
  if (type.includes("book")) return "Book";
  if (type.includes("thesis") || type.includes("dissertation")) return "Thesis";
  if (type.includes("patent")) return "Patent";
  if (type.includes("report")) return "Report";
  if (type.includes("preprint")) return "Preprint";
  return "Other";
}

function safeScholarUrl(value: unknown): { url: string; sourceId: string } {
  if (typeof value !== "string" || !value.trim()) return { url: "", sourceId: "" };
  try {
    const url = new URL(value);
    if (!/^scholar\.google\.[a-z.]+$/i.test(url.hostname) || url.pathname !== "/citations") return { url: "", sourceId: "" };
    return { url: url.toString().slice(0, 1000), sourceId: bounded(url.searchParams.get("citation_for_view"), 200) };
  } catch { return { url: "", sourceId: "" }; }
}

export function normalizeScholarSyncPublications(value: unknown): NormalizedScholarSyncPublication[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > 500) return null;
  const currentYear = new Date().getUTCFullYear();
  const publications: NormalizedScholarSyncPublication[] = [];
  const sourceKeys = new Set<string>();
  for (const item of value) {
    if (!item || typeof item !== "object") return null;
    const row = item as Record<string, unknown>;
    const title = bounded(row.title, 500);
    const normalizedTitle = normalizeScholarTitle(title);
    const citations = metric(row.googleScholarCitations ?? row.citations);
    const parsedYear = Number(row.year);
    const year = Number.isInteger(parsedYear) && parsedYear >= 1000 && parsedYear <= currentYear + 1 ? parsedYear : null;
    const scholarUrl = safeScholarUrl(row.googleScholarUrl);
    const publicationType = normalizeScholarPublicationType(row.publicationType ?? row.documentType ?? row.type);
    if (!title || !normalizedTitle || citations === null) return null;
    const fallbackKey = `${normalizedTitle}:${year || "unknown"}`;
    const sourceKey = scholarUrl.sourceId || fallbackKey;
    if (sourceKeys.has(sourceKey)) return null;
    sourceKeys.add(sourceKey);
    publications.push({
      sourceKey,
      title, normalizedTitle, authors: bounded(row.authors, 1000),
      sourceTitle: bounded(row.sourceTitle ?? row.source, 500), year,
      citations, googleScholarUrl: scholarUrl.url,
      doi: normalizeScholarDoi(row.doi ?? row.DOI),
      publicationType, documentType: publicationType,
    });
  }
  return publications;
}
