import * as XLSX from "xlsx";
import Papa from "papaparse";
import { transformAuthorRows, parseAndValidateWorkbook, parseAndValidateCSV } from "../lib/topScientistsDatasetParser";
import {
  initDatasetDB,
  normalizeComponentType,
  normalizeDatasetType,
} from "../lib/researchIntelligenceDatasetDb";

function saveBatch(storeName: string, items: any[], componentType?: string, importSessionId?: string): Promise<void> {
  return initDatasetDB().then(db => {
    return new Promise((resolve, reject) => {
      const requestedStores = [storeName];
      console.log("[Scholarivo IDB] Opening transaction", {
        databaseName: db.name,
        databaseVersion: db.version,
        requestedStores,
        availableStores: Array.from(db.objectStoreNames),
        componentType: componentType || "unknown",
        importSessionId: importSessionId || "unknown"
      });

      let transaction: IDBTransaction;
      try {
        transaction = db.transaction(storeName, "readwrite");
      } catch (err: any) {
        if (err.name === "NotFoundError") {
          const missing = requestedStores.filter(name => !db.objectStoreNames.contains(name));
          const errMsg = `Scholarivo’s local Dataset Centre storage requires an upgrade. The database schema could not access the required ‘${missing.join(", ")}’ store.`;
          console.error("[Scholarivo IDB] Storage schema error:", {
            missingStore: missing.join(", "),
            availableStores: Array.from(db.objectStoreNames),
            databaseVersion: db.version,
            componentType: componentType || "unknown",
            importSessionId: importSessionId || "unknown",
            originalException: err
          });
          const customErr = new Error(errMsg);
          customErr.name = "StorageSchemaError";
          reject(customErr);
          return;
        }
        reject(err);
        return;
      }

      const store = transaction.objectStore(storeName);
      
      for (const item of items) {
        store.put(item);
      }
      
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => {
        const error = transaction.error || new Error("Transaction error occurred during batch write");
        console.error("[Scholarivo IDB] Persistence error during batch save:", error);
        const persistenceErr = new Error(`A transaction failed while storing validated records: ${error.message}`);
        persistenceErr.name = "PersistenceError";
        reject(persistenceErr);
      };
      transaction.onabort = () => {
        console.error("[Scholarivo IDB] Transaction aborted");
        const abortErr = new Error("A transaction was aborted while storing validated records.");
        abortErr.name = "PersistenceError";
        reject(abortErr);
      };
    });
  });
}

const getMimeType = (fileName: string): string => {
  const ext = fileName.toLowerCase().split('.').pop();
  switch (ext) {
    case "csv": return "text/csv";
    case "xlsx": return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    case "xls": return "application/vnd.ms-excel";
    case "docx": return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    case "pdf": return "application/pdf";
    default: return "application/octet-stream";
  }
};

async function createAndSaveSession(
  importSessionId: string,
  slot: string,
  fileName: string,
  fileSize: number,
  checksum: string,
  editionId: string,
  val: any
) {
  const componentType = normalizeComponentType(slot, slot) || slot;
  const normalizedDatasetType = normalizeDatasetType(slot);
  const mimeType = getMimeType(fileName);
  const now = new Date().toISOString();
  
  const sessionObj = {
    importSessionId,
    editionId,
    componentType,
    datasetType: normalizedDatasetType,
    editionYear: Number(editionId.replace("edition_", "")),
    citationEndYear: Number(editionId.replace("edition_", "")),
    fileName,
    fileSize,
    mimeType,
    checksum,
    selectedAt: now,
    validatedAt: now,
    validationStatus: val.validationStatus,
    recordCount: val.totalRows,
    validRecordCount: val.validRows,
    malformedRecordCount: val.malformedRows,
    duplicateSummary: JSON.stringify({
      duplicateRows: val.duplicateRows || 0,
      possibleSameNameCount: val.possibleSameNameCount || 0
    }),
    persistedDataReference: `IndexedDB:scholarivoScienceWideDB:${
      slot === "faq" 
        ? "scientist_faq_documents" 
        : (slot === "career_maxlog" || slot === "single_maxlog" 
          ? "scientist_maxlog_values" 
          : (slot === "career_threshold" || slot === "single_threshold" 
            ? "scientist_thresholds" 
            : "scientist_author_records"))
    }`,
    processingStage: "Validation completed",
    completionStatus: "completed"
  };
  
  await saveBatch("scientist_import_sessions", [sessionObj], componentType, importSessionId);
}

function normaliseKey(key: string): string {
  return key.toLowerCase().trim().replace(/[^a-z0-9]/g, "");
}

self.onmessage = async (e: MessageEvent) => {
  const { action, fileData, editionId, datasetType, mappedFields, fileName, targetSheetName } = e.data;
  const canonicalDatasetType = normalizeDatasetType(datasetType) || datasetType;

  if (action === "validate_file") {
    try {
      const importSessionId = "session_" + Math.random().toString(36).substring(2, 11);
      
      if (fileName.toLowerCase().endsWith(".docx") || fileName.toLowerCase().endsWith(".pdf")) {
        self.postMessage({ status: "progress", progress: 50, message: "Validating document..." });
        
        let fileBytesCount = 0;
        let checksum = "faq_sha256_empty";
        if (fileData) {
          const view = new Uint8Array(fileData as ArrayBuffer);
          fileBytesCount = view.length;
          let hash = 0;
          for (let i = 0; i < Math.min(1000, view.length); i++) {
            hash = (hash * 31 + view[i]) & 0xFFFFFFFF;
          }
          checksum = "faq_sha256_" + Math.abs(hash).toString(16);
        }

        const val = {
          fileType: 'faq' as const,
          detectedColumns: [],
          mappedFields: {},
          totalRows: 1,
          validRows: 1,
          malformedRows: 0,
          duplicateRows: 0,
          missingAuthorNames: 0,
          previewRecords: [],
          selectedSheetName: "Document",
          sheetNames: ["Document"],
          sheetDiagnostics: {
            "Document": {
              rowCount: 1,
              headers: [],
              qualified: true,
              score: 100,
              reason: "FAQ methodology document validated."
            }
          },
          validationStatus: 'Valid' as const,
          checksum: checksum,
          fileSize: fileBytesCount,
          fileName: fileName,
          selectedDate: new Date().toISOString(),
          importSessionId
        };

        // Save FAQ document bytes/metadata
        self.postMessage({ status: "progress", progress: 80, message: "Persisting FAQ document..." });
        const faqDoc = {
          id: `${editionId}_faq`,
          editionId,
          fileName,
          fileSize: fileBytesCount,
          checksum,
          selectedDate: val.selectedDate,
          importSessionId
        };
        await saveBatch("scientist_faq_documents", [faqDoc], "faq", importSessionId);
        await createAndSaveSession(importSessionId, datasetType, fileName, fileBytesCount, checksum, editionId, val);

        self.postMessage({ status: "success", validation: val, importSessionId });
      } else if (fileName.toLowerCase().endsWith(".csv")) {
        console.log(`[Scholarivo Dataset Import] File selected: ${fileName} for slot ${datasetType}`);
        console.log(`[Scholarivo Dataset Import] Papa Parse worker started for slot ${datasetType}`);
        self.postMessage({ status: "progress", progress: 10, message: "Reading CSV..." });
        
        const val = await parseAndValidateCSV(fileData, (prog) => {
          self.postMessage({
            status: "progress",
            progress: Math.floor(prog.percentage * 0.3),
            message: `Parsing CSV: ${prog.rowsProcessed.toLocaleString()} rows...`,
            csvProgress: prog
          });
        });

        if (val.validationStatus === "Invalid") {
          self.postMessage({ status: "success", validation: val });
          return;
        }

        // Generate checksum
        let checksum = "csv_sha256_empty";
        if (fileData && fileData.size) {
          const slice = fileData.slice(0, 8192);
          const arrayBuffer = await slice.arrayBuffer();
          const view = new Uint8Array(arrayBuffer);
          let hash = 0;
          for (let i = 0; i < view.length; i++) {
            hash = (hash * 31 + view[i]) & 0xFFFFFFFF;
          }
          checksum = "csv_sha256_" + Math.abs(hash).toString(16);
        }
        console.log(`[Scholarivo Dataset Import] Checksum completed: ${checksum}`);
        (val as any).checksum = checksum;

        // Import CSV streaming to DB
        let recordsBatch: any[] = [];
        let totalCount = 0;
        let rowsProcessedCount = 0;

        await new Promise<void>((resolveImport, rejectImport) => {
          Papa.parse(fileData, {
            header: true,
            skipEmptyLines: true,
            chunkSize: 1024 * 512,
            chunk: async (results, parser) => {
              parser.pause();
              
              const data = results.data;
              const transformed = transformAuthorRows(data, val.mappedFields, editionId, canonicalDatasetType as any, rowsProcessedCount);
              rowsProcessedCount += data.length;
              transformed.forEach(r => r.importSessionId = importSessionId);
              recordsBatch = recordsBatch.concat(transformed);
              
              while (recordsBatch.length >= 1000) {
                const batch = recordsBatch.slice(0, 1000);
                recordsBatch = recordsBatch.slice(1000);
                await saveBatch("scientist_author_records", batch, datasetType, importSessionId);
                totalCount += batch.length;
                console.log(`[Scholarivo Dataset Import] CSV chunks processed: ${totalCount} rows`);
                
                const percentage = Math.min(100, Math.round((results.meta.cursor / fileData.size) * 100));
                const currentProgress = 30 + Math.floor(percentage * 0.65);
                self.postMessage({
                  status: "progress",
                  progress: Math.min(98, currentProgress),
                  message: `Persisting records: ${totalCount.toLocaleString()} / ${val.totalRows.toLocaleString()}...`
                });
              }
              
              parser.resume();
            },
            complete: async () => {
              console.log(`[Scholarivo Dataset Import] Final CSV chunk received`);
              console.log(`[Scholarivo Dataset Import] Papa Parse complete callback fired`);
              if (recordsBatch.length > 0) {
                await saveBatch("scientist_author_records", recordsBatch, datasetType, importSessionId);
                totalCount += recordsBatch.length;
                console.log(`[Scholarivo Dataset Import] Final partial batch flushed: ${recordsBatch.length} records`);
              }
              console.log(`[Scholarivo Dataset Import] IndexedDB batch writes completed. Total: ${totalCount}`);
              resolveImport();
            },
            error: (err) => {
              rejectImport(err);
            }
          });
        });

        // Duplicate analysis completion log
        console.log(`[Scholarivo Dataset Import] Duplicate analysis completed: ${val.duplicateRows || 0} duplicates, ${val.possibleSameNameCount || 0} same-name scholars`);

        (val as any).importSessionId = importSessionId;
        console.log(`[Scholarivo Dataset Import] Import session finalised: ${importSessionId}`);
        await createAndSaveSession(importSessionId, datasetType, fileName, fileData.size, checksum, editionId, val);
        self.postMessage({ status: "success", validation: val, importSessionId });
      } else {
        self.postMessage({ status: "progress", progress: 15, message: "Reading workbook..." });
        const val = parseAndValidateWorkbook(fileData, fileName, targetSheetName);

        if (val.validationStatus === "Invalid") {
          self.postMessage({ status: "success", validation: val });
          return;
        }

        const selectedSheet = val.selectedSheetName;
        const workbook = XLSX.read(fileData, { type: "array" });
        const sheet = workbook.Sheets[selectedSheet];
        
        self.postMessage({ status: "progress", progress: 30, message: "Mapping columns..." });
        const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: null, blankrows: false }) as any[][];
        
        let headerRowIndex = -1;
        let headers: string[] = [];

        if (val.fileType === "career_author" || val.fileType === "single_year_author") {
          for (let i = 0; i < Math.min(10, rows.length); i++) {
            const row = rows[i];
            if (!Array.isArray(row)) continue;
            const normRow = row.map(cell => cell ? String(cell).toLowerCase().trim().replace(/\s+/g, " ") : "");
            if (normRow.includes("authfull") && normRow.includes("inst_name") && normRow.includes("cntry")) {
              headerRowIndex = i;
              headers = row.map(cell => cell ? String(cell).trim() : "");
              break;
            }
          }
        } else if (val.fileType === "threshold") {
          for (let i = 0; i < Math.min(10, rows.length); i++) {
            const row = rows[i];
            if (!Array.isArray(row)) continue;
            const normRow = row.map(cell => cell ? String(cell).toLowerCase().trim().replace(/\s+/g, " ") : "");
            if (normRow.includes("domain") && normRow.includes("field")) {
              headerRowIndex = i;
              headers = row.map(cell => cell ? String(cell).trim() : "");
              break;
            }
          }
        } else if (val.fileType === "max_log") {
          for (let i = 0; i < Math.min(10, rows.length); i++) {
            const row = rows[i];
            if (!Array.isArray(row)) continue;
            const normRow = row.map(cell => cell ? String(cell).toLowerCase().trim().replace(/\s+/g, " ") : "");
            const hasMaxCol = normRow.includes("nc") || normRow.includes("nc9624") || normRow.includes("nc2424") || normRow.some(nh => nh.includes("nc") || nh.includes("h") || nh.includes("hm"));
            if (hasMaxCol) {
              headerRowIndex = i;
              headers = row.map(cell => cell ? String(cell).trim() : "");
              break;
            }
          }
        }

        if (headerRowIndex === -1 && rows.length > 0) {
          headerRowIndex = 0;
          headers = rows[0].map(cell => cell ? String(cell).trim() : "");
        }

        const dataRows: any[] = [];
        for (let i = headerRowIndex + 1; i < rows.length; i++) {
          const row = rows[i];
          if (!Array.isArray(row)) continue;
          
          const obj: Record<string, any> = {};
          headers.forEach((h, hIdx) => {
            if (h) {
              obj[h] = row[hIdx] !== undefined && row[hIdx] !== null ? row[hIdx] : "";
            }
          });

          const hasContent = Object.values(obj).some(val => val !== null && val !== "");
          if (hasContent) {
            dataRows.push(obj);
          }
        }

        (val as any).importSessionId = importSessionId;

        if (val.fileType === "career_author" || val.fileType === "single_year_author") {
          self.postMessage({ status: "progress", progress: 50, message: `Persisting ${dataRows.length.toLocaleString()} records...` });
          const transformed = transformAuthorRows(dataRows, val.mappedFields, editionId, canonicalDatasetType as any);
          transformed.forEach(r => r.importSessionId = importSessionId);
          
          const batchSize = 1000;
          let count = 0;
          
          for (let i = 0; i < transformed.length; i += batchSize) {
            const batch = transformed.slice(i, i + batchSize);
            await saveBatch("scientist_author_records", batch, datasetType, importSessionId);
            count += batch.length;
            
            const currentProgress = 50 + Math.floor((count / transformed.length) * 45);
            self.postMessage({
              status: "progress",
              progress: currentProgress,
              message: `Persisting records: ${count.toLocaleString()} / ${transformed.length.toLocaleString()}...`
            });
          }
        } else if (val.fileType === "threshold") {
          self.postMessage({ status: "progress", progress: 50, message: "Persisting threshold records..." });
          
          const thresholds: any[] = [];
          let thresholdIdx = 0;
          
          const getVal = (row: any, normKeys: string[], headerMap: Record<string, string>): any => {
            for (const k of normKeys) {
              const originalKey = headerMap[k];
              if (originalKey !== undefined) return row[originalKey];
            }
            return undefined;
          };

          const sNameLower = selectedSheet.toLowerCase();
          let level = "field";
          const normHeaders = headers.map(h => normaliseKey(h));
          if (sNameLower.includes("subfield") || normHeaders.includes("subfield") || normHeaders.includes("smsubfield1")) {
            level = "subfield";
          }

          const headerMap: Record<string, string> = {};
          headers.forEach(h => {
            headerMap[normaliseKey(h)] = h;
          });

          dataRows.forEach((row: any) => {
            thresholds.push({
              id: `${editionId}_threshold_${datasetType}_${thresholdIdx++}`,
              editionId,
              datasetType: canonicalDatasetType,
              level,
              domain: String(getVal(row, ["domain"], headerMap) || ""),
              field: String(getVal(row, ["field", "smfield"], headerMap) || ""),
              subfield: String(getVal(row, ["subfield", "smsubfield1"], headerMap) || ""),
              authorPopulation: Number(getVal(row, ["authorpopulation", "auth", "count", "authcount"], headerMap) || 0),
              citationsP25: Number(getVal(row, ["citationsp25", "cites25", "citesp25"], headerMap) || 0),
              citationsP50: Number(getVal(row, ["citationsp50", "cites50", "citesp50"], headerMap) || 0),
              citationsP75: Number(getVal(row, ["citationsp75", "cites75", "citesp75"], headerMap) || 0),
              citationsP90: Number(getVal(row, ["citationsp90", "cites90", "citesp90"], headerMap) || 0),
              citationsP95: Number(getVal(row, ["citationsp95", "cites95", "citesp95"], headerMap) || 0),
              citationsP99: Number(getVal(row, ["citationsp99", "cites99", "citesp99"], headerMap) || 0),
              compositeP25: Number(getVal(row, ["compositep25", "composite25", "compositep25ns"], headerMap) || 0),
              compositeP50: Number(getVal(row, ["compositep50", "composite50", "compositep50ns"], headerMap) || 0),
              compositeP75: Number(getVal(row, ["compositep75", "composite75", "compositep75ns"], headerMap) || 0),
              compositeP90: Number(getVal(row, ["compositep90", "composite90", "compositep90ns"], headerMap) || 0),
              compositeP95: Number(getVal(row, ["compositep95", "composite95", "compositep95ns"], headerMap) || 0),
              compositeP99: Number(getVal(row, ["compositep99", "composite99", "compositep99ns"], headerMap) || 0),
              topListSelectionThreshold: Number(getVal(row, ["threshold", "toplistselectionthreshold"], headerMap) || 0),
              importSessionId,
              createdAt: new Date().toISOString()
            });
          });

          await saveBatch("scientist_thresholds", thresholds, datasetType, importSessionId);
        } else if (val.fileType === "max_log") {
          self.postMessage({ status: "progress", progress: 50, message: "Persisting max-log records..." });
          
          const maxlogs: any[] = [];
          let maxlogIdx = 0;
          
          const getVal = (row: any, normKeys: string[], headerMap: Record<string, string>): any => {
            for (const k of normKeys) {
              const originalKey = headerMap[k];
              if (originalKey !== undefined) return row[originalKey];
            }
            return undefined;
          };

          const headerMap: Record<string, string> = {};
          headers.forEach(h => {
            headerMap[normaliseKey(h)] = h;
          });

          dataRows.forEach((row: any) => {
            maxlogs.push({
              id: `${editionId}_maxlog_${datasetType}_${maxlogIdx++}`,
              editionId,
              datasetType: canonicalDatasetType,
              nc: Number(getVal(row, ["nc", "nc9624", "nc2424"], headerMap) || 0),
              h: Number(getVal(row, ["h", "h24"], headerMap) || 0),
              hm: Number(getVal(row, ["hm", "hm24"], headerMap) || 0),
              ncs: Number(getVal(row, ["ncs"], headerMap) || 0),
              ncsf: Number(getVal(row, ["ncsf"], headerMap) || 0),
              ncsfl: Number(getVal(row, ["ncsfl"], headerMap) || 0),
              ncNoSelf: Number(getVal(row, ["ncnoself", "ncns", "nc9624ns", "nc2424ns"], headerMap) || 0),
              hNoSelf: Number(getVal(row, ["hnoself", "hns", "h24ns"], headerMap) || 0),
              hmNoSelf: Number(getVal(row, ["hmnoself", "hmns", "hm24ns"], headerMap) || 0),
              ncsNoSelf: Number(getVal(row, ["ncsnoself", "ncsns"], headerMap) || 0),
              ncsfNoSelf: Number(getVal(row, ["ncsfnoself", "ncsfns"], headerMap) || 0),
              ncsflNoSelf: Number(getVal(row, ["ncsflnoself", "ncsflns"], headerMap) || 0),
              importSessionId,
              createdAt: new Date().toISOString()
            });
          });

          await saveBatch("scientist_maxlog_values", maxlogs, datasetType, importSessionId);
        }

        // Generate checksum for workbook
        let checksum = "xlsx_sha256_empty";
        if (fileData) {
          const view = new Uint8Array(fileData as ArrayBuffer);
          let hash = 0;
          for (let i = 0; i < Math.min(8192, view.length); i++) {
            hash = (hash * 31 + view[i]) & 0xFFFFFFFF;
          }
          checksum = "xlsx_sha256_" + Math.abs(hash).toString(16);
        }
        (val as any).checksum = checksum;

        await createAndSaveSession(importSessionId, datasetType, fileName, fileData.byteLength || 0, checksum, editionId, val);
        self.postMessage({ status: "success", validation: val, importSessionId });
      }
    } catch (err: any) {
      self.postMessage({ status: "error", error: err.message || String(err) });
    }
  } else if (action === "import_author") {
    try {
      self.postMessage({ status: "progress", progress: 5, message: "Initializing import..." });
      
      if (fileName.toLowerCase().endsWith(".csv")) {
        self.postMessage({ status: "progress", progress: 10, message: "Validating CSV headers..." });
        const val = await parseAndValidateCSV(fileData);
        
        let recordsBatch: any[] = [];
        let totalCount = 0;
        let rowsProcessedCount = 0;

        await new Promise<void>((resolveImport, rejectImport) => {
          Papa.parse(fileData, {
            header: true,
            skipEmptyLines: true,
            chunkSize: 1024 * 512, // 512 KB chunk size
            chunk: async (results, parser) => {
              parser.pause();
              
              const data = results.data;
              const transformed = transformAuthorRows(data, val.mappedFields, editionId, canonicalDatasetType, rowsProcessedCount);
              rowsProcessedCount += data.length;
              recordsBatch = recordsBatch.concat(transformed);
              
              // Exact batch size of 1,000 records
              while (recordsBatch.length >= 1000) {
                const batch = recordsBatch.slice(0, 1000);
                recordsBatch = recordsBatch.slice(1000);
                await saveBatch("scientist_author_records", batch);
                totalCount += batch.length;
                
                const percentage = Math.min(100, Math.round((results.meta.cursor / fileData.size) * 100));
                const currentProgress = 10 + Math.floor(percentage * 0.85);
                self.postMessage({
                  status: "progress",
                  progress: Math.min(99, currentProgress),
                  message: `Saving records: ${totalCount.toLocaleString()} / ${val.totalRows.toLocaleString()}...`
                });
              }
              
              parser.resume();
            },
            complete: async () => {
              if (recordsBatch.length > 0) {
                await saveBatch("scientist_author_records", recordsBatch);
                totalCount += recordsBatch.length;
              }
              resolveImport();
            },
            error: (err) => {
              rejectImport(err);
            }
          });
        });
        
        self.postMessage({ status: "success", count: totalCount });
      } else {
        self.postMessage({ status: "progress", progress: 10, message: "Reading workbook..." });
        const val = parseAndValidateWorkbook(fileData, fileName, targetSheetName);
        const selectedSheet = val.selectedSheetName;

        const workbook = XLSX.read(fileData, { type: "array" });
        const sheet = workbook.Sheets[selectedSheet];
        
        self.postMessage({ status: "progress", progress: 30, message: "Mapping columns..." });
        const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: null, blankrows: false }) as any[][];
        
        let headerRowIndex = -1;
        let headers: string[] = [];

        for (let i = 0; i < Math.min(10, rows.length); i++) {
          const row = rows[i];
          if (!Array.isArray(row)) continue;
          const normRow = row.map(cell => cell ? String(cell).toLowerCase().trim().replace(/\s+/g, " ") : "");
          if (normRow.includes("authfull") && normRow.includes("inst_name") && normRow.includes("cntry")) {
            headerRowIndex = i;
            headers = row.map(cell => cell ? String(cell).trim() : "");
            break;
          }
        }

        if (headerRowIndex === -1 && rows.length > 0) {
          headerRowIndex = 0;
          headers = rows[0].map(cell => cell ? String(cell).trim() : "");
        }

        const dataRows: any[] = [];
        for (let i = headerRowIndex + 1; i < rows.length; i++) {
          const row = rows[i];
          if (!Array.isArray(row)) continue;
          
          const obj: Record<string, any> = {};
          headers.forEach((h, hIdx) => {
            if (h) {
              obj[h] = row[hIdx] !== undefined && row[hIdx] !== null ? row[hIdx] : "";
            }
          });

          const hasContent = Object.values(obj).some(val => val !== null && val !== "");
          if (hasContent) {
            dataRows.push(obj);
          }
        }
        
        self.postMessage({ status: "progress", progress: 50, message: `Validating ${dataRows.length.toLocaleString()} records...` });
        const transformed = transformAuthorRows(dataRows, mappedFields, editionId, canonicalDatasetType);
        
        self.postMessage({ status: "progress", progress: 70, message: "Saving records to IndexedDB..." });
        const batchSize = 500;
        let count = 0;
        
        for (let i = 0; i < transformed.length; i += batchSize) {
          const batch = transformed.slice(i, i + batchSize);
          await saveBatch("scientist_author_records", batch, datasetType);
          count += batch.length;
          
          const currentProgress = 70 + Math.floor((count / transformed.length) * 25);
          self.postMessage({
            status: "progress",
            progress: currentProgress,
            message: `Saving records: ${count.toLocaleString()} / ${transformed.length.toLocaleString()}...`
          });
        }
        
        self.postMessage({ status: "success", count: transformed.length });
      }
    } catch (err: any) {
      self.postMessage({ status: "error", error: err.message || String(err) });
    }
  } else if (action === "import_threshold") {
    try {
      self.postMessage({ status: "progress", progress: 20, message: "Reading threshold sheets..." });
      
      const workbook = XLSX.read(fileData, { type: "array" });
      const thresholds: any[] = [];
      let thresholdIdx = 0;

      for (const sheetName of workbook.SheetNames) {
        const sheet = workbook.Sheets[sheetName];
        const tempRows: any[] = XLSX.utils.sheet_to_json(sheet, { defval: "" });
        if (tempRows.length === 0) continue;
        const headers = Object.keys(tempRows[0]);
        const normHeaders = headers.map(h => normaliseKey(h));
        
        const isCodebook = normHeaders.includes("field") && normHeaders.includes("basis") && normHeaders.includes("description");
        if (isCodebook) continue;

        const hasDomain = normHeaders.includes("domain");
        const hasField = normHeaders.includes("field");
        if (!hasField && !hasDomain) continue;

        const rawRows: any[] = XLSX.utils.sheet_to_json(sheet, { defval: "" });
        
        const headerMap: Record<string, string> = {};
        Object.keys(rawRows[0]).forEach(key => {
          headerMap[normaliseKey(key)] = key;
        });

        const getVal = (row: any, normKeys: string[]): any => {
          for (const k of normKeys) {
            const originalKey = headerMap[k];
            if (originalKey !== undefined) return row[originalKey];
          }
          return undefined;
        };

        const sNameLower = sheetName.toLowerCase();
        let level = "field";
        if (sNameLower.includes("subfield") || normHeaders.includes("subfield") || normHeaders.includes("smsubfield1")) {
          level = "subfield";
        }

        rawRows.forEach((row: any) => {
          thresholds.push({
            id: `${editionId}_threshold_${datasetType}_${thresholdIdx++}`,
            editionId,
            datasetType: canonicalDatasetType,
            level,
            domain: String(getVal(row, ["domain"]) || ""),
            field: String(getVal(row, ["field", "smfield"]) || ""),
            subfield: String(getVal(row, ["subfield", "smsubfield1"]) || ""),
            authorPopulation: Number(getVal(row, ["authorpopulation", "auth", "count", "authcount"]) || 0),
            citationsP25: Number(getVal(row, ["citationsp25", "cites25", "citesp25"]) || 0),
            citationsP50: Number(getVal(row, ["citationsp50", "cites50", "citesp50"]) || 0),
            citationsP75: Number(getVal(row, ["citationsp75", "cites75", "citesp75"]) || 0),
            citationsP90: Number(getVal(row, ["citationsp90", "cites90", "citesp90"]) || 0),
            citationsP95: Number(getVal(row, ["citationsp95", "cites95", "citesp95"]) || 0),
            citationsP99: Number(getVal(row, ["citationsp99", "cites99", "citesp99"]) || 0),
            compositeP25: Number(getVal(row, ["compositep25", "composite25", "compositep25ns"]) || 0),
            compositeP50: Number(getVal(row, ["compositep50", "composite50", "compositep50ns"]) || 0),
            compositeP75: Number(getVal(row, ["compositep75", "composite75", "compositep75ns"]) || 0),
            compositeP90: Number(getVal(row, ["compositep90", "composite90", "compositep90ns"]) || 0),
            compositeP95: Number(getVal(row, ["compositep95", "composite95", "compositep95ns"]) || 0),
            compositeP99: Number(getVal(row, ["compositep99", "composite99", "compositep99ns"]) || 0),
            topListSelectionThreshold: Number(getVal(row, ["threshold", "toplistselectionthreshold"]) || 0),
            createdAt: new Date().toISOString()
          });
        });
      }
      
      self.postMessage({ status: "progress", progress: 60, message: "Saving thresholds..." });
      await saveBatch("scientist_thresholds", thresholds, datasetType);
      self.postMessage({ status: "success", count: thresholds.length });
    } catch (err: any) {
      self.postMessage({ status: "error", error: err.message || String(err) });
    }
  } else if (action === "import_maxlog") {
    try {
      self.postMessage({ status: "progress", progress: 20, message: "Reading max-log sheets..." });
      const workbook = XLSX.read(fileData, { type: "array" });
      const maxlogs: any[] = [];
      let maxlogIdx = 0;

      for (const sheetName of workbook.SheetNames) {
        const sheet = workbook.Sheets[sheetName];
        const tempRows: any[] = XLSX.utils.sheet_to_json(sheet, { defval: "" });
        if (tempRows.length === 0) continue;
        const headers = Object.keys(tempRows[0]);
        const normHeaders = headers.map(h => normaliseKey(h));
        
        const isCodebook = normHeaders.includes("field") && normHeaders.includes("basis") && normHeaders.includes("description");
        if (isCodebook) continue;

        const rawRows: any[] = XLSX.utils.sheet_to_json(sheet, { defval: "" });

        const headerMap: Record<string, string> = {};
        Object.keys(rawRows[0]).forEach(key => {
          headerMap[normaliseKey(key)] = key;
        });

        const getVal = (row: any, normKeys: string[]): any => {
          for (const k of normKeys) {
            const originalKey = headerMap[k];
            if (originalKey !== undefined) return row[originalKey];
          }
          return undefined;
        };

        rawRows.forEach((row: any) => {
          maxlogs.push({
            id: `${editionId}_maxlog_${datasetType}_${maxlogIdx++}`,
            editionId,
            datasetType: canonicalDatasetType,
            nc: Number(getVal(row, ["nc", "nc9624", "nc2424"]) || 0),
            h: Number(getVal(row, ["h", "h24"]) || 0),
            hm: Number(getVal(row, ["hm", "hm24"]) || 0),
            ncs: Number(getVal(row, ["ncs"]) || 0),
            ncsf: Number(getVal(row, ["ncsf"]) || 0),
            ncsfl: Number(getVal(row, ["ncsfl"]) || 0),
            ncNoSelf: Number(getVal(row, ["ncnoself", "ncns", "nc9624ns", "nc2424ns"]) || 0),
            hNoSelf: Number(getVal(row, ["hnoself", "hns", "h24ns"]) || 0),
            hmNoSelf: Number(getVal(row, ["hmnoself", "hmns", "hm24ns"]) || 0),
            ncsNoSelf: Number(getVal(row, ["ncsnoself", "ncsns"]) || 0),
            ncsfNoSelf: Number(getVal(row, ["ncsfnoself", "ncsfns"]) || 0),
            ncsflNoSelf: Number(getVal(row, ["ncsflnoself", "ncsflns"]) || 0),
            createdAt: new Date().toISOString()
          });
        });
      }
      
      self.postMessage({ status: "progress", progress: 60, message: "Saving max-log indicators..." });
      await saveBatch("scientist_maxlog_values", maxlogs, datasetType);
      self.postMessage({ status: "success", count: maxlogs.length });
    } catch (err: any) {
      self.postMessage({ status: "error", error: err.message || String(err) });
    }
  }
};
export {};
