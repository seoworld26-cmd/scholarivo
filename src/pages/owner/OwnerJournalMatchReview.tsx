import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageContainer, PageHeader, SectionCard } from "@/components/layout/PagePrimitives";
import { useCurrentUser } from "@/context/CurrentUserContext";
import { useScholarData } from "@/context/ScholarDataContext";
import { getJournalMatchReviewData, reviewJournalMatch } from "@/lib/journalQualityResolver";
import { QuartileBadge } from "@/components/publications/QuartileBadge";
import { Input } from "@/components/ui/input";
import { backfillScholarPublicationQuality, diagnoseScholarPublicationQuality, listUnresolvedPublicationQuality, publishVerifiedBrowserJournalRegistry, type PublicationQualityDiagnostic, type UnresolvedPublicationQualityItem } from "@/lib/publicationQualityBackfillRepository";

export function OwnerJournalMatchReview() {
  const user = useCurrentUser();
  const { publications, setPublications } = useScholarData();
  const [items, setItems] = useState<any[]>([]);
  const [busy, setBusy] = useState("");
  const [enrichment, setEnrichment] = useState<any[]>([]);
  const [diagnosticScholarId, setDiagnosticScholarId] = useState("");
  const [diagnostics, setDiagnostics] = useState<PublicationQualityDiagnostic[]>([]);
  const [canonicalQueue, setCanonicalQueue] = useState<UnresolvedPublicationQualityItem[]>([]);
  const refresh = () => getJournalMatchReviewData(publications).then(setItems).catch(error => toast.error(error.message));
  useEffect(() => { void refresh(); }, [publications]);
  useEffect(() => { void listUnresolvedPublicationQuality().then(setCanonicalQueue).catch(() => setCanonicalQueue([])); }, []);
  const pending = useMemo(() => items.filter(item => !item.reviewStatus || ["pending", "deferred"].includes(item.reviewStatus)), [items]);
  const metadataAudit = useMemo(() => publications.map(publication => ({
    id: publication.id, title: publication.title, doi: Boolean(publication.doi), journal: Boolean(publication.journal || publication.sourceTitle),
    issn: Boolean(publication.issn || publication.printIssn), eissn: Boolean(publication.eissn || publication.onlineIssn),
    canonical: Boolean(publication.canonicalJournalId), candidates: items.some(item => item.publicationId === publication.id),
  })), [publications, items]);

  const act = async (item: any, action: "approve" | "reject" | "defer") => {
    setBusy(item.id);
    try {
      const result = await reviewJournalMatch(item, action, publications, user.name);
      if (action === "approve" && result.canonicalJournalId) {
        setPublications(current => current.map(publication => result.publicationIds.includes(publication.id) ? { ...publication, canonicalJournalId: result.canonicalJournalId, journalMatchStatus: "verified", journalMatchVerifiedAt: new Date().toISOString() } : publication));
      }
      await refresh(); toast.success(action === "approve" ? `Canonical match approved for ${result.publicationIds.length} publication(s).` : `Candidate ${action === "reject" ? "rejected" : "deferred"}.`);
    } catch (error) { toast.error((error as Error).message); } finally { setBusy(""); }
  };

  const prepareEnrichment = async (unresolvedOnly: boolean) => {
    const candidates = publications.filter(publication => publication.doi && !(publication.issn || publication.eissn || publication.printIssn || publication.onlineIssn) && (!unresolvedOnly || !publication.canonicalJournalId));
    if (!candidates.length) { toast.info("No DOI-backed publications in this scope are missing journal identifiers."); return; }
    setBusy("enrichment");
    try {
      const proposals = (await Promise.all(candidates.map(async publication => {
        const doi = String(publication.doi).replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "").trim();
        const response = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`);
        if (!response.ok) return null;
        const work = (await response.json()).message || {};
        const typed = Array.isArray(work["issn-type"]) ? work["issn-type"] : [];
        const printIssn = typed.find((item: any) => item.type === "print")?.value;
        const electronicIssn = typed.find((item: any) => item.type === "electronic")?.value;
        return { publicationId: publication.id, publicationTitle: publication.title, currentJournal: publication.journal || publication.sourceTitle || "", proposedJournal: work["container-title"]?.[0] || "", issns: work.ISSN || [], printIssn, electronicIssn, publisher: work.publisher || "", type: work.type || "", doi: work.DOI || doi, retrievedAt: new Date().toISOString() };
      }))).filter(Boolean);
      setEnrichment(proposals); toast.success(`Prepared ${proposals.length} Crossref metadata proposal(s) for owner review.`);
    } catch (error) { toast.error((error as Error).message); } finally { setBusy(""); }
  };

  const approveEnrichment = (proposal: any) => {
    setPublications(current => current.map(publication => publication.id === proposal.publicationId ? { ...publication, journal: publication.journal || proposal.proposedJournal, issn: publication.issn || proposal.printIssn, eissn: publication.eissn || proposal.electronicIssn, crossrefIssns: proposal.issns, publisher: publication.publisher || proposal.publisher, journalMetadataSource: "Crossref REST API", journalMetadataRetrievedAt: proposal.retrievedAt } : publication));
    setEnrichment(current => current.filter(item => item.publicationId !== proposal.publicationId));
    toast.success("Approved missing journal metadata. Existing owner metadata was preserved.");
  };

  const loadCanonicalDiagnostics = async () => {
    if (!/^[0-9a-f-]{36}$/i.test(diagnosticScholarId)) { toast.error("Enter a valid canonical scholar UUID."); return; }
    setBusy("canonical-diagnostic");
    try { setDiagnostics(await diagnoseScholarPublicationQuality(diagnosticScholarId)); }
    catch (error) { toast.error((error as Error).message); } finally { setBusy(""); }
  };

  const runCanonicalBackfill = async () => {
    if (!/^[0-9a-f-]{36}$/i.test(diagnosticScholarId)) { toast.error("Enter a valid canonical scholar UUID."); return; }
    if (!window.confirm("Publish the verified local journal registry and re-enrich this scholar's publications? Citations, visibility and sync history will remain unchanged.")) return;
    setBusy("canonical-backfill");
    try {
      const registry = await publishVerifiedBrowserJournalRegistry();
      const result = await backfillScholarPublicationQuality(diagnosticScholarId);
      setDiagnostics(await diagnoseScholarPublicationQuality(diagnosticScholarId));
      setCanonicalQueue(await listUnresolvedPublicationQuality());
      toast.success(`Published ${registry.imported} verified journals; matched ${result.matched}, unmatched ${result.unmatched}.`);
    } catch (error) { toast.error((error as Error).message); } finally { setBusy(""); }
  };

  return <PageContainer><PageHeader title="Journal Match Review" subtitle="Owner approval queue for title-only journal candidates. Exact identifier matches do not require review." action={<Badge variant="outline">{pending.length} pending</Badge>} />
    {canonicalQueue.length > 0 && <SectionCard><div className="flex items-center justify-between gap-3"><div><h2 className="font-semibold">Canonical unresolved queue</h2><p className="text-sm text-muted-foreground">Automatic enrichment could not verify these records. No quality was fabricated.</p></div><Badge variant="outline">{canonicalQueue.length}</Badge></div><div className="mt-3 space-y-2">{canonicalQueue.map(item => <div key={item.publication_record_id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-xs"><div><p className="font-semibold">{item.publication_title}</p><p>{item.scholar_name} · {item.publication_type || "Other"} · {item.stored_source || "source missing"}</p><p className="text-muted-foreground">{item.reason}</p></div><Button size="sm" variant="outline" onClick={() => setDiagnosticScholarId(item.scholar_id)}>Inspect scholar</Button></div>)}</div></SectionCard>}
    <SectionCard><div className="flex flex-wrap items-end gap-2"><label className="min-w-[280px] flex-1 text-sm"><span className="font-semibold">Canonical scholar ID</span><Input className="mt-1" value={diagnosticScholarId} onChange={event => setDiagnosticScholarId(event.target.value.trim())} placeholder="Scholar UUID" /></label><Button variant="outline" disabled={busy !== ""} onClick={loadCanonicalDiagnostics}>Load Quality Diagnostic</Button><Button disabled={busy !== ""} onClick={runCanonicalBackfill}>Publish Registry & Backfill</Button></div><p className="mt-2 text-xs text-muted-foreground">Platform-owner only. This does not invoke ScholarSync or alter citations, visibility, publication status, cooldowns or sync timestamps.</p>{diagnostics.length > 0 && <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[1000px] text-left text-xs"><thead><tr className="border-b">{["Publication","Stored source","Normalized source","Matched journal","Method","Year","SJR year","Scopus","Quartile","Status / reason"].map(label => <th key={label} className="p-2">{label}</th>)}</tr></thead><tbody>{diagnostics.map(item => <tr key={item.publication_record_id} className="border-b align-top"><td className="p-2 font-medium">{item.publication_title}</td><td className="p-2">{item.stored_source || "—"}</td><td className="p-2">{item.normalized_source || "—"}</td><td className="p-2">{item.matched_journal || "—"}</td><td className="p-2">{item.match_method || "—"}</td><td className="p-2">{item.publication_year || "—"}</td><td className="p-2">{item.sjr_year_used || "—"}</td><td className="p-2">{item.scopus_indexed == null ? "—" : item.scopus_indexed ? "Yes" : "No"}</td><td className="p-2">{item.quartile || "—"}</td><td className="p-2"><span className="font-semibold">{item.status}</span><br/>{item.reason}</td></tr>)}</tbody></table></div>}</SectionCard>
    <SectionCard><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Metadata completeness</h2><p className="text-sm text-muted-foreground">Crossref assists DOI-backed records only; every proposal requires owner approval and is never a ranking source.</p></div><div className="flex gap-2"><Button disabled={busy === "enrichment"} variant="outline" onClick={() => prepareEnrichment(true)}>Enrich Unresolved</Button><Button disabled={busy === "enrichment"} variant="outline" onClick={() => prepareEnrichment(false)}>Enrich All Missing</Button></div></div><div className="mt-3 grid gap-2 text-xs sm:grid-cols-3 lg:grid-cols-6"><span>DOI: {metadataAudit.filter(item => item.doi).length}/{metadataAudit.length}</span><span>Journal: {metadataAudit.filter(item => item.journal).length}/{metadataAudit.length}</span><span>ISSN: {metadataAudit.filter(item => item.issn).length}/{metadataAudit.length}</span><span>eISSN: {metadataAudit.filter(item => item.eissn).length}/{metadataAudit.length}</span><span>Canonical: {metadataAudit.filter(item => item.canonical).length}/{metadataAudit.length}</span><span>Candidates: {metadataAudit.filter(item => item.candidates).length}</span></div>{enrichment.length > 0 && <div className="mt-4 space-y-2">{enrichment.map(proposal => <div key={proposal.publicationId} className="rounded-lg border p-3 text-xs"><p className="font-semibold">{proposal.publicationTitle}</p><p>Current journal: {proposal.currentJournal || "missing"}</p><p>Crossref proposal: {proposal.proposedJournal || "missing"} · ISSNs {proposal.issns.join(", ") || "missing"} · {proposal.publisher || "publisher missing"}</p><div className="mt-2 flex gap-2"><Button size="sm" onClick={() => approveEnrichment(proposal)}>Approve Missing Values</Button><Button size="sm" variant="ghost" onClick={() => setEnrichment(current => current.filter(item => item.publicationId !== proposal.publicationId))}>Dismiss</Button></div></div>)}</div>}</SectionCard>
    {pending.length === 0 ? <SectionCard><p className="text-sm text-muted-foreground">No title-only candidates are awaiting owner review.</p></SectionCard> : pending.map(item => <SectionCard key={item.id}><div className="grid gap-3 lg:grid-cols-2"><div><p className="text-xs text-muted-foreground">Publication</p><h2 className="font-semibold">{item.publication?.title || `Publication ${item.publicationId}`}</h2><p className="mt-1 text-sm">{item.publication?.journal || item.publication?.sourceTitle || "Journal title missing"}</p><p className="mt-1 text-xs text-muted-foreground">ISSN {item.publication?.issn || "—"} · eISSN {item.publication?.eissn || "—"} · {item.publication?.publisher || "Publisher missing"}</p></div><div><p className="text-xs text-muted-foreground">Dataset candidate</p><h3 className="font-semibold">{item.record?.title || "Record unavailable"}</h3><p className="mt-1 text-xs text-muted-foreground">{item.record?.issns?.join(", ") || "No identifiers"} · {item.record?.publisher || "Publisher missing"}</p><div className="mt-1 flex flex-wrap items-center gap-1 text-xs"><span>{item.edition?.datasetName || item.sourceType} · Edition {item.edition?.editionYear || "—"} · Proposed</span>{item.abdcRank ? <span>ABDC {item.abdcRank}</span> : item.record?.quartile ? <QuartileBadge quartile={item.record.quartile} /> : <span>{item.sourceType}</span>}</div></div></div><div className="mt-3 rounded-md bg-muted/40 p-2 text-xs">Reason: {item.matchingMethod || "normalized_title"} · Confidence: title candidate · Conflicts: {item.conflicts || "none recorded"}</div><div className="mt-3 flex flex-wrap gap-2"><Button disabled={busy === item.id} onClick={() => act(item, "approve")}>Approve Match</Button><Button disabled={busy === item.id} variant="destructive" onClick={() => act(item, "reject")}>Reject Match</Button><Button disabled={busy === item.id} variant="outline" onClick={() => act(item, "defer")}>Defer</Button><Button asChild variant="outline"><Link to="/admin/publications">Edit Publication Identifiers</Link></Button><Button disabled title="The proposed record is already attached to this existing canonical journal" variant="outline">Link to Existing Canonical Journal</Button><Button disabled title="Creation is available only when no dataset-backed canonical candidate exists" variant="outline">Create Canonical Journal</Button></div></SectionCard>)}
  </PageContainer>;
}
