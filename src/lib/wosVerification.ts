import Papa from "papaparse";
import { initDB } from "@/lib/rankingDatabase";
import { notifyJournalQualityChanged } from "@/lib/journalQualityResolver";

export type WosIndex = "SCIE" | "SSCI" | "ESCI" | "AHCI";
export type WosChangeType = "accepted" | "cease" | "production_delisting" | "editorial_delisting" | "title_change";
export type WosVerificationLevel = "A" | "B" | "C" | "D" | "E";

export interface WosChangeImport { id: string; filename: string; checksum?: string; effectivePeriod?: string; editionLabel: string; uploadedAt: string; uploadedBy: string; validatedAt?: string; appliedAt?: string; eventCount?: number; acceptedCount?: number; ceasedCount?: number; delistedCount?: number; titleChangeCount?: number; status?: "validated" | "applied" | "reversed"; precedingChangeImportId?: string; recordCount: number; warnings: string[]; }
export interface WosCoverageEvent { id: string; importId: string; canonicalJournalId: string; journalTitle: string; issn?: string; eissn?: string; publisher?: string; indexes: WosIndex[]; changeType: WosChangeType; eventType?: WosChangeType; collection?: WosIndex[]; effectivePeriod: string; effectiveFrom?: string; effectiveTo?: string; notes: string; sourceLevel: "B"; source: "Official Clarivate Monthly Changes"; sourceFile?: string; sourcePeriod?: string; createdAt: string; appliedAt?: string; }
export interface WosEvidence { id: string; canonicalJournalId: string; journalTitle: string; issn?: string; eissn?: string; publicationIds: Array<string | number>; officialReference: string; claimedIndexes: WosIndex[]; notes: string; attachment?: Blob; attachmentName?: string; submittedBy: string; submittedAt: string; status: "pending_owner_review" | "approved" | "rejected" | "clarification_requested" | "not_found" | "deferred"; reviewedBy?: string; reviewedAt?: string; decisionNotes?: string; }
export interface WosVerificationAudit { id: string; canonicalJournalId: string; journalTitle: string; issn?: string; eissn?: string; indexes: WosIndex[]; verificationLevel: "C"; source: "Official Master Journal List"; sourceReference: string; sourcePageReference?: string; identityMatched: boolean; verifiedBy: string; verifiedAt: string; status: "current" | "historical"; evidenceId?: string; }
export interface ParsedWosChanges { events: Omit<WosCoverageEvent, "id" | "importId" | "canonicalJournalId" | "createdAt">[]; invalidRows: number; warnings: string[]; counts: Record<string, number>; preview: Array<Record<string, unknown>>; }
export interface WosBadgeResolution { coverage: boolean; indexes: WosIndex[]; level?: WosVerificationLevel; source?: string; sourceEdition?: string; status?: string; verifiedAt?: string; lastChecked?: string; canonicalJournalId?: string; }
export interface WosQueueItem extends WosBadgeResolution { journalTitle: string; issn?: string; eissn?: string; publicationCount: number; scholarCount: number; matchMethod: "exact_issn" | "normalized_title"; newestPublicationAt: string; lastChecked?: string; evidence: WosEvidence[]; }

const INDEX_NAMES: Record<string, WosIndex> = { "science citation index expanded": "SCIE", scie: "SCIE", "social sciences citation index": "SSCI", ssci: "SSCI", "emerging sources citation index": "ESCI", esci: "ESCI", "arts humanities citation index": "AHCI", "arts and humanities citation index": "AHCI", ahci: "AHCI" };
const normalize = (value: unknown) => String(value ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const normalizeHeader = (value: unknown) => String(value ?? "").replace(/^\uFEFF/, "").toLowerCase().replace(/[^a-z0-9]+/g, "").trim();
const normalizeIssn = (value: unknown) => { const clean = String(value ?? "").toUpperCase().replace(/[^0-9X]/g, ""); return /^[0-9]{7}[0-9X]$/.test(clean) ? clean : ""; };
const get = (row: Record<string, unknown>, aliases: string[]) => { for (const alias of aliases) { const value = row[normalizeHeader(alias)]; if (value !== undefined && String(value).trim()) return String(value).trim(); } return ""; };
const requestResult = <T>(request: IDBRequest<T>) => new Promise<T>((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
const txDone = (tx: IDBTransaction) => new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); });
const getAll = async <T>(storeName: string): Promise<T[]> => { const db = await initDB(); return requestResult(db.transaction(storeName, "readonly").objectStore(storeName).getAll()); };
const putAll = async (storeName: string, values: Array<Record<string, unknown>>) => { const db = await initDB(); const tx = db.transaction(storeName, "readwrite"); const store = tx.objectStore(storeName); values.forEach(value => store.put(value)); await txDone(tx); };

const rowsFromFile = async (file: File) => {
  const extension = file.name.split(".").pop()?.toLowerCase(); let matrix: unknown[][];
  if (extension === "xls" || extension === "xlsx") { const XLSX = await import("xlsx"); const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" }); matrix = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[workbook.SheetNames[0]], { header: 1, defval: "", blankrows: false }); }
  else { const parsed = Papa.parse<unknown[]>(await file.text(), { skipEmptyLines: true, delimiter: "" }); if (parsed.errors.length && !parsed.data.length) throw new Error(parsed.errors[0].message); matrix = parsed.data; }
  if (matrix.length < 2) throw new Error("A header row and at least one change row are required."); const headers = matrix[0].map(normalizeHeader);
  return matrix.slice(1).map(values => Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""])));
};

export const parseWosIndexes = (value: unknown): WosIndex[] => {
  const source = normalize(value); const result = new Set<WosIndex>();
  for (const [name, index] of Object.entries(INDEX_NAMES)) {
    const matches = name.length <= 4 ? new RegExp(`(^| )${name}( |$)`).test(source) : source.includes(name);
    if (matches) result.add(index);
  }
  return [...result];
};
const parseChange = (value: unknown): WosChangeType | null => { const clean = normalize(value); if (clean === "accepted" || clean.includes("accept")) return "accepted"; if (clean === "cease" || clean.includes("ceased")) return "cease"; if (clean.includes("editorial de listing") || clean.includes("editorial delisting")) return "editorial_delisting"; if (clean.includes("production de listing") || clean.includes("production delisting")) return "production_delisting"; if (clean.includes("title change")) return "title_change"; return null; };

export async function parseWosChangeFile(file: File, effectivePeriod: string): Promise<ParsedWosChanges> {
  const rows = await rowsFromFile(file); const events: ParsedWosChanges["events"] = []; const warnings: string[] = []; const counts: Record<string, number> = {}; let invalidRows = 0;
  rows.forEach(row => { const journalTitle = get(row, ["journal title", "title"]); const issn = normalizeIssn(get(row, ["issn", "print issn"])); const eissn = normalizeIssn(get(row, ["eissn", "e issn", "online issn"])); const indexes = parseWosIndexes(get(row, ["web of science core collection", "core collection", "collection", "index"])); const changeType = parseChange(get(row, ["coverage change", "change", "status"])); if (!journalTitle || (!issn && !eissn) || !changeType || (!indexes.length && changeType !== "title_change")) { invalidRows++; return; } counts[changeType] = (counts[changeType] || 0) + 1; indexes.forEach(index => counts[index] = (counts[index] || 0) + 1); if (changeType === "production_delisting") warnings.push(`${journalTitle}: Production De-listing requires owner review.`); events.push({ journalTitle, issn, eissn, publisher: get(row, ["publisher name", "publisher"]), indexes, changeType, effectivePeriod, notes: get(row, ["notes", "note"]), sourceLevel: "B", source: "Official Clarivate Monthly Changes" }); });
  return { events, invalidRows, warnings: [...new Set(warnings)], counts, preview: events.slice(0, 30) };
}

const registryJournalId = (journal: any) => journal?.id || "";
// Monthly changes are authoritative, but journal identity still has to be exact.
// A title-only candidate belongs in owner review and must never mutate coverage.
const findCanonical = (registry: any[], issn?: string, eissn?: string) => registry.find(journal => [issn, eissn].filter(Boolean).some(value => journal.issns?.includes(value)));

export async function applyWosChangeImport(parsed: ParsedWosChanges, metadata: Omit<WosChangeImport, "recordCount" | "warnings" | "appliedAt">) {
  const priorImports = await getAll<WosChangeImport>("wos_change_imports");
  if (metadata.checksum && priorImports.some(item => item.checksum === metadata.checksum && item.status !== "reversed")) throw new Error("This monthly change file has already been applied. Duplicate checksums are not permitted.");
  const latest = priorImports.filter(item => item.status === "applied" || item.appliedAt).sort((a, b) => (b.effectivePeriod || b.editionLabel).localeCompare(a.effectivePeriod || a.editionLabel))[0];
  const sequenceWarnings = latest && (metadata.effectivePeriod || metadata.editionLabel) <= (latest.effectivePeriod || latest.editionLabel) ? [`Out-of-sequence warning: ${metadata.effectivePeriod || metadata.editionLabel} is not later than the last applied period ${latest.effectivePeriod || latest.editionLabel}.`] : [];
  const registry = await getAll<any>("journal_registry"); const createdAt = new Date().toISOString(); const unresolved: string[] = []; const events: WosCoverageEvent[] = []; const relationships: Array<Record<string, unknown>> = []; const newJournals: Array<Record<string, unknown>> = [];
  parsed.events.forEach((event, index) => {
    let journal = findCanonical(registry, event.issn, event.eissn);
    if (!journal && event.changeType === "accepted") {
      const primaryIssn = event.issn || event.eissn!;
      journal = { id: `issn:${primaryIssn}`, title: event.journalTitle, titleKey: normalize(event.journalTitle), issns: [...new Set([event.issn, event.eissn].filter(Boolean))], classifications: [], updatedAt: createdAt };
      registry.push(journal); newJournals.push(journal);
    }
    if (!journal) { unresolved.push(event.journalTitle); return; }
    const closesCoverage = ["cease", "production_delisting", "editorial_delisting"].includes(event.changeType);
    const item: WosCoverageEvent = { ...event, id: `${metadata.id}:${index}`, importId: metadata.id, canonicalJournalId: registryJournalId(journal), eventType: event.changeType, collection: event.indexes, effectiveFrom: event.changeType === "accepted" ? event.effectivePeriod : undefined, effectiveTo: closesCoverage ? event.effectivePeriod : undefined, sourceFile: metadata.filename, sourcePeriod: event.effectivePeriod, appliedAt: createdAt, createdAt }; events.push(item);
    if (event.changeType === "title_change") relationships.push({ id: `${metadata.id}:title:${index}`, canonicalJournalId: journal.id, formerTitle: event.journalTitle, notes: event.notes, effectivePeriod: event.effectivePeriod, source: event.source, createdAt });
  });
  if (newJournals.length) await putAll("journal_registry", newJournals);
  await putAll("wos_coverage_events", events as unknown as Array<Record<string, unknown>>); if (relationships.length) await putAll("wos_title_relationships", relationships);
  await putAll("wos_change_imports", [{ ...metadata, effectivePeriod: metadata.effectivePeriod || metadata.editionLabel, precedingChangeImportId: latest?.id, recordCount: events.length, eventCount: events.length, acceptedCount: parsed.counts.accepted || 0, ceasedCount: parsed.counts.cease || 0, delistedCount: parsed.counts.production_delisting || 0, titleChangeCount: parsed.counts.title_change || 0, warnings: [...parsed.warnings, ...sequenceWarnings, ...(unresolved.length ? [`${unresolved.length} change rows could not be linked by exact ISSN/eISSN.`] : [])], appliedAt: createdAt, status: "applied" }]);
  notifyJournalQualityChanged("wos-change-applied");
  return { applied: events.length, unresolved: unresolved.length, warnings: parsed.warnings.length + sequenceWarnings.length, sequenceWarnings };
}

export async function listWosChangeImports() { return getAll<WosChangeImport>("wos_change_imports"); }
export async function listWosEvidence() { return getAll<WosEvidence>("wos_verification_evidence"); }
export async function submitWosEvidence(evidence: Omit<WosEvidence, "id" | "submittedAt" | "status">) { const item: WosEvidence = { ...evidence, id: `wos-evidence-${crypto.randomUUID()}`, submittedAt: new Date().toISOString(), status: "pending_owner_review" }; await putAll("wos_verification_evidence", [item as unknown as Record<string, unknown>]); return item; }
export async function updateWosEvidence(item: WosEvidence) { await putAll("wos_verification_evidence", [item as unknown as Record<string, unknown>]); }
export async function saveWosMjlAudit(audit: Omit<WosVerificationAudit, "id" | "verifiedAt" | "verificationLevel" | "source" | "identityMatched" | "status">) { if (!audit.indexes.length || (!audit.issn && !audit.eissn)) throw new Error("Official evidence and an ISSN/eISSN identity are required."); const item: WosVerificationAudit = { ...audit, id: `wos-audit-${crypto.randomUUID()}`, verifiedAt: new Date().toISOString(), verificationLevel: "C", source: "Official Master Journal List", identityMatched: true, status: "current" }; await putAll("wos_verification_audits", [item as unknown as Record<string, unknown>]); return item; }

export function getMjlSearchUrl(issn?: string, eissn?: string) { const identifier = issn || eissn || ""; const template = localStorage.getItem("scholarivo_mjl_search_url_template") || "https://mjl.clarivate.com/search-results?issn={issn}"; return template.replace("{issn}", encodeURIComponent(identifier)); }

export async function resolveWosBadges(publications: any[]): Promise<Map<string | number, WosBadgeResolution>> {
  const [registry, events, audits] = await Promise.all([getAll<any>("journal_registry"), getAll<WosCoverageEvent>("wos_coverage_events"), getAll<WosVerificationAudit>("wos_verification_audits")]); const result = new Map<string | number, WosBadgeResolution>();
  publications.forEach(publication => { const issns = [publication.issn, publication.eissn, publication.printIssn, publication.onlineIssn].map(normalizeIssn).filter(Boolean); const journal = registry.find(item => issns.some(issn => item.issns?.includes(issn))); if (!journal) return; const baseline = journal.classifications?.find((item: any) => item.sourceType === "web_of_science"); const journalEvents = events.filter(event => event.canonicalJournalId === journal.id); if (!baseline && !journalEvents.length) return; const activeByIndex = new Set<WosIndex>(); journalEvents.sort((a, b) => (a.sourcePeriod || a.effectivePeriod || a.createdAt).localeCompare(b.sourcePeriod || b.effectivePeriod || b.createdAt)).forEach(event => event.indexes.forEach(index => { if (event.changeType === "accepted") activeByIndex.add(index); if (["cease", "production_delisting", "editorial_delisting"].includes(event.changeType)) activeByIndex.delete(index); })); const audit = audits.filter(item => item.canonicalJournalId === journal.id && item.status === "current").sort((a, b) => b.verifiedAt.localeCompare(a.verifiedAt))[0]; const levelA = (baseline?.capabilities?.indexClassification ? baseline.indexes : []) as WosIndex[]; const indexes = [...new Set<WosIndex>([...levelA, ...activeByIndex, ...(audit?.indexes || [])])]; result.set(publication.id, { coverage: true, indexes, level: audit ? "C" : activeByIndex.size ? "B" : levelA.length ? "A" : "D", source: audit?.source || (activeByIndex.size ? "Official Clarivate Monthly Changes" : baseline?.datasetMode === "coverage_only" ? "Web of Science Core baseline" : "Official complete index-list import"), sourceEdition: baseline?.editionId, status: indexes.length ? "current" : "coverage_only", verifiedAt: audit?.verifiedAt || journalEvents.at(-1)?.createdAt, canonicalJournalId: journal.id }); }); return result;
}

export async function buildWosVerificationQueue(publications: any[]): Promise<{ items: WosQueueItem[]; summary: Record<string, number | string> }> {
  const [resolutions, evidence, imports] = await Promise.all([resolveWosBadges(publications), listWosEvidence(), listWosChangeImports()]); const groups = new Map<string, WosQueueItem>();
  publications.forEach(publication => { const resolution = resolutions.get(publication.id); if (!resolution?.coverage || resolution.indexes.length || !resolution.canonicalJournalId) return; const key = resolution.canonicalJournalId; const item = groups.get(key) || { ...resolution, journalTitle: publication.journal || publication.source || "Unknown journal", issn: normalizeIssn(publication.issn || publication.printIssn), eissn: normalizeIssn(publication.eissn || publication.onlineIssn), publicationCount: 0, scholarCount: 0, matchMethod: publication.issn || publication.eissn ? "exact_issn" : "normalized_title", newestPublicationAt: "", evidence: evidence.filter(entry => entry.canonicalJournalId === key) }; item.publicationCount++; const scholars = new Set((item as any)._scholars || []); scholars.add(publication.scholarId || publication.userId || "local-scholar"); (item as any)._scholars = [...scholars]; item.scholarCount = scholars.size; item.newestPublicationAt = [item.newestPublicationAt, publication.updatedAt || publication.publicationDate || String(publication.year || "")].sort().at(-1) || ""; item.lastChecked = item.evidence.map(entry => entry.reviewedAt || entry.submittedAt).sort().at(-1); groups.set(key, item); });
  const items = [...groups.values()].sort((a, b) => b.publicationCount - a.publicationCount || b.scholarCount - a.scholarCount || (a.matchMethod === "exact_issn" ? -1 : 1) || b.newestPublicationAt.localeCompare(a.newestPublicationAt));
  const publicationJournalKey = (publication: any) => normalizeIssn(publication.issn || publication.eissn || publication.printIssn || publication.onlineIssn) || normalize(publication.journal || publication.source);
  const journalsUsed = new Set(publications.map(publicationJournalKey).filter(Boolean));
  const coveredJournals = new Set<string>(); const specificJournals = new Set<string>();
  publications.forEach(publication => { const resolution = resolutions.get(publication.id); if (!resolution?.canonicalJournalId) return; coveredJournals.add(resolution.canonicalJournalId); if (resolution.indexes.length) specificJournals.add(resolution.canonicalJournalId); });
  return { items, summary: { journalsUsed: journalsUsed.size, wosCovered: coveredJournals.size, specificallyClassified: specificJournals.size, coverageOnly: items.length, unresolved: Math.max(0, journalsUsed.size - coveredJournals.size), pendingEvidenceReviews: evidence.filter(item => item.status === "pending_owner_review").length, monthlyChangesLastApplied: imports.sort((a, b) => (b.appliedAt || "").localeCompare(a.appliedAt || ""))[0]?.appliedAt || "Never" } };
}
