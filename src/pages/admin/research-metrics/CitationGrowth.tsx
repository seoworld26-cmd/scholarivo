import { useMemo, useState } from "react";
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { PageContainer, PageHeader, SectionCard } from "@/components/layout/PagePrimitives";
import { useScholarData, type CitationYear } from "@/context/ScholarDataContext";
import { derivePublicationQuality, getPublishedPublications } from "@/lib/researchMetricsSelectors";
import { usePublicationQuality } from "@/components/journal-quality/usePublicationQuality";

export function CitationGrowth() {
  const { citationGrowthGS, setCitationGrowthGS, citationGrowthScopus, setCitationGrowthScopus, impactSnapshots, setImpactSnapshots, researchMetrics, publications } = useScholarData();
  const qualityResolutions = usePublicationQuality(publications);
  const [source, setSource] = useState<"google" | "scopus">("google");
  const [range, setRange] = useState("all");
  const [draft, setDraft] = useState<Record<number, string>>({});
  const rows = source === "google" ? citationGrowthGS : citationGrowthScopus;
  const sourceName = source === "google" ? "Google Scholar" : "Scopus";
  const origin = (row: CitationYear) => {
    if (row.origin) return row.origin;
    const derived = impactSnapshots.some(snapshot => String(snapshot.source || "").toLowerCase().includes(source === "google" ? "google" : "scopus") && Array.isArray(snapshot.citationsByYear) && snapshot.citationsByYear.some((entry: any) => Number(entry.year) === row.year && Number(entry.citations) === Number(row.citations)));
    return derived ? "Derived from snapshots" : "Manual";
  };
  const visible = useMemo(() => [...rows].sort((a, b) => a.year - b.year).slice(range === "all" ? 0 : -Number(range)), [rows, range]);
  const save = () => {
    const entries = Object.entries(draft);
    if (!entries.length) return;
    const revised = rows.map(row => {
      const raw = draft[row.year]; if (raw === undefined) return row;
      const value = Number(raw);
      if (!Number.isInteger(value) || value < 0) throw new Error(`${row.year} must be a non-negative integer.`);
      if (origin(row) === "Synced" && !window.confirm(`Overwrite the synced ${row.year} value?`)) return row;
      if (Number(row.citations) > 0 && value < Number(row.citations) * 0.8 && !window.confirm(`${row.year} is a downward revision greater than 20%. Continue?`)) return row;
      const history = JSON.parse(localStorage.getItem("scholarivo_citation_growth_revision_history_v1") || "[]");
      history.push({ source: sourceName, year: row.year, previous: Number(row.citations), revised: value, revisedAt: new Date().toISOString() });
      localStorage.setItem("scholarivo_citation_growth_revision_history_v1", JSON.stringify(history));
      return { ...row, citations: value, origin: "Manual" as const };
    });
    source === "google" ? setCitationGrowthGS(revised) : setCitationGrowthScopus(revised);
    const correctedAt = new Date().toISOString(); const quality = derivePublicationQuality(publications, qualityResolutions);
    setImpactSnapshots(current => [...current, { id: `historical-correction-${correctedAt}`, date: correctedAt, snapshotDate: correctedAt, source: "Approved historical correction", syncSession: `correction:${sourceName}:${correctedAt}`, notes: `${sourceName} historical citation values corrected with prior values retained in revision history.`, googleScholarCitations: researchMetrics.googleScholarTotalCitations ?? researchMetrics.totalCitations, googleScholarHIndex: researchMetrics.googleScholarHIndex ?? researchMetrics.hIndex, googleScholarI10Index: researchMetrics.googleScholarI10Index ?? researchMetrics.i10Index, scopusCitations: researchMetrics.scopusTotalCitations ?? 0, scopusHIndex: researchMetrics.scopusHIndex ?? 0, totalPublications: getPublishedPublications(publications).length, wosPublications: quality.wos, q1: quality.q1, q2: quality.q2, q3: quality.q3, q4: quality.q4 }]);
    setDraft({}); toast.success("Historical citation values saved.");
  };
  const latest = visible.at(-1); const previous = visible.at(-2); const change = latest && previous ? Number(latest.citations) - Number(previous.citations) : null;
  return <PageContainer><PageHeader title="Citation Growth" subtitle="Yearly citation history by source; profile impact cards are intentionally kept in Overview." /><SectionCard><div className="flex flex-wrap justify-between gap-3"><div className="flex gap-2"><Button size="sm" variant={source === "google" ? "default" : "outline"} onClick={() => { setSource("google"); setDraft({}); }}>Google Scholar</Button><Button size="sm" variant={source === "scopus" ? "default" : "outline"} onClick={() => { setSource("scopus"); setDraft({}); }}>Scopus</Button></div><select value={range} onChange={e => setRange(e.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm"><option value="all">All years</option><option value="5">Last 5 years</option><option value="10">Last 10 years</option></select></div><div className="mt-6 h-72"><ResponsiveContainer width="100%" height="100%"><LineChart data={visible}><XAxis dataKey="year" /><YAxis allowDecimals={false} /><Tooltip /><Line type="monotone" dataKey="citations" stroke="#2563eb" strokeWidth={2} /></LineChart></ResponsiveContainer></div><div className="grid gap-3 sm:grid-cols-2"><div className="rounded-lg bg-muted p-3"><p className="text-xs text-muted-foreground">Latest annual change</p><p className="text-xl font-bold">{change === null ? "Not available" : `${change >= 0 ? "+" : ""}${change}`}</p></div><div className="rounded-lg bg-muted p-3"><p className="text-xs text-muted-foreground">Cumulative total</p><p className="text-xl font-bold">{visible.reduce((sum, row) => sum + Number(row.citations || 0), 0).toLocaleString()}</p></div></div></SectionCard><SectionCard><div className="overflow-x-auto"><table className="w-full min-w-[620px] text-sm"><thead><tr className="border-b text-left text-muted-foreground"><th className="p-2">Year</th><th className="p-2">Citation count</th><th className="p-2">Source</th><th className="p-2">Origin</th><th className="p-2">Edit</th></tr></thead><tbody>{visible.map(row => <tr key={row.year} className="border-b"><td className="p-2 font-medium">{row.year}{row.year === new Date().getFullYear() ? " — Year to date" : ""}</td><td className="p-2">{draft[row.year] === undefined ? Number(row.citations).toLocaleString() : <Input className="h-8 w-28" type="number" min={0} step={1} value={draft[row.year]} onChange={e => setDraft(current => ({ ...current, [row.year]: e.target.value }))} />}</td><td className="p-2">{sourceName}</td><td className="p-2"><Badge variant="outline">{origin(row)}</Badge></td><td className="p-2"><Button size="sm" variant="ghost" onClick={() => setDraft(current => ({ ...current, [row.year]: String(row.citations) }))}>Edit</Button></td></tr>)}</tbody></table></div>{Object.keys(draft).length > 0 && <div className="mt-4 flex justify-end"><Button onClick={() => { try { save(); } catch (error) { toast.error((error as Error).message); } }}>Save Historical Values</Button></div>}</SectionCard></PageContainer>;
}
