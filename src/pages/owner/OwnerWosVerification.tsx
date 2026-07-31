import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ExternalLink, RefreshCw, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PageContainer, PageHeader, SectionCard } from "@/components/layout/PagePrimitives";
import { useCurrentUser } from "@/context/CurrentUserContext";
import { useScholarData } from "@/context/ScholarDataContext";
import { buildWosVerificationQueue, getMjlSearchUrl, saveWosMjlAudit, submitWosEvidence, updateWosEvidence, type WosEvidence, type WosIndex, type WosQueueItem } from "@/lib/wosVerification";

const indexes: WosIndex[] = ["SCIE", "SSCI", "ESCI", "AHCI"];
const cleanIssn = (value: string) => value.toUpperCase().replace(/[^0-9X]/g, "");

export function OwnerWosVerification() {
  const { publications } = useScholarData();
  const user = useCurrentUser();
  const [items, setItems] = useState<WosQueueItem[]>([]);
  const [summary, setSummary] = useState<Record<string, number | string>>({});
  const [selected, setSelected] = useState<WosQueueItem | null>(null);
  const [evidence, setEvidence] = useState<WosEvidence | null>(null);
  const [reference, setReference] = useState("");
  const [identity, setIdentity] = useState("");
  const [selectedIndexes, setSelectedIndexes] = useState<WosIndex[]>([]);
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(true);
  const [assistantEnabled, setAssistantEnabled] = useState(() => localStorage.getItem("scholarivo_mjl_assistant_enabled") === "true");

  const refresh = useCallback(async () => {
    setLoading(true);
    try { const result = await buildWosVerificationQueue(publications); setItems(result.items); setSummary(result.summary); }
    catch (error) { toast.error((error as Error).message); }
    finally { setLoading(false); }
  }, [publications]);
  useEffect(() => { void refresh(); }, [refresh]);

  const pending = useMemo(() => items.flatMap(item => item.evidence.filter(entry => entry.status === "pending_owner_review").map(entry => ({ item, entry }))), [items]);
  const openVerification = (item: WosQueueItem, entry?: WosEvidence) => {
    setSelected(item); setEvidence(entry || null); setReference(entry?.officialReference || ""); setIdentity(entry?.issn || entry?.eissn || item.issn || item.eissn || ""); setSelectedIndexes(entry?.claimedIndexes || []); setNotes(entry?.notes || "");
  };
  const setIndex = (index: WosIndex) => setSelectedIndexes(current => current.includes(index) ? current.filter(value => value !== index) : [...current, index]);
  const verify = async () => {
    if (!selected) return;
    const expected = [selected.issn, selected.eissn].filter(Boolean).map(value => cleanIssn(value!));
    if (!reference.trim()) return toast.error("An official MJL reference is required.");
    if (!expected.includes(cleanIssn(identity))) return toast.error(`ISSN identity does not match ${expected.join(" or ")}.`);
    if (!selectedIndexes.length) return toast.error("Select at least one index confirmed by the official result.");
    try {
      await saveWosMjlAudit({ canonicalJournalId: selected.canonicalJournalId!, journalTitle: selected.journalTitle, issn: selected.issn, eissn: selected.eissn, indexes: selectedIndexes, sourceReference: reference.trim(), sourcePageReference: reference.trim(), verifiedBy: user.id, evidenceId: evidence?.id });
      if (evidence) await updateWosEvidence({ ...evidence, status: "approved", reviewedBy: user.id, reviewedAt: new Date().toISOString(), decisionNotes: notes });
      toast.success("Official verification saved."); setSelected(null); await refresh();
    } catch (error) { toast.error((error as Error).message); }
  };
  const decideEvidence = async (status: "rejected" | "clarification_requested") => {
    if (!evidence) return;
    await updateWosEvidence({ ...evidence, status, reviewedBy: user.id, reviewedAt: new Date().toISOString(), decisionNotes: notes });
    toast.success(status === "rejected" ? "Evidence rejected." : "Clarification requested."); setSelected(null); await refresh();
  };
  const mark = async (item: WosQueueItem, status: "not_found" | "deferred") => {
    const created = await submitWosEvidence({ canonicalJournalId: item.canonicalJournalId!, journalTitle: item.journalTitle, issn: item.issn, eissn: item.eissn, publicationIds: publications.filter(pub => [pub.issn, pub.eissn].some(value => cleanIssn(String(value || "")) === cleanIssn(item.issn || item.eissn || ""))).map(pub => pub.id), officialReference: "", claimedIndexes: [], notes: status === "not_found" ? "Owner did not find a matching official MJL result." : "Owner deferred verification.", submittedBy: user.id });
    await updateWosEvidence({ ...created, status, reviewedBy: user.id, reviewedAt: new Date().toISOString() }); await refresh();
  };

  return <PageContainer className="max-w-[1500px]"><PageHeader title="WoS Verification Queue" subtitle="A bounded owner queue for journals used by Scholarivo publications. No bulk MJL crawling or manual classification of the full title list." action={<Button variant="outline" onClick={refresh} disabled={loading}><RefreshCw className="mr-2 h-4 w-4" />Refresh</Button>} />
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{Object.entries(summary).map(([label, value]) => <SectionCard key={label} className="p-4"><p className="text-xs capitalize text-muted-foreground">{label.replace(/([A-Z])/g, " $1")}</p><p className="mt-1 font-semibold">{typeof value === "number" ? value.toLocaleString() : value}</p></SectionCard>)}</div>
    <SectionCard><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">MJL verification assistant</h2><p className="text-xs text-muted-foreground">User-assisted only. Opens the official site; no crawler or unattended extraction is implemented.</p></div><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={assistantEnabled} onChange={event => { setAssistantEnabled(event.target.checked); localStorage.setItem("scholarivo_mjl_assistant_enabled", String(event.target.checked)); }} />Enable helper status</label></div></SectionCard>
    {pending.length > 0 && <SectionCard><h2 className="font-semibold">Pending scholar evidence ({pending.length})</h2><div className="mt-3 space-y-2">{pending.map(({ item, entry }) => <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"><span>{item.journalTitle} · {entry.submittedBy}</span><Button size="sm" onClick={() => openVerification(item, entry)}>Review evidence</Button></div>)}</div></SectionCard>}
    <SectionCard><div className="overflow-auto"><table className="w-full min-w-[1300px] text-sm">
      <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="p-2">Journal</th><th className="p-2">ISSN</th><th className="p-2">eISSN</th><th className="p-2">Publications</th><th className="p-2">Scholars</th><th className="p-2">Baseline coverage</th><th className="p-2">Specific index</th><th className="p-2">Verification source</th><th className="p-2">Match</th><th className="p-2">Last checked</th><th className="p-2">Actions</th></tr></thead>
      <tbody>{items.map(item => <tr key={item.canonicalJournalId} className="border-b align-top"><td className="p-2 font-medium">{item.journalTitle}</td><td className="p-2 font-mono text-xs">{item.issn || "—"}</td><td className="p-2 font-mono text-xs">{item.eissn || "—"}</td><td className="p-2">{item.publicationCount}</td><td className="p-2">{item.scholarCount}</td><td className="p-2"><Badge variant="outline">WoS covered</Badge></td><td className="p-2">Unresolved</td><td className="p-2 text-xs">{item.source || "WoS baseline"}</td><td className="p-2">{item.matchMethod}</td><td className="p-2 text-xs">{item.lastChecked ? new Date(item.lastChecked).toLocaleString() : "Never"}</td><td className="p-2"><div className="flex flex-wrap gap-1"><Button size="sm" variant="outline" onClick={() => window.open(getMjlSearchUrl(item.issn, item.eissn), "_blank", "noopener,noreferrer")}><ExternalLink className="mr-1 h-3 w-3" />Verify on Master Journal List</Button><Button asChild size="sm" variant="outline"><Link to="/admin/publications/wos-verification-request">Submit Evidence</Link></Button><Button size="sm" onClick={() => openVerification(item)}><ShieldCheck className="mr-1 h-3 w-3" />Assign after Verification</Button><Button size="sm" variant="ghost" onClick={() => mark(item, "not_found")}>Mark Not Found</Button><Button size="sm" variant="ghost" onClick={() => mark(item, "deferred")}>Defer</Button></div></td></tr>)}</tbody>
    </table>{!loading && !items.length && <p className="p-6 text-center text-sm text-muted-foreground">No coverage-only journals currently require specific-index verification.</p>}</div></SectionCard>
    <Dialog open={!!selected} onOpenChange={open => !open && setSelected(null)}><DialogContent className="max-w-xl"><DialogHeader><DialogTitle>{evidence ? "Review submitted evidence" : "Assign after official verification"}</DialogTitle></DialogHeader>{selected && <div className="space-y-4"><div className="rounded-lg bg-slate-50 p-3 text-sm"><strong>{selected.journalTitle}</strong><p className="font-mono text-xs">ISSN {selected.issn || "—"} · eISSN {selected.eissn || "—"}</p></div><div><Label>Official MJL reference</Label><Input value={reference} onChange={event => setReference(event.target.value)} placeholder="Official result URL or stable page reference" /></div><div><Label>Identifier confirmed on official result</Label><Input value={identity} onChange={event => setIdentity(event.target.value)} placeholder="ISSN or eISSN" /></div><div><Label>Confirmed indexes</Label><div className="mt-2 flex gap-3">{indexes.map(index => <label key={index} className="flex items-center gap-1 text-sm"><input type="checkbox" checked={selectedIndexes.includes(index)} onChange={() => setIndex(index)} />{index}</label>)}</div></div><div><Label>Owner notes</Label><Textarea value={notes} onChange={event => setNotes(event.target.value)} /></div><div className="flex flex-wrap justify-end gap-2">{evidence && <><Button variant="outline" onClick={() => decideEvidence("clarification_requested")}>Request clarification</Button><Button variant="destructive" onClick={() => decideEvidence("rejected")}>Reject</Button></>}<Button onClick={verify}>Confirm verified classification</Button></div></div>}</DialogContent></Dialog>
  </PageContainer>;
}
