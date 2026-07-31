import * as XLSX from "xlsx";
import Papa from "papaparse";
import type { ScientistAuthorRecord } from "./researchIntelligenceDatasetRepository";

export function normaliseHeader(header: string): string {
  // Remove UTF-8 BOM if present on the first header, and normalise spacing/case
  return header
    .replace(/^\uFEFF/, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

const authorFieldMapping: Record<string, string> = {
  "authfull": "authFull",
  "inst_name": "institutionName",
  "cntry": "country",
  "np6024": "papersCount",
  "firstyr": "firstPublicationYear",
  "lastyr": "lastPublicationYear",

  "rank (ns)": "rankNoSelfCitations",
  "nc9624 (ns)": "citationsNoSelfCitations",
  "nc2424 (ns)": "citationsNoSelfCitations",
  "h24 (ns)": "hIndexNoSelfCitations",
  "hm24 (ns)": "hmIndexNoSelfCitations",
  "nps (ns)": "singleAuthorPapersNoSelf",
  "ncs (ns)": "singleAuthorCitationsNoSelf",
  "cpsf (ns)": "singleFirstAuthorPapersNoSelf",
  "ncsf (ns)": "singleFirstAuthorCitationsNoSelf",
  "npsfl (ns)": "singleFirstLastAuthorPapersNoSelf",
  "ncsfl (ns)": "singleFirstLastAuthorCitationsNoSelf",
  "c (ns)": "compositeScoreNoSelf",

  "rank": "rankAllCitations",
  "nc9624": "citationsAll",
  "nc2424": "citationsAll",
  "h24": "hIndexAll",
  "hm24": "hmIndexAll",
  "nps": "singleAuthorPapersAll",
  "ncs": "singleAuthorCitationsAll",
  "cpsf": "singleFirstAuthorPapersAll",
  "ncsf": "singleFirstAuthorCitationsAll",
  "npsfl": "singleFirstLastAuthorPapersAll",
  "ncsfl": "singleFirstLastAuthorCitationsAll",
  "c": "compositeScoreAll",

  "npciting (ns)": "distinctCitingPapers",
  "cprat (ns)": "citationToCitingPaperRatio",
  "self%": "selfCitationPercentage",
  
  "sm-field": "primaryField",
  "sm-subfield-1": "primarySubfield",
  "sm-subfield-2": "secondarySubfield",
  "rank sm-subfield-1": "primarySubfieldRank",
  "rank sm-subfield-1 (ns)": "primarySubfieldRankNoSelf",
  "sm-subfield-1 count": "primarySubfieldPopulation",
};

export function mapHeaderToField(header: string): string | null {
  const norm = normaliseHeader(header);
  if (authorFieldMapping[norm]) {
    return authorFieldMapping[norm];
  }
  
  // Fuzzy checks
  if (norm.startsWith("np") && !norm.includes("citing") && !norm.includes("nps")) {
    return "papersCount";
  }
  if (norm.startsWith("nc") && norm.endsWith("(ns)") && !norm.includes("ncs")) {
    return "citationsNoSelfCitations";
  }
  if (norm.startsWith("nc") && !norm.includes("(ns)") && !norm.includes("ncs")) {
    return "citationsAll";
  }
  if (norm === "rank (ns)" || norm === "rank_ns") {
    return "rankNoSelfCitations";
  }
  if (norm === "rank") {
    return "rankAllCitations";
  }
  if (norm.includes("orcid")) {
    return "orcid";
  }
  if (norm.includes("authorid") || norm.includes("scopus")) {
    return "scopusAuthorId";
  }
  return null;
}

export interface ParsedValidation {
  fileType: 'career_author' | 'single_year_author' | 'threshold' | 'max_log' | 'faq' | 'unknown';
  detectedColumns: string[];
  mappedFields: Record<string, string>;
  totalRows: number;
  validRows: number;
  malformedRows: number;
  duplicateRows: number;
  possibleSameNameCount?: number;
  missingAuthorNames: number;
  previewRecords: any[];
  selectedSheetName: string;
  sheetNames: string[];
  sheetDiagnostics: Record<string, { rowCount: number; headers: string[]; qualified: boolean; score: number; reason: string }>;
  validationStatus: 'Valid' | 'Valid with warnings' | 'Invalid';
  scaleWarning?: string;
  missingRequiredHeaders?: string[];
  checksum?: string;
  selectedDate?: string;
  importSessionId?: string;
  fileName?: string;
}

export function parseAndValidateWorkbook(
  arrayBuffer: ArrayBuffer,
  fileName: string,
  targetSheetName?: string
): ParsedValidation {
  // 1. Read the workbook fully once
  const workbook = XLSX.read(arrayBuffer, { type: "array" });
  const sheetNames = workbook.SheetNames;
  
  const sheetDiagnostics: Record<string, { rowCount: number; headers: string[]; qualified: boolean; score: number; reason: string }> = {};
  
  // Detect expected file type based on file name first
  const lowercaseName = fileName.toLowerCase();
  let expectedType: 'career_author' | 'single_year_author' | 'threshold' | 'max_log' | 'faq' | 'unknown' = 'unknown';
  if (lowercaseName.includes("threshold")) {
    expectedType = 'threshold';
  } else if (lowercaseName.includes("maxlog")) {
    expectedType = 'max_log';
  } else if (lowercaseName.includes("faq") || lowercaseName.includes("frequently")) {
    expectedType = 'faq';
  } else if (lowercaseName.includes("singleyr") || lowercaseName.includes("single_year")) {
    expectedType = 'single_year_author';
  } else if (lowercaseName.includes("career")) {
    expectedType = 'career_author';
  }

  let bestSheetName = "";
  let bestScore = -1;
  let bestRowCount = -1;

  // Cache sheet rows and detected headers
  const sheetRowsCache: Record<string, any[][]> = {};
  const sheetHeadersCache: Record<string, { headerIndex: number; headers: string[] }> = {};

  for (const sName of sheetNames) {
    const sheet = workbook.Sheets[sName];
    // Read worksheet as 2D array of raw values to prevent incorrect object parsing and support inlineStr cells
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: null, blankrows: false }) as any[][];
    sheetRowsCache[sName] = rows;
    
    const rowCount = rows.length;
    
    // Find headers by scanning the first 10 rows
    let headerRowIndex = -1;
    let headers: string[] = [];

    // 1. Check for author headers
    for (let i = 0; i < Math.min(10, rows.length); i++) {
      const row = rows[i];
      if (!Array.isArray(row)) continue;
      const normRow = row.map(cell => cell ? normaliseHeader(String(cell)) : "");
      if (normRow.includes("authfull") && normRow.includes("inst_name") && normRow.includes("cntry")) {
        headerRowIndex = i;
        headers = row.map(cell => cell ? String(cell).trim() : "");
        break;
      }
    }

    // 2. Fallback to threshold headers
    if (headerRowIndex === -1) {
      for (let i = 0; i < Math.min(10, rows.length); i++) {
        const row = rows[i];
        if (!Array.isArray(row)) continue;
        const normRow = row.map(cell => cell ? normaliseHeader(String(cell)) : "");
        if (normRow.includes("domain") && normRow.includes("field")) {
          headerRowIndex = i;
          headers = row.map(cell => cell ? String(cell).trim() : "");
          break;
        }
      }
    }

    // 3. Fallback to maxlog headers
    if (headerRowIndex === -1) {
      for (let i = 0; i < Math.min(10, rows.length); i++) {
        const row = rows[i];
        if (!Array.isArray(row)) continue;
        const normRow = row.map(cell => cell ? normaliseHeader(String(cell)) : "");
        if (normRow.includes("nc") || normRow.includes("nc9624") || normRow.includes("nc2424")) {
          headerRowIndex = i;
          headers = row.map(cell => cell ? String(cell).trim() : "");
          break;
        }
      }
    }

    // Fallback to row 0
    if (headerRowIndex === -1 && rows.length > 0) {
      headerRowIndex = 0;
      headers = rows[0].map(cell => cell ? String(cell).trim() : "");
    }

    sheetHeadersCache[sName] = { headerIndex: headerRowIndex, headers };

    const normHeaders = headers.map(h => h.toLowerCase().trim().replace(/[^a-z0-9]/g, ""));
    const isCodebook = normHeaders.includes("field") && normHeaders.includes("basis") && normHeaders.includes("description");
    
    let score = 0;
    let qualified = false;
    let reason = "";

    if (isCodebook) {
      reason = "Rejected: contains FIELD, BASIS, DESCRIPTION descriptive codebook structure.";
    } else if (rows.length === 0) {
      reason = "Rejected: sheet is empty.";
    } else {
      if (expectedType === 'career_author' || expectedType === 'single_year_author' || expectedType === 'unknown') {
        const hasAuthFull = normHeaders.includes("authfull");
        const hasInstName = normHeaders.includes("inst_name");
        const hasCountry = normHeaders.includes("cntry");
        
        if (hasAuthFull && hasInstName) score += 100;
        if (hasAuthFull && hasCountry) score += 100;
        
        const authorMatchHeaders = [
          "authfull", "inst_name", "cntry", "np6024", "firstyr", "lastyr",
          "rank (ns)", "nc9624 (ns)", "nc2424 (ns)", "h24 (ns)", "hm24 (ns)",
          "rank", "nc9624", "nc2424", "h24", "hm24", "sm-field", "sm-subfield-1"
        ];
        
        let matchCount = 0;
        authorMatchHeaders.forEach(h => {
          const normH = h.replace(/[^a-z0-9]/g, "");
          if (normHeaders.includes(normH)) {
            score += 10;
            matchCount++;
          }
        });
        
        if (matchCount >= 3 || (hasAuthFull && matchCount >= 1)) {
          qualified = true;
          reason = `Qualifies as author data: matched ${matchCount} headers.`;
        } else {
          reason = "Rejected: lacks required author indicators headers (authfull, inst_name, cntry, firstyr).";
        }
      } 
      
      if (expectedType === 'threshold' || (expectedType === 'unknown' && !qualified)) {
        const hasDomain = normHeaders.includes("domain");
        const hasField = normHeaders.includes("field");
        if (hasDomain && hasField) score += 100;
        
        const thresholdMatchHeaders = [
          "domain", "field", "subfield", "authorpopulation", "citationsp50", 
          "citationsp95", "compositep50", "toplistselectionthreshold"
        ];
        let matchCount = 0;
        thresholdMatchHeaders.forEach(h => {
          const normH = h.replace(/[^a-z0-9]/g, "");
          if (normHeaders.includes(normH)) {
            score += 10;
            matchCount++;
          }
        });
        
        if (matchCount >= 2) {
          qualified = true;
          reason = `Qualifies as field thresholds data: matched ${matchCount} headers.`;
        } else if (reason === "") {
          reason = "Rejected: lacks required threshold fields (Domain, Field, Subfield).";
        }
      }
      
      if (expectedType === 'max_log' || (expectedType === 'unknown' && !qualified)) {
        if (sName.toLowerCase() === "maxvalues") {
          score += 500;
          qualified = true;
          reason = "Qualifies as Maxvalues worksheet for max-log dataset.";
        } else {
          const maxlogMatchHeaders = [
            "nc", "h", "hm", "ncs", "ncsf", "ncsfl", 
            "ncns", "hns", "hmns", "ncsns", "ncsfns", "ncsflns",
            "ncnoself", "hnoself", "hmnoself"
          ];
          let matchCount = 0;
          maxlogMatchHeaders.forEach(h => {
            const normH = h.replace(/[^a-z0-9]/g, "");
            if (normHeaders.includes(normH) || normHeaders.some(nh => nh.includes(normH))) {
              score += 10;
              matchCount++;
            }
          });
          
          if (matchCount >= 3) {
            qualified = true;
            reason = `Qualifies as max-log indicator data: matched ${matchCount} headers.`;
          } else if (reason === "") {
            reason = "Rejected: lacks max-log metric indicators.";
          }
        }
      }
    }

    sheetDiagnostics[sName] = {
      rowCount,
      headers,
      qualified,
      score,
      reason
    };

    if (qualified) {
      if (score > bestScore) {
        bestScore = score;
        bestSheetName = sName;
        bestRowCount = rowCount;
      } else if (score === bestScore) {
        if (rowCount > bestRowCount) {
          bestSheetName = sName;
          bestRowCount = rowCount;
        }
      }
    }
  }

  // Determine selected worksheet name (either target override or automatic best selection)
  const selectedSheetName = targetSheetName || bestSheetName || sheetNames[0];

  const fullRows = sheetRowsCache[selectedSheetName] || [];
  const headerMeta = sheetHeadersCache[selectedSheetName] || { headerIndex: 0, headers: [] };
  const detectedColumns = headerMeta.headers;

  const dataRows: any[] = [];
  for (let i = headerMeta.headerIndex + 1; i < fullRows.length; i++) {
    const row = fullRows[i];
    if (!Array.isArray(row)) continue;
    
    const obj: Record<string, any> = {};
    detectedColumns.forEach((h, hIdx) => {
      if (h) {
        obj[h] = row[hIdx] !== undefined && row[hIdx] !== null ? row[hIdx] : "";
      }
    });

    const hasContent = Object.values(obj).some(val => val !== null && val !== "");
    if (hasContent) {
      dataRows.push(obj);
    }
  }

  // Detect file type based on column presence
  let fileType = expectedType;
  const mappedFields: Record<string, string> = {};

  detectedColumns.forEach(col => {
    const field = mapHeaderToField(col);
    if (field) {
      mappedFields[col] = field;
    }
  });

  if (fileType === 'unknown') {
    if (Object.values(mappedFields).includes("authFull")) {
      if (lowercaseName.includes("single")) {
        fileType = 'single_year_author';
      } else {
        fileType = 'career_author';
      }
    }
  }

  // Row validation
  let validRows = 0;
  let malformedRows = 0;
  let duplicateRows = 0;
  let missingAuthorNames = 0;
  const seenIds = new Set<string>();
  const previewRecords: any[] = [];

  dataRows.forEach((row, index) => {
    let isMalformed = false;
    let isMissingName = false;

    if (fileType === 'career_author' || fileType === 'single_year_author') {
      const nameCol = Object.keys(mappedFields).find(k => mappedFields[k] === "authFull");
      if (!nameCol || !row[nameCol]) {
        isMissingName = true;
        missingAuthorNames++;
      }
      
      const rankCol = Object.keys(mappedFields).find(k => mappedFields[k] === "rankNoSelfCitations");
      if (!rankCol || row[rankCol] === "") {
        isMalformed = true;
      }
    }

    if (isMissingName || isMalformed) {
      malformedRows++;
    } else {
      validRows++;
      
      // Check duplicate
      const uniqueId = row["authfull"] || row["AuthFull"] || `row_${index}`;
      if (seenIds.has(uniqueId)) {
        duplicateRows++;
      } else {
        seenIds.add(uniqueId);
      }
    }

    if (index < 3) {
      previewRecords.push(row);
    }
  });

  // Required headers check
  let hasRequiredHeaders = false;
  let missingRequiredHeaders: string[] = [];
  if (fileType === 'career_author' || fileType === 'single_year_author') {
    const values = Object.values(mappedFields);
    hasRequiredHeaders = values.includes("authFull");
    if (!values.includes("authFull")) missingRequiredHeaders.push("authfull");
  } else if (fileType === 'threshold') {
    const norm = detectedColumns.map(c => normaliseHeader(c));
    hasRequiredHeaders = norm.includes("field") || norm.includes("domain");
    if (!hasRequiredHeaders) missingRequiredHeaders.push("field");
  } else if (fileType === 'max_log') {
    const norm = detectedColumns.map(c => normaliseHeader(c));
    const expectedCols = [
      "nc9624", "h24", "hm24", "ncs", "ncsf", "ncsfl", "nc9624 (ns)", "h24 (ns)", "hm24 (ns)", "ncs (ns)", "ncsf (ns)", "ncsfl (ns)",
      "nc2424", "nc", "h", "hm", "ncns", "hns", "hmns", "ncsns", "ncsfns", "ncsflns",
      "ncnoself", "hnoself", "hmnoself", "nc2424 (ns)"
    ].map(c => normaliseHeader(c));
    hasRequiredHeaders = norm.some(c => expectedCols.includes(c));
    if (!hasRequiredHeaders) missingRequiredHeaders.push("nc9624/nc2424");
  } else {
    hasRequiredHeaders = true;
  }

  // Detect codebook selection as data worksheet
  const selectedHeadersNorm = detectedColumns.map(c => normaliseHeader(c));
  const selectedIsCodebook = selectedHeadersNorm.includes("field") && selectedHeadersNorm.includes("basis") && selectedHeadersNorm.includes("description");

  // Determine validation status
  let validationStatus: ParsedValidation['validationStatus'] = 'Valid';
  if (selectedIsCodebook || !bestSheetName || !hasRequiredHeaders || validRows === 0 || dataRows.length === 0) {
    validationStatus = 'Invalid';
  } else if (malformedRows > 0 || duplicateRows > 0 || missingAuthorNames > 0) {
    validationStatus = 'Valid with warnings';
  }

  // Scale Warning Check & validation failure (< 200,000 for full files, < 1000 warnings)
  let scaleWarning = "";
  if (fileType === 'career_author' || fileType === 'single_year_author') {
    if (dataRows.length < 200000) {
      console.error(`Validation unsuccessful: Author dataset has only ${dataRows.length} rows (expected >= 200,000).`);
      validationStatus = 'Invalid';
      scaleWarning = `Unable to parse the full Data worksheet. Only ${dataRows.length.toLocaleString()} rows were found (expected >= 200,000).`;
    } else if (dataRows.length < 1000) {
      scaleWarning = "Unexpectedly small author dataset. Scholarivo may have selected the wrong worksheet.";
      if (validationStatus === 'Valid') {
        validationStatus = 'Valid with warnings';
      }
    }
  }

  return {
    fileType,
    detectedColumns,
    mappedFields,
    totalRows: dataRows.length,
    validRows,
    malformedRows,
    duplicateRows,
    missingAuthorNames,
    previewRecords,
    selectedSheetName,
    sheetNames,
    sheetDiagnostics,
    validationStatus,
    scaleWarning,
    missingRequiredHeaders,
    fileName
  };
}

export function parseAndValidateCSV(
  file: File,
  onProgress?: (progressInfo: any) => void
): Promise<ParsedValidation> {
  return new Promise((resolve, reject) => {
    let totalRows = 0;
    let validRows = 0;
    let malformedRows = 0;
    let duplicateRows = 0;
    let missingAuthorNames = 0;
    const seenNames = new Set<string>();
    const seenCompositeKeys = new Set<string>();
    let possibleSameNameCount = 0;
    const previewRecords: any[] = [];
    let detectedColumns: string[] = [];
    let mappedFields: Record<string, string> = {};
    let hasRequiredHeaders = false;
    let missingRequiredHeaders: string[] = [];
    let headerValidated = false;

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      chunkSize: 1024 * 512, // 512 KB progressive chunk processing
      chunk: (results) => {
        const data = results.data;
        if (data.length === 0) return;

        if (!headerValidated) {
          // Detect and normalise headers, specifically strip leading UTF-8 BOM
          const rawHeaders = results.meta.fields || [];
          detectedColumns = rawHeaders.map(h => h.replace(/^\uFEFF/, "").trim());
          
          detectedColumns.forEach(col => {
            const field = mapHeaderToField(col);
            if (field) {
              mappedFields[col] = field;
            }
          });

          const values = Object.values(mappedFields);
          hasRequiredHeaders = values.includes("authFull");
          if (!values.includes("authFull")) {
            missingRequiredHeaders.push("authfull");
          }
          console.log(`[Scholarivo Dataset Import] Header validation completed for ${file.name}: ${hasRequiredHeaders ? "Valid" : "Missing required headers"}`);
          headerValidated = true;
        }

        data.forEach((row: any) => {
          totalRows++;
          let isMalformed = false;
          let isMissingName = false;

          const nameCol = Object.keys(mappedFields).find(k => mappedFields[k] === "authFull");
          if (!nameCol || !row[nameCol]) {
            isMissingName = true;
            missingAuthorNames++;
          }

          // CSV columns check
          const rankCol = Object.keys(mappedFields).find(k => mappedFields[k] === "rankNoSelfCitations");
          if (!rankCol || row[rankCol] === undefined || row[rankCol] === "") {
            isMalformed = true;
          }

          if (isMissingName || isMalformed) {
            malformedRows++;
          } else {
            validRows++;
            
            const authorName = String(row["authfull"] || row["AuthFull"] || "").trim();
            const institution = String(row["inst_name"] || row["InstitutionName"] || "").trim();
            const country = String(row["cntry"] || row["Country"] || "").trim();
            const compositeKey = `${authorName}|${institution}|${country}`.toLowerCase();
            const nameLower = authorName.toLowerCase();

            if (seenCompositeKeys.has(compositeKey)) {
              duplicateRows++;
            } else {
              seenCompositeKeys.add(compositeKey);
              if (seenNames.has(nameLower)) {
                possibleSameNameCount++;
              } else {
                seenNames.add(nameLower);
              }
            }
          }

          if (previewRecords.length < 3) {
            previewRecords.push(row);
          }
        });

        if (onProgress) {
          onProgress({
            bytesProcessed: results.meta.cursor,
            fileSize: file.size,
            percentage: Math.min(100, Math.round((results.meta.cursor / file.size) * 100)),
            rowsProcessed: totalRows,
            validRows,
            malformedRows,
            duplicateRows,
            possibleSameNameCount
          });
        }
      },
      complete: () => {
        let validationStatus: ParsedValidation['validationStatus'] = 'Valid';
        if (!hasRequiredHeaders || validRows === 0 || totalRows === 0) {
          validationStatus = 'Invalid';
        } else if (malformedRows > 0 || duplicateRows > 0 || missingAuthorNames > 0) {
          validationStatus = 'Valid with warnings';
        }

        let scaleWarning = "";
        if (totalRows < 200000) {
          validationStatus = 'Invalid';
          scaleWarning = `Unable to parse the full Data worksheet. Only ${totalRows.toLocaleString()} rows were found (expected >= 200,000).`;
        }

        resolve({
          fileType: 'career_author',
          detectedColumns,
          mappedFields,
          totalRows,
          validRows,
          malformedRows,
          duplicateRows,
          possibleSameNameCount,
          missingAuthorNames,
          previewRecords,
          selectedSheetName: "CSV File",
          sheetNames: ["CSV File"],
          sheetDiagnostics: {
            "CSV File": {
              rowCount: totalRows,
              headers: detectedColumns,
              qualified: true,
              score: 100,
              reason: "Qualifies as CSV author dataset."
            }
          },
          validationStatus,
          scaleWarning,
          missingRequiredHeaders,
          fileName: file.name
        });
      },
      error: (error) => {
        reject(error);
      }
    });
  });
}

export function transformAuthorRows(
  rows: any[],
  mappedFields: Record<string, string>,
  editionId: string,
  datasetType: 'career' | 'single_year',
  startIdx: number = 0
): ScientistAuthorRecord[] {
  return rows.map((row, idx) => {
    const recordIndex = startIdx + idx;
    const record: any = {
      id: `${editionId}_${datasetType}_${recordIndex}`,
      editionId,
      datasetType,
      recordIndex,
      authFull: "",
      normalisedName: "",
      institutionName: "",
      normalisedInstitution: "",
      country: "",
      papersCount: 0,
      firstPublicationYear: 0,
      lastPublicationYear: 0,
      createdAt: new Date().toISOString(),
    };

    // Map fields
    Object.keys(row).forEach(col => {
      const field = mappedFields[col];
      if (field) {
        let val = row[col];
        // Cast to appropriate types
        if (["papersCount", "firstPublicationYear", "lastPublicationYear", 
             "rankNoSelfCitations", "citationsNoSelfCitations", "hIndexNoSelfCitations", 
             "hmIndexNoSelfCitations", "singleAuthorPapersNoSelf", "singleAuthorCitationsNoSelf", 
             "singleFirstAuthorPapersNoSelf", "singleFirstAuthorCitationsNoSelf", 
             "singleFirstLastAuthorPapersNoSelf", "singleFirstLastAuthorCitationsNoSelf", 
             "compositeScoreNoSelf", "rankAllCitations", "citationsAll", "hIndexAll", 
             "hmIndexAll", "singleAuthorPapersAll", "singleAuthorCitationsAll", 
             "singleFirstAuthorPapersAll", "singleFirstAuthorCitationsAll", 
             "singleFirstLastAuthorPapersAll", "singleFirstLastAuthorCitationsAll", 
             "compositeScoreAll", "distinctCitingPapers", "citationToCitingPaperRatio", 
             "papersCitedAtLeastOnce", "selfCitationPercentage", "primarySubfieldRank", 
             "primarySubfieldRankNoSelf", "primarySubfieldPopulation", "retractedPaperCount", 
             "citationsToRetractedPapers", "citationsFromRetractedPapers"].includes(field)) {
          record[field] = val === "" || val === null ? 0 : Number(val);
        } else {
          record[field] = String(val !== null ? val : "").trim();
        }
      }
    });

    // Normalise fields
    record.normalisedName = record.authFull.toLowerCase().replace(/[^a-z0-9 ]/g, "").trim();
    record.normalisedInstitution = record.institutionName.toLowerCase().trim();

    return record as ScientistAuthorRecord;
  });
}
