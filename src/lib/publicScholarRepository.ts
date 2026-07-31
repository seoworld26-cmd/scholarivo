import type { PlatformDesignSettings } from "@/lib/platformDesignSettings";
import { canAudienceView, migrateBooleanAudience, normalizeVisibility, resolveLegacyItemVisibility, type ScholarAudience, type VisibilityLevel } from "@/lib/scholarVisibility";

export const PUBLIC_SCHOLAR_REGISTRY_KEY = "scholarivo_public_scholar_registry_v1";
export const PUBLIC_SCHOLAR_REDIRECTS_KEY = "scholarivo_public_scholar_redirects_v1";
export const ACTIVE_PUBLIC_IDENTITY_KEY = "scholarivo_active_public_identity_v1";
export const PUBLIC_SCHOLAR_SUMMARIES_KEY = "scholarivo_public_scholar_summaries_v1";
const PUBLIC_SCHOLAR_BUNDLE_PREFIX = "scholarivo_public_scholar_bundle_v1:";

export const PUBLIC_SCHOLAR_PAGES = ["home", "metrics", "publications", "projects", "network", "awards", "experience", "teaching", "blog", "contact", "gallery", "timeline", "sris"] as const;
export type PublicScholarPage = (typeof PUBLIC_SCHOLAR_PAGES)[number];

export const PUBLIC_PROFILE_FIELDS = ["profilePhoto", "designation", "biography", "institution", "country", "researchInterests", "googleScholar", "orcid", "scopus", "wos", "linkedin", "email", "facebook", "whatsapp", "xProfile", "personalWebsite", "cvDownload", "hIndex", "i10Index", "citations", "scopusIndicators", "publicationQuality"] as const;
export type PublicProfileField = (typeof PUBLIC_PROFILE_FIELDS)[number];
export const PUBLIC_PROFILE_SECTIONS = ["biography", "researchInterests", "researchIdentity", "contactSocial", "heroCtas", "researchImpact", "featuredPublications", "featuredProjects", "awardsSummary", "contact", "cvDownload", "collaboration"] as const;
export type PublicProfileSection = (typeof PUBLIC_PROFILE_SECTIONS)[number];
export const PUBLIC_CONTENT_TYPES = ["publications", "projects", "awards", "blogPosts", "teaching", "experience", "achievements"] as const;
export type PublicContentType = (typeof PUBLIC_CONTENT_TYPES)[number];

// Keep this list deliberately broader than today's router. It protects current static
// routes and likely system namespaces before a root-level scholar route is evaluated.
export const RESERVED_PUBLIC_SLUGS = new Set([
  "admin", "api", "about", "auth", "awards", "blog", "contact", "dataset", "datasets",
  "diagnostics", "experience", "gallery", "innovations", "login", "metrics", "network",
  "owner", "pricing", "profile", "projects", "publications", "research", "research-intelligence", "signin",
  "settings", "signup", "sris", "teaching", "timeline",
]);

export interface PublicScholarVisibility {
  publicEnabled: boolean;
  networkVisible: boolean;
  allowPublicSearch: boolean;
  allowSearchEngineIndexing: boolean;
  pages: Record<PublicScholarPage, boolean>;
  pageLabels: Record<PublicScholarPage, string>;
  fields: Record<PublicProfileField, boolean>;
  pageAudience: Record<PublicScholarPage, VisibilityLevel>;
  sectionAudience: Record<PublicProfileSection, VisibilityLevel>;
  fieldAudience: Record<PublicProfileField, VisibilityLevel>;
  contentDefaults: Record<PublicContentType, VisibilityLevel>;
  profileResearchInterests?: string[];
}

export interface PublicScholarNetworkProfile {
  allowResearchInterestDiscovery: boolean;
  allowInstitutionDiscovery: boolean;
  allowCollaborationDiscovery: boolean;
  allowRecommendationMatching: boolean;
  primaryResearchField: string;
  secondaryResearchFields: string[];
  methodologicalExpertise: string[];
  industryExpertise: string[];
  highlightedInterests: string[];
  highlightedMetrics: Array<"hIndex" | "i10Index" | "citations" | "publications">;
  collaboration: { available: boolean; interests: string[]; summary: string; visibility: VisibilityLevel };
  card: { showDesignation: boolean; showAffiliation: boolean; showCountry: boolean; showCollaboration: boolean; showScopus: boolean; showOrcid: boolean };
}

export interface PublicScholarIdentity {
  id: string;
  userId: string;
  publicSlug: string;
  displayName: string;
  status: "active" | "suspended" | "deleted";
  visibility: PublicScholarVisibility;
  networkProfile: PublicScholarNetworkProfile;
  createdAt: string;
  updatedAt: string;
}

export interface PublicScholarBundle {
  identity: PublicScholarIdentity;
  scholarProfile: Record<string, any>;
  researchMetrics: Record<string, any>;
  citationGrowthGS: any[];
  citationGrowthScopus: any[];
  publications: any[];
  projects: any[];
  innovations: any[];
  teachingCourses: any[];
  experience: any[];
  awards: any[];
  galleryItems: any[];
  impactSnapshots: any[];
  blogPosts: any[];
  featureSettings: Record<string, any>;
  appearanceSettings: Record<string, any>;
  networkSettings: Record<string, any>;
  designSettings: PlatformDesignSettings;
  portraitUrl?: string;
}

export interface PublicScholarSummary {
  scholarId: string;
  publicSlug: string;
  name: string;
  designation: string;
  affiliation: string;
  country: string;
  portraitUrl?: string;
  researchAreas: string[];
  hIndex?: number;
  i10Index?: number;
  metricSource?: "Google Scholar" | "Scopus";
  hasScopus?: boolean;
  hasOrcid?: boolean;
  hasGoogleScholar?: boolean;
  citationCount?: number;
  publicationCount?: number;
  researchFields: string[];
  methodologicalExpertise: string[];
  industryExpertise: string[];
  collaborationAvailable: boolean;
  recommendationMatchingEnabled: boolean;
  collaborationInterests: string[];
  collaborationSummary: string;
  updatedAt: string;
  createdAt: string;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const DEFAULT_PAGES = Object.fromEntries(PUBLIC_SCHOLAR_PAGES.map(page => [page, true])) as Record<PublicScholarPage, boolean>;
const DEFAULT_PAGE_LABELS = { home: "Home", metrics: "Metrics", publications: "Publications", projects: "Projects", network: "Network", awards: "Awards", experience: "Experience", teaching: "Teaching", blog: "Blog", contact: "Contact", gallery: "Gallery", timeline: "Timeline", sris: "Research Intelligence" } as Record<PublicScholarPage, string>;
const DEFAULT_FIELDS = Object.fromEntries(PUBLIC_PROFILE_FIELDS.map(field => [field, !["email", "whatsapp"].includes(field)])) as Record<PublicProfileField, boolean>;
const DEFAULT_PAGE_AUDIENCE = Object.fromEntries(PUBLIC_SCHOLAR_PAGES.map(page => [page, ["teaching", "network"].includes(page) ? "network" : "public"])) as Record<PublicScholarPage, VisibilityLevel>;
const DEFAULT_SECTION_AUDIENCE = Object.fromEntries(PUBLIC_PROFILE_SECTIONS.map(section => [section, section === "cvDownload" || section === "collaboration" ? "network" : "public"])) as Record<PublicProfileSection, VisibilityLevel>;
const DEFAULT_FIELD_AUDIENCE = Object.fromEntries(PUBLIC_PROFILE_FIELDS.map(field => [field, field === "email" || field === "cvDownload" ? "network" : field === "whatsapp" || field === "facebook" ? "private" : "public"])) as Record<PublicProfileField, VisibilityLevel>;
const DEFAULT_CONTENT_AUDIENCE: Record<PublicContentType, VisibilityLevel> = { publications: "public", projects: "public", awards: "public", blogPosts: "private", teaching: "network", experience: "public", achievements: "private" };
export const DEFAULT_SCHOLAR_NETWORK_PROFILE: PublicScholarNetworkProfile = { allowResearchInterestDiscovery: true, allowInstitutionDiscovery: true, allowCollaborationDiscovery: true, allowRecommendationMatching: true, primaryResearchField: "", secondaryResearchFields: [], methodologicalExpertise: [], industryExpertise: [], highlightedInterests: [], highlightedMetrics: ["hIndex", "i10Index", "publications"], collaboration: { available: false, interests: [], summary: "", visibility: "network" }, card: { showDesignation: true, showAffiliation: true, showCountry: true, showCollaboration: true, showScopus: true, showOrcid: true } };

function normalizeTags(value: unknown, limit: number): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>(); const tags: string[] = [];
  value.forEach(raw => { const tag = String(raw || "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim().slice(0, 48); const key = tag.toLowerCase().replace(/[^a-z0-9]+/g, ""); if (tag && key && !seen.has(key) && tags.length < limit) { seen.add(key); tags.push(tag); } });
  return tags;
}

export function normalizeScholarNetworkProfile(value: Partial<PublicScholarNetworkProfile> | undefined): PublicScholarNetworkProfile {
  const input = value || {}; const collaboration = input.collaboration || DEFAULT_SCHOLAR_NETWORK_PROFILE.collaboration; const card = input.card || DEFAULT_SCHOLAR_NETWORK_PROFILE.card;
  return { ...DEFAULT_SCHOLAR_NETWORK_PROFILE, ...input, primaryResearchField: String(input.primaryResearchField || "").replace(/<[^>]*>/g, "").trim().slice(0, 48), secondaryResearchFields: normalizeTags(input.secondaryResearchFields, 5), methodologicalExpertise: normalizeTags(input.methodologicalExpertise, 15), industryExpertise: normalizeTags(input.industryExpertise, 15), highlightedInterests: normalizeTags(input.highlightedInterests, 15), highlightedMetrics: Array.isArray(input.highlightedMetrics) ? input.highlightedMetrics.filter(value => ["hIndex", "i10Index", "citations", "publications"].includes(value)).slice(0, 3) : DEFAULT_SCHOLAR_NETWORK_PROFILE.highlightedMetrics, collaboration: { ...DEFAULT_SCHOLAR_NETWORK_PROFILE.collaboration, ...collaboration, interests: normalizeTags(collaboration.interests, 9), summary: String(collaboration.summary || "").replace(/<[^>]*>/g, "").trim().slice(0, 280), visibility: normalizeVisibility(collaboration.visibility, "network") }, card: { ...DEFAULT_SCHOLAR_NETWORK_PROFILE.card, ...card } };
}

export function ensureAudienceVisibility(identity: PublicScholarIdentity): PublicScholarIdentity {
  const visibility = identity.visibility; const pages = { ...DEFAULT_PAGES, ...(visibility.pages || {}) }; const fields = { ...DEFAULT_FIELDS, ...(visibility.fields || {}) };
  return { ...identity, networkProfile: normalizeScholarNetworkProfile(identity.networkProfile), visibility: { ...visibility, pages, pageLabels: { ...DEFAULT_PAGE_LABELS, ...(visibility.pageLabels || {}) }, fields, pageAudience: Object.fromEntries(PUBLIC_SCHOLAR_PAGES.map(key => [key, normalizeVisibility(visibility.pageAudience?.[key], migrateBooleanAudience(pages[key], DEFAULT_PAGE_AUDIENCE[key]))])) as Record<PublicScholarPage, VisibilityLevel>, sectionAudience: Object.fromEntries(PUBLIC_PROFILE_SECTIONS.map(key => [key, normalizeVisibility(visibility.sectionAudience?.[key], DEFAULT_SECTION_AUDIENCE[key])])) as Record<PublicProfileSection, VisibilityLevel>, fieldAudience: Object.fromEntries(PUBLIC_PROFILE_FIELDS.map(key => [key, normalizeVisibility(visibility.fieldAudience?.[key], migrateBooleanAudience(fields[key], DEFAULT_FIELD_AUDIENCE[key]))])) as Record<PublicProfileField, VisibilityLevel>, contentDefaults: Object.fromEntries(PUBLIC_CONTENT_TYPES.map(key => [key, normalizeVisibility(visibility.contentDefaults?.[key], DEFAULT_CONTENT_AUDIENCE[key])])) as Record<PublicContentType, VisibilityLevel> } };
}

const browserStorage = (): StorageLike | undefined => typeof window === "undefined" ? undefined : window.localStorage;
const parse = <T,>(storage: StorageLike | undefined, key: string, fallback: T): T => {
  if (!storage) return fallback;
  try { const value = JSON.parse(storage.getItem(key) || "null"); return value ?? fallback; } catch { return fallback; }
};

const SCHOLAR_TITLE_PREFIX = /^(?:(?:associate\s+professor|assistant\s+professor|assoc(?:iate)?\.?\s+prof(?:essor)?\.?|asst\.?\s+prof(?:essor)?\.?|doctor|dr\.?|professor|prof\.?|mr\.?|mrs\.?|ms\.?|miss|sir|madam|hajjah|haji|ir\.?|ts\.?|dato'?|datuk|tan\s+sri|academician)\s+)+/i;
const SCHOLAR_DEGREE_SUFFIX = /(?:,|\s)+(?:ph\.?d\.?|dphil|edd|md|m\.?(?:sc|phil|ed)\.?|mba|b\.?(?:sc|a|ed)\.?)\s*$/i;

function normalizeScholarNameText(value: string): string {
  return String(value || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").trim();
}

export function removeScholarNameTitles(value: string): string {
  let cleaned = normalizeScholarNameText(value).replace(SCHOLAR_TITLE_PREFIX, "").trim();
  while (SCHOLAR_DEGREE_SUFFIX.test(cleaned)) cleaned = cleaned.replace(SCHOLAR_DEGREE_SUFFIX, "").trim();
  return cleaned;
}

export function selectScholarSlugName(input: string | { firstName?: string; lastName?: string; fullName?: string; name?: string }): string {
  if (typeof input !== "string") {
    const firstName = removeScholarNameTitles(input.firstName || "");
    const lastName = removeScholarNameTitles(input.lastName || "");
    if (firstName && lastName) return `${firstName} ${lastName}`;
    return selectScholarSlugName(input.fullName || input.name || firstName || lastName);
  }
  const cleaned = removeScholarNameTitles(input);
  const parts = cleaned.split(/\s+/).map(part => part.trim()).filter(Boolean);
  if (parts.length <= 2) return parts.join(" ");
  return `${parts[0]} ${parts[parts.length - 1]}`;
}

function slugifyLegacyScholarName(name: string): string {
  return normalizeScholarNameText(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50).replace(/-+$/g, "");
}

export function slugifyScholarName(name: string | { firstName?: string; lastName?: string; fullName?: string; name?: string }): string {
  return normalizeScholarNameText(selectScholarSlugName(name)).toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9]+/g, "-").replace(/-+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50).replace(/-+$/g, "");
}

export function validatePublicSlug(value: string): { valid: boolean; normalized: string; reason?: string } {
  const normalized = String(value || "").trim().toLowerCase();
  if (normalized.length < 3 || normalized.length > 50) return { valid: false, normalized, reason: "Use between 3 and 50 characters." };
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(normalized)) return { valid: false, normalized, reason: "Use lowercase letters, numbers and single hyphens only." };
  if (RESERVED_PUBLIC_SLUGS.has(normalized)) return { valid: false, normalized, reason: "This address is reserved by Scholarivo." };
  return { valid: true, normalized };
}

export function readPublicScholarRegistry(storage: StorageLike | undefined = browserStorage()): PublicScholarIdentity[] {
  const values = parse<unknown>(storage, PUBLIC_SCHOLAR_REGISTRY_KEY, []);
  return Array.isArray(values) ? values.filter(value => value && typeof value === "object") as PublicScholarIdentity[] : [];
}

export function isPublicSlugAvailable(slug: string, scholarId?: string, storage: StorageLike | undefined = browserStorage()): boolean {
  const checked = validatePublicSlug(slug);
  if (!checked.valid) return false;
  const occupied = readPublicScholarRegistry(storage).some(item => item.publicSlug.toLowerCase() === checked.normalized && item.id !== scholarId);
  const redirected = parse<Array<{ oldSlug: string; scholarId: string }>>(storage, PUBLIC_SCHOLAR_REDIRECTS_KEY, []).some(item => item.oldSlug.toLowerCase() === checked.normalized && item.scholarId !== scholarId);
  return !occupied && !redirected;
}

export function suggestAvailablePublicSlug(name: string | { firstName?: string; lastName?: string; fullName?: string; name?: string }, scholarId?: string, storage: StorageLike | undefined = browserStorage()): string {
  const baseCandidate = slugifyScholarName(name) || "scholar";
  const base = RESERVED_PUBLIC_SLUGS.has(baseCandidate) || baseCandidate.length < 3 ? `scholar-${baseCandidate}`.slice(0, 50) : baseCandidate;
  if (isPublicSlugAvailable(base, scholarId, storage)) return base;
  for (let suffix = 2; suffix < 1000; suffix += 1) {
    const candidate = `${base.slice(0, 50 - String(suffix).length - 1)}-${suffix}`;
    if (isPublicSlugAvailable(candidate, scholarId, storage)) return candidate;
  }
  return `${base.slice(0, 39)}-${Date.now().toString(36)}`;
}

export function createPublicScholarIdentity(input: { id: string; userId: string; displayName: string; publicSlug?: string; preserveExistingPublicAccess?: boolean }, storage: StorageLike | undefined = browserStorage()): PublicScholarIdentity {
  const now = new Date().toISOString();
  const requested = validatePublicSlug(input.publicSlug || "");
  const publicSlug = requested.valid && isPublicSlugAvailable(requested.normalized, input.id, storage) ? requested.normalized : suggestAvailablePublicSlug(input.displayName, input.id, storage);
  return { id: input.id, userId: input.userId, displayName: input.displayName, publicSlug, status: "active", visibility: { publicEnabled: Boolean(input.preserveExistingPublicAccess), networkVisible: false, allowPublicSearch: false, allowSearchEngineIndexing: false, pages: { ...DEFAULT_PAGES }, pageLabels: { ...DEFAULT_PAGE_LABELS }, fields: { ...DEFAULT_FIELDS }, pageAudience: { ...DEFAULT_PAGE_AUDIENCE }, sectionAudience: { ...DEFAULT_SECTION_AUDIENCE }, fieldAudience: { ...DEFAULT_FIELD_AUDIENCE }, contentDefaults: { ...DEFAULT_CONTENT_AUDIENCE } }, networkProfile: { ...DEFAULT_SCHOLAR_NETWORK_PROFILE, collaboration: { ...DEFAULT_SCHOLAR_NETWORK_PROFILE.collaboration }, card: { ...DEFAULT_SCHOLAR_NETWORK_PROFILE.card } }, createdAt: now, updatedAt: now };
}

export function normalizePublicScholarIdentity(value: Partial<PublicScholarIdentity>, fallback: PublicScholarIdentity): PublicScholarIdentity {
  const visibility = value.visibility || fallback.visibility;
  const pages = { ...fallback.visibility.pages, ...(visibility.pages || {}) };
  const fields = { ...fallback.visibility.fields, ...(visibility.fields || {}) };
  const pageAudience = Object.fromEntries(PUBLIC_SCHOLAR_PAGES.map(key => [key, normalizeVisibility(visibility.pageAudience?.[key], migrateBooleanAudience(pages[key], fallback.visibility.pageAudience[key]))])) as Record<PublicScholarPage, VisibilityLevel>;
  const fieldAudience = Object.fromEntries(PUBLIC_PROFILE_FIELDS.map(key => [key, normalizeVisibility(visibility.fieldAudience?.[key], migrateBooleanAudience(fields[key], fallback.visibility.fieldAudience[key]))])) as Record<PublicProfileField, VisibilityLevel>;
  const sectionAudience = Object.fromEntries(PUBLIC_PROFILE_SECTIONS.map(key => [key, normalizeVisibility(visibility.sectionAudience?.[key], fallback.visibility.sectionAudience[key])])) as Record<PublicProfileSection, VisibilityLevel>;
  const contentDefaults = Object.fromEntries(PUBLIC_CONTENT_TYPES.map(key => [key, normalizeVisibility(visibility.contentDefaults?.[key], fallback.visibility.contentDefaults[key])])) as Record<PublicContentType, VisibilityLevel>;
  return { ...fallback, ...value, publicSlug: validatePublicSlug(value.publicSlug || "").valid ? String(value.publicSlug).toLowerCase() : fallback.publicSlug, visibility: { ...fallback.visibility, ...visibility, pages, pageLabels: { ...fallback.visibility.pageLabels, ...(visibility.pageLabels || {}) }, fields, pageAudience, sectionAudience, fieldAudience, contentDefaults }, networkProfile: normalizeScholarNetworkProfile(value.networkProfile || fallback.networkProfile) };
}

export function readActivePublicIdentity(storage: StorageLike | undefined = browserStorage()): PublicScholarIdentity | undefined {
  return parse<PublicScholarIdentity | undefined>(storage, ACTIVE_PUBLIC_IDENTITY_KEY, undefined);
}

export function saveActivePublicIdentity(identity: PublicScholarIdentity, storage: StorageLike | undefined = browserStorage()): PublicScholarIdentity {
  if (!storage) return identity;
  const existing = readPublicScholarRegistry(storage);
  const normalized = { ...identity, publicSlug: identity.publicSlug.toLowerCase(), updatedAt: new Date().toISOString() };
  storage.setItem(ACTIVE_PUBLIC_IDENTITY_KEY, JSON.stringify(normalized));
  storage.setItem(PUBLIC_SCHOLAR_REGISTRY_KEY, JSON.stringify([...existing.filter(item => item.id !== normalized.id), normalized]));
  return normalized;
}

export function savePublicScholarBundle(bundle: PublicScholarBundle, storage: StorageLike | undefined = browserStorage()): void {
  if (!storage) return;
  const registry = readPublicScholarRegistry(storage);
  storage.setItem(PUBLIC_SCHOLAR_REGISTRY_KEY, JSON.stringify([...registry.filter(item => item.id !== bundle.identity.id), bundle.identity]));
  const active = readActivePublicIdentity(storage);
  if (!active || active.id === bundle.identity.id) storage.setItem(ACTIVE_PUBLIC_IDENTITY_KEY, JSON.stringify(bundle.identity));
  storage.setItem(`${PUBLIC_SCHOLAR_BUNDLE_PREFIX}${bundle.identity.id}`, JSON.stringify(bundle));
  const profile = bundle.scholarProfile; const metrics = bundle.researchMetrics;
  const network = normalizeScholarNetworkProfile(bundle.identity.networkProfile); const publishedCount = bundle.publications.filter(item => String(item?.status || "Published").toLowerCase() !== "draft" && item?.deleted !== true).length;
  const summary: PublicScholarSummary = { scholarId: bundle.identity.id, publicSlug: bundle.identity.publicSlug, name: bundle.identity.displayName, designation: String(profile.designation || ""), affiliation: String(profile.affiliation || ""), country: String(profile.country || ""), portraitUrl: bundle.portraitUrl, researchAreas: Array.isArray(profile.researchAreas) ? normalizeTags(profile.researchAreas, 15) : [], hIndex: metrics.googleScholarHIndex ?? metrics.hIndex, i10Index: metrics.googleScholarI10Index ?? metrics.i10Index, citationCount: metrics.googleScholarTotalCitations ?? metrics.totalCitations, publicationCount: publishedCount || undefined, metricSource: "Google Scholar", hasScopus: Boolean(profile.scopus || metrics.scopusHIndex), hasOrcid: Boolean(profile.orcid), hasGoogleScholar: Boolean(profile.googleScholar), researchFields: [network.primaryResearchField, ...network.secondaryResearchFields].filter(Boolean), methodologicalExpertise: network.methodologicalExpertise, industryExpertise: network.industryExpertise, collaborationAvailable: network.allowCollaborationDiscovery && network.collaboration.available, recommendationMatchingEnabled: network.allowRecommendationMatching, collaborationInterests: network.allowCollaborationDiscovery ? network.collaboration.interests : [], collaborationSummary: network.allowCollaborationDiscovery ? network.collaboration.summary : "", createdAt: bundle.identity.createdAt, updatedAt: bundle.identity.updatedAt };
  const summaries = parse<PublicScholarSummary[]>(storage, PUBLIC_SCHOLAR_SUMMARIES_KEY, []);
  storage.setItem(PUBLIC_SCHOLAR_SUMMARIES_KEY, JSON.stringify([...summaries.filter(item => item.scholarId !== summary.scholarId), summary]));
}

export function readPublicScholarBundleById(scholarId: string, storage: StorageLike | undefined = browserStorage()): PublicScholarBundle | undefined {
  return parse<PublicScholarBundle | undefined>(storage, `${PUBLIC_SCHOLAR_BUNDLE_PREFIX}${scholarId}`, undefined);
}

export function resolvePublicScholarBySlug(slug: string, storage: StorageLike | undefined = browserStorage()): { bundle?: PublicScholarBundle; redirectSlug?: string } {
  const normalized = String(slug || "").toLowerCase();
  const identity = readPublicScholarRegistry(storage).find(item => item.publicSlug.toLowerCase() === normalized);
  if (identity) { const bundle = readPublicScholarBundleById(identity.id, storage); return { bundle: bundle ? { ...bundle, identity: ensureAudienceVisibility(identity) } : undefined }; }
  const redirect = parse<Array<{ oldSlug: string; newSlug: string; scholarId: string }>>(storage, PUBLIC_SCHOLAR_REDIRECTS_KEY, []).find(item => item.oldSlug.toLowerCase() === normalized);
  return redirect ? { redirectSlug: redirect.newSlug } : {};
}

export function changePublicScholarSlug(identity: PublicScholarIdentity, requestedSlug: string, storage: StorageLike | undefined = browserStorage()): { identity?: PublicScholarIdentity; error?: string } {
  const checked = validatePublicSlug(requestedSlug);
  if (!checked.valid) return { error: checked.reason };
  if (!isPublicSlugAvailable(checked.normalized, identity.id, storage)) return { error: "This public address is already in use." };
  if (!storage || checked.normalized === identity.publicSlug) return { identity };
  const redirects = parse<Array<{ oldSlug: string; newSlug: string; scholarId: string; createdAt: string }>>(storage, PUBLIC_SCHOLAR_REDIRECTS_KEY, []);
  storage.setItem(PUBLIC_SCHOLAR_REDIRECTS_KEY, JSON.stringify([...redirects.filter(item => item.oldSlug !== identity.publicSlug), { oldSlug: identity.publicSlug, newSlug: checked.normalized, scholarId: identity.id, createdAt: new Date().toISOString() }]));
  const updated = saveActivePublicIdentity({ ...identity, publicSlug: checked.normalized, updatedAt: new Date().toISOString() }, storage);
  const bundle = readPublicScholarBundleById(identity.id, storage);
  if (bundle) storage.setItem(`${PUBLIC_SCHOLAR_BUNDLE_PREFIX}${identity.id}`, JSON.stringify({ ...bundle, identity: updated }));
  const summaries = parse<PublicScholarSummary[]>(storage, PUBLIC_SCHOLAR_SUMMARIES_KEY, []);
  storage.setItem(PUBLIC_SCHOLAR_SUMMARIES_KEY, JSON.stringify(summaries.map(item => item.scholarId === identity.id ? { ...item, publicSlug: updated.publicSlug } : item)));
  return { identity: updated };
}

export function migrateLegacyGeneratedTitleSlug(identity: PublicScholarIdentity, profileName: string, storage: StorageLike | undefined = browserStorage()): { identity: PublicScholarIdentity; migrated: boolean; reason?: string } {
  const legacyGeneratedSlug = slugifyLegacyScholarName(profileName);
  const preferredSlug = slugifyScholarName(profileName);
  if (!preferredSlug || preferredSlug === legacyGeneratedSlug || identity.publicSlug !== legacyGeneratedSlug) return { identity, migrated: false, reason: "The current address is custom or does not contain a removable title." };
  if (!isPublicSlugAvailable(preferredSlug, identity.id, storage)) return { identity, migrated: false, reason: `/${preferredSlug} is already in use.` };
  const changed = changePublicScholarSlug(identity, preferredSlug, storage);
  return changed.identity ? { identity: changed.identity, migrated: true } : { identity, migrated: false, reason: changed.error || "The title-free address could not be saved." };
}

export function listPublicScholarSummaries(options: { offset?: number; limit?: number; query?: string; country?: string; audience?: ScholarAudience } = {}, storage: StorageLike | undefined = browserStorage()): { items: PublicScholarSummary[]; total: number } {
  const offset = Math.max(0, options.offset || 0); const limit = Math.min(48, Math.max(1, options.limit || 12)); const query = String(options.query || "").trim().toLowerCase();
  const audience = options.audience || "publicVisitor";
  const identities = new Map(readPublicScholarRegistry(storage).map(ensureAudienceVisibility).filter(identity => identity.status === "active" && identity.visibility.publicEnabled && (audience === "publicVisitor" ? identity.visibility.allowPublicSearch : identity.visibility.networkVisible)).map(identity => [identity.id, identity]));
  const summaries = parse<PublicScholarSummary[]>(storage, PUBLIC_SCHOLAR_SUMMARIES_KEY, []).filter(item => identities.has(item.scholarId)).map(item => { const identity = identities.get(item.scholarId)!; const fields = identity.visibility.fieldAudience; const network = identity.networkProfile; const researchVisible = network.allowResearchInterestDiscovery && canAudienceView(fields.researchInterests, audience); const collaborationVisible = canAudienceView(network.collaboration.visibility, audience) && network.allowCollaborationDiscovery; return { ...item, recommendationMatchingEnabled: network.allowRecommendationMatching, portraitUrl: canAudienceView(fields.profilePhoto, audience) ? item.portraitUrl : undefined, designation: network.card.showDesignation && canAudienceView(fields.designation, audience) ? item.designation : "", affiliation: network.card.showAffiliation && network.allowInstitutionDiscovery && canAudienceView(fields.institution, audience) ? item.affiliation : "", country: network.card.showCountry && canAudienceView(fields.country, audience) ? item.country : "", researchAreas: researchVisible ? item.researchAreas : [], researchFields: researchVisible ? item.researchFields : [], methodologicalExpertise: researchVisible ? item.methodologicalExpertise : [], industryExpertise: researchVisible ? item.industryExpertise : [], hIndex: canAudienceView(fields.hIndex, audience) ? item.hIndex : undefined, i10Index: canAudienceView(fields.i10Index, audience) ? item.i10Index : undefined, citationCount: canAudienceView(fields.citations, audience) ? item.citationCount : undefined, hasScopus: network.card.showScopus && canAudienceView(fields.scopusIndicators, audience) ? item.hasScopus : false, hasOrcid: network.card.showOrcid && canAudienceView(fields.orcid, audience) ? item.hasOrcid : false, collaborationAvailable: network.card.showCollaboration && collaborationVisible ? item.collaborationAvailable : false, collaborationInterests: network.card.showCollaboration && collaborationVisible ? item.collaborationInterests : [], collaborationSummary: collaborationVisible ? item.collaborationSummary : "" }; }).filter(item => !query || [item.name, item.designation, item.affiliation, item.country, ...item.researchAreas, ...item.researchFields, ...item.methodologicalExpertise, ...item.industryExpertise, ...item.collaborationInterests].some(value => String(value).toLowerCase().includes(query))).filter(item => !options.country || item.country === options.country);
  return { items: summaries.slice(offset, offset + limit), total: summaries.length };
}

export function withRecordVisibility(rows: any[], scholarId: string, fallback: VisibilityLevel): any[] {
  return rows.map(row => row && typeof row === "object" ? { ...row, scholarId: row.scholarId || scholarId, visibility: resolveLegacyItemVisibility(row, fallback) } : row);
}
