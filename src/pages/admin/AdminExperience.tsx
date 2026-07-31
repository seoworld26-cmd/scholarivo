import { useMemo, useState } from "react";
import { AlertTriangle, Briefcase, Check, Edit, Plus, Save, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, PageContainer, PageHeader } from "@/components/layout/PagePrimitives";
import { useScholarData } from "@/context/ScholarDataContext";
import {
  appendExperienceAudit, normalizedExperienceIdentity, readPendingExperienceCandidates,
  savePendingExperienceCandidates, type PendingExperienceCandidate,
} from "@/lib/cvParsingService";

type ExperienceRecord = Record<string, any>;

function emptyExperience(): ExperienceRecord {
  return { id: Date.now(), position: "", organisation: "", country: "", startDate: "", endDate: null, currentlyWorking: false, responsibilities: "", achievements: "", employmentType: "", displayOrder: 999, source: "manual", reviewStatus: "approved" };
}

function isValidExperience(record: ExperienceRecord): boolean {
  return !!String(record.position || "").trim() && !!String(record.organisation || "").trim() && !!String(record.startDate || "").trim();
}

function canonicalExperience(record: ExperienceRecord): ExperienceRecord {
  return {
    ...record,
    position: record.position || record.role || "",
    organisation: record.organisation || record.company || "",
    country: record.country || record.location || "",
    startDate: record.startDate || record.start || "",
    endDate: record.endDate ?? (record.end === "Present" ? null : record.end ?? null),
    currentlyWorking: record.currentlyWorking || record.end === "Present",
    responsibilities: record.responsibilities || record.description || "",
  };
}

export function AdminExperience() {
  const { experience, setExperience } = useScholarData();
  const [pending, setPending] = useState<PendingExperienceCandidate[]>(readPendingExperienceCandidates);
  const [editRecord, setEditRecord] = useState<ExperienceRecord | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [editingCandidate, setEditingCandidate] = useState<PendingExperienceCandidate | null>(null);
  const approved = useMemo(() => experience.map(canonicalExperience).filter(isValidExperience), [experience]);
  const invalid = useMemo(() => experience.filter(record => !isValidExperience(canonicalExperience(record))), [experience]);
  const pendingReview = pending.filter(candidate => candidate.reviewStatus === "pending");

  const persistPending = (next: PendingExperienceCandidate[]) => { setPending(next); savePendingExperienceCandidates(next); };
  const duplicateFor = (candidate: PendingExperienceCandidate) => approved.find(record => normalizedExperienceIdentity(record) === normalizedExperienceIdentity(candidate));
  const approveCandidate = (candidate: PendingExperienceCandidate, edited = false) => {
    const duplicate = duplicateFor(candidate);
    if (duplicate && !window.confirm(`A possible duplicate already exists: ${duplicate.position} at ${duplicate.organisation}. Approve anyway?`)) return;
    const approvedRecord = {
      id: Date.now(), position: candidate.jobTitle, organisation: candidate.organisation, country: candidate.location,
      startDate: candidate.startDate, endDate: candidate.endDate, currentlyWorking: candidate.isCurrent,
      responsibilities: candidate.description, achievements: "", employmentType: "", displayOrder: experience.length,
      source: "cv", sourceCvId: candidate.sourceCvId, reviewStatus: edited ? "edited_and_approved" : "approved",
    };
    setExperience([...experience, approvedRecord]);
    persistPending(pending.map(item => item.id === candidate.id ? { ...item, reviewStatus: edited ? "edited_and_approved" : "approved", reviewedAt: new Date().toISOString() } : item));
    appendExperienceAudit(edited ? "edited_and_approved" : "approved", candidate.id, `${candidate.jobTitle} at ${candidate.organisation}`);
    setEditingCandidate(null);
    toast.success("Experience approved.");
  };
  const rejectCandidate = (candidate: PendingExperienceCandidate) => {
    persistPending(pending.map(item => item.id === candidate.id ? { ...item, reviewStatus: "rejected", reviewedAt: new Date().toISOString() } : item));
    appendExperienceAudit("rejected", candidate.id, `${candidate.jobTitle} at ${candidate.organisation}`);
    toast.success("Candidate rejected and excluded from the public profile.");
  };
  const saveRecord = () => {
    if (!editRecord) return;
    if (!isValidExperience(editRecord)) return toast.error("Job title, organisation, and start date are required.");
    if (!editRecord.currentlyWorking && editRecord.endDate && editRecord.endDate < editRecord.startDate) return toast.error("End date cannot precede start date.");
    const next = editRecord.currentlyWorking ? { ...editRecord, endDate: null } : editRecord;
    setExperience(isNew ? [...experience, next] : experience.map(record => record.id === next.id ? next : record));
    appendExperienceAudit(isNew ? "manual_created" : "record_repaired", String(next.id), `${next.position} at ${next.organisation}`);
    setEditRecord(null);
    toast.success(isNew ? "Experience added." : "Experience updated.");
  };

  return <PageContainer className="max-w-5xl"><PageHeader title="Experience" subtitle="Review CV-extracted candidates before publishing them, and manage approved career records." action={<Button onClick={() => { setIsNew(true); setEditRecord(emptyExperience()); }}><Plus className="mr-2 h-4 w-4" />Add Experience</Button>} />
    <Tabs defaultValue={pendingReview.length ? "pending" : "approved"}><TabsList><TabsTrigger value="pending">Pending CV Review ({pendingReview.length})</TabsTrigger><TabsTrigger value="approved">Approved Experience ({approved.length})</TabsTrigger></TabsList>
      <TabsContent value="pending" className="mt-4 space-y-3">{pendingReview.length === 0 ? <EmptyState title="No pending CV records" description="Upload a CV from Profile & Bio. Extracted records appear here only when the parser finds genuine candidates." /> : pendingReview.map(candidate => { const duplicate = duplicateFor(candidate); return <div key={candidate.id} className="rounded-xl border bg-card p-5"><div className="flex flex-col justify-between gap-3 sm:flex-row"><div><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{candidate.jobTitle}</h3><Badge variant="outline">{Math.round(candidate.confidence * 100)}% confidence</Badge>{duplicate && <Badge variant="destructive">Possible duplicate</Badge>}</div><p className="text-sm text-muted-foreground">{candidate.organisation}{candidate.location ? ` · ${candidate.location}` : ""}</p><p className="mt-1 text-xs text-muted-foreground">{candidate.startDate || "Unknown start"} – {candidate.isCurrent ? "Present" : candidate.endDate || "Unknown end"} · Source: {candidate.sourceFilename}</p>{candidate.description && <p className="mt-3 text-sm">{candidate.description}</p>}{candidate.parseWarnings.length > 0 && <p className="mt-2 text-xs text-amber-700"><AlertTriangle className="mr-1 inline h-3 w-3" />{candidate.parseWarnings.join(" ")}</p>}</div><div className="flex shrink-0 flex-wrap gap-2"><Button size="sm" onClick={() => approveCandidate(candidate)}><Check className="mr-1 h-3 w-3" />Approve</Button><Button size="sm" variant="outline" onClick={() => setEditingCandidate({ ...candidate })}><Edit className="mr-1 h-3 w-3" />Edit & Approve</Button><Button size="sm" variant="ghost" className="text-destructive" onClick={() => rejectCandidate(candidate)}><X className="mr-1 h-3 w-3" />Reject</Button></div></div></div>; })}</TabsContent>
      <TabsContent value="approved" className="mt-4 space-y-3">{invalid.length > 0 && <div className="rounded-xl border border-amber-300 bg-amber-50 p-4"><h2 className="font-semibold text-amber-900">Invalid stored records ({invalid.length})</h2><p className="mt-1 text-xs text-amber-800">These records are preserved but excluded from the public profile until repaired.</p>{invalid.map(record => <div key={record.id ?? JSON.stringify(record)} className="mt-3 flex items-center justify-between gap-3 rounded-lg bg-white p-3 text-sm"><span>Incomplete experience record · ID {String(record.id ?? "missing")}</span><div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => { setIsNew(false); setEditRecord({ ...record }); }}>Repair</Button><Button size="sm" variant="ghost" className="text-destructive" onClick={() => { if (!window.confirm("Delete this invalid empty record?")) return; setExperience(experience.filter(item => item !== record)); appendExperienceAudit("invalid_record_deleted", String(record.id ?? "missing"), "Owner-confirmed deletion of invalid experience record"); }}>Delete</Button></div></div>)}</div>}{approved.length === 0 ? <EmptyState title="No approved experience" description="Add an experience manually or approve a CV-extracted candidate." /> : approved.map(record => <div key={record.id} className="rounded-xl border bg-card p-5"><div className="flex items-start gap-3"><div className="rounded-lg bg-primary/10 p-2"><Briefcase className="h-5 w-5 text-primary" /></div><div className="flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{record.position}</h3>{record.currentlyWorking && <Badge>Current</Badge>}<Badge variant="outline">{record.source === "cv" ? "CV approved" : "Manual"}</Badge></div><p className="text-sm text-muted-foreground">{record.organisation}{record.country ? ` · ${record.country}` : ""}</p><p className="text-xs text-muted-foreground">{record.startDate} – {record.currentlyWorking ? "Present" : record.endDate}</p>{record.responsibilities && <p className="mt-3 text-sm">{record.responsibilities}</p>}<div className="mt-3 flex gap-2"><Button size="sm" variant="outline" onClick={() => { setIsNew(false); setEditRecord({ ...record }); }}><Edit className="mr-1 h-3 w-3" />Edit</Button><Button size="sm" variant="ghost" className="text-destructive" onClick={() => { if (!window.confirm("Delete this experience record?")) return; setExperience(experience.filter(item => item.id !== record.id)); appendExperienceAudit("approved_record_deleted", String(record.id), record.position); }}><Trash2 className="mr-1 h-3 w-3" />Delete</Button></div></div></div></div>)}</TabsContent>
    </Tabs>
    <Dialog open={!!editRecord} onOpenChange={open => !open && setEditRecord(null)}><DialogContent className="max-w-lg"><DialogHeader><DialogTitle>{isNew ? "Add Experience" : "Edit Experience"}</DialogTitle></DialogHeader>{editRecord && <ExperienceForm record={editRecord} setRecord={setEditRecord} onSave={saveRecord} />}</DialogContent></Dialog>
    <Dialog open={!!editingCandidate} onOpenChange={open => !open && setEditingCandidate(null)}><DialogContent className="max-w-lg"><DialogHeader><DialogTitle>Edit & Approve CV Candidate</DialogTitle></DialogHeader>{editingCandidate && <div className="space-y-3"><div><Label>Job title</Label><Input value={editingCandidate.jobTitle} onChange={event => setEditingCandidate({ ...editingCandidate, jobTitle: event.target.value })} /></div><div><Label>Organisation</Label><Input value={editingCandidate.organisation} onChange={event => setEditingCandidate({ ...editingCandidate, organisation: event.target.value })} /></div><div><Label>Location</Label><Input value={editingCandidate.location} onChange={event => setEditingCandidate({ ...editingCandidate, location: event.target.value })} /></div><div className="grid grid-cols-2 gap-3"><div><Label>Start date</Label><Input type="month" value={editingCandidate.startDate} onChange={event => setEditingCandidate({ ...editingCandidate, startDate: event.target.value })} /></div><div><Label>End date</Label><Input type="month" disabled={editingCandidate.isCurrent} value={editingCandidate.endDate || ""} onChange={event => setEditingCandidate({ ...editingCandidate, endDate: event.target.value })} /></div></div><div><Label>Description</Label><Textarea value={editingCandidate.description} onChange={event => setEditingCandidate({ ...editingCandidate, description: event.target.value })} /></div><Button className="w-full" onClick={() => approveCandidate(editingCandidate, true)}><Check className="mr-2 h-4 w-4" />Approve edited record</Button></div>}</DialogContent></Dialog>
  </PageContainer>;
}

function ExperienceForm({ record, setRecord, onSave }: { record: ExperienceRecord; setRecord: (value: ExperienceRecord) => void; onSave: () => void }) {
  return <div className="space-y-3"><div><Label>Job title *</Label><Input value={record.position || ""} onChange={event => setRecord({ ...record, position: event.target.value })} /></div><div><Label>Organisation *</Label><Input value={record.organisation || ""} onChange={event => setRecord({ ...record, organisation: event.target.value })} /></div><div><Label>Location</Label><Input value={record.country || ""} onChange={event => setRecord({ ...record, country: event.target.value })} /></div><div><Label>Employment type</Label><Input value={record.employmentType || ""} onChange={event => setRecord({ ...record, employmentType: event.target.value })} /></div><div className="grid grid-cols-2 gap-3"><div><Label>Start date *</Label><Input type="month" value={record.startDate || ""} onChange={event => setRecord({ ...record, startDate: event.target.value })} /></div><div><Label>End date</Label><Input type="month" disabled={record.currentlyWorking} value={record.endDate || ""} onChange={event => setRecord({ ...record, endDate: event.target.value })} /></div></div><div className="flex items-center justify-between rounded-lg border p-3"><Label>Current position</Label><Switch checked={!!record.currentlyWorking} onCheckedChange={checked => setRecord({ ...record, currentlyWorking: checked, endDate: checked ? null : record.endDate })} /></div><div><Label>Description</Label><Textarea value={record.responsibilities || ""} onChange={event => setRecord({ ...record, responsibilities: event.target.value })} /></div><Button className="w-full" onClick={onSave}><Save className="mr-2 h-4 w-4" />Save Experience</Button></div>;
}
