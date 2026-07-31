import Papa from "papaparse";

export type SpreadsheetFileType = "csv" | "xls" | "xlsx";
export interface SpreadsheetSheet { name: string; matrix: unknown[][]; rowCount: number; columnCount: number; }
export interface SpreadsheetDocument { fileType: SpreadsheetFileType; sheets: SpreadsheetSheet[]; }

const invisibleCharacters = /[\uFEFF\u200B-\u200F\u202A-\u202E\u2060\u2066-\u2069]/g;
export const normalizeSpreadsheetCell = (value: unknown) => String(value ?? "")
  .normalize("NFKC")
  .replace(invisibleCharacters, "")
  .replace(/[\t\r\n]+/g, " ")
  .replace(/\s+/g, " ")
  .trim();

export const normalizeSpreadsheetHeader = (value: unknown) => normalizeSpreadsheetCell(value).toLowerCase().replace(/[^a-z0-9]+/g, "");

const dimensions = (matrix: unknown[][]) => ({ rowCount: matrix.length, columnCount: matrix.reduce((maximum, row) => Math.max(maximum, row.length), 0) });

export async function readSpreadsheet(file: File): Promise<SpreadsheetDocument> {
  const extension = file.name.split(".").pop()?.toLowerCase();
  if (extension === "csv") {
    const parsed = Papa.parse<unknown[]>(await file.text(), { skipEmptyLines: false, delimiter: "" });
    if (parsed.errors.length && !parsed.data.length) throw new Error(parsed.errors[0].message);
    const matrix = parsed.data; return { fileType: "csv", sheets: [{ name: "CSV", matrix, ...dimensions(matrix) }] };
  }
  if (extension !== "xls" && extension !== "xlsx") throw new Error("ABDC imports support XLS, XLSX and CSV files.");
  const XLSX = await import("xlsx"); const workbook = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: false });
  const sheets = workbook.SheetNames.map(name => {
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[name], { header: 1, defval: "", blankrows: true, raw: false });
    return { name, matrix, ...dimensions(matrix) };
  });
  return { fileType: extension, sheets };
}

const stableHash = (value: string) => {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index++) { hash ^= value.charCodeAt(index); hash = Math.imul(hash, 16777619); }
  return (hash >>> 0).toString(16).padStart(8, "0");
};

export function createSchemaFingerprint(input: { fileType: SpreadsheetFileType; worksheetNames: string[]; headers: string[]; requiredFields: string[]; ratingPatterns: string[]; rowCount: number; columnCount: number }) {
  const shapeBand = `${Math.round(input.rowCount / 100) * 100}x${input.columnCount}`;
  const payload = [input.fileType, [...input.worksheetNames].map(normalizeSpreadsheetCell).sort().join("|"), input.headers.map(normalizeSpreadsheetHeader).sort().join("|"), input.headers.length, [...input.requiredFields].sort().join("|"), [...input.ratingPatterns].sort().join("|"), shapeBand].join("::");
  return `schema-${stableHash(payload)}`;
}
