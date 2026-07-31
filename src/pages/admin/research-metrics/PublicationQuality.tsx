import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageContainer, PageHeader, SectionCard } from "@/components/layout/PagePrimitives";
import { JournalDatasetFreshness } from "@/components/journal-quality/JournalDatasetFreshness";
import { useScholarData } from "@/context/ScholarDataContext";
import { derivePublicationQuality } from "@/lib/researchMetricsSelectors";
import { usePublicationQuality } from "@/components/journal-quality/usePublicationQuality";
import { QuartileBadge } from "@/components/publications/QuartileBadge";

function Group({ title, items }: { title: string; items: Array<[string, number]> }) {
  return <SectionCard><h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{title}</h2><div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{items.map(([label, value]) => <div key={label} className="rounded-lg border bg-muted/30 p-3"><div className="flex justify-between gap-2">{/^Q[1-4]$/.test(label) ? <QuartileBadge quartile={label} /> : <p className="text-sm font-medium">{label}</p>}<Badge variant="outline">Derived</Badge></div><p className="mt-2 text-2xl font-bold">{value.toLocaleString()}</p><p className="mt-1 text-xs text-muted-foreground">Verified publication and journal records</p></div>)}</div></SectionCard>;
}

export function PublicationQuality() {
  const { publications } = useScholarData(); const resolutions = usePublicationQuality(publications); const q = derivePublicationQuality(publications, resolutions);
  return <PageContainer><PageHeader title="Publication Quality" subtitle="Read-only indicators derived from published records and their verified journal tags." /><div className="rounded-lg border bg-muted/40 p-3"><JournalDatasetFreshness detailed /></div><Group title="Database Coverage" items={[["Scopus Publications", q.scopus], ["Web of Science Publications", q.wos], ["SCIE Publications", q.scie], ["SSCI Publications", q.ssci], ["ESCI Publications", q.esci], ["AHCI Publications", q.ahci]]} /><Group title="SJR Quality" items={[["Q1", q.q1], ["Q2", q.q2], ["Q3", q.q3], ["Q4", q.q4], ["Unranked / Unresolved", q.unranked]]} /><Group title="ABDC Quality" items={[["ABDC A*", q.abdcAStar], ["ABDC A", q.abdcA], ["ABDC B", q.abdcB], ["ABDC C", q.abdcC]]} /><Group title="ABS Academic Journal Guide" items={[["ABS 4*", q.abs4Star], ["ABS 4", q.abs4], ["ABS 3", q.abs3], ["ABS 2", q.abs2], ["ABS 1", q.abs1]]} /><Group title="Other Portfolio Quality" items={[["Peer-reviewed", q.peerReviewed], ["Open Access", q.openAccess], ["Gold OA", q.goldOA], ["Green OA", q.greenOA], ["Unresolved Journal Matches", q.unresolved]]} /><div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link to="/admin/publications?quality=verified">View matching publications</Link></Button><Button asChild variant="outline"><Link to="/admin/publications?quality=unresolved">View unresolved journals</Link></Button><Button asChild variant="outline"><Link to="/admin/publications?view=data-sources">Data source details</Link></Button></div></PageContainer>;
}
