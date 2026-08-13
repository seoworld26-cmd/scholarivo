import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { backfillPublicationSequenceNumbers, preservePublicationSequenceNumbers } from "@/lib/publicationSequence";
import { INITIAL_SCHOLAR_BOOTSTRAP_STATE, getScholarPublicationRuntimeDiagnostics, loadScholarPublications, resolveActiveScholarIdentity, saveScholarPublications } from "@/lib/scholarPublicationRepository";
import { createPublicScholarIdentity, migrateLegacyGeneratedTitleSlug, normalizePublicScholarIdentity, readActivePublicIdentity, saveActivePublicIdentity, type PublicScholarIdentity } from "@/lib/publicScholarRepository";
import { useAuthentication } from "@/context/CurrentUserContext";
import { getSupabaseClient, repositoryMode } from "@/lib/supabaseClient";
import { displayCountry } from "@/lib/countryDisplay";
import { configuredOrcidProfileUrl } from "@/lib/orcidProfileUrl";
import {
  scholarProfile as initialProfile,
  researchMetrics as initialMetrics,
  publications as initialPublications,
  projects as initialProjects,
  innovations as initialInnovations,
  teachingCourses as initialTeaching,
  experience as initialExperience,
  awards as initialAwards,
  galleryItems as initialGallery,
  collaborationRequests as initialCollaborations,
} from "@/data/mockData";

export interface ScholarProfile {
  name: string;
  fullName: string;
  titlePrefix: string;
  designation: string;
  affiliation: string;
  country: string;
  email: string;
  phone: string;
  whatsapp: string;
  facebook: string;
  linkedin: string;
  xProfile: string;
  researchGate: string;
  googleScholar: string;
  orcid: string;
  scopus: string;
  wos: string;
  personalWebsite: string;
  shortBio: string;
  longBio: string;
  personalStatement: string;
  researchAreas: string[];
  publicationNameVariants?: string[];
}

export interface ResearchMetrics {
  totalPublications: number;
  scopusPublications: number;
  wosPublications: number;
  esciPublications: number;
  sciPublications: number;
  peerReviewed: number;
  otherIndexed: number;
  q1Publications: number;
  q2Publications: number;
  q3Publications: number;
  q4Publications: number;
  totalCitations: number;
  hIndex: number;
  i10Index: number;
  scopusTotalCitations?: number;
  scopusHIndex?: number;
  scopusDocuments?: number;
  lastScopusSyncAt?: string;
  nextScopusSyncAt?: string;
  scopusSyncStatus?: "ready" | "synced" | "error";
  scopusSyncSource?: string;
  scopusSyncError?: string;
  ongoingProjects: number;
  completedProjects: number;
  studentsSupervised: number;
  collaborationCountries: string[];
  googleScholarTotalCitations?: number;
  googleScholarHIndex?: number;
  googleScholarI10Index?: number;
  googleScholarSinceYear?: number;
  googleScholarSinceCitations?: number;
  googleScholarSinceHIndex?: number;
  googleScholarSinceI10Index?: number;
  lastGoogleScholarSyncAt?: string;
  nextGoogleScholarSyncAt?: string;
  googleScholarSyncStatus?: "ready" | "synced" | "error";
  googleScholarSyncSource?: string;
  googleScholarSyncError?: string;
}

export interface FeatureSettings {
  downloadStudio: boolean;
  blogStudio: boolean;
  blogPublic: boolean;
  allowBlogSharing: boolean;
  allowNetworkTagging: boolean;
  aiCvGenerator: boolean;
  aiBlogWriter: boolean;
}

export interface BlogPost {
  id: string;
  title: string;
  slug: string;
  summary: string;
  coverImage: string;
  category: string;
  tags: string[];
  content: string;
  relatedPublicationId?: string;
  relatedProjectId?: string;
  seoTitle: string;
  metaDescription: string;
  status: "Draft" | "Published";
  visibility: "Public" | "Connected Scholars Only" | "Private";
  taggedScholars?: string[];
  viewsCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface CitationYear {
  year: number;
  citations: number | string;
  origin?: "Synced" | "Imported" | "Derived from snapshots" | "Manual";
}

export interface NetworkSettings {
  joinNetwork: boolean;
  allowConnections: boolean;
  allowCollaborations: boolean;
  showEmailConnected: boolean;
  showWhatsAppConnected: boolean;
  showInterestsNetwork: boolean;
  showPublicationsConnected: boolean;
  showProjectsConnected: boolean;
  showExperienceConnected: boolean;
  showAwardsConnected: boolean;
  showGalleryConnected: boolean;
  profileVisibility: "public" | "connected" | "private";
}

export interface AppearanceSettings {
  theme: "light" | "dark" | "system";
  headingSize: string;
  bodySize: string;
  fontStyle: string;
  spacing: string;
  primaryColor: string;
  accentColor: string;
  visibleSections: string[];
}

export interface AccountSettings {
  loginEmail: string;
  displayName: string;
}

export interface BillingPlan {
  planId: "starter" | "professional" | "premium";
}

export interface ScholarDataContextType {
  dataAuthorityReady: boolean;
  dataAuthorityError?: string;
  activeAccountId: string;
  activeProfileId: string;
  publicationStorageNamespace: string;
  demonstrationFallbackUsed: boolean;
  publicIdentity: PublicScholarIdentity;
  setPublicIdentity: React.Dispatch<React.SetStateAction<PublicScholarIdentity>>;
  scholarProfile: ScholarProfile;
  setScholarProfile: React.Dispatch<React.SetStateAction<ScholarProfile>>;
  researchMetrics: ResearchMetrics;
  setResearchMetrics: React.Dispatch<React.SetStateAction<ResearchMetrics>>;
  citationGrowthGS: CitationYear[];
  setCitationGrowthGS: React.Dispatch<React.SetStateAction<CitationYear[]>>;
  citationGrowthScopus: CitationYear[];
  setCitationGrowthScopus: React.Dispatch<React.SetStateAction<CitationYear[]>>;
  publications: any[];
  setPublications: React.Dispatch<React.SetStateAction<any[]>>;
  projects: any[];
  setProjects: React.Dispatch<React.SetStateAction<any[]>>;
  innovations: any[];
  setInnovations: React.Dispatch<React.SetStateAction<any[]>>;
  teachingCourses: any[];
  setTeachingCourses: React.Dispatch<React.SetStateAction<any[]>>;
  experience: any[];
  setExperience: React.Dispatch<React.SetStateAction<any[]>>;
  awards: any[];
  setAwards: React.Dispatch<React.SetStateAction<any[]>>;
  galleryItems: any[];
  setGalleryItems: React.Dispatch<React.SetStateAction<any[]>>;
  collaborationRequests: any[];
  setCollaborationRequests: React.Dispatch<React.SetStateAction<any[]>>;
  networkScholars: any[];
  setNetworkScholars: React.Dispatch<React.SetStateAction<any[]>>;
  impactSnapshots: any[];
  setImpactSnapshots: React.Dispatch<React.SetStateAction<any[]>>;
  networkSettings: NetworkSettings;
  setNetworkSettings: React.Dispatch<React.SetStateAction<NetworkSettings>>;
  appearanceSettings: AppearanceSettings;
  setAppearanceSettings: React.Dispatch<React.SetStateAction<AppearanceSettings>>;
  accountSettings: AccountSettings;
  setAccountSettings: React.Dispatch<React.SetStateAction<AccountSettings>>;
  billingPlan: BillingPlan;
  setBillingPlan: React.Dispatch<React.SetStateAction<BillingPlan>>;
  resetData: () => void;
  // Network persistent arrays
  availableScholars: any[];
  setAvailableScholars: React.Dispatch<React.SetStateAction<any[]>>;
  connectedScholars: any[];
  setConnectedScholars: React.Dispatch<React.SetStateAction<any[]>>;
  requestsSent: any[];
  setRequestsSent: React.Dispatch<React.SetStateAction<any[]>>;
  receivedConnectionRequests: any[];
  setReceivedConnectionRequests: React.Dispatch<React.SetStateAction<any[]>>;
  blockedScholars: any[];
  setBlockedScholars: React.Dispatch<React.SetStateAction<any[]>>;
  hiddenScholars: any[];
  setHiddenScholars: React.Dispatch<React.SetStateAction<any[]>>;
  // Submitted public contact messages
  contactMessages: any[];
  setContactMessages: React.Dispatch<React.SetStateAction<any[]>>;
  defaultCitationSource: "Google Scholar" | "Scopus";
  setDefaultCitationSource: React.Dispatch<React.SetStateAction<"Google Scholar" | "Scopus">>;
  featureSettings: FeatureSettings;
  setFeatureSettings: React.Dispatch<React.SetStateAction<FeatureSettings>>;
  blogPosts: BlogPost[];
  setBlogPosts: React.Dispatch<React.SetStateAction<BlogPost[]>>;
  showPublicCitationAsOfDate: boolean;
  setShowPublicCitationAsOfDate: React.Dispatch<React.SetStateAction<boolean>>;
}

const ScholarDataContext = createContext<ScholarDataContextType | undefined>(undefined);

function getStorageItem<T>(key: string, defaultValue: T): T {
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : defaultValue;
  } catch {
    return defaultValue;
  }
}

function getStorageArray<T>(key: string, defaultValue: T[] = []): T[] {
  const value = getStorageItem<unknown>(key, defaultValue);
  if (Array.isArray(value)) return value as T[];
  if (import.meta.env.DEV) console.warn(`[Scholar Data] ${key} did not contain an array; using a safe in-memory fallback without changing storage.`, value);
  return defaultValue;
}

// One-time seeding of demo data for a genuinely empty local prototype only.
// Historical network cleanup previously ran on every module load and could remove user data;
// that destructive startup migration has been retired.
const isSeeded = localStorage.getItem("scholarivo_demo_seeded");
if (
  repositoryMode === "local-development" &&
  isSeeded !== "true" &&
  INITIAL_SCHOLAR_BOOTSTRAP_STATE.demonstrationFallbackUsed
) {
  localStorage.setItem("scholar_profile", JSON.stringify({
    ...initialProfile,
    name: "Dr. Muhammad Ahmad",
    fullName: "Dr. Muhammad Ahmad",
  }));
  localStorage.setItem("research_metrics", JSON.stringify({
    ...initialMetrics,
    scopusTotalCitations: (initialMetrics as any).scopusTotalCitations ?? 320,
    scopusHIndex: (initialMetrics as any).scopusHIndex ?? 9,
  }));
  localStorage.setItem("citation_growth_gs", JSON.stringify([
    { year: 2019, citations: 20 },
    { year: 2020, citations: 60 },
    { year: 2021, citations: 120 },
    { year: 2022, citations: 210 },
    { year: 2023, citations: 310 },
    { year: 2024, citations: 387 },
    { year: 2025, citations: 410 },
    { year: 2026, citations: 450 },
  ]));
  localStorage.setItem("citation_growth_scopus", JSON.stringify([
    { year: 2019, citations: 15 },
    { year: 2020, citations: 45 },
    { year: 2021, citations: 80 },
    { year: 2022, citations: 140 },
    { year: 2023, citations: 210 },
    { year: 2024, citations: 270 },
    { year: 2025, citations: 290 },
    { year: 2026, citations: 320 },
  ]));
  localStorage.setItem("publications_list", JSON.stringify(initialPublications));
  localStorage.setItem("projects_list", JSON.stringify(initialProjects));
  localStorage.setItem("innovations_list", JSON.stringify(initialInnovations));
  localStorage.setItem("teaching_list", JSON.stringify(initialTeaching));
  localStorage.setItem("experience_list", JSON.stringify(initialExperience));
  localStorage.setItem("awards_list", JSON.stringify(initialAwards));
  localStorage.setItem("gallery_list", JSON.stringify(initialGallery));
  localStorage.setItem("collaborations_list", JSON.stringify(initialCollaborations));
  localStorage.setItem("impact_snapshots", JSON.stringify([
    {
      id: 1,
      date: "2026-06-01",
      totalCitations: 214,
      hIndex: 5,
      i10Index: 2,
      citationsByYear: [
        { year: 2023, citations: 120 },
        { year: 2024, citations: 180 },
        { year: 2025, citations: 214 }
      ],
      source: "Google Scholar",
    },
    {
      id: 2,
      date: "2026-05-15",
      totalCitations: 64,
      hIndex: 2,
      i10Index: 0,
      citationsByYear: [
        { year: 2023, citations: 30 },
        { year: 2024, citations: 50 },
        { year: 2025, citations: 64 }
      ],
      source: "Scopus",
    }
  ]));
  localStorage.setItem("network_settings", JSON.stringify({
    joinNetwork: true,
    allowConnections: true,
    allowCollaborations: true,
    showEmailConnected: false,
    showWhatsAppConnected: true,
    showInterestsNetwork: true,
    showPublicationsConnected: true,
    showProjectsConnected: true,
    showExperienceConnected: true,
    showAwardsConnected: true,
    showGalleryConnected: true,
    profileVisibility: "public",
  }));
  localStorage.setItem("appearance_settings", JSON.stringify({
    theme: "light",
    headingSize: "Medium",
    bodySize: "Medium",
    fontStyle: "Modern",
    spacing: "Comfortable",
    primaryColor: "Blue",
    accentColor: "Cyan",
    visibleSections: [
      "Profile Header",
      "Research Impact",
      "Recent Publications",
      "Active Projects",
      "Innovations",
      "Teaching",
      "Awards",
      "Gallery",
      "Contact",
    ],
  }));
  localStorage.setItem("account_settings", JSON.stringify({
    loginEmail: "",
    displayName: "Dr. Muhammad Ahmad",
  }));
  localStorage.setItem("billing_plan", JSON.stringify({ planId: "starter" }));
  
  // Seed network states as completely empty arrays
  localStorage.setItem("available_scholars", JSON.stringify([]));
  localStorage.setItem("connected_scholars", JSON.stringify([]));
  localStorage.setItem("requests_sent", JSON.stringify([]));
  localStorage.setItem("received_connection_requests", JSON.stringify([]));
  localStorage.setItem("blocked_scholars", JSON.stringify([]));
  localStorage.setItem("hidden_scholars", JSON.stringify([]));
  localStorage.setItem("contact_messages", JSON.stringify([]));

  localStorage.setItem("scholarivo_demo_seeded", "true");
}

export function ScholarDataProvider({ children }: { children: React.ReactNode }) {
  const activeIdentity = resolveActiveScholarIdentity();
  const authentication = useAuthentication();
  const currentUser = authentication.user;
  const localPersistenceEnabled = authentication.mode === "local-development";
  const [dataAuthorityReady, setDataAuthorityReady] = useState(localPersistenceEnabled);
  const [dataAuthorityError, setDataAuthorityError] = useState<string>();
  const [publicIdentity, setPublicIdentity] = useState<PublicScholarIdentity>(() => {
    const existing = readActivePublicIdentity();
    const profile = getStorageItem<Partial<ScholarProfile>>("scholar_profile", initialProfile);
    const created = createPublicScholarIdentity({ id: activeIdentity.profileId, userId: currentUser.id, displayName: String(profile.fullName || profile.name || activeIdentity.displayName), preserveExistingPublicAccess: true });
    if (existing && existing.id === activeIdentity.profileId) {
      const normalized = normalizePublicScholarIdentity(existing, created);
      // Old local prototypes predate the current user identity and can retain an obsolete userId.
      // Reconcile ownership only for the explicit development account; production identities are untouched.
      const locallyOwned = currentUser.authenticationSource === "local_prototype" && normalized.userId !== currentUser.id ? { ...normalized, userId: currentUser.id, updatedAt: new Date().toISOString() } : normalized;
      const migrated = migrateLegacyGeneratedTitleSlug(locallyOwned, String(profile.fullName || profile.name || activeIdentity.displayName)).identity;
      return currentUser.authenticationSource === "local_prototype" && authentication.scholar
        ? {
            ...migrated,
            id: authentication.scholar.id,
            userId: currentUser.id,
            displayName: authentication.scholar.displayName,
            publicSlug: authentication.scholar.publicSlug,
            updatedAt: new Date().toISOString(),
          }
        : migrated;
    }
    const identity = { ...created, visibility: { ...created.visibility, networkVisible: getStorageItem<NetworkSettings>("network_settings", {} as NetworkSettings).joinNetwork === true, allowPublicSearch: getStorageItem<NetworkSettings>("network_settings", {} as NetworkSettings).joinNetwork === true } };
    return saveActivePublicIdentity(currentUser.authenticationSource === "local_prototype" && authentication.scholar ? {
      ...identity,
      id: authentication.scholar.id,
      displayName: authentication.scholar.displayName,
      publicSlug: authentication.scholar.publicSlug,
    } : identity);
  });
  // 1. Profile
  const [scholarProfile, setScholarProfile] = useState<ScholarProfile>(() =>
    getStorageItem("scholar_profile", initialProfile)
  );

  // 2. Metrics
  const [researchMetrics, setResearchMetrics] = useState<ResearchMetrics>(() =>
    getStorageItem("research_metrics", initialMetrics)
  );

  const [citationGrowthGS, setCitationGrowthGS] = useState<CitationYear[]>(() =>
    getStorageItem("citation_growth_gs", [])
  );

  const [citationGrowthScopus, setCitationGrowthScopus] = useState<CitationYear[]>(() =>
    getStorageItem("citation_growth_scopus", [])
  );

  // 3. Lists
  const [publications, setPublicationsState] = useState<any[]>(() => {
    const stored = loadScholarPublications(activeIdentity.profileId);
    if (import.meta.env.DEV) console.debug("[Scholar Publications] active runtime", getScholarPublicationRuntimeDiagnostics(activeIdentity.profileId));
    return backfillPublicationSequenceNumbers(stored);
  });
  const setPublications = useCallback<React.Dispatch<React.SetStateAction<any[]>>>((update) => {
    setPublicationsState(previous => {
      const next = typeof update === "function" ? update(previous) : update;
      return preservePublicationSequenceNumbers(previous, Array.isArray(next) ? next : previous);
    });
  }, []);
  const [projects, setProjects] = useState<any[]>(() =>
    getStorageArray("projects_list")
  );
  const [innovations, setInnovations] = useState<any[]>(() =>
    getStorageArray("innovations_list")
  );
  const [teachingCourses, setTeachingCourses] = useState<any[]>(() =>
    getStorageArray("teaching_list")
  );
  const [experience, setExperience] = useState<any[]>(() =>
    getStorageArray("experience_list")
  );
  const [awards, setAwards] = useState<any[]>(() =>
    getStorageArray("awards_list")
  );
  const [galleryItems, setGalleryItems] = useState<any[]>(() =>
    getStorageArray("gallery_list")
  );
  const [collaborationRequests, setCollaborationRequests] = useState<any[]>(() =>
    getStorageArray("collaborations_list")
  );
  const [impactSnapshots, setImpactSnapshots] = useState<any[]>(() =>
    getStorageArray("impact_snapshots")
  );

  // 4. Network settings
  const [networkSettings, setNetworkSettings] = useState<NetworkSettings>(() =>
    getStorageItem("network_settings", {
      joinNetwork: true,
      allowConnections: true,
      allowCollaborations: true,
      showEmailConnected: false,
      showWhatsAppConnected: true,
      showInterestsNetwork: true,
      showPublicationsConnected: true,
      showProjectsConnected: true,
      showExperienceConnected: true,
      showAwardsConnected: true,
      showGalleryConnected: true,
      profileVisibility: "public",
    })
  );

  // 5. Theme & Appearance
  const [appearanceSettings, setAppearanceSettings] = useState<AppearanceSettings>(() =>
    getStorageItem("appearance_settings", {
      theme: "light",
      headingSize: "Medium",
      bodySize: "Medium",
      fontStyle: "Modern",
      spacing: "Comfortable",
      primaryColor: "Blue",
      accentColor: "Cyan",
      visibleSections: [
        "Profile Header",
        "Research Impact",
        "Recent Publications",
        "Active Projects",
        "Innovations",
        "Teaching",
        "Awards",
        "Gallery",
        "Contact",
      ],
    })
  );

  // 6. Account
  const [accountSettings, setAccountSettings] = useState<AccountSettings>(() =>
    getStorageItem("account_settings", {
      loginEmail: "dr.james@msu.edu.my",
      displayName: "Dr. James",
    })
  );

  // 7. Billing
  const [billingPlan, setBillingPlan] = useState<BillingPlan>(() =>
    getStorageItem("billing_plan", { planId: "starter" })
  );

  // 7.5. Feature settings
  const [featureSettings, setFeatureSettings] = useState<FeatureSettings>(() =>
    getStorageItem("feature_settings", {
      downloadStudio: false,
      blogStudio: false,
      blogPublic: false,
      allowBlogSharing: true,
      allowNetworkTagging: false,
      aiCvGenerator: false,
      aiBlogWriter: false,
    })
  );

  // 7.6. Blog posts
  const [blogPosts, setBlogPosts] = useState<BlogPost[]>(() =>
    getStorageItem("blog_posts", [])
  );

  // 8. Persistent Network states
  const [availableScholars, setAvailableScholars] = useState<any[]>(() =>
    getStorageItem("available_scholars", [])
  );
  const [connectedScholars, setConnectedScholars] = useState<any[]>(() =>
    getStorageItem("connected_scholars", [])
  );
  const [requestsSent, setRequestsSent] = useState<any[]>(() =>
    getStorageItem("requests_sent", [])
  );
  const [receivedConnectionRequests, setReceivedConnectionRequests] = useState<any[]>(() =>
    getStorageItem("received_connection_requests", [])
  );
  const [blockedScholars, setBlockedScholars] = useState<any[]>(() =>
    getStorageItem("blocked_scholars", [])
  );
  const [hiddenScholars, setHiddenScholars] = useState<any[]>(() =>
    getStorageItem("hidden_scholars", [])
  );

  // 9. Submitted Contact messages
  const [contactMessages, setContactMessages] = useState<any[]>(() =>
    getStorageItem("contact_messages", [])
  );

  // 10. Default Citation Source
  const [defaultCitationSource, setDefaultCitationSource] = useState<"Google Scholar" | "Scopus">(() =>
    getStorageItem("default_citation_source", "Google Scholar")
  );

  const [showPublicCitationAsOfDate, setShowPublicCitationAsOfDate] = useState<boolean>(() => {
    const stored = localStorage.getItem("scholarivo_show_public_citation_as_of_date");
    return stored !== null ? stored === "true" : true;
  });

  useEffect(() => {
    if (authentication.mode === "local-development") {
      setDataAuthorityError(undefined);
      setDataAuthorityReady(true);
      return;
    }
    if (authentication.mode !== "supabase" || authentication.isLoading) {
      setDataAuthorityReady(false);
      return;
    }
    if (!authentication.isAuthenticated || !authentication.scholarId) {
      setDataAuthorityError(undefined);
      setDataAuthorityReady(false);
      setPublicIdentity(createPublicScholarIdentity({
        id: "signed-out",
        userId: "",
        displayName: "Signed-out scholar",
        publicSlug: "signed-out-scholar",
        preserveExistingPublicAccess: false,
      }, { getItem: () => null, setItem: () => undefined }));
      setScholarProfile({
        name: "", fullName: "", titlePrefix: "", designation: "", affiliation: "", country: "",
        email: "", phone: "", whatsapp: "", facebook: "", linkedin: "", xProfile: "", researchGate: "",
        googleScholar: "", orcid: "", scopus: "", wos: "", personalWebsite: "", shortBio: "", longBio: "",
        personalStatement: "", researchAreas: [], publicationNameVariants: [],
      });
      setResearchMetrics({} as ResearchMetrics);
      setCitationGrowthGS([]);
      setCitationGrowthScopus([]);
      setPublications([]);
      setProjects([]);
      setInnovations([]);
      setTeachingCourses([]);
      setExperience([]);
      setAwards([]);
      setGalleryItems([]);
      setCollaborationRequests([]);
      setImpactSnapshots([]);
      setAvailableScholars([]);
      setConnectedScholars([]);
      setRequestsSent([]);
      setReceivedConnectionRequests([]);
      setBlockedScholars([]);
      setHiddenScholars([]);
      setContactMessages([]);
      setBlogPosts([]);
      return;
    }

    const client = getSupabaseClient();
    if (!client) {
      setDataAuthorityError("The authoritative Supabase scholar repository is unavailable.");
      setDataAuthorityReady(false);
      return;
    }

    let active = true;
    setDataAuthorityReady(false);
    setDataAuthorityError(undefined);
    const hydrate = async () => {
      const scholarId = authentication.scholarId as string;
      const [
        profileResult,
        identityResult,
        visibilityResult,
        networkResult,
        metricResult,
        affiliationsResult,
        researchIdentitiesResult,
      ] = await Promise.all([
        client.from("profiles").select("id,auth_user_id,display_name,first_name,last_name,profile_photo_url,designation,affiliation,country,country_code,biography,status,created_at,updated_at").eq("id", scholarId).single(),
        client.from("scholar_public_identity").select("scholar_id,public_slug,public_enabled,network_visible,allow_public_search,allow_search_engine_indexing,created_at,updated_at").eq("scholar_id", scholarId).maybeSingle(),
        client.from("scholar_visibility_settings").select("settings_json").eq("scholar_id", scholarId).maybeSingle(),
        client.from("scholar_network_settings").select("*").eq("scholar_id", scholarId).maybeSingle(),
        client.from("scholar_metric_summaries").select("*").eq("scholar_id", scholarId).maybeSingle(),
        client.from("scholar_professional_affiliations").select("id,institution,role,department,location,start_date,end_date,currently_working,show_on_header,is_primary").eq("scholar_id", scholarId).order("is_primary", { ascending: false }).order("created_at", { ascending: true }),
        client.from("scholar_research_identities").select("provider,external_id,profile_url,connected").eq("scholar_id", scholarId),
      ]);
      const primaryError = [
        profileResult.error,
        identityResult.error,
        visibilityResult.error,
        networkResult.error,
        metricResult.error,
        affiliationsResult.error,
        researchIdentitiesResult.error,
      ].find(Boolean);
      if (primaryError) throw primaryError;

      const contentRows: Array<{ id: string; content_type: string; visibility: string; publication_status: string; payload: Record<string, any> }> = [];
      const pageSize = 500;
      for (let offset = 0; ; offset += pageSize) {
        const result = await client
          .from("scholar_content_records")
          .select("id,content_type,visibility,publication_status,payload")
          .eq("scholar_id", scholarId)
          .order("created_at", { ascending: true })
          .range(offset, offset + pageSize - 1);
        if (result.error) throw result.error;
        const page = (result.data || []) as Array<{ id: string; content_type: string; visibility: string; publication_status: string; payload: Record<string, any> }>;
        contentRows.push(...page);
        if (page.length < pageSize) break;
      }
      if (!active) return;

      const profile = profileResult.data;
      if (!profile) throw new Error("The authenticated scholar profile does not exist.");
      const identity = identityResult.data;
      const visibility = (
        visibilityResult.data?.settings_json &&
        typeof visibilityResult.data.settings_json === "object"
      ) ? visibilityResult.data.settings_json as Record<string, any> : {};
      const network = networkResult.data;
      const researchIdentities = new Map((researchIdentitiesResult.data || []).map(row => [String(row.provider), row]));
      const metricPayload = contentRows.find(row => row.content_type === "metric")?.payload || {};
      const hasCanonicalGoogleScholarSync = Boolean(metricResult.data?.google_scholar_last_synced_at);
      const metrics = {
        ...metricPayload,
        hIndex: hasCanonicalGoogleScholarSync ? metricResult.data?.h_index ?? 0 : metricPayload.hIndex ?? metricResult.data?.h_index ?? 0,
        i10Index: hasCanonicalGoogleScholarSync ? metricResult.data?.i10_index ?? 0 : metricPayload.i10Index ?? metricResult.data?.i10_index ?? 0,
        totalCitations: hasCanonicalGoogleScholarSync ? metricResult.data?.citation_count ?? 0 : metricPayload.totalCitations ?? metricResult.data?.citation_count ?? 0,
        totalPublications: metricPayload.totalPublications ?? metricResult.data?.publication_count ?? 0,
        googleScholarTotalCitations: hasCanonicalGoogleScholarSync ? metricResult.data?.citation_count ?? 0 : metricPayload.googleScholarTotalCitations,
        googleScholarHIndex: hasCanonicalGoogleScholarSync ? metricResult.data?.h_index ?? 0 : metricPayload.googleScholarHIndex,
        googleScholarI10Index: hasCanonicalGoogleScholarSync ? metricResult.data?.i10_index ?? 0 : metricPayload.googleScholarI10Index,
        lastGoogleScholarSyncAt: metricResult.data?.google_scholar_last_synced_at || undefined,
        nextGoogleScholarSyncAt: metricResult.data?.google_scholar_next_sync_at || undefined,
        googleScholarSyncStatus: metricResult.data?.google_scholar_sync_status || undefined,
        googleScholarSyncSource: metricResult.data?.google_scholar_sync_source || undefined,
        googleScholarSyncError: metricResult.data?.google_scholar_sync_error || undefined,
        scopusTotalCitations: metricResult.data?.scopus_citation_count ?? metricPayload.scopusTotalCitations,
        scopusHIndex: metricResult.data?.scopus_h_index ?? metricPayload.scopusHIndex,
        scopusDocuments: metricResult.data?.scopus_document_count ?? metricPayload.scopusDocuments,
        lastScopusSyncAt: metricResult.data?.scopus_last_synced_at || undefined,
        nextScopusSyncAt: metricResult.data?.scopus_next_sync_at || undefined,
        scopusSyncStatus: metricResult.data?.scopus_sync_status || undefined,
        scopusSyncSource: metricResult.data?.scopus_sync_source || undefined,
        scopusSyncError: metricResult.data?.scopus_sync_error || undefined,
      } as ResearchMetrics;
      const displayName = String(profile.display_name || authentication.user.name || "Scholar");
      const identityBase = createPublicScholarIdentity(
        {
          id: scholarId,
          userId: String(profile.auth_user_id),
          displayName,
          publicSlug: String(identity?.public_slug || authentication.scholar?.publicSlug || ""),
          preserveExistingPublicAccess: false,
        },
        { getItem: () => null, setItem: () => undefined },
      );
      const hydratedIdentity = normalizePublicScholarIdentity({
        ...identityBase,
        publicSlug: String(identity?.public_slug || identityBase.publicSlug),
        status: profile.status === "suspended" || profile.status === "deleted" ? profile.status : "active",
        visibility: {
          ...identityBase.visibility,
          ...visibility,
          publicEnabled: identity?.public_enabled === true,
          networkVisible: identity?.network_visible === true,
          allowPublicSearch: identity?.allow_public_search === true,
          allowSearchEngineIndexing: identity?.allow_search_engine_indexing === true,
        },
        networkProfile: {
          ...identityBase.networkProfile,
          allowResearchInterestDiscovery: network?.allow_research_discovery !== false,
          allowInstitutionDiscovery: network?.allow_institution_discovery !== false,
          allowCollaborationDiscovery: network?.allow_collaboration_discovery === true,
          allowRecommendationMatching: network?.allow_recommendation_matching !== false,
          primaryResearchField: String(network?.primary_research_field || ""),
          secondaryResearchFields: network?.secondary_research_fields || [],
          methodologicalExpertise: network?.methods || [],
          industryExpertise: network?.industries || [],
          highlightedInterests: network?.research_interests || [],
          collaboration: {
            ...identityBase.networkProfile.collaboration,
            available: network?.collaboration_enabled === true,
            interests: network?.collaboration_interests || [],
            summary: String(network?.collaboration_summary || ""),
            visibility: network?.collaboration_visibility || "network",
          },
          card: {
            ...identityBase.networkProfile.card,
            ...(network?.card_configuration || {}),
          },
        },
        createdAt: String(identity?.created_at || profile.created_at || new Date().toISOString()),
        updatedAt: String(identity?.updated_at || profile.updated_at || new Date().toISOString()),
      }, identityBase);

      setPublicIdentity(hydratedIdentity);
      setScholarProfile({
        name: displayName,
        fullName: displayName,
        titlePrefix: "",
        designation: String(profile.designation || ""),
        affiliation: String(profile.affiliation || ""),
        country: displayCountry(profile.country || profile.country_code || ""),
        email: authentication.user.email,
        phone: "",
        whatsapp: "",
        facebook: "",
        linkedin: "",
        xProfile: "",
        researchGate: "",
        googleScholar: String(researchIdentities.get("google_scholar")?.profile_url || ""),
        orcid: configuredOrcidProfileUrl(String(researchIdentities.get("orcid")?.external_id || researchIdentities.get("orcid")?.profile_url || "")),
        scopus: String(researchIdentities.get("scopus")?.profile_url || ""),
        wos: "",
        personalWebsite: "",
        shortBio: String(profile.biography || ""),
        longBio: String(profile.biography || ""),
        personalStatement: "",
        researchAreas: (
          Array.isArray(visibility.profileResearchInterests)
            ? visibility.profileResearchInterests
            : network?.research_interests || []
        ).map(String).map((value: string) => value.trim()).filter(Boolean).slice(0, 30),
        publicationNameVariants: [],
      });
      setResearchMetrics(metrics);
      setPublicationsState(backfillPublicationSequenceNumbers(contentRows.filter(row => row.content_type === "publication").map(row => ({
        ...row.payload,
        canonicalRecordId: row.id,
        visibility: row.visibility === "public" ? "public" : "private",
        status: row.publication_status === "published" ? "Published" : "Draft",
        showOnHomepage: row.visibility === "public" && row.publication_status === "published",
        hidden: row.visibility !== "public" || row.publication_status !== "published",
      }))));
      setProjects(contentRows.filter(row => row.content_type === "project").map(row => row.payload));
      setInnovations([]);
      setTeachingCourses([]);
      setExperience((affiliationsResult.data || []).map(row => ({
        id: row.id,
        company: String(row.institution || ""),
        role: String(row.role || ""),
        department: String(row.department || ""),
        location: displayCountry(row.location || ""),
        start: row.start_date ? String(row.start_date) : "",
        end: row.currently_working ? "Present" : row.end_date ? String(row.end_date) : "",
        currentlyWorking: row.currently_working === true,
        showOnHeader: row.show_on_header === true,
        primary: row.is_primary === true,
      })));
      setAwards([]);
      setGalleryItems([]);
      setCollaborationRequests([]);
      setImpactSnapshots([]);
      setBlogPosts([]);
      setNetworkSettings(previous => ({
        ...previous,
        joinNetwork: identity?.network_visible === true,
        allowCollaborations: network?.collaboration_enabled === true,
        profileVisibility: identity?.public_enabled === true ? "public" : "private",
      }));
      setAccountSettings({
        loginEmail: authentication.user.email,
        displayName,
      });
      setAvailableScholars([]);
      setConnectedScholars([]);
      setRequestsSent([]);
      setReceivedConnectionRequests([]);
      setBlockedScholars([]);
      setHiddenScholars([]);
      setContactMessages([]);
      setDataAuthorityReady(true);
    };
    hydrate().catch(error => {
      if (!active) return;
      setDataAuthorityReady(false);
      setDataAuthorityError(error instanceof Error ? error.message : "The authoritative scholar data could not be loaded.");
    });
    return () => {
      active = false;
    };
  }, [
    authentication.isAuthenticated,
    authentication.isLoading,
    authentication.mode,
    authentication.scholar?.onboardingCompletedAt,
    authentication.scholar?.onboardingStatus,
    authentication.scholar?.publicSlug,
    authentication.scholarId,
    authentication.user.email,
    authentication.user.name,
    setPublications,
  ]);

  useEffect(() => {
    if (localPersistenceEnabled) localStorage.setItem("scholarivo_show_public_citation_as_of_date", String(showPublicCitationAsOfDate));
  }, [localPersistenceEnabled, showPublicCitationAsOfDate]);

  useEffect(() => {
    if (
      authentication.mode === "local-development" &&
      authentication.isAuthenticated &&
      authentication.scholar
    ) {
      setPublicIdentity(previous => ({
        ...previous,
        id: authentication.scholar!.id,
        userId: authentication.user.id,
        displayName: authentication.scholar!.displayName,
        publicSlug: authentication.scholar!.publicSlug,
        status: "active",
        updatedAt: new Date().toISOString(),
      }));
    }
  }, [
    authentication.isAuthenticated,
    authentication.mode,
    authentication.scholar,
    authentication.user.id,
  ]);

  useEffect(() => {
    setPublicIdentity(previous => previous.displayName === (scholarProfile.fullName || scholarProfile.name) ? previous : { ...previous, displayName: scholarProfile.fullName || scholarProfile.name || previous.displayName });
  }, [scholarProfile.fullName, scholarProfile.name]);

  useEffect(() => {
    if (localPersistenceEnabled) saveActivePublicIdentity(publicIdentity);
  }, [localPersistenceEnabled, publicIdentity]);

  // Aliases for compatibility
  const networkScholars = availableScholars;
  const setNetworkScholars = setAvailableScholars;

  // Persist hooks
  useEffect(() => {
    if (localPersistenceEnabled) localStorage.setItem("scholar_profile", JSON.stringify(scholarProfile));
  }, [localPersistenceEnabled, scholarProfile]);

  useEffect(() => {
    if (localPersistenceEnabled) localStorage.setItem("research_metrics", JSON.stringify(researchMetrics));
  }, [localPersistenceEnabled, researchMetrics]);

  useEffect(() => {
    if (localPersistenceEnabled) localStorage.setItem("citation_growth_gs", JSON.stringify(citationGrowthGS));
  }, [citationGrowthGS, localPersistenceEnabled]);

  useEffect(() => {
    if (localPersistenceEnabled) localStorage.setItem("citation_growth_scopus", JSON.stringify(citationGrowthScopus));
  }, [citationGrowthScopus, localPersistenceEnabled]);

  useEffect(() => {
    if (localPersistenceEnabled) saveScholarPublications(activeIdentity.profileId, publications);
  }, [activeIdentity.profileId, localPersistenceEnabled, publications]);

  useEffect(() => {
    if (localPersistenceEnabled) localStorage.setItem("projects_list", JSON.stringify(projects));
  }, [localPersistenceEnabled, projects]);

  useEffect(() => {
    if (localPersistenceEnabled) localStorage.setItem("innovations_list", JSON.stringify(innovations));
  }, [innovations, localPersistenceEnabled]);

  useEffect(() => {
    if (localPersistenceEnabled) localStorage.setItem("teaching_list", JSON.stringify(teachingCourses));
  }, [localPersistenceEnabled, teachingCourses]);

  useEffect(() => {
    if (localPersistenceEnabled) localStorage.setItem("experience_list", JSON.stringify(experience));
  }, [experience, localPersistenceEnabled]);

  useEffect(() => {
    if (localPersistenceEnabled) localStorage.setItem("awards_list", JSON.stringify(awards));
  }, [awards, localPersistenceEnabled]);

  useEffect(() => {
    if (localPersistenceEnabled) localStorage.setItem("gallery_list", JSON.stringify(galleryItems));
  }, [galleryItems, localPersistenceEnabled]);

  useEffect(() => {
    if (localPersistenceEnabled) localStorage.setItem("collaborations_list", JSON.stringify(collaborationRequests));
  }, [collaborationRequests, localPersistenceEnabled]);

  useEffect(() => {
    if (localPersistenceEnabled) localStorage.setItem("impact_snapshots", JSON.stringify(impactSnapshots));
  }, [impactSnapshots, localPersistenceEnabled]);

  useEffect(() => {
    if (localPersistenceEnabled) localStorage.setItem("network_settings", JSON.stringify(networkSettings));
  }, [localPersistenceEnabled, networkSettings]);

  useEffect(() => {
    if (localPersistenceEnabled) localStorage.setItem("appearance_settings", JSON.stringify(appearanceSettings));
  }, [appearanceSettings, localPersistenceEnabled]);

  useEffect(() => {
    if (localPersistenceEnabled) localStorage.setItem("account_settings", JSON.stringify(accountSettings));
  }, [accountSettings, localPersistenceEnabled]);

  useEffect(() => {
    if (localPersistenceEnabled) localStorage.setItem("billing_plan", JSON.stringify(billingPlan));
  }, [billingPlan, localPersistenceEnabled]);

  // Network arrays persistence
  useEffect(() => {
    if (localPersistenceEnabled) localStorage.setItem("available_scholars", JSON.stringify(availableScholars));
  }, [availableScholars, localPersistenceEnabled]);

  useEffect(() => {
    if (localPersistenceEnabled) localStorage.setItem("connected_scholars", JSON.stringify(connectedScholars));
  }, [connectedScholars, localPersistenceEnabled]);

  useEffect(() => {
    if (localPersistenceEnabled) localStorage.setItem("requests_sent", JSON.stringify(requestsSent));
  }, [localPersistenceEnabled, requestsSent]);

  useEffect(() => {
    if (localPersistenceEnabled) localStorage.setItem("received_connection_requests", JSON.stringify(receivedConnectionRequests));
  }, [localPersistenceEnabled, receivedConnectionRequests]);

  useEffect(() => {
    if (localPersistenceEnabled) localStorage.setItem("blocked_scholars", JSON.stringify(blockedScholars));
  }, [blockedScholars, localPersistenceEnabled]);

  useEffect(() => {
    if (localPersistenceEnabled) localStorage.setItem("hidden_scholars", JSON.stringify(hiddenScholars));
  }, [hiddenScholars, localPersistenceEnabled]);

  // Contact messages persistence
  useEffect(() => {
    if (localPersistenceEnabled) localStorage.setItem("contact_messages", JSON.stringify(contactMessages));
  }, [contactMessages, localPersistenceEnabled]);

  // Default citation source persistence
  useEffect(() => {
    if (localPersistenceEnabled) localStorage.setItem("default_citation_source", JSON.stringify(defaultCitationSource));
  }, [defaultCitationSource, localPersistenceEnabled]);

  // Feature settings persistence
  useEffect(() => {
    if (localPersistenceEnabled) localStorage.setItem("feature_settings", JSON.stringify(featureSettings));
  }, [featureSettings, localPersistenceEnabled]);

  // Blog posts persistence
  useEffect(() => {
    if (localPersistenceEnabled) localStorage.setItem("blog_posts", JSON.stringify(blogPosts));
  }, [blogPosts, localPersistenceEnabled]);

  const resetData = () => {
    if (!localPersistenceEnabled) return;
    localStorage.removeItem("scholarivo_demo_seeded");
    localStorage.removeItem("scholar_profile");
    localStorage.removeItem("research_metrics");
    localStorage.removeItem("citation_growth_gs");
    localStorage.removeItem("citation_growth_scopus");
    localStorage.removeItem("publications_list");
    localStorage.removeItem("projects_list");
    localStorage.removeItem("innovations_list");
    localStorage.removeItem("teaching_list");
    localStorage.removeItem("experience_list");
    localStorage.removeItem("awards_list");
    localStorage.removeItem("gallery_list");
    localStorage.removeItem("collaborations_list");
    localStorage.removeItem("impact_snapshots");
    localStorage.removeItem("network_settings");
    localStorage.removeItem("appearance_settings");
    localStorage.removeItem("account_settings");
    localStorage.removeItem("billing_plan");
    localStorage.removeItem("feature_settings");
    localStorage.removeItem("blog_posts");
    
    // Clear network structures
    localStorage.removeItem("available_scholars");
    localStorage.removeItem("connected_scholars");
    localStorage.removeItem("requests_sent");
    localStorage.removeItem("received_connection_requests");
    localStorage.removeItem("blocked_scholars");
    localStorage.removeItem("hidden_scholars");
    localStorage.removeItem("contact_messages");
    localStorage.removeItem("default_citation_source");

    window.location.reload();
  };

  return (
    <ScholarDataContext.Provider
      value={{
        dataAuthorityReady,
        dataAuthorityError,
        activeAccountId: activeIdentity.accountId,
        activeProfileId: activeIdentity.profileId,
        publicationStorageNamespace: activeIdentity.publicationStorageNamespace,
        demonstrationFallbackUsed: activeIdentity.demonstrationFallbackUsed,
        publicIdentity,
        setPublicIdentity,
        scholarProfile,
        setScholarProfile,
        researchMetrics,
        setResearchMetrics,
        citationGrowthGS,
        setCitationGrowthGS,
        citationGrowthScopus,
        setCitationGrowthScopus,
        publications,
        setPublications,
        projects,
        setProjects,
        innovations,
        setInnovations,
        teachingCourses,
        setTeachingCourses,
        experience,
        setExperience,
        awards,
        setAwards,
        galleryItems,
        setGalleryItems,
        collaborationRequests,
        setCollaborationRequests,
        networkScholars,
        setNetworkScholars,
        impactSnapshots,
        setImpactSnapshots,
        networkSettings,
        setNetworkSettings,
        appearanceSettings,
        setAppearanceSettings,
        accountSettings,
        setAccountSettings,
        billingPlan,
        setBillingPlan,
        resetData,
        // Expose new structures
        availableScholars,
        setAvailableScholars,
        connectedScholars,
        setConnectedScholars,
        requestsSent,
        setRequestsSent,
        receivedConnectionRequests,
        setReceivedConnectionRequests,
        blockedScholars,
        setBlockedScholars,
        hiddenScholars,
        setHiddenScholars,
        contactMessages,
        setContactMessages,
        defaultCitationSource,
        setDefaultCitationSource,
        featureSettings,
        setFeatureSettings,
        blogPosts,
        setBlogPosts,
        showPublicCitationAsOfDate,
        setShowPublicCitationAsOfDate,
      }}
    >
      {children}
    </ScholarDataContext.Provider>
  );
}

export function useScholarData() {
  const context = useContext(ScholarDataContext);
  if (!context) {
    throw new Error("useScholarData must be used within a ScholarDataProvider");
  }
  return context;
}

export function ScholarDataOverrideProvider({ value, children }: { value: Partial<ScholarDataContextType>; children: React.ReactNode }) {
  const current = useScholarData();
  return <ScholarDataContext.Provider value={{ ...current, ...value }}>{children}</ScholarDataContext.Provider>;
}
