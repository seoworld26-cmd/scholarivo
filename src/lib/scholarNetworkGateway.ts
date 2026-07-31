import {
  DEFAULT_SCHOLAR_NETWORK_FLAGS,
  clearRecentlyViewed as clearLocalRecentlyViewed,
  queryScholarNetworkDirectory as queryLocalDirectory,
  readRecentlyViewedScholarIds as readLocalRecentlyViewed,
  readSavedScholarIds as readLocalSaved,
  readScholarNetworkFlags as readLocalFlags,
  recordRecentlyViewed as recordLocalRecentlyViewed,
  resolveRelationshipSummaries as resolveLocalRelationships,
  saveScholarNetworkFlags as saveLocalFlags,
  setScholarSaved as setLocalSaved,
  type NetworkDirectoryQuery,
  type NetworkDirectoryResult,
  type NetworkRecommendation,
  type ScholarNetworkFeatureFlags,
} from "@/lib/scholarNetworkRepository";
import { getSupabaseClient, repositoryMode } from "@/lib/supabaseClient";

const emptyFacets = {
  fields: [], interests: [], institutions: [], countries: [], designations: [], methods: [], industries: [],
};
export class ScholarNetworkGatewayError extends Error {
  readonly code?: string;
  readonly detail?: string;

  constructor(
    message: string,
    code?: string,
    detail?: string,
  ) {
    super(message);
    this.name = "ScholarNetworkGatewayError";
    this.code = code;
    this.detail = detail;
  }
}
const stringArray = (value: unknown): string[] =>
  Array.isArray(value) ? value.map(String).map(item => item.trim()).filter(Boolean) : [];
const safeFlags = (value: unknown): ScholarNetworkFeatureFlags => {
  const row = value && typeof value === "object" ? value as Partial<ScholarNetworkFeatureFlags> : {};
  return {
    ...DEFAULT_SCHOLAR_NETWORK_FLAGS,
    ...row,
    resultsPerPage: Math.min(24, Math.max(6, Number(row.resultsPerPage) || 12)),
  };
};
const mapServerRow = (row: any): NetworkRecommendation => ({
  scholarId: String(row.scholar_id),
  publicSlug: String(row.public_slug),
  name: String(row.display_name),
  portraitUrl: row.profile_photo_url || undefined,
  designation: String(row.designation || ""),
  affiliation: String(row.affiliation || ""),
  country: String(row.country || ""),
  researchAreas: stringArray(row.research_interests),
  hIndex: row.h_index == null ? undefined : Number(row.h_index),
  i10Index: row.i10_index == null ? undefined : Number(row.i10_index),
  hasScopus: row.has_scopus_profile === true,
  hasOrcid: row.has_orcid_profile === true,
  citationCount: row.citation_count == null ? undefined : Number(row.citation_count),
  publicationCount: row.publication_count == null ? undefined : Number(row.publication_count),
  researchFields: stringArray(row.research_fields),
  methodologicalExpertise: stringArray(row.methods),
  industryExpertise: stringArray(row.industries),
  collaborationAvailable: row.collaboration_available === true,
  recommendationMatchingEnabled: true,
  collaborationInterests: stringArray(row.collaboration_interests),
  collaborationSummary: "",
  recommendationScore: Number(row.recommendation_score) || 0,
  recommendationReasons: stringArray(row.recommendation_reasons).slice(0, 2),
  createdAt: String(row.saved_at || row.updated_at || ""),
  updatedAt: String(row.updated_at || row.saved_at || ""),
});

export async function readNetworkFlags(): Promise<ScholarNetworkFeatureFlags> {
  if (repositoryMode === "local-development") return readLocalFlags();
  const client = getSupabaseClient();
  if (!client) return { ...DEFAULT_SCHOLAR_NETWORK_FLAGS, networkEnabled: false };
  const { data, error } = await client.rpc("get_public_platform_settings");
  if (error) throw new Error("Scholar Network settings are unavailable.");
  const row = Array.isArray(data) ? data.find(item => item.key === "scholar_network") : undefined;
  if (!row) return { ...DEFAULT_SCHOLAR_NETWORK_FLAGS, networkEnabled: false };
  return safeFlags(row?.value_json);
}

export async function saveNetworkFlags(
  flags: ScholarNetworkFeatureFlags,
  updatedByScholarId: string,
): Promise<ScholarNetworkFeatureFlags> {
  const normalized = safeFlags(flags);
  if (repositoryMode === "local-development") return saveLocalFlags(normalized);
  const client = getSupabaseClient();
  if (!client) throw new Error("Supabase platform settings are unavailable.");
  const { error } = await client.from("platform_settings").upsert({
    key: "scholar_network",
    value_json: normalized,
    public_readable: true,
    updated_by: updatedByScholarId,
    updated_at: new Date().toISOString(),
  });
  if (error) throw new Error("You are not authorised to update platform Network settings.");
  return normalized;
}

export async function queryNetworkDirectory(input: NetworkDirectoryQuery): Promise<NetworkDirectoryResult> {
  if (repositoryMode === "local-development") return queryLocalDirectory(input);
  const client = getSupabaseClient();
  const limit = Math.min(24, Math.max(1, input.limit || 12));
  const offset = Math.max(0, input.offset || 0);
  const empty = (access: NetworkDirectoryResult["access"]): NetworkDirectoryResult => ({
    access, items: [], total: 0, limit, offset, facets: emptyFacets,
  });
  if (!client || (input.audience !== "networkScholar" && input.audience !== "owner")) {
    return empty("authentication-required");
  }
  const { data, error } = await client.rpc("search_scholar_network", {
    p_query: String(input.query || "").slice(0, 100),
    p_filters: input.filters || {},
    p_sort: input.sort || "recommended",
    p_limit: limit,
    p_offset: offset,
  });
  if (error) {
    if (error.code === "42501") return empty("authentication-required");
    throw new ScholarNetworkGatewayError(
      "The Scholar Network directory could not be loaded.",
      error.code,
      error.message,
    );
  }
  const rows = Array.isArray(data) ? data : [];
  const items: NetworkRecommendation[] = rows.map(mapServerRow);
  const unique = (values: string[]) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));
  return {
    access: "allowed",
    items,
    total: Number(rows[0]?.total_count) || 0,
    limit,
    offset,
    facets: {
      fields: unique(items.flatMap(item => item.researchFields)),
      interests: unique(items.flatMap(item => item.researchAreas)),
      institutions: unique(items.map(item => item.affiliation)),
      countries: unique(items.map(item => item.country)),
      designations: unique(items.map(item => item.designation)),
      methods: unique(items.flatMap(item => item.methodologicalExpertise)),
      industries: unique(items.flatMap(item => item.industryExpertise)),
    },
  };
}

export async function readSavedScholars(ownerScholarId: string): Promise<NetworkRecommendation[]> {
  if (repositoryMode === "local-development") {
    return resolveLocalRelationships(readLocalSaved(ownerScholarId)).map(item => ({
      ...item, recommendationScore: 0, recommendationReasons: [],
    }));
  }
  const client = getSupabaseClient();
  if (!client) return [];
  const { data, error } = await client.rpc("list_saved_network_scholars");
  if (error) throw new Error("Saved Scholars could not be loaded.");
  return (Array.isArray(data) ? data : []).map(mapServerRow);
}

export async function setSavedScholar(
  ownerScholarId: string,
  targetScholarId: string,
  saved: boolean,
): Promise<{ ok: boolean; saved: boolean; reason?: string }> {
  if (repositoryMode === "local-development") return setLocalSaved(ownerScholarId, targetScholarId, saved);
  if (!ownerScholarId || ownerScholarId === targetScholarId) {
    return { ok: false, saved: false, reason: "You cannot save your own profile." };
  }
  const client = getSupabaseClient();
  if (!client) return { ok: false, saved: false, reason: "Saved Scholars are unavailable." };
  const { error } = await client.rpc("set_saved_scholar", { p_target: targetScholarId, p_saved: saved });
  return error
    ? { ok: false, saved: false, reason: "The Saved Scholar change was not authorised." }
    : { ok: true, saved };
}

// Privacy-first production choice: Recently Viewed remains browser-local unless a later
// explicit opt-in setting enables the server table. It is never exposed to other scholars.
export async function recordRecentScholar(ownerScholarId: string, targetScholarId: string): Promise<void> {
  recordLocalRecentlyViewed(ownerScholarId, targetScholarId);
}

export async function readRecentScholars(ownerScholarId: string): Promise<NetworkRecommendation[]> {
  const targetIds = readLocalRecentlyViewed(ownerScholarId);
  if (repositoryMode === "local-development") {
    return resolveLocalRelationships(targetIds).map(item => ({
      ...item, recommendationScore: 0, recommendationReasons: [],
    }));
  }
  if (!targetIds.length) return [];
  const client = getSupabaseClient();
  if (!client) return [];
  const { data, error } = await client.rpc("resolve_network_scholars", { p_targets: targetIds.slice(0, 20) });
  if (error) throw new Error("Recently Viewed scholars could not be loaded.");
  return (Array.isArray(data) ? data : []).map(mapServerRow);
}

export async function clearRecentScholars(ownerScholarId: string): Promise<void> {
  clearLocalRecentlyViewed(ownerScholarId);
}
