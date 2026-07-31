import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";
import * as XLSX from "xlsx";

const compilerOptions = { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 };
const genericSource = await readFile(new URL("../src/lib/genericSpreadsheetReader.ts", import.meta.url), "utf8");
const genericCompiled = ts.transpileModule(genericSource, { compilerOptions }).outputText
  .replace('from "papaparse"', `from "${import.meta.resolve("papaparse")}"`)
  .replaceAll('import("xlsx")', `import("${import.meta.resolve("xlsx")}")`);
const genericUrl = `data:text/javascript;base64,${Buffer.from(genericCompiled).toString("base64")}`;
const source = await readFile(new URL("../src/lib/abdcJournalDatasetParser.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions }).outputText.replace('from "@/lib/genericSpreadsheetReader"', `from "${genericUrl}"`);
const parser = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);

const makeIssn = number => {
  const seven = String(number).padStart(7, "0");
  const sum = [...seven].reduce((total, digit, index) => total + Number(digit) * (8 - index), 0);
  const check = (11 - (sum % 11)) % 11;
  return `${seven.slice(0, 4)}-${seven.slice(4)}${check === 10 ? "X" : check}`;
};

function officialStructureWorkbook() {
  const workbook = XLSX.utils.book_new();
  for (const year of [2022, 2019, 2016, 2013, 2010]) XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([[`${year} historical sheet`]]), `${year} JQL`);
  const rows = Array.from({ length: 2657 }, () => Array(8).fill(""));
  rows[5][1] = "2025 ABDC Journal Quality List"; rows[6][1] = "Current to May 2026";
  ["Journal Title", "Publisher", "ISSN", "ISSNOnline", "Year Inception", "FoR", "2025 rating"].forEach((value, index) => { rows[7][index + 1] = value; });
  const ranks = [["A*", 219], ["A", 630], ["B", 860], ["C", 940]].flatMap(([rank, count]) => Array(count).fill(rank));
  for (let index = 0; index < 2649; index++) {
    rows[index + 8][1] = `Journal ${index + 1}\t`; rows[index + 8][2] = "Publisher";
    rows[index + 8][3] = index === 2648 ? "" : `${makeIssn(index + 1)}\u200e`; rows[index + 8][4] = "";
    rows[index + 8][5] = "2000"; rows[index + 8][6] = "3501"; rows[index + 8][7] = `${ranks[index]} `;
  }
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), "2025 JQL");
  const data = XLSX.write(workbook, { type: "array", bookType: "xlsx" });
  return { name: "ABDC-JQL-2025-v2-270526.xlsx", arrayBuffer: async () => data };
}

function adaptiveWorkbook({ headerRow = 3, startColumn = 0, sheetName = "ABDC 2027", titleHeader = "Journal Name", eissnHeader = "Electronic ISSN", rankHeader = "ABDC Classification", omitPublisher = false, omitFor = false, unknownRanks = false } = {}) {
  const workbook = XLSX.utils.book_new(); const headers = [titleHeader, ...(omitPublisher ? [] : ["Publisher Name"]), "Print ISSN", eissnHeader, ...(omitFor ? [] : ["Field of Research Code"]), "Inception Year", rankHeader, "Unexpected Notes"];
  const rows = Array.from({ length: headerRow + 5 }, () => Array(startColumn + headers.length).fill("")); rows[0][startColumn] = "2027 ABDC Journal Quality List";
  headers.forEach((header, index) => { rows[headerRow - 1][startColumn + index] = header; });
  const values = unknownRanks ? ["Gold", "Silver", "Gold", "Bronze"] : ["A*", "A", "B", "C"];
  for (let rowIndex = 0; rowIndex < 4; rowIndex++) {
    const record = { [titleHeader]: `Future Journal ${rowIndex}`, "Publisher Name": "Future Publisher", "Print ISSN": makeIssn(5000 + rowIndex), [eissnHeader]: "", "Field of Research Code": "3501", "Inception Year": "2020", [rankHeader]: values[rowIndex], "Unexpected Notes": "extra" };
    headers.forEach((header, index) => { rows[headerRow + rowIndex][startColumn + index] = record[header] ?? ""; });
  }
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), sheetName); const data = XLSX.write(workbook, { type: "array", bookType: "xlsx" });
  return { name: "ABDC-JQL-2027.xlsx", arrayBuffer: async () => data };
}

function adaptiveCsv() {
  const text = '\uFEFF"Journal Name","Electronic ISSN","ABDC Classification","Unexpected"\n"Journal, One","1234-5679","A*","x"\n"Journal Two","","B","y"';
  return { name: "ABDC-2027.csv", text: async () => text };
}

test("selects the edition sheet and detects the offset table", async () => {
  const inspection = await parser.inspectAbdcWorkbook(officialStructureWorkbook(), 2025);
  assert.equal(inspection.worksheetName, "2025 JQL"); assert.equal(inspection.headerRow, 8);
  assert.equal(inspection.firstDataRow, 9); assert.equal(inspection.lastDataRow, 2657);
  assert.equal(inspection.ratingHeader, "2025 rating"); assert.equal(inspection.possibleRevisionDate, "2026-05-27");
});

test("reads all 2025 records and preserves official rank totals", async () => {
  const result = await parser.parseAbdcJournalDataset(officialStructureWorkbook(), "abdc-2025-test", { editionYear: 2025 });
  assert.equal(result.report.totalRows, 2649); assert.equal(result.report.validRows, 2649); assert.equal(result.report.invalidRows, 0);
  assert.deepEqual(result.report.counts, { "A*": 219, A: 630, B: 860, C: 940 });
  assert.equal(result.records[0].title, "Journal 1"); assert.equal(result.records[0].printIssn, "0000-0019");
  assert.equal(result.records[0].abdcRank, "A*"); assert.equal(result.records.at(-1).rowNumber, 2657);
  assert.equal(result.report.titleOnlyRecords, 1); assert.equal(result.preview.length, 50);
});

test("blocks a form/rating year mismatch", async () => {
  await assert.rejects(() => parser.parseAbdcJournalDataset(officialStructureWorkbook(), "wrong-year", { editionYear: 2022, worksheetName: "2025 JQL" }), /Edition conflict/);
});

test("adapts to moved headers, leading columns, synonyms, reordered and optional columns", async () => {
  for (const variation of [
    { headerRow: 3, startColumn: 0 },
    { headerRow: 15, startColumn: 2, omitPublisher: true, omitFor: true },
  ]) {
    const file = adaptiveWorkbook(variation); const inspection = await parser.inspectAbdcWorkbook(file, 2027);
    assert.equal(inspection.worksheetName, "ABDC 2027"); assert.equal(inspection.headerRow, variation.headerRow); assert.ok(inspection.automaticMappingConfidence >= 70);
    const result = await parser.parseAbdcJournalDataset(file, "future", { editionYear: 2027, editionConflictConfirmed: true });
    assert.equal(result.report.validRows, 4); assert.deepEqual(result.report.counts, { "A*": 1, A: 1, B: 1, C: 1 });
    if (variation.omitPublisher) assert.ok(result.report.missingOptionalFields.includes("publisher"));
  }
});

test("uses the same adaptive workflow for quoted BOM CSV input", async () => {
  const inspection = await parser.inspectAbdcWorkbook(adaptiveCsv(), 2027); assert.equal(inspection.fileType, "csv");
  const result = await parser.parseAbdcJournalDataset(adaptiveCsv(), "csv", { editionYear: 2027, editionConflictConfirmed: true });
  assert.equal(result.report.validRows, 2); assert.equal(result.records[0].title, "Journal, One"); assert.equal(result.records[1].identifierQuality, "title_only");
});

test("low-confidence schemas request manual mapping and accept owner mappings", async () => {
  const workbook = XLSX.utils.book_new(); const rows = [["2028 list"], ["Name of Periodical", "Band", "Identifier"], ["Mapped Journal", "A", makeIssn(9000)]];
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), "Future List"); const data = XLSX.write(workbook, { type: "array", bookType: "xlsx" }); const file = { name: "future-2028.xlsx", arrayBuffer: async () => data };
  const inspection = await parser.inspectAbdcWorkbook(file, 2028); assert.equal(inspection.mappingRequired, true);
  const result = await parser.parseAbdcJournalDataset(file, "manual", { editionYear: 2028, worksheetName: "Future List", headerRow: 2, columnMappings: { journalTitle: 0, abdcRank: 1, issn: 2 }, manualMappingUsed: true, editionConflictConfirmed: true });
  assert.equal(result.report.validRows, 1); assert.equal(result.report.manualMappingUsed, true);
});

test("saved profiles are reapplied by schema fingerprint", async () => {
  const file = adaptiveWorkbook(); const inspection = await parser.inspectAbdcWorkbook(file, 2027); const profile = parser.createAbdcImportProfile(inspection, "Future ABDC profile");
  const reapplied = await parser.inspectAbdcWorkbook(file, 2027, undefined, undefined, [profile]);
  assert.equal(reapplied.appliedImportProfile.profileName, "Future ABDC profile"); assert.equal(reapplied.schemaClassification, "Exact known schema");
});

test("unknown ranking systems block safely without producing records", async () => {
  const result = await parser.parseAbdcJournalDataset(adaptiveWorkbook({ unknownRanks: true }), "unknown-ranks", { editionYear: 2027, editionConflictConfirmed: true });
  assert.equal(result.report.validRows, 0); assert.equal(result.report.schemaClassification, "Ranking system review required");
  assert.ok(result.report.blockingErrors.some(value => value.includes("Ranking system review required"))); assert.deepEqual(result.report.unknownRankFrequencies, { Gold: 2, Silver: 1, Bronze: 1 });
});
