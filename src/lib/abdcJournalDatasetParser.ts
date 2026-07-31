import type { JournalDatasetRecord, JournalValidationReport, ParsedJournalDataset } from "@/lib/journalDatasetRegistry";
import { createSchemaFingerprint, normalizeSpreadsheetCell, normalizeSpreadsheetHeader, readSpreadsheet, type SpreadsheetDocument, type SpreadsheetSheet } from "@/lib/genericSpreadsheetReader";

export const ABDC_PARSER_NAME = "ABDC Import Adapter";
export const ABDC_PARSER_VERSION = "2.0.0";
export const ABDC_VALIDATION_RULES_VERSION = "2.0.0";

export type AbdcField = "journalTitle" | "publisher" | "issn" | "eissn" | "abdcRank" | "forCode" | "yearInception";
export type AbdcColumnMappings = Partial<Record<AbdcField, number>>;
export interface AbdcImportProfile {
  id: string; sourceType: "abdc"; profileName: string; fileType: string; worksheetPattern: string; headerRowRule: number;
  columnMappings: AbdcColumnMappings; mappingHeaderNames: Partial<Record<AbdcField, string>>; ratingValueMappings: Record<string, string>;
  schemaFingerprint: string; parserVersion: string; createdAt: string; updatedAt: string; lastUsedAt: string;
}
export interface AbdcWorkbookInspection {
  worksheetName: string; worksheetCandidates: string[]; headerRow: number; detectedHeaders: string[]; ratingHeader: string;
  ratingYear?: number; firstDataRow: number; lastDataRow: number; possibleRevisionDate?: string; fileType: string;
  columnMappings: AbdcColumnMappings; automaticMappingConfidence: number; schemaClassification: "Exact known schema" | "Compatible known schema" | "New schema requiring review" | "Unsupported schema";
  mappingRequired: boolean; schemaFingerprint: string; detectedEditionYears: { form: number; worksheet?: number; rating?: number; title?: number; filename?: number };
  editionConflicts: number[]; appliedImportProfile?: AbdcImportProfile; parserName: string; parserVersion: string;
}
export interface AbdcParseOptions {
  editionYear: number; worksheetName?: string; headerRow?: number; columnMappings?: AbdcColumnMappings;
  importProfileId?: string; automaticMappingConfidence?: number; manualMappingUsed?: boolean; editionConflictConfirmed?: boolean;
  ratingValueMappings?: Record<string, string>;
}

export const ABDC_HEADER_SYNONYMS: Record<AbdcField, string[]> = {
  journalTitle: ["Journal Title", "Journal Name", "Source Title", "Source Name", "Publication Title", "Publication Name", "Title"],
  publisher: ["Publisher", "Publisher Name", "Publishing Organisation", "Publishing Organization"],
  issn: ["ISSN", "Print ISSN", "pISSN", "ISSN Print", "Print Identifier"],
  eissn: ["ISSNOnline", "ISSN Online", "Online ISSN", "eISSN", "E-ISSN", "Electronic ISSN", "Electronic Identifier"],
  abdcRank: ["ABDC Rating", "ABDC Rank", "ABDC Classification", "Journal Rating", "Journal Rank", "Rating", "Rank", "Classification"],
  forCode: ["FoR", "FoR Code", "Field of Research", "Field of Research Code", "Research Field"],
  yearInception: ["Year Inception", "Inception Year", "Start Year", "Established Year"],
};
const normalizedSynonyms = Object.fromEntries(Object.entries(ABDC_HEADER_SYNONYMS).map(([field, values]) => [field, new Set(values.map(normalizeSpreadsheetHeader))])) as Record<AbdcField, Set<string>>;
const ratingHeaderYear = (value: unknown) => Number(normalizeSpreadsheetCell(value).match(/^(\d{4})\s*rating$/i)?.[1] || 0) || undefined;
const yearFromText = (value: unknown) => Number(normalizeSpreadsheetCell(value).match(/\b((?:19|20)\d{2})\b/)?.[1] || 0) || undefined;
const titleKey = (value: unknown) => normalizeSpreadsheetCell(value).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export const normalizeAbdcCell = normalizeSpreadsheetCell;
export const normalizeAbdcRank = (value: unknown, customMappings: Record<string, string> = {}): "A*" | "A" | "B" | "C" | "" => {
  const source = normalizeAbdcCell(value); const mapped = customMappings[source] ?? source;
  const clean = mapped.toUpperCase().replace(/[._-]+/g, " ").replace(/\s+/g, " ").trim();
  if (/^A\s*\*$/.test(clean) || /^A\s*STAR$/.test(clean)) return "A*";
  return clean === "A" || clean === "B" || clean === "C" ? clean : "";
};
type IssnResult = { normalized: string; warning?: string; checksumValid?: boolean };
export const inspectAbdcIssn = (value: unknown): IssnResult => {
  const raw = normalizeAbdcCell(value); if (!raw) return { normalized: "" };
  const clean = raw.toUpperCase().replace(/[^0-9X]/g, ""); if (!/^[0-9]{7}[0-9X]$/.test(clean)) return { normalized: "", warning: `Malformed ISSN: ${raw}` };
  const normalized = `${clean.slice(0, 4)}-${clean.slice(4)}`; const total = clean.slice(0, 7).split("").reduce((sum, digit, index) => sum + Number(digit) * (8 - index), 0) + (clean[7] === "X" ? 10 : Number(clean[7]));
  const checksumValid = total % 11 === 0; return checksumValid ? { normalized, checksumValid } : { normalized, checksumValid, warning: `ISSN checksum warning: ${normalized}` };
};

const possibleRevisionDate = (filename: string) => {
  const match = filename.match(/(?:^|\D)(\d{2})(\d{2})(\d{2})(?:\D|$)/); if (!match) return undefined;
  const [, day, month, year] = match; const fullYear = Number(year) >= 70 ? `19${year}` : `20${year}`; const date = new Date(`${fullYear}-${month}-${day}T00:00:00`);
  return Number.isNaN(date.getTime()) || date.getDate() !== Number(day) ? undefined : `${fullYear}-${month}-${day}`;
};

function detectMappings(row: unknown[]): AbdcColumnMappings {
  const mappings: AbdcColumnMappings = {};
  row.forEach((value, index) => {
    const header = normalizeSpreadsheetHeader(value); const dynamicRating = ratingHeaderYear(value);
    (Object.keys(normalizedSynonyms) as AbdcField[]).forEach(field => { if (mappings[field] === undefined && (normalizedSynonyms[field].has(header) || (field === "abdcRank" && dynamicRating))) mappings[field] = index; });
  });
  return mappings;
}
const mappingScore = (mapping: AbdcColumnMappings) => (mapping.journalTitle !== undefined ? 35 : 0) + (mapping.abdcRank !== undefined ? 35 : 0) + (mapping.issn !== undefined || mapping.eissn !== undefined ? 12 : 0) + (mapping.publisher !== undefined ? 8 : 0) + (mapping.forCode !== undefined ? 5 : 0) + (mapping.yearInception !== undefined ? 5 : 0);
const sheetYear = (name: string) => yearFromText(name);
const profileKey = "scholarivo_abdc_import_profiles";
export const listAbdcImportProfiles = (): AbdcImportProfile[] => { try { return typeof localStorage === "undefined" ? [] : JSON.parse(localStorage.getItem(profileKey) || "[]"); } catch { return []; } };
export const saveAbdcImportProfile = (profile: AbdcImportProfile) => { if (typeof localStorage === "undefined") return; const profiles = listAbdcImportProfiles().filter(item => item.id !== profile.id); localStorage.setItem(profileKey, JSON.stringify([...profiles, profile])); };

type Candidate = { sheet: SpreadsheetSheet; rowIndex: number; mappings: AbdcColumnMappings; score: number; headers: string[]; ratingYear?: number; ratingHeader: string };
function candidates(document: SpreadsheetDocument): Candidate[] {
  const result: Candidate[] = [];
  document.sheets.forEach(sheet => {
    for (let rowIndex = 0; rowIndex < Math.min(50, sheet.matrix.length); rowIndex++) {
      const row = sheet.matrix[rowIndex] || []; const mappings = detectMappings(row); const score = mappingScore(mappings);
      if (score >= 35) { const rankIndex = mappings.abdcRank; result.push({ sheet, rowIndex, mappings, score, headers: row.map(normalizeAbdcCell), ratingYear: rankIndex === undefined ? undefined : ratingHeaderYear(row[rankIndex]), ratingHeader: rankIndex === undefined ? "" : normalizeAbdcCell(row[rankIndex]) }); }
    }
  });
  return result;
}

function chooseCandidate(all: Candidate[], editionYear: number, requestedWorksheet?: string, requestedHeaderRow?: number) {
  const filtered = requestedWorksheet ? all.filter(item => item.sheet.name === requestedWorksheet) : all;
  if (requestedHeaderRow) return filtered.find(item => item.rowIndex + 1 === requestedHeaderRow);
  return [...filtered].sort((a, b) => {
    const priority = (item: Candidate) => item.sheet.name === `${editionYear} JQL` ? 1000 : item.sheet.name.toLowerCase().includes(String(editionYear)) && item.sheet.name.toLowerCase().includes("jql") ? 500 : item.ratingYear === editionYear ? 250 : 0;
    return priority(b) + b.score - priority(a) - a.score;
  })[0];
}

function applyProfile(candidate: Candidate, profiles: AbdcImportProfile[], fingerprint: string) {
  const profile = profiles.find(item => item.schemaFingerprint === fingerprint) || profiles.find(item => item.fileType && new RegExp(item.worksheetPattern, "i").test(candidate.sheet.name));
  if (!profile) return { profile: undefined, mappings: candidate.mappings };
  const normalizedHeaders = (candidate.sheet.matrix[candidate.rowIndex] || []).map(normalizeSpreadsheetHeader); const mappings = { ...candidate.mappings };
  (Object.keys(profile.mappingHeaderNames) as AbdcField[]).forEach(field => { const index = normalizedHeaders.indexOf(profile.mappingHeaderNames[field] || ""); if (index >= 0) mappings[field] = index; });
  return { profile, mappings };
}

export async function inspectAbdcWorkbook(file: File, editionYear: number, requestedWorksheet?: string, requestedHeaderRow?: number, profiles: AbdcImportProfile[] = listAbdcImportProfiles()): Promise<AbdcWorkbookInspection> {
  const document = await readSpreadsheet(file); const all = candidates(document); let candidate = chooseCandidate(all, editionYear, requestedWorksheet, requestedHeaderRow);
  if (!candidate) {
    const sheet = document.sheets.find(item => item.name === requestedWorksheet) || document.sheets[0];
    if (!sheet) throw new Error("The spreadsheet contains no readable worksheets.");
    const rowIndex = requestedHeaderRow ? Math.max(0, requestedHeaderRow - 1) : sheet.matrix.slice(0, 50).findIndex(row => row.some(value => normalizeAbdcCell(value)));
    const safeRowIndex = Math.max(0, rowIndex); const row = sheet.matrix[safeRowIndex] || []; const mappings = detectMappings(row);
    candidate = { sheet, rowIndex: safeRowIndex, mappings, score: mappingScore(mappings), headers: row.map(normalizeAbdcCell), ratingHeader: "" };
  }
  const worksheetCandidates = [...new Set(all.filter(item => item.score >= 70).map(item => item.sheet.name))]; let lastDataIndex = candidate.rowIndex;
  for (let index = candidate.rowIndex + 1; index < candidate.sheet.matrix.length; index++) if ((candidate.sheet.matrix[index] || []).some(value => normalizeAbdcCell(value))) lastDataIndex = index;
  const titleYear = candidate.sheet.matrix.slice(0, candidate.rowIndex).flat().map(value => /ABDC Journal Quality List/i.test(normalizeAbdcCell(value)) ? yearFromText(value) : undefined).find(Boolean);
  const filenameYear = yearFromText(file.name); const worksheetYear = sheetYear(candidate.sheet.name); const fingerprint = createSchemaFingerprint({ fileType: document.fileType, worksheetNames: document.sheets.map(sheet => sheet.name), headers: candidate.headers, requiredFields: Object.keys(candidate.mappings), ratingPatterns: candidate.ratingHeader ? [candidate.ratingHeader] : [], rowCount: candidate.sheet.rowCount, columnCount: candidate.sheet.columnCount });
  const applied = applyProfile(candidate, profiles, fingerprint); const confidence = mappingScore(applied.mappings); const requiredMapped = applied.mappings.journalTitle !== undefined && applied.mappings.abdcRank !== undefined;
  const schemaClassification = applied.profile?.schemaFingerprint === fingerprint ? "Exact known schema" : applied.profile ? "Compatible known schema" : confidence >= 90 ? "Compatible known schema" : confidence >= 70 ? "New schema requiring review" : "Unsupported schema";
  const detected = [worksheetYear, candidate.ratingYear, titleYear, filenameYear].filter(Boolean) as number[]; const editionConflicts = [...new Set(detected.filter(year => year !== editionYear))];
  return { worksheetName: candidate.sheet.name, worksheetCandidates: worksheetCandidates.length ? worksheetCandidates : document.sheets.map(sheet => sheet.name), headerRow: candidate.rowIndex + 1, detectedHeaders: candidate.headers, ratingHeader: candidate.ratingHeader, ratingYear: candidate.ratingYear, firstDataRow: candidate.rowIndex + 2, lastDataRow: lastDataIndex + 1, possibleRevisionDate: possibleRevisionDate(file.name), fileType: document.fileType, columnMappings: applied.mappings, automaticMappingConfidence: confidence, schemaClassification, mappingRequired: !requiredMapped || confidence < 70, schemaFingerprint: fingerprint, detectedEditionYears: { form: editionYear, worksheet: worksheetYear, rating: candidate.ratingYear, title: titleYear, filename: filenameYear }, editionConflicts, appliedImportProfile: applied.profile, parserName: ABDC_PARSER_NAME, parserVersion: ABDC_PARSER_VERSION };
}

export function createAbdcImportProfile(inspection: AbdcWorkbookInspection, profileName: string): AbdcImportProfile {
  const now = new Date().toISOString(); const mappingHeaderNames: Partial<Record<AbdcField, string>> = {};
  (Object.keys(inspection.columnMappings) as AbdcField[]).forEach(field => { const index = inspection.columnMappings[field]; if (index !== undefined) mappingHeaderNames[field] = normalizeSpreadsheetHeader(inspection.detectedHeaders[index] || ""); });
  return { id: `abdc-profile-${crypto.randomUUID()}`, sourceType: "abdc", profileName, fileType: inspection.fileType, worksheetPattern: inspection.worksheetName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), headerRowRule: inspection.headerRow, columnMappings: inspection.columnMappings, mappingHeaderNames, ratingValueMappings: {}, schemaFingerprint: inspection.schemaFingerprint, parserVersion: ABDC_PARSER_VERSION, createdAt: now, updatedAt: now, lastUsedAt: now };
}

export async function parseAbdcJournalDataset(file: File, editionId: string, options: AbdcParseOptions): Promise<ParsedJournalDataset> {
  const document = await readSpreadsheet(file); const inspection = await inspectAbdcWorkbook(file, options.editionYear, options.worksheetName, options.headerRow); const sheet = document.sheets.find(item => item.name === inspection.worksheetName)!;
  const mappings = options.columnMappings || inspection.columnMappings; const manualMappingUsed = options.manualMappingUsed ?? Boolean(options.columnMappings); const titleColumn = mappings.journalTitle; const rankColumn = mappings.abdcRank;
  if (titleColumn === undefined || rankColumn === undefined) throw new Error("Column Mapping Required: journal title and ABDC rank must be mapped before validation.");
  if (inspection.editionConflicts.length && !options.editionConflictConfirmed) throw new Error(`Edition conflict requires confirmation. Detected values: ${JSON.stringify(inspection.detectedEditionYears)}.`);
  const records: JournalDatasetRecord[] = []; let invalidRows = 0, missingTitles = 0, unrecognizedValues = 0, missingIssns = 0, invalidIssnValues = 0; const counts: Record<string, number> = {}; const unknownRankFrequencies: Record<string, number> = {}; const identifierRows = new Map<string, JournalDatasetRecord[]>();
  for (let matrixIndex = inspection.headerRow; matrixIndex < inspection.lastDataRow; matrixIndex++) {
    const row = sheet.matrix[matrixIndex] || []; const rawTitle = row[titleColumn]; const title = normalizeAbdcCell(rawTitle); const rawRank = row[rankColumn]; const normalizedRankText = normalizeAbdcCell(rawRank); const abdcRank = normalizeAbdcRank(rawRank, options.ratingValueMappings);
    const rowHasContent = [rawTitle, rawRank, mappings.issn === undefined ? "" : row[mappings.issn], mappings.eissn === undefined ? "" : row[mappings.eissn]].some(value => normalizeAbdcCell(value)); if (!rowHasContent) continue;
    if (!title) missingTitles++; if (!abdcRank) { unrecognizedValues++; if (normalizedRankText) unknownRankFrequencies[normalizedRankText] = (unknownRankFrequencies[normalizedRankText] || 0) + 1; }
    if (!title || !abdcRank) { invalidRows++; continue; }
    const print = inspectAbdcIssn(mappings.issn === undefined ? "" : row[mappings.issn]); const online = inspectAbdcIssn(mappings.eissn === undefined ? "" : row[mappings.eissn]); const validationWarnings = [print.warning, online.warning].filter(Boolean) as string[]; const issns = [...new Set([print.normalized, online.normalized].filter(Boolean))];
    if (!issns.length) missingIssns++; if (validationWarnings.length) invalidIssnValues += validationWarnings.length;
    const identifierQuality: JournalDatasetRecord["identifierQuality"] = !issns.length ? (validationWarnings.length ? "identifier_warning" : "title_only") : validationWarnings.length || print.checksumValid === false || online.checksumValid === false ? "identifier_warning" : "format_valid_identifier";
    if (identifierQuality === "title_only") validationWarnings.push("No ISSN/eISSN supplied; title-only matching requires manual review.");
    const rowNumber = matrixIndex + 1; const value = (field: AbdcField) => mappings[field] === undefined ? "" : row[mappings[field]!];
    const record: JournalDatasetRecord = { id: `${editionId}:${rowNumber}`, editionId, sourceType: "abdc", rowNumber, title, titleKey: titleKey(title), issns, printIssn: print.normalized || undefined, eissn: online.normalized || undefined, indexes: [], publisher: normalizeAbdcCell(value("publisher")), abdcRank, fieldCode: normalizeAbdcCell(value("forCode")), yearInception: normalizeAbdcCell(value("yearInception")), identifierQuality, validationStatus: validationWarnings.length ? "valid_with_warning" : "valid", validationWarnings, sourceRowNumbers: [rowNumber], raw: { journalTitle: rawTitle, publisher: value("publisher"), issn: value("issn"), eissn: value("eissn"), yearInception: value("yearInception"), forCode: value("forCode"), abdcRank: rawRank } };
    records.push(record); counts[abdcRank] = (counts[abdcRank] || 0) + 1; issns.forEach(identifier => { const matches = identifierRows.get(identifier) || []; matches.push(record); identifierRows.set(identifier, matches); });
  }
  let duplicateIssns = 0; identifierRows.forEach((matches, identifier) => { if (matches.length < 2) return; duplicateIssns += matches.length - 1; const identities = new Set(matches.map(record => `${record.titleKey}|${titleKey(record.publisher)}`)); matches.forEach(record => { const warning = identities.size > 1 ? `Duplicate identifier ${identifier} is associated with conflicting identities; manual review required.` : `Duplicate identifier ${identifier} occurs in ${matches.length} source rows.`; record.validationWarnings = [...new Set([...(record.validationWarnings || []), warning])]; record.validationStatus = "valid_with_warning"; }); });
  const warningRows = records.filter(record => record.validationStatus === "valid_with_warning").length; const titleOnlyRecords = records.filter(record => record.identifierQuality === "title_only").length; const totalRows = records.length + invalidRows; const unfamiliarShare = totalRows ? unrecognizedValues / totalRows : 1; const rankingSystemReviewRequired = unfamiliarShare >= 0.2;
  const expectedCounts = options.editionYear === 2025 ? { "A*": 219, A: 630, B: 860, C: 940 } : null; const regressionMismatch = expectedCounts && Object.entries(expectedCounts).some(([rank, expected]) => (counts[rank] || 0) !== expected);
  const missingOptionalFields = (["publisher", "issn", "eissn", "forCode", "yearInception"] as AbdcField[]).filter(field => mappings[field] === undefined);
  const blockingErrors = [...(inspection.mappingRequired && !manualMappingUsed ? ["Column mapping confidence is too low; owner review is required."] : []), ...(inspection.editionConflicts.length && !options.editionConflictConfirmed ? ["Edition-year conflict remains unresolved."] : []), ...(rankingSystemReviewRequired ? ["Ranking system review required: unfamiliar classification values are too frequent."] : [])];
  const warnings = [...(missingOptionalFields.length ? [`Optional columns not mapped: ${missingOptionalFields.join(", ")}.`] : []), ...(warningRows ? [`${warningRows} valid records contain identifier or duplicate warnings.`] : []), ...(titleOnlyRecords ? [`${titleOnlyRecords} valid records are title-only and require manual matching.`] : []), ...(duplicateIssns ? [`${duplicateIssns} repeated identifier occurrences require review; source rows were retained.`] : []), ...(regressionMismatch ? ["2025 ranking totals differ from the official regression baseline (A* 219, A 630, B 860, C 940)."] : [])];
  const report: JournalValidationReport = { totalRows, validRows: records.length, invalidRows, duplicateIssns, missingIssns, missingTitles, invalidIssnValues, unrecognizedValues, counts, warnings, canonicalJournalCount: records.length, detectedHeaders: inspection.detectedHeaders, worksheetName: inspection.worksheetName, worksheetCandidates: inspection.worksheetCandidates, headerRow: inspection.headerRow, firstDataRow: inspection.firstDataRow, lastDataRow: inspection.lastDataRow, ratingHeader: inspection.ratingHeader, detectedEditionYear: inspection.ratingYear || options.editionYear, warningRows, titleOnlyRecords, identifierWarningRows: records.filter(record => record.identifierQuality === "identifier_warning").length, duplicateIdentifierWarnings: duplicateIssns, normalizedRecordCount: records.length, possibleRevisionDate: inspection.possibleRevisionDate, blockingErrors, schemaFingerprint: inspection.schemaFingerprint, schemaClassification: rankingSystemReviewRequired ? "Ranking system review required" : inspection.schemaClassification, automaticMappingConfidence: options.automaticMappingConfidence ?? inspection.automaticMappingConfidence, manualMappingUsed, importProfileId: options.importProfileId || inspection.appliedImportProfile?.id, importProfileName: inspection.appliedImportProfile?.profileName, parserName: ABDC_PARSER_NAME, parserVersion: ABDC_PARSER_VERSION, validationRulesVersion: ABDC_VALIDATION_RULES_VERSION, columnMappings: mappings, detectedEditionYears: inspection.detectedEditionYears, unknownRankFrequencies, missingOptionalFields, mappingRequired: inspection.mappingRequired };
  return { records, preview: records.slice(0, 50), report };
}
