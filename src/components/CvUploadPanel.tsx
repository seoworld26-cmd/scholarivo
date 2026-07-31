import { useState } from "react";
import { FileText, Upload } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useProfileMedia } from "@/hooks/useProfileMedia";
import { parseCvDocument, readCvParseDiagnostics } from "@/lib/cvParsingService";

export function CvUploadPanel() {
  const { cvMeta, uploadCV, downloadCV, cvStorageMode } = useProfileMedia();
  const [busy, setBusy] = useState(false);
  const [latest, setLatest] = useState(() => readCvParseDiagnostics()[0] || null);
  const handleFile = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try {
      await uploadCV(file);
      const parsed = await parseCvDocument(file);
      setLatest(parsed.diagnostics);
      if (parsed.diagnostics.parseStatus === "failed") toast.warning("CV stored, but parsing was not available for this file type.");
      else toast.success(`${parsed.experienceCandidates.length} experience candidate(s) staged for review.`);
    } catch (error: any) {
      toast.error(error?.message || "The CV could not be stored or parsed.");
    } finally { setBusy(false); }
  };
  return <div className="rounded-xl border bg-card p-4"><div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start"><div><div className="flex items-center gap-2"><FileText className="h-5 w-5 text-primary" /><h2 className="font-semibold">Curriculum Vitae</h2></div><p className="mt-1 text-xs text-muted-foreground">{cvStorageMode === "local-development" ? "Local development stores the file in this browser and stages extracted experience for approval." : "Supabase CV upload is disabled until private-file sharing and signed-download policies pass staging validation."}</p></div><div className="flex gap-2"><label><input className="hidden" type="file" accept=".pdf,.doc,.docx,.txt,.md" disabled={busy || cvStorageMode !== "local-development"} onChange={event => { void handleFile(event.target.files?.[0]); event.target.value = ""; }} /><Button asChild disabled={busy || cvStorageMode !== "local-development"}><span><Upload className="mr-2 h-4 w-4" />{busy ? "Processing…" : "Upload CV"}</span></Button></label>{cvMeta?.dataUrl && <Button variant="outline" onClick={downloadCV}>Download stored CV</Button>}</div></div>{cvMeta && <p className="mt-3 text-xs"><strong>Stored:</strong> {cvMeta.name} · {new Date(cvMeta.uploadedAt).toLocaleString()}</p>}{latest && <div className="mt-3 rounded-lg bg-muted/40 p-3 text-xs"><div className="flex flex-wrap items-center gap-2"><Badge variant={latest.parseStatus === "failed" ? "destructive" : "secondary"}>{latest.parseStatus}</Badge><span>Parser {latest.parserVersion}</span><span>{latest.experienceCandidateCount} experience candidate(s)</span></div>{latest.warnings.length > 0 && <ul className="mt-2 list-disc pl-5 text-muted-foreground">{latest.warnings.map(warning => <li key={warning}>{warning}</li>)}</ul>}</div>}</div>;
}
