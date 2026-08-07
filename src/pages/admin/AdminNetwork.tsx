import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ScholarNetworkCard } from "@/components/ScholarNetworkCard";
import { ProfileSharePanel } from "@/components/ProfileSharePanel";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { 
  Building2, 
  MapPin, 
  BookOpen, 
  TrendingUp, 
  Calendar, 
  ExternalLink, 
  UserMinus, 
  Users, 
  Network, 
  ShieldAlert, 
  Mail, 
  Trash2, 
  Archive, 
  CheckCircle,
} from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { useScholarData } from "@/context/ScholarDataContext";
import { useAuthentication } from "@/context/CurrentUserContext";
import { changePublicScholarSlug, isPublicSlugAvailable, normalizeScholarNetworkProfile, PUBLIC_CONTENT_TYPES, PUBLIC_PROFILE_FIELDS, PUBLIC_PROFILE_SECTIONS, PUBLIC_SCHOLAR_PAGES, suggestAvailablePublicSlug, validatePublicSlug, type PublicContentType, type PublicProfileField, type PublicProfileSection, type PublicScholarPage, type PublicScholarNetworkProfile } from "@/lib/publicScholarRepository";
import { canAudienceView, VISIBILITY_DESCRIPTIONS, VISIBILITY_LABELS, VISIBILITY_LEVELS, VISIBILITY_PRESETS, type VisibilityLevel } from "@/lib/scholarVisibility";
import type { NetworkRecommendation } from "@/lib/scholarNetworkRepository";
import { getCanonicalScholarUrl } from "@/lib/publicRoutes";
import { getProfileCompletenessState } from "@/lib/scholarIdentity";
import { checkAuthoritativeSlugAvailability, saveAuthoritativePublicIdentity } from "@/lib/supabaseScholarSettingsRepository";
import { getScholarNetworkEligibility } from "@/lib/scholarNetworkEligibility";

const PAGE_NAMES: Record<PublicScholarPage, string> = { home: "Home", metrics: "Metrics", publications: "Publications", projects: "Projects", network: "Network", awards: "Awards", experience: "Experience", teaching: "Teaching", blog: "Blog", contact: "Contact", gallery: "Gallery", timeline: "Timeline", sris: "Research Intelligence" };
const FIELD_NAMES: Record<PublicProfileField, string> = { profilePhoto: "Profile photo", designation: "Designation", biography: "Biography", institution: "Institution", country: "Country", researchInterests: "Research interests", googleScholar: "Google Scholar", orcid: "ORCID", scopus: "Scopus", wos: "Web of Science", linkedin: "LinkedIn", email: "Email", facebook: "Facebook", whatsapp: "WhatsApp", xProfile: "X", personalWebsite: "Personal website", cvDownload: "CV download", hIndex: "H-index", i10Index: "i10-index", citations: "Citation totals", scopusIndicators: "Scopus indicators", publicationQuality: "Publication-quality information" };
const SECTION_NAMES: Record<PublicProfileSection, string> = { biography: "Biography", researchInterests: "Research interests", researchIdentity: "Research Identity", contactSocial: "Contact and Social", heroCtas: "Hero actions", researchImpact: "Research Impact", featuredPublications: "Featured publications", featuredProjects: "Featured projects", awardsSummary: "Awards summary", contact: "Contact section", cvDownload: "CV download", collaboration: "Collaboration information" };
const CONTENT_NAMES: Record<PublicContentType, string> = { publications: "New publications", projects: "New projects", awards: "New awards", blogPosts: "New blog posts", teaching: "New teaching records", experience: "New experience records", achievements: "New achievements" };
const COLLABORATION_OPTIONS = ["Co-authorship", "Grant applications", "Conference papers", "Data sharing", "Student supervision", "Peer review", "Academic events", "Industry partnerships"];
const tagsFromInput = (value: string) => value.split(",").map(item => item.trim()).filter(Boolean);

function VisibilitySelector({ value, onChange, label }: { value: VisibilityLevel; onChange: (value: VisibilityLevel) => void; label: string }) {
  return <label className="block"><span className="sr-only">{label} audience</span><select aria-label={`${label} audience`} value={value} onChange={event => onChange(event.target.value as VisibilityLevel)} className="min-h-10 w-full rounded-md border bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{VISIBILITY_LEVELS.map(level => <option key={level} value={level}>{VISIBILITY_LABELS[level]}</option>)}</select><span className="mt-1 block text-[10px] text-muted-foreground">{VISIBILITY_DESCRIPTIONS[value]}</span></label>;
}

export function AdminNetwork() {
  const [searchParams] = useSearchParams();
  const { 
    dataAuthorityReady,
    networkSettings, 
    setNetworkSettings, 
    publications, 
    projects, 
    experience,
    connectedScholars,
    setConnectedScholars,
    requestsSent,
    setRequestsSent,
    blockedScholars,
    setBlockedScholars,
    hiddenScholars,
    contactMessages,
    setContactMessages,
    publicIdentity,
    setPublicIdentity,
    scholarProfile,
    researchMetrics
  } = useScholarData();
  const authentication = useAuthentication();
  const [slugDraft, setSlugDraft] = useState(publicIdentity.publicSlug);
  const [slugStatus, setSlugStatus] = useState<{ available: boolean; message: string }>();
  const [savingNetworkProfile, setSavingNetworkProfile] = useState(false);
  const [savingPublicIdentity, setSavingPublicIdentity] = useState(false);
  const [networkSaveStatus, setNetworkSaveStatus] = useState<{
    state: "idle" | "dirty" | "saving" | "saved" | "error";
    message: string;
  }>({ state: "idle", message: "No unsaved Network Profile changes." });
  const [secondaryFieldsDraft, setSecondaryFieldsDraft] = useState(
    publicIdentity.networkProfile.secondaryResearchFields.join(", "),
  );
  const [researchInterestsDraft, setResearchInterestsDraft] = useState(
    publicIdentity.networkProfile.highlightedInterests.join(", "),
  );
  const [methodsDraft, setMethodsDraft] = useState(
    publicIdentity.networkProfile.methodologicalExpertise.join(", "),
  );
  const [industriesDraft, setIndustriesDraft] = useState(
    publicIdentity.networkProfile.industryExpertise.join(", "),
  );

  const [activeTab, setActiveTab] = useState<"settings" | "connected" | "sent" | "blocked" | "messages">(
    searchParams.get("tab") === "connected" ? "connected" : "settings"
  );
  useEffect(() => {
    const tab = searchParams.get("tab");
    if (tab === "connected" || tab === "settings") setActiveTab(tab);
  }, [searchParams]);
  useEffect(() => { setSlugDraft(publicIdentity.publicSlug); }, [publicIdentity.publicSlug]);
  useEffect(() => {
    if (!dataAuthorityReady) return;
    setSecondaryFieldsDraft(publicIdentity.networkProfile.secondaryResearchFields.join(", "));
    setResearchInterestsDraft(publicIdentity.networkProfile.highlightedInterests.join(", "));
    setMethodsDraft(publicIdentity.networkProfile.methodologicalExpertise.join(", "));
    setIndustriesDraft(publicIdentity.networkProfile.industryExpertise.join(", "));
  }, [
    dataAuthorityReady,
    publicIdentity.id,
  ]);
  const [selectedScholar, setSelectedScholar] = useState<any | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [removeScholar, setRemoveScholar] = useState<any | null>(null);
  const [removeOpen, setRemoveOpen] = useState(false);

  const handleViewProfile = (scholar: any) => {
    setSelectedScholar(scholar);
    setProfileOpen(true);
  };

  const handleRemoveClick = (scholar: any) => {
    setRemoveScholar(scholar);
    setRemoveOpen(true);
  };

  const handleRemoveConfirm = () => {
    if (!removeScholar) return;
    setConnectedScholars(connectedScholars.filter((s) => s.id !== removeScholar.id));
    toast.success("Connection removed");
    setRemoveOpen(false);
    setRemoveScholar(null);
  };

  const handleCancelRequest = (requestId: string) => {
    setRequestsSent(requestsSent.filter((r) => r.id !== requestId));
    toast.success("Connection request cancelled");
  };

  const handleBlockScholar = (scholar: any) => {
    setConnectedScholars(connectedScholars.filter((s) => s.id !== scholar.id));
    if (!blockedScholars.some((s) => s.id === scholar.id)) {
      setBlockedScholars([...blockedScholars, { ...scholar, blockedDate: new Date().toISOString().split("T")[0] }]);
    }
    toast.success("Scholar blocked");
  };

  const handleUnblockScholar = (scholarId: string) => {
    setBlockedScholars(blockedScholars.filter((s) => s.id !== scholarId));
    toast.success("Scholar unblocked");
  };

  const persistIdentity = (next: typeof publicIdentity) => {
    if (authentication.mode !== "supabase") {
      setPublicIdentity(next);
      return;
    }
    if (savingPublicIdentity) return;
    setSavingPublicIdentity(true);
    void saveAuthoritativePublicIdentity(next)
      .then(authoritativeIdentity => {
        setPublicIdentity(current => current.id === next.id ? authoritativeIdentity : current);
        setSlugDraft(authoritativeIdentity.publicSlug);
      })
      .catch(error => {
        toast.error(error instanceof Error ? error.message : "Your public-profile settings could not be saved.");
      })
      .finally(() => setSavingPublicIdentity(false));
  };

  const updateSetting = (key: keyof typeof networkSettings, value: any) => {
    setNetworkSettings({
      ...networkSettings,
      [key]: value
    });
    toast.success("Network settings updated");
  };

  const updatePublicVisibility = (patch: Partial<typeof publicIdentity.visibility>) => persistIdentity({
    ...publicIdentity,
    visibility: { ...publicIdentity.visibility, ...patch },
    updatedAt: new Date().toISOString(),
  });
  const updatePage = (page: PublicScholarPage, level: VisibilityLevel) => updatePublicVisibility({ pages: { ...publicIdentity.visibility.pages, [page]: level !== "private" }, pageAudience: { ...publicIdentity.visibility.pageAudience, [page]: level } });
  const updatePageLabel = (page: PublicScholarPage, label: string) => updatePublicVisibility({ pageLabels: { ...publicIdentity.visibility.pageLabels, [page]: label.slice(0, 28) } });
  const updateField = (field: PublicProfileField, level: VisibilityLevel) => updatePublicVisibility({ fields: { ...publicIdentity.visibility.fields, [field]: level !== "private" }, fieldAudience: { ...publicIdentity.visibility.fieldAudience, [field]: level } });
  const updateSection = (section: PublicProfileSection, level: VisibilityLevel) => updatePublicVisibility({ sectionAudience: { ...publicIdentity.visibility.sectionAudience, [section]: level } });
  const updateContentDefault = (content: PublicContentType, level: VisibilityLevel) => updatePublicVisibility({ contentDefaults: { ...publicIdentity.visibility.contentDefaults, [content]: level } });
  const applyPreset = (key: keyof typeof VISIBILITY_PRESETS) => { const preset = VISIBILITY_PRESETS[key]; const summary = `${preset.label}\n\nPages default to ${VISIBILITY_LABELS[preset.pages]}. Sections default to ${VISIBILITY_LABELS[preset.sections]}. Existing content is not deleted.`; if (!window.confirm(`Preview visibility preset:\n\n${summary}\n\nApply these visibility changes?`)) return; const pageOverrides = "pageOverrides" in preset ? preset.pageOverrides as Record<string, VisibilityLevel> : {}; const sectionOverrides = "sectionOverrides" in preset ? preset.sectionOverrides as Record<string, VisibilityLevel> : {}; const pages = Object.fromEntries(PUBLIC_SCHOLAR_PAGES.map(page => [page, pageOverrides[page] || preset.pages])) as typeof publicIdentity.visibility.pageAudience; const sections = Object.fromEntries(PUBLIC_PROFILE_SECTIONS.map(section => [section, sectionOverrides[section] || preset.sections])) as typeof publicIdentity.visibility.sectionAudience; const fields = { ...publicIdentity.visibility.fieldAudience, ...(preset.fields as Partial<typeof publicIdentity.visibility.fieldAudience>) }; const fullyPrivate = key === "private"; updatePublicVisibility({ publicEnabled: fullyPrivate ? false : publicIdentity.visibility.publicEnabled, networkVisible: fullyPrivate ? false : publicIdentity.visibility.networkVisible, pages: Object.fromEntries(PUBLIC_SCHOLAR_PAGES.map(page => [page, pages[page] !== "private"])) as typeof publicIdentity.visibility.pages, pageAudience: pages, sectionAudience: sections, fieldAudience: fields }); toast.success(`${preset.label} applied. You can customise every value.`); };
  const setPublicProfileEnabled = (enabled: boolean) => {
    if (!enabled && !window.confirm("Disable your public profile? Public pages and Network listing will become unavailable. Owner preview remains available.")) return;
    if (!enabled) setNetworkSettings(previous => ({ ...previous, joinNetwork: false }));
    updatePublicVisibility({
      publicEnabled: enabled,
      networkVisible: enabled ? publicIdentity.visibility.networkVisible : false,
      allowPublicSearch: enabled ? publicIdentity.visibility.allowPublicSearch : false,
      allowSearchEngineIndexing: enabled ? publicIdentity.visibility.allowSearchEngineIndexing : false,
    });
  };
  const setNetworkVisible = (enabled: boolean) => {
    if (enabled && !publicIdentity.visibility.publicEnabled) {
      toast.error("Enable your public profile before listing it in Scholarivo Network.");
      return;
    }
    setNetworkSettings(previous => ({ ...previous, joinNetwork: enabled }));
    updatePublicVisibility({ networkVisible: enabled });
  };
  const checkSlug = async () => {
    const checked = validatePublicSlug(slugDraft);
    if (!checked.valid) {
      setSlugStatus({ available: false, message: checked.reason || "This address is invalid." });
      return false;
    }
    try {
      const available = authentication.mode === "supabase"
        ? await checkAuthoritativeSlugAvailability(publicIdentity.id, checked.normalized)
        : isPublicSlugAvailable(checked.normalized, publicIdentity.id);
      setSlugStatus({
        available,
        message: available ? "This public address is available." : "This public address is already reserved.",
      });
      return available;
    } catch (error) {
      setSlugStatus({ available: false, message: error instanceof Error ? error.message : "Availability could not be checked." });
      return false;
    }
  };
  const saveSlug = async () => {
    const check = validatePublicSlug(slugDraft);
    if (!check.valid) { toast.error(check.reason); return; }
    if (!(await checkSlug())) return;
    if (!window.confirm(`Change your public profile address from /${publicIdentity.publicSlug} to /${check.normalized}? The previous address remains protected and this should not be changed frequently.`)) return;
    if (authentication.mode === "supabase") {
      const next = { ...publicIdentity, publicSlug: check.normalized, updatedAt: new Date().toISOString() };
      try {
        const authoritativeIdentity = await saveAuthoritativePublicIdentity(next);
        setPublicIdentity(authoritativeIdentity);
        setSlugDraft(authoritativeIdentity.publicSlug);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Unable to change public address.");
        return;
      }
    } else {
      const result = changePublicScholarSlug(publicIdentity, check.normalized);
      if (!result.identity) { toast.error(result.error || "Unable to change public address."); return; }
      setPublicIdentity(result.identity);
      setSlugDraft(result.identity.publicSlug);
    }
    toast.success("Public profile address updated. The previous address remains protected.");
  };
  const regenerateSlugFromName = () => {
    const suggestion = suggestAvailablePublicSlug({ firstName: (scholarProfile as any).firstName, lastName: (scholarProfile as any).lastName, fullName: scholarProfile.fullName, name: scholarProfile.name }, publicIdentity.id);
    setSlugDraft(suggestion);
    toast.info("Review the title-free address, then select Update Address to confirm it.");
  };
  const markNetworkDraftDirty = () => setNetworkSaveStatus({
    state: "dirty",
    message: "Unsaved Network Profile changes.",
  });
  const updateNetworkProfile = (patch: Partial<PublicScholarNetworkProfile>) => {
    markNetworkDraftDirty();
    setPublicIdentity(previous => ({
      ...previous,
      networkProfile: normalizeScholarNetworkProfile({ ...previous.networkProfile, ...patch }),
    }));
  };
  const updateCollaboration = (patch: Partial<PublicScholarNetworkProfile["collaboration"]>) => updateNetworkProfile({ collaboration: { ...publicIdentity.networkProfile.collaboration, ...patch } });
  const updateCard = (patch: Partial<PublicScholarNetworkProfile["card"]>) => updateNetworkProfile({ card: { ...publicIdentity.networkProfile.card, ...patch } });
  const saveNetworkDiscoveryProfile = async () => {
    const networkProfile = normalizeScholarNetworkProfile({
      ...publicIdentity.networkProfile,
      secondaryResearchFields: tagsFromInput(secondaryFieldsDraft),
      highlightedInterests: tagsFromInput(researchInterestsDraft),
      methodologicalExpertise: tagsFromInput(methodsDraft),
      industryExpertise: tagsFromInput(industriesDraft),
    });
    const identityToSave = {
      ...publicIdentity,
      networkProfile,
      updatedAt: new Date().toISOString(),
    };
    setPublicIdentity(identityToSave);
    if (authentication.mode !== "supabase") {
      setNetworkSaveStatus({ state: "saved", message: "Saved successfully in local development." });
      toast.success("Network discovery profile saved locally.");
      return;
    }
    setSavingNetworkProfile(true);
    setNetworkSaveStatus({ state: "saving", message: "Saving and refreshing authoritative Network settings…" });
    try {
      const authoritativeIdentity = await saveAuthoritativePublicIdentity(identityToSave);
      const authoritativeNetworkProfile = authoritativeIdentity.networkProfile;
      setPublicIdentity(authoritativeIdentity);
      setSecondaryFieldsDraft(authoritativeNetworkProfile.secondaryResearchFields.join(", "));
      setResearchInterestsDraft(authoritativeNetworkProfile.highlightedInterests.join(", "));
      setMethodsDraft(authoritativeNetworkProfile.methodologicalExpertise.join(", "));
      setIndustriesDraft(authoritativeNetworkProfile.industryExpertise.join(", "));
      setNetworkSaveStatus({
        state: "saved",
        message: "Saved successfully and refreshed from Supabase.",
      });
      toast.success("Network discovery profile saved and refreshed from Supabase.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Network discovery profile could not be saved.";
      setNetworkSaveStatus({ state: "error", message });
      toast.error(message);
    } finally {
      setSavingNetworkProfile(false);
    }
  };
  const useProfileResearchInterests = () => {
    const profileInterests = scholarProfile.researchAreas.map(value => String(value).trim()).filter(Boolean);
    if (profileInterests.length === 0) {
      toast.error("Add research interests under Profile & Bio before copying them.");
      return;
    }
    const copiedInterests = tagsFromInput(profileInterests.join(", "));
    setResearchInterestsDraft(copiedInterests.join(", "));
    updateNetworkProfile({ highlightedInterests: copiedInterests });
    toast.info("Profile interests copied into the Network draft. Select Save Network Profile to persist them.");
  };
  const networkPreview = useMemo<NetworkRecommendation>(() => {
    const profile = publicIdentity.networkProfile; const fields = publicIdentity.visibility.fieldAudience; const visible = (field: PublicProfileField) => canAudienceView(fields[field], "networkScholar"); const published = publications.filter(item => String(item?.status || "Published").toLowerCase() !== "draft" && item?.deleted !== true).length; const highlighted = new Set(profile.highlightedMetrics);
    return { scholarId: publicIdentity.id, publicSlug: publicIdentity.publicSlug, name: publicIdentity.displayName, designation: profile.card.showDesignation && visible("designation") ? scholarProfile.designation : "", affiliation: profile.card.showAffiliation && profile.allowInstitutionDiscovery && visible("institution") ? scholarProfile.affiliation : "", country: profile.card.showCountry && visible("country") ? scholarProfile.country : "", researchAreas: profile.allowResearchInterestDiscovery && visible("researchInterests") ? (profile.highlightedInterests.length ? profile.highlightedInterests : scholarProfile.researchAreas) : [], hIndex: highlighted.has("hIndex") && visible("hIndex") ? researchMetrics.googleScholarHIndex ?? researchMetrics.hIndex : undefined, i10Index: highlighted.has("i10Index") && visible("i10Index") ? researchMetrics.googleScholarI10Index ?? researchMetrics.i10Index : undefined, citationCount: highlighted.has("citations") && visible("citations") ? researchMetrics.googleScholarTotalCitations ?? researchMetrics.totalCitations : undefined, publicationCount: highlighted.has("publications") && published ? published : undefined, metricSource: "Google Scholar", hasScopus: profile.card.showScopus && visible("scopusIndicators") && Boolean(scholarProfile.scopus || researchMetrics.scopusHIndex), hasOrcid: profile.card.showOrcid && visible("orcid") && Boolean(scholarProfile.orcid), hasGoogleScholar: Boolean(scholarProfile.googleScholar), researchFields: [profile.primaryResearchField, ...profile.secondaryResearchFields].filter(Boolean), methodologicalExpertise: profile.methodologicalExpertise, industryExpertise: profile.industryExpertise, collaborationAvailable: profile.card.showCollaboration && profile.allowCollaborationDiscovery && canAudienceView(profile.collaboration.visibility, "networkScholar") && profile.collaboration.available, recommendationMatchingEnabled: profile.allowRecommendationMatching, collaborationInterests: profile.card.showCollaboration && profile.allowCollaborationDiscovery && canAudienceView(profile.collaboration.visibility, "networkScholar") ? profile.collaboration.interests : [], collaborationSummary: canAudienceView(profile.collaboration.visibility, "networkScholar") ? profile.collaboration.summary : "", createdAt: publicIdentity.createdAt, updatedAt: publicIdentity.updatedAt, recommendationScore: 0, recommendationReasons: [] };
  }, [publicIdentity, publications, researchMetrics, scholarProfile]);
  const completenessChecks = [publicIdentity.visibility.publicEnabled, publicIdentity.visibility.networkVisible, Boolean(publicIdentity.publicSlug), Boolean(publicIdentity.displayName), Boolean(scholarProfile.designation || scholarProfile.affiliation), Boolean(scholarProfile.researchAreas.length || publicIdentity.networkProfile.primaryResearchField), Boolean(publicIdentity.networkProfile.methodologicalExpertise.length), Boolean(publicIdentity.networkProfile.collaboration.summary || publicIdentity.networkProfile.collaboration.interests.length)];
  const completeness = Math.round(completenessChecks.filter(Boolean).length / completenessChecks.length * 100);
  const completenessState = getProfileCompletenessState(completeness);
  const directoryEligibility = getScholarNetworkEligibility({
    status: authentication.scholar?.status || "pending",
    onboardingStatus: authentication.scholar?.onboardingStatus || "not_started",
    publicEnabled: publicIdentity.visibility.publicEnabled,
    networkVisible: publicIdentity.visibility.networkVisible,
    displayName: publicIdentity.displayName,
    designation: scholarProfile.designation,
    affiliation: scholarProfile.affiliation,
    researchInterests: tagsFromInput(researchInterestsDraft),
    isTestAccount: authentication.scholar?.isTestAccount,
  });
  const currentPublicUrl = getCanonicalScholarUrl(slugDraft || publicIdentity.publicSlug);

  // Contact Message Actions
  const handleMarkAsRead = (msgId: string) => {
    setContactMessages(contactMessages.map((m) => m.id === msgId ? { ...m, status: "read" } : m));
    toast.success("Message marked as read");
  };

  const handleArchiveMessage = (msgId: string) => {
    setContactMessages(contactMessages.map((m) => m.id === msgId ? { ...m, status: "archived" } : m));
    toast.success("Message archived");
  };

  const handleDeleteMessage = (msgId: string) => {
    setContactMessages(contactMessages.filter((m) => m.id !== msgId));
    toast.success("Message deleted");
  };

  const newMessagesCount = contactMessages.filter((m) => m.status === "new").length;

  return (
    <div className="p-6 max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Scholarivo Network</h1>
        <p className="text-muted-foreground mt-0.5">Manage your academic network, connections, and visibility options</p>
      </div>

      <ProfileSharePanel publicSlug={publicIdentity.publicSlug} published={publicIdentity.visibility.publicEnabled}/>

      {/* Tabs Menu */}
      <div className="flex border-b border-border overflow-x-auto whitespace-nowrap">
        {[
          { id: "settings", label: "Network Settings" },
          { id: "connected", label: `Connected Scholars (${connectedScholars.length})` },
          { id: "sent", label: `Requests Sent (${requestsSent.length})` },
          { id: "blocked", label: `Blocked or Hidden (${blockedScholars.length + hiddenScholars.length})` },
          { 
            id: "messages", 
            label: (
              <span className="flex items-center gap-1.5">
                Contact Messages
                {newMessagesCount > 0 && (
                  <Badge className="bg-primary hover:bg-primary text-primary-foreground text-[10px] px-1.5 py-0.5 rounded-full shrink-0">
                    {newMessagesCount}
                  </Badge>
                )}
              </span>
            ) 
          },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors -mb-px shrink-0 ${
              activeTab === tab.id
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB CONTENT: SETTINGS */}
      {activeTab === "settings" && (
        <div className="glass-card rounded-xl p-6 space-y-6 border border-border/80">
          <section className="space-y-6 border-b pb-6">
            <div><h2 className="text-lg font-semibold">Visibility and Audience</h2><p className="text-xs text-muted-foreground">Control what public visitors, signed-in scholars, and only you can view.</p></div>
            <div className="space-y-3"><Label htmlFor="public-slug">Public Profile URL</Label><p className="break-all rounded-md border bg-muted/20 px-3 py-2 text-sm text-muted-foreground">{currentPublicUrl}</p><div className="grid gap-3 sm:grid-cols-[1fr_auto_auto_auto]"><Input id="public-slug" value={slugDraft} onChange={event => { setSlugDraft(event.target.value.toLowerCase()); setSlugStatus(undefined); }} aria-describedby="public-slug-help"/><Button variant="outline" onClick={checkSlug}>Check Availability</Button><Button variant="outline" onClick={regenerateSlugFromName}>Regenerate from Name</Button><Button onClick={saveSlug} disabled={slugDraft === publicIdentity.publicSlug}>Update Address</Button></div><p id="public-slug-help" className="text-xs text-muted-foreground">Titles such as Dr, Professor, Mr, Ms and Mrs are removed from generated addresses. Established addresses require confirmation before changing.</p>{slugStatus && <p role="status" className={`text-xs font-medium ${slugStatus.available ? "text-green-700 dark:text-green-300" : "text-red-700 dark:text-red-300"}`}>{slugStatus.message}</p>}</div>
            <div aria-busy={savingPublicIdentity}><h3 className="text-sm font-semibold">A. Profile Availability</h3><div className="mt-2 grid gap-3 sm:grid-cols-2">{[["Enable Public Profile", "Allow the canonical profile URL to be viewed.", publicIdentity.visibility.publicEnabled, setPublicProfileEnabled], ["Show My Profile in Scholarivo Network", "Include this profile in the Network directory.", publicIdentity.visibility.networkVisible, setNetworkVisible], ["Allow Public Search", "Allow discovery through Scholarivo public search.", publicIdentity.visibility.allowPublicSearch, (value: boolean) => updatePublicVisibility({ allowPublicSearch: value })], ["Allow Search Engine Indexing", "Permit indexing of Public pages and metadata only.", publicIdentity.visibility.allowSearchEngineIndexing, (value: boolean) => updatePublicVisibility({ allowSearchEngineIndexing: value })]].map(([label, description, checked, onChange]) => <div key={String(label)} className="flex items-center justify-between gap-4 rounded-lg border p-3"><div><Label>{String(label)}</Label><p className="text-xs text-muted-foreground">{String(description)}</p></div><Switch checked={Boolean(checked)} disabled={savingPublicIdentity} onCheckedChange={onChange as (value: boolean) => void}/></div>)}</div><p className="sr-only" role="status" aria-live="polite">{savingPublicIdentity ? "Saving public-profile publishing state" : "Public-profile publishing state saved"}</p></div>
            <div><h3 className="text-sm font-semibold">Visibility presets</h3><p className="text-xs text-muted-foreground">Each preset shows a confirmation preview and changes visibility values only.</p><div className="mt-2 flex flex-wrap gap-2">{Object.entries(VISIBILITY_PRESETS).map(([key, preset]) => <Button key={key} type="button" variant="outline" size="sm" onClick={() => applyPreset(key as keyof typeof VISIBILITY_PRESETS)}>{preset.label}</Button>)}</div></div>
            <div><h3 className="text-sm font-semibold">B. Page Visibility</h3><div className="mt-2 grid gap-2 sm:grid-cols-2">{PUBLIC_SCHOLAR_PAGES.map(page => <div key={page} className="rounded-lg border p-3"><Label htmlFor={`label-${page}`}>{PAGE_NAMES[page]}</Label><Input id={`label-${page}`} value={publicIdentity.visibility.pageLabels[page]} onChange={event => updatePageLabel(page, event.target.value)} className="my-2 h-8" maxLength={28}/><VisibilitySelector label={PAGE_NAMES[page]} value={publicIdentity.visibility.pageAudience[page]} onChange={value => updatePage(page, value)}/></div>)}</div></div>
            <div><h3 className="text-sm font-semibold">C. Profile Sections</h3><div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{PUBLIC_PROFILE_SECTIONS.map(section => <div key={section} className="rounded-lg border p-3"><Label>{SECTION_NAMES[section]}</Label><div className="mt-2"><VisibilitySelector label={SECTION_NAMES[section]} value={publicIdentity.visibility.sectionAudience[section]} onChange={value => updateSection(section, value)}/></div></div>)}</div></div>
            <div><h3 className="text-sm font-semibold">D–E. Contact, Identity and Metrics</h3><div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{PUBLIC_PROFILE_FIELDS.map(field => <div key={field} className="rounded-lg border p-3"><Label>{FIELD_NAMES[field]}</Label><div className="mt-2"><VisibilitySelector label={FIELD_NAMES[field]} value={publicIdentity.visibility.fieldAudience[field]} onChange={value => updateField(field, value)}/></div></div>)}</div></div>
            <div><h3 className="text-sm font-semibold">F. Content Defaults</h3><p className="text-xs text-muted-foreground">Applied to newly scoped records; existing editorial Draft or Published status remains separate.</p><div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{PUBLIC_CONTENT_TYPES.map(content => <div key={content} className="rounded-lg border p-3"><Label>{CONTENT_NAMES[content]}</Label><div className="mt-2"><VisibilitySelector label={CONTENT_NAMES[content]} value={publicIdentity.visibility.contentDefaults[content]} onChange={value => updateContentDefault(content, value)}/></div></div>)}</div></div>
          </section>
          <section className="space-y-5 border-b pb-6">
            <div><h2 className="text-lg font-semibold">Network Profile and Discovery</h2><p className="text-xs text-muted-foreground">Configure the privacy-safe directory card used by signed-in Scholarivo members. Changes use your existing profile data and never create substitute metrics.</p></div>
            <div className={`rounded-xl border p-4 ${directoryEligibility.eligible ? "border-emerald-200 bg-emerald-50/70 dark:border-emerald-900 dark:bg-emerald-950/25" : "border-amber-200 bg-amber-50/70 dark:border-amber-900 dark:bg-amber-950/25"}`}>
              <div className="flex items-center gap-2">
                {directoryEligibility.eligible ? <CheckCircle className="h-5 w-5 text-emerald-700 dark:text-emerald-300"/> : <ShieldAlert className="h-5 w-5 text-amber-700 dark:text-amber-300"/>}
                <p className="font-semibold">{directoryEligibility.eligible ? "Eligible for Network directory" : "Incomplete Network profile"}</p>
              </div>
              {directoryEligibility.eligible
                ? <p className="mt-2 text-xs text-muted-foreground">Your current profile satisfies every candidate predicate used by the live Network directory. You remain excluded from your own results.</p>
                : <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-muted-foreground">{directoryEligibility.missing.map(requirement => <li key={requirement}>{requirement}</li>)}</ul>}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">{[["Research-interest discovery", "Use visible research interests in Network search and matching.", publicIdentity.networkProfile.allowResearchInterestDiscovery, (value: boolean) => updateNetworkProfile({ allowResearchInterestDiscovery: value })], ["Institution discovery", "Use your institution when its audience permits Network members.", publicIdentity.networkProfile.allowInstitutionDiscovery, (value: boolean) => updateNetworkProfile({ allowInstitutionDiscovery: value })], ["Collaboration discovery", "Show permitted collaboration preferences in search and filters.", publicIdentity.networkProfile.allowCollaborationDiscovery, (value: boolean) => updateNetworkProfile({ allowCollaborationDiscovery: value })], ["Recommendation matching", "Use visible fields for transparent local recommendations.", publicIdentity.networkProfile.allowRecommendationMatching, (value: boolean) => updateNetworkProfile({ allowRecommendationMatching: value })]].map(([label, description, checked, onChange]) => <div key={String(label)} className="flex items-center justify-between gap-4 rounded-lg border p-3"><div><Label>{String(label)}</Label><p className="text-xs text-muted-foreground">{String(description)}</p></div><Switch checked={Boolean(checked)} onCheckedChange={onChange as (value: boolean) => void}/></div>)}</div>
            <div className="grid gap-4 md:grid-cols-2"><label className="space-y-1"><Label>Primary research field</Label><Input value={publicIdentity.networkProfile.primaryResearchField} maxLength={48} onChange={event => updateNetworkProfile({ primaryResearchField: event.target.value })} placeholder="e.g. Information Systems"/></label><label className="space-y-1"><Label>Secondary research fields</Label><Input value={secondaryFieldsDraft} onChange={event => { setSecondaryFieldsDraft(event.target.value); markNetworkDraftDirty(); }} placeholder="Comma-separated; up to 5"/></label><label className="space-y-1"><Label>Methods</Label><Input value={methodsDraft} onChange={event => { setMethodsDraft(event.target.value); markNetworkDraftDirty(); }} placeholder="Qualitative, SEM, Machine learning"/></label><label className="space-y-1"><Label>Industries</Label><Input value={industriesDraft} onChange={event => { setIndustriesDraft(event.target.value); markNetworkDraftDirty(); }} placeholder="Healthcare, Higher education"/></label><div className="space-y-2 md:col-span-2"><div className="flex flex-wrap items-center justify-between gap-2"><Label>Network research interests</Label><Button type="button" variant="outline" size="sm" onClick={useProfileResearchInterests}>Use Profile Research Interests</Button></div><Input value={researchInterestsDraft} onChange={event => { setResearchInterestsDraft(event.target.value); markNetworkDraftDirty(); }} placeholder="Comma-separated; at least one is required for directory eligibility"/><p className="text-xs text-muted-foreground">Profile & Bio interests and Network discovery interests are stored separately. Copying creates a draft and never overwrites custom Network interests until you save.</p></div></div>
            <div className="space-y-3 rounded-xl border p-4"><div className="flex items-center justify-between gap-4"><div><Label>Open to collaboration</Label><p className="text-xs text-muted-foreground">Display collaboration preferences only to the selected audience.</p></div><Switch checked={publicIdentity.networkProfile.collaboration.available} onCheckedChange={value => updateCollaboration({ available: value })}/></div><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{COLLABORATION_OPTIONS.map(option => <label key={option} className="flex items-center gap-2 rounded-md border p-2 text-sm"><input type="checkbox" checked={publicIdentity.networkProfile.collaboration.interests.includes(option)} onChange={event => updateCollaboration({ interests: event.target.checked ? [...publicIdentity.networkProfile.collaboration.interests, option] : publicIdentity.networkProfile.collaboration.interests.filter(value => value !== option) })}/>{option}</label>)}</div><label className="block space-y-1"><Label>Collaboration summary</Label><Textarea value={publicIdentity.networkProfile.collaboration.summary} onChange={event => updateCollaboration({ summary: event.target.value })} maxLength={280} placeholder="Describe suitable topics, contribution types or availability."/><span className="text-xs text-muted-foreground">{publicIdentity.networkProfile.collaboration.summary.length}/280</span></label><VisibilitySelector label="Collaboration preferences" value={publicIdentity.networkProfile.collaboration.visibility} onChange={value => updateCollaboration({ visibility: value })}/></div>
            <div><h3 className="text-sm font-semibold">Directory card fields</h3><div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{Object.entries({ showDesignation: "Designation", showAffiliation: "Affiliation", showCountry: "Country", showCollaboration: "Collaboration badges", showScopus: "Scopus badge", showOrcid: "ORCID badge" }).map(([key, label]) => <label key={key} className="flex items-center justify-between rounded-md border p-3 text-sm"><span>{label}</span><Switch checked={publicIdentity.networkProfile.card[key as keyof PublicScholarNetworkProfile["card"]]} onCheckedChange={value => updateCard({ [key]: value })}/></label>)}</div></div>
            <div><h3 className="text-sm font-semibold">Highlighted metrics</h3><p className="text-xs text-muted-foreground">Choose up to three. Missing metrics are omitted instead of displayed as zero.</p><div className="mt-2 flex flex-wrap gap-2">{([['hIndex', 'H-index'], ['i10Index', 'i10-index'], ['citations', 'Citations'], ['publications', 'Publications']] as const).map(([key, label]) => <label key={key} className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm"><input type="checkbox" checked={publicIdentity.networkProfile.highlightedMetrics.includes(key)} onChange={event => { const current = publicIdentity.networkProfile.highlightedMetrics; updateNetworkProfile({ highlightedMetrics: event.target.checked ? [...current, key].slice(0, 3) : current.filter(value => value !== key) }); }}/>{label}</label>)}</div></div>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/20 p-4"><div className="space-y-1"><p className="text-xs text-muted-foreground">Save writes the complete Network discovery profile to Supabase, then reloads the authoritative row before updating this screen.</p><p role="status" aria-live="polite" className={`text-xs font-semibold ${networkSaveStatus.state === "error" ? "text-destructive" : networkSaveStatus.state === "saved" ? "text-emerald-700 dark:text-emerald-300" : "text-muted-foreground"}`}>{networkSaveStatus.message}</p></div><Button type="button" onClick={saveNetworkDiscoveryProfile} disabled={savingNetworkProfile}>{savingNetworkProfile ? "Saving…" : "Save Network Profile"}</Button></div>
            <div className="grid gap-5 lg:grid-cols-[1fr_360px]"><div className="rounded-xl border p-4"><div className="flex items-center justify-between"><div><h3 className="font-semibold">Network profile completeness</h3><p className={`text-xs font-semibold ${completenessState.textClass}`}>{completenessState.label}</p></div><Badge variant="outline" className={completenessState.textClass}>{completeness}%</Badge></div><div className="mt-3 h-2 overflow-hidden rounded-full bg-muted"><div className={`h-full ${completenessState.backgroundClass}`} style={{ width: `${completeness}%` }}/></div><p className="mt-3 text-xs text-muted-foreground">Complete your identity, affiliation or designation, research field, methods and collaboration preferences to improve useful discovery. Listing still requires an active public profile and Network visibility.</p></div><div><h3 className="mb-2 font-semibold">Network card preview</h3><ScholarNetworkCard scholar={networkPreview} saved={false} onSave={() => undefined} preview/></div></div>
          </section>
          <div className="flex items-center justify-between border-b border-border pb-4">
            <div>
              <h2 className="text-lg font-semibold">Profile Visibility Status</h2>
              <p className="text-xs text-muted-foreground mt-0.5">Control who can discover and connect with you</p>
            </div>
            <Badge variant="secondary" className="bg-green-500/10 text-green-500 border-none font-semibold uppercase text-[10px]">
              {networkSettings.joinNetwork ? "Public Network Profile" : "Hidden Profile"}
            </Badge>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between py-2 border-b border-border/40 last:border-none">
              <div>
                <Label className="font-semibold text-sm">Join Scholarivo Network</Label>
                <p className="text-xs text-muted-foreground">List your profile in the directory for other verified scholars to discover</p>
              </div>
              <Switch checked={networkSettings.joinNetwork} onCheckedChange={setNetworkVisible} />
            </div>

            <div className="flex items-center justify-between py-2 border-b border-border/40 last:border-none">
              <div>
                <Label className="font-semibold text-sm">Allow Connection Requests</Label>
                <p className="text-xs text-muted-foreground">Allow other scholars to send you network connection invites</p>
              </div>
              <Switch checked={networkSettings.allowConnections} onCheckedChange={(v) => updateSetting("allowConnections", v)} />
            </div>

            <div className="flex items-center justify-between py-2 border-b border-border/40 last:border-none">
              <div>
                <Label className="font-semibold text-sm">Allow Collaboration Requests</Label>
                <p className="text-xs text-muted-foreground">Enable the "Request Collaboration" button on your public projects and pages</p>
              </div>
              <Switch checked={networkSettings.allowCollaborations} onCheckedChange={(v) => updateSetting("allowCollaborations", v)} />
            </div>

            <div className="flex items-center justify-between py-2 border-b border-border/40 last:border-none">
              <div>
                <Label className="font-semibold text-sm">Show Email to Connected Scholars Only</Label>
                <p className="text-xs text-muted-foreground">Hide your contact email from public guests; show only to accepted network connections</p>
              </div>
              <Switch checked={networkSettings.showEmailConnected} onCheckedChange={(v) => updateSetting("showEmailConnected", v)} />
            </div>

            <div className="flex items-center justify-between py-2 border-b border-border/40 last:border-none">
              <div>
                <Label className="font-semibold text-sm">Show WhatsApp to Connected Scholars Only</Label>
                <p className="text-xs text-muted-foreground">Hide WhatsApp contact options from standard guests; visible only to network connections</p>
              </div>
              <Switch checked={networkSettings.showWhatsAppConnected} onCheckedChange={(v) => updateSetting("showWhatsAppConnected", v)} />
            </div>

            <div className="flex items-center justify-between py-2 border-b border-border/40 last:border-none">
              <div>
                <Label className="font-semibold text-sm">Show Research Interests in Scholarivo Network</Label>
                <p className="text-xs text-muted-foreground">Display comma-separated research areas in search results and directory grids</p>
              </div>
              <Switch checked={networkSettings.showInterestsNetwork} onCheckedChange={(v) => updateSetting("showInterestsNetwork", v)} />
            </div>

            <div className="flex items-center justify-between py-2 border-b border-border/40 last:border-none">
              <div>
                <Label className="font-semibold text-sm">Show Publications to Connected Scholars</Label>
                <p className="text-xs text-muted-foreground">Restrict full publications archive views to connected members only</p>
              </div>
              <Switch checked={networkSettings.showPublicationsConnected} onCheckedChange={(v) => updateSetting("showPublicationsConnected", v)} />
            </div>

            <div className="flex items-center justify-between py-2 border-b border-border/40 last:border-none">
              <div>
                <Label className="font-semibold text-sm">Show Projects to Connected Scholars</Label>
                <p className="text-xs text-muted-foreground">Restrict detailed active project descriptions to connected scholars</p>
              </div>
              <Switch checked={networkSettings.showProjectsConnected} onCheckedChange={(v) => updateSetting("showProjectsConnected", v)} />
            </div>

            <div className="flex items-center justify-between py-2 border-b border-border/40 last:border-none">
              <div>
                <Label className="font-semibold text-sm">Show Gallery to Connected Scholars</Label>
                <p className="text-xs text-muted-foreground">Restrict gallery images to connected scholars</p>
              </div>
              <Switch checked={networkSettings.showGalleryConnected} onCheckedChange={(v) => updateSetting("showGalleryConnected", v)} />
            </div>

            <div className="flex items-center justify-between py-2 border-b border-border/40 last:border-none">
              <div>
                <Label className="font-semibold text-sm">Show Experience to Connected Scholars</Label>
                <p className="text-xs text-muted-foreground">Restrict detailed experience timelines to connected scholars</p>
              </div>
              <Switch checked={networkSettings.showExperienceConnected} onCheckedChange={(v) => updateSetting("showExperienceConnected", v)} />
            </div>

            <div className="flex items-center justify-between py-2 border-b border-border/40 last:border-none">
              <div>
                <Label className="font-semibold text-sm">Show Awards to Connected Scholars</Label>
                <p className="text-xs text-muted-foreground">Restrict academic awards lists to connected scholars</p>
              </div>
              <Switch checked={networkSettings.showAwardsConnected} onCheckedChange={(v) => updateSetting("showAwardsConnected", v)} />
            </div>
          </div>
        </div>
      )}

      {/* TAB CONTENT: CONNECTED SCHOLARS */}
      {activeTab === "connected" && (
        <div>
          {connectedScholars.length === 0 ? (
            <div className="glass-card rounded-xl p-8 text-center space-y-4 border border-border/80">
              <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mx-auto">
                <Users className="h-8 w-8 text-muted-foreground" />
              </div>
              <div className="space-y-2">
                <h2 className="text-lg font-semibold">No connected scholars yet</h2>
                <p className="text-muted-foreground text-sm">
                  Accepted network connections will appear here.
                </p>
              </div>
              <Link to="/network" target="_blank">
                <Button className="gap-2">
                  <Network className="h-4 w-4" />
                  Explore Scholarivo Network
                </Button>
              </Link>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {connectedScholars.map((scholar) => (
                <div key={scholar.id} className="glass-card rounded-xl p-5 space-y-4 border border-border/80">
                  <div className="flex items-start gap-3">
                    <div className="w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                      <span className="text-lg font-bold text-primary">
                        {scholar.name ? scholar.name.split(" ").map((n: string) => n[0]).slice(0, 2).join("") : "S"}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-semibold text-foreground leading-tight text-sm">{scholar.name}</h3>
                      <p className="text-xs text-muted-foreground truncate">{scholar.designation}</p>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Building2 className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{scholar.affiliation}</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      <span>{scholar.country}</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Calendar className="h-3.5 w-3.5 shrink-0" />
                      <span>Connected {scholar.connectedDate || "recently"}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1">
                    {(scholar.researchAreas || []).slice(0, 3).map((area: string) => (
                      <Badge key={area} variant="outline" className="text-[10px]">
                        {area}
                      </Badge>
                    ))}
                  </div>

                  <div className="grid grid-cols-3 gap-2 py-2 border-t border-border/50">
                    <div className="text-center">
                      <div className="flex items-center justify-center gap-0.5">
                        <BookOpen className="h-3 w-3 text-primary" />
                        <span className="text-xs font-bold text-foreground">{scholar.totalPublications || 0}</span>
                      </div>
                      <p className="text-[9px] text-muted-foreground">Publications</p>
                    </div>
                    <div className="text-center">
                      <div className="flex items-center justify-center gap-0.5">
                        <TrendingUp className="h-3 w-3 text-primary" />
                        <span className="text-xs font-bold text-foreground">{scholar.totalCitations || 0}</span>
                      </div>
                      <p className="text-[9px] text-muted-foreground">Citations</p>
                    </div>
                    <div className="text-center">
                      <span className="text-xs font-bold text-foreground">h-{scholar.hIndex || 0}</span>
                      <p className="text-[9px] text-muted-foreground">Index</p>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <Button
                      variant="default"
                      size="sm"
                      className="flex-1 gap-1 h-8 text-xs font-semibold"
                      onClick={() => handleViewProfile(scholar)}
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      View Shared Profile
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1 text-destructive hover:bg-destructive/5 hover:text-destructive h-8 text-xs"
                      onClick={() => handleBlockScholar(scholar)}
                      title="Block Scholar"
                    >
                      Block
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="gap-1 text-destructive hover:text-destructive h-8 text-xs"
                      onClick={() => handleRemoveClick(scholar)}
                    >
                      <UserMinus className="h-3.5 w-3.5" />
                      Remove
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB CONTENT: SENT REQUESTS */}
      {activeTab === "sent" && (
        <div className="space-y-4">
          {requestsSent.length === 0 ? (
            <div className="glass-card rounded-xl p-8 text-center space-y-4 border border-border/80">
              <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mx-auto">
                <Mail className="h-8 w-8 text-muted-foreground" />
              </div>
              <div className="space-y-2">
                <h2 className="text-lg font-semibold">No sent requests</h2>
                <p className="text-muted-foreground text-sm">
                  Active sent connection requests will appear here.
                </p>
              </div>
            </div>
          ) : (
            requestsSent.map((req) => (
              <div key={req.id} className="glass-card rounded-xl p-5 border border-border/80 flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-sm">
                    {req.name ? req.name.split(" ").map((n: string) => n[0]).slice(0, 2).join("") : "S"}
                  </div>
                  <div>
                    <h3 className="font-semibold text-sm">{req.name}</h3>
                    <p className="text-xs text-muted-foreground">{req.designation} · {req.affiliation}</p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">Sent on {req.sentDate}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Badge variant="outline" className="text-xs text-amber-500 bg-amber-500/10 border-amber-500/20">{req.status}</Badge>
                  <Button 
                    size="sm" 
                    variant="ghost" 
                    className="h-8 text-xs text-destructive hover:text-destructive"
                    onClick={() => handleCancelRequest(req.id)}
                  >
                    Cancel Request
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB CONTENT: BLOCKED OR HIDDEN */}
      {activeTab === "blocked" && (
        <div className="space-y-4">
          {blockedScholars.length === 0 && hiddenScholars.length === 0 ? (
            <div className="glass-card rounded-xl p-8 text-center space-y-4 border border-border/80">
              <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mx-auto">
                <ShieldAlert className="h-8 w-8 text-muted-foreground" />
              </div>
              <div className="space-y-2">
                <h2 className="text-lg font-semibold">No blocked or hidden scholars</h2>
                <p className="text-muted-foreground text-sm">
                  Any scholars you block or hide from search results will appear in this tab.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {blockedScholars.map((scholar) => (
                <div key={scholar.id} className="glass-card rounded-xl p-4 border border-border/80 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-destructive/10 flex items-center justify-center text-destructive font-bold text-xs">
                      {scholar.name ? scholar.name.split(" ").map((n: string) => n[0]).slice(0, 2).join("") : "S"}
                    </div>
                    <div>
                      <h3 className="font-semibold text-sm">{scholar.name}</h3>
                      <p className="text-xs text-muted-foreground">{scholar.affiliation} · {scholar.country}</p>
                      <p className="text-[10px] text-destructive/80">Blocked on {scholar.blockedDate || "recently"}</p>
                    </div>
                  </div>
                  <Button 
                    size="sm" 
                    variant="outline" 
                    className="h-8 text-xs text-primary hover:bg-primary/5"
                    onClick={() => handleUnblockScholar(scholar.id)}
                  >
                    Unblock
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB CONTENT: CONTACT MESSAGES */}
      {activeTab === "messages" && (
        <div className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold">Contact Messages Inbox</h2>
            <p className="text-xs text-muted-foreground mt-0.5">Manage messages received from your public contact page</p>
          </div>
          <Separator />

          {contactMessages.length === 0 ? (
            <div className="glass-card rounded-xl p-8 text-center space-y-4 border border-border/80">
              <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mx-auto">
                <Mail className="h-8 w-8 text-muted-foreground" />
              </div>
              <div className="space-y-2">
                <h2 className="text-lg font-semibold">No contact messages yet</h2>
                <p className="text-muted-foreground text-sm">
                  Messages submitted on your contact form will display here.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {contactMessages.map((msg) => (
                <div 
                  key={msg.id} 
                  className={`glass-card rounded-xl p-5 border transition-all ${
                    msg.status === "new" ? "border-primary bg-primary/5/10" : "border-border/80"
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-sm">{msg.name}</span>
                        {msg.affiliation && (
                          <span className="text-xs text-muted-foreground">({msg.affiliation})</span>
                        )}
                        <Badge 
                          variant="outline" 
                          className={`text-[10px] px-1.5 py-0.5 ${
                            msg.status === "new" ? "text-primary border-primary bg-primary/5" :
                            msg.status === "read" ? "text-muted-foreground border-border bg-muted/20" :
                            "text-gray-500 border-gray-200"
                          }`}
                        >
                          {msg.status}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Mail className="h-3 w-3" />
                        <a href={`mailto:${msg.email}`} className="hover:underline hover:text-primary">{msg.email}</a>
                      </div>
                      <p className="text-xs text-muted-foreground">Received on {new Date(msg.submittedAt).toLocaleString()}</p>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap sm:justify-end">
                      {msg.status === "new" && (
                        <Button 
                          size="sm" 
                          variant="outline" 
                          className="h-7 text-xs gap-1 border-primary/30 hover:bg-primary/5 text-primary"
                          onClick={() => handleMarkAsRead(msg.id)}
                        >
                          <CheckCircle className="h-3.5 w-3.5" /> Mark Read
                        </Button>
                      )}
                      {msg.status !== "archived" && (
                        <Button 
                          size="sm" 
                          variant="outline" 
                          className="h-7 text-xs gap-1"
                          onClick={() => handleArchiveMessage(msg.id)}
                        >
                          <Archive className="h-3.5 w-3.5 text-muted-foreground" /> Archive
                        </Button>
                      )}
                      <a 
                        href={`mailto:${msg.email}?subject=Re: ${msg.subject}`} 
                        className="inline-flex items-center justify-center rounded-md text-xs font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 border border-input bg-background hover:bg-accent hover:text-accent-foreground h-7 px-3 gap-1"
                      >
                        Reply
                      </a>
                      <Button 
                        size="sm" 
                        variant="ghost" 
                        className="h-7 text-xs text-destructive hover:bg-destructive/5 hover:text-destructive"
                        onClick={() => handleDeleteMessage(msg.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-border/40 space-y-2">
                    <p className="text-xs font-semibold text-foreground">Subject: {msg.subject}</p>
                    <p className="text-xs text-muted-foreground whitespace-pre-wrap leading-relaxed bg-muted/10 p-3 rounded-lg border border-border/20">
                      {msg.message}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Shared Profile Modal */}
      <Dialog open={profileOpen} onOpenChange={setProfileOpen}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                <span className="text-sm font-bold text-primary">
                  {selectedScholar?.name ? selectedScholar.name.split(" ").map((n: string) => n[0]).slice(0, 2).join("") : "S"}
                </span>
              </div>
              <span>Shared Scholar Profile</span>
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-6 pt-4">
            <div className="glass-card rounded-lg p-4 space-y-2 border border-border/50">
              <h3 className="font-semibold text-sm">{selectedScholar?.name}</h3>
              <p className="text-xs text-muted-foreground">{selectedScholar?.designation}</p>
              <p className="text-xs text-muted-foreground">{selectedScholar?.affiliation}</p>
              <div className="flex flex-wrap gap-1 pt-2">
                {selectedScholar?.researchAreas.map((area: string) => (
                  <Badge key={area} variant="outline" className="text-[10px]">{area}</Badge>
                ))}
              </div>
            </div>

            {/* Publications Section */}
            <div className="space-y-3">
              <h4 className="font-semibold text-sm flex items-center gap-2 border-b pb-1.5">
                <BookOpen className="h-4 w-4 text-primary" />
                Publications
              </h4>
              <div className="space-y-2">
                {publications.slice(0, 3).map((pub) => (
                  <div key={pub.id} className="glass-card rounded-lg p-3 border border-border/40">
                    <p className="text-xs font-semibold leading-snug">{pub.title}</p>
                    <p className="text-[10px] text-muted-foreground mt-1">{pub.journal} · {pub.year}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Projects Section */}
            <div className="space-y-3">
              <h4 className="font-semibold text-sm border-b pb-1.5">Projects</h4>
              <div className="space-y-2">
                {projects.slice(0, 2).map((proj) => (
                  <div key={proj.id} className="glass-card rounded-lg p-3 border border-border/40">
                    <p className="text-xs font-semibold">{proj.title}</p>
                    <p className="text-[10px] text-muted-foreground mt-1">{proj.shortDescription}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Experience Section */}
            <div className="space-y-3">
              <h4 className="font-semibold text-sm border-b pb-1.5">Experience</h4>
              <div className="space-y-2">
                {experience.slice(0, 2).map((exp) => (
                  <div key={exp.id} className="glass-card rounded-lg p-3 border border-border/40">
                    <p className="text-xs font-semibold">{exp.position}</p>
                    <p className="text-[10px] text-muted-foreground">{exp.organisation} · {exp.country}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Remove Confirmation Dialog */}
      <AlertDialog open={removeOpen} onOpenChange={setRemoveOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove Connection?</AlertDialogTitle>
            <AlertDialogDescription>
              This scholar will be removed from your Scholarivo Network connections.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleRemoveConfirm}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Remove Connection
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
