import { listPublicScholarSummaries, readPublicScholarRegistry, validatePublicSlug, type PublicScholarSummary, type StorageLike } from "@/lib/publicScholarRepository";
import type { ScholarAudience } from "@/lib/scholarVisibility";

export const SCHOLAR_NETWORK_FLAGS_KEY = "scholarivo_network_feature_flags_v1";
const SAVED_PREFIX = "scholarivo_saved_scholars_v1:";
const RECENT_PREFIX = "scholarivo_recent_scholars_v1:";
const ANALYTICS_PREFIX = "scholarivo_network_events_v1:";

export interface ScholarNetworkFeatureFlags { networkEnabled: boolean; publicScholarSearchEnabled: boolean; savedScholarsEnabled: boolean; followingEnabled: boolean; recommendationsEnabled: boolean; collaborationDiscoveryEnabled: boolean; profileReportingEnabled: boolean; resultsPerPage: number; }
export const DEFAULT_SCHOLAR_NETWORK_FLAGS: ScholarNetworkFeatureFlags = { networkEnabled: true, publicScholarSearchEnabled: true, savedScholarsEnabled: true, followingEnabled: false, recommendationsEnabled: true, collaborationDiscoveryEnabled: true, profileReportingEnabled: false, resultsPerPage: 12 };
export type NetworkSort = "recommended" | "relevance" | "name-asc" | "name-desc" | "updated" | "h-index" | "publications" | "citations";
export interface NetworkFilters { field?: string; interest?: string; institution?: string; country?: string; designation?: string; collaboration?: boolean; scopus?: boolean; orcid?: boolean; minHIndex?: number; minPublications?: number; method?: string; industry?: string; }
export interface NetworkDirectoryQuery { viewerScholarId: string; audience: ScholarAudience; query?: string; filters?: NetworkFilters; sort?: NetworkSort; offset?: number; limit?: number; }
export interface NetworkRecommendation extends PublicScholarSummary { recommendationScore: number; recommendationReasons: string[]; }
export interface NetworkDirectoryResult { access: "allowed" | "authentication-required" | "disabled"; items: NetworkRecommendation[]; total: number; offset: number; limit: number; facets: { fields: string[]; interests: string[]; institutions: string[]; countries: string[]; designations: string[]; methods: string[]; industries: string[] }; }

const browserStorage = (): StorageLike | undefined => typeof window === "undefined" ? undefined : window.localStorage;
const parse = <T,>(storage: StorageLike | undefined, key: string, fallback: T): T => { if (!storage) return fallback; try { return JSON.parse(storage.getItem(key) || "null") ?? fallback; } catch { return fallback; } };
const normalizeSearch = (value: unknown) => String(value || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 100);
const normalizedEqual = (left: unknown, right: unknown) => normalizeSearch(left) === normalizeSearch(right);
const finite = (value: unknown) => Number.isFinite(Number(value)) ? Number(value) : undefined;
const uniqueSorted = (values: unknown[]): string[] => { const entries = values.map((value): [string, string] => [normalizeSearch(value), String(value || "").trim()]).filter(([key]) => Boolean(key)); return Array.from(new Map<string, string>(entries).values()).sort((a, b) => a.localeCompare(b)); };

export function readScholarNetworkFlags(storage: StorageLike | undefined = browserStorage()): ScholarNetworkFeatureFlags {
  const value = parse<Partial<ScholarNetworkFeatureFlags>>(storage, SCHOLAR_NETWORK_FLAGS_KEY, {}); return { ...DEFAULT_SCHOLAR_NETWORK_FLAGS, ...value, resultsPerPage: Math.min(24, Math.max(6, Number(value.resultsPerPage) || 12)) };
}

export function saveScholarNetworkFlags(value: Partial<ScholarNetworkFeatureFlags>, storage: StorageLike | undefined = browserStorage()): ScholarNetworkFeatureFlags {
  const next = readScholarNetworkFlags({ getItem: () => JSON.stringify(value), setItem: () => undefined });
  storage?.setItem(SCHOLAR_NETWORK_FLAGS_KEY, JSON.stringify(next));
  return next;
}

export function isNetworkProfileComplete(summary: PublicScholarSummary): boolean {
  return Boolean(summary.name.trim() && validatePublicSlug(summary.publicSlug).valid && (summary.affiliation || summary.designation || summary.researchAreas.length || finite(summary.publicationCount)));
}

function recommendation(summary: PublicScholarSummary, viewer: PublicScholarSummary | undefined): { score: number; reasons: string[] } {
  if (!summary.recommendationMatchingEnabled || viewer?.recommendationMatchingEnabled === false) return { score: 0, reasons: [] };
  if (!viewer) return { score: summary.collaborationAvailable ? 2 : 0, reasons: summary.collaborationAvailable ? ["Open to academic collaboration"] : [] };
  const overlap = (left: string[], right: string[]) => left.filter(value => right.some(other => normalizedEqual(value, other)));
  const interests = overlap(summary.researchAreas, viewer.researchAreas); const fields = overlap(summary.researchFields, viewer.researchFields); const methods = overlap(summary.methodologicalExpertise, viewer.methodologicalExpertise);
  const reasons: string[] = []; let score = interests.length * 8 + fields.length * 7 + methods.length * 4;
  if (interests.length) reasons.push(`Shares ${interests.length} research interest${interests.length === 1 ? "" : "s"}`);
  if (fields.length) reasons.push(`Similar research field: ${fields[0]}`);
  if (methods.length) reasons.push(`Shared method: ${methods[0]}`);
  if (summary.collaborationAvailable) { score += 3; reasons.push("Open to academic collaboration"); }
  if (summary.affiliation && normalizedEqual(summary.affiliation, viewer.affiliation)) score += 1;
  if (summary.country && normalizedEqual(summary.country, viewer.country)) score += 1;
  return { score, reasons: reasons.slice(0, 2) };
}

export function queryScholarNetworkDirectory(input: NetworkDirectoryQuery, storage: StorageLike | undefined = browserStorage()): NetworkDirectoryResult {
  const flags = readScholarNetworkFlags(storage); const limit = Math.min(48, Math.max(1, input.limit || flags.resultsPerPage)); const offset = Math.max(0, input.offset || 0);
  const empty = (access: NetworkDirectoryResult["access"]): NetworkDirectoryResult => ({ access, items: [], total: 0, offset, limit, facets: { fields: [], interests: [], institutions: [], countries: [], designations: [], methods: [], industries: [] } });
  if (!flags.networkEnabled) return empty("disabled");
  if (input.audience !== "networkScholar" && input.audience !== "owner") return empty("authentication-required");
  const all = listPublicScholarSummaries({ audience: "networkScholar", limit: 48 }, storage).items.filter(isNetworkProfileComplete).map(item => flags.collaborationDiscoveryEnabled ? item : { ...item, collaborationAvailable: false, collaborationInterests: [], collaborationSummary: "" });
  const viewer = all.find(item => item.scholarId === input.viewerScholarId); const eligible = all.filter(item => item.scholarId !== input.viewerScholarId);
  const facets = { fields: uniqueSorted(eligible.flatMap(item => item.researchFields)), interests: uniqueSorted(eligible.flatMap(item => item.researchAreas)), institutions: uniqueSorted(eligible.map(item => item.affiliation).filter(Boolean)), countries: uniqueSorted(eligible.map(item => item.country).filter(Boolean)), designations: uniqueSorted(eligible.map(item => item.designation).filter(Boolean)), methods: uniqueSorted(eligible.flatMap(item => item.methodologicalExpertise)), industries: uniqueSorted(eligible.flatMap(item => item.industryExpertise)) };
  const query = normalizeSearch(input.query); const f = input.filters || {};
  let rows = eligible.map(item => { const rec = flags.recommendationsEnabled ? recommendation(item, viewer) : { score: 0, reasons: [] }; const searchable = normalizeSearch([item.name, item.designation, item.affiliation, item.country, ...item.researchFields, ...item.researchAreas, ...item.methodologicalExpertise, ...item.industryExpertise, ...item.collaborationInterests].join(" ")); const relevance = query ? query.split(" ").reduce((score, token) => score + (normalizeSearch(item.name).includes(token) ? 8 : searchable.includes(token) ? 2 : 0), 0) : 0; return { ...item, recommendationScore: rec.score + relevance, recommendationReasons: rec.reasons, _searchable: searchable }; }).filter(item => !query || query.split(" ").every(token => item._searchable.includes(token)));
  rows = rows.filter(item => !f.field || item.researchFields.some(value => normalizedEqual(value, f.field))).filter(item => !f.interest || item.researchAreas.some(value => normalizedEqual(value, f.interest))).filter(item => !f.institution || normalizedEqual(item.affiliation, f.institution)).filter(item => !f.country || normalizedEqual(item.country, f.country)).filter(item => !f.designation || normalizedEqual(item.designation, f.designation)).filter(item => !f.method || item.methodologicalExpertise.some(value => normalizedEqual(value, f.method))).filter(item => !f.industry || item.industryExpertise.some(value => normalizedEqual(value, f.industry))).filter(item => !f.collaboration || item.collaborationAvailable).filter(item => !f.scopus || item.hasScopus).filter(item => !f.orcid || item.hasOrcid).filter(item => f.minHIndex == null || (item.hIndex != null && item.hIndex >= f.minHIndex)).filter(item => f.minPublications == null || (item.publicationCount != null && item.publicationCount >= f.minPublications));
  const sort = input.sort || (query ? "relevance" : "recommended"); const byName = (a: PublicScholarSummary, b: PublicScholarSummary) => a.name.localeCompare(b.name) || a.scholarId.localeCompare(b.scholarId);
  rows.sort((a, b) => sort === "name-asc" ? byName(a, b) : sort === "name-desc" ? byName(b, a) : sort === "updated" ? new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime() || byName(a, b) : sort === "h-index" ? (b.hIndex ?? -1) - (a.hIndex ?? -1) || byName(a, b) : sort === "publications" ? (b.publicationCount ?? -1) - (a.publicationCount ?? -1) || byName(a, b) : sort === "citations" ? (b.citationCount ?? -1) - (a.citationCount ?? -1) || byName(a, b) : b.recommendationScore - a.recommendationScore || byName(a, b));
  return { access: "allowed", items: rows.slice(offset, offset + limit).map(({ _searchable: _removed, ...item }) => item), total: rows.length, offset, limit, facets };
}

interface ScholarRelationship { scholarId: string; createdAt: string; }
const relationshipKey = (prefix: string, ownerId: string) => `${prefix}${ownerId}`;
export function readSavedScholarIds(ownerScholarId: string, storage: StorageLike | undefined = browserStorage()): string[] { if (!readScholarNetworkFlags(storage).savedScholarsEnabled) return []; return parse<ScholarRelationship[]>(storage, relationshipKey(SAVED_PREFIX, ownerScholarId), []).map(item => item.scholarId); }
export function setScholarSaved(ownerScholarId: string, savedScholarId: string, saved: boolean, storage: StorageLike | undefined = browserStorage()): { ok: boolean; saved: boolean; reason?: string } { if (!storage || !ownerScholarId || !savedScholarId || !readScholarNetworkFlags(storage).savedScholarsEnabled) return { ok: false, saved: false, reason: "Saved scholars are unavailable." }; if (ownerScholarId === savedScholarId) return { ok: false, saved: false, reason: "You cannot save your own profile." }; const key = relationshipKey(SAVED_PREFIX, ownerScholarId); const rows = parse<ScholarRelationship[]>(storage, key, []); const filtered = rows.filter(item => item.scholarId !== savedScholarId); if (saved) filtered.unshift({ scholarId: savedScholarId, createdAt: new Date().toISOString() }); storage.setItem(key, JSON.stringify(filtered.slice(0, 100))); return { ok: true, saved }; }
export function recordRecentlyViewed(ownerScholarId: string, viewedScholarId: string, storage: StorageLike | undefined = browserStorage()): void { if (!storage || !ownerScholarId || ownerScholarId === viewedScholarId) return; const key = relationshipKey(RECENT_PREFIX, ownerScholarId); const rows = parse<ScholarRelationship[]>(storage, key, []).filter(item => item.scholarId !== viewedScholarId); storage.setItem(key, JSON.stringify([{ scholarId: viewedScholarId, createdAt: new Date().toISOString() }, ...rows].slice(0, 8))); }
export function readRecentlyViewedScholarIds(ownerScholarId: string, storage: StorageLike | undefined = browserStorage()): string[] { return parse<ScholarRelationship[]>(storage, relationshipKey(RECENT_PREFIX, ownerScholarId), []).map(item => item.scholarId); }
export function clearRecentlyViewed(ownerScholarId: string, storage: StorageLike | undefined = browserStorage()): void { storage?.setItem(relationshipKey(RECENT_PREFIX, ownerScholarId), "[]"); }
export function resolveRelationshipSummaries(ids: string[], storage: StorageLike | undefined = browserStorage()): PublicScholarSummary[] { const byId = new Map(listPublicScholarSummaries({ audience: "networkScholar", limit: 48 }, storage).items.map(item => [item.scholarId, item])); return ids.map(id => byId.get(id)).filter((value): value is PublicScholarSummary => Boolean(value)); }
export function recordNetworkEvent(ownerScholarId: string, event: string, scholarId?: string, storage: StorageLike | undefined = browserStorage()): void { if (!storage || !ownerScholarId || !["network_viewed", "scholar_search", "filter_applied", "card_opened", "scholar_saved", "scholar_unsaved"].includes(event)) return; const key = relationshipKey(ANALYTICS_PREFIX, ownerScholarId); const rows = parse<any[]>(storage, key, []); storage.setItem(key, JSON.stringify([...rows, { event, scholarId, at: new Date().toISOString() }].slice(-100))); }
export function eligibleNetworkScholarIds(storage: StorageLike | undefined = browserStorage()): string[] { return readPublicScholarRegistry(storage).filter(identity => identity.status === "active" && identity.visibility.publicEnabled && identity.visibility.networkVisible).map(identity => identity.id); }
