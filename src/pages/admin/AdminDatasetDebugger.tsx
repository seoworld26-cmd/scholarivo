import { useMemo, useRef, useState } from "react";
import {
  Download, FileSearch, Loader2, Play, Search, Server, ShieldAlert, Square, Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useScholarData } from "@/context/ScholarDataContext";
import { hasDatasetOwnerAccess } from "@/lib/ownerAccess";
import {
  appendDebugLog, clearDebugLogs, datasetDebugger, readCleanupAuditEntries, readDebugLogs,
  type CleanupAuditEntry, type DebugLogRecord, type DebugProgress, type EditionInspectionReport,
  type LinkDiagnosticRow, type MatchDebugInput, type MatchDebugReport,
  type OrphanCleanupPreview, type RecordSampleReport, type SessionDiagnosticRow, type SystemOverviewReport,
} from "@/lib/researchIntelligenceDatasetDebugger";
import type { ScientistDatasetEdition } from "@/lib/researchIntelligenceDatasetRepository";
import { useAuthentication } from "@/context/CurrentUserContext";

const COMPONENTS = [
  "careerAuthor", "singleYearAuthor", "careerThresholds", "singleYearThresholds",
  "careerMaxLog", "singleYearMaxLog", "methodologyDocument",
] as const;

const TABS = [
  ["overview", "System Overview"], ["edition", "Edition Inspector"], ["links", "Component Links"],
  ["sessions", "Import Sessions"], ["records", "Record Diagnostics"], ["matching", "Matching Debugger"],
  ["validator", "Pre-Import Validator"], ["logs", "Logs & Exports"],
] as const;

function downloadJson(name: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
}

function downloadCsv(name: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const escape = (value: unknown) => `"${String(value ?? "").replace(/"/g, '""')}"`;
  const csv = [headers.map(escape).join(","), ...rows.map(row => headers.map(header => escape(row[header])).join(","))].join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
}

function formatUtcAndLocalTimestamp(timestamp: string | null): string {
  if (!timestamp) return "Not checked";
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? timestamp : `${timestamp} · Local: ${date.toLocaleString()}`;
}

function MetricCard({ label, value, tone = "blue" }: { label: string; value: string | number; tone?: string }) {
  const tones: Record<string, string> = {
    green: "border-emerald-200 bg-emerald-50/70 text-emerald-800", amber: "border-amber-200 bg-amber-50/70 text-amber-800",
    red: "border-rose-200 bg-rose-50/70 text-rose-800", blue: "border-blue-200 bg-blue-50/70 text-blue-800",
    violet: "border-violet-200 bg-violet-50/70 text-violet-800", cyan: "border-cyan-200 bg-cyan-50/70 text-cyan-800",
    indigo: "border-indigo-200 bg-indigo-50/70 text-indigo-800",
  };
  return <div className={`rounded-xl border p-3 backdrop-blur ${tones[tone] || tones.blue}`}><div className="text-[12px] font-medium opacity-75">{label}</div><div className="mt-1 text-xl font-bold tracking-tight">{value}</div></div>;
}

function Panel({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return <section className="rounded-xl border border-slate-200 bg-white/90 shadow-sm"><div className="flex items-center justify-between gap-3 border-b px-4 py-3"><h2 className="text-[18px] font-bold text-slate-800">{title}</h2>{action}</div><div className="p-4">{children}</div></section>;
}

function SelectBox(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`h-9 rounded-md border border-slate-200 bg-white px-3 text-sm ${props.className || ""}`} />;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="space-y-1.5"><span className="block text-[12px] font-semibold text-slate-600">{label}</span>{children}</label>;
}

function CleanupPreviewTable({ title, rows, emptyMessage }: { title: string; rows: SessionDiagnosticRow[]; emptyMessage: string }) {
  return <section className="space-y-2"><h3 className="text-sm font-bold text-slate-800">{title}</h3><div className="max-h-72 overflow-auto rounded-lg border"><table className="w-full table-fixed text-[12px]"><thead className="sticky top-0 bg-slate-100 text-left text-slate-600"><tr><th className="w-[180px] p-2">Session ID</th><th className="w-[155px] p-2">Classification</th><th className="w-[115px] p-2">Proposed action</th><th className="w-[90px] p-2">Records</th><th className="w-[90px] p-2">Risk</th><th className="p-2">Exact reason</th></tr></thead><tbody>{rows.map(row => <tr key={row.session.importSessionId} className="border-t align-top"><td className="break-all p-2 font-mono">{row.session.importSessionId}</td><td className="p-2"><Badge variant="outline" className="whitespace-normal text-left">{row.classification}</Badge></td><td className="p-2 font-semibold">{row.proposedAction}</td><td className="p-2">{(row.persistedRows || 0).toLocaleString()}</td><td className="p-2">{row.riskLevel}</td><td className="break-words p-2 text-slate-600">{row.protectionReason}</td></tr>)}</tbody></table>{!rows.length && <p className="p-3 text-center text-sm text-slate-500">{emptyMessage}</p>}</div></section>;
}

export function AdminDatasetDebugger() {
  const { scholarProfile } = useScholarData();
  const authentication = useAuthentication();
  const isOwner = authentication.isPlatformOwner || hasDatasetOwnerAccess(scholarProfile);
  const [overview, setOverview] = useState<SystemOverviewReport | null>(null);
  const [editions, setEditions] = useState<ScientistDatasetEdition[]>([]);
  const [editionId, setEditionId] = useState("");
  const [editionReport, setEditionReport] = useState<EditionInspectionReport | null>(null);
  const [links, setLinks] = useState<LinkDiagnosticRow[]>([]);
  const [selectedLinkId, setSelectedLinkId] = useState("");
  const [sessions, setSessions] = useState<SessionDiagnosticRow[]>([]);
  const [cleanupPreview, setCleanupPreview] = useState<OrphanCleanupPreview | null>(null);
  const [cleanupAudits, setCleanupAudits] = useState<CleanupAuditEntry[]>(readCleanupAuditEntries());
  const [cleanupDialogOpen, setCleanupDialogOpen] = useState(false);
  const [cleanupConfirmation, setCleanupConfirmation] = useState("");
  const [recordReport, setRecordReport] = useState<RecordSampleReport | null>(null);
  const [matchReport, setMatchReport] = useState<MatchDebugReport | null>(null);
  const [logs, setLogs] = useState<DebugLogRecord[]>(readDebugLogs());
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [progress, setProgress] = useState<DebugProgress>({ stage: "Idle", percentage: 0, recordsScanned: 0 });
  const controllerRef = useRef<AbortController | null>(null);
  const [sampleSize, setSampleSize] = useState(100);
  const [sampleType, setSampleType] = useState<"career" | "single_year">("career");
  const [sessionFilter, setSessionFilter] = useState("all");
  const [linkFilter, setLinkFilter] = useState("all");
  const [matchInput, setMatchInput] = useState<MatchDebugInput>({
    fullName: "", alternativeName: "", affiliation: "", country: "",
    scopusId: "", orcid: "", emailDomain: "", editionId: "", datasetType: "career",
  });
  const [validatorFiles, setValidatorFiles] = useState<Record<string, File | null>>(Object.fromEntries(COMPONENTS.map(key => [key, null])));
  const [validationYear, setValidationYear] = useState(new Date().getFullYear());
  const [validationReport, setValidationReport] = useState<any>(null);

  const ownerName = scholarProfile.fullName || scholarProfile.name || "Platform owner";

  async function runDiagnostic<T>(action: string, work: (signal: AbortSignal) => Promise<T>, meta?: { edition?: string; component?: string }): Promise<T | undefined> {
    if (controllerRef.current) {
      toast.error("A second audit is already running.");
      return;
    }
    const controller = new AbortController();
    controllerRef.current = controller;
    setBusyAction(action);
    setProgress({ stage: action, percentage: 0, recordsScanned: 0 });
    const started = performance.now();
    try {
      const result = await work(controller.signal);
      const log = appendDebugLog({ owner: ownerName, action, ...meta, result: "Completed", durationMs: Math.round(performance.now() - started) });
      setLogs(current => [log, ...current].slice(0, 200));
      return result;
    } catch (error: any) {
      const cancelled = error?.name === "AbortError";
      console.error(`[Dataset Debugger] ${action}`, error);
      const log = appendDebugLog({ owner: ownerName, action, ...meta, result: cancelled ? "Cancelled" : "Failed", durationMs: Math.round(performance.now() - started), summary: error?.message });
      setLogs(current => [log, ...current].slice(0, 200));
      toast.error(cancelled ? "This diagnostic was cancelled." : error?.message || "The diagnostic could not be completed.");
      return;
    } finally {
      controllerRef.current = null;
      setBusyAction(null);
    }
  }

  const refreshOverview = async () => {
    const result = await runDiagnostic("Safe system audit", signal => datasetDebugger.inspectSystem(signal, setProgress));
    if (!result) return;
    setOverview(result);
    const loadedEditions = await datasetDebugger.listEditions();
    setEditions(loadedEditions);
    const selected = editionId || loadedEditions.find(item => item.status === "active")?.id || loadedEditions[0]?.id || "";
    setEditionId(selected);
    setMatchInput(current => ({ ...current, editionId: selected }));
  };

  const inspectEdition = async () => {
    if (!editionId) return toast.error("Select an edition first.");
    const result = await runDiagnostic("Read-only edition audit", signal => datasetDebugger.inspectEdition(editionId, signal), { edition: editionId });
    if (result) setEditionReport(result);
  };

  const inspectLinks = async () => {
    const result = await runDiagnostic("Component-link diagnostics", () => datasetDebugger.inspectLinks());
    if (result) {
      setLinks(result);
      setSelectedLinkId(current => current || result[0]?.id || "");
    }
  };

  const inspectSessions = async () => {
    const result = await runDiagnostic("Import-session diagnostics", () => datasetDebugger.inspectSessions());
    if (result) setSessions(result);
  };

  const previewOrphanCleanup = async () => {
    const result = await runDiagnostic("Preview orphan cleanup", () => datasetDebugger.previewOrphanCleanup());
    if (!result) return;
    setCleanupPreview(result);
    setSessions([...result.deleteSessions, ...result.archiveSessions, ...result.retainedSessions]);
    toast.success("Cleanup preview generated. No sessions or records were changed.");
  };

  const canDeleteVerifiedEmptySessions = !!cleanupPreview &&
    cleanupPreview.safeToRemoveCount > 0 &&
    cleanupPreview.recordCountsAffected === 0 &&
    cleanupPreview.requiringReviewCount === 0 &&
    cleanupPreview.deleteSessions.every(row =>
      row.classification === "Stale session" && row.persistedRows === 0 && row.faqDocuments === 0 &&
      !row.authoritativeReference && !row.anyLinkReference && !row.activeEditionDependency &&
      !row.belongsToOtherValidEdition && !row.awaitingImportCompletion &&
      row.scholarMatchCount === 0 && row.dependencyCount === 0 && row.proposedAction === "Delete"
    );

  const deleteVerifiedEmptySessions = async () => {
    if (!cleanupPreview || cleanupConfirmation !== "DELETE EMPTY SESSIONS") return;
    const result = await runDiagnostic(
      "Delete verified empty sessions",
      () => datasetDebugger.deleteVerifiedEmptySessions(cleanupPreview, ownerName),
      { edition: cleanupPreview.activeEditionId || undefined },
    );
    setCleanupAudits(readCleanupAuditEntries());
    setCleanupDialogOpen(false);
    setCleanupConfirmation("");
    if (!result) {
      setOverview(await datasetDebugger.inspectSystem());
      return;
    }
    const [refreshedOverview, refreshedSessions, refreshedPreview, refreshedEditions, refreshedLinks, refreshedEditionReport] = await Promise.all([
      datasetDebugger.inspectSystem(), datasetDebugger.inspectSessions(),
      datasetDebugger.previewOrphanCleanup(), datasetDebugger.listEditions(),
      datasetDebugger.inspectLinks(),
      result.audit.activeEditionId ? datasetDebugger.inspectEdition(result.audit.activeEditionId) : Promise.resolve(null),
    ]);
    setOverview(refreshedOverview);
    setSessions(refreshedSessions);
    setCleanupPreview(refreshedPreview);
    setEditions(refreshedEditions);
    setLinks(refreshedLinks);
    setSelectedLinkId(refreshedLinks[0]?.id || "");
    setEditionReport(refreshedEditionReport);
    toast.success(`${result.audit.deletedSessionCount} verified empty sessions deleted. Active edition integrity remains ${result.audit.activeEditionIntegrityAfter}.`);
  };

  const sampleRecords = async () => {
    if (!editionId) return toast.error("Select an edition first.");
    const result = await runDiagnostic("Bounded record sample audit", signal => datasetDebugger.sampleAuthorRecords(editionId, sampleType, sampleSize, signal, setProgress), { edition: editionId, component: sampleType });
    if (result) setRecordReport(result);
  };

  const debugMatch = async () => {
    if (!matchInput.editionId) return toast.error("Select an edition first.");
    const result = await runDiagnostic("Match debugging", () => datasetDebugger.debugMatch(matchInput), { edition: matchInput.editionId, component: matchInput.datasetType });
    if (result) setMatchReport(result);
  };

  const validateFiles = async () => {
    const result = await runDiagnostic("Pre-import validation", async signal => {
      const issues: Array<{ severity: "Critical" | "Warning" | "Information"; component: string; message: string }> = [];
      const existingEditions = await datasetDebugger.listEditions();
      const existingSessions = await datasetDebugger.findSessionConflicts(validationYear);
      if (existingEditions.some(edition => edition.editionYear === validationYear)) {
        issues.push({ severity: "Critical", component: "Edition metadata", message: `Edition ${validationYear} already exists.` });
      }
      if (existingSessions.length) {
        issues.push({ severity: "Warning", component: "Import sessions", message: `${existingSessions.length} existing session(s) already identify Edition ${validationYear}.` });
      }
      const files = COMPONENTS.map(component => ({ component, file: validatorFiles[component] }));
      const selected = files.filter(item => item.file);
      if (selected.length !== 7) issues.push({ severity: "Critical", component: "File set", message: `${selected.length}/7 required files selected.` });
      const names = new Set<string>();
      const details: any[] = [];
      for (let index = 0; index < files.length; index += 1) {
        if (signal.aborted) throw new DOMException("This diagnostic was cancelled.", "AbortError");
        const { component, file } = files[index];
        if (!file) continue;
        const extension = file.name.split(".").pop()?.toLowerCase() || "";
        const expectedDocument = component === "methodologyDocument";
        const allowed = expectedDocument ? ["pdf", "docx"] : ["csv", "xlsx", "xls"];
        if (!allowed.includes(extension)) issues.push({ severity: "Critical", component, message: `Unsupported .${extension} file.` });
        if (names.has(file.name.toLowerCase())) issues.push({ severity: "Warning", component, message: "Duplicate source filename in this validation set." });
        names.add(file.name.toLowerCase());
        if (file.size === 0) issues.push({ severity: "Critical", component, message: "File is empty." });
        if (file.size > 350 * 1024 * 1024) issues.push({ severity: "Warning", component, message: "Large file requires streaming worker import and cancellation recovery." });
        let sample = "";
        let worksheetNames: string[] = [];
        let detectedHeaders: string[] = [];
        let estimatedRows: number | null = null;
        if (extension === "csv") sample = await file.slice(0, 65536).text();
        if (extension === "csv" && !sample.includes(",") && !sample.includes("\t")) issues.push({ severity: "Critical", component, message: "CSV header delimiter was not detected in the bounded sample." });
        if (sample.includes("�")) issues.push({ severity: "Warning", component, message: "The bounded CSV sample contains encoding replacement characters." });
        if (extension === "csv") {
          const header = sample.split(/\r?\n/, 1)[0].toLowerCase().replace(/[^a-z0-9,\t]/g, "");
          detectedHeaders = sample.split(/\r?\n/, 1)[0].split(/,|\t/).map(value => value.trim()).filter(Boolean);
          const sampledRows = Math.max(0, sample.split(/\r?\n/).length - 1);
          estimatedRows = sampledRows > 0 ? Math.round(file.size / (sample.length / sampledRows)) : null;
          const requiredSignals = component.endsWith("Author") ? ["auth", "name"] : component.endsWith("Thresholds") ? ["field"] : component.endsWith("MaxLog") ? ["nc", "h"] : [];
          if (requiredSignals.length && !requiredSignals.some(signalText => header.includes(signalText))) {
            issues.push({ severity: "Critical", component, message: "Expected component headers were not detected in the bounded CSV sample." });
          }
        }
        if (["xlsx", "xls"].includes(extension)) {
          if (file.size <= 50 * 1024 * 1024) {
            const XLSX = await import("xlsx");
            const workbook = XLSX.read(await file.arrayBuffer(), { type: "array", sheetRows: 50 });
            worksheetNames = workbook.SheetNames;
            const worksheet = workbook.Sheets[workbook.SheetNames[0]];
            const rows = worksheet ? XLSX.utils.sheet_to_json<any[]>(worksheet, { header: 1, defval: "" }) : [];
            detectedHeaders = (rows[0] || []).map(value => String(value).trim()).filter(Boolean);
            estimatedRows = Math.max(0, rows.length - 1);
            if (!worksheetNames.length || !detectedHeaders.length) issues.push({ severity: "Critical", component, message: "No readable worksheet headers were found." });
            const normalizedHeaders = detectedHeaders.join(" ").toLowerCase().replace(/[^a-z0-9]/g, "");
            const signals = component.endsWith("Thresholds") ? ["field", "subfield"] : component.endsWith("MaxLog") ? ["nc", "h"] : ["auth", "name"];
            if (!signals.some(signalText => normalizedHeaders.includes(signalText))) issues.push({ severity: "Critical", component, message: "Workbook headers do not match the expected component." });
          } else {
            issues.push({ severity: "Warning", component, message: "Workbook exceeds the bounded in-page inspection limit; final validation requires the streaming worker." });
          }
        }
        if (estimatedRows !== null && component.endsWith("Author") && estimatedRows < 1000) issues.push({ severity: "Warning", component, message: `Estimated row count (${estimatedRows}) is implausibly low for an author component.` });
        const checksum = file.size <= 10 * 1024 * 1024
          ? Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()))).map(value => value.toString(16).padStart(2, "0")).join("")
          : "Deferred to streaming import worker";
        details.push({ component, name: file.name, mimeType: file.type || "unknown", extension, size: file.size, checksum, sampleBytesRead: sample.length, worksheetNames, detectedHeaders, estimatedRows, normalizedDatasetType: component.startsWith("career") ? "career" : component.startsWith("singleYear") ? "single_year" : "document", workerCompatible: true });
        setProgress({ stage: `Validating ${component}`, percentage: Math.round(((index + 1) / 7) * 100), recordsScanned: 0 });
      }
      const critical = issues.some(issue => issue.severity === "Critical");
      const warning = issues.some(issue => issue.severity === "Warning");
      issues.push({ severity: "Information", component: "Session readiness", message: "Final import must generate a unique import-session ID and seven component links; this validator writes neither." });
      return { generatedAt: new Date().toISOString(), editionYear: validationYear, decision: selected.length !== 7 ? "Incomplete file set" : critical ? "Blocked" : warning ? "Ready with warnings" : "Ready for final import", issues, files: details, estimatedStorageBytes: selected.reduce((sum, item) => sum + (item.file?.size || 0), 0), finalRecordsSaved: false };
    });
    if (result) setValidationReport(result);
  };

  const filteredLinks = useMemo(() => links.filter(row => linkFilter === "all" || (linkFilter === "issues" ? row.diagnostics.length > 0 : row.linkStatus === linkFilter)), [links, linkFilter]);
  const filteredSessions = useMemo(() => sessions.filter(row => sessionFilter === "all" || row.classification === sessionFilter), [sessions, sessionFilter]);
  const sessionCategoryCounts = useMemo(() => sessions.reduce<Record<string, number>>((counts, row) => {
    counts[row.classification] = (counts[row.classification] || 0) + 1;
    return counts;
  }, {}), [sessions]);

  if (!isOwner) return <div className="mx-auto mt-16 max-w-lg rounded-xl border border-rose-200 bg-rose-50 p-8 text-center"><ShieldAlert className="mx-auto h-12 w-12 text-rose-600" /><h1 className="mt-3 text-xl font-bold">Owner access required</h1><p className="mt-2 text-sm text-slate-600">The Dataset Debugger is restricted to platform owners. This client guard must later be reinforced by server-side role enforcement.</p></div>;

  return <div className="mx-auto w-full max-w-6xl space-y-4 p-4 md:p-6">
    <Dialog open={cleanupDialogOpen} onOpenChange={open => { if (!busyAction) { setCleanupDialogOpen(open); if (!open) setCleanupConfirmation(""); } }}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader><DialogTitle>Delete Verified Empty Sessions</DialogTitle><DialogDescription>Execution-time checks will run again inside the cleanup transaction. Only import-session metadata may be deleted.</DialogDescription></DialogHeader>
        {cleanupPreview && <><div className="grid grid-cols-2 gap-2 md:grid-cols-4"><MetricCard label="Sessions to delete" value={cleanupPreview.deleteSessions.length} tone="red" /><MetricCard label="Estimated reclaim" value={`${cleanupPreview.estimatedStorageReclaimBytes.toLocaleString()} B`} tone="cyan" /><MetricCard label="Records affected" value={cleanupPreview.recordCountsAffected} tone="green" /><MetricCard label="Protected edition" value={cleanupPreview.activeEditionId || "None"} tone="green" /></div>{cleanupPreview.integrityDiagnostics && <div className="space-y-2 rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900"><div className="grid gap-1 md:grid-cols-2"><div><strong>Stored integrity:</strong> {String(cleanupPreview.integrityDiagnostics.storedIntegrityStatus)}</div><div><strong>Computed live integrity:</strong> {cleanupPreview.integrityDiagnostics.computedLiveIntegrityStatus}</div><div><strong>Active edition:</strong> {cleanupPreview.integrityDiagnostics.activeEditionId}</div><div><strong>Authoritative links:</strong> {cleanupPreview.integrityDiagnostics.authoritativeLinkCount}/7</div><div><strong>Total import sessions:</strong> {cleanupPreview.integrityDiagnostics.totalImportSessionCount}</div><div><strong>Orphan candidates:</strong> {cleanupPreview.integrityDiagnostics.orphanCandidateCount}</div><div><strong>Exact cleanup guard:</strong> {cleanupPreview.integrityDiagnostics.cleanupGuardResult}</div><div><strong>Guard failures:</strong> {cleanupPreview.integrityDiagnostics.failures.join("; ") || "None"}</div><div className="md:col-span-2"><strong>Latest audit UTC:</strong> {cleanupPreview.integrityDiagnostics.latestAuditTimestampUtc || "Unavailable"}</div><div className="md:col-span-2"><strong>Latest audit local:</strong> {cleanupPreview.integrityDiagnostics.latestAuditTimestampLocal || "Unavailable"}</div></div><div className="overflow-auto rounded border border-blue-200 bg-white"><table className="w-full text-[11px]"><thead className="bg-blue-100 text-left"><tr><th className="p-1.5">Component</th><th className="p-1.5">Expected</th><th className="p-1.5">Live</th><th className="p-1.5">Bounded</th><th className="p-1.5">Dataset type</th><th className="p-1.5">Linked session</th></tr></thead><tbody>{cleanupPreview.integrityDiagnostics.components.map(component => <tr key={component.componentType} className="border-t"><td className="p-1.5 font-mono">{component.componentType}</td><td className="p-1.5">{component.expectedComponentCount.toLocaleString()}</td><td className="p-1.5">{component.livePersistedComponentCount.toLocaleString()}</td><td className="p-1.5">{component.boundedPersistedComponentCount.toLocaleString()}</td><td className="p-1.5">{component.normalizedDatasetType}</td><td className="break-all p-1.5 font-mono">{component.linkedImportSessionId || "Missing"}</td></tr>)}</tbody></table></div></div>}<div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2 text-xs text-emerald-900"><strong>Seven authoritative sessions remain untouched:</strong><div className="mt-1 break-all font-mono">{cleanupPreview.authoritativeSessionIds.join(" · ")}</div></div><div className="max-h-72 overflow-auto rounded-lg border"><table className="w-full text-[12px]"><thead className="sticky top-0 bg-slate-100 text-left text-slate-600"><tr><th className="p-2">Session ID</th><th className="p-2">Component</th><th className="p-2">Source</th><th className="p-2">Persisted</th><th className="p-2">Dependencies / links</th><th className="p-2">Classification</th><th className="p-2">Risk</th></tr></thead><tbody>{cleanupPreview.deleteSessions.map(row => <tr key={row.sessionId} className="border-t"><td className="break-all p-2 font-mono">{row.sessionId}</td><td className="p-2">{row.normalizedComponentType || "Unknown"}</td><td className="break-words p-2">{row.session.fileName || "Unavailable"}</td><td className="p-2">{row.persistedRows ?? "Unknown"}</td><td className="p-2">{row.dependencyCount}</td><td className="p-2">{row.classification}</td><td className="p-2">{row.riskLevel}</td></tr>)}</tbody></table></div></>}
        <Field label="Type DELETE EMPTY SESSIONS to confirm"><Input value={cleanupConfirmation} onChange={event => setCleanupConfirmation(event.target.value)} autoComplete="off" /></Field>
        <DialogFooter><Button variant="outline" disabled={!!busyAction} onClick={() => { setCleanupDialogOpen(false); setCleanupConfirmation(""); }}>Cancel</Button><Button variant="destructive" disabled={cleanupConfirmation !== "DELETE EMPTY SESSIONS" || !!busyAction} onClick={deleteVerifiedEmptySessions}>Delete {cleanupPreview?.deleteSessions.length || 0} Verified Empty Sessions</Button></DialogFooter>
      </DialogContent>
    </Dialog>
    <header className="rounded-2xl border border-indigo-100 bg-gradient-to-r from-slate-950 via-indigo-950 to-violet-950 p-5 text-white shadow-lg">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center"><div><div className="flex items-center gap-2 text-indigo-200"><Server className="h-4 w-4" /><span className="text-xs font-semibold uppercase tracking-[0.18em]">Owner Developer Tools</span></div><h1 className="mt-1 text-[32px] font-bold tracking-tight">Dataset Debugger</h1><p className="mt-1 max-w-2xl text-sm text-slate-300">Manual diagnostics with controlled owner-only cleanup for verified empty session metadata. No task runs when this page loads.</p></div><Badge className="w-fit border-white/20 bg-white/10 text-white">Read-only by default</Badge></div>
    </header>

    {busyAction && <div className="rounded-xl border border-blue-200 bg-blue-50 p-3"><div className="flex items-center justify-between gap-3"><div><div className="flex items-center gap-2 text-sm font-semibold text-blue-900"><Loader2 className="h-4 w-4 animate-spin" />{progress.stage}</div><div className="mt-1 text-xs text-blue-700">{progress.percentage}% · {progress.recordsScanned.toLocaleString()} records scanned</div></div><Button variant="outline" size="sm" onClick={() => controllerRef.current?.abort()}><Square className="mr-1 h-3 w-3" />Cancel</Button></div><Progress value={progress.percentage} className="mt-2" /></div>}

    <Tabs defaultValue="overview">
      <div className="overflow-x-auto pb-1"><TabsList className="h-auto min-w-max flex-wrap justify-start bg-slate-100 p-1">{TABS.map(([value, label]) => <TabsTrigger key={value} value={value} className="px-3 py-2 text-xs">{label}</TabsTrigger>)}</TabsList></div>

      <TabsContent value="overview" className="space-y-4">
        <div className="flex flex-wrap gap-2"><Button onClick={refreshOverview} disabled={!!busyAction}><Play className="mr-1 h-4 w-4" />Run Safe System Audit</Button><Button variant="outline" onClick={refreshOverview} disabled={!!busyAction}>Refresh Overview</Button><Button variant="outline" disabled={!overview} onClick={() => overview && downloadJson("dataset-system-snapshot.json", overview)}><Download className="mr-1 h-4 w-4" />Export System Snapshot</Button></div>
        {!overview ? <Panel title="System status"><p className="text-sm text-slate-500">Not checked. Run the safe system audit to inspect IndexedDB metadata and counts.</p></Panel> : <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5"><MetricCard label="Database" value={overview.databaseName} tone="violet" /><MetricCard label="Schema version" value={overview.databaseVersion} tone="violet" /><MetricCard label="Object stores" value={overview.objectStoreCount} tone="cyan" /><MetricCard label="Active edition" value={overview.activeEdition || "None"} tone="green" /><MetricCard label="System health" value={overview.health} tone={overview.health === "Healthy" ? "green" : overview.health === "Critical" ? "red" : "amber"} /><MetricCard label="Authors" value={overview.totalAuthorRecords.toLocaleString()} /><MetricCard label="Thresholds" value={overview.totalThresholdRecords.toLocaleString()} /><MetricCard label="Max-Log" value={overview.totalMaxLogRecords} /><MetricCard label="FAQ" value={overview.faqDocumentCount} /><MetricCard label="Sessions / Links" value={`${overview.importSessionCount} / ${overview.authoritativeLinkCount}`} tone="indigo" /><MetricCard label="Orphan sessions" value={overview.orphanSessionCount} tone={overview.orphanSessionCount ? "amber" : "green"} /><MetricCard label="Storage usage" value={overview.storageEstimate.usage ? `${(overview.storageEstimate.usage / 1048576).toFixed(1)} MB` : "Unavailable"} tone="cyan" /><MetricCard label="Last integrity (UTC / local)" value={formatUtcAndLocalTimestamp(overview.lastIntegrityCheck)} /><MetricCard label="Last repair" value={overview.lastRepairAction || "None"} /></div>
          <div className={`rounded-lg border p-3 text-sm ${overview.health === "Healthy" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : overview.health === "Critical" ? "border-rose-200 bg-rose-50 text-rose-800" : "border-amber-200 bg-amber-50 text-amber-800"}`}><strong>{overview.health}:</strong> {overview.statusMessage}{overview.warnings.length > 0 ? ` ${overview.warnings.join(" ")}` : ""}</div>
          <Panel title="Database Schema Inspector" action={<Button variant="outline" size="sm" onClick={() => downloadJson("dataset-schema-report.json", overview.schema)}>Download Schema Report JSON</Button>}><div className="overflow-x-auto"><table className="w-full min-w-[850px] text-sm"><thead><tr className="border-b text-left text-xs text-slate-500"><th className="p-2">Store</th><th>Key path</th><th>Auto</th><th>Count</th><th>Indexes</th><th>Status</th></tr></thead><tbody>{overview.schema.map(store => <tr key={store.name} className="border-b last:border-0"><td className="p-2 font-mono text-xs">{store.name}</td><td className="font-mono text-xs">{JSON.stringify(store.keyPath)}</td><td>{store.autoIncrement ? "Yes" : "No"}</td><td>{store.approximateRecordCount.toLocaleString()}</td><td className="max-w-sm text-xs">{store.indexes.map(index => `${index.name}${index.unique ? " (unique)" : ""}`).join(", ")}</td><td><Badge variant="outline">{store.status}</Badge></td></tr>)}</tbody></table></div></Panel>
        </>}
      </TabsContent>

      <TabsContent value="edition" className="space-y-4">
        <Panel title="Edition Inspector" action={<div className="flex gap-2"><SelectBox value={editionId} onChange={event => setEditionId(event.target.value)}><option value="">Select edition</option>{editions.map(edition => <option key={edition.id} value={edition.id}>{edition.editionYear} · {edition.status}</option>)}</SelectBox><Button onClick={inspectEdition} disabled={!editionId || !!busyAction}>Run Read-Only Edition Audit</Button></div>}>
          {!editionReport ? <p className="text-sm text-slate-500">Run the system audit to load editions, then explicitly inspect one edition.</p> : <div className="grid gap-3 md:grid-cols-3"><MetricCard label="Edition / citation end" value={`${editionReport.edition.editionYear} / ${editionReport.edition.citationEndYear}`} /><MetricCard label="Integrity" value={editionReport.auditedEdition.integrityStatus || "Not checked"} tone={editionReport.auditedEdition.integrityStatus === "Passed" ? "green" : "red"} /><MetricCard label="Authoritative links" value={`${editionReport.authoritativeLinkCount}/7`} tone="indigo" /><MetricCard label="Candidate sessions" value={editionReport.candidateSessionCount} tone="cyan" /><MetricCard label="DOI" value={editionReport.edition.datasetDoi} /><MetricCard label="Last audit" value={editionReport.auditedEdition.integrityAuditedAt || "Not checked"} /></div>}
        </Panel>
        {editionReport && <Panel title="Seven Components" action={<Button variant="outline" size="sm" onClick={() => downloadJson(`${editionReport.edition.id}-debug-audit.json`, editionReport)}>Download Edition Audit JSON</Button>}><div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{editionReport.components.map(component => <div key={component.componentType} className="rounded-lg border bg-slate-50 p-3 text-sm"><div className="flex justify-between gap-2"><strong>{component.componentType}</strong><Badge className={component.auditStatus === "Passed" ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"}>{component.auditStatus}</Badge></div><div className="mt-2 space-y-1 text-xs text-slate-600"><div className="font-mono">{component.importSessionId || "No link"}</div><div>{component.normalizedDatasetType || "Unknown"} · {component.persistedCount.toLocaleString()} / {component.expectedCount?.toLocaleString() ?? "?"}</div><div>{component.sourceFilename || "Source unavailable"} · checksum {component.checksumAvailable ? "available" : "missing"}</div><div>Malformed {component.malformedCount ?? "—"} · duplicates {component.duplicateCount ?? "—"}</div></div></div>)}</div></Panel>}
      </TabsContent>

      <TabsContent value="links" className="space-y-4"><Panel title="Component Links" action={<div className="flex flex-wrap gap-2"><SelectBox value={linkFilter} onChange={event => setLinkFilter(event.target.value)}><option value="all">All links</option><option value="issues">Issues only</option><option value="authoritative">Authoritative</option></SelectBox><Button onClick={inspectLinks} disabled={!!busyAction}>Validate All Links</Button><Button variant="outline" disabled={!selectedLinkId} onClick={() => { const selected = links.find(link => link.id === selectedLinkId); if (selected) toast[selected.diagnostics.length ? "warning" : "success"](selected.diagnostics.join("; ") || "Selected link is valid."); }}>Validate Selected Link</Button><Button variant="outline" disabled={!!busyAction} onClick={inspectSessions}>Compare Candidate Sessions</Button><Button variant="outline" disabled={!links.length} onClick={() => downloadJson("dataset-links-report.json", links)}>Download Links Report</Button></div>}><p className="mb-3 rounded-lg bg-indigo-50 p-2 text-sm text-indigo-800">Repair actions will be introduced only after diagnostic validation is complete.</p><div className="max-h-[520px] overflow-auto rounded-lg border"><table className="w-full table-fixed text-[12px]"><thead className="sticky top-0 z-10 bg-slate-100 text-left text-slate-600"><tr><th className="w-[55px] p-2">Select</th><th className="w-[70px] p-2">Edition</th><th className="w-[130px] p-2">Component</th><th className="w-[165px] p-2">Authoritative session</th><th className="w-[90px] p-2">Type</th><th className="w-[110px] p-2">Count</th><th className="w-[180px] p-2">Source</th><th className="w-[90px] p-2">Status</th><th className="p-2">Diagnostics</th></tr></thead><tbody>{filteredLinks.map(link => <tr key={link.id} className="border-t align-top"><td className="p-2"><input type="radio" name="debug-link" checked={selectedLinkId === link.id} onChange={() => setSelectedLinkId(link.id)} aria-label={`Select ${link.componentType}`} /></td><td className="p-2">{link.editionYear}</td><td className="break-words p-2">{link.componentType}</td><td className="break-all p-2 font-mono">{link.importSessionId || "—"}</td><td className="p-2">{link.normalizedDatasetType || "document"}</td><td className="p-2">{link.persistedRecordCount?.toLocaleString() ?? "—"} / {link.expectedRecordCount?.toLocaleString() ?? "—"}</td><td className="break-words p-2">{link.sourceFilename || "—"}</td><td className="p-2">{link.linkStatus}</td><td className={`break-words p-2 ${link.diagnostics.length ? "text-rose-700" : "text-emerald-700"}`}>{link.diagnostics.join("; ") || "Valid"}</td></tr>)}</tbody></table>{!links.length && <p className="p-4 text-center text-sm text-slate-500">No link diagnostic has been run.</p>}</div></Panel></TabsContent>

      <TabsContent value="sessions" className="space-y-4">
        <Panel title="Import Sessions" action={<div className="flex flex-wrap gap-2"><SelectBox value={sessionFilter} onChange={event => setSessionFilter(event.target.value)}><option value="all">All classifications</option>{["Authoritative and linked", "Superseded but populated", "Empty failed session", "Cancelled session", "Stale session", "Ambiguous session", "Orphaned FAQ/document session", "Orphaned component session"].map(value => <option key={value} value={value}>{value}</option>)}</SelectBox><Button onClick={inspectSessions} disabled={!!busyAction}>Inspect Sessions</Button><Button variant="outline" onClick={previewOrphanCleanup} disabled={!!busyAction}>Preview Orphan Cleanup</Button><Button variant="outline" disabled={!sessions.length} onClick={() => downloadJson("dataset-session-metadata.json", filteredSessions)}>Export Metadata</Button></div>}>
          {sessions.length > 0 && <div className="mb-3 flex flex-wrap gap-2">{Object.entries(sessionCategoryCounts).map(([category, count]) => <Badge key={category} variant="outline" className="bg-white">{category}: {count}</Badge>)}</div>}
          <div className="max-h-[560px] overflow-auto rounded-lg border"><table className="w-full table-fixed text-[12px]"><thead className="sticky top-0 z-10 bg-slate-100 text-left text-slate-600"><tr><th className="w-[150px] p-2">Session ID</th><th className="w-[125px] p-2">Edition / created</th><th className="w-[130px] p-2">Component</th><th className="w-[95px] p-2">Dataset type</th><th className="w-[160px] p-2">Source file</th><th className="w-[90px] p-2">Expected</th><th className="w-[90px] p-2">Persisted</th><th className="w-[145px] p-2">Classification / status</th><th className="w-[120px] p-2">References / cleanup</th><th className="p-2">Reason</th></tr></thead><tbody>{filteredSessions.map(row => <tr key={row.session.importSessionId} className={`border-t align-top ${row.classification.includes("Orphaned") || row.classification.includes("Superseded") ? "bg-amber-50/60" : row.authoritativeReference ? "bg-emerald-50/50" : ""}`}><td className="break-all p-2 font-mono leading-4">{row.session.importSessionId}</td><td className="p-2"><div>{row.session.editionId || "—"}</div><div>{row.session.editionYear || "—"}</div><div className="break-words text-slate-500">{row.session.createdAt || row.session.selectedAt || "Date unavailable"}</div></td><td className="break-words p-2">{row.normalizedComponentType || row.session.componentType || "Unknown"}</td><td className="p-2"><div>{String(row.session.datasetType ?? "missing")}</div><div className="font-semibold text-indigo-700">{row.normalizedDatasetType || "unrecognized"}</div></td><td className="break-words p-2">{row.session.fileName || "—"}</td><td className="p-2">{row.expectedRecordCount?.toLocaleString() ?? "—"}</td><td className="p-2">{row.persistedRows?.toLocaleString() ?? "Unknown"}</td><td className="break-words p-2"><div className="font-semibold">{row.classification}</div><div className="text-slate-500">{row.session.completionStatus || row.session.status || row.session.validationStatus || "Unknown"}</div></td><td className="p-2"><div>Auth link: {row.authoritativeReference ? "Yes" : "No"}</div><div>Records: {row.recordsReferenceSession ? "Yes" : "No"}</div><div className="font-semibold">{row.cleanupEligible ? "Delete eligible" : row.archiveEligible ? "Archive only" : "Retain"}</div></td><td className="break-words p-2 leading-4 text-slate-600">{row.reason}</td></tr>)}</tbody></table>{!sessions.length && <p className="p-4 text-center text-sm text-slate-500">No session diagnostic has been run.</p>}</div>
        </Panel>
        {cleanupPreview && <Panel title="Orphan Cleanup Preview" action={<div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => downloadJson("orphan-cleanup-preview.json", cleanupPreview)}>Download Cleanup Preview JSON</Button>{canDeleteVerifiedEmptySessions && <Button variant="destructive" onClick={() => setCleanupDialogOpen(true)}>Delete Verified Empty Sessions</Button>}</div>}><div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6"><MetricCard label="Authoritative sessions" value={cleanupPreview.authoritativeSessionCount} tone="green" /><MetricCard label="Orphan sessions" value={cleanupPreview.orphanSessionCount} tone="amber" /><MetricCard label="Safe-to-remove" value={cleanupPreview.safeToRemoveCount} tone="red" /><MetricCard label="Requiring review" value={cleanupPreview.requiringReviewCount} tone="amber" /><MetricCard label="Records potentially affected" value={cleanupPreview.recordCountsAffected.toLocaleString()} tone="violet" /><MetricCard label="Estimated reclaim" value={`${cleanupPreview.estimatedStorageReclaimBytes.toLocaleString()} B`} tone="cyan" /></div>{cleanupPreview.safeToRemoveCount === 0 && <p className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-2 text-sm text-slate-700">No verified empty orphan sessions are available for deletion.</p>}<p className="mt-3 text-sm text-slate-600">Owner-only dry run. The delete action appears only when every proposed session is an unlinked, zero-record stale session; all rules are checked again at execution time.</p><div className="mt-4 space-y-4"><CleanupPreviewTable title="A. Proposed for deletion" rows={cleanupPreview.deleteSessions} emptyMessage="No session has sufficient proof for deletion." /><CleanupPreviewTable title="B. Proposed for archival or retention" rows={cleanupPreview.archiveSessions} emptyMessage="No unlinked populated session currently requires archival or retention review." /><CleanupPreviewTable title="C. Protected sessions" rows={cleanupPreview.retainedSessions} emptyMessage="No protected sessions were found." /></div></Panel>}
      </TabsContent>

      <TabsContent value="records" className="space-y-4"><Panel title="Bounded Record Diagnostics" action={<div className="flex flex-wrap gap-2"><SelectBox value={editionId} onChange={event => setEditionId(event.target.value)}><option value="">Edition</option>{editions.map(edition => <option key={edition.id} value={edition.id}>{edition.editionYear}</option>)}</SelectBox><SelectBox value={sampleType} onChange={event => setSampleType(event.target.value as any)}><option value="career">Career</option><option value="single_year">Single-year</option></SelectBox><Input type="number" min={1} max={500} value={sampleSize} onChange={event => setSampleSize(Number(event.target.value))} className="w-24" /><Button onClick={sampleRecords} disabled={!!busyAction}>Run Record Sample Audit</Button></div>}><p className="mb-3 text-sm text-slate-500">Indexed count plus a bounded cursor sample. Maximum 500 records; default 100. The full author dataset is never loaded into React state.</p>{recordReport && <><div className="grid grid-cols-2 gap-3 md:grid-cols-4"><MetricCard label="Total persisted" value={recordReport.totalPersistedRows.toLocaleString()} tone="cyan" /><MetricCard label="Sampled" value={recordReport.sampleSize} /><MetricCard label="Issues in sample" value={Object.values(recordReport.issueCounts).reduce((sum, count) => sum + count, 0)} tone="amber" /><MetricCard label="Sessions represented" value={Object.keys(recordReport.rowsBySession).length} tone="indigo" /></div><div className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-3">{Object.entries(recordReport.issueCounts).map(([label, count]) => <div key={label} className="rounded border p-2 text-sm"><span className="text-slate-500">{label}</span><strong className="float-right">{count}</strong></div>)}</div><div className="mt-4 flex gap-2"><Button variant="outline" onClick={() => downloadCsv("dataset-diagnostic-sample.csv", recordReport.sample as any)}>Download Diagnostic Sample CSV</Button><Button variant="outline" onClick={() => downloadJson("dataset-record-summary.json", { ...recordReport, sample: undefined })}>Download Summary JSON</Button></div></>}</Panel></TabsContent>

      <TabsContent value="matching" className="space-y-4">
        <Panel title="Matching Debugger" action={<Button onClick={debugMatch} disabled={!!busyAction}><Search className="mr-1 h-4 w-4" />Debug Match</Button>}>
          <div className="grid gap-3 md:grid-cols-3"><Field label="Full researcher name"><Input value={matchInput.fullName} onChange={event => setMatchInput({ ...matchInput, fullName: event.target.value })} /></Field><Field label="Alternate name"><Input value={matchInput.alternativeName} onChange={event => setMatchInput({ ...matchInput, alternativeName: event.target.value })} /></Field><Field label="Institution"><Input value={matchInput.affiliation} onChange={event => setMatchInput({ ...matchInput, affiliation: event.target.value })} /></Field><Field label="Country"><Input value={matchInput.country} onChange={event => setMatchInput({ ...matchInput, country: event.target.value })} /></Field><Field label="Scopus Author ID"><Input value={matchInput.scopusId} onChange={event => setMatchInput({ ...matchInput, scopusId: event.target.value })} /></Field><Field label="ORCID"><Input value={matchInput.orcid} onChange={event => setMatchInput({ ...matchInput, orcid: event.target.value })} /></Field><Field label="Email or institutional domain"><Input value={matchInput.emailDomain} onChange={event => setMatchInput({ ...matchInput, emailDomain: event.target.value })} /></Field><Field label="Edition"><SelectBox value={matchInput.editionId} onChange={event => setMatchInput({ ...matchInput, editionId: event.target.value })} className="w-full"><option value="">Select edition</option>{editions.map(edition => <option key={edition.id} value={edition.id}>{edition.editionYear}</option>)}</SelectBox></Field><Field label="Dataset type"><SelectBox value={matchInput.datasetType} onChange={event => setMatchInput({ ...matchInput, datasetType: event.target.value as any })} className="w-full"><option value="career">Career</option><option value="single_year">Single-year</option></SelectBox></Field></div>
        </Panel>
        {matchReport && <><Panel title={`Decision: ${matchReport.decision}`} action={<Button variant="outline" size="sm" onClick={() => downloadJson("match-diagnostic.json", matchReport)}>Download Match Diagnostic JSON</Button>}><p className="mb-3 text-sm font-medium text-slate-700">{matchReport.reason}</p><div className="grid grid-cols-2 gap-2 md:grid-cols-5"><MetricCard label="Exact name" value={matchReport.exactNameCandidateCount} /><MetricCard label="Near candidates" value={matchReport.normalizedNameCandidateCount} /><MetricCard label="Institution" value={matchReport.affiliationCandidateCount} /><MetricCard label="Scopus / ORCID" value={`${matchReport.scopusIdMatchCount} / ${matchReport.orcidMatchCount}`} /><MetricCard label="Country" value={matchReport.countryCandidateCount} /></div>{matchReport.notFoundExplanation && <div className="mt-3 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900"><p>{matchReport.notFoundExplanation.idFieldsAbsentOrUnmatched}</p><p>{matchReport.notFoundExplanation.nameVariantResult}</p><p>{matchReport.notFoundExplanation.institutionCountryFiltering}</p><p>{matchReport.notFoundExplanation.nearCandidateResult}</p><p className="mt-1 font-semibold">{matchReport.notFoundExplanation.applicationStatus}</p></div>}{matchReport.decision === "Not found" && <div className="mt-3 flex flex-wrap gap-2"><Button variant="outline" onClick={() => { const log = appendDebugLog({ owner: ownerName, action: "Confirm no match", edition: matchInput.editionId, component: matchInput.datasetType, result: "Completed", durationMs: 0, summary: "Owner confirmed NO_MATCH diagnostic; no match record created." }); setLogs(current => [log, ...current]); toast.success("No-match review confirmed. No match record was created."); }}>Confirm No Match</Button><Button variant="outline" onClick={() => setMatchReport(null)}>Edit Search Information</Button><Button variant="outline" onClick={debugMatch}>Run Broader Search</Button><Button variant="ghost" onClick={() => setMatchReport(null)}>Dismiss Review</Button></div>}</Panel><Panel title="Matching Search Stages"><div className="max-h-[430px] overflow-auto rounded-lg border"><table className="w-full table-fixed text-[12px]"><thead className="sticky top-0 bg-slate-100 text-left text-slate-600"><tr><th className="w-[170px] p-2">Stage</th><th className="w-[190px] p-2">Query</th><th className="w-[180px] p-2">Index / strategy</th><th className="w-[80px] p-2">Scanned</th><th className="w-[80px] p-2">Found</th><th className="w-[75px] p-2">Time</th><th className="p-2">Rejection reason</th></tr></thead><tbody>{matchReport.stages.map(stage => <tr key={stage.stage} className="border-t align-top"><td className="p-2 font-semibold">{stage.stage}</td><td className="break-words p-2 font-mono">{stage.query}</td><td className="break-words p-2">{stage.indexUsed}</td><td className="p-2">{stage.recordsScanned}</td><td className="p-2">{stage.candidatesFound}</td><td className="p-2">{stage.elapsedMs} ms</td><td className="break-words p-2 text-slate-600">{stage.rejectionReason || "Candidate stage passed."}</td></tr>)}</tbody></table></div><p className="mt-2 text-xs text-slate-500">Generated variants: {matchReport.generatedNameVariants.join(" · ") || "None"}</p></Panel><div className="space-y-2">{matchReport.candidates.map(candidate => <details key={candidate.record.id} className="rounded-lg border bg-white p-3"><summary className="cursor-pointer text-sm font-semibold">{candidate.record.authFull} · {(candidate.confidence * 100).toFixed(0)}% · {candidate.method}</summary><div className="mt-2 grid gap-1 text-xs text-slate-600 md:grid-cols-2"><div>{candidate.record.institutionName} · {candidate.record.country}</div><div>Rank {candidate.record.rankNoSelfCitations} · h-index {candidate.record.hIndexNoSelfCitations} · score {candidate.record.compositeScoreNoSelf}</div><div>{candidate.record.primaryField} / {candidate.record.primarySubfield}</div><div className="break-all font-mono">{candidate.record.importSessionId} · {candidate.record.id}</div></div></details>)}</div></>}
      </TabsContent>

      <TabsContent value="validator" className="space-y-4"><Panel title="Pre-Import Validator" action={<div className="flex flex-wrap gap-2"><Input type="number" min={2025} value={validationYear} onChange={event => setValidationYear(Number(event.target.value))} className="w-28" aria-label="Edition year" /><Button onClick={validateFiles} disabled={!!busyAction}><FileSearch className="mr-1 h-4 w-4" />Validate File Set</Button><Button variant="outline" onClick={() => { setValidatorFiles(Object.fromEntries(COMPONENTS.map(key => [key, null]))); setValidationReport(null); }}>Clear Validation Session</Button></div>}><p className="mb-3 text-sm text-slate-500">Validation is local and does not save final records, sessions, links, or edition metadata.</p><div className="grid gap-3 md:grid-cols-2">{COMPONENTS.map(component => <label key={component} className="rounded-lg border border-dashed p-3"><span className="mb-2 block text-sm font-semibold">{component}</span><Input type="file" accept={component === "methodologyDocument" ? ".pdf,.docx" : ".csv,.xlsx,.xls"} onChange={event => setValidatorFiles(current => ({ ...current, [component]: event.target.files?.[0] || null }))} /><span className="mt-1 block truncate text-xs text-slate-500">{validatorFiles[component]?.name || "No file selected"}</span></label>)}</div></Panel>{validationReport && <Panel title={validationReport.decision} action={<Button variant="outline" size="sm" onClick={() => downloadJson("pre-import-validation-report.json", validationReport)}>Download Validation Report JSON</Button>}><div className="grid gap-2 md:grid-cols-3">{["Critical", "Warning", "Information"].map(severity => <div key={severity} className="rounded-lg border p-3"><h3 className="font-semibold">{severity}</h3>{validationReport.issues.filter((issue: any) => issue.severity === severity).map((issue: any, index: number) => <p key={index} className="mt-2 text-xs">{issue.component}: {issue.message}</p>)}{!validationReport.issues.some((issue: any) => issue.severity === severity) && <p className="mt-2 text-xs text-slate-500">None</p>}</div>)}</div></Panel>}</TabsContent>

      <TabsContent value="logs" className="space-y-4"><Panel title="Cleanup Audit Log" action={<div className="flex flex-wrap gap-2"><Button variant="outline" disabled={!cleanupAudits.length} onClick={() => cleanupAudits[0] && downloadJson(`${cleanupAudits[0].cleanupAuditId || cleanupAudits[0].cleanupId}.json`, cleanupAudits[0])}>Download Latest Cleanup Audit JSON</Button><Button variant="outline" disabled={!cleanupAudits.length} onClick={() => downloadJson("all-dataset-cleanup-audits.json", cleanupAudits)}>Download All Cleanup Audits JSON</Button></div>}><div className="space-y-2">{cleanupAudits.map(audit => { const auditId = audit.cleanupAuditId || audit.cleanupId || audit.timestamp; return <details key={auditId} className="rounded-lg border p-3"><summary className="cursor-pointer text-sm font-semibold">{audit.timestamp} · {auditId} · {audit.result} · {audit.deletedSessionCount} deleted</summary><pre className="mt-2 overflow-x-auto rounded bg-slate-950 p-3 text-xs text-slate-100">{JSON.stringify(audit, null, 2)}</pre></details>; })}{!cleanupAudits.length && <p className="text-sm text-slate-500">No controlled cleanup has been attempted.</p>}</div></Panel><Panel title="Local Debug Logs" action={<div className="flex flex-wrap gap-2"><Button variant="outline" disabled={!logs.length} onClick={() => downloadJson("latest-dataset-debug-log.json", logs[0])}>Download Latest Audit JSON</Button><Button variant="outline" disabled={!logs.length} onClick={() => downloadJson("all-dataset-debug-logs.json", logs)}>Download All Debug Logs JSON</Button><Button variant="destructive" disabled={!logs.length} onClick={() => { if (window.confirm("Clear local debugger logs? Dataset records will not be affected.")) { clearDebugLogs(); setLogs([]); } }}><Trash2 className="mr-1 h-4 w-4" />Clear Debug Logs</Button></div>}><div className="space-y-2">{logs.map(log => <details key={log.id} className="rounded-lg border p-3"><summary className="cursor-pointer text-sm font-semibold">{log.timestamp} · {log.action} · {log.result}</summary><pre className="mt-2 overflow-x-auto rounded bg-slate-950 p-3 text-xs text-slate-100">{JSON.stringify(log, null, 2)}</pre></details>)}{!logs.length && <p className="text-sm text-slate-500">No debugger actions logged.</p>}</div></Panel></TabsContent>
    </Tabs>
  </div>;
}
