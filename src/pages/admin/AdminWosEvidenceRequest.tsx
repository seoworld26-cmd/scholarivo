import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PageContainer, PageHeader, SectionCard } from "@/components/layout/PagePrimitives";
import { useCurrentUser } from "@/context/CurrentUserContext";
import { useScholarData } from "@/context/ScholarDataContext";
import { listWosEvidence, resolveWosBadges, submitWosEvidence, type WosBadgeResolution, type WosEvidence, type WosIndex } from "@/lib/wosVerification";

const indexes: WosIndex[] = ["SCIE", "SSCI", "ESCI", "AHCI"];

export function AdminWosEvidenceRequest() {
  const { publications } = useScholarData();
  const user = useCurrentUser();
  const [publicationId, setPublicationId] = useState("");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [claimed, setClaimed] = useState<WosIndex[]>([]);
  const [attachment, setAttachment] = useState<File | null>(null);
  const [resolutions, setResolutions] = useState<Map<string | number, WosBadgeResolution>>(new Map());
  const [requests, setRequests] = useState<WosEvidence[]>([]);
  useEffect(() => { resolveWosBadges(publications).then(setResolutions); listWosEvidence().then(values => setRequests(values.filter(item => item.submittedBy === user.id))); }, [publications, user.id]);
  const eligible = useMemo(() => publications.filter(pub => { const value = resolutions.get(pub.id); return value?.coverage && !value.indexes.length && value.canonicalJournalId; }), [publications, resolutions]);
  const selected = publications.find(pub => String(pub.id) === publicationId);
  const submit = async () => {
    if (!selected) return toast.error("Select a publication.");
    const resolution = resolutions.get(selected.id);
    if (!resolution?.canonicalJournalId) return toast.error("This publication has no exact canonical WoS journal match.");
    if (!reference.trim() || !claimed.length) return toast.error("Official reference and claimed index are required.");
    const item = await submitWosEvidence({ canonicalJournalId: resolution.canonicalJournalId, journalTitle: selected.journal || selected.source || "Unknown journal", issn: selected.issn, eissn: selected.eissn, publicationIds: [selected.id], officialReference: reference.trim(), claimedIndexes: claimed, notes, attachment: attachment || undefined, attachmentName: attachment?.name, submittedBy: user.id });
    setRequests(current => [...current, item]); setReference(""); setNotes(""); setClaimed([]); setAttachment(null); toast.success("Evidence submitted for owner review. No public classification was changed.");
  };
  return <PageContainer><PageHeader title="Request Web of Science Verification" subtitle="Submit official evidence for owner review. Scholar submissions never assign public index badges directly." />
    <SectionCard className="space-y-4"><div><Label>Coverage-only publication</Label><select className="mt-1 w-full rounded-md border bg-white px-3 py-2 text-sm" value={publicationId} onChange={event => setPublicationId(event.target.value)}><option value="">Select a publication</option>{eligible.map(pub => <option key={pub.id} value={String(pub.id)}>{pub.title} — {pub.journal || pub.source}</option>)}</select></div><div><Label>Official Clarivate/MJL reference</Label><Input value={reference} onChange={event => setReference(event.target.value)} placeholder="Official URL or page reference" /></div><div><Label>Index shown by the evidence</Label><div className="mt-2 flex flex-wrap gap-3">{indexes.map(index => <label key={index} className="flex items-center gap-1 text-sm"><input type="checkbox" checked={claimed.includes(index)} onChange={() => setClaimed(current => current.includes(index) ? current.filter(value => value !== index) : [...current, index])} />{index}</label>)}</div></div><div><Label>Evidence screenshot (optional)</Label><Input type="file" accept="image/*,.pdf" onChange={event => setAttachment(event.target.files?.[0] || null)} /></div><div><Label>Notes</Label><Textarea value={notes} onChange={event => setNotes(event.target.value)} /></div><Button onClick={submit}>Submit for owner review</Button></SectionCard>
    <SectionCard><h2 className="font-semibold">My submissions</h2><div className="mt-3 space-y-2">{requests.map(item => <div key={item.id} className="rounded-lg border p-3 text-sm"><strong>{item.journalTitle}</strong><p className="text-xs text-muted-foreground">{item.claimedIndexes.join(", ")} · {item.status.replaceAll("_", " ")} · {new Date(item.submittedAt).toLocaleString()}</p>{item.decisionNotes && <p className="mt-1 text-xs">Owner note: {item.decisionNotes}</p>}</div>)}{!requests.length && <p className="text-sm text-muted-foreground">No evidence submitted.</p>}</div></SectionCard>
  </PageContainer>;
}
