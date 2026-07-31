import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, Navigate } from "react-router-dom";
import { ScholarDataOverrideProvider, useScholarData, type ScholarDataContextType } from "@/context/ScholarDataContext";
import { usePlatformDesign } from "@/context/PlatformDesignContext";
import { useAuthentication, useCurrentUser } from "@/context/CurrentUserContext";
import { getCanonicalScholarUrl, getScholarPagePath } from "@/lib/publicRoutes";
import { getPublishedPublications } from "@/lib/publicPublicationSelectors";
import { readPublicScholarBundleById, resolvePublicScholarBySlug, savePublicScholarBundle, withRecordVisibility, type PublicProfileField, type PublicProfileSection, type PublicScholarBundle, type PublicScholarIdentity, type PublicScholarPage } from "@/lib/publicScholarRepository";
import { canAudienceView, canViewConfiguredKey, canViewItem, resolveScholarAudience, type ScholarAudience, type VisibilityLevel } from "@/lib/scholarVisibility";
import { recordRecentlyViewed } from "@/lib/scholarNetworkRepository";
import { resolveSupabaseScholarBundle } from "@/lib/supabaseScholarRepository";

type PublicScholarStatus = "loading" | "ready" | "not-found" | "private" | "unavailable";
interface PublicScholarContextValue {
  status: PublicScholarStatus;
  page: PublicScholarPage;
  identity?: PublicScholarIdentity;
  bundle?: PublicScholarBundle;
  isOwner: boolean;
  audience: ScholarAudience;
  actualAudience: ScholarAudience;
  viewerIsNetworkMember: boolean;
  previewAudience: ScholarAudience | null;
  setPreviewAudience: (audience: ScholarAudience | null) => void;
  canViewPage: (page: PublicScholarPage) => boolean;
  canViewSection: (section: PublicProfileSection) => boolean;
  canViewField: (field: PublicProfileField) => boolean;
  canonicalUrl?: string;
  pagePath: (page: PublicScholarPage) => string;
}

const PublicScholarContext = createContext<PublicScholarContextValue | undefined>(undefined);
const AUDIENCE_PREVIEW_SESSION_KEY = "scholarivo_owner_audience_preview";
const deniedSetter = () => { if (import.meta.env.DEV) console.warn("A public scholar page attempted an owner-only state mutation; the write was blocked."); };
const scopeRows = (rows: any[], scholarId: string, fallback: VisibilityLevel, previouslyScoped: any[] = []) => {
  const priorVisibility = new Map(previouslyScoped.filter(row => row && typeof row === "object" && row.id != null).map(row => [String(row.id), row.visibility]));
  return withRecordVisibility(rows.map(row => row && typeof row === "object" && row.visibility === undefined && row.id != null && priorVisibility.has(String(row.id)) ? { ...row, visibility: priorVisibility.get(String(row.id)) } : row), scholarId, fallback);
};

function RecentlyViewedBridge({ ownerScholarId, viewedScholarId, active }: { ownerScholarId: string; viewedScholarId?: string; active: boolean }) { useEffect(() => { if (active && viewedScholarId) recordRecentlyViewed(ownerScholarId, viewedScholarId); }, [active, ownerScholarId, viewedScholarId]); return null; }

const redactBundle = (bundle: PublicScholarBundle, audience: ScholarAudience): PublicScholarBundle => {
  const visibility = bundle.identity.visibility; const fields = visibility.fieldAudience;
  const profile = { ...bundle.scholarProfile };
  const hide = (field: PublicProfileField, keys: string[]) => { if (!canAudienceView(fields[field], audience)) keys.forEach(key => { profile[key] = ""; }); };
  hide("designation", ["designation"]); hide("biography", ["shortBio", "longBio", "personalStatement"]);
  hide("institution", ["affiliation"]); hide("country", ["country"]); hide("researchInterests", ["researchAreas"]);
  hide("googleScholar", ["googleScholar"]); hide("orcid", ["orcid"]); hide("scopus", ["scopus"]); hide("wos", ["wos"]);
  hide("linkedin", ["linkedin"]); hide("email", ["email"]); hide("facebook", ["facebook"]); hide("whatsapp", ["whatsapp", "phone"]); hide("xProfile", ["xProfile"]); hide("personalWebsite", ["personalWebsite"]); hide("cvDownload", ["cvUrl"]);
  const metrics = { ...bundle.researchMetrics };
  if (!canAudienceView(fields.hIndex, audience)) { metrics.hIndex = undefined; metrics.googleScholarHIndex = undefined; metrics.scopusHIndex = undefined; }
  if (!canAudienceView(fields.i10Index, audience)) { metrics.i10Index = undefined; metrics.googleScholarI10Index = undefined; }
  if (!canAudienceView(fields.citations, audience)) { metrics.totalCitations = undefined; metrics.googleScholarTotalCitations = undefined; metrics.scopusTotalCitations = undefined; }
  if (!canAudienceView(fields.scopusIndicators, audience)) { metrics.scopusPublications = undefined; metrics.scopusTotalCitations = undefined; metrics.scopusHIndex = undefined; }
  const filter = (rows: any[], page: PublicScholarPage, fallback: VisibilityLevel) => rows.filter(item => canViewItem(item?.visibility, visibility.pageAudience[page], audience, fallback));
  const publications = filter(getPublishedPublications(bundle.publications), "publications", "public").map(item => canAudienceView(fields.publicationQuality, audience) ? { ...item, audienceVisibilityAuthorized: true } : { ...item, audienceVisibilityAuthorized: true, quartile: undefined, sjrQuartile: undefined, currentSjrQuartile: undefined, scopusQuartile: undefined, abdcRank: undefined, absRank: undefined, wosIndex: undefined, publicationQuality: undefined, quality: undefined });
  return { ...bundle, portraitUrl: canAudienceView(fields.profilePhoto, audience) ? bundle.portraitUrl : undefined, scholarProfile: profile, researchMetrics: metrics, publications, projects: filter(bundle.projects, "projects", "public"), awards: filter(bundle.awards, "awards", "public"), teachingCourses: filter(bundle.teachingCourses, "teaching", "network"), experience: filter(bundle.experience, "experience", "public"), blogPosts: filter(bundle.blogPosts.filter(item => item.status === "Published"), "blog", "private") };
};

function PublicMeta({ value }: { value: PublicScholarContextValue }) {
  useEffect(() => {
    const name = value.identity?.displayName || "Scholar profile";
    const pageLabel = value.page === "home" ? "" : `${value.page.charAt(0).toUpperCase()}${value.page.slice(1)} | `;
    document.title = value.status === "ready" ? `${pageLabel}${name} | Scholarivo` : "Scholar profile unavailable | Scholarivo";
    const canonical = value.identity ? getCanonicalScholarUrl(value.identity.publicSlug) : undefined;
    const description = value.status === "ready" ? `Explore ${name}'s public Scholarivo research profile.` : "This Scholarivo profile is not publicly available.";
    const setMeta = (selector: string, attribute: string, content: string) => { let element = document.head.querySelector(selector) as HTMLMetaElement | null; if (!element) { element = document.createElement(selector.startsWith("link") ? "link" : "meta") as HTMLMetaElement; const match = selector.match(/\[(.+?)="(.+?)"\]/); if (match) element.setAttribute(match[1], match[2]); document.head.appendChild(element); } element.setAttribute(attribute, content); };
    setMeta('meta[name="description"]', "content", description);
    const publicPortrait = value.identity && canAudienceView(value.identity.visibility.fieldAudience.profilePhoto, "publicVisitor") ? value.bundle?.portraitUrl : undefined;
    setMeta('meta[property="og:title"]', "content", document.title); setMeta('meta[property="og:description"]', "content", description); setMeta('meta[property="og:url"]', "content", canonical || "https://scholarivo.com"); setMeta('meta[property="og:image"]', "content", publicPortrait || "https://scholarivo.com/brand/scholarivo-official-logo.png"); setMeta('meta[name="twitter:card"]', "content", "summary_large_image"); setMeta('meta[name="twitter:title"]', "content", document.title); setMeta('meta[name="twitter:description"]', "content", description); setMeta('meta[name="twitter:image"]', "content", publicPortrait || "https://scholarivo.com/brand/scholarivo-official-logo.png");
    setMeta('meta[name="robots"]', "content", value.status === "ready" && value.identity?.visibility.allowSearchEngineIndexing && canViewConfiguredKey(value.page, "publicVisitor", value.identity.visibility.pageAudience) ? "index,follow" : "noindex,nofollow");
    if (canonical) setMeta('link[rel="canonical"]', "href", value.page === "home" ? canonical : new URL(value.page, `${canonical}/`).toString());
  }, [value.bundle?.portraitUrl, value.identity, value.page, value.status]);
  return null;
}

export function PublicScholarProvider({ publicSlug, page, children }: { publicSlug: string; page: PublicScholarPage; children: ReactNode }) {
  const ownerData = useScholarData(); const platform = usePlatformDesign(); const currentUser = useCurrentUser(); const authentication = useAuthentication();
  const [previewAudience, setPreviewAudienceState] = useState<ScholarAudience | null>(() => { const value = sessionStorage.getItem(AUDIENCE_PREVIEW_SESSION_KEY); return value === "publicVisitor" || value === "networkScholar" ? value : null; });
  const [serverBundle, setServerBundle] = useState<PublicScholarBundle | null>();
  const setPreviewAudience = (value: ScholarAudience | null) => { if (value === "publicVisitor" || value === "networkScholar") sessionStorage.setItem(AUDIENCE_PREVIEW_SESSION_KEY, value); else sessionStorage.removeItem(AUDIENCE_PREVIEW_SESSION_KEY); setPreviewAudienceState(value); };
  useEffect(() => { if (!authentication.isAuthenticated) { sessionStorage.removeItem(AUDIENCE_PREVIEW_SESSION_KEY); setPreviewAudienceState(null); } }, [authentication.isAuthenticated]);
  const defaults = ownerData.publicIdentity.visibility.contentDefaults;
  const liveBundle = useMemo<PublicScholarBundle>(() => { const scholarId = ownerData.publicIdentity.id; const prior = readPublicScholarBundleById(scholarId); return { identity: ownerData.publicIdentity, scholarProfile: { ...ownerData.scholarProfile, scholarId }, researchMetrics: { ...ownerData.researchMetrics, scholarId }, citationGrowthGS: scopeRows(ownerData.citationGrowthGS, scholarId, "public", prior?.citationGrowthGS), citationGrowthScopus: scopeRows(ownerData.citationGrowthScopus, scholarId, "public", prior?.citationGrowthScopus), publications: scopeRows(ownerData.publications, scholarId, defaults.publications, prior?.publications), projects: scopeRows(ownerData.projects, scholarId, defaults.projects, prior?.projects), innovations: scopeRows(ownerData.innovations, scholarId, defaults.achievements, prior?.innovations), teachingCourses: scopeRows(ownerData.teachingCourses, scholarId, defaults.teaching, prior?.teachingCourses), experience: scopeRows(ownerData.experience, scholarId, defaults.experience, prior?.experience), awards: scopeRows(ownerData.awards, scholarId, defaults.awards, prior?.awards), galleryItems: scopeRows(ownerData.galleryItems, scholarId, "public", prior?.galleryItems), impactSnapshots: scopeRows(ownerData.impactSnapshots, scholarId, defaults.achievements, prior?.impactSnapshots), blogPosts: scopeRows(ownerData.blogPosts, scholarId, defaults.blogPosts, prior?.blogPosts), featureSettings: ownerData.featureSettings, appearanceSettings: ownerData.appearanceSettings, networkSettings: ownerData.networkSettings, designSettings: platform.savedSettings, portraitUrl: localStorage.getItem("scholarivo_profile_photo") || undefined }; }, [ownerData.publicIdentity, ownerData.scholarProfile, ownerData.researchMetrics, ownerData.citationGrowthGS, ownerData.citationGrowthScopus, ownerData.publications, ownerData.projects, ownerData.innovations, ownerData.teachingCourses, ownerData.experience, ownerData.awards, ownerData.galleryItems, ownerData.impactSnapshots, ownerData.blogPosts, ownerData.featureSettings, ownerData.appearanceSettings, ownerData.networkSettings, platform.savedSettings, defaults]);
  useEffect(() => { if (authentication.mode === "local-development") savePublicScholarBundle(liveBundle); }, [authentication.mode, liveBundle]);
  useEffect(() => {
    if (authentication.mode !== "supabase") { setServerBundle(undefined); return; }
    let active = true; setServerBundle(undefined);
    resolveSupabaseScholarBundle(publicSlug).then(value => { if (active) setServerBundle(value); }).catch(() => { if (active) setServerBundle(null); });
    return () => { active = false; };
  }, [authentication.isAuthenticated, authentication.mode, publicSlug]);
  const resolution = authentication.mode === "supabase"
    ? { bundle: serverBundle || undefined }
    : publicSlug.toLowerCase() === ownerData.publicIdentity.publicSlug.toLowerCase() ? { bundle: liveBundle } : resolvePublicScholarBySlug(publicSlug);
  const redirectSlug = "redirectSlug" in resolution ? resolution.redirectSlug : undefined;
  if (redirectSlug) return <Navigate to={getScholarPagePath(redirectSlug, page)} replace/>;
  const rawBundle = resolution.bundle; const identity = rawBundle?.identity;
  const activeScholar = authentication.mode === "local-development"
    ? ownerData.publicIdentity
    : authentication.scholar
      ? { id: authentication.scholar.id, userId: currentUser.id, status: authentication.scholar.status === "active" ? "active" as const : authentication.scholar.status === "deleted" ? "deleted" as const : "suspended" as const }
      : undefined;
  const actualAudience = resolveScholarAudience({ authenticated: authentication.isAuthenticated, user: currentUser, viewedScholar: identity, activeScholar });
  const isOwner = actualAudience === "owner"; const audience = isOwner && previewAudience ? previewAudience : actualAudience;
  const status: PublicScholarStatus = authentication.mode === "supabase" && serverBundle === undefined ? "loading" : !identity || !rawBundle ? "not-found" : identity.status !== "active" ? "unavailable" : !identity.visibility.publicEnabled && audience !== "owner" ? "private" : "ready";
  const bundle = status === "ready" && rawBundle ? redactBundle(rawBundle, audience) : undefined;
  const appendContactMessage: React.Dispatch<React.SetStateAction<any[]>> = update => { if (!identity || status !== "ready") return; const key = `scholarivo_public_contact_inbox_v1:${identity.id}`; let existing: any[] = []; try { const parsed = JSON.parse(localStorage.getItem(key) || "[]"); if (Array.isArray(parsed)) existing = parsed; } catch { existing = []; } const proposed = typeof update === "function" ? update([]) : update; const newest = Array.isArray(proposed) ? proposed[proposed.length - 1] : undefined; if (newest && typeof newest === "object") localStorage.setItem(key, JSON.stringify([...existing, { ...newest, scholarId: identity.id }])); };
  const value: PublicScholarContextValue = { status, page, identity, bundle, isOwner, audience, actualAudience, viewerIsNetworkMember: authentication.isScholarNetworkMember, previewAudience, setPreviewAudience, canViewPage: target => Boolean(identity && canViewConfiguredKey(target, audience, identity.visibility.pageAudience)), canViewSection: section => Boolean(identity && canViewConfiguredKey(section, audience, identity.visibility.sectionAudience)), canViewField: field => Boolean(identity && canViewConfiguredKey(field, audience, identity.visibility.fieldAudience)), canonicalUrl: identity ? getCanonicalScholarUrl(identity.publicSlug) : undefined, pagePath: target => identity ? getScholarPagePath(identity.publicSlug, target) : "/profile" };
  const overrides: Partial<ScholarDataContextType> | undefined = bundle ? { publicIdentity: bundle.identity, setPublicIdentity: deniedSetter, scholarProfile: bundle.scholarProfile as any, setScholarProfile: deniedSetter, researchMetrics: bundle.researchMetrics as any, setResearchMetrics: deniedSetter, citationGrowthGS: bundle.citationGrowthGS, setCitationGrowthGS: deniedSetter, citationGrowthScopus: bundle.citationGrowthScopus, setCitationGrowthScopus: deniedSetter, publications: bundle.publications, setPublications: deniedSetter, projects: bundle.projects, setProjects: deniedSetter, innovations: bundle.innovations, setInnovations: deniedSetter, teachingCourses: bundle.teachingCourses, setTeachingCourses: deniedSetter, experience: bundle.experience, setExperience: deniedSetter, awards: bundle.awards, setAwards: deniedSetter, galleryItems: bundle.galleryItems, setGalleryItems: deniedSetter, impactSnapshots: bundle.impactSnapshots, setImpactSnapshots: deniedSetter, networkSettings: bundle.networkSettings as any, setNetworkSettings: deniedSetter, appearanceSettings: bundle.appearanceSettings as any, setAppearanceSettings: deniedSetter, featureSettings: bundle.featureSettings as any, setFeatureSettings: deniedSetter, blogPosts: bundle.blogPosts as any, setBlogPosts: deniedSetter, contactMessages: [], setContactMessages: appendContactMessage } : undefined;
  const preview = isOwner ? <div className="sticky top-0 z-[60] flex flex-wrap items-center justify-center gap-2 border-b bg-amber-50 px-3 py-2 text-xs text-amber-950"><strong>{previewAudience ? `Previewing your profile as ${previewAudience === "publicVisitor" ? "a public visitor" : previewAudience === "networkScholar" ? "a Scholarivo scholar" : "you"}.` : identity?.visibility.publicEnabled ? "Owner profile preview" : "Owner Preview — Not Public"}</strong>{[["View as Public", "publicVisitor"], ["View as Scholar", "networkScholar"], ["View as Me", null]].map(([label, target]) => <button key={label} type="button" onClick={() => setPreviewAudience(target as ScholarAudience | null)} className="rounded-md border border-amber-300 bg-white px-2.5 py-1 font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-700">{label}</button>)}</div> : null;
  const content = <PublicScholarContext.Provider value={value}><PublicMeta value={value}/><RecentlyViewedBridge ownerScholarId={authentication.scholarId || ownerData.publicIdentity.id} viewedScholarId={identity?.id} active={status === "ready" && (actualAudience === "networkScholar" || actualAudience === "owner")}/>{preview}{children}</PublicScholarContext.Provider>;
  // Platform design is global. Scholar bundles override scholar-owned data only and must never
  // replace the authoritative platform design with a per-scholar snapshot or fallback.
  return overrides && bundle ? <ScholarDataOverrideProvider value={overrides}>{content}</ScholarDataOverrideProvider> : content;
}

export function usePublicScholar() { const value = useContext(PublicScholarContext); if (!value) throw new Error("usePublicScholar must be used within PublicScholarProvider"); return value; }
export function useOptionalPublicScholar() { return useContext(PublicScholarContext); }

export function PublicScholarPageGate({ children }: { children: ReactNode }) {
  const value = usePublicScholar();
  const unavailable = value.status !== "ready" || !value.canViewPage(value.page);
  if (!unavailable) return children;
  const pageLevel = value.identity?.visibility.pageAudience[value.page];
  const title = value.status === "loading" ? "Loading scholar profile" : value.status === "not-found" ? "This Scholarivo profile is unavailable or not published" : value.status === "private" ? "This Scholarivo profile is not published yet" : value.status === "unavailable" ? "Scholar profile unavailable" : pageLevel === "network" && value.audience === "publicVisitor" ? "This section is available to Scholarivo Network members" : "This section is not publicly available";
  const description = value.status === "loading" ? "Scholarivo is resolving the current session and audience-safe profile data." : value.status === "not-found" ? "The scholar may not have enabled their public profile, or the address may be unavailable." : value.status === "private" ? "The scholar has reserved this address but has not made the profile public." : value.status === "ready" ? "This section is not available to your current viewing audience." : "The requested Scholarivo profile cannot be displayed.";
  return <main className="mx-auto flex min-h-[55vh] max-w-2xl items-center px-5 py-16 text-center"><div className="w-full rounded-2xl border bg-background p-8 shadow-sm"><p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">Scholarivo</p><h1 className="mt-3 text-2xl font-bold">{title}</h1><p className="mt-3 text-muted-foreground">{description}</p>{pageLevel === "network" && value.audience === "publicVisitor" && <Link to={`/admin/login?returnTo=${encodeURIComponent(location.pathname)}`} className="mt-5 inline-flex rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Sign in</Link>}</div></main>;
}

export function PublicScholarPersistenceBridge() {
  const data = useScholarData(); const platform = usePlatformDesign();
  const authentication = useAuthentication();
  const bundle = useMemo<PublicScholarBundle>(() => { const scholarId = data.publicIdentity.id; const d = data.publicIdentity.visibility.contentDefaults; const prior = readPublicScholarBundleById(scholarId); return { identity: data.publicIdentity, scholarProfile: { ...data.scholarProfile, scholarId }, researchMetrics: { ...data.researchMetrics, scholarId }, citationGrowthGS: scopeRows(data.citationGrowthGS, scholarId, "public", prior?.citationGrowthGS), citationGrowthScopus: scopeRows(data.citationGrowthScopus, scholarId, "public", prior?.citationGrowthScopus), publications: scopeRows(data.publications, scholarId, d.publications, prior?.publications), projects: scopeRows(data.projects, scholarId, d.projects, prior?.projects), innovations: scopeRows(data.innovations, scholarId, d.achievements, prior?.innovations), teachingCourses: scopeRows(data.teachingCourses, scholarId, d.teaching, prior?.teachingCourses), experience: scopeRows(data.experience, scholarId, d.experience, prior?.experience), awards: scopeRows(data.awards, scholarId, d.awards, prior?.awards), galleryItems: scopeRows(data.galleryItems, scholarId, "public", prior?.galleryItems), impactSnapshots: scopeRows(data.impactSnapshots, scholarId, d.achievements, prior?.impactSnapshots), blogPosts: scopeRows(data.blogPosts, scholarId, d.blogPosts, prior?.blogPosts), featureSettings: data.featureSettings, appearanceSettings: data.appearanceSettings, networkSettings: data.networkSettings, designSettings: platform.savedSettings, portraitUrl: localStorage.getItem("scholarivo_profile_photo") || undefined }; }, [data.publicIdentity, data.scholarProfile, data.researchMetrics, data.citationGrowthGS, data.citationGrowthScopus, data.publications, data.projects, data.innovations, data.teachingCourses, data.experience, data.awards, data.galleryItems, data.impactSnapshots, data.blogPosts, data.featureSettings, data.appearanceSettings, data.networkSettings, platform.savedSettings]);
  useEffect(() => { if (authentication.mode === "local-development") savePublicScholarBundle(bundle); }, [authentication.mode, bundle]);
  return null;
}
