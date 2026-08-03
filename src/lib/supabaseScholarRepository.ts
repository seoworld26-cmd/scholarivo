import {
  createPublicScholarIdentity,
  normalizePublicScholarIdentity,
  type PublicScholarBundle,
} from "@/lib/publicScholarRepository";
import { SCHOLARIVO_DEFAULT_DESIGN_SETTINGS } from "@/lib/platformDesignSettings";
import { getSupabaseClient, repositoryMode } from "@/lib/supabaseClient";
import { displayCountry } from "@/lib/countryDisplay";

const object = (value: unknown): Record<string, any> =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, any> : {};
const array = (value: unknown): any[] => Array.isArray(value) ? value : [];

export async function resolveSupabaseScholarBundle(publicSlug: string): Promise<PublicScholarBundle | null> {
  if (repositoryMode !== "supabase") return null;
  const client = getSupabaseClient();
  if (!client) return null;
  const [bundleResult, canonicalResult] = await Promise.all([
    client.rpc("resolve_scholar_bundle", { p_slug: publicSlug }),
    client.rpc("resolve_scholar_canonical_profile", { p_slug: publicSlug }),
  ]);
  const { data, error } = bundleResult;
  if (error || canonicalResult.error) throw new Error("The scholar profile could not be loaded.");
  if (!data) return null;
  const response = object(data);
  const sourceIdentity = object(response.identity);
  const visibility = object(response.visibility);
  const networkProfile = object(response.networkProfile);
  const base = createPublicScholarIdentity({
    id: String(sourceIdentity.id),
    userId: "",
    displayName: String(sourceIdentity.displayName || "Scholar"),
    publicSlug: `server-${String(sourceIdentity.id).replace(/[^a-z0-9]/gi, "").slice(0, 16).toLowerCase()}`,
    preserveExistingPublicAccess: true,
  }, undefined);
  const identity = normalizePublicScholarIdentity({
    id: String(sourceIdentity.id),
    userId: "",
    publicSlug: String(sourceIdentity.publicSlug),
    displayName: String(sourceIdentity.displayName),
    status: sourceIdentity.status === "active" ? "active" : sourceIdentity.status === "deleted" ? "deleted" : "suspended",
    visibility: {
      ...base.visibility,
      ...visibility,
      publicEnabled: sourceIdentity.publicEnabled === true,
      networkVisible: sourceIdentity.networkVisible === true,
      allowPublicSearch: sourceIdentity.allowPublicSearch === true,
      allowSearchEngineIndexing: sourceIdentity.allowSearchEngineIndexing === true,
    },
    networkProfile: { ...base.networkProfile, ...networkProfile },
    createdAt: String(sourceIdentity.createdAt || ""),
    updatedAt: String(sourceIdentity.updatedAt || ""),
  }, base);
  const canonical = object(canonicalResult.data);
  const profile: Record<string, any> = {
    ...object(response.profile),
    country: displayCountry(object(response.profile).country),
    researchAreas: array(canonical.researchAreas).map(String),
    googleScholar: String(canonical.googleScholar || ""),
    orcid: String(canonical.orcid || ""),
    scopus: String(canonical.scopus || ""),
  };
  const profilePhotoPath = String(profile.profilePhotoUrl || "");
  let profilePhotoUrl: string | undefined;
  if (profilePhotoPath) {
    if (/^https:\/\//i.test(profilePhotoPath)) {
      profilePhotoUrl = profilePhotoPath;
    } else {
      const signed = await client.storage
        .from("scholar-public-assets")
        .createSignedUrl(profilePhotoPath, 60 * 60);
      if (!signed.error) profilePhotoUrl = signed.data.signedUrl;
    }
  }
  const content = object(response.content);
  const metrics = object(response.metrics);
  const researchMetrics = {
    scholarId: identity.id,
    hIndex: metrics.h_index,
    googleScholarHIndex: metrics.h_index,
    i10Index: metrics.i10_index,
    googleScholarI10Index: metrics.i10_index,
    totalCitations: metrics.citation_count,
    googleScholarTotalCitations: metrics.citation_count,
    totalPublications: metrics.publication_count,
  };
  return {
    identity,
    scholarProfile: { ...profile, scholarId: identity.id },
    researchMetrics,
    citationGrowthGS: [],
    citationGrowthScopus: [],
    publications: array(content.publication).map(item => ({ ...item, scholarId: identity.id })),
    projects: array(content.project).map(item => ({ ...item, scholarId: identity.id })),
    innovations: [],
    teachingCourses: [],
    experience: array(canonical.affiliations),
    awards: [],
    galleryItems: [],
    impactSnapshots: [],
    blogPosts: [],
    featureSettings: {},
    appearanceSettings: {},
    networkSettings: networkProfile,
    designSettings: SCHOLARIVO_DEFAULT_DESIGN_SETTINGS,
    portraitUrl: profilePhotoUrl,
  };
}
