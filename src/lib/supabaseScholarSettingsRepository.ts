import type { ScholarProfile } from "@/context/ScholarDataContext";
import {
  DEFAULT_SCHOLAR_NETWORK_PROFILE,
  normalizeScholarNetworkProfile,
  type PublicScholarIdentity,
  type PublicScholarNetworkProfile,
} from "@/lib/publicScholarRepository";
import { getSupabaseClient, repositoryMode } from "@/lib/supabaseClient";

const requireClient = () => {
  const client = getSupabaseClient();
  if (repositoryMode !== "supabase" || !client) {
    throw new Error("The authoritative Supabase scholar repository is unavailable.");
  }
  return client;
};

export async function saveAuthoritativeScholarProfile(
  scholarId: string,
  profile: ScholarProfile,
): Promise<void> {
  const client = requireClient();
  const displayName = String(profile.fullName || profile.name || "").replace(/\s+/g, " ").trim();
  if (!displayName) throw new Error("A full scholar name is required.");
  const biography = String(profile.longBio || profile.shortBio || "").trim() || null;
  const profileResearchInterests = Array.from(new Set(
    (Array.isArray(profile.researchAreas) ? profile.researchAreas : [])
      .map(value => String(value).replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim().slice(0, 48))
      .filter(Boolean),
  )).slice(0, 30);
  const visibilityRead = await client
    .from("scholar_visibility_settings")
    .select("settings_json")
    .eq("scholar_id", scholarId)
    .maybeSingle();
  if (visibilityRead.error) throw new Error("Your profile research interests could not be loaded.");
  const settings = visibilityRead.data?.settings_json && typeof visibilityRead.data.settings_json === "object"
    ? visibilityRead.data.settings_json as Record<string, unknown>
    : {};
  const [profileResult, visibilityResult, metadataResult] = await Promise.all([
    client.from("profiles").update({
      display_name: displayName,
      designation: String(profile.designation || "").trim() || null,
      affiliation: String(profile.affiliation || "").trim() || null,
      country: String(profile.country || "").trim() || null,
      biography,
      updated_at: new Date().toISOString(),
    }).eq("id", scholarId),
    client.from("scholar_visibility_settings").upsert({
      scholar_id: scholarId,
      settings_json: { ...settings, profileResearchInterests },
      updated_at: new Date().toISOString(),
    }, { onConflict: "scholar_id" }),
    client.auth.updateUser({ data: { display_name: displayName, full_name: displayName } }),
  ]);
  if (profileResult.error) throw new Error("Your authoritative profile details could not be saved.");
  if (visibilityResult.error) throw new Error("Your profile research interests could not be saved.");
  if (metadataResult.error) throw new Error("Your account display metadata could not be synchronized.");
}

export async function readAuthoritativeNetworkProfile(
  scholarId: string,
  fallback?: PublicScholarNetworkProfile,
): Promise<PublicScholarNetworkProfile> {
  const client = requireClient();
  const { data, error } = await client
    .from("scholar_network_settings")
    .select("allow_research_discovery,allow_institution_discovery,allow_collaboration_discovery,allow_recommendation_matching,primary_research_field,secondary_research_fields,research_interests,methods,industries,collaboration_enabled,collaboration_interests,collaboration_summary,collaboration_visibility,card_configuration")
    .eq("scholar_id", scholarId)
    .single();
  if (error || !data) throw new Error("Your authoritative Network discovery settings could not be refreshed.");
  const cardConfiguration = data.card_configuration && typeof data.card_configuration === "object"
    ? data.card_configuration as Record<string, unknown>
    : {};
  return normalizeScholarNetworkProfile({
    ...fallback,
    allowResearchInterestDiscovery: data.allow_research_discovery === true,
    allowInstitutionDiscovery: data.allow_institution_discovery === true,
    allowCollaborationDiscovery: data.allow_collaboration_discovery === true,
    allowRecommendationMatching: data.allow_recommendation_matching === true,
    primaryResearchField: String(data.primary_research_field || ""),
    secondaryResearchFields: data.secondary_research_fields || [],
    highlightedInterests: data.research_interests || [],
    methodologicalExpertise: data.methods || [],
    industryExpertise: data.industries || [],
    collaboration: {
      available: data.collaboration_enabled === true,
      interests: data.collaboration_interests || [],
      summary: String(data.collaboration_summary || ""),
      visibility: data.collaboration_visibility || "network",
    },
    card: {
      ...DEFAULT_SCHOLAR_NETWORK_PROFILE.card,
      ...(fallback?.card || {}),
      ...(cardConfiguration as Partial<PublicScholarNetworkProfile["card"]>),
    },
  });
}

export async function readAuthoritativePublicIdentity(
  scholarId: string,
  fallback: PublicScholarIdentity,
): Promise<PublicScholarIdentity> {
  const client = requireClient();
  const [identityResult, visibilityResult, networkProfile] = await Promise.all([
    client
      .from("scholar_public_identity")
      .select("public_slug,public_enabled,network_visible,allow_public_search,allow_search_engine_indexing,created_at,updated_at")
      .eq("scholar_id", scholarId)
      .single(),
    client
      .from("scholar_visibility_settings")
      .select("settings_json")
      .eq("scholar_id", scholarId)
      .single(),
    readAuthoritativeNetworkProfile(scholarId, fallback.networkProfile),
  ]);
  if (identityResult.error || !identityResult.data || visibilityResult.error) {
    throw new Error("Your authoritative public-profile publishing state could not be refreshed.");
  }
  const savedVisibility = visibilityResult.data?.settings_json && typeof visibilityResult.data.settings_json === "object"
    ? visibilityResult.data.settings_json as Partial<PublicScholarIdentity["visibility"]>
    : {};
  const row = identityResult.data;
  return {
    ...fallback,
    publicSlug: String(row.public_slug),
    visibility: {
      ...fallback.visibility,
      ...savedVisibility,
      publicEnabled: row.public_enabled === true,
      networkVisible: row.network_visible === true,
      allowPublicSearch: row.allow_public_search === true,
      allowSearchEngineIndexing: row.allow_search_engine_indexing === true,
    },
    networkProfile,
    createdAt: String(row.created_at || fallback.createdAt),
    updatedAt: String(row.updated_at || fallback.updatedAt),
  };
}

export async function checkAuthoritativeSlugAvailability(
  scholarId: string,
  publicSlug: string,
): Promise<boolean> {
  const client = requireClient();
  const result = await client.rpc("is_public_slug_available", {
    p_slug: publicSlug,
    p_for_scholar: scholarId,
  });
  if (result.error) throw new Error("Slug availability could not be checked.");
  return result.data === true;
}

export async function saveAuthoritativePublicIdentity(
  identity: PublicScholarIdentity,
): Promise<PublicScholarIdentity> {
  const client = requireClient();
  const { error } = await client.rpc("save_own_scholar_public_settings", {
    p_slug: identity.publicSlug,
    p_public_enabled: identity.visibility.publicEnabled,
    p_network_visible: identity.visibility.networkVisible,
    p_allow_public_search: identity.visibility.allowPublicSearch,
    p_allow_search_engine_indexing: identity.visibility.allowSearchEngineIndexing,
    p_visibility: identity.visibility,
    p_network: identity.networkProfile,
  });
  if (error) {
    throw new Error(error.code === "23505"
      ? "That public address is already reserved."
      : "Your authoritative public-profile settings could not be saved.");
  }
  const authoritative = await readAuthoritativePublicIdentity(identity.id, identity);
  const expected = normalizeScholarNetworkProfile(identity.networkProfile);
  const persistedFields = (profile: PublicScholarNetworkProfile) => ({
    allowResearchInterestDiscovery: profile.allowResearchInterestDiscovery,
    allowInstitutionDiscovery: profile.allowInstitutionDiscovery,
    allowCollaborationDiscovery: profile.allowCollaborationDiscovery,
    allowRecommendationMatching: profile.allowRecommendationMatching,
    primaryResearchField: profile.primaryResearchField,
    secondaryResearchFields: profile.secondaryResearchFields,
    highlightedInterests: profile.highlightedInterests,
    methodologicalExpertise: profile.methodologicalExpertise,
    industryExpertise: profile.industryExpertise,
    collaboration: profile.collaboration,
  });
  if (JSON.stringify(persistedFields(authoritative.networkProfile)) !== JSON.stringify(persistedFields(expected))) {
    throw new Error("Supabase saved the request but the authoritative Network settings reread did not match it.");
  }
  const expectedPublishingState = {
    publicSlug: identity.publicSlug.toLowerCase(),
    publicEnabled: identity.visibility.publicEnabled,
    networkVisible: identity.visibility.publicEnabled && identity.visibility.networkVisible,
    allowPublicSearch: identity.visibility.publicEnabled && identity.visibility.allowPublicSearch,
    allowSearchEngineIndexing: identity.visibility.publicEnabled && identity.visibility.allowSearchEngineIndexing,
  };
  const authoritativePublishingState = {
    publicSlug: authoritative.publicSlug.toLowerCase(),
    publicEnabled: authoritative.visibility.publicEnabled,
    networkVisible: authoritative.visibility.networkVisible,
    allowPublicSearch: authoritative.visibility.allowPublicSearch,
    allowSearchEngineIndexing: authoritative.visibility.allowSearchEngineIndexing,
  };
  if (JSON.stringify(authoritativePublishingState) !== JSON.stringify(expectedPublishingState)) {
    throw new Error("Supabase saved the request but the authoritative public-profile publishing state did not match it.");
  }
  return authoritative;
}
