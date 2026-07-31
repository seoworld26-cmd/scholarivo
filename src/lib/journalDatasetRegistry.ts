import Papa from "papaparse";
import { getAllJournalRankings, getRankingImports, initDB, saveJournalRankings, type JournalRanking, type RankingImport } from "@/lib/rankingDatabase";
import { normalizeJournalTitle, notifyJournalQualityChanged, type CanonicalJournal } from "@/lib/journalQualityResolver";
import { parseAbdcJournalDataset, type AbdcParseOptions } from "@/lib/abdcJournalDatasetParser";

export type JournalDatasetSource = "sjr" | "web_of_science" | "abdc" | "abs";
export type JournalDatasetStatus = "draft" | "uploaded" | "schema_detected" | "mapping_required" | "validating" | "validated" | "validated_with_warnings" | "active" | "failed" | "archived";
export type JournalDatasetMode = "coverage_only" | "full_index_classification";
export interface JournalDatasetCapabilities { journalCoverage: boolean; subjectCategories: boolean; indexClassification: boolean; }

export interface JournalDatasetEdition {
  id: string; sourceType: JournalDatasetSource; datasetName: string; editionYear: number;
  sourcePublicationDate: string; filename: string; fileType: string; fileSize: number; checksum: string;
  uploadedBy: string; uploadedAt: string; validatedAt?: string; activatedAt?: string; activatedBy?: string; archivedAt?: string;
  recordCount: number; validRecordCount: number; invalidRecordCount: number; status: JournalDatasetStatus;
  validationWarnings: string[]; notes: string; parserVersion: string;
  validationReport?: JournalValidationReport;
  datasetMode?: JournalDatasetMode; capabilities?: JournalDatasetCapabilities;
  sourceRowCount?: number; canonicalRecordCount?: number; mergedDuplicateRowCount?: number;
  parserName?: string; schemaFingerprint?: string; importProfileId?: string; automaticMappingConfidence?: number;
  manualMappingUsed?: boolean; validationRulesVersion?: string;
  effectiveFrom?: string; effectiveTo?: string; activationDate?: string; sourceUpdateDate?: string;
}

export interface JournalDatasetRecord {
  id: string; editionId: string; sourceType: JournalDatasetSource; rowNumber: number; title: string; abbreviatedTitle?: string;
  titleKey: string; issns: string[]; printIssn?: string; eissn?: string; issnL?: string; indexes: string[];
  publisher?: string; country?: string; coverageStart?: string; coverageEnd?: string; coverageStatus?: string;
  sjr?: number; quartile?: string; categories?: string; abdcRank?: string; fieldCode?: string; fieldName?: string;
  absGrade?: "1" | "2" | "3" | "4" | "4*"; subject?: string; raw: Record<string, unknown>;
  publisherAddress?: string; languages?: string[]; wosCategories?: string[]; datasetMode?: JournalDatasetMode;
  sourceRowNumbers?: number[]; createdAt?: string; updatedAt?: string;
  yearInception?: string; identifierQuality?: "verified_identifier" | "format_valid_identifier" | "identifier_warning" | "title_only";
  validationStatus?: "valid" | "valid_with_warning"; validationWarnings?: string[];
}

export interface JournalValidationReport {
  totalRows: number; validRows: number; invalidRows: number; duplicateIssns: number; missingIssns: number; missingTitles: number;
  unrecognizedValues: number; counts: Record<string, number>; warnings: string[];
  canonicalJournalCount?: number; mergedDuplicateRows?: number; invalidIssnValues?: number; subjectCategoryCount?: number;
  datasetMode?: JournalDatasetMode; capabilities?: JournalDatasetCapabilities; detectedHeaders?: string[];
  worksheetName?: string; worksheetCandidates?: string[]; headerRow?: number; firstDataRow?: number; lastDataRow?: number;
  ratingHeader?: string; detectedEditionYear?: number; warningRows?: number; titleOnlyRecords?: number; identifierWarningRows?: number;
  duplicateIdentifierWarnings?: number; normalizedRecordCount?: number; possibleRevisionDate?: string; blockingErrors?: string[];
  schemaFingerprint?: string; schemaClassification?: string; automaticMappingConfidence?: number; manualMappingUsed?: boolean;
  importProfileId?: string; importProfileName?: string; parserName?: string; parserVersion?: string; validationRulesVersion?: string;
  columnMappings?: Record<string, number>; detectedEditionYears?: Record<string, number | undefined>; unknownRankFrequencies?: Record<string, number>;
  missingOptionalFields?: string[]; mappingRequired?: boolean;
}

export interface ParsedJournalDataset { records: JournalDatasetRecord[]; preview: JournalDatasetRecord[]; report: JournalValidationReport; }

export const JOURNAL_SOURCE_CONFIG: Record<JournalDatasetSource, { name: string; shortName: string; description: string; accepts: string }> = {
  sjr: { name: "SJR / SCImago Journal Ranking", shortName: "SJR", description: "Provides SJR indicators, subject categories and Q1–Q4 quartiles.", accepts: ".csv,.xls,.xlsx" },
  web_of_science: { name: "Web of Science Journal Indexes", shortName: "Web of Science", description: "Provides verified Web of Science coverage classifications including SCIE, SSCI, ESCI and AHCI.", accepts: ".csv,.xls,.xlsx" },
  abdc: { name: "ABDC Journal Quality List", shortName: "ABDC", description: "Provides ABDC A*, A, B and C journal classifications.", accepts: ".csv,.xls,.xlsx" },
  abs: { name: "ABS Journal List", shortName: "ABS", description: "Provides Academic Journal Guide grades for business and management journals.", accepts: ".csv,.xls,.xlsx" },
};

const requestResult = <T>(request: IDBRequest<T>) => new Promise<T>((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
const transactionDone = (transaction: IDBTransaction) => new Promise<void>((resolve, reject) => { transaction.oncomplete = () => resolve(); transaction.onerror = () => reject(transaction.error); transaction.onabort = () => reject(transaction.error); });
const normalizeTitle = normalizeJournalTitle;
const normalizeIssn = (value: unknown) => { const clean = String(value ?? "").toUpperCase().replace(/[^0-9X]/g, ""); return /^[0-9]{7}[0-9X]$/.test(clean) ? clean : ""; };
const normalizeHeader = (value: unknown) => String(value ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "").trim();
const valueFor = (row: Record<string, unknown>, aliases: string[]) => { for (const alias of aliases) { const value = row[normalizeHeader(alias)]; if (value !== undefined && String(value).trim()) return String(value).trim(); } return ""; };

async function rowsFromFile(file: File): Promise<{ rows: Record<string, unknown>[]; detectedHeaders: string[] }> {
  const extension = file.name.split(".").pop()?.toLowerCase();
  let matrix: unknown[][];
  if (extension === "xls" || extension === "xlsx") {
    const XLSX = await import("xlsx");
    const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: "", blankrows: false });
  } else {
    const parsed = Papa.parse<unknown[]>(await file.text(), { skipEmptyLines: true, delimiter: "" });
    if (parsed.errors.length && !parsed.data.length) throw new Error(parsed.errors[0].message);
    matrix = parsed.data;
  }
  if (matrix.length < 2) throw new Error("A header row and at least one data row are required.");
  const detectedHeaders = matrix[0].map(value => String(value ?? "").replace(/^\uFEFF/, "").trim());
  const headers = detectedHeaders.map(normalizeHeader);
  return { detectedHeaders, rows: matrix.slice(1).map(values => Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""]))) };
}

export async function checksumFile(file: File) {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function parseJournalDataset(file: File, sourceType: JournalDatasetSource, editionId: string, options?: AbdcParseOptions): Promise<ParsedJournalDataset> {
  if (sourceType === "abdc") {
    if (!options?.editionYear) throw new Error("The ABDC edition year is required before validation.");
    return parseAbdcJournalDataset(file, editionId, options);
  }
  const parsedFile = await rowsFromFile(file); const rows = parsedFile.rows; const sourceRecords: JournalDatasetRecord[] = []; const seenIssns = new Set<string>();
  const normalizedHeaders = new Set(parsedFile.detectedHeaders.map(normalizeHeader));
  const wosIndexHeaders = ["web of science collection", "web of science index", "wos index", "index", "collection", "indexes", "edition", "scie", "ssci", "esci", "ahci"].map(normalizeHeader);
  const hasWosIndexClassification = sourceType === "web_of_science" && wosIndexHeaders.some(header => normalizedHeaders.has(header));
  const hasWosCategories = sourceType === "web_of_science" && ["web of science categories", "wos categories", "subject categories", "categories"].map(normalizeHeader).some(header => normalizedHeaders.has(header));
  const datasetMode: JournalDatasetMode | undefined = sourceType === "web_of_science" ? (hasWosIndexClassification ? "full_index_classification" : "coverage_only") : undefined;
  const capabilities: JournalDatasetCapabilities | undefined = sourceType === "web_of_science" ? { journalCoverage: true, subjectCategories: hasWosCategories, indexClassification: hasWosIndexClassification } : undefined;
  let duplicateIssns = 0, missingIssns = 0, missingTitles = 0, invalidRows = 0, invalidIssnValues = 0, unrecognizedValues = 0, validSourceRows = 0;
  const counts: Record<string, number> = {}; const allCategories = new Set<string>(); const createdAt = new Date().toISOString();
  rows.forEach((row, rowIndex) => {
    const title = valueFor(row, ["journal title", "title", "full journal title", "source title"]);
    const sourceId = valueFor(row, ["sourceid", "source id", "journal id"]);
    const printIssnRaw = valueFor(row, ["issn", "print issn", "pissn"]); const eissnRaw = valueFor(row, ["eissn", "e-issn", "online issn"]); const issnLRaw = valueFor(row, ["issn-l", "issnl", "linking issn"]);
    const printIssn = normalizeIssn(printIssnRaw); const eissn = normalizeIssn(eissnRaw); const issnL = normalizeIssn(issnLRaw);
    invalidIssnValues += [printIssnRaw && !printIssn, eissnRaw && !eissn, issnLRaw && !issnL].filter(Boolean).length;
    const combinedIssns = valueFor(row, ["issns", "issn"] ).split(/[,;|\s]+/).map(normalizeIssn).filter(Boolean);
    const issns = [...new Set([printIssn, eissn, issnL, ...combinedIssns].filter(Boolean))];
    if (!title) missingTitles++; if (!issns.length) missingIssns++;
    issns.forEach(issn => { if (seenIssns.has(issn)) duplicateIssns++; else seenIssns.add(issn); });
    const indexes = new Set<string>();
    const indexRaw = valueFor(row, ["web of science collection", "web of science index", "wos index", "index", "collection", "indexes"]);
    const expandedIndexValues: Record<string, string> = { "science citation index expanded": "SCIE", "social sciences citation index": "SSCI", "emerging sources citation index": "ESCI", "arts humanities citation index": "AHCI", "arts and humanities citation index": "AHCI" };
    for (const [name, index] of Object.entries(expandedIndexValues)) if (normalizeTitle(indexRaw).includes(name)) indexes.add(index);
    for (const index of ["SCIE", "SSCI", "ESCI", "AHCI"]) {
      const explicit = valueFor(row, [index]);
      if (new RegExp(`\\b${index}\\b`, "i").test(indexRaw) || /^(yes|y|true|1|included)$/i.test(explicit)) indexes.add(index);
    }
    const categoryRaw = valueFor(row, ["web of science categories", "wos categories", "subject categories", "categories"]);
    const wosCategories = categoryRaw.split(/[;|]/).map(value => value.trim()).filter(Boolean); wosCategories.forEach(category => allCategories.add(category));
    const abdcRankRaw = valueFor(row, ["abdc rank", "rank", "rating", "journal rating"]).toUpperCase().replace("A-STAR", "A*");
    const abdcRank = ["A*", "A", "B", "C"].includes(abdcRankRaw) ? abdcRankRaw : "";
    const absGradeRaw = valueFor(row, ["abs grade", "ajg grade", "academic journal guide grade", "grade", "rating"]).toUpperCase().replace(/\s+/g, "");
    const absGrade = (["1", "2", "3", "4", "4*"] as const).find(value => value === absGradeRaw);
    const quartileRaw = valueFor(row, ["sjr best quartile", "best quartile", "quartile"]).toUpperCase();
    const quartile = ["Q1", "Q2", "Q3", "Q4"].includes(quartileRaw) ? quartileRaw : "";
    let classificationValid = true;
    if (sourceType === "web_of_science" && datasetMode === "full_index_classification" && indexes.size === 0) classificationValid = false;
    if (sourceType === "abs" && !absGrade) classificationValid = false;
    if (!classificationValid) unrecognizedValues++;
    const valid = Boolean(title && (issns.length || (sourceType === "sjr" && sourceId)) && classificationValid);
    if (!valid) { invalidRows++; return; } validSourceRows++;
    indexes.forEach(index => counts[index] = (counts[index] || 0) + 1);
    if (quartile) counts[quartile] = (counts[quartile] || 0) + 1;
    if (abdcRank) counts[abdcRank] = (counts[abdcRank] || 0) + 1;
    if (absGrade) counts[absGrade] = (counts[absGrade] || 0) + 1;
    sourceRecords.push({ id: `${editionId}:${rowIndex + 2}`, editionId, sourceType, rowNumber: rowIndex + 2, title, abbreviatedTitle: valueFor(row, ["abbreviated title", "abbrev title"]), titleKey: normalizeTitle(title), issns, printIssn, eissn, issnL, indexes: [...indexes], publisher: valueFor(row, ["publisher", "publisher name"]), publisherAddress: valueFor(row, ["publisher address"]), languages: valueFor(row, ["languages", "language"]).split(/[;|,]/).map(value => value.trim()).filter(Boolean), wosCategories, datasetMode, sourceRowNumbers: [rowIndex + 2], createdAt, updatedAt: createdAt, country: valueFor(row, ["country"]), coverageStart: valueFor(row, ["coverage start", "start year"]), coverageEnd: valueFor(row, ["coverage end", "end year"]), coverageStatus: valueFor(row, ["current coverage status", "coverage status"]), sjr: Number(valueFor(row, ["sjr"]).replace(",", ".")) || undefined, quartile, categories: categoryRaw, abdcRank, absGrade, fieldCode: valueFor(row, ["field of research code", "for code"]), fieldName: valueFor(row, ["field of research name", "for name"]), subject: valueFor(row, ["subject"]), raw: row });
  });
  let records = sourceRecords; let mergedDuplicateRows = 0;
  if (sourceType === "web_of_science") {
    const canonical = new Map<string, JournalDatasetRecord>();
    for (const record of sourceRecords) {
      const key = record.printIssn && record.eissn ? `pair:${record.printIssn}:${record.eissn}` : record.printIssn ? `issn:${record.printIssn}` : record.eissn ? `eissn:${record.eissn}` : `title:${record.titleKey}`;
      const existing = canonical.get(key); if (!existing) { canonical.set(key, { ...record, id: `${editionId}:wos:${key}` }); continue; }
      mergedDuplicateRows++; existing.issns = [...new Set([...existing.issns, ...record.issns])]; existing.indexes = [...new Set([...existing.indexes, ...record.indexes])]; existing.wosCategories = [...new Set([...(existing.wosCategories || []), ...(record.wosCategories || [])])]; existing.categories = existing.wosCategories.join("; "); existing.languages = [...new Set([...(existing.languages || []), ...(record.languages || [])])]; existing.sourceRowNumbers = [...(existing.sourceRowNumbers || []), ...(record.sourceRowNumbers || [])]; existing.updatedAt = createdAt;
    }
    records = [...canonical.values()];
  }
  const warnings = [...(datasetMode === "coverage_only" ? ["This dataset verifies Web of Science journal coverage but does not identify SCIE, SSCI, ESCI or AHCI classifications."] : []), ...(missingIssns ? [`${missingIssns} rows have no valid ISSN/eISSN.`] : []), ...(missingTitles ? [`${missingTitles} rows have no title.`] : []), ...(invalidIssnValues ? [`${invalidIssnValues} non-empty ISSN values have an invalid format.`] : []), ...(mergedDuplicateRows ? [`${mergedDuplicateRows} repeated source rows were merged into canonical journal records.`] : []), ...(unrecognizedValues ? [`${unrecognizedValues} rows contain unrecognized source classifications.`] : [])];
  return { records, preview: records.slice(0, 30), report: { totalRows: rows.length, validRows: validSourceRows, invalidRows, duplicateIssns, missingIssns, missingTitles, invalidIssnValues, unrecognizedValues, canonicalJournalCount: records.length, mergedDuplicateRows, subjectCategoryCount: allCategories.size, datasetMode, capabilities, detectedHeaders: parsedFile.detectedHeaders, counts, warnings } };
}

export async function listJournalDatasetEditions(): Promise<JournalDatasetEdition[]> {
  const db = await initDB(); const tx = db.transaction("journal_dataset_editions", "readonly");
  return requestResult(tx.objectStore("journal_dataset_editions").getAll());
}

export async function saveJournalDatasetEdition(edition: JournalDatasetEdition, records?: JournalDatasetRecord[]) {
  const db = await initDB(); const stores = records ? ["journal_dataset_editions", "journal_dataset_records"] : ["journal_dataset_editions"];
  const tx = db.transaction(stores, "readwrite"); tx.objectStore("journal_dataset_editions").put(edition);
  if (records) for (const record of records) tx.objectStore("journal_dataset_records").put(record);
  await transactionDone(tx);
}

export async function getJournalDatasetRecords(editionId: string, limit?: number): Promise<JournalDatasetRecord[]> {
  const db = await initDB(); const tx = db.transaction("journal_dataset_records", "readonly");
  const records = await requestResult(tx.objectStore("journal_dataset_records").index("editionId").getAll(editionId));
  return typeof limit === "number" ? records.slice(0, limit) : records;
}

export async function activateJournalDatasetEdition(editionId: string, activatedBy: string) {
  const editions = await listJournalDatasetEditions(); const target = editions.find(edition => edition.id === editionId);
  if (!target || !["validated", "validated_with_warnings"].includes(target.status) || target.invalidRecordCount > 0 || target.validationReport?.blockingErrors?.length) throw new Error("Only a successfully validated edition with no unresolved blocking errors can be activated.");
  const now = new Date().toISOString(); const db = await initDB(); const tx = db.transaction("journal_dataset_editions", "readwrite"); const store = tx.objectStore("journal_dataset_editions");
  for (const edition of editions.filter(item => item.sourceType === target.sourceType && item.status === "active" && item.id !== target.id)) store.put({ ...edition, status: "archived", archivedAt: now });
  store.put({ ...target, status: "active", activatedAt: now, activatedBy }); await transactionDone(tx);
  if (target.sourceType === "sjr") {
    const records = await getJournalDatasetRecords(target.id); const rankings: JournalRanking[] = records.map((record, index) => ({ id: `SCImago_${target.editionYear}_${record.raw.sourceid || index}`, sourceId: String(record.raw.sourceid || index), rank: String(record.raw.rank || ""), title: record.title, titleKey: record.titleKey, type: String(record.raw.type || "Journal"), issns: record.issns, publisher: record.publisher || "", sjr: record.sjr || 0, bestQuartile: record.quartile || "", hIndex: Number(record.raw.hindex || 0), country: record.country || "", region: String(record.raw.region || ""), coverage: String(record.raw.coverage || ""), categoriesRaw: record.categories || "", categoryQuartiles: [], areasRaw: String(record.raw.areas || ""), rankingYear: target.editionYear, source: "SCImago" }));
    const report = target.validationReport; const info: RankingImport = { importId: `SCImago_${target.editionYear}`, source: "SCImago", rankingYear: target.editionYear, fileName: target.filename, uploadedAt: target.uploadedAt, totalRecords: target.recordCount, q1Count: report?.counts.Q1 || 0, q2Count: report?.counts.Q2 || 0, q3Count: report?.counts.Q3 || 0, q4Count: report?.counts.Q4 || 0, unrankedCount: target.recordCount - ((report?.counts.Q1 || 0) + (report?.counts.Q2 || 0) + (report?.counts.Q3 || 0) + (report?.counts.Q4 || 0)), journalCount: target.recordCount, bookSeriesCount: 0, conferenceCount: 0, tradeJournalCount: 0 };
    await saveJournalRankings(rankings, info);
  }
  await rebuildCanonicalJournalRegistry();
  localStorage.setItem("scholarivo_journal_dataset_last_updated_at", now);
  notifyJournalQualityChanged("dataset-activated");
}

export async function archiveJournalDatasetEdition(editionId: string) {
  const editions = await listJournalDatasetEditions(); const target = editions.find(edition => edition.id === editionId); if (!target) return;
  await saveJournalDatasetEdition({ ...target, status: "archived", archivedAt: new Date().toISOString() });
  await rebuildCanonicalJournalRegistry();
  notifyJournalQualityChanged("dataset-archived");
}

export async function rebuildCanonicalJournalRegistry() {
  const editions = await listJournalDatasetEditions(); const activeEditions = editions.filter(edition => edition.status === "active");
  const activeRecords = (await Promise.all(activeEditions.map(async edition => {
    const stored = await getJournalDatasetRecords(edition.id); if (stored.length || edition.sourceType !== "sjr" || edition.parserVersion !== "legacy-sjr-v1") return stored;
    return (await getAllJournalRankings()).filter(ranking => ranking.rankingYear === edition.editionYear).map((ranking, index): JournalDatasetRecord => ({ id: ranking.id, editionId: edition.id, sourceType: "sjr", rowNumber: index + 1, title: ranking.title, titleKey: ranking.titleKey, issns: ranking.issns, indexes: [], publisher: ranking.publisher, country: ranking.country, sjr: ranking.sjr, quartile: ranking.bestQuartile, categories: ranking.categoriesRaw, raw: { ...ranking } }));
  }))).flat();
  const canonical = new Map<string, CanonicalJournal>(); const canonicalByIssn = new Map<string, string>(); const now = new Date().toISOString();
  for (const record of activeRecords) {
    const sourceEdition = activeEditions.find(edition => edition.id === record.editionId);
    const normalizedIssns = record.issns.map(value => String(value).toUpperCase().replace(/[^0-9X]/g, "")).filter(value => /^[0-9]{7}[0-9X]$/.test(value));
    const existingKey = normalizedIssns.map(identifier => canonicalByIssn.get(identifier)).find(Boolean);
    const key = existingKey || (normalizedIssns[0] ? `issn:${normalizedIssns[0]}` : `title:${record.titleKey}`);
    const current = canonical.get(key) || { id: key, journalTitle: record.title, normalizedTitle: normalizeJournalTitle(record.title), alternativeTitles: [], issn: record.printIssn, eissn: record.eissn, additionalIdentifiers: [], publisher: record.publisher, wosCoverage: false, wosIndexes: [], sourceEditionIds: [], verificationStatus: "verified", updatedAt: now, title: record.title, titleKey: normalizeJournalTitle(record.title), issns: [], classifications: [] };
    if (normalizeJournalTitle(record.title) !== current.normalizedTitle && !current.alternativeTitles.includes(record.title)) current.alternativeTitles.push(record.title);
    current.issns = [...new Set([...current.issns, ...normalizedIssns])]; current.additionalIdentifiers = [...current.issns];
    current.issn ||= record.printIssn; current.eissn ||= record.eissn; current.publisher ||= record.publisher;
    current.sourceEditionIds = [...new Set([...current.sourceEditionIds, record.editionId])];
    if (record.sourceType === "sjr" && ["Q1", "Q2", "Q3", "Q4"].includes(record.quartile || "")) current.sjrClassification = record.quartile as CanonicalJournal["sjrClassification"];
    if (record.sourceType === "web_of_science") { current.wosCoverage = true; if (sourceEdition?.capabilities?.indexClassification) current.wosIndexes = [...new Set([...current.wosIndexes, ...record.indexes.filter(index => ["SCIE", "SSCI", "ESCI", "AHCI"].includes(index))])] as CanonicalJournal["wosIndexes"]; }
    if (record.sourceType === "abdc" && ["A*", "A", "B", "C"].includes(record.abdcRank || "")) current.abdcRank = record.abdcRank as CanonicalJournal["abdcRank"];
    if (record.sourceType === "abs" && record.absGrade) current.absGrade = record.absGrade;
    current.classifications.push({ sourceType: record.sourceType, editionId: record.editionId, editionYear: sourceEdition?.editionYear, sourcePublicationDate: sourceEdition?.sourcePublicationDate, uploadedAt: sourceEdition?.uploadedAt, activatedAt: sourceEdition?.activatedAt, sourceFileName: sourceEdition?.filename, canonicalJournalId: key, issn: record.printIssn, eissn: record.eissn, journalTitle: record.title, recordId: record.id, datasetMode: sourceEdition?.datasetMode, capabilities: sourceEdition?.capabilities, indexes: record.indexes, wosCategories: record.wosCategories, quartile: record.quartile, abdcRank: record.abdcRank, absGrade: record.absGrade, matchMethod: normalizedIssns.length ? "exact_identifier" : "canonical_title", verificationStatus: "verified" }); canonical.set(key, current); current.issns.forEach(identifier => canonicalByIssn.set(identifier, key));
  }
  const db = await initDB(); const tx = db.transaction("journal_registry", "readwrite"); const store = tx.objectStore("journal_registry"); store.clear(); for (const item of canonical.values()) store.put(item); await transactionDone(tx);
}

export async function migrateLegacySjrImports(uploadedBy: string) {
  const [editions, imports] = await Promise.all([listJournalDatasetEditions(), getRankingImports()]);
  const missing = imports.filter(item => !editions.some(edition => edition.id === `legacy-${item.importId}`)); if (!missing.length) return;
  const latestYear = Math.max(...imports.map(item => item.rankingYear));
  for (const item of missing) await saveJournalDatasetEdition({ id: `legacy-${item.importId}`, sourceType: "sjr", datasetName: JOURNAL_SOURCE_CONFIG.sjr.name, editionYear: item.rankingYear, sourcePublicationDate: "", filename: item.fileName, fileType: item.fileName.split(".").pop()?.toLowerCase() || "csv", fileSize: 0, checksum: `legacy:${item.importId}`, uploadedBy, uploadedAt: item.uploadedAt, recordCount: item.totalRecords, validRecordCount: item.totalRecords, invalidRecordCount: 0, status: item.rankingYear === latestYear ? "active" : "archived", validationWarnings: ["Migrated from legacy SJR metadata; original ranking records remain unchanged and legacy validation/activation timestamps were not fabricated."], notes: "Compatibility metadata for the existing SCImago import.", parserVersion: "legacy-sjr-v1" });
}

export async function savePublicationJournalMatches(matches: Array<Record<string, unknown>>) {
  const db = await initDB(); const tx = db.transaction(["publication_journal_matches", "journal_match_reviews"], "readwrite"); const store = tx.objectStore("publication_journal_matches"); const reviews = tx.objectStore("journal_match_reviews"); for (const match of matches) { store.put(match); if (match.verificationStatus === "review_required") reviews.put({ ...match, reviewStatus: "pending", createdAt: match.matchedAt }); } await transactionDone(tx);
  notifyJournalQualityChanged("publication-matching");
}
