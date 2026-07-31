import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ShareModal, type ShareCardData, type ShareCardType } from "@/components/ShareModal";
import { PublicationShareCardModal } from "@/components/PublicationShareCardModal";
import { Eye, Megaphone, Share2, Sparkles } from "lucide-react";
import { useScholarData } from "@/context/ScholarDataContext";
import { getPublishedPublications } from "@/lib/publicPublicationSelectors";
import { canAudienceView, normalizeVisibility, type VisibilityLevel } from "@/lib/scholarVisibility";

const CARD_TABS = [
  { value: "achievement", label: "Achievement" }, { value: "publication", label: "Publication" }, { value: "project", label: "Project" },
  { value: "award", label: "Award" }, { value: "citation-snapshot", label: "Citation Snapshot" }, { value: "custom", label: "Custom" },
];

const formatMetric = (value: unknown) => {
  const number = Number(value);
  return Number.isFinite(number) ? number.toLocaleString() : "Unavailable";
};

function EmptyChoice({ children }: { children: string }) { return <div className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">{children}</div>; }

export function AdminShareStudio() {
  const { publications, projects, awards, researchMetrics, publicIdentity } = useScholarData();
  const availablePublications = useMemo(() => getPublishedPublications(publications).filter(item => canAudienceView(normalizeVisibility(item.visibility, publicIdentity.visibility.contentDefaults.publications), "publicVisitor")).slice(0, 100), [publications, publicIdentity.visibility.contentDefaults.publications]);
  const [publicationSearch, setPublicationSearch] = useState("");
  const filteredPublications = useMemo(() => availablePublications.filter(item => String(item.title || "").toLowerCase().includes(publicationSearch.toLowerCase())).slice(0, 30), [availablePublications, publicationSearch]);
  const [publicationId, setPublicationId] = useState("");
  const [projectId, setProjectId] = useState("");
  const [awardId, setAwardId] = useState("");
  const [achievementType, setAchievementType] = useState<"citation" | "h-index">("citation");
  const [customTitle, setCustomTitle] = useState("");
  const [customDescription, setCustomDescription] = useState("");
  const [share, setShare] = useState<{ type: ShareCardType; title: string; data: ShareCardData; visibility: VisibilityLevel } | null>(null);
  const [publicationModalOpen, setPublicationModalOpen] = useState(false);
  const selectedPublication = availablePublications.find(item => String(item.id) === publicationId);
  const selectedProject = projects.find((item: any) => String(item.id || item.title) === projectId);
  const selectedAward = awards.find((item: any) => String(item.id || item.title || item.name) === awardId);

  const metricVisibility = ([publicIdentity.visibility.fieldAudience.citations, publicIdentity.visibility.fieldAudience.hIndex, publicIdentity.visibility.fieldAudience.i10Index].some(value => value === "private") ? "private" : [publicIdentity.visibility.fieldAudience.citations, publicIdentity.visibility.fieldAudience.hIndex, publicIdentity.visibility.fieldAudience.i10Index].some(value => value === "network") ? "network" : "public") as VisibilityLevel;
  const openAchievement = () => setShare({ type: achievementType, title: achievementType === "citation" ? "Share Citation Milestone" : "Share h-index Milestone", visibility: metricVisibility, data: achievementType === "citation" ? { citations: researchMetrics.googleScholarTotalCitations ?? researchMetrics.totalCitations, hIndex: researchMetrics.googleScholarHIndex ?? researchMetrics.hIndex, i10Index: researchMetrics.googleScholarI10Index ?? researchMetrics.i10Index } : { hIndex: researchMetrics.googleScholarHIndex ?? researchMetrics.hIndex } });
  const openProject = () => selectedProject && setShare({ type: "project", title: "Share Project", visibility: normalizeVisibility(selectedProject.visibility, publicIdentity.visibility.contentDefaults.projects), data: { title: selectedProject.title, description: selectedProject.description, status: selectedProject.status, year: selectedProject.year || selectedProject.startDate } });
  const openAward = () => selectedAward && setShare({ type: "award", title: "Share Award", visibility: normalizeVisibility(selectedAward.visibility, publicIdentity.visibility.contentDefaults.awards), data: { title: selectedAward.title || selectedAward.name, description: selectedAward.description, institution: selectedAward.institution || selectedAward.issuer || selectedAward.awardingBody, year: selectedAward.year || selectedAward.awardDate } });
  const openSnapshot = () => setShare({ type: "citation-snapshot", title: "Share Citation Snapshot", visibility: metricVisibility, data: { citations: researchMetrics.googleScholarTotalCitations ?? researchMetrics.totalCitations, hIndex: researchMetrics.googleScholarHIndex ?? researchMetrics.hIndex, i10Index: researchMetrics.googleScholarI10Index ?? researchMetrics.i10Index } });
  const openCustom = () => setShare({ type: "custom", title: "Share Custom Achievement", visibility: publicIdentity.visibility.contentDefaults.achievements, data: { title: customTitle, description: customDescription, userProvided: true } });

  return <div className="mx-auto max-w-5xl space-y-6 p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-2xl font-bold">Share Studio</h1><p className="mt-0.5 text-muted-foreground">Create cards from your current Scholarivo profile content</p></div><Button className="gap-2" onClick={openAchievement}><Share2 className="h-4 w-4"/>Quick Share</Button></div>
    <Tabs defaultValue="achievement"><TabsList className="h-auto flex-wrap gap-1">{CARD_TABS.map(tab => <TabsTrigger key={tab.value} value={tab.value}>{tab.label}</TabsTrigger>)}</TabsList>
      <TabsContent value="achievement" className="mt-6"><div className="glass-card space-y-4 rounded-xl border p-6"><div><h2 className="font-semibold">Real research milestone</h2><p className="text-sm text-muted-foreground">Uses current profile-level metrics; no historical achievement is inferred.</p></div><label className="block space-y-1 text-sm"><span className="font-medium">Milestone</span><select value={achievementType} onChange={event => setAchievementType(event.target.value as "citation" | "h-index")} className="w-full rounded-md border bg-background px-3 py-2"><option value="citation">Current citation milestone</option><option value="h-index">Current h-index milestone</option></select></label><Button onClick={openAchievement}><Eye className="mr-2 h-4 w-4"/>Preview and Share</Button></div></TabsContent>
      <TabsContent value="publication" className="mt-6"><div className="glass-card space-y-4 rounded-xl border p-6"><div><h2 className="font-semibold">Publication announcement</h2><p className="text-sm text-muted-foreground">Selects from currently published profile records and keeps the dedicated publication exporter.</p></div>{availablePublications.length ? <><Input placeholder="Search up to 100 recent publications" value={publicationSearch} onChange={event => setPublicationSearch(event.target.value)}/><select value={publicationId} onChange={event => setPublicationId(event.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm"><option value="">Select a publication</option>{filteredPublications.map(item => <option key={item.id} value={String(item.id)}>{item.title || "Untitled publication"}</option>)}</select><Button disabled={!selectedPublication} onClick={() => setPublicationModalOpen(true)}><Megaphone className="mr-2 h-4 w-4"/>Open Publication Announcement</Button></> : <EmptyChoice>No publications available</EmptyChoice>}</div></TabsContent>
      <TabsContent value="project" className="mt-6"><div className="glass-card space-y-4 rounded-xl border p-6"><h2 className="font-semibold">Research project</h2>{projects.length ? <><select value={projectId} onChange={event => setProjectId(event.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm"><option value="">Select a project</option>{projects.slice(0, 100).map((item: any) => <option key={item.id || item.title} value={String(item.id || item.title)}>{item.title}</option>)}</select><Button disabled={!selectedProject} onClick={openProject}><Eye className="mr-2 h-4 w-4"/>Preview and Share</Button></> : <EmptyChoice>No projects available</EmptyChoice>}</div></TabsContent>
      <TabsContent value="award" className="mt-6"><div className="glass-card space-y-4 rounded-xl border p-6"><h2 className="font-semibold">Award and recognition</h2>{awards.length ? <><select value={awardId} onChange={event => setAwardId(event.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm"><option value="">Select an award</option>{awards.slice(0, 100).map((item: any) => <option key={item.id || item.title || item.name} value={String(item.id || item.title || item.name)}>{item.title || item.name}</option>)}</select><Button disabled={!selectedAward} onClick={openAward}><Eye className="mr-2 h-4 w-4"/>Preview and Share</Button></> : <EmptyChoice>No awards available</EmptyChoice>}</div></TabsContent>
      <TabsContent value="citation-snapshot" className="mt-6"><div className="glass-card space-y-4 rounded-xl border p-6"><h2 className="font-semibold">Current citation snapshot</h2><dl className="grid gap-3 sm:grid-cols-3">{[["Citations", researchMetrics.googleScholarTotalCitations ?? researchMetrics.totalCitations], ["h-index", researchMetrics.googleScholarHIndex ?? researchMetrics.hIndex], ["i10-index", researchMetrics.googleScholarI10Index ?? researchMetrics.i10Index]].map(([label, value]) => <div key={String(label)} className="rounded-lg border p-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="text-xl font-bold">{formatMetric(value)}</dd></div>)}</dl><Button onClick={openSnapshot}><Eye className="mr-2 h-4 w-4"/>Preview and Share</Button></div></TabsContent>
      <TabsContent value="custom" className="mt-6"><div className="glass-card space-y-4 rounded-xl border p-6"><div><h2 className="font-semibold">Custom scholar-provided announcement</h2><p className="text-sm text-muted-foreground">Custom text is identified as user-provided and is not automatically verified.</p></div><div className="space-y-2"><Label>Title</Label><Input value={customTitle} onChange={event => setCustomTitle(event.target.value)} maxLength={120}/></div><div className="space-y-2"><Label>Description</Label><Textarea value={customDescription} onChange={event => setCustomDescription(event.target.value)} maxLength={280}/></div><Button disabled={!customTitle.trim()} onClick={openCustom}><Eye className="mr-2 h-4 w-4"/>Preview and Share</Button></div></TabsContent>
    </Tabs>
    <div className="rounded-lg border bg-muted/30 p-3 text-sm text-muted-foreground"><Sparkles className="mr-2 inline h-4 w-4"/>AI card generation is Coming Soon. No simulated generation is performed.</div>
    {share && <ShareModal open onClose={() => setShare(null)} title={share.title} type={share.type} data={share.data} visibility={share.visibility}/>} {selectedPublication && <PublicationShareCardModal open={publicationModalOpen} onClose={() => setPublicationModalOpen(false)} publication={selectedPublication}/>} 
  </div>;
}
