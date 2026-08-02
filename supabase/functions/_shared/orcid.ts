export interface NormalizedOrcidWork { id: string; title: string; year: number | null; doi: string; source: string }
export interface NormalizedOrcidProfile {
  orcidId: string; fullName: string; affiliation: string; affiliationChoices: string[]; country: string;
  researchAreas: string[]; works: NormalizedOrcidWork[]; connectedAt: string; confirmedAt: null;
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
  const groups = record["activities-summary"]?.works?.group || [];
  const works = groups.map((group: any, index: number) => {
    const summary = group["work-summary"]?.[0] || {};
    const ids = group["external-ids"]?.["external-id"] || summary["external-ids"]?.["external-id"] || [];
    const doi = ids.find((item: any) => text(item["external-id-type"]).toLowerCase() === "doi");
    return { id: text(summary["put-code"]) || text(doi?.["external-id-value"]) || String(index), title: text(summary.title?.title?.value), year: year(summary["publication-date"]?.year?.value), doi: text(doi?.["external-id-value"]), source: text(summary["journal-title"]?.value) };
  }).filter((work: NormalizedOrcidWork) => work.title).sort((a: NormalizedOrcidWork, b: NormalizedOrcidWork) => (b.year || 0) - (a.year || 0)).slice(0, 2);
  return { orcidId, fullName, affiliation: affiliations[0] || "", affiliationChoices: affiliations, country, researchAreas, works, connectedAt: now, confirmedAt: null };
}

export function randomState(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}
export async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, "0")).join("");
}
