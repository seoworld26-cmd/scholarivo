import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useScholarData } from "@/context/ScholarDataContext";
import { toast } from "sonner";
import { derivePublicationQuality, getPublishedPublications } from "@/lib/researchMetricsSelectors";
import { usePublicationQuality } from "@/components/journal-quality/usePublicationQuality";
import { createScholarSyncSession, loadScholarSyncEligibility, loadScholarSyncReviewMatches, publishOwnScholarSyncDrafts, rejectScholarSyncReview, submitScholarSyncPayload, submitScopusScholarSyncPayload, type ScholarSyncEligibility, type ScholarSyncSession } from "@/lib/scholarSyncRepository";
import { 
  verifyAuthorOwnership, 
  getPublicationAuthorsList 
} from "@/lib/authorOwnership";
import { 
  Info,
  X,
  Check,
  Sparkles,
  Clipboard,
  Search,
  Clock,
  ArrowRight,
  AlertCircle
} from "lucide-react";

// Title similarity helper for matching
const getSimilarity = (t1: string, t2: string) => {
  const clean = (t: string) => t.toLowerCase().replace(/[^a-z0-9\s]/g, "").split(/\s+/).filter(w => w.length > 2);
  const w1 = new Set(clean(t1));
  const w2 = new Set(clean(t2));
  if (w1.size === 0 || w2.size === 0) return 0;
  let intersect = 0;
  for (const w of w1) {
    if (w2.has(w)) intersect++;
  }
  return intersect / Math.max(w1.size, w2.size);
};

export function AdminCitationSync() {
  const { publications: pubs, setPublications: setPubs, setResearchMetrics, researchMetrics, scholarProfile, setScholarProfile, showPublicCitationAsOfDate, setShowPublicCitationAsOfDate, impactSnapshots, setImpactSnapshots, defaultCitationSource, setDefaultCitationSource } = useScholarData();
  const qualityResolutions = usePublicationQuality(pubs);
  const [searchParams, setSearchParams] = useSearchParams();
  type SyncSection = "import" | "review" | "updates" | "history" | "settings";
  const sectionFromUrl = (value: string | null): SyncSection => ({ sync: "import", "review-matches": "review", "citation-updates": "updates", history: "history", settings: "settings" }[value || ""] as SyncSection) || "import";
  const [activeTab, setActiveTab] = useState<SyncSection>(() => sectionFromUrl(searchParams.get("section")));
  const [selectedDraftReviews, setSelectedDraftReviews] = useState<string[]>([]);
  const [scholarSyncEligibility, setScholarSyncEligibility] = useState<ScholarSyncEligibility | null>(null);

  const [ownershipReviewModal, setOwnershipReviewModal] = useState<{
    isOpen: boolean;
    newPub: any;
    profileName: string;
    variants: string[];
    authors: string[];
    matchedAuthor?: string;
    confidence: number;
    reason: string;
    status: "Draft" | "Published";
  } | null>(null);

  const [ownershipBlockedModal, setOwnershipBlockedModal] = useState<{
    isOpen: boolean;
    profileName: string;
    authors: string[];
    reason: string;
  } | null>(null);

  const getGSLastSync = () => {
    return researchMetrics.lastGoogleScholarSyncAt || "";
  };

  const getGSNextSyncAvailable = () => {
    return scholarSyncEligibility?.nextSyncAt || "";
  };

  const getGSSyncLockStatus = () => {
    const nextAvailableStr = getGSNextSyncAvailable();
    if (!nextAvailableStr) {
      return { isLocked: false, remainingText: "Sync available" };
    }
    const nextAvailable = new Date(nextAvailableStr);
    const now = new Date();
    if (now >= nextAvailable) {
      return { isLocked: false, remainingText: "Sync available" };
    }
    
    const diffMs = nextAvailable.getTime() - now.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    const diffHours = Math.floor((diffMs % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const diffMins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
    
    let remainingText = "";
    if (diffDays > 0) {
      remainingText = `Locked for ${diffDays} day${diffDays > 1 ? "s" : ""}`;
    } else if (diffHours > 0) {
      remainingText = `Locked for ${diffHours} hour${diffHours > 1 ? "s" : ""}`;
    } else {
      remainingText = `Locked for ${diffMins} min${diffMins !== 1 ? "s" : ""}`;
    }
    
    return { isLocked: true, remainingText };
  };

  // Only the complete server transaction may establish Google Scholar success
  // and cooldown. Legacy review actions must never create a browser-only lock.
  const activateGSSyncLock = () => undefined;

  const [syncSource, setSyncSource] = useState<"google" | "scopus">(() => searchParams.get("source") === "scopus" ? "scopus" : "google");

  useEffect(() => {
    const quality = derivePublicationQuality(pubs, qualityResolutions);
    const candidates = [
      { source: "Google Scholar", timestamp: researchMetrics.lastGoogleScholarSyncAt },
      { source: "Scopus", timestamp: (researchMetrics as any).lastScopusSyncAt },
    ].filter(candidate => candidate.timestamp);
    const additions = candidates.filter(candidate => !impactSnapshots.some(snapshot => snapshot.syncSession === `${candidate.source}:${candidate.timestamp}`)).map(candidate => ({
      id: `metric-${candidate.source.toLowerCase().replace(/\s+/g, "-")}-${candidate.timestamp}`,
      date: candidate.timestamp, snapshotDate: candidate.timestamp, source: candidate.source,
      syncSession: `${candidate.source}:${candidate.timestamp}`, notes: "Automatically preserved after a successful citation sync.",
      googleScholarCitations: researchMetrics.googleScholarTotalCitations ?? researchMetrics.totalCitations,
      googleScholarHIndex: researchMetrics.googleScholarHIndex ?? researchMetrics.hIndex,
      googleScholarI10Index: researchMetrics.googleScholarI10Index ?? researchMetrics.i10Index,
      scopusCitations: researchMetrics.scopusTotalCitations ?? 0, scopusHIndex: researchMetrics.scopusHIndex ?? 0,
      totalPublications: getPublishedPublications(pubs).length, wosPublications: quality.wos,
      q1: quality.q1, q2: quality.q2, q3: quality.q3, q4: quality.q4,
    }));
    if (additions.length) setImpactSnapshots(current => [...current, ...additions]);
  }, [impactSnapshots, pubs, qualityResolutions, researchMetrics, setImpactSnapshots]);

  useEffect(() => {
    const source = searchParams.get("source");
    if (source === "google" || source === "scopus") setSyncSource(source);
    setActiveTab(sectionFromUrl(searchParams.get("section")));
  }, [searchParams]);

  useEffect(() => {
    const section = { import: "sync", review: "review-matches", updates: "citation-updates", history: "history", settings: "settings" }[activeTab];
    if (searchParams.get("source") === syncSource && searchParams.get("section") === section) return;
    const next = new URLSearchParams(searchParams);
    next.set("tab", "citation-sync"); next.set("source", syncSource); next.set("section", section);
    setSearchParams(next, { replace: true });
  }, [activeTab, searchParams, setSearchParams, syncSource]);

  const getScopusLastSync = () => {
    return (researchMetrics as any)?.lastScopusSyncAt || "";
  };

  const getScopusNextSyncAvailable = () => {
    return (researchMetrics as any)?.nextScopusSyncAt || "";
  };

  const getScopusSyncLockStatus = () => {
    const nextAvailableStr = getScopusNextSyncAvailable();
    if (!nextAvailableStr) {
      return { isLocked: false, remainingText: "Sync available" };
    }
    const nextAvailable = new Date(nextAvailableStr);
    const now = new Date();
    if (now >= nextAvailable) {
      return { isLocked: false, remainingText: "Sync available" };
    }
    
    const diffMs = nextAvailable.getTime() - now.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    const diffHours = Math.floor((diffMs % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const diffMins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
    
    let remainingText = "";
    if (diffDays > 0) {
      remainingText = `Locked for ${diffDays} day${diffDays > 1 ? "s" : ""}`;
    } else if (diffHours > 0) {
      remainingText = `Locked for ${diffHours} hour${diffHours > 1 ? "s" : ""}`;
    } else {
      remainingText = `Locked for ${diffMins} min${diffMins !== 1 ? "s" : ""}`;
    }
    
    return { isLocked: true, remainingText };
  };

  // Only the complete server transaction may establish Scopus success and cooldown.
  const activateScopusSyncLock = () => undefined;

  const formatDate = (dateStr: string) => {
    if (!dateStr) return "Now";
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return dateStr;
    
    const day = date.getDate();
    const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    const month = months[date.getMonth()];
    const year = date.getFullYear();
    
    let hours = date.getHours();
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12;
    hours = hours ? hours : 12;
    const minutes = String(date.getMinutes()).padStart(2, '0');
    
    return `${day} ${month} ${year}, ${hours}:${minutes} ${ampm}`;
  };

  // Import states
  const [importText, setImportText] = useState("");
  const [parsedRecords, setParsedRecords] = useState<any[]>([]);

  // Editing imported record state
  const [editingRecord, setEditingRecord] = useState<any | null>(null);

  // SyncLens session statistics
  const [skippedCount, setSkippedCount] = useState(0);
  const [profileUpdatedThisSession, setProfileUpdatedThisSession] = useState(false);
  const [originalScannedCount, setOriginalScannedCount] = useState(0);
  const [syncSuccess, setSyncSuccess] = useState<any | null>(null);
  const [newPubsAddedCount, setNewPubsAddedCount] = useState(0);
  const [confirmAddRecord, setConfirmAddRecord] = useState<any | null>(null);
  const [pendingScopusProfileMetrics, setPendingScopusProfileMetrics] = useState<{
    scopusTotalCitations: number | null;
    scopusHIndex: number | null;
    scopusDocuments: number | null;
  } | null>(null);

  // Settings states
  const [syncSettings, setSyncSettings] = useState(() => {
    try {
      const raw = localStorage.getItem("scholarivo_sync_settings");
      return raw ? JSON.parse(raw) : { syncMode: "manual", weeklyReminder: false };
    } catch {
      return { syncMode: "manual", weeklyReminder: false };
    }
  });

  // Save settings helper
  const handleSaveSettings = (newSettings: any) => {
    setSyncSettings(newSettings);
    localStorage.setItem("scholarivo_sync_settings", JSON.stringify(newSettings));
    toast.success("Sync settings saved successfully.");
  };

  const triggerFileUpload = () => {
    document.getElementById("synclens-file-upload")?.click();
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const data = JSON.parse(text);
        
        // Reset statistics
        setSkippedCount(0);
        setNewPubsAddedCount(0);
        setOriginalScannedCount(Array.isArray(data.publications) ? data.publications.length : 0);
        setProfileUpdatedThisSession(data.profile ? true : false);
        setSyncSuccess(null);

        processSyncLensJSON(data);
      } catch (err) {
        toast.error("Failed to parse JSON file. Make sure it is a valid Scholarivo SyncLens export.");
        console.error(err);
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  // Helper to process Scholarivo SyncLens JSON file or pasted content
  const processSyncLensJSON = (data: any, isAutoSync: boolean = false) => {
    const platform = data.platform || (syncSource === "scopus" ? "Scopus" : "Google Scholar");

    if (platform === "Scopus") {
      const lock = getScopusSyncLockStatus();
      if (lock.isLocked) {
        const nextAvailableStr = getScopusNextSyncAvailable();
        const nextAvailable = nextAvailableStr ? new Date(nextAvailableStr).toLocaleString() : "the lock period ends";
        toast.warning(`Scopus data received. Updates are locked until ${nextAvailable}, but you can review the matches now.`);
      }

      // Store in pending state first. Do NOT apply immediately or update lock (L)
      if (data.profile) {
        const p = data.profile;
        setPendingScopusProfileMetrics({
          scopusTotalCitations: p.scopusTotalCitations !== undefined ? p.scopusTotalCitations : (p.totalCitations !== undefined ? p.totalCitations : null),
          scopusHIndex: p.scopusHIndex !== undefined ? p.scopusHIndex : (p.hIndex !== undefined ? p.hIndex : null),
          scopusDocuments: p.scopusDocuments !== undefined ? p.scopusDocuments : (p.documents !== undefined ? p.documents : null)
        });
      }

      // 2. Match publications
      if (Array.isArray(data.publications)) {
        const parsed: any[] = [];
        data.publications.forEach((pub: any) => {
          const matchResult = findScopusBestMatch(pub);
          parsed.push({
            id: `parsed-${Date.now()}-${Math.random()}`,
            title: pub.title || "Unknown Title",
            authors: pub.authors || "",
            source: pub.sourceTitle || "",
            year: pub.year ? Number(pub.year) : "",
            citations: Number(pub.scopusCitations || 0),
            matchedPubId: matchResult.matchedId,
            confidence: matchResult.confidence,
            status: matchResult.status,
            volume: pub.volume || "",
            issue: pub.issue || "",
            pages: pub.pages || "",
            articleNumber: pub.articleNumber || "",
            scopusEid: pub.scopusEid || "",
            scopusLink: pub.scopusLink || "",
            lastScopusSyncAt: pub.lastScopusSyncAt || data.exportedAt || new Date().toISOString()
          });
        });

        if (parsed.length === 0) {
          toast.error("No publication records found in the JSON data.");
          return;
        }

        setParsedRecords(parsed);
        setImportText("");
        setActiveTab("review");
        
        if (isAutoSync) {
          toast.success("SyncLens Scopus data received. Review matches before updating citations.");
        } else {
          toast.success(`Successfully loaded ${parsed.length} publications and updated profile metrics from SyncLens Scopus JSON.`);
        }
      } else {
        toast.error("Invalid SyncLens JSON format. No publications array found.");
      }
      return;
    }

    const lock = getGSSyncLockStatus();
    if (lock.isLocked) {
      toast.error("Google Scholar citation sync is temporarily locked to protect citation reliability.");
      return;
    }

    // 1. Update Profile Metrics (C)
    // Extension-delivered profile totals are applied only after the authenticated
    // ScholarSync endpoint persists them. Manual JSON remains a review-only path.
    if (data.profile && !isAutoSync) {
      const p = data.profile;
      const today = new Date().toISOString().split("T")[0];
      setResearchMetrics(prev => ({
        ...prev,
        googleScholarTotalCitations: p.totalCitations,
        googleScholarHIndex: p.hIndex,
        googleScholarI10Index: p.i10Index,
        googleScholarSinceYear: p.sinceYear,
        googleScholarSinceCitations: p.sinceCitations,
        googleScholarSinceHIndex: p.sinceHIndex,
        googleScholarSinceI10Index: p.sinceI10Index,
        lastGoogleScholarSyncAt: data.exportedAt || today
      }));
    }

    // 2. Match publications (D)
    if (Array.isArray(data.publications)) {
      const parsed: any[] = [];
      data.publications.forEach((pub: any) => {
        const matchResult = findBestMatch(pub.title, pub.year ? Number(pub.year) : undefined);
        parsed.push({
          id: `parsed-${Date.now()}-${Math.random()}`,
          title: pub.title || "Unknown Title",
          authors: pub.authors || "",
          source: pub.sourceTitle || "",
          year: pub.year ? Number(pub.year) : "",
          citations: Number(pub.googleScholarCitations || 0),
          matchedPubId: matchResult.matchedId,
          confidence: matchResult.confidence,
          status: matchResult.status,
          volume: pub.volume || "",
          issue: pub.issue || "",
          pages: pub.pages || "",
          articleNumber: pub.articleNumber || "",
          googleScholarUrl: pub.googleScholarUrl || "",
          lastGoogleScholarSyncAt: pub.lastGoogleScholarSyncAt || data.exportedAt || new Date().toISOString()
        });
      });

      if (parsed.length === 0) {
        toast.error("No publication records found in the JSON data.");
        return;
      }

      setParsedRecords(parsed);
      setImportText("");
      setActiveTab("review");
      
      if (isAutoSync) {
        toast.success("SyncLens data received. Review matches before updating citations.");
      } else {
        toast.success(`Successfully loaded ${parsed.length} publications and updated profile metrics from SyncLens JSON.`);
      }
    } else {
      toast.error("Invalid SyncLens JSON format. No publications array found.");
    }
  };

  useEffect(() => {
    // 0. Parse source query parameter
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get("source") === "scopus") {
      setSyncSource("scopus");
    } else if (urlParams.get("source") === "google-scholar") {
      setSyncSource("google");
    }

    // 1. Listen for window postMessage
    const handleMessage = async (event: MessageEvent) => {
      if (event.source !== window || event.origin !== window.location.origin) return;
      const data = event.data;
      if (data?.type === "SCHOLARIVO_SYNCLENS_SESSION_REQUEST") {
        try {
          const provider = data.provider === "scopus" ? "scopus" : "google_scholar";
          const session = await createScholarSyncSession(provider);
          window.postMessage({ type: "SCHOLARIVO_SYNCLENS_SESSION_READY", session }, window.location.origin);
        } catch (error) {
          const message = error instanceof Error ? error.message : "ScholarSync session could not be created.";
          window.postMessage({ type: "SCHOLARIVO_SYNCLENS_SESSION_ERROR", error: message }, window.location.origin);
          toast.error(message);
        }
        return;
      }
      if (data && data.type === "SCHOLARIVO_SYNCLENS_DATA") {
        const payload = data.payload;
        if (
          payload &&
          payload.source === "Scholarivo SyncLens" &&
          (payload.platform === "Google Scholar" || payload.platform === "Scopus") &&
          Array.isArray(payload.publications)
        ) {
          if (payload.platform === "Scopus") {
            setSyncSource("scopus");
          } else {
            setSyncSource("google");
          }

          // Reset statistics
          setSkippedCount(0);
          setNewPubsAddedCount(0);
          setOriginalScannedCount(payload.publications.length);
          setProfileUpdatedThisSession(payload.profile ? true : false);
          setSyncSuccess(null);

          try {
            if (payload.platform === "Google Scholar") {
              const result = await submitScholarSyncPayload(data.session as ScholarSyncSession, payload);
              setResearchMetrics(previous => ({
                ...previous,
                totalCitations: result.citations,
                hIndex: result.hIndex,
                i10Index: result.i10Index,
                googleScholarTotalCitations: result.citations,
                googleScholarHIndex: result.hIndex,
                googleScholarI10Index: result.i10Index,
                lastGoogleScholarSyncAt: result.lastSyncedAt,
                nextGoogleScholarSyncAt: result.nextSyncAt || undefined,
                googleScholarSyncStatus: result.syncStatus,
                googleScholarSyncSource: result.syncSource,
              }));
              setScholarSyncEligibility({
                eligible: !result.nextSyncAt, nextSyncAt: result.nextSyncAt || null,
                cooldownEnabled: Boolean(result.nextSyncAt), cooldownHours: 0,
              });
              setPubs(result.publications);
              setParsedRecords(result.reviewMatches);
              setActiveTab("review");
              const completedResult = { source:"google_scholar",completedAt:result.lastSyncedAt,
                profileMetricsUpdated: true,
                publicationsScanned: result.publicationSummary.received,
                exactMatchesUpdated: result.publicationSummary.matched,
                matchedRecords: result.publicationSummary.matched,
                updatedRecords: result.publicationSummary.matched,
                newPublicationsAdded: result.publicationSummary.importedAsDraft,
                requiringReview: result.publicationSummary.requiringReview,
                unmatchedSkipped: 0,
                snapshotsCreated: result.publicationSummary.matched + result.publicationSummary.importedAsDraft,
              };
              setSyncSuccess(completedResult);
              window.postMessage({type:"SCHOLARIVO_SYNCLENS_RESULT",result:{status:"success",...completedResult}},window.location.origin);
              toast.success(`ScholarSync saved ${result.publicationSummary.received} publication records and profile metrics.`);
              return;
            }
            const result = await submitScopusScholarSyncPayload(data.session as ScholarSyncSession, payload);
            setResearchMetrics((previous: any) => ({ ...previous,
              ...(result.citations === null ? {} : { scopusTotalCitations: result.citations }),
              ...(result.hIndex === null ? {} : { scopusHIndex: result.hIndex }),
              ...(result.documents === null ? {} : { scopusDocuments: result.documents }),
              lastScopusSyncAt: result.lastSyncedAt,nextScopusSyncAt: result.nextSyncAt || undefined,
              scopusSyncStatus:result.syncStatus,scopusSyncSource:result.syncSource,
            }));
            setPubs(result.publications);
            setParsedRecords(result.reviewMatches);
            setPendingScopusProfileMetrics(null);
            setActiveTab("review");
            const unmatchedSkipped = Math.max(0,result.publicationSummary.requiringReview-result.publicationSummary.importedAsDraft);
            const completedResult = {source:"scopus",completedAt:result.lastSyncedAt,
              storedCitations:result.citations,storedHIndex:result.hIndex,storedDocuments:result.documents,
              profileMetricsUpdated:true,publicationsScanned:result.publicationSummary.received,
              exactMatchesUpdated:result.publicationSummary.matched,matchedRecords:result.publicationSummary.matched,
              updatedRecords:result.publicationSummary.matched,newPublicationsAdded:result.publicationSummary.importedAsDraft,
              requiringReview:result.publicationSummary.requiringReview,
              unmatchedSkipped,snapshotsCreated:result.publicationSummary.matched+result.publicationSummary.importedAsDraft};
            setSyncSuccess(completedResult);
            window.postMessage({type:"SCHOLARIVO_SYNCLENS_RESULT",result:{status:"success",...completedResult}},window.location.origin);
            toast.success("Scopus sync completed");
          } catch (error) {
            const message = error instanceof Error ? error.message : "ScholarSync could not securely save these metrics. No values were changed.";
            window.postMessage({type:"SCHOLARIVO_SYNCLENS_RESULT",result:{status:"error",error:message,completedAt:new Date().toISOString()}},window.location.origin);
            toast.error(message);
          }
        }
      }
    };
    window.addEventListener("message", handleMessage);

    return () => {
      window.removeEventListener("message", handleMessage);
    };
  }, []);

  const draftReviewIds = parsedRecords.filter(record => record.serverReview && record.persistedDraft).map(record => String(record.id));
  const allDraftsSelected = draftReviewIds.length > 0 && draftReviewIds.every(id => selectedDraftReviews.includes(id));
  const toggleAllDraftReviews = () => setSelectedDraftReviews(allDraftsSelected ? [] : draftReviewIds);
  const toggleDraftReview = (id: string) => setSelectedDraftReviews(current =>
    current.includes(id) ? current.filter(value => value !== id) : [...current, id]);
  const handlePublishSelectedDrafts = async () => {
    try {
      const result = await publishOwnScholarSyncDrafts(selectedDraftReviews);
      if (result.published === 0) {
        toast.info("No eligible draft publications were selected.");
        return;
      }
      const publishedIds = new Set(selectedDraftReviews);
      setPubs(result.publications);
      setParsedRecords(current => current.filter(record => !publishedIds.has(String(record.id))));
      setResearchMetrics(previous => ({ ...previous, totalPublications: result.publicationCount }));
      setSelectedDraftReviews([]);
      toast.success(`${result.published} publication${result.published === 1 ? "" : "s"} published.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Selected drafts could not be published.");
    }
  };

  useEffect(() => {
    let active = true;
    loadScholarSyncEligibility().then(status => {
      if (active) setScholarSyncEligibility(status);
    }).catch(() => undefined);
    loadScholarSyncReviewMatches(syncSource === "scopus" ? "scopus" : "google_scholar").then(matches => {
      if (active && matches.length) setParsedRecords(matches);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [syncSource]);

  // Google Scholar Raw Text or JSON Parser (C & J)
  const handleParse = () => {
    if (syncSource === "scopus") {

      const text = importText.trim();
      if (!text) {
        toast.error("Please paste Scopus publication list or SyncLens JSON first.");
        return;
      }

      if (text.startsWith("{") && text.endsWith("}")) {
        try {
          const data = JSON.parse(text);
          setSkippedCount(0);
          setNewPubsAddedCount(0);
          setOriginalScannedCount(Array.isArray(data.publications) ? data.publications.length : 0);
          setProfileUpdatedThisSession(data.profile ? true : false);
          setSyncSuccess(null);

          processSyncLensJSON(data);
          return;
        } catch (e) {
          toast.error("Invalid Scopus JSON payload. Please paste a valid Scopus SyncLens export.");
          return;
        }
      } else {
        toast.error("Manual text paste is not supported for Scopus. Please use the SyncLens extension to scan and export Scopus data.");
        return;
      }
    }

    const lock = getGSSyncLockStatus();
    if (lock.isLocked) {
      toast.error("Google Scholar citation sync is temporarily locked to protect citation reliability.");
      return;
    }

    const text = importText.trim();
    if (!text) {
      toast.error("Please paste Google Scholar publication list or SyncLens JSON first.");
      return;
    }

    // Check if it's a JSON payload from SyncLens
    if (text.startsWith("{") && text.endsWith("}")) {
      try {
        const data = JSON.parse(text);
        
        // Reset statistics
        setSkippedCount(0);
        setNewPubsAddedCount(0);
        setOriginalScannedCount(Array.isArray(data.publications) ? data.publications.length : 0);
        setProfileUpdatedThisSession(data.profile ? true : false);
        setSyncSuccess(null);

        processSyncLensJSON(data);
        return;
      } catch (e) {
        console.warn("Attempted JSON parse failed, falling back to text parser", e);
      }
    }

    // Reset stats for manual text parser fallback
    setSkippedCount(0);
    setNewPubsAddedCount(0);
    setProfileUpdatedThisSession(false);
    setSyncSuccess(null);

    const parsed: any[] = [];
    const lines = text.split("\n").map(l => l.trim()).filter(Boolean);
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];
      const citeMatch = line.match(/Cited by\s*(\d+)/i) || line.match(/^(\d+)$/);
      
      if (citeMatch) {
        const citations = Number(citeMatch[1]);
        let title = "";
        let authors = "";
        let source = "";
        let year = "";

        if (i >= 3) {
          title = lines[i - 3];
          authors = lines[i - 2];
          source = lines[i - 1];
        } else if (i >= 2) {
          authors = lines[i - 2];
          title = lines[i - 1];
        } else if (i >= 1) {
          title = lines[i - 1];
        }

        if (i + 1 < lines.length && /^\d{4}$/.test(lines[i + 1])) {
          year = lines[i + 1];
          i += 2;
        } else if (i + 2 < lines.length && /^\d{4}$/.test(lines[i + 2])) {
          year = lines[i + 2];
          i += 3;
        } else {
          i += 1;
        }

        const matchResult = findBestMatch(title, year ? Number(year) : undefined);

        parsed.push({
          id: `parsed-${Date.now()}-${Math.random()}`,
          title: title || "Unknown Title",
          authors: authors || "",
          source: source || "",
          year: year ? Number(year) : "",
          citations,
          matchedPubId: matchResult.matchedId,
          confidence: matchResult.confidence,
          status: matchResult.status
        });
      } else {
        i++;
      }
    }

    if (parsed.length === 0) {
      const blocks = text.split(/\n\s*\n/).map(b => b.trim()).filter(Boolean);
      for (const block of blocks) {
        const blockLines = block.split("\n").map(l => l.trim()).filter(Boolean);
        if (blockLines.length >= 2) {
          const title = blockLines[0];
          const authors = blockLines[1];
          const source = blockLines[2] || "";
          let citations = 0;
          let year = "";

          for (const bl of blockLines) {
            const m = bl.match(/Cited by\s*(\d+)/i);
            if (m) citations = Number(m[1]);
            const ym = bl.match(/\b(19|20)\d{2}\b/);
            if (ym) year = ym[0];
          }

          const matchResult = findBestMatch(title, year ? Number(year) : undefined);

          parsed.push({
            id: `parsed-${Date.now()}-${Math.random()}`,
            title,
            authors,
            source,
            year: year ? Number(year) : "",
            citations,
            matchedPubId: matchResult.matchedId,
            confidence: matchResult.confidence,
            status: matchResult.status
          });
        }
      }
    }

    if (parsed.length === 0) {
      toast.error("Failed to parse any publication records. Check pasting layout format.");
      return;
    }

    setParsedRecords(parsed);
    setOriginalScannedCount(parsed.length);
    setImportText("");
    setActiveTab("review");
    toast.success(`Successfully parsed ${parsed.length} publications. Ready for review matching.`);
  };

  // Match confidence finder (D)
  const findBestMatch = (title: string, _year?: number) => {
    if (!title || title === "Unknown Title") {
      return { matchedId: null, confidence: "Unmatched", status: "Needs Review" };
    }

    let bestMatch: any = null;
    let maxSim = 0;

    for (const p of pubs) {
      const sim = getSimilarity(title, p.title);
      if (sim > maxSim) {
        maxSim = sim;
        bestMatch = p;
      }
    }

    if (maxSim > 0.8) {
      return { matchedId: bestMatch.id, confidence: "Exact Match", status: "Match Found" };
    } else if (maxSim > 0.4) {
      return { matchedId: bestMatch.id, confidence: "Possible Match", status: "Needs Review" };
    }

    return { matchedId: null, confidence: "Unmatched", status: "Needs Review" };
  };

  const findScopusBestMatch = (pub: any) => {
    if (!pubs || pubs.length === 0) {
      return { matchedId: null, confidence: 0, status: "New publication" };
    }

    if (pub.scopusEid) {
      const eidMatch = pubs.find(p => p.scopusEid && String(p.scopusEid).trim().toLowerCase() === String(pub.scopusEid).trim().toLowerCase());
      if (eidMatch) {
        return { matchedId: eidMatch.id, confidence: 100, status: "Automatically matched" };
      }
    }

    let bestMatch: any = null;
    let bestScore = 0;

    pubs.forEach((p) => {
      const score = getSimilarity(pub.title || "", p.title || "");
      if (score > bestScore) {
        bestScore = score;
        bestMatch = p;
      }
    });

    if (bestScore >= 0.70) {
      const pubYear = pub.year ? Number(pub.year) : null;
      const dbYear = bestMatch.year ? Number(bestMatch.year) : null;
      if (pubYear && dbYear && pubYear !== dbYear) {
        return { matchedId: null, confidence: 0, status: "New publication" };
      }
      return {
        matchedId: bestMatch.id,
        confidence: Math.round(bestScore * 100),
        status: bestScore >= 0.85 ? "Automatically matched" : "Possible match"
      };
    }

    return { matchedId: null, confidence: 0, status: "New publication" };
  };

  // Match Action Handlers
  const handleUpdateCitations = (record: any) => {
    const today = new Date().toISOString().split("T")[0];

    if (syncSource === "scopus") {
      const lock = getScopusSyncLockStatus();
      if (lock.isLocked) {
        toast.error("Scopus citation sync is temporarily locked to protect citation reliability.");
        return;
      }

      if (!record.matchedPubId) return;

      const updated = pubs.map((p) => {
        if (p.id === record.matchedPubId) {
          let snapshots = [...(p.citationSnapshots || [])];
          const existingIdx = snapshots.findIndex((s) => s.source === "Scopus" && s.snapshotDate === today);
          if (existingIdx !== -1) {
            snapshots[existingIdx].citationCount = record.citations;
            snapshots[existingIdx].syncMethod = "Scholarivo SyncLens";
          } else {
            snapshots.push({
              source: "Scopus",
              citationCount: record.citations,
              snapshotDate: today,
              syncMethod: "Scholarivo SyncLens"
            });
          }

          const updatedSourceTitle = (!p.journal || p.journal.trim() === "") && record.source && record.source.trim() !== ""
            ? record.source
            : p.journal;
          
          const updatedVolume = (!p.volume || String(p.volume).trim() === "") && record.volume
            ? record.volume
            : p.volume;
            
          const updatedIssue = (!p.issue || String(p.issue).trim() === "") && record.issue
            ? record.issue
            : p.issue;
            
          const updatedPages = (!p.pages || String(p.pages).trim() === "") && record.pages
            ? record.pages
            : p.pages;
            
          const updatedArticleNumber = (!p.articleNumber || String(p.articleNumber).trim() === "") && record.articleNumber
            ? record.articleNumber
            : p.articleNumber;

          return {
            ...p,
            scopusCitations: record.citations,
            scopusLink: p.scopusLink || record.scopusLink || "",
            scopusEid: p.scopusEid || record.scopusEid || "",
            lastScopusSyncAt: today,
            lastScopusCitationUpdatedAt: today,
            scopusLastUpdatedAt: today,
            citationSnapshots: snapshots,
            journal: updatedSourceTitle,
            volume: updatedVolume,
            issue: updatedIssue,
            pages: updatedPages,
            articleNumber: updatedArticleNumber,
          };
        }
        return p;
      });

      setPubs(updated);
      setParsedRecords(parsedRecords.filter((r) => r.id !== record.id));
      toast.success("Publication Scopus citation count updated successfully.");
      activateScopusSyncLock();
      return;
    }

    const lock = getGSSyncLockStatus();
    if (lock.isLocked) {
      toast.error("Google Scholar citation sync is temporarily locked to protect citation reliability.");
      return;
    }

    if (!record.matchedPubId) return;

    const updated = pubs.map((p) => {
      if (p.id === record.matchedPubId) {
        // Prevent duplicate snapshots for the same source, date and citationCount (Rule E)
        let snapshots = [...(p.citationSnapshots || [])];
        const existingIdx = snapshots.findIndex((s) => s.source === "Google Scholar" && s.snapshotDate === today);
        if (existingIdx !== -1) {
          snapshots[existingIdx].citationCount = record.citations;
          snapshots[existingIdx].syncMethod = "Scholarivo SyncLens";
        } else {
          snapshots.push({
            source: "Google Scholar",
            citationCount: record.citations,
            snapshotDate: today,
            syncMethod: "Scholarivo SyncLens"
          });
        }

        // Only fill missing metadata fields if the exported value is clean:
        const updatedSourceTitle = (!p.journal || p.journal.trim() === "") && record.source && record.source.trim() !== ""
          ? record.source
          : p.journal;
        
        const updatedVolume = (!p.volume || String(p.volume).trim() === "") && record.volume
          ? record.volume
          : p.volume;
          
        const updatedIssue = (!p.issue || String(p.issue).trim() === "") && record.issue
          ? record.issue
          : p.issue;
          
        const updatedPages = (!p.pages || String(p.pages).trim() === "") && record.pages
          ? record.pages
          : p.pages;
          
        const updatedArticleNumber = (!p.articleNumber || String(p.articleNumber).trim() === "") && record.articleNumber
          ? record.articleNumber
          : p.articleNumber;

        return {
          ...p,
          citations: record.citations, // Sync legacy citations field (Rule A)
          googleScholarCitations: record.citations,
          citationSource: "Google Scholar",
          lastCitationUpdatedAt: today,
          googleScholarLastUpdatedAt: today,
          citationSnapshots: snapshots,
          journal: updatedSourceTitle,
          volume: updatedVolume,
          issue: updatedIssue,
          pages: updatedPages,
          articleNumber: updatedArticleNumber,
          googleScholarUrl: p.googleScholarUrl || record.googleScholarUrl || "",
          lastGoogleScholarSyncAt: p.lastGoogleScholarSyncAt || record.lastGoogleScholarSyncAt || today
        };
      }
      return p;
    });

    setPubs(updated);
    setParsedRecords(parsedRecords.filter((r) => r.id !== record.id));
    toast.success("Publication citation count updated successfully.");
    activateGSSyncLock();
  };

  const handleUpdateAllExactMatches = () => {
    if (syncSource === "scopus") {
      const lock = getScopusSyncLockStatus();
      if (lock.isLocked) {
        toast.error("Scopus citation sync is temporarily locked to protect citation reliability.");
        return;
      }

      const exactMatches = parsedRecords.filter((r) => (r.status === "Automatically matched" || r.confidence === 100) && r.matchedPubId);
      if (exactMatches.length === 0) {
        toast.info("No automatic matches found to auto-update.");
        return;
      }

      const today = new Date().toISOString().split("T")[0];
      let updatedPubs = [...pubs];
      let count = 0;

      exactMatches.forEach((record) => {
        updatedPubs = updatedPubs.map((p) => {
          if (p.id === record.matchedPubId) {
            let snapshots = [...(p.citationSnapshots || [])];
            const existingIdx = snapshots.findIndex((s) => s.source === "Scopus" && s.snapshotDate === today);
            
            if (existingIdx !== -1) {
              snapshots[existingIdx].citationCount = record.citations;
              snapshots[existingIdx].syncMethod = "Scholarivo SyncLens";
            } else {
              snapshots.push({
                source: "Scopus",
                citationCount: record.citations,
                snapshotDate: today,
                syncMethod: "Scholarivo SyncLens"
              });
            }

            const updatedSourceTitle = (!p.journal || p.journal.trim() === "") && record.source && record.source.trim() !== ""
              ? record.source
              : p.journal;
            
            const updatedVolume = (!p.volume || String(p.volume).trim() === "") && record.volume
              ? record.volume
              : p.volume;
              
            const updatedIssue = (!p.issue || String(p.issue).trim() === "") && record.issue
              ? record.issue
              : p.issue;
              
            const updatedPages = (!p.pages || String(p.pages).trim() === "") && record.pages
              ? record.pages
              : p.pages;
              
            const updatedArticleNumber = (!p.articleNumber || String(p.articleNumber).trim() === "") && record.articleNumber
              ? record.articleNumber
              : p.articleNumber;

            count++;
            return {
              ...p,
              scopusCitations: record.citations,
              scopusLink: p.scopusLink || record.scopusLink || "",
              scopusEid: p.scopusEid || record.scopusEid || "",
              lastScopusSyncAt: today,
              lastScopusCitationUpdatedAt: today,
              scopusLastUpdatedAt: today,
              citationSnapshots: snapshots,
              journal: updatedSourceTitle,
              volume: updatedVolume,
              issue: updatedIssue,
              pages: updatedPages,
              articleNumber: updatedArticleNumber,
            };
          }
          return p;
        });
      });

      if (count === 0) {
        toast.info("No citation updates were applied.");
        return;
      }

      setPubs(updatedPubs);
      const exactIds = new Set(exactMatches.map((r) => r.id));
      const remainingRecords = parsedRecords.filter((r) => !exactIds.has(r.id));
      setParsedRecords(remainingRecords);

      const unmatched = remainingRecords.filter((r) => r.status === "New publication");

      setSyncSuccess({
        profileMetricsUpdated: profileUpdatedThisSession,
        publicationsScanned: originalScannedCount,
        exactMatchesUpdated: count,
        newPublicationsAdded: newPubsAddedCount,
        unmatchedSkipped: unmatched.length + skippedCount,
        snapshotsCreated: count + newPubsAddedCount
      });
      toast.success(`Scopus citations updated for ${count} publications.`);
      activateScopusSyncLock();
      return;
    }

    const lock = getGSSyncLockStatus();
    if (lock.isLocked) {
      toast.error("Google Scholar citation sync is temporarily locked to protect citation reliability.");
      return;
    }

    const exactMatches = parsedRecords.filter((r) => r.confidence === "Exact Match" && r.matchedPubId);
    if (exactMatches.length === 0) {
      toast.info("No exact matches found to auto-update.");
      return;
    }

    const today = new Date().toISOString().split("T")[0];
    let updatedPubs = [...pubs];
    let count = 0;

    exactMatches.forEach((record) => {
      updatedPubs = updatedPubs.map((p) => {
        if (p.id === record.matchedPubId) {
          let snapshots = [...(p.citationSnapshots || [])];
          const existingIdx = snapshots.findIndex((s) => s.source === "Google Scholar" && s.snapshotDate === today);
          
          if (existingIdx !== -1) {
            snapshots[existingIdx].citationCount = record.citations;
            snapshots[existingIdx].syncMethod = "Scholarivo SyncLens";
          } else {
            snapshots.push({
              source: "Google Scholar",
              citationCount: record.citations,
              snapshotDate: today,
              syncMethod: "Scholarivo SyncLens"
            });
          }

          const updatedSourceTitle = (!p.journal || p.journal.trim() === "") && record.source && record.source.trim() !== ""
            ? record.source
            : p.journal;
          
          const updatedVolume = (!p.volume || String(p.volume).trim() === "") && record.volume
            ? record.volume
            : p.volume;
            
          const updatedIssue = (!p.issue || String(p.issue).trim() === "") && record.issue
            ? record.issue
            : p.issue;
            
          const updatedPages = (!p.pages || String(p.pages).trim() === "") && record.pages
            ? record.pages
            : p.pages;
            
          const updatedArticleNumber = (!p.articleNumber || String(p.articleNumber).trim() === "") && record.articleNumber
            ? record.articleNumber
            : p.articleNumber;

          count++;
          return {
            ...p,
            citations: record.citations, // Sync legacy citations field
            googleScholarCitations: record.citations,
            citationSource: "Google Scholar",
            lastCitationUpdatedAt: today,
            googleScholarLastUpdatedAt: today,
            citationSnapshots: snapshots,
            journal: updatedSourceTitle,
            volume: updatedVolume,
            issue: updatedIssue,
            pages: updatedPages,
            articleNumber: updatedArticleNumber,
            googleScholarUrl: p.googleScholarUrl || record.googleScholarUrl || "",
            lastGoogleScholarSyncAt: p.lastGoogleScholarSyncAt || record.lastGoogleScholarSyncAt || today
          };
        }
        return p;
      });
    });

    if (count === 0) {
      toast.info("No citation updates were applied.");
      return;
    }

    setPubs(updatedPubs);
    const exactIds = new Set(exactMatches.map((r) => r.id));
    const remainingRecords = parsedRecords.filter((r) => !exactIds.has(r.id));
    setParsedRecords(remainingRecords);

    const unmatched = remainingRecords.filter((r) => r.confidence === "Unmatched");

    setSyncSuccess({
      profileMetricsUpdated: profileUpdatedThisSession,
      publicationsScanned: originalScannedCount,
      exactMatchesUpdated: count,
      newPublicationsAdded: newPubsAddedCount,
      unmatchedSkipped: unmatched.length + skippedCount,
      snapshotsCreated: count + newPubsAddedCount
    });

    toast.success(`Google Scholar citations updated for ${count} publications.`);
    activateGSSyncLock();
  };

  const handleApplyProfileMetrics = () => {
    if (!pendingScopusProfileMetrics) return;

    const lock = getScopusSyncLockStatus();
    if (lock.isLocked) {
      toast.error("Scopus citation sync is temporarily locked to protect citation reliability.");
      return;
    }

    const { scopusTotalCitations, scopusHIndex, scopusDocuments } = pendingScopusProfileMetrics;

    const updateObj: any = {};
    if (scopusTotalCitations !== null && Number.isInteger(scopusTotalCitations) && scopusTotalCitations >= 0) {
      updateObj.scopusTotalCitations = scopusTotalCitations;
    }
    if (scopusHIndex !== null && Number.isInteger(scopusHIndex) && scopusHIndex >= 0) {
      updateObj.scopusHIndex = scopusHIndex;
    }
    if (scopusDocuments !== null && Number.isInteger(scopusDocuments) && scopusDocuments >= 0) {
      updateObj.scopusDocuments = scopusDocuments;
    }

    const today = new Date().toISOString().split("T")[0];
    updateObj.lastScopusSyncAt = today;

    setResearchMetrics((prev: any) => ({
      ...prev,
      ...updateObj
    }));

    toast.success("Scopus profile metrics applied successfully.");
    activateScopusSyncLock();
    setPendingScopusProfileMetrics(null);
  };

  const handleOpenAddConfirm = (record: any) => {
    setConfirmAddRecord({
      ...record,
      sourceTitle: record.source || "",
    });
  };

  const saveFinalAddPub = (newPub: any, status: "Draft" | "Published") => {
    setPubs([...pubs, newPub]);
    setParsedRecords(parsedRecords.filter((r) => r.id !== confirmAddRecord?.id));
    setNewPubsAddedCount((prev) => prev + 1);
    setConfirmAddRecord(null);
    toast.success(`Imported record added as a new publication (${status}).`);
    activateGSSyncLock();
  };

  const handleConfirmAdd = (status: "Draft" | "Published") => {
    const lock = getGSSyncLockStatus();
    if (lock.isLocked) {
      toast.error("Google Scholar citation sync is temporarily locked to protect citation reliability.");
      return;
    }
    if (!confirmAddRecord) return;
    const today = new Date().toISOString().split("T")[0];

    const newPub = {
      id: Date.now() + Math.floor(Math.random() * 1000),
      title: confirmAddRecord.title,
      authors: confirmAddRecord.authors || "Unknown Authors",
      journal: confirmAddRecord.sourceTitle || "Google Scholar Import",
      year: confirmAddRecord.year ? Number(confirmAddRecord.year) : new Date().getFullYear(),
      indexing: "",
      quartile: "",
      status: status,
      visibility: status === "Draft" ? "private" : "public",
      doi: "",
      abstract: "",
      keywords: [],
      researchArea: "Other",
      showOnHomepage: status !== "Draft",
      featured: false,
      displayOrder: 999,
      citations: Number(confirmAddRecord.citations || 0),
      googleScholarCitations: Number(confirmAddRecord.citations || 0),
      citationSource: "Google Scholar",
      sourceImportedFrom: "Scholarivo SyncLens",
      lastCitationUpdatedAt: today,
      googleScholarLastUpdatedAt: today,
      volume: confirmAddRecord.volume || "",
      issue: confirmAddRecord.issue || "",
      pages: confirmAddRecord.pages || "",
      articleNumber: confirmAddRecord.articleNumber || "",
      googleScholarUrl: confirmAddRecord.googleScholarUrl || "",
      lastGoogleScholarSyncAt: confirmAddRecord.lastGoogleScholarSyncAt || today,
      metadataQuality: "Google Scholar metadata only",
      metadataVerified: false,
      indexingVerified: false,
      quartileVerified: false,
      syncLensAdded: true,
      citationSnapshots: [
        {
          source: "Google Scholar",
          citationCount: Number(confirmAddRecord.citations || 0),
          snapshotDate: today,
          syncMethod: "Scholarivo SyncLens"
        }
      ]
    };

    // Run validator
    const check = verifyAuthorOwnership(newPub, scholarProfile);

    if (check.status === "VERIFIED") {
      const verifiedPub = {
        ...newPub,
        authorOwnershipStatus: "verified",
        authorOwnershipConfidence: check.confidence,
        authorOwnershipMatchedAuthor: check.matchedAuthor || "",
        authorOwnershipVerifiedAt: new Date().toISOString()
      };
      saveFinalAddPub(verifiedPub, status);
    } else if (check.status === "NEEDS_REVIEW") {
      setOwnershipReviewModal({
        isOpen: true,
        newPub,
        profileName: scholarProfile.fullName || scholarProfile.name || "Scholar",
        variants: scholarProfile.publicationNameVariants || [],
        authors: getPublicationAuthorsList(newPub),
        matchedAuthor: check.matchedAuthor,
        confidence: check.confidence,
        reason: check.reason,
        status
      });
    } else {
      setOwnershipBlockedModal({
        isOpen: true,
        profileName: scholarProfile.fullName || scholarProfile.name || "Scholar",
        authors: getPublicationAuthorsList(newPub),
        reason: check.reason
      });
    }
  };

  const handleIgnoreRecord = async (id: string) => {
    const record = parsedRecords.find(item => item.id === id);
    if (record?.serverReview) {
      try { await rejectScholarSyncReview(id); }
      catch (error) { toast.error(error instanceof Error ? error.message : "Review could not be dismissed."); return; }
    }
    setParsedRecords(parsedRecords.filter((r) => r.id !== id));
    setSkippedCount((prev) => prev + 1);
    toast.info("Imported record ignored.");
  };

  const handleSaveEditRecord = () => {
    if (!editingRecord) return;
    
    let matchedId = editingRecord.matchedPubId;
    let confidence = editingRecord.confidence;
    let status = editingRecord.status;

    if (matchedId) {
      const matchResult = findBestMatch(editingRecord.title, editingRecord.year);
      if (matchResult.matchedId === matchedId) {
        confidence = matchResult.confidence;
        status = matchResult.status;
      } else {
        confidence = "Exact Match";
        status = "Match Found";
      }
    } else {
      confidence = "Unmatched";
      status = "Needs Review";
    }

    setParsedRecords(
      parsedRecords.map((r) =>
        r.id === editingRecord.id
          ? {
              ...editingRecord,
              matchedPubId: matchedId,
              confidence: confidence,
              status: status
            }
          : r
      )
    );
    setEditingRecord(null);
    toast.success("Imported record updated.");
  };

  // Growth helper
  const getGrowthStats = (snapshots: any[], source: string) => {
    if (!snapshots || snapshots.length < 2) return null;
    const sorted = [...snapshots]
      .filter((s) => s.source === source && s.snapshotDate && s.citationCount !== undefined)
      .sort((a, b) => new Date(a.snapshotDate).getTime() - new Date(b.snapshotDate).getTime());
    
    if (sorted.length < 2) return null;

    const latest = sorted[sorted.length - 1];
    const prev = sorted[sorted.length - 2];
    const diff = latest.citationCount - prev.citationCount;

    if (diff > 0) return `+${diff} since last sync`;
    if (diff < 0) return `${diff} — Citation decreased; review`;
    return "No change";
  };

  // Compile full citation history list
  const citationHistoryList: any[] = [];
  pubs.forEach((p) => {
    if (p.citationSnapshots && p.citationSnapshots.length > 0) {
      p.citationSnapshots.forEach((snap: any) => {
        citationHistoryList.push({
          pubId: p.id,
          title: p.title,
          source: snap.source,
          count: snap.citationCount,
          date: snap.snapshotDate
        });
      });
    }
  });

  // Filter states
  const [historySourceFilter, setHistorySourceFilter] = useState("all");
  const [historyPubFilter, setHistoryPubFilter] = useState("all");
  const [historySort, setHistorySort] = useState<"newest" | "oldest">("newest");

  const historyWithDifferences = citationHistoryList.map(entry => {
    const sequence = citationHistoryList.filter(candidate => candidate.pubId === entry.pubId && candidate.source === entry.source).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    const index = sequence.findIndex(candidate => candidate === entry);
    return { ...entry, difference: index > 0 ? Number(entry.count) - Number(sequence[index - 1].count) : null };
  });
  const filteredHistory = historyWithDifferences
    .filter((h) => {
      const matchSource = historySourceFilter === "all" || h.source === historySourceFilter;
      const matchPub = historyPubFilter === "all" || String(h.pubId) === historyPubFilter;
      return matchSource && matchPub;
    })
    .sort((a, b) => (historySort === "newest" ? -1 : 1) * (new Date(a.date).getTime() - new Date(b.date).getTime()));

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 select-none text-left">
      
      {/* Top Header */}
      <div className="flex flex-wrap justify-between items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0f172a]">Citation Sync Centre</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Import publications and update citation counts from recognised scholar profiles.</p>
        </div>

        {/* Platform Switcher */}
        <div className="flex bg-slate-100 p-1 rounded-xl w-fit border border-slate-200/50">
          <button
            onClick={() => {
              setSyncSource("google");
              setParsedRecords([]); // Clear parsed records to prevent cross-contamination
              setActiveTab("import");
            }}
            className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-all ${syncSource === "google" ? 'bg-white text-slate-800 shadow-xs' : 'text-slate-500 hover:text-slate-800'}`}
          >
            Google Scholar
          </button>
          <button
            onClick={() => {
              setSyncSource("scopus");
              setParsedRecords([]); // Clear parsed records to prevent cross-contamination
              setActiveTab("import");
            }}
            className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-all ${syncSource === "scopus" ? 'bg-white text-slate-800 shadow-xs' : 'text-slate-500 hover:text-slate-800'}`}
          >
            Scopus
          </button>
        </div>
      </div>

      {/* Tabs list */}
      <div className="flex border-b border-slate-200/80 overflow-x-auto gap-2">
        <button 
          onClick={() => setActiveTab("import")}
          className={`py-2.5 px-4 font-semibold text-sm border-b-2 transition-all shrink-0 ${activeTab === "import" ? 'border-[#2563eb] text-[#2563eb]' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
        >
          Sync
        </button>
        <button 
          onClick={() => setActiveTab("review")}
          className={`py-2.5 px-4 font-semibold text-sm border-b-2 transition-all shrink-0 flex items-center gap-1.5 ${activeTab === "review" ? 'border-[#2563eb] text-[#2563eb]' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
        >
          Review Matches {parsedRecords.length > 0 && (
            <Badge className="bg-red-500 text-white text-[10px] px-1.5 py-0.5 rounded-full">{parsedRecords.length}</Badge>
          )}
        </button>
        <button 
          onClick={() => setActiveTab("updates")}
          className={`py-2.5 px-4 font-semibold text-sm border-b-2 transition-all shrink-0 ${activeTab === "updates" ? 'border-[#2563eb] text-[#2563eb]' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
        >
          Citation Updates
        </button>
        <button 
          onClick={() => setActiveTab("history")}
          className={`py-2.5 px-4 font-semibold text-sm border-b-2 transition-all shrink-0 ${activeTab === "history" ? 'border-[#2563eb] text-[#2563eb]' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
        >
          Publication Citation History
        </button>
        <button 
          onClick={() => setActiveTab("settings")}
          className={`py-2.5 px-4 font-semibold text-sm border-b-2 transition-all shrink-0 ${activeTab === "settings" ? 'border-[#2563eb] text-[#2563eb]' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
        >
          Settings
        </button>
      </div>

      {/* 1. GOOGLE SCHOLAR / SCOPUS IMPORT TAB */}
      {activeTab === "import" && (() => {
        const isScopusMode = syncSource === "scopus";
        const lockStatus = isScopusMode ? getScopusSyncLockStatus() : getGSSyncLockStatus();
        const lastSync = isScopusMode ? getScopusLastSync() : getGSLastSync();
        const nextSync = isScopusMode ? getScopusNextSyncAvailable() : getGSNextSyncAvailable();
        
        return (
          <div className="glass-card rounded-[22px] p-6 border border-slate-200/80 bg-white shadow-sm space-y-6">
            <div className="space-y-1">
              <h3 className="font-bold text-[#0f172a] text-lg">
                {isScopusMode ? "Scopus Citation Sync" : "Google Scholar Citation Sync"}
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                {isScopusMode 
                  ? "Update Scopus citation counts and profile metrics using Scholarivo SyncLens or Scopus JSON data."
                  : "Update Google Scholar citation counts and profile metrics using Scholarivo SyncLens or manual citation data."
                }
              </p>
            </div>

            {/* Sync Availability Status Card */}
            <div className="border border-slate-200/60 rounded-2xl p-5 bg-gradient-to-r from-slate-50 to-slate-100/50 flex flex-wrap justify-between items-center gap-4 text-xs shadow-xs">
              <div className="flex items-center gap-4 flex-wrap">
                <div className="space-y-0.5">
                  <span className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wider block">
                    {isScopusMode ? "Last Scopus sync" : "Last Google Scholar sync"}
                  </span>
                  <span className="font-bold text-slate-800 text-sm">{lastSync ? formatDate(lastSync) : "Never"}</span>
                </div>
                <div className="hidden sm:block h-8 w-[1px] bg-slate-200"></div>
                <div className="space-y-0.5">
                  <span className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wider block">Next sync available</span>
                  <span className="font-bold text-slate-800 text-sm">{nextSync ? formatDate(nextSync) : "Now"}</span>
                </div>
              </div>
              <div>
                <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full font-bold text-xs shadow-xs border ${
                  lockStatus.isLocked 
                    ? 'bg-amber-50 text-amber-700 border-amber-200/80' 
                    : 'bg-green-50 text-green-700 border-green-200/80'
                }`}>
                  <span className={`h-2 w-2 rounded-full ${lockStatus.isLocked ? 'bg-amber-500 animate-pulse' : 'bg-green-500'}`}></span>
                  {lockStatus.isLocked ? lockStatus.remainingText : "Sync available"}
                </span>
              </div>
            </div>

            {/* Three Method Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Card 1: Scholarivo SyncLens Assisted Sync */}
              <div className="border-2 border-[#bfdbfe]/80 rounded-[20px] p-5 bg-gradient-to-br from-[#f8fafc] to-[#eff6ff] shadow-[0_8px_30px_rgb(0,0,0,0.02)] flex flex-col justify-between space-y-4 relative overflow-hidden transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_12px_40px_rgba(37,99,235,0.06)] hover:border-blue-400">
                <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-400 via-blue-500 to-indigo-500"></div>
                
                <div className="space-y-4">
                  <div className="flex justify-between items-start gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 rounded-xl bg-blue-100/80 text-blue-700">
                        <Sparkles className="h-4.5 w-4.5" />
                      </div>
                      <h4 className="font-bold text-slate-800 text-sm leading-snug">Scholarivo SyncLens Assisted Sync</h4>
                    </div>
                  </div>
                  
                  <div className="flex">
                    <Badge className="bg-blue-600 text-white hover:bg-blue-600 text-[9px] py-0.5 px-2 rounded-full font-bold uppercase tracking-wider shadow-xs">
                      Recommended
                    </Badge>
                  </div>
                  
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    {isScopusMode
                      ? "Accurate for Scopus profile citations. Requires browser extension installation."
                      : "Accurate for Google Scholar profile citations. Requires browser extension installation."
                    }
                  </p>
                  
                  <div className="space-y-2 pt-1">
                    <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">How it works</span>
                    <ul className="text-[11px] text-slate-600 space-y-2 pl-0.5">
                      <li className="flex items-start gap-2">
                        <span className="font-bold text-blue-600 bg-blue-100/80 rounded-full h-4 w-4 flex items-center justify-center text-[9px] shrink-0 mt-0.5">1</span>
                        <span>{isScopusMode ? "Open your Scopus author profile page." : "Open your Google Scholar profile."}</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="font-bold text-blue-600 bg-blue-100/80 rounded-full h-4 w-4 flex items-center justify-center text-[9px] shrink-0 mt-0.5">2</span>
                        <span>Click the Scholarivo SyncLens extension.</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="font-bold text-blue-600 bg-blue-100/80 rounded-full h-4 w-4 flex items-center justify-center text-[9px] shrink-0 mt-0.5">3</span>
                        <span>Click Scan Profile.</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="font-bold text-blue-600 bg-blue-100/80 rounded-full h-4 w-4 flex items-center justify-center text-[9px] shrink-0 mt-0.5">4</span>
                        <span>Click Send to Scholarivo.</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="font-bold text-blue-600 bg-blue-100/80 rounded-full h-4 w-4 flex items-center justify-center text-[9px] shrink-0 mt-0.5">5</span>
                        <span>Review matches and update citations.</span>
                      </li>
                    </ul>
                  </div>
                </div>

                <div className="space-y-2 pt-3">
                  {lockStatus.isLocked ? (
                    <Button
                      disabled
                      className="w-full text-xs font-bold h-10 rounded-xl border border-amber-200 bg-amber-50/60 text-amber-700 cursor-not-allowed flex items-center justify-center gap-1.5"
                    >
                      <Clock className="h-4 w-4 shrink-0 text-amber-600 animate-pulse" />
                      <span>{lockStatus.remainingText}</span>
                    </Button>
                  ) : (
                    <Button
                      onClick={() => {
                        const profileUrl = isScopusMode 
                          ? (scholarProfile.scopus || "https://www.scopus.com") 
                          : ((researchMetrics as any)?.googleScholarUrl || "https://scholar.google.com");
                        window.open(profileUrl, "_blank");
                      }}
                      className="w-full text-xs font-bold h-10 bg-[#2563eb] hover:bg-blue-600 text-white rounded-xl shadow-md transition-all duration-200 flex items-center justify-center gap-1.5 border-none"
                    >
                      <span>{isScopusMode ? "Open Scopus Profile" : "Open Google Scholar Profile"}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  )}
                  
                  <div className="flex gap-2">
                    <Button
                      disabled={isScopusMode ? false : lockStatus.isLocked}
                      onClick={triggerFileUpload}
                      variant="outline"
                      className={`flex-1 text-xs font-bold h-10 rounded-xl transition-all duration-200 ${
                        (isScopusMode ? false : lockStatus.isLocked)
                          ? 'border-slate-100 text-slate-400 bg-slate-50/50 cursor-not-allowed'
                          : 'border-blue-200 text-[#2563eb] hover:bg-blue-50/50 hover:border-blue-300'
                      }`}
                    >
                      Upload JSON
                    </Button>
                    <Button
                      disabled
                      variant="outline"
                      className="flex-1 text-xs font-bold h-10 rounded-xl border-slate-200 text-slate-400 bg-slate-50/50 cursor-not-allowed"
                    >
                      Install Extension
                    </Button>
                  </div>

                  <input 
                    id="synclens-file-upload" 
                    type="file" 
                    accept=".json" 
                    onChange={handleFileUpload} 
                    className="hidden" 
                    disabled={isScopusMode ? false : lockStatus.isLocked}
                  />

                  <p className="text-[9px] text-slate-400 leading-normal text-center pt-1">
                    {isScopusMode
                      ? "SyncLens updates Scopus citation counts and profile metrics. It does not verify WoS indexing or manual quartiles."
                      : "SyncLens updates Google Scholar citation counts and profile metrics. It does not verify Scopus indexing or journal quartiles."
                    }
                  </p>
                </div>
              </div>

              {/* Card 2: JSON / Manual Paste Sync */}
              <div className="border border-slate-200/80 rounded-[20px] p-5 bg-gradient-to-br from-[#f8fafc] to-[#f1f5f9] shadow-[0_8px_30px_rgb(0,0,0,0.02)] flex flex-col justify-between space-y-4 relative overflow-hidden transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_12px_40px_rgba(100,116,139,0.04)] hover:border-slate-400">
                <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-slate-400 to-slate-500"></div>
                
                <div className="space-y-4">
                  <div className="flex justify-between items-start gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 rounded-xl bg-slate-200/80 text-slate-700">
                        <Clipboard className="h-4.5 w-4.5" />
                      </div>
                      <h4 className="font-bold text-slate-800 text-sm leading-snug">
                        {isScopusMode ? "Pasted JSON Sync" : "Manual Paste Sync"}
                      </h4>
                    </div>
                  </div>
                  
                  <div className="flex">
                    <Badge className="bg-[#f1f5f9] text-[#475569] border border-[#cbd5e1] hover:bg-[#f1f5f9] text-[9px] py-0.5 px-2 rounded-full font-bold flex-shrink-0">
                      {isScopusMode ? "JSON only" : "No extension"}
                    </Badge>
                  </div>
                  
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    {isScopusMode
                      ? "Paste Scopus SyncLens JSON data directly to parse and update citations."
                      : "Paste list of Google Scholar publications directly to parse and update citations."
                    }
                  </p>
                  
                  <div className="space-y-2 pt-1">
                    <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">How it works</span>
                    <ul className="text-[11px] text-slate-600 space-y-2 pl-0.5">
                      <li className="flex items-start gap-2">
                        <span className="font-bold text-slate-600 bg-slate-200/80 rounded-full h-4 w-4 flex items-center justify-center text-[9px] shrink-0 mt-0.5">1</span>
                        <span>{isScopusMode ? "Copy/Download JSON from SyncLens extension." : "Copy citation info from Google Scholar."}</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="font-bold text-slate-600 bg-slate-200/80 rounded-full h-4 w-4 flex items-center justify-center text-[9px] shrink-0 mt-0.5">2</span>
                        <span>Paste JSON/rows below.</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="font-bold text-slate-600 bg-slate-200/80 rounded-full h-4 w-4 flex items-center justify-center text-[9px] shrink-0 mt-0.5">3</span>
                        <span>Parse the citation updates.</span>
                      </li>
                    </ul>
                  </div>
                </div>
                
                <div className="pt-3">
                  <span className="inline-block w-full text-center py-2.5 px-3 bg-slate-100/50 border border-slate-200 rounded-xl text-[10.5px] text-slate-500 font-bold">
                    Use paste area below
                  </span>
                </div>
              </div>

              {/* Card 3: Platform Details Info */}
              <div className="border border-slate-200/80 rounded-[20px] p-5 bg-gradient-to-br from-[#faf5ff] to-[#f3e8ff] shadow-[0_8px_30px_rgb(0,0,0,0.02)] flex flex-col justify-between space-y-4 relative overflow-hidden transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_12px_40px_rgba(168,85,247,0.04)] hover:border-purple-400">
                <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-purple-400 to-purple-500"></div>
                
                <div className="space-y-4">
                  <div className="flex justify-between items-start gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 rounded-xl bg-purple-100 text-purple-700">
                        <Search className="h-4.5 w-4.5" />
                      </div>
                      <h4 className="font-bold text-slate-800 text-sm leading-snug">Sync Lock Policy</h4>
                    </div>
                  </div>
                  
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    {isScopusMode
                      ? "Scopus citation sync lock is independent from Google Scholar. Syncing Scopus does not affect your Google Scholar status."
                      : "Google Scholar sync lock is independent from Scopus. Syncing Google Scholar does not affect your Scopus status."
                    }
                  </p>
                  
                  <div className="space-y-2 pt-1">
                    <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Lock Duration</span>
                    <ul className="text-[11px] text-slate-500 space-y-2 pl-0.5">
                      <li className="flex items-start gap-2">
                        <Clock className="h-3.5 w-3.5 text-purple-600 shrink-0 mt-0.5" />
                        <span>Lock period is 3 days from the last successful update.</span>
                      </li>
                    </ul>
                  </div>
                </div>

                <div className="pt-3">
                  <Button
                    disabled
                    className="w-full text-xs font-bold h-10 bg-purple-50 text-purple-700 border border-purple-200/50 cursor-not-allowed rounded-xl"
                  >
                    3-Day Safety Lock
                  </Button>
                </div>
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              {["Google Scholar screenshot import", "Scopus screenshot import"].map(label => (
                <div key={label} className="rounded-xl border border-dashed p-4">
                  <div className="flex items-center justify-between gap-2"><h4 className="text-sm font-semibold">{label}</h4><Badge variant="outline">Prototype</Badge></div>
                  <p className="mt-2 text-xs text-muted-foreground">Screenshot parsing is not yet reliable enough for metric updates. Use SyncLens JSON or manual paste and review all matches.</p>
                  <Button disabled size="sm" variant="outline" className="mt-3">Screenshot parser unavailable</Button>
                </div>
              ))}
            </div>

            <div className="border-t border-slate-100 my-4"></div>

            {/* Manual Paste Section (Below the cards) */}
            <div className="space-y-4 pt-2">
              <div className="space-y-1">
                <h4 className="font-bold text-slate-800 text-sm">
                  {isScopusMode ? "Pasted JSON area" : "Manual paste area"}
                </h4>
                <p className="text-xs text-slate-400">
                  {isScopusMode
                    ? "Paste Scopus SyncLens JSON export. Direct text paste is not supported for Scopus."
                    : "Manual paste is useful for quick one or two citation updates. SyncLens JSON is recommended for full profile citation syncing."
                  }
                </p>
              </div>

              {lockStatus.isLocked && (
                <div className="bg-amber-50 border border-amber-200/60 rounded-xl p-4 text-xs text-amber-800 flex gap-2.5 items-start">
                  <Info className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <span className="font-bold text-slate-900 block">
                      {isScopusMode ? "Scopus Citation Sync Locked" : "Google Scholar Citation Sync Locked"}
                    </span>
                    <span>
                      {isScopusMode 
                        ? `Scopus citation sync is locked until ${formatDate(nextSync)}. You can still review existing citation history.`
                        : `Google Scholar citation sync is locked until ${formatDate(nextSync)}. You can still review existing citation history.`
                      }
                    </span>
                  </div>
                </div>
              )}

              <Textarea 
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                disabled={isScopusMode ? false : lockStatus.isLocked}
                placeholder={isScopusMode
                  ? '{\n  "platform": "Scopus",\n  "profile": { ... },\n  "publications": [ ... ]\n}'
                  : `Example layout:
How collaborative research improves scholarly outcomes
A Scholar, B Researcher, C Author
Example Journal 10 (1), 100-120
Cited by 12
2025`
                }
                rows={6}
                className="font-mono text-sm leading-relaxed border-slate-200/80 focus:border-[#2563eb] focus:ring-[#2563eb]/20 rounded-xl shadow-xs"
              />
              
              <div className="flex gap-2">
                <Button 
                  onClick={handleParse} 
                  disabled={isScopusMode ? false : lockStatus.isLocked}
                  className={`font-bold gap-2 border-none px-6 h-10 rounded-xl shadow-sm transition-all duration-200 ${
                    (isScopusMode ? false : lockStatus.isLocked) 
                      ? 'bg-slate-100 text-slate-400 cursor-not-allowed' 
                      : 'bg-[#2563eb] hover:bg-blue-600 text-white'
                  }`}
                >
                  <Check className="h-4 w-4" /> 
                  {isScopusMode ? "Parse Scopus JSON Data" : "Parse Manual Citation Rows"}
                </Button>
                <Button 
                  variant="outline"
                  onClick={() => setImportText("")}
                  className="border-slate-200 h-10 rounded-xl font-bold text-slate-700 hover:bg-slate-50 transition-all duration-200"
                  disabled={isScopusMode ? false : lockStatus.isLocked}
                >
                  Clear
                </Button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 2. REVIEW MATCHES TAB */}
      {activeTab === "review" && syncSuccess && (
        <div className="glass-card rounded-xl p-6 border border-slate-200/80 bg-white shadow-sm space-y-6 max-w-lg mx-auto">
          <div className="text-center space-y-2">
            <div className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-green-100">
              <Check className="h-6 w-6 text-green-600" />
            </div>
            <h3 className="font-bold text-[#0f172a] text-lg">{syncSuccess.source === "scopus" ? "Scopus sync completed" : "Google Scholar citations updated"}</h3>
            <p className="text-xs text-muted-foreground">The authenticated server transaction completed successfully.</p>
          </div>

          <div className="border border-slate-100 rounded-xl p-4 bg-slate-50 space-y-2 text-xs">
            {syncSuccess.source === "scopus" && <>
              <div className="flex justify-between"><span className="text-slate-500">Scopus citations stored:</span><span className="font-bold">{syncSuccess.storedCitations ?? "Preserved"}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Scopus h-index stored:</span><span className="font-bold">{syncSuccess.storedHIndex ?? "Preserved"}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Scopus documents stored:</span><span className="font-bold">{syncSuccess.storedDocuments ?? "Preserved"}</span></div>
            </>}
            <div className="flex justify-between">
              <span className="text-slate-500">Profile metrics updated:</span>
              <span className="font-bold text-slate-800">{syncSuccess.profileMetricsUpdated ? "Yes" : "No"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Publications scanned:</span>
              <span className="font-bold text-slate-800">{syncSuccess.publicationsScanned}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Matched records:</span>
              <span className="font-bold text-slate-800 text-green-600">{syncSuccess.matchedRecords ?? syncSuccess.exactMatchesUpdated}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Updated records:</span>
              <span className="font-bold text-slate-800 text-green-600">{syncSuccess.updatedRecords ?? syncSuccess.exactMatchesUpdated}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">New private drafts:</span>
              <span className="font-bold text-slate-800 text-blue-600">{syncSuccess.newPublicationsAdded}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Unmatched skipped:</span>
              <span className="font-bold text-slate-800">{syncSuccess.unmatchedSkipped}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Review candidates:</span>
              <span className="font-bold text-amber-700">{syncSuccess.requiringReview ?? 0}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Citation snapshots created:</span>
              <span className="font-bold text-slate-800">{syncSuccess.snapshotsCreated}</span>
            </div>
          </div>

          {syncSuccess.newPublicationsAdded > 0 && (
            <div className="bg-amber-50 border border-amber-200/60 rounded-lg p-3 text-xs text-amber-800">
              New records were saved as private drafts using {syncSuccess.source === "scopus" ? "Scopus" : "Google Scholar"} metadata. Review DOI, indexing and journal details before publishing.
            </div>
          )}

          <div className="text-[11px] text-slate-500 bg-slate-50 border border-slate-100 rounded-lg p-2.5 text-center font-medium">
            Completed: {formatDate(syncSuccess.completedAt)} · Next {syncSuccess.source === "scopus" ? "Scopus" : "Google Scholar"} sync available: {formatDate(syncSuccess.source === "scopus" ? getScopusNextSyncAvailable() : getGSNextSyncAvailable())}
          </div>

          <div className="flex flex-col gap-2 pt-2">
            {(syncSuccess.requiringReview ?? 0) > 0 && <Button
              onClick={() => setSyncSuccess(null)}
              className="w-full bg-amber-600 text-white hover:bg-amber-700 font-bold text-xs">
              Review {syncSuccess.requiringReview} Publication{syncSuccess.requiringReview === 1 ? "" : "s"}
            </Button>}
            <div className="flex gap-2">
              <Button 
                onClick={() => {
                  setSyncSuccess(null);
                  window.location.pathname = "/admin/publications";
                }}
                className="flex-1 bg-[#06224a] hover:bg-[#0c3974] text-white font-bold text-xs"
              >
                View Publications
              </Button>
              <Button 
                onClick={() => {
                  setSyncSuccess(null);
                  setActiveTab("history");
                }}
                variant="outline"
                className="flex-1 border-slate-200 text-slate-700 text-xs font-bold"
              >
                View Citation History
              </Button>
            </div>
            <Button 
              onClick={() => setSyncSuccess(null)}
              variant="ghost"
              className="text-slate-500 text-xs font-bold"
            >
              Done
            </Button>
          </div>
        </div>
      )}

      {activeTab === "review" && (() => {
        const isScopusMode = syncSource === "scopus";
        const lockStatus = isScopusMode ? getScopusSyncLockStatus() : getGSSyncLockStatus();
        const hasExactMatches = isScopusMode
          ? parsedRecords.some((r) => r.status === "Automatically matched" && r.matchedPubId)
          : parsedRecords.some((r) => r.confidence === "Exact Match" && r.matchedPubId);

        const lastSyncDate = isScopusMode
          ? (researchMetrics as any)?.lastScopusSyncAt
          : (researchMetrics as any)?.lastGoogleScholarSyncAt;
        const nextSyncDate = isScopusMode
          ? getScopusNextSyncAvailable()
          : getGSNextSyncAvailable();

        return (
          <div className="glass-card rounded-xl p-6 border border-slate-200/80 bg-white shadow-sm space-y-4">
            <div className="flex justify-between items-center border-b pb-3 flex-wrap gap-2">
              <div>
                <h3 className="font-bold text-[#0f172a] text-base">Verify Match Confidences</h3>
                <p className="text-xs text-muted-foreground mt-0.5">{parsedRecords.length} records parsed</p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
              {!isScopusMode && draftReviewIds.length > 0 && (
                <>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                    <Checkbox checked={allDraftsSelected} onCheckedChange={toggleAllDraftReviews} aria-label="Select all new ScholarSync draft publications" />
                    Select All New ({draftReviewIds.length})
                  </label>
                  <Button onClick={handlePublishSelectedDrafts} disabled={selectedDraftReviews.length === 0}
                    className="h-9 bg-blue-600 px-4 text-xs font-bold text-white hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-500">
                    Publish Selected ({selectedDraftReviews.length})
                  </Button>
                </>
              )}
              {hasExactMatches && (
                <Button
                  onClick={handleUpdateAllExactMatches}
                  disabled={lockStatus.isLocked}
                  className={`font-bold text-xs h-9 px-4 gap-1.5 border-none ${
                    lockStatus.isLocked
                      ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                      : 'bg-green-600 hover:bg-green-700 text-white'
                  }`}
                >
                  <Check className="h-4 w-4 shrink-0" /> Update All Exact Matches
                </Button>
              )}
              </div>
            </div>

            {lockStatus.isLocked && (
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-xs text-amber-800 space-y-2">
                <p className="font-bold text-sm">
                  {isScopusMode 
                    ? `Scopus data received successfully. Citation updates are locked until ${new Date(nextSyncDate).toLocaleString()}. You may review matches now and apply them when the lock expires.`
                    : "Google Scholar citation sync is temporarily locked to protect citation reliability."}
                </p>
                <div className="grid grid-cols-3 gap-4 pt-1">
                  <div>
                    <span className="text-slate-500 block">Last Sync:</span>
                    <span className="font-bold">{lastSyncDate ? formatDate(lastSyncDate) : "Never"}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Next Available:</span>
                    <span className="font-bold">{formatDate(nextSyncDate)}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Remaining Time:</span>
                    <span className="font-bold">{lockStatus.remainingText}</span>
                  </div>
                </div>
              </div>
            )}

            {isScopusMode && pendingScopusProfileMetrics && (
              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-4 text-xs text-slate-700 space-y-3">
                <div className="flex justify-between items-center border-b pb-2 flex-wrap gap-2">
                  <div>
                    <span className="font-bold text-slate-800 text-sm">Scopus Profile Metrics Update</span>
                    <span className="text-[10px] text-muted-foreground block">Compare incoming and current metrics</span>
                  </div>
                  <Button
                    onClick={handleApplyProfileMetrics}
                    disabled={lockStatus.isLocked}
                    className={`font-bold text-xs h-8 px-3 gap-1 border-none shadow-sm ${
                      lockStatus.isLocked
                        ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                        : 'bg-[#2563eb] hover:bg-blue-600 text-white'
                    }`}
                  >
                    Apply Profile Metrics
                  </Button>
                </div>
                <div className="grid grid-cols-3 gap-4 pt-1">
                  <div>
                    <span className="text-slate-500 block">Documents:</span>
                    <span className="font-bold text-slate-800 text-sm">{pendingScopusProfileMetrics.scopusDocuments ?? "-"}</span>
                    <span className="text-[10px] text-slate-400 block">Current: {(researchMetrics as any)?.scopusDocuments ?? "-"}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Total Citations:</span>
                    <span className="font-bold text-slate-800 text-sm">{pendingScopusProfileMetrics.scopusTotalCitations ?? "-"}</span>
                    <span className="text-[10px] text-slate-400 block">Current: {(researchMetrics as any)?.scopusTotalCitations ?? "-"}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">h-index:</span>
                    <span className="font-bold text-slate-800 text-sm">{pendingScopusProfileMetrics.scopusHIndex ?? "-"}</span>
                    <span className="text-[10px] text-slate-400 block">Current: {(researchMetrics as any)?.scopusHIndex ?? "-"}</span>
                  </div>
                </div>
                {(pendingScopusProfileMetrics.scopusHIndex === null || pendingScopusProfileMetrics.scopusTotalCitations === null) && (
                  <p className="text-[10.5px] text-amber-700 leading-normal bg-amber-50/60 p-2 rounded-lg border border-amber-100">
                    Publication records were extracted successfully, but some profile metrics could not be detected. Existing Scholarivo metrics will be preserved for missing values.
                  </p>
                )}
              </div>
            )}

            {parsedRecords.some((r) => isScopusMode ? r.status === "New publication" : (r.confidence === "Unmatched" || !r.matchedPubId)) && (
              <div className="flex items-start gap-2 bg-blue-50 border border-blue-100 rounded-lg p-3 text-xs text-blue-800">
                <Info className="h-4 w-4 shrink-0 mt-0.5 text-blue-600" />
                <p>New ScholarSync records are saved immediately as private drafts. They remain off your public profile until you select and publish them.</p>
              </div>
            )}

            {parsedRecords.length === 0 ? (
              <div className="text-center py-10 space-y-3">
                <Info className="h-8 w-8 text-slate-300 mx-auto" />
                <p className="text-xs text-muted-foreground italic">
                  {isScopusMode 
                    ? "No parsed records to review. Paste JSON or upload a SyncLens JSON file in Scopus Citation Sync tab."
                    : "No parsed records to review. Paste rows or upload a SyncLens JSON file in Google Scholar Citation Sync tab."
                  }
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs text-slate-700">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50">
                      <th className="py-3 px-3 text-left font-bold text-slate-600">Imported Record</th>
                      <th className="py-3 px-3 text-left font-bold text-slate-600">Year</th>
                      <th className="py-3 px-3 text-left font-bold text-slate-600">
                        {isScopusMode ? "Scopus Citations" : "Google Scholar Citations"}
                      </th>
                      <th className="py-3 px-3 text-left font-bold text-slate-600">Matched Scholarivo Publication</th>
                      <th className="py-3 px-3 text-left font-bold text-slate-600">Match Status</th>
                      <th className="py-3 px-3 text-right font-bold text-slate-600">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parsedRecords.map((record) => {
                      const matchedPub = pubs.find((p) => p.id === record.matchedPubId);
                      const isExactOrPossible = isScopusMode
                        ? (record.status === "Automatically matched" || record.status === "Possible match")
                        : (record.confidence === "Exact Match" || record.confidence === "Possible Match");
                      
                      const isGreen = isScopusMode ? record.status === "Automatically matched" : record.confidence === "Exact Match";
                      const isAmber = isScopusMode ? record.status === "Possible match" : record.confidence === "Possible Match";
                      const displayStatus = isScopusMode ? record.status : record.confidence;

                      return (
                        <tr key={record.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/50 transition-colors">
                          <td className="py-4 px-3 max-w-[280px]">
                            <div className="flex items-start gap-2">
                              {record.persistedDraft && <Checkbox
                                checked={selectedDraftReviews.includes(String(record.id))}
                                onCheckedChange={() => toggleDraftReview(String(record.id))}
                                aria-label={`Select ${record.title} for publication`}
                              />}
                              <div className="min-w-0"><span className="font-bold text-slate-900 block truncate" title={record.title}>{record.title}</span>
                            <span className="text-[11px] text-slate-500 block truncate mt-0.5" title={record.authors}>{record.authors}</span>
                              </div>
                            </div>
                            {isScopusMode && record.scopusEid && (
                              <span className="text-[10px] font-mono text-slate-400 block mt-0.5">EID: {record.scopusEid}</span>
                            )}
                          </td>
                          <td className="py-4 px-3 font-semibold text-slate-600">{record.year || "N/A"}</td>
                          <td className="py-4 px-3 font-bold text-slate-800 text-center">{record.citations}</td>
                          <td className="py-4 px-3 max-w-[240px]">
                            {matchedPub ? (
                              <>
                                <span className="text-blue-700 font-semibold truncate block" title={matchedPub.title}>{matchedPub.title}</span>
                                {matchedPub.journal && (
                                  <span className="text-[10px] text-slate-500 italic block truncate mt-0.5" title={matchedPub.journal}>
                                    {matchedPub.journal}
                                  </span>
                                )}
                              </>
                            ) : (
                              <span className="text-slate-400 italic">No match found (Suggest New)</span>
                            )}
                          </td>
                          <td className="py-4 px-3">
                            <span className={`inline-flex px-2.5 py-1 rounded font-bold text-[10px] uppercase tracking-wider ${
                              isGreen ? 'bg-green-50 text-green-700 border border-green-200' :
                              isAmber ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                              'bg-slate-100 text-slate-500 border border-slate-200'
                            }`}>
                              {displayStatus}
                            </span>
                          </td>
                          <td className="py-4 px-3 text-right whitespace-nowrap">
                            <div className="flex gap-2 justify-end items-center flex-wrap">
                              {record.persistedDraft ? (
                                <Button disabled variant="outline" className="h-9 px-3.5 text-xs font-bold">
                                  Imported as Draft
                                </Button>
                              ) : matchedPub && isExactOrPossible ? (
                                <>
                                  <Button 
                                    onClick={() => handleUpdateCitations(record)}
                                    disabled={lockStatus.isLocked}
                                    className={`font-bold h-9 px-3.5 text-xs rounded-lg shadow-sm border-none ${
                                      lockStatus.isLocked
                                        ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                        : 'bg-green-600 hover:bg-green-700 text-white'
                                    }`}
                                  >
                                    Update Citations
                                  </Button>
                                  <Button 
                                    variant="outline"
                                    onClick={() => setEditingRecord(record)}
                                    className="border-slate-200 text-slate-700 h-9 px-3.5 text-xs rounded-lg hover:bg-slate-50 font-bold"
                                  >
                                    Review Match
                                  </Button>
                                </>
                              ) : (
                                <Button 
                                  onClick={() => handleOpenAddConfirm(record)}
                                  disabled={lockStatus.isLocked}
                                  className={`font-bold h-9 px-3.5 text-xs rounded-lg shadow-sm border-none ${
                                      lockStatus.isLocked
                                        ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                        : 'bg-[#2563eb] hover:bg-blue-600 text-white'
                                    }`}
                                >
                                  Add as New Publication
                                </Button>
                              )}
                              <Button 
                                variant="outline"
                                onClick={() => handleIgnoreRecord(record.id)}
                                className="border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700 h-9 px-3.5 text-xs rounded-lg font-bold"
                                title="Skip this imported citation row. This will not delete any publication."
                              >
                                Skip
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })()}

      {/* 3. CITATION UPDATES TAB */}
      {activeTab === "updates" && (
        <div className="glass-card rounded-xl p-6 border border-slate-200/80 bg-white shadow-sm space-y-4">
          <div className="border-b pb-3">
            <h3 className="font-bold text-[#0f172a] text-base">Dynamic Citation Overview</h3>
          </div>

          <div className="space-y-4">
            {pubs.filter((p) => String(p.status || "").toLowerCase() === "published").map((pub) => {
              const gsGrowth = getGrowthStats(pub.citationSnapshots || [], "Google Scholar");
              const scopusGrowth = getGrowthStats(pub.citationSnapshots || [], "Scopus");

              return (
                <div key={pub.id} className="flex justify-between items-start border-b border-slate-100 pb-3 last:border-0 last:pb-0">
                  <div className="space-y-1">
                    <span className="font-bold text-sm text-slate-800">{pub.title}</span>
                    <div className="flex gap-2 flex-wrap pt-0.5">
                      {pub.googleScholarCitations > 0 && (
                        <Badge variant="outline" className="text-[10px] bg-blue-50/50 border-[#cfe0ff] text-[#1d5fd8] font-bold">
                          Google Scholar: {pub.googleScholarCitations} Citations
                        </Badge>
                      )}
                      {pub.scopusCitations > 0 && (
                        <Badge variant="outline" className="text-[10px] bg-[#f0fdf4] border-[#bbf7d0] text-[#15803d] font-bold">
                          Scopus: {pub.scopusCitations} Citations
                        </Badge>
                      )}
                      {pub.lastCitationUpdatedAt && (
                        <span className="text-[10px] text-slate-400 font-semibold">Updated: {pub.lastCitationUpdatedAt}</span>
                      )}
                      {!pub.googleScholarCitations && !pub.scopusCitations && <Badge variant="outline" className="text-[10px]">Source missing</Badge>}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    {gsGrowth && (
                      <span className="bg-green-50 text-green-700 text-[10px] font-bold border border-green-100 px-2 py-0.5 rounded block">
                        GS: {gsGrowth}
                      </span>
                    )}
                    {scopusGrowth && (
                      <span className="bg-green-50 text-green-700 text-[10px] font-bold border border-green-100 px-2 py-0.5 rounded block mt-1">
                        Scopus: {scopusGrowth}
                      </span>
                    )}
                    {!gsGrowth && !scopusGrowth && (
                      <span className="text-xs text-muted-foreground italic">{pub.citationSnapshots?.length ? "No change" : "Not updated"}</span>
                    )}
                  </div>
                </div>
              );
            })}

            {pubs.filter((p) => String(p.status || "").toLowerCase() === "published").length === 0 && (
              <p className="text-xs text-muted-foreground italic py-4 text-center">No publications have citation tracking counts added yet.</p>
            )}
          </div>
        </div>
      )}

      {/* 4. CITATION HISTORY TAB */}
      {activeTab === "history" && (
        <div className="glass-card rounded-xl p-6 border border-slate-200/80 bg-white shadow-sm space-y-4">
          <div className="flex justify-between items-center border-b pb-3 flex-wrap gap-2">
            <h3 className="font-bold text-[#0f172a] text-base">Publication Citation History</h3>
            
            {/* Filters */}
            <div className="flex gap-2">
              <select 
                value={historySourceFilter}
                onChange={(e) => setHistorySourceFilter(e.target.value)}
                className="text-xs border rounded px-2 py-1 bg-white focus:outline-none"
              >
                <option value="all">All Sources</option>
                <option value="Google Scholar">Google Scholar</option>
                <option value="Scopus">Scopus</option>
              </select>
              <select value={historySort} onChange={(e) => setHistorySort(e.target.value as "newest" | "oldest")} className="text-xs border rounded px-2 py-1 bg-white focus:outline-none"><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select>

              <select 
                value={historyPubFilter}
                onChange={(e) => setHistoryPubFilter(e.target.value)}
                className="text-xs border rounded px-2 py-1 bg-white max-w-[200px] focus:outline-none"
              >
                <option value="all">All Publications</option>
                {pubs.map((p) => (
                  <option key={p.id} value={String(p.id)}>{p.title}</option>
                ))}
              </select>
            </div>
          </div>

          {filteredHistory.length === 0 ? (
            <p className="text-xs text-muted-foreground italic py-6 text-center">No citation history yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs text-slate-700">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50">
                    <th className="py-2 px-3 text-left font-bold text-slate-600">Publication Title</th>
                    <th className="py-2 px-3 text-left font-bold text-slate-600">Source</th>
                    <th className="py-2 px-3 text-left font-bold text-slate-600">Citations count</th>
                    <th className="py-2 px-3 text-left font-bold text-slate-600">Difference</th>
                    <th className="py-2 px-3 text-right font-bold text-slate-600">Snapshot date</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredHistory.map((h, idx) => (
                    <tr key={idx} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/50">
                      <td className="py-2 px-3 font-semibold text-slate-800 max-w-[340px] truncate">{h.title}</td>
                      <td className="py-2 px-3">
                        <Badge variant="secondary" className="text-[10px]">{h.source}</Badge>
                      </td>
                      <td className="py-2 px-3 font-bold">{h.count} citations</td>
                      <td className="py-2 px-3 font-bold">{h.difference === null ? "—" : `${h.difference >= 0 ? "+" : ""}${h.difference}`}</td>
                      <td className="py-2 px-3 text-right text-slate-400 font-mono">{h.date}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 5. SYNC SETTINGS TAB */}
      {activeTab === "settings" && (
        <div className="glass-card rounded-xl p-6 border border-slate-200/80 bg-white shadow-sm space-y-6">
          <div className="space-y-1">
            <h3 className="font-bold text-[#0f172a] text-lg">Sync Settings</h3>
            <p className="text-xs text-muted-foreground">Configure sync schedules and notifications.</p>
          </div>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label className="text-xs font-bold text-slate-500 uppercase">Homepage citation source</Label>
              <div className="flex gap-2"><Button size="sm" variant={defaultCitationSource === "Google Scholar" ? "default" : "outline"} onClick={() => setDefaultCitationSource("Google Scholar")}>Google Scholar</Button><Button size="sm" variant={defaultCitationSource === "Scopus" ? "default" : "outline"} onClick={() => setDefaultCitationSource("Scopus")}>Scopus</Button></div>
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-bold text-slate-500 uppercase">Google Scholar sync mode & lock period</Label>
              <div className="space-y-1.5 pl-1">
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <span className="h-1.5 w-1.5 rounded-full bg-blue-600"></span>
                  Scholarivo SyncLens assisted sync
                </div>
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <span className="h-1.5 w-1.5 rounded-full bg-blue-600"></span>
                  Manual paste sync
                </div>
              </div>
              <p className="text-xs font-bold text-slate-700 mt-2">Google Scholar citation sync lock: 3 days</p>
              <p className="text-[11px] text-muted-foreground">
                This lock helps protect citation reliability and prevents repeated Google Scholar citation updates.
              </p>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-100">
              <Label className="text-xs font-bold text-slate-500 uppercase">Scopus sync mode & lock period</Label>
              <div className="space-y-1.5 pl-1">
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <span className="h-1.5 w-1.5 rounded-full bg-blue-600"></span>
                  Scholarivo SyncLens assisted sync
                </div>
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <span className="h-1.5 w-1.5 rounded-full bg-blue-600"></span>
                  Pasted JSON sync
                </div>
              </div>
              <p className="text-xs font-bold text-slate-700 mt-2">Scopus citation sync lock: 3 days</p>
              <p className="text-[11px] text-muted-foreground">
                This lock helps protect citation reliability and prevents repeated Scopus citation updates.
              </p>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-100">
              <Label className="text-xs font-bold text-slate-500 uppercase">Public Display Settings</Label>
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input 
                  type="checkbox"
                  checked={showPublicCitationAsOfDate}
                  onChange={(e) => setShowPublicCitationAsOfDate(e.target.checked)}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                Show citation dates on public publication cards
              </label>
              <p className="text-[11px] text-muted-foreground pl-6">
                When enabled, public publication cards will show the citation counts "As of [sync date]" instead of hiding the sync time details.
              </p>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-100">
              <Label className="text-xs font-bold text-slate-500 uppercase">Alert notifications</Label>
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input 
                  type="checkbox"
                  checked={syncSettings.weeklyReminder}
                  onChange={(e) => handleSaveSettings({ ...syncSettings, weeklyReminder: e.target.checked })}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                Enable weekly citation update reminder
              </label>
            </div>

          </div>
        </div>
      )}

      {/* EDIT MODAL FOR PARSED RECORD */}
      {editingRecord && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden flex flex-col">
            <div className="p-4 border-b bg-slate-50 flex justify-between items-center">
              <h3 className="font-bold text-[#0f172a] text-sm uppercase tracking-wider">Edit Parsed Record</h3>
              <button onClick={() => setEditingRecord(null)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-500 uppercase">Title</Label>
                <Input 
                  value={editingRecord.title}
                  onChange={(e) => setEditingRecord({ ...editingRecord, title: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-500 uppercase">Citations</Label>
                  <Input 
                    type="number"
                    value={editingRecord.citations}
                    onChange={(e) => setEditingRecord({ ...editingRecord, citations: Number(e.target.value) || 0 })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-500 uppercase">Year</Label>
                  <Input 
                    type="number"
                    value={editingRecord.year || ""}
                    onChange={(e) => setEditingRecord({ ...editingRecord, year: Number(e.target.value) || "" })}
                  />
                </div>
              </div>
            </div>

            <div className="p-3 bg-slate-50 border-t flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setEditingRecord(null)}>Cancel</Button>
              <Button onClick={handleSaveEditRecord} className="bg-[#2563eb] text-white hover:bg-blue-600 border-none font-bold">Save Changes</Button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRM MODAL FOR ADDING NEW PUBLICATION */}
      {confirmAddRecord && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150">
            <div className="p-4 border-b bg-slate-50 flex justify-between items-center">
              <h3 className="font-bold text-[#0f172a] text-sm uppercase tracking-wider">Add Google Scholar record as new publication?</h3>
              <button onClick={() => setConfirmAddRecord(null)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-4 space-y-4 max-h-[70vh] overflow-y-auto">
              <div className="bg-amber-50 border border-amber-200/80 rounded-lg p-3 text-xs text-amber-800">
                This record was detected from Google Scholar through Scholarivo SyncLens. It may include limited metadata and should be reviewed before being shown publicly.
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-500 uppercase">Title</Label>
                <Input 
                  value={confirmAddRecord.title}
                  onChange={(e) => setConfirmAddRecord({ ...confirmAddRecord, title: e.target.value })}
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-500 uppercase">Authors</Label>
                <Input 
                  value={confirmAddRecord.authors}
                  onChange={(e) => setConfirmAddRecord({ ...confirmAddRecord, authors: e.target.value })}
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-500 uppercase">Source / Journal</Label>
                <Input 
                  value={confirmAddRecord.sourceTitle}
                  onChange={(e) => setConfirmAddRecord({ ...confirmAddRecord, sourceTitle: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-500 uppercase">Year</Label>
                  <Input 
                    type="number"
                    value={confirmAddRecord.year || ""}
                    onChange={(e) => setConfirmAddRecord({ ...confirmAddRecord, year: Number(e.target.value) || "" })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-500 uppercase">Volume</Label>
                  <Input 
                    value={confirmAddRecord.volume || ""}
                    onChange={(e) => setConfirmAddRecord({ ...confirmAddRecord, volume: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-500 uppercase">Issue</Label>
                  <Input 
                    value={confirmAddRecord.issue || ""}
                    onChange={(e) => setConfirmAddRecord({ ...confirmAddRecord, issue: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-500 uppercase">Pages</Label>
                  <Input 
                    value={confirmAddRecord.pages || ""}
                    onChange={(e) => setConfirmAddRecord({ ...confirmAddRecord, pages: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-500 uppercase">Citations</Label>
                  <Input 
                    type="number"
                    value={confirmAddRecord.citations || 0}
                    onChange={(e) => setConfirmAddRecord({ ...confirmAddRecord, citations: Number(e.target.value) || 0 })}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-500 uppercase">Google Scholar URL</Label>
                <Input 
                  value={confirmAddRecord.googleScholarUrl || ""}
                  onChange={(e) => setConfirmAddRecord({ ...confirmAddRecord, googleScholarUrl: e.target.value })}
                />
              </div>
            </div>

            <div className="p-3 bg-slate-50 border-t flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setConfirmAddRecord(null)}>Cancel</Button>
              <Button 
                onClick={() => handleConfirmAdd("Draft")} 
                className="bg-[#2563eb] text-white hover:bg-blue-600 border-none font-bold"
              >
                Add as Draft
              </Button>
              <Button 
                onClick={() => handleConfirmAdd("Published")} 
                variant="outline" 
                className="border-green-200 text-green-700 hover:bg-green-50 font-bold"
              >
                Add as Published
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Ownership Review Modal */}
      <Dialog 
        open={!!ownershipReviewModal?.isOpen} 
        onOpenChange={(open) => {
          if (!open) setOwnershipReviewModal(null);
        }}
      >
        <DialogContent className="w-[94vw] md:w-[92vw] max-w-[550px] bg-white p-5 rounded-xl flex flex-col overflow-hidden text-left">
          <DialogHeader className="border-b pb-2 shrink-0">
            <DialogTitle className="text-base font-bold text-amber-600 flex items-center gap-1.5">
              <AlertCircle className="h-5 w-5 text-amber-500" />
              Author ownership needs review
            </DialogTitle>
          </DialogHeader>

          {ownershipReviewModal && (
            <div className="space-y-4 pt-3 text-xs text-slate-700 leading-normal">
              <p>
                We found a possible match between your Scholarivo profile name and the publication author list, but the match is not strong enough to verify automatically.
              </p>

              <div className="space-y-2 bg-slate-50 border rounded-xl p-3.5">
                <div>
                  <span className="font-semibold text-slate-500">Scholar profile name:</span>{" "}
                  <span className="font-bold text-slate-800">{ownershipReviewModal.profileName}</span>
                </div>
                {ownershipReviewModal.variants.length > 0 && (
                  <div>
                    <span className="font-semibold text-slate-500">Approved name variations:</span>{" "}
                    <span className="text-slate-800">{ownershipReviewModal.variants.join(", ")}</span>
                  </div>
                )}
                <div>
                  <span className="font-semibold text-slate-500">Publication authors:</span>{" "}
                  <span className="text-slate-800">{ownershipReviewModal.authors.join(", ")}</span>
                </div>
                {ownershipReviewModal.matchedAuthor && (
                  <div>
                    <span className="font-semibold text-slate-500">Possible matched author:</span>{" "}
                    <span className="font-bold text-[#b45309]">{ownershipReviewModal.matchedAuthor}</span>
                  </div>
                )}
                <div>
                  <span className="font-semibold text-slate-500">Confidence score:</span>{" "}
                  <Badge className="bg-amber-100 text-amber-800 border-amber-200 ml-1 font-bold text-[11px]">
                    {ownershipReviewModal.confidence}%
                  </Badge>
                </div>
                <div>
                  <span className="font-semibold text-slate-500">Reason:</span>{" "}
                  <span className="text-slate-600 italic">{ownershipReviewModal.reason}</span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2 justify-end border-t pt-3">
                <Button 
                  variant="outline" 
                  onClick={() => {
                    setOwnershipReviewModal(null);
                  }}
                  className="h-9 text-xs border-slate-200 hover:bg-slate-50 font-semibold"
                >
                  Edit Authors
                </Button>
                <Button 
                  variant="outline" 
                  onClick={() => {
                    const newVar = prompt("Add approved name variation (e.g. Carter, E.):");
                    if (newVar && newVar.trim()) {
                      const cleaned = newVar.trim().replace(/\s+/g, " ");
                      const current = scholarProfile.publicationNameVariants || [];
                      if (!current.includes(cleaned)) {
                        const updated = [...current, cleaned];
                        setScholarProfile({
                          ...scholarProfile,
                          publicationNameVariants: updated
                        });
                        toast.success(`Added variation "${cleaned}". Saving publication...`);
                        
                        const updatedProfile = {
                          ...scholarProfile,
                          publicationNameVariants: updated
                        };
                        const check = verifyAuthorOwnership(ownershipReviewModal.newPub, updatedProfile);
                        if (check.status === "VERIFIED") {
                          const verifiedPub = {
                            ...ownershipReviewModal.newPub,
                            authorOwnershipStatus: "verified",
                            authorOwnershipConfidence: check.confidence,
                            authorOwnershipMatchedAuthor: check.matchedAuthor || "",
                            authorOwnershipVerifiedAt: new Date().toISOString()
                          };
                          saveFinalAddPub(verifiedPub, ownershipReviewModal.status);
                          setOwnershipReviewModal(null);
                        } else {
                          setOwnershipReviewModal({
                            ...ownershipReviewModal,
                            variants: updated,
                            confidence: check.confidence,
                            matchedAuthor: check.matchedAuthor,
                            reason: check.reason
                          });
                        }
                      }
                    }
                  }}
                  className="h-9 text-xs border-slate-200 hover:bg-slate-50 font-semibold"
                >
                  Add Name Variation
                </Button>
                <Button 
                  onClick={() => {
                    const verifiedPub = {
                      ...ownershipReviewModal.newPub,
                      authorOwnershipStatus: "needs_review",
                      authorOwnershipConfidence: ownershipReviewModal.confidence,
                      authorOwnershipMatchedAuthor: ownershipReviewModal.matchedAuthor || "",
                      authorOwnershipVerifiedAt: new Date().toISOString()
                    };
                    saveFinalAddPub(verifiedPub, ownershipReviewModal.status);
                    setOwnershipReviewModal(null);
                  }}
                  className="h-9 text-xs bg-amber-600 hover:bg-amber-700 text-white border-none font-bold"
                >
                  Submit for Review
                </Button>
                {localStorage.getItem("scholarivo_super_admin_mode") === "true" && (
                  <Button 
                    onClick={() => {
                      const reason = prompt("Enter override reason:") || "Admin manual verification override";
                      const verifiedPub = {
                        ...ownershipReviewModal.newPub,
                        authorOwnershipStatus: "verified",
                        authorOwnershipMethod: "admin_override",
                        authorOwnershipVerifiedBy: scholarProfile.fullName || scholarProfile.name,
                        authorOwnershipVerifiedAt: new Date().toISOString(),
                        authorOwnershipOverrideReason: reason
                      };
                      saveFinalAddPub(verifiedPub, ownershipReviewModal.status);
                      setOwnershipReviewModal(null);
                    }}
                    className="h-9 text-xs bg-green-600 hover:bg-green-700 text-white border-none font-bold"
                  >
                    Admin Override Verify
                  </Button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Ownership Blocked Modal */}
      <Dialog 
        open={!!ownershipBlockedModal?.isOpen} 
        onOpenChange={(open) => {
          if (!open) setOwnershipBlockedModal(null);
        }}
      >
        <DialogContent className="w-[94vw] md:w-[92vw] max-w-[500px] bg-white p-5 rounded-xl flex flex-col overflow-hidden text-left">
          <DialogHeader className="border-b pb-2 shrink-0">
            <DialogTitle className="text-base font-bold text-red-600 flex items-center gap-1.5">
              <AlertCircle className="h-5 w-5 text-red-500" />
              Publication ownership could not be verified
            </DialogTitle>
          </DialogHeader>

          {ownershipBlockedModal && (
            <div className="space-y-4 pt-3 text-xs text-slate-700 leading-normal">
              <p>
                This publication cannot be added because your Scholarivo profile name or approved name variations were not found in the author list.
              </p>

              <div className="space-y-2 bg-slate-50 border rounded-xl p-3.5">
                <div>
                  <span className="font-semibold text-slate-500">Scholar profile name:</span>{" "}
                  <span className="font-bold text-slate-800">{ownershipBlockedModal.profileName}</span>
                </div>
                <div>
                  <span className="font-semibold text-slate-500">Publication authors:</span>{" "}
                  <span className="text-slate-800">{ownershipBlockedModal.authors.join(", ")}</span>
                </div>
                <div>
                  <span className="font-semibold text-slate-500">Reason:</span>{" "}
                  <span className="text-red-600 italic font-semibold">{ownershipBlockedModal.reason}</span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2 justify-end border-t pt-3">
                <Button 
                  variant="outline" 
                  onClick={() => {
                    setOwnershipBlockedModal(null);
                  }}
                  className="h-9 text-xs border-slate-200 hover:bg-slate-50 font-semibold"
                >
                  Edit Authors
                </Button>
                <Button 
                  variant="outline" 
                  onClick={() => {
                    const newVar = prompt("Add approved name variation (e.g. Carter, E.):");
                    if (newVar && newVar.trim()) {
                      const cleaned = newVar.trim().replace(/\s+/g, " ");
                      const current = scholarProfile.publicationNameVariants || [];
                      if (!current.includes(cleaned)) {
                        setScholarProfile({
                          ...scholarProfile,
                          publicationNameVariants: [...current, cleaned]
                        });
                        toast.success(`Added variation "${cleaned}". Please Save again to verify.`);
                        setOwnershipBlockedModal(null);
                      }
                    }
                  }}
                  className="h-9 text-xs border-slate-200 hover:bg-slate-50 font-semibold"
                >
                  Add Name Variation
                </Button>
                <Button 
                  variant="ghost" 
                  onClick={() => setOwnershipBlockedModal(null)}
                  className="h-9 text-xs text-slate-500 font-semibold"
                >
                  Cancel
                </Button>
                {localStorage.getItem("scholarivo_super_admin_mode") === "true" && (
                  <Button 
                    onClick={() => {
                      const reason = prompt("Enter override reason:") || "Admin manual verification override";
                      const verifiedPub = {
                        ...confirmAddRecord,
                        authorOwnershipStatus: "verified",
                        authorOwnershipMethod: "admin_override",
                        authorOwnershipVerifiedBy: scholarProfile.fullName || scholarProfile.name,
                        authorOwnershipVerifiedAt: new Date().toISOString(),
                        authorOwnershipOverrideReason: reason
                      };
                      saveFinalAddPub(verifiedPub, "Published");
                      setOwnershipBlockedModal(null);
                    }}
                    className="h-9 text-xs bg-green-600 hover:bg-green-700 text-white border-none font-bold"
                  >
                    Admin Override Verify
                  </Button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

    </div>
  );
}
