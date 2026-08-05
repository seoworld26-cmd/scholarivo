import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AlertTriangle, ArrowRight, Database, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, PageContainer, PageHeader, SectionCard } from "@/components/layout/PagePrimitives";
import { useCurrentUser } from "@/context/CurrentUserContext";
import { useScholarData } from "@/context/ScholarDataContext";
import { datasetDebugger, type SystemOverviewReport } from "@/lib/researchIntelligenceDatasetDebugger";
import { AdminDatasets } from "@/pages/admin/AdminDatasets";
import { JournalQualityDatasetRegistry } from "@/pages/owner/JournalQualityDatasetRegistry";
import { OwnerScholarInvite } from "@/components/owner/OwnerScholarInvite";

export function OwnerOverview() {
  const currentUser = useCurrentUser();
  const [overview, setOverview] = useState<SystemOverviewReport | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { let active = true; datasetDebugger.inspectSystem().then(value => { if (active) setOverview(value); }).catch(reason => { if (active) setError(reason?.message || "Dataset status is unavailable."); }); return () => { active = false; }; }, []);
  const cards = overview ? [
    ["Environment", import.meta.env.DEV ? "Development" : "Production"], ["Active edition", overview.activeEdition || "None"],
    ["Dataset health", overview.health], ["Authors", overview.totalAuthorRecords.toLocaleString()],
    ["Thresholds", overview.totalThresholdRecords.toLocaleString()], ["Max-Log", overview.totalMaxLogRecords.toLocaleString()],
    ["FAQ", overview.faqDocumentCount.toLocaleString()], ["Sessions / links", `${overview.importSessionCount} / ${overview.authoritativeLinkCount}`],
    ["Orphan sessions", overview.orphanSessionCount.toLocaleString()], ["Last integrity", overview.lastIntegrityCheck || "Not checked"],
  ] : [];
  return <PageContainer><PageHeader title="Platform Overview" subtitle="Real locally available platform and dataset information only." action={<Badge className="gap-1"><ShieldCheck className="h-3 w-3" />Platform Owner</Badge>} /><SectionCard><p className="text-sm"><strong>Current owner:</strong> {currentUser.name}</p><p className="mt-1 text-xs text-muted-foreground">Authentication source: local prototype provider. Supabase authentication is not configured.</p></SectionCard>{error && <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800"><AlertTriangle className="mr-2 inline h-4 w-4" />{error}</div>}{overview ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{cards.map(([label, value]) => <SectionCard key={label} className="p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 break-words font-semibold">{value}</p></SectionCard>)}</div> : !error && <p className="text-sm text-muted-foreground">Reading local dataset status…</p>}{overview?.warnings.length ? <SectionCard><h2 className="font-semibold">System warnings</h2><ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">{overview.warnings.map(warning => <li key={warning}>{warning}</li>)}</ul></SectionCard> : null}</PageContainer>;
}

export function OwnerScholars() {
  const user = useCurrentUser();
  const { scholarProfile } = useScholarData();
  return <PageContainer><PageHeader title="Scholars" subtitle="Local prototype mode. No synthetic scholar accounts are generated." /><OwnerScholarInvite/><SectionCard><div className="overflow-auto"><table className="w-full text-sm"><thead className="text-left text-muted-foreground"><tr><th className="p-2">User ID</th><th className="p-2">Name</th><th className="p-2">Email</th><th className="p-2">Role</th><th className="p-2">Status</th></tr></thead><tbody><tr className="border-t"><td className="p-2 font-mono text-xs">{user.id}</td><td className="p-2">{scholarProfile.fullName || scholarProfile.name || user.name}</td><td className="p-2">{user.email || "Not configured"}</td><td className="p-2"><Badge variant="outline">{user.role}</Badge></td><td className="p-2">Local owner profile</td></tr></tbody></table></div></SectionCard></PageContainer>;
}

export type FeatureOverride = "inherit" | "enabled" | "disabled";
export interface PlanFeatureControl { feature: string; entitlement: boolean; accountOverride: FeatureOverride; platformRestricted: boolean; }
export function OwnerPlans() {
  const controls: PlanFeatureControl[] = ["Share Studio", "Download Studio", "Blog Studio", "Research Intelligence"].map(feature => ({ feature, entitlement: true, accountOverride: "inherit", platformRestricted: false }));
  return <PageContainer><PageHeader title="Plans & Features" subtitle="Typed feature-control architecture; billing and backend entitlement persistence are not implemented." /><SectionCard><p className="mb-4 text-sm text-muted-foreground">Plan entitlement + account override + platform restriction = effective access.</p><div className="space-y-2">{controls.map(control => <div key={control.feature} className="grid grid-cols-2 gap-2 rounded-lg border p-3 text-sm md:grid-cols-5"><strong>{control.feature}</strong><span>Entitled</span><span>Override: {control.accountOverride}</span><span>Restriction: none</span><Badge className="w-fit">Enabled</Badge></div>)}</div></SectionCard></PageContainer>;
}

export function OwnerDatasetRegistry() {
  const [params, setParams] = useSearchParams();
  const source = params.get("source") || "science-wide";
  return <div><div className="border-b bg-white px-4 py-4 md:px-6"><div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2"><Button variant={source === "science-wide" ? "default" : "outline"} onClick={() => setParams({ source: "science-wide" })}>Science-Wide</Button><Button variant={source === "journal-quality" ? "default" : "outline"} onClick={() => setParams({ source: "journal-quality" })}>Journal Quality</Button></div></div>{source === "journal-quality" ? <JournalQualityDatasetRegistry /> : <AdminDatasets />}</div>;
}

export function OwnerPublicationQuality() {
  const queues = ["Unresolved ISSNs", "Uncertain journal matches", "Source conflicts", "Manual journal matching", "Verified tags", "Dataset freshness"];
  return <PageContainer><PageHeader title="Publication Quality" subtitle="Owner-only journal-quality resolution and verification queues." /><div className="grid gap-3 md:grid-cols-2"><SectionCard><ShieldCheck className="h-6 w-6 text-violet-600" /><h2 className="mt-3 font-semibold">Journal Match Review</h2><p className="mt-1 text-sm text-muted-foreground">Approve, reject or defer title-only candidates and propagate an approved canonical link.</p><Button asChild className="mt-4"><Link to="/owner/publication-quality/journal-matches">Open match queue <ArrowRight className="ml-2 h-4 w-4" /></Link></Button></SectionCard><SectionCard><ShieldCheck className="h-6 w-6 text-violet-600" /><h2 className="mt-3 font-semibold">Web of Science Verification</h2><p className="mt-1 text-sm text-muted-foreground">Verify only coverage-only journals used by publications, and review official evidence.</p><Button asChild className="mt-4"><Link to="/owner/publication-quality/wos-verification">Open verification queue <ArrowRight className="ml-2 h-4 w-4" /></Link></Button></SectionCard></div><div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">{queues.map(queue => <SectionCard key={queue}><h2 className="font-semibold">{queue}</h2><p className="mt-1 text-sm text-muted-foreground">Use the canonical matching and verification queues; no classifications are inferred here.</p></SectionCard>)}</div></PageContainer>;
}

export function OwnerLogs() {
  return <PageContainer><PageHeader title="System Logs" subtitle="Local prototype logging boundaries." /><SectionCard><p className="text-sm text-muted-foreground">Dataset diagnostic and cleanup audit logs remain available in the owner-only Dataset Debugger. Server, authentication and moderation logs require the future backend.</p><Button asChild className="mt-4"><Link to="/owner/developer-tools/dataset-debugger">Open dataset logs</Link></Button></SectionCard></PageContainer>;
}

export function OwnerPlaceholder({ title, description }: { title: string; description: string }) {
  return <PageContainer><PageHeader title={title} subtitle={description} /><EmptyState title="Backend-ready architecture" description="This area intentionally contains no fabricated users, moderation events, billing records, or platform statistics. Connect the future authenticated backend here." /></PageContainer>;
}

export function OwnerDeveloperTools() {
  return <PageContainer><PageHeader title="Developer Tools" subtitle="Owner-only diagnostics and controlled maintenance tools." /><div className="grid gap-3 md:grid-cols-2"><SectionCard><Database className="h-6 w-6 text-blue-600" /><h2 className="mt-3 font-semibold">Dataset Debugger</h2><p className="mt-1 text-sm text-muted-foreground">Inspect schema, editions, component links, sessions, records, matching and controlled cleanup.</p><Button asChild className="mt-4"><Link to="/owner/developer-tools/dataset-debugger">Open Dataset Debugger <ArrowRight className="ml-2 h-4 w-4" /></Link></Button></SectionCard><SectionCard><h2 className="font-semibold">Sync Diagnostics</h2><p className="mt-1 text-sm text-muted-foreground">Inspect and reset development-only citation sync locks outside the scholar workspace.</p><Button asChild variant="outline" className="mt-4"><Link to="/owner/developer-tools/sync-diagnostics">Open Sync Diagnostics</Link></Button></SectionCard></div></PageContainer>;
}

export function OwnerSyncDiagnostics() {
  const resetScopusLock = () => { if (!window.confirm("Reset the local Scopus test lock? This is an owner-only development action.")) return; localStorage.removeItem("scholarivo_last_scopus_sync_at"); localStorage.removeItem("scholarivo_next_scopus_sync_available_at"); window.location.reload(); };
  return <PageContainer><PageHeader title="Sync Diagnostics" subtitle="Protected owner-only development controls for local citation sync state." /><SectionCard><h2 className="font-semibold">Scopus test lock</h2><p className="mt-1 text-sm text-muted-foreground">This clears only local Scopus sync timing keys. It does not modify publications, citations, snapshots, or IndexedDB.</p><Button variant="destructive" className="mt-4" onClick={resetScopusLock}>Reset Scopus Test Lock</Button></SectionCard></PageContainer>;
}
