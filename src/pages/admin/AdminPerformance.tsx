import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Save, Info } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useScholarData } from "@/context/ScholarDataContext";

export function AdminPerformance() {
  const { toast } = useToast();
  const {
    publications,
    researchMetrics,
    setResearchMetrics,
    scholarProfile,
    setScholarProfile,
    citationGrowthGS,
    setCitationGrowthGS,
    citationGrowthScopus,
    setCitationGrowthScopus,
    defaultCitationSource,
    setDefaultCitationSource,
  } = useScholarData();

  // Automate Total Publications: count only status = Published, not hidden, not private, and verified ownership
  const totalPublicationsCount = (publications || []).filter((p: any) => {
    const isPublished = (p.status || "").toLowerCase().trim() === "published";
    const notHidden = p.hidden !== true && p.showOnHomepage !== false;
    const notPrivate = p.visibility ? p.visibility !== "private" : true;
    const notBlockedOrReview = p.authorOwnershipStatus ? p.authorOwnershipStatus === "verified" : true;
    return isPublished && notHidden && notPrivate && notBlockedOrReview;
  }).length;

  const [metrics, setMetrics] = useState({ ...researchMetrics });
  const [areas, setAreas] = useState((scholarProfile.researchAreas || ["Finance", "ESG", "Working Capital Management", "Financial Innovation", "AI for Research"]).join(", "));
  const [countries, setCountries] = useState((researchMetrics.collaborationCountries || []).join(", "));

  // Lock status helpers
  const getGSLastSync = () => {
    return localStorage.getItem("scholarivo_last_gs_sync_at") || researchMetrics?.lastGoogleScholarSyncAt || "";
  };

  const getGSNextSyncAvailable = () => {
    const stored = localStorage.getItem("scholarivo_next_gs_sync_available_at");
    if (stored) return stored;
    
    const lastSync = getGSLastSync();
    if (lastSync) {
      const date = new Date(lastSync);
      date.setDate(date.getDate() + 3);
      return date.toISOString();
    }
    return "";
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

  const formatDate = (dateStr: string) => {
    if (!dateStr) return "Never";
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

  const updateGSYear = (year: number, citations: number | string) => {
    const updated = citationGrowthGS.map((c) =>
      c.year === year ? { ...c, citations } : c
    );
    setCitationGrowthGS(updated);
  };

  const updateScopusYear = (year: number, citations: number | string) => {
    const updated = citationGrowthScopus.map((c) =>
      c.year === year ? { ...c, citations } : c
    );
    setCitationGrowthScopus(updated);
  };

  const handleSave = () => {
    const updatedMetrics = {
      ...metrics,
      totalPublications: totalPublicationsCount,
      // Maintain SyncLens automated metrics
      totalCitations: researchMetrics.googleScholarTotalCitations || researchMetrics.totalCitations || metrics.totalCitations || 0,
      hIndex: researchMetrics.googleScholarHIndex || researchMetrics.hIndex || metrics.hIndex || 0,
      i10Index: researchMetrics.googleScholarI10Index || researchMetrics.i10Index || metrics.i10Index || 0,
      googleScholarTotalCitations: researchMetrics.googleScholarTotalCitations || metrics.googleScholarTotalCitations,
      googleScholarHIndex: researchMetrics.googleScholarHIndex || metrics.googleScholarHIndex,
      googleScholarI10Index: researchMetrics.googleScholarI10Index || metrics.googleScholarI10Index,
      collaborationCountries: countries.split(",").map((c: string) => c.trim()).filter(Boolean),
    };
    setResearchMetrics(updatedMetrics);

    const updatedProfile = {
      ...scholarProfile,
      researchAreas: areas.split(",").map((a: string) => a.trim()).filter(Boolean),
    };
    setScholarProfile(updatedProfile);

    toast({ title: "Metrics saved successfully", description: "Your research metrics have been updated." });
  };

  const renderMetricInput = (
    key: string,
    label: string,
    helperText?: string,
    bgColor: string = "bg-slate-50/30 border-slate-200"
  ) => {
    const isReadOnly = ["totalPublications", "totalCitations", "hIndex", "i10Index"].includes(key);

    let val = 0;
    if (key === "totalPublications") {
      val = totalPublicationsCount;
    } else if (key === "totalCitations") {
      val = researchMetrics.googleScholarTotalCitations || researchMetrics.totalCitations || 0;
    } else if (key === "hIndex") {
      val = researchMetrics.googleScholarHIndex || researchMetrics.hIndex || 0;
    } else if (key === "i10Index") {
      val = researchMetrics.googleScholarI10Index || researchMetrics.i10Index || 0;
    } else {
      val = (metrics as any)[key] ?? 0;
    }

    return (
      <div className={`p-4 rounded-[18px] border transition-all duration-300 ${bgColor} space-y-2 hover:shadow-xs`}>
        <Label className="text-[10.5px] font-extrabold text-slate-500 uppercase tracking-wider block leading-tight">{label}</Label>
        
        <Input
          type="number"
          value={val}
          disabled={isReadOnly}
          readOnly={isReadOnly}
          onChange={(e) => {
            if (!isReadOnly) {
              setMetrics({ ...metrics, [key]: Number(e.target.value) });
            }
          }}
          className={`h-9 font-bold text-slate-800 rounded-xl ${
            isReadOnly 
              ? "bg-white/50 border-slate-100 cursor-not-allowed font-extrabold text-slate-900" 
              : "border-slate-200/80 focus:ring-blue-500/20 bg-white"
          }`}
        />
        
        {helperText && (
          <span className="text-[9.5px] text-slate-400 font-bold block leading-tight">
            {helperText}
          </span>
        )}
      </div>
    );
  };

  const lockStatus = getGSSyncLockStatus();

  return (
    <div className="p-6 max-w-4xl space-y-8 box-border">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold">Research Metrics</h1>
          <p className="text-muted-foreground mt-0.5">Update your academic impact metrics and citations</p>
        </div>
        <Button onClick={handleSave} className="gap-2 rounded-xl h-10 px-5 shadow-md">
          <Save className="h-4 w-4" />
          Save Metrics
        </Button>
      </div>

      <div className="flex items-start gap-2.5 rounded-2xl bg-blue-50/50 border border-blue-200/60 p-4 shadow-xs">
        <Info className="h-4.5 w-4.5 text-blue-600 mt-0.5 shrink-0" />
        <p className="text-xs text-blue-800 leading-relaxed">
          Google Scholar core metrics are automatically synchronized from your latest Scholarivo SyncLens profile sync. Other publication quality metrics, project counts, and Scopus citations can be edited below.
        </p>
      </div>

      {/* Default Citation Source Card */}
      <div className="glass-card rounded-2xl p-5 space-y-4 border border-border bg-white shadow-xs">
        <div>
          <h2 className="text-base font-bold text-foreground">Homepage Citation Source</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Select the primary indexing service displayed on the public homepage citations summary card and growth chart.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant={defaultCitationSource === "Google Scholar" ? "default" : "outline"}
            onClick={() => {
              setDefaultCitationSource("Google Scholar");
              toast({ title: "Updated source", description: "Default citation source set to Google Scholar." });
            }}
            className="text-xs font-semibold h-8.5 rounded-lg px-4"
          >
            Google Scholar
          </Button>
          <Button
            variant={defaultCitationSource === "Scopus" ? "default" : "outline"}
            onClick={() => {
              setDefaultCitationSource("Scopus");
              toast({ title: "Updated source", description: "Default citation source set to Scopus." });
            }}
            className="text-xs font-semibold h-8.5 rounded-lg px-4"
          >
            Scopus
          </Button>
        </div>
      </div>

      {/* 1. Core Research Impact Section */}
      <div className="glass-card rounded-2xl p-6 border border-slate-200/80 bg-white shadow-xs space-y-6">
        <div>
          <h2 className="text-base font-bold text-slate-800">Core Research Impact</h2>
          <p className="text-xs text-muted-foreground mt-0.5">Primary cumulative citation records and profiles</p>
        </div>

        {/* Sync Status Card */}
        <div className="border border-blue-100 rounded-2xl p-4 bg-gradient-to-r from-blue-50/50 to-indigo-50/30 flex flex-wrap justify-between items-center gap-3 text-xs shadow-xs">
          <div className="flex gap-4 flex-wrap">
            <div>
              <span className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wider block">Last Google Scholar sync</span>
              <span className="font-bold text-slate-700">{getGSLastSync() ? formatDate(getGSLastSync()) : "Never"}</span>
            </div>
            <div className="hidden sm:block h-6 w-[1px] bg-slate-200"></div>
            <div>
              <span className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wider block">Next sync available</span>
              <span className="font-bold text-slate-700">{getGSNextSyncAvailable() ? formatDate(getGSNextSyncAvailable()) : "Now"}</span>
            </div>
          </div>
          <div>
            <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full font-bold text-[10px] uppercase tracking-wider border ${
              lockStatus.isLocked 
                ? 'bg-amber-50 text-amber-700 border-amber-200/60' 
                : 'bg-green-50 text-green-700 border-green-200/60'
            }`}>
              <span className={`h-1.5 w-1.5 rounded-full ${lockStatus.isLocked ? 'bg-amber-500 animate-pulse' : 'bg-green-500'}`}></span>
              {lockStatus.isLocked ? lockStatus.remainingText : "Sync available"}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          {renderMetricInput("totalPublications", "Total Publications", "Auto from published publications", "bg-slate-50/40 border-slate-200 border-l-4 border-l-blue-500")}
          {renderMetricInput("totalCitations", "Google Scholar Citations", "Synced from Scholarivo SyncLens", "bg-blue-50/30 border-blue-200/60")}
          {renderMetricInput("hIndex", "Google Scholar h-index", "Synced from Scholarivo SyncLens", "bg-blue-50/30 border-blue-200/60")}
          {renderMetricInput("i10Index", "Google Scholar i10-index", "Synced from Scholarivo SyncLens", "bg-blue-50/30 border-blue-200/60")}
          {renderMetricInput("scopusTotalCitations", "Scopus Total Citations", "Synced from Scopus records", "bg-green-50/30 border-green-200/60")}
        </div>

        {/* SyncLens since-year values sub-card if available */}
        {researchMetrics.googleScholarSinceYear && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-2xl bg-blue-50/20 border border-blue-100/60 text-xs">
            <div>
              <span className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wider block">GS Sync Since Year</span>
              <span className="font-bold text-slate-700">{researchMetrics.googleScholarSinceYear}</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wider block">Citations (Since {researchMetrics.googleScholarSinceYear})</span>
              <span className="font-bold text-slate-700">{researchMetrics.googleScholarSinceCitations || 0}</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wider block">h-index (Since {researchMetrics.googleScholarSinceYear})</span>
              <span className="font-bold text-slate-700">{researchMetrics.googleScholarSinceHIndex || 0}</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wider block">i10-index (Since {researchMetrics.googleScholarSinceYear})</span>
              <span className="font-bold text-slate-700">{researchMetrics.googleScholarSinceI10Index || 0}</span>
            </div>
          </div>
        )}
      </div>

      {/* 2. Indexing and Publication Quality Section */}
      <div className="glass-card rounded-2xl p-6 border border-slate-200/80 bg-white shadow-xs space-y-6">
        <div>
          <h2 className="text-base font-bold text-slate-800">Indexing and Publication Quality</h2>
          <p className="text-xs text-muted-foreground mt-0.5">Database coverage indexing and quartiles classifications</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
          {renderMetricInput("scopusPublications", "Scopus Publications", "Manual entry", "bg-green-50/10 border-slate-200")}
          {renderMetricInput("scopusHIndex", "Scopus h-index", "Manual entry", "bg-green-50/10 border-slate-200")}
          {renderMetricInput("wosPublications", "Web of Science Publications", "Manual entry", "bg-purple-50/30 border-purple-200/60")}
          {renderMetricInput("esciPublications", "ESCI Publications", "Manual entry", "bg-purple-50/30 border-purple-200/60")}
          {renderMetricInput("sciPublications", "SCI Publications", "Manual entry", "bg-purple-50/30 border-purple-200/60")}
          {renderMetricInput("peerReviewed", "Peer Reviewed", "Manual entry", "bg-purple-50/30 border-purple-200/60")}
          {renderMetricInput("otherIndexed", "Other Indexed", "Manual entry", "bg-purple-50/30 border-purple-200/60")}
          
          {/* Quartiles */}
          {renderMetricInput("q1Publications", "Q1 Publications", "Manual entry", "bg-amber-50/30 border-amber-200/60")}
          {renderMetricInput("q2Publications", "Q2 Publications", "Manual entry", "bg-amber-50/30 border-amber-200/60")}
          {renderMetricInput("q3Publications", "Q3 Publications", "Manual entry", "bg-amber-50/30 border-amber-200/60")}
          {renderMetricInput("q4Publications", "Q4 Publications", "Manual entry", "bg-amber-50/30 border-amber-200/60")}
        </div>
      </div>

      {/* 3. Academic Activity Section */}
      <div className="glass-card rounded-2xl p-6 border border-slate-200/80 bg-white shadow-xs space-y-6">
        <div>
          <h2 className="text-base font-bold text-slate-800">Academic Activity</h2>
          <p className="text-xs text-muted-foreground mt-0.5">Projects pipeline management and students advisory records</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {renderMetricInput("ongoingProjects", "Ongoing Projects", "Manual entry", "bg-teal-50/30 border-teal-200/60")}
          {renderMetricInput("completedProjects", "Completed Projects", "Manual entry", "bg-teal-50/30 border-teal-200/60")}
          {renderMetricInput("studentsSupervised", "Students Supervised", "Manual entry", "bg-teal-50/30 border-teal-200/60")}
        </div>
      </div>

      {/* 4. Research Profile Section */}
      <div className="glass-card rounded-2xl p-6 border border-slate-200/80 bg-white shadow-xs space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-800">Research Profile</h2>
          <p className="text-xs text-muted-foreground mt-0.5">Academic focus areas and global collaboration metrics</p>
        </div>

        <div className="space-y-4 pt-2">
          <div className="space-y-2">
            <Label className="text-xs font-bold text-slate-600">Research Areas (comma separated)</Label>
            <Textarea
              value={areas}
              onChange={(e) => setAreas(e.target.value)}
              rows={2}
              className="rounded-xl border-slate-200/80 focus:border-blue-500 focus:ring-blue-500/20 text-sm"
              placeholder="Finance, ESG, Working Capital Management..."
            />
          </div>

          <div className="space-y-2">
            <Label className="text-xs font-bold text-slate-600">Collaboration Countries (comma separated)</Label>
            <Textarea
              value={countries}
              onChange={(e) => setCountries(e.target.value)}
              rows={2}
              className="rounded-xl border-slate-200/80 focus:border-blue-500 focus:ring-blue-500/20 text-sm"
              placeholder="Malaysia, UK, USA..."
            />
          </div>
        </div>
      </div>

      {/* Google Scholar Citation Growth */}
      <div className="glass-card rounded-2xl p-6 border border-slate-200/80 bg-white shadow-xs space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-800">Google Scholar Citation Growth</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Yearly citation values displayed on the public Metrics page and homepage trends.
          </p>
        </div>
        <div className="grid grid-cols-4 sm:grid-cols-8 gap-3 pt-2">
          {citationGrowthGS.map((c) => (
            <div key={c.year} className="space-y-1.5">
              <Label className="text-[10.5px] font-extrabold text-slate-400 block">{c.year}</Label>
              <Input
                type="number"
                value={c.citations}
                onChange={(e) => updateGSYear(c.year, e.target.value === "" ? "" : Number(e.target.value))}
                className="h-9 rounded-lg border-slate-200 focus:border-blue-500 font-semibold"
              />
              <span className="text-[8px] font-bold text-slate-400 block">Manual yearly entry</span>
            </div>
          ))}
        </div>
      </div>

      {/* Scopus Citation Growth */}
      <div className="glass-card rounded-2xl p-6 border border-slate-200/80 bg-white shadow-xs space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-800">Scopus Citation Growth</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Yearly Scopus citation values displayed on the public Metrics page.
          </p>
        </div>
        <div className="grid grid-cols-4 sm:grid-cols-8 gap-3 pt-2">
          {citationGrowthScopus.map((c) => (
            <div key={c.year} className="space-y-1.5">
              <Label className="text-[10.5px] font-extrabold text-slate-400 block">{c.year}</Label>
              <Input
                type="number"
                value={c.citations}
                onChange={(e) => updateScopusYear(c.year, e.target.value === "" ? "" : Number(e.target.value))}
                className="h-9 rounded-lg border-slate-200 focus:border-blue-500 font-semibold"
              />
              <span className="text-[8px] font-bold text-slate-400 block">Manual yearly entry</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
