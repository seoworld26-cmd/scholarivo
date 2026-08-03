export interface OrcidExternalIdentifier { type: string; value: string; url: string }
export interface OrcidContributor { name: string; role: string }
export interface NormalizedOrcidWork {
  id: string; putCode: string; title: string; subtitle: string; source: string; workType: string;
  year: number | null; month: number | null; day: number | null; doi: string;
  externalIdentifiers: OrcidExternalIdentifier[]; workUrl: string; contributors: OrcidContributor[];
  citationFormatted: string; sourceVisibility: string;
}
export interface NormalizedOrcidProfile {
  orcidId: string; fullName: string; affiliation: string; affiliationChoices: string[]; country: string;
  researchAreas: string[]; works: NormalizedOrcidWork[]; connectedAt: string; confirmedAt: null;
  importSummary?: { worksFound: number; worksMatched: number; worksReady: number; worksRequiringReview: number };
}

const text = (value: unknown) => typeof value === "string" ? value.trim() : "";
const year = (value: unknown) => { const parsed = Number(value); return Number.isInteger(parsed) && parsed > 1000 && parsed < 3000 ? parsed : null; };

export function normalizeOrcidRecord(orcidId: string, record: Record<string, any>, now = new Date().toISOString()): NormalizedOrcidProfile {
  const person = record.person || {};
  const name = person.name || {};
  const credit = text(name["credit-name"]?.value);
  const fullName = credit || [text(name["given-names"]?.value), text(name["family-name"]?.value)].filter(Boolean).join(" ");
  const employments = (record["activities-summary"]?.employments?.["affiliation-group"] || []).flatMap((group: any) => group.summaries || []).map((item: any) => item["employment-summary"]).filter(Boolean);
  const ranked = employments.sort((a: any, b: any) => {
    const aCurrent = !a["end-date"] ? 1 : 0; const bCurrent = !b["end-date"] ? 1 : 0;
    const aYear = year(a["start-date"]?.year?.value) || 0; const bYear = year(b["start-date"]?.year?.value) || 0;
    return bCurrent - aCurrent || bYear - aYear;
  });
  const affiliations = [...new Set(ranked.map((item: any) => text(item.organization?.name)).filter(Boolean))] as string[];
  const country = text(person.addresses?.address?.[0]?.country?.value) || text(ranked[0]?.organization?.address?.country);
  const researchAreas = [...new Set((person.keywords?.keyword || []).map((item: any) => text(item.content)).filter(Boolean))].slice(0, 20) as string[];
  const works = normalizeOrcidWorks(record);
  return { orcidId, fullName, affiliation: affiliations[0] || "", affiliationChoices: affiliations, country, researchAreas, works, connectedAt: now, confirmedAt: null };
}

const datePart = (value: unknown, min: number, max: number) => {
  const parsed = Number(value); return Number.isInteger(parsed) && parsed >= min && parsed <= max ? parsed : null;
};

export function normalizeOrcidWorks(record: Record<string, any>): NormalizedOrcidWork[] {
  const rawGroups = record.group || record["activities-summary"]?.works?.group || [];
  return rawGroups.map((group: any, index: number) => {
    const work = group["work-summary"]?.[0] || group;
    const rawIds = group["external-ids"]?.["external-id"] || work["external-ids"]?.["external-id"] || [];
    const externalIdentifiers = rawIds.map((item: any) => ({
      type: text(item["external-id-type"]).toLowerCase(), value: text(item["external-id-value"]),
      url: text(item["external-id-url"]?.value),
    })).filter((item: OrcidExternalIdentifier) => item.type && item.value)
      .filter((item: OrcidExternalIdentifier, itemIndex: number, all: OrcidExternalIdentifier[]) => all.findIndex(candidate => candidate.type === item.type && candidate.value.toLowerCase() === item.value.toLowerCase()) === itemIndex);
    const doi = externalIdentifiers.find((item: OrcidExternalIdentifier) => item.type === "doi")?.value || "";
    const contributors = (work.contributors?.contributor || []).map((item: any) => ({
      name: text(item["credit-name"]?.value) || text(item["contributor-orcid"]?.path),
      role: text(item["contributor-attributes"]?.["contributor-role"]),
    })).filter((item: OrcidContributor) => item.name)
      .filter((item: OrcidContributor, itemIndex: number, all: OrcidContributor[]) => all.findIndex(candidate => candidate.name.toLowerCase() === item.name.toLowerCase() && candidate.role === item.role) === itemIndex);
    const putCode = work["put-code"] == null ? "" : String(work["put-code"]).trim();
    return {
      id: putCode || doi || String(index), putCode, title: text(work.title?.title?.value),
      subtitle: text(work.title?.subtitle?.value), source: text(work["journal-title"]?.value),
      workType: text(work.type), year: year(work["publication-date"]?.year?.value),
      month: datePart(work["publication-date"]?.month?.value, 1, 12), day: datePart(work["publication-date"]?.day?.value, 1, 31),
      doi, externalIdentifiers, workUrl: text(work.url?.value), contributors,
      citationFormatted: text(work.citation?.["citation-value"]), sourceVisibility: text(work.visibility) || "PUBLIC",
    };
  }).filter((work: NormalizedOrcidWork) => work.title && work.sourceVisibility.toUpperCase() === "PUBLIC")
    .sort((a: NormalizedOrcidWork, b: NormalizedOrcidWork) => (b.year || 0) - (a.year || 0));
}

export function randomState(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}
export async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, "0")).join("");
}
