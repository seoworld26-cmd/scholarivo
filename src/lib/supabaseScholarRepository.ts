import {
  createPublicScholarIdentity,
  normalizePublicScholarIdentity,
  type PublicScholarBundle,
} from "@/lib/publicScholarRepository";
import { SCHOLARIVO_DEFAULT_DESIGN_SETTINGS } from "@/lib/platformDesignSettings";
import { getSupabaseClient, repositoryMode } from "@/lib/supabaseClient";
import { displayCountry } from "@/lib/countryDisplay";
import { configuredOrcidProfileUrl } from "@/lib/orcidProfileUrl";
import { backfillPublicationSequenceNumbers } from "@/lib/publicationSequence";

const object = (value: unknown): Record<string, any> =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, any> : {};
const array = (value: unknown): any[] => Array.isArray(value) ? value : [];

export async function setOwnPublicationPublicVisibility(
  scholarId: string,
  canonicalRecordId: string,
  publication: Record<string, any>,
  makePublic: boolean,
) {
  if (repositoryMode !== "supabase") throw new Error("Canonical publication persistence is unavailable.");
  const client = getSupabaseClient();
  if (!client || !scholarId || !canonicalRecordId) throw new Error("Canonical publication persistence is unavailable.");
  const { canonicalRecordId: _canonicalRecordId, ...publicationPayload } = publication;
  const payload = {
    ...publicationPayload,
    showOnHomepage: makePublic,
    hidden: !makePublic,
    visibility: makePublic ? "public" : "private",
    status: makePublic ? "Published" : "Draft",
  };
  const result = await client.from("scholar_content_records").update({
    visibility: makePublic ? "public" : "private",
    publication_status: makePublic ? "published" : "draft",
    payload,
    updated_at: new Date().toISOString(),
  }).eq("id", canonicalRecordId).eq("scholar_id", scholarId).eq("content_type", "publication").select("id,visibility,publication_status,payload").single();
  if (result.error || !result.data) throw new Error("Publication visibility could not be saved.");
  return {
    ...object(result.data.payload),
    canonicalRecordId: String(result.data.id),
    visibility: result.data.visibility === "public" ? "public" : "private",
    status: result.data.publication_status === "published" ? "Published" : "Draft",
    showOnHomepage: result.data.visibility === "public" && result.data.publication_status === "published",
    hidden: result.data.visibility !== "public" || result.data.publication_status !== "published",
  };
}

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
    orcid: configuredOrcidProfileUrl(String(canonical.orcid || "")),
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
    lastGoogleScholarSyncAt: metrics.google_scholar_last_synced_at,
    nextGoogleScholarSyncAt: metrics.google_scholar_next_sync_at,
    googleScholarSyncStatus: metrics.google_scholar_sync_status,
    googleScholarSyncSource: metrics.google_scholar_sync_source,
    googleScholarSyncError: metrics.google_scholar_sync_error,
    scopusTotalCitations: metrics.scopus_citation_count,
    scopusHIndex: metrics.scopus_h_index,
    scopusDocuments: metrics.scopus_document_count,
    lastScopusSyncAt: metrics.scopus_last_synced_at,
    nextScopusSyncAt: metrics.scopus_next_sync_at,
    scopusSyncStatus: metrics.scopus_sync_status,
    scopusSyncSource: metrics.scopus_sync_source,
    scopusSyncError: metrics.scopus_sync_error,
  };
  return {
    identity,
    scholarProfile: { ...profile, scholarId: identity.id },
    researchMetrics,
    citationGrowthGS: [],
    citationGrowthScopus: [],
    publications: backfillPublicationSequenceNumbers(array(content.publication).map(item => ({ ...item, scholarId: identity.id }))),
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
