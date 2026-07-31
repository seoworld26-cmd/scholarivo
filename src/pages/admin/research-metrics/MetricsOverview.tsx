import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageContainer, PageHeader, SectionCard } from "@/components/layout/PagePrimitives";
import { useScholarData } from "@/context/ScholarDataContext";
import { derivePublicationQuality, formatMetricDate, getPublishedPublications, type MetricOrigin } from "@/lib/researchMetricsSelectors";
import { usePublicationQuality } from "@/components/journal-quality/usePublicationQuality";

function MetricCard({ label, value, origin, detail, trend }: { label: string; value: number; origin: MetricOrigin; detail: string; trend?: string }) {
  return <SectionCard className="p-4"><div className="flex items-start justify-between gap-2"><p className="text-sm font-medium text-muted-foreground">{label}</p><Badge variant="outline">{origin}</Badge></div><p className="mt-3 text-3xl font-bold">{value.toLocaleString()}</p><p className="mt-2 text-xs text-muted-foreground">{detail}</p>{trend && <p className="mt-2 text-xs font-medium">{trend}</p>}</SectionCard>;
}

export function MetricsOverview() {
  const { publications, researchMetrics, setResearchMetrics, defaultCitationSource, setDefaultCitationSource, impactSnapshots } = useScholarData();
  const [editing, setEditing] = useState(false);
  const [manual, setManual] = useState({ totalCitations: String(researchMetrics.totalCitations), hIndex: String(researchMetrics.hIndex), i10Index: String(researchMetrics.i10Index) });
  const resolutions = usePublicationQuality(publications);
  const quality = derivePublicationQuality(publications, resolutions);
  const published = getPublishedPublications(publications).length;
  const gsCitations = researchMetrics.googleScholarTotalCitations ?? researchMetrics.totalCitations;
  const gsH = researchMetrics.googleScholarHIndex ?? researchMetrics.hIndex;
  const gsI10 = researchMetrics.googleScholarI10Index ?? researchMetrics.i10Index;
  const prior = [...impactSnapshots].filter(s => String(s.source || "").toLowerCase().includes("google")).sort((a, b) => new Date(b.date || b.snapshotDate || 0).getTime() - new Date(a.date || a.snapshotDate || 0).getTime())[0];
  const previousCitations = prior?.googleScholarCitations ?? prior?.totalCitations;
  const delta = typeof previousCitations === "number" ? gsCitations - previousCitations : null;
  const trend = delta === null ? undefined : delta > 0 ? `+${delta} since last snapshot` : delta < 0 ? `${delta} since last snapshot` : "No change";
  const lastSync = localStorage.getItem("scholarivo_last_gs_sync_at") || researchMetrics.lastGoogleScholarSyncAt;
  const nextSync = localStorage.getItem("scholarivo_next_gs_sync_available_at");
  const available = !nextSync || Date.now() >= new Date(nextSync).getTime();
  const cards = [
    ["Total Publications", published, "Derived", "Derived from published publication records"],
    ["Google Scholar Citations", gsCitations, lastSync ? "Synced" : "Manual", lastSync ? "Synced from Scholarivo SyncLens" : "Legacy manual fallback", trend],
    ["Google Scholar H-index", gsH, lastSync ? "Synced" : "Manual", lastSync ? "Synced from Scholarivo SyncLens" : "Legacy manual fallback"],
    ["Google Scholar i10-index", gsI10, lastSync ? "Synced" : "Manual", lastSync ? "Synced from Scholarivo SyncLens" : "Legacy manual fallback"],
    ["Scopus Citations", researchMetrics.scopusTotalCitations ?? 0, "Imported", "SyncLens or approved import"],
    ["Scopus H-index", researchMetrics.scopusHIndex ?? 0, "Imported", "SyncLens or approved import"],
    ["Web of Science Publications", quality.wos, "Derived", "Derived from verified journal records"],
  ] as const;
  const saveManual = () => {
    const values = Object.values(manual).map(Number);
    if (values.some(value => !Number.isInteger(value) || value < 0)) { toast.error("Manual metrics must be non-negative integers."); return; }
    setResearchMetrics(current => ({ ...current, totalCitations: values[0], hIndex: values[1], i10Index: values[2] }));
    setEditing(false); toast.success("Manual fallback metrics saved.");
  };
  return <PageContainer>
    <PageHeader title="Research Metrics" subtitle="A concise view of the current research impact profile." action={<Button variant="outline" onClick={() => setEditing(true)}>Edit Manual Metrics</Button>} />
    <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">Google Scholar and Scopus metrics are updated through Scholarivo SyncLens or approved imports. Publication-quality indicators are derived from verified publication and journal records.</div>
    <SectionCard><div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center"><div><p className="font-semibold">Homepage Citation Source</p><p className="text-sm text-muted-foreground">Choose the source shown on the public profile.</p></div><div className="flex gap-2"><Button size="sm" variant={defaultCitationSource === "Google Scholar" ? "default" : "outline"} onClick={() => setDefaultCitationSource("Google Scholar")}>Google Scholar</Button><Button size="sm" variant={defaultCitationSource === "Scopus" ? "default" : "outline"} onClick={() => setDefaultCitationSource("Scopus")}>Scopus</Button></div></div></SectionCard>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{cards.map(([label, value, origin, detail, cardTrend]) => <MetricCard key={label} label={label} value={value} origin={origin} detail={detail} trend={cardTrend} />)}</div>
    <SectionCard><h2 className="font-semibold">Google Scholar sync status</h2><div className="mt-3 grid gap-3 text-sm sm:grid-cols-3"><div><p className="text-muted-foreground">Last sync</p><p className="font-medium">{formatMetricDate(lastSync)}</p></div><div><p className="text-muted-foreground">Next sync available</p><p className="font-medium">{nextSync ? formatMetricDate(nextSync) : "Now"}</p></div><div><p className="text-muted-foreground">Availability</p><Badge className="mt-1" variant={available ? "default" : "secondary"}>{available ? "Available" : "Locked for reliability"}</Badge></div></div></SectionCard>
    <Dialog open={editing} onOpenChange={setEditing}><DialogContent><DialogHeader><DialogTitle>Edit Manual Metrics</DialogTitle></DialogHeader><p className="text-sm text-muted-foreground">Legacy fallback values are used only when a verified sync value is unavailable. Synced values are not overwritten.</p><div className="grid gap-4">{[["Google Scholar citations", "totalCitations"], ["Google Scholar H-index", "hIndex"], ["Google Scholar i10-index", "i10Index"]].map(([label, key]) => <div key={key}><Label>{label}</Label><Input className="mt-1" type="number" min={0} step={1} value={manual[key as keyof typeof manual]} onChange={event => setManual(current => ({ ...current, [key]: event.target.value }))} /></div>)}</div><Button onClick={saveManual}>Save Manual Metrics</Button></DialogContent></Dialog>
  </PageContainer>;
}
