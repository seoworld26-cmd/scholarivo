export type CvParseStatus = "parsed" | "parsed_with_warnings" | "failed";
export type CvReviewStatus = "pending" | "approved" | "rejected" | "edited_and_approved";

export interface CvParseDiagnostics {
  id: string;
  filename: string;
  uploadedAt: string;
  parserVersion: string;
  parseStatus: CvParseStatus;
  rawExtractedTextAvailable: boolean;
  warnings: string[];
  experienceCandidateCount: number;
  educationCandidateCount: number;
}

export interface PendingExperienceCandidate {
  id: string;
  scholarId: string;
  sourceCvId: string;
  sourceFilename: string;
  jobTitle: string;
  organisation: string;
  location: string;
  startDate: string;
  endDate: string | null;
  isCurrent: boolean;
  description: string;
  confidence: number;
  parseWarnings: string[];
  reviewStatus: CvReviewStatus;
  createdAt: string;
  reviewedAt: string | null;
}

export interface ParsedCvDocument {
  diagnostics: CvParseDiagnostics;
  rawText: string | null;
  experienceCandidates: PendingExperienceCandidate[];
  educationCandidates: unknown[];
}

const PARSER_VERSION = "local-text-cv-parser/1.0";
const DIAGNOSTICS_KEY = "scholarivo_cv_parse_diagnostics_v1";
const PENDING_EXPERIENCE_KEY = "scholarivo_pending_experience_v1";
const EXPERIENCE_AUDIT_KEY = "scholarivo_experience_review_audit_v1";

function normalizeLine(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function dateToken(value: string): string {
  const match = value.match(/(?:19|20)\d{2}(?:-(?:0[1-9]|1[0-2]))?/);
  return match?.[0] || "";
}

export function extractExperienceCandidates(rawText: string, sourceCvId: string, sourceFilename: string): PendingExperienceCandidate[] {
  const lines = rawText.split(/\r?\n/).map(normalizeLine).filter(Boolean);
  const start = lines.findIndex(line => /^(professional\s+)?experience|employment( history)?|work history$/i.test(line));
  if (start < 0) return [];
  const section = lines.slice(start + 1);
  const stop = section.findIndex(line => /^(education|publications|research|awards|skills|references)$/i.test(line));
  const experienceLines = (stop >= 0 ? section.slice(0, stop) : section).slice(0, 80);
  const candidates: PendingExperienceCandidate[] = [];
  for (let index = 0; index < experienceLines.length; index += 1) {
    const line = experienceLines[index];
    const parts = line.split(/\s*[|•]\s*/).map(normalizeLine).filter(Boolean);
    const dateRange = line.match(/((?:19|20)\d{2}(?:-(?:0[1-9]|1[0-2]))?)\s*(?:–|-|to)\s*(Present|Current|(?:19|20)\d{2}(?:-(?:0[1-9]|1[0-2]))?)/i);
    if (parts.length < 2 && !dateRange) continue;
    const withoutDates = parts.filter(part => !/(?:19|20)\d{2}|present|current/i.test(part));
    const jobTitle = withoutDates[0] || "";
    const organisation = withoutDates[1] || "";
    if (!jobTitle || !organisation) continue;
    const isCurrent = /present|current/i.test(dateRange?.[2] || "");
    candidates.push({
      id: crypto.randomUUID(), scholarId: "local_owner_muhammad_ahmad", sourceCvId, sourceFilename,
      jobTitle, organisation, location: withoutDates[2] || "", startDate: dateToken(dateRange?.[1] || ""),
      endDate: isCurrent ? null : dateToken(dateRange?.[2] || ""), isCurrent,
      description: experienceLines[index + 1] && !/(?:19|20)\d{2}/.test(experienceLines[index + 1]) ? experienceLines[index + 1] : "",
      confidence: parts.length >= 3 && dateRange ? 0.85 : 0.65,
      parseWarnings: dateRange ? [] : ["Dates were not confidently identified."], reviewStatus: "pending",
      createdAt: new Date().toISOString(), reviewedAt: null,
    });
  }
  return candidates;
}

export function extractEducationCandidates(_rawText: string): unknown[] {
  return [];
}

export async function parseCvDocument(file: File): Promise<ParsedCvDocument> {
  const id = crypto.randomUUID();
  const uploadedAt = new Date().toISOString();
  const isPlainText = file.type.startsWith("text/") || /\.(txt|md)$/i.test(file.name);
  let rawText: string | null = null;
  const warnings: string[] = [];
  if (isPlainText) rawText = await file.text();
  else warnings.push("No PDF/DOC/DOCX text-extraction library is installed. The CV was stored, but candidate extraction was not attempted.");
  const experienceCandidates = rawText ? extractExperienceCandidates(rawText, id, file.name) : [];
  const educationCandidates = rawText ? extractEducationCandidates(rawText) : [];
  if (rawText && !experienceCandidates.length) warnings.push("No structured Experience section could be extracted. Add experience manually or upload a text CV using 'Title | Organisation | dates' lines.");
  const diagnostics: CvParseDiagnostics = {
    id, filename: file.name, uploadedAt, parserVersion: PARSER_VERSION,
    parseStatus: !rawText ? "failed" : warnings.length ? "parsed_with_warnings" : "parsed",
    rawExtractedTextAvailable: !!rawText, warnings,
    experienceCandidateCount: experienceCandidates.length, educationCandidateCount: educationCandidates.length,
  };
  saveCvParseDiagnostics(diagnostics);
  if (experienceCandidates.length) savePendingExperienceCandidates([...readPendingExperienceCandidates(), ...experienceCandidates]);
  return { diagnostics, rawText, experienceCandidates, educationCandidates };
}

export function readCvParseDiagnostics(): CvParseDiagnostics[] {
  try { return JSON.parse(localStorage.getItem(DIAGNOSTICS_KEY) || "[]"); } catch { return []; }
}
export function saveCvParseDiagnostics(item: CvParseDiagnostics): void {
  localStorage.setItem(DIAGNOSTICS_KEY, JSON.stringify([item, ...readCvParseDiagnostics()].slice(0, 20)));
}
export function readPendingExperienceCandidates(): PendingExperienceCandidate[] {
  try { return JSON.parse(localStorage.getItem(PENDING_EXPERIENCE_KEY) || "[]"); } catch { return []; }
}
export function savePendingExperienceCandidates(items: PendingExperienceCandidate[]): void {
  localStorage.setItem(PENDING_EXPERIENCE_KEY, JSON.stringify(items));
}
export function appendExperienceAudit(action: string, recordId: string, detail: string): void {
  let entries: unknown[] = [];
  try { entries = JSON.parse(localStorage.getItem(EXPERIENCE_AUDIT_KEY) || "[]"); } catch { entries = []; }
  localStorage.setItem(EXPERIENCE_AUDIT_KEY, JSON.stringify([{ id: crypto.randomUUID(), timestamp: new Date().toISOString(), action, recordId, detail }, ...entries].slice(0, 100)));
}
export function normalizedExperienceIdentity(record: { position?: string; role?: string; jobTitle?: string; organisation?: string; company?: string; startDate?: string; start?: string; endDate?: string | null; end?: string | null }): string {
  const normalize = (value: unknown) => String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  return [normalize(record.position || record.role || record.jobTitle), normalize(record.organisation || record.company), record.startDate || record.start || "", record.endDate || record.end || ""].join("|");
}
