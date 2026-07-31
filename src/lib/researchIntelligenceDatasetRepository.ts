/**
 * Science-Wide Author Citation Indicators Dataset Repository
 * 
 * DEVELOPMENT-ONLY IndexedDB Adapter.
 * 
 * NOTE: This dataset centre is platform-owner only and must not be accessible 
 * to normal scholar accounts in production. The repository interface is designed 
 * to be decoupled from the IndexedDB implementation to support seamless 
 * Supabase/PostgreSQL migration in the future.
 */

import {
  DATASET_DB_VERSION,
  DATASET_STORES,
  REQUIRED_DATASET_COMPONENTS,
  expectedDatasetTypeForComponent,
  expectedComparableDatasetTypeForComponent,
  initDatasetDB,
  normalizeComponentType,
  normalizeDatasetTypeForComponent,
  type CanonicalComponentType,
  type ScientistEditionComponentLink,
} from "./researchIntelligenceDatasetDb";
import {
  EXPECTED_2025_COUNTS,
  discoverEditionComponentCandidates,
  type EditionLinkRepairProposal,
} from "./researchIntelligenceDatasetMigrationDiscovery";

export type {
  ScientistEditionComponentLink,
} from "./researchIntelligenceDatasetDb";

export type {
  EditionComponentCandidate,
  EditionComponentProposal,
  EditionLinkRepairProposal,
  RepairProposalStatus,
} from "./researchIntelligenceDatasetMigrationDiscovery";

export {
  DATASET_DB_NAME,
  DATASET_DB_PREVIOUS_VERSION,
  DATASET_DB_VERSION,
  DATASET_STORES,
  clearCachedDatabaseConnection,
  initDatasetDB,
} from "./researchIntelligenceDatasetDb";

export interface ScientistDatasetEdition {
  id: string;
  editionYear: number;
  citationEndYear: number;
  repositoryVersion: string;
  datasetTitle: string;
  datasetDoi: string;
  sourceOrganisation: string;
  publishedAt: string;
  snapshotDate: string;
  importedAt: string;
  importedBy: string;
  status: 'draft' | 'validating' | 'processing' | 'ready' | 'active' | 'archived' | 'failed';
  careerFileName?: string;
  singleYearFileName?: string;
  careerThresholdFileName?: string;
  singleYearThresholdFileName?: string;
  careerMaxLogFileName?: string;
  singleYearMaxLogFileName?: string;
  faqFileName?: string;
  careerRecordCount: number;
  singleYearRecordCount: number;
  checksumSummary: string;

  // Career Integrity Audit
  careerSourceRows?: number;
  careerValidRows?: number;
  careerMalformedRows?: number;
  careerExactDuplicateRows?: number;
  careerPossibleSameNameRows?: number;
  careerPersistedRows?: number;
  careerUniquePersistedRows?: number;
  careerBatchCount?: number;

  // Single-Year Integrity Audit
  singleYearSourceRows?: number;
  singleYearValidRows?: number;
  singleYearMalformedRows?: number;
  singleYearExactDuplicateRows?: number;
  singleYearPossibleSameNameRows?: number;
  singleYearPersistedRows?: number;
  singleYearUniquePersistedRows?: number;
  singleYearBatchCount?: number;

  // Thresholds & Max-Log & FAQ Integrity Audit
  careerThresholdRows?: number;
  singleYearThresholdRows?: number;
  careerMaxLogRows?: number;
  singleYearMaxLogRows?: number;
  methodologyDocumentPresent?: boolean;
  methodologyChecksum?: string;
  integrityStatus?: 'Passed' | 'Failed' | 'Checking' | 'Not Checked';
  integrityMissingComponents?: string[];
  integrityAmbiguousComponents?: string[];
  integrityUnknownComponents?: string[];
  integrityAuditedAt?: string;
  linkedComponentSummary?: EditionLinkedComponentSummary[];
  lastLinkRepairAudit?: EditionLinkRepairAudit;

  createdAt: string;
  updatedAt: string;
}

export interface EditionLinkedComponentSummary {
  componentType: CanonicalComponentType;
  importSessionId: string;
  persistedRecordCount: number;
  expectedRecordCount: number;
  linkStatus: "authoritative";
}

export interface EditionLinkRepairAudit {
  editionId: string;
  timestamp: string;
  previousLinks: Array<{
    componentType: CanonicalComponentType;
    link: ScientistEditionComponentLink | null;
  }>;
  appliedLinks: EditionLinkedComponentSummary[];
  transactionResult: "Committed";
  integrityOutcome: "Passed" | "Failed";
  integrityFailures: string[];
}

export interface EditionLinkRepairApplyResult {
  appliedAt: string;
  previousLinks: Array<{
    componentType: CanonicalComponentType;
    link: ScientistEditionComponentLink | null;
  }>;
  appliedLinks: ScientistEditionComponentLink[];
  refreshedProposal: EditionLinkRepairProposal;
}

export interface ScientistAuthorRecord {
  id: string; // editionId_datasetType_index
  editionId: string;
  datasetType: 'career' | 'single_year';
  recordIndex?: number;
  authFull: string;
  normalisedName: string;
  institutionName: string;
  normalisedInstitution: string;
  country: string;
  papersCount: number;
  firstPublicationYear: number;
  lastPublicationYear: number;
  importSessionId?: string;

  rankNoSelfCitations: number;
  citationsNoSelfCitations: number;
  hIndexNoSelfCitations: number;
  hmIndexNoSelfCitations: number;
  singleAuthorPapersNoSelf: number;
  singleAuthorCitationsNoSelf: number;
  singleFirstAuthorPapersNoSelf: number;
  singleFirstAuthorCitationsNoSelf: number;
  singleFirstLastAuthorPapersNoSelf: number;
  singleFirstLastAuthorCitationsNoSelf: number;
  compositeScoreNoSelf: number;

  rankAllCitations: number;
  citationsAll: number;
  hIndexAll: number;
  hmIndexAll: number;
  singleAuthorPapersAll: number;
  singleAuthorCitationsAll: number;
  singleFirstAuthorPapersAll: number;
  singleFirstAuthorCitationsAll: number;
  singleFirstLastAuthorPapersAll: number;
  singleFirstLastAuthorCitationsAll: number;
  compositeScoreAll: number;

  distinctCitingPapers: number;
  citationToCitingPaperRatio: number;
  papersCitedAtLeastOnce: number;
  selfCitationPercentage: number;

  primaryDomain: string;
  primaryField: string;
  primarySubfield: string;
  secondarySubfield: string;
  primarySubfieldRank: number;
  primarySubfieldRankNoSelf: number;
  primarySubfieldPopulation: number;

  retractedPaperCount?: number;
  citationsToRetractedPapers?: number;
  citationsFromRetractedPapers?: number;

  // Optionals
  scopusAuthorId?: string;
  orcid?: string;
  
  rawSourceRow?: string;
  createdAt: string;
}

export interface ScientistThreshold {
  id: string;
  editionId: string;
  datasetType: 'career' | 'single_year';
  level: string; // 'field' or 'subfield'
  domain: string;
  field: string;
  subfield: string;
  authorPopulation: number;
  top100kCountNoSelf: number;
  top100kPercentageNoSelf: number;
  top100kCountAll: number;
  top100kPercentageAll: number;
  topListCount: number;
  topListPercentage: number;
  citationsP25: number;
  citationsP50: number;
  citationsP75: number;
  citationsP90: number;
  citationsP95: number;
  citationsP99: number;
  compositeP25: number;
  compositeP50: number;
  compositeP75: number;
  compositeP90: number;
  compositeP95: number;
  compositeP99: number;
  topListSelectionThreshold: number;
  importSessionId?: string;
  createdAt: string;
}

export interface ScientistMaxLog {
  id: string;
  editionId: string;
  datasetType: 'career' | 'single_year';
  nc: number;
  h: number;
  hm: number;
  ncs: number;
  ncsf: number;
  npsfl?: number; // handle single-year/career names
  ncsfl: number;
  ncNoSelf: number;
  hNoSelf: number;
  hmNoSelf: number;
  ncsNoSelf: number;
  ncsfNoSelf: number;
  ncsflNoSelf: number;
  importSessionId?: string;
  createdAt: string;
}

export interface ScholarDatasetMatch {
  id: string;
  scholarId: string;
  editionId: string;
  careerAuthorRecordId?: string;
  singleYearAuthorRecordId?: string;
  matchMethod: string;
  matchConfidence: number; // 0 to 1
  reviewStatus: 'unreviewed' | 'possible_match' | 'confirmed' | 'rejected' | 'no_match';
  confirmedByScholar: boolean;
  confirmedAt?: string;
  confirmedByAdmin: boolean;
  publicVisibility: boolean;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export function createSafeTransaction(
  db: IDBDatabase,
  storeNames: string | string[],
  mode: IDBTransactionMode,
  componentType?: string,
  importSessionId?: string
): IDBTransaction {
  const requestedStores = Array.isArray(storeNames) ? storeNames : [storeNames];
  console.log("[Scholarivo IDB] Opening transaction", {
    databaseName: db.name,
    databaseVersion: db.version,
    requestedStores,
    availableStores: Array.from(db.objectStoreNames),
    componentType: componentType || "unknown",
    importSessionId: importSessionId || "unknown"
  });

  try {
    return db.transaction(storeNames, mode);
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
      throw customErr;
    }
    throw err;
  }
}

export async function verifyDatasetDatabaseSchema(): Promise<void> {
  const db = await initDatasetDB();
  const required = Object.values(DATASET_STORES);
  const missing = required.filter(name => !db.objectStoreNames.contains(name));
  if (db.version !== DATASET_DB_VERSION || missing.length > 0) {
    const detail = missing.length > 0 ? ` Missing stores: ${missing.join(", ")}.` : "";
    const customErr = new Error(`Scholarivo Dataset Centre storage upgrade is incomplete.${detail}`);
    customErr.name = "StorageSchemaError";
    console.error("[Scholarivo IDB] Version 5 schema verification failed", {
      databaseVersion: db.version,
      expectedVersion: DATASET_DB_VERSION,
      missingStores: missing,
    });
    throw customErr;
  }
}

// Data Repository Interface Methods
export const datasetRepository = {
  // FAQ Documents
  async saveFaqDocument(doc: { id: string, fileName: string, fileSize: number, checksum: string, selectedDate: string, fileBytes?: ArrayBuffer, importSessionId?: string }): Promise<void> {
    const db = await initDatasetDB();
    return new Promise((resolve, reject) => {
      const transaction = createSafeTransaction(db, DATASET_STORES.faq, "readwrite", "faq", doc.importSessionId);
      const store = transaction.objectStore(DATASET_STORES.faq);
      const request = store.put(doc);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  },

  async getFaqDocument(id: string): Promise<any | null> {
    const db = await initDatasetDB();
    return new Promise((resolve, reject) => {
      const transaction = createSafeTransaction(db, DATASET_STORES.faq, "readonly", "faq");
      const store = transaction.objectStore(DATASET_STORES.faq);
      const request = store.get(id);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
  },

  async deleteFaqDocument(id: string): Promise<void> {
    const db = await initDatasetDB();
    return new Promise((resolve, reject) => {
      const transaction = createSafeTransaction(db, DATASET_STORES.faq, "readwrite", "faq");
      const store = transaction.objectStore(DATASET_STORES.faq);
      const request = store.delete(id);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  },

  async deleteRecordsBySession(storeName: string, sessionId: string): Promise<void> {
    const db = await initDatasetDB();
    return new Promise((resolve, reject) => {
      const transaction = createSafeTransaction(db, storeName, "readwrite", "unknown", sessionId);
      const store = transaction.objectStore(storeName);
      
      if (store.indexNames.contains("importSessionId")) {
        const index = store.index("importSessionId");
        const request = index.openCursor(IDBKeyRange.only(sessionId));
        request.onsuccess = (event: any) => {
          const cursor = event.target.result;
          if (cursor) {
            cursor.delete();
            cursor.continue();
          } else {
            resolve();
          }
        };
        request.onerror = () => reject(request.error);
      } else {
        const request = store.openCursor();
        request.onsuccess = (event: any) => {
          const cursor = event.target.result;
          if (cursor) {
            if (cursor.value.importSessionId === sessionId) {
              cursor.delete();
            }
            cursor.continue();
          } else {
            resolve();
          }
        };
        request.onerror = () => reject(request.error);
      }
    });
  },

  // Editions
  async getEditions(): Promise<ScientistDatasetEdition[]> {
    const db = await initDatasetDB();
    return new Promise((resolve, reject) => {
      const transaction = createSafeTransaction(db, DATASET_STORES.editions, "readonly", "editions");
      const store = transaction.objectStore(DATASET_STORES.editions);
      const request = store.getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  },

  async getEdition(id: string): Promise<ScientistDatasetEdition | null> {
    const db = await initDatasetDB();
    return new Promise((resolve, reject) => {
      const transaction = createSafeTransaction(db, DATASET_STORES.editions, "readonly", "editions");
      const store = transaction.objectStore(DATASET_STORES.editions);
      const request = store.get(id);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
  },

  async saveEdition(edition: ScientistDatasetEdition): Promise<void> {
    const db = await initDatasetDB();
    return new Promise((resolve, reject) => {
      const transaction = createSafeTransaction(db, DATASET_STORES.editions, "readwrite", "editions");
      const store = transaction.objectStore(DATASET_STORES.editions);
      const request = store.put(edition);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  },

  async deleteEdition(id: string): Promise<void> {
    const db = await initDatasetDB();
    return new Promise((resolve, reject) => {
      const transaction = createSafeTransaction(
        db,
        [DATASET_STORES.editions, DATASET_STORES.authors, DATASET_STORES.thresholds, DATASET_STORES.maxlog, DATASET_STORES.matches],
        "readwrite",
        "editions"
      );
      
      // Delete Edition Info
      transaction.objectStore(DATASET_STORES.editions).delete(id);

      // Clean records in transaction
      const recordsStore = transaction.objectStore(DATASET_STORES.authors);
      const editionIdx = recordsStore.index("editionId");
      editionIdx.openCursor(IDBKeyRange.only(id)).onsuccess = (e: any) => {
        const cursor = e.target.result;
        if (cursor) {
          cursor.delete();
          cursor.continue();
        }
      };

      const thresholdStore = transaction.objectStore(DATASET_STORES.thresholds);
      const thresholdIdx = thresholdStore.index("editionId");
      thresholdIdx.openCursor(IDBKeyRange.only(id)).onsuccess = (e: any) => {
        const cursor = e.target.result;
        if (cursor) {
          cursor.delete();
          cursor.continue();
        }
      };

      const maxlogStore = transaction.objectStore(DATASET_STORES.maxlog);
      const maxlogIdx = maxlogStore.index("editionId");
      maxlogIdx.openCursor(IDBKeyRange.only(id)).onsuccess = (e: any) => {
        const cursor = e.target.result;
        if (cursor) {
          cursor.delete();
          cursor.continue();
        }
      };

      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  },

  // Author Records Batch Insertion
  async saveAuthorRecordsBatch(records: ScientistAuthorRecord[]): Promise<void> {
    const db = await initDatasetDB();
    return new Promise((resolve, reject) => {
      const sessionId = records[0]?.importSessionId;
      const componentType = records[0]?.datasetType;
      const transaction = createSafeTransaction(db, DATASET_STORES.authors, "readwrite", componentType, sessionId);
      const store = transaction.objectStore(DATASET_STORES.authors);
      
      for (const record of records) {
        store.put(record);
      }

      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  },

  async saveThresholdsBatch(thresholds: ScientistThreshold[]): Promise<void> {
    const db = await initDatasetDB();
    return new Promise((resolve, reject) => {
      const sessionId = thresholds[0]?.importSessionId;
      const componentType = thresholds[0]?.datasetType;
      const transaction = createSafeTransaction(db, DATASET_STORES.thresholds, "readwrite", componentType, sessionId);
      const store = transaction.objectStore(DATASET_STORES.thresholds);
      
      for (const t of thresholds) {
        store.put(t);
      }

      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  },

  async saveMaxLogsBatch(maxlogs: ScientistMaxLog[]): Promise<void> {
    const db = await initDatasetDB();
    return new Promise((resolve, reject) => {
      const sessionId = maxlogs[0]?.importSessionId;
      const transaction = createSafeTransaction(db, DATASET_STORES.maxlog, "readwrite", "maxlog", sessionId);
      const store = transaction.objectStore(DATASET_STORES.maxlog);
      
      for (const m of maxlogs) {
        store.put(m);
      }

      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  },

  // Search Author Records
  async findAuthorRecordById(id: string): Promise<ScientistAuthorRecord | null> {
    const db = await initDatasetDB();
    return new Promise((resolve, reject) => {
      const transaction = createSafeTransaction(db, DATASET_STORES.authors, "readonly", "authors");
      const store = transaction.objectStore(DATASET_STORES.authors);
      const request = store.get(id);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
  },

  async findAuthorRecordsByName(normalisedName: string, editionId: string): Promise<ScientistAuthorRecord[]> {
    const db = await initDatasetDB();
    return new Promise((resolve, reject) => {
      const transaction = createSafeTransaction(db, DATASET_STORES.authors, "readonly", "authors");
      const store = transaction.objectStore(DATASET_STORES.authors);
      const idx = store.index("normalisedName");
      
      const results: ScientistAuthorRecord[] = [];
      const query = idx.openCursor(IDBKeyRange.only(normalisedName));
      
      query.onsuccess = (e: any) => {
        const cursor = e.target.result;
        if (cursor) {
          const rec = cursor.value as ScientistAuthorRecord;
          if (rec.editionId === editionId) {
            results.push(rec);
          }
          cursor.continue();
        } else {
          resolve(results);
        }
      };
      query.onerror = () => reject(query.error);
    });
  },

  async getAuthorRecordsPage(editionId: string, type: 'career' | 'single_year', page: number, limit: number, search?: string): Promise<{ records: ScientistAuthorRecord[], total: number }> {
    const db = await initDatasetDB();
    return new Promise((resolve, reject) => {
      const transaction = createSafeTransaction(db, DATASET_STORES.authors, "readonly", "authors");
      const store = transaction.objectStore(DATASET_STORES.authors);
      const idx = store.index("editionId_datasetType");
      
      const results: ScientistAuthorRecord[] = [];
      let total = 0;
      let skipped = 0;
      const skipTarget = (page - 1) * limit;
      
      const range = IDBKeyRange.only([editionId, type]);
      const request = idx.openCursor(range);
      
      request.onsuccess = (e: any) => {
        const cursor = e.target.result;
        if (cursor) {
          const rec = cursor.value as ScientistAuthorRecord;
          
          let matchesSearch = true;
          if (search) {
            const term = search.toLowerCase();
            matchesSearch = rec.normalisedName.includes(term) || rec.normalisedInstitution.includes(term);
          }
          
          if (matchesSearch) {
            total++;
            if (skipped < skipTarget) {
              skipped++;
            } else if (results.length < limit) {
              results.push(rec);
            }
          }
          cursor.continue();
        } else {
          resolve({ records: results, total });
        }
      };
      
      request.onerror = () => reject(request.error);
    });
  },

  // Thresholds
  async getThresholdsForEdition(editionId: string, type: 'career' | 'single_year'): Promise<ScientistThreshold[]> {
    const db = await initDatasetDB();
    return new Promise((resolve, reject) => {
      const transaction = createSafeTransaction(db, DATASET_STORES.thresholds, "readonly", "thresholds");
      const store = transaction.objectStore(DATASET_STORES.thresholds);
      const idx = store.index("editionId_datasetType");
      
      const results: ScientistThreshold[] = [];
      const request = idx.openCursor(IDBKeyRange.only([editionId, type]));
      
      request.onsuccess = (e: any) => {
        const cursor = e.target.result;
        if (cursor) {
          results.push(cursor.value);
          cursor.continue();
        } else {
          resolve(results);
        }
      };
      request.onerror = () => reject(request.error);
    });
  },

  // MaxLogs
  async getMaxLogsForEdition(editionId: string): Promise<ScientistMaxLog[]> {
    const db = await initDatasetDB();
    return new Promise((resolve, reject) => {
      const transaction = createSafeTransaction(db, DATASET_STORES.maxlog, "readonly", "maxlog");
      const store = transaction.objectStore(DATASET_STORES.maxlog);
      const idx = store.index("editionId");
      
      const results: ScientistMaxLog[] = [];
      const request = idx.openCursor(IDBKeyRange.only(editionId));
      
      request.onsuccess = (e: any) => {
        const cursor = e.target.result;
        if (cursor) {
          results.push(cursor.value);
          cursor.continue();
        } else {
          resolve(results);
        }
      };
      request.onerror = () => reject(request.error);
    });
  },

  // Matches
  async getMatchesForScholar(scholarId: string): Promise<ScholarDatasetMatch[]> {
    const db = await initDatasetDB();
    return new Promise((resolve, reject) => {
      const transaction = createSafeTransaction(db, DATASET_STORES.matches, "readonly", "matches");
      const store = transaction.objectStore(DATASET_STORES.matches);
      const idx = store.index("scholarId");
      
      const results: ScholarDatasetMatch[] = [];
      const request = idx.openCursor(IDBKeyRange.only(scholarId));
      
      request.onsuccess = (e: any) => {
        const cursor = e.target.result;
        if (cursor) {
          results.push(cursor.value);
          cursor.continue();
        } else {
          resolve(results);
        }
      };
      request.onerror = () => reject(request.error);
    });
  },

  async getMatchesForScholarAndEdition(scholarId: string, editionId: string): Promise<ScholarDatasetMatch | null> {
    const db = await initDatasetDB();
    return new Promise((resolve, reject) => {
      const transaction = createSafeTransaction(db, DATASET_STORES.matches, "readonly", "matches");
      const store = transaction.objectStore(DATASET_STORES.matches);
      const idx = store.index("scholarId_editionId");
      const request = idx.get([scholarId, editionId]);
      
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
  },

  async saveMatch(match: ScholarDatasetMatch): Promise<void> {
    const db = await initDatasetDB();
    return new Promise((resolve, reject) => {
      const transaction = createSafeTransaction(db, DATASET_STORES.matches, "readwrite", "matches");
      const store = transaction.objectStore(DATASET_STORES.matches);
      const request = store.put(match);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  },

  async deleteMatch(id: string): Promise<void> {
    const db = await initDatasetDB();
    return new Promise((resolve, reject) => {
      const transaction = createSafeTransaction(db, DATASET_STORES.matches, "readwrite", "matches");
      const store = transaction.objectStore(DATASET_STORES.matches);
      const request = store.delete(id);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  },

  async deleteImportSession(sessionId: string): Promise<void> {
    const db = await initDatasetDB();
    return new Promise((resolve, reject) => {
      const transaction = createSafeTransaction(db, DATASET_STORES.sessions, "readwrite", "sessions", sessionId);
      const store = transaction.objectStore(DATASET_STORES.sessions);
      const request = store.delete(sessionId);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  },

  async getImportSession(sessionId: string): Promise<any> {
    const db = await initDatasetDB();
    return new Promise((resolve, reject) => {
      const transaction = createSafeTransaction(db, DATASET_STORES.sessions, "readonly", "sessions", sessionId);
      const store = transaction.objectStore(DATASET_STORES.sessions);
      const request = store.get(sessionId);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
  },

  async getAllMatches(): Promise<ScholarDatasetMatch[]> {
    const db = await initDatasetDB();
    return new Promise((resolve, reject) => {
      const transaction = createSafeTransaction(db, DATASET_STORES.matches, "readonly", "matches");
      const store = transaction.objectStore(DATASET_STORES.matches);
      const request = store.getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  },

  async discoverEditionComponentCandidates(edition: ScientistDatasetEdition) {
    return discoverEditionComponentCandidates(edition);
  },

  async applyApprovedEditionComponentLinks(
    edition: ScientistDatasetEdition,
    approvedProposal: EditionLinkRepairProposal,
  ): Promise<EditionLinkRepairApplyResult> {
    if (edition.editionYear !== 2025) {
      throw new Error("Link repair is approved only for the 2025 edition.");
    }
    if (
      approvedProposal.editionId !== edition.id ||
      approvedProposal.editionYear !== edition.editionYear ||
      approvedProposal.components.length !== REQUIRED_DATASET_COMPONENTS.length
    ) {
      throw new Error("The approved proposal does not match this edition or is incomplete.");
    }

    const refreshedProposal = await discoverEditionComponentCandidates(edition);
    const validatedCandidates = new Map<CanonicalComponentType, any>();
    const componentStores: Record<CanonicalComponentType, string> = {
      careerAuthor: DATASET_STORES.authors,
      singleYearAuthor: DATASET_STORES.authors,
      careerThresholds: DATASET_STORES.thresholds,
      singleYearThresholds: DATASET_STORES.thresholds,
      careerMaxLog: DATASET_STORES.maxlog,
      singleYearMaxLog: DATASET_STORES.maxlog,
      methodologyDocument: DATASET_STORES.faq,
    };

    for (const componentType of REQUIRED_DATASET_COMPONENTS) {
      const approved = approvedProposal.components.find(item => item.componentType === componentType);
      const refreshed = refreshedProposal.components.find(item => item.componentType === componentType);
      if (!approved || !refreshed) {
        throw new Error(`${componentType}: proposal row is missing.`);
      }
      if (
        approved.proposedImportSessionId !== refreshed.proposedImportSessionId ||
        refreshed.status !== "Safe candidate" ||
        refreshed.confidence !== "High" ||
        !refreshed.proposedImportSessionId
      ) {
        throw new Error(`${componentType}: the approved candidate changed during revalidation.`);
      }

      const candidate = refreshed.candidates.find(item =>
        item.importSessionId === refreshed.proposedImportSessionId
      );
      if (!candidate) {
        throw new Error(`${componentType}: the proposed session is no longer available.`);
      }

      const session = await this.getImportSession(candidate.importSessionId);
      if (!session) {
        throw new Error(`${componentType}: import session ${candidate.importSessionId} no longer exists.`);
      }
      const normalizedSessionComponent = componentType === "methodologyDocument"
        ? normalizeComponentType(session.componentType, session.datasetType, DATASET_STORES.faq) || "methodologyDocument"
        : normalizeComponentType(
          session.componentType,
          session.datasetType,
          componentStores[componentType],
        );
      const expectedDatasetType = expectedDatasetTypeForComponent(componentType);
      const sessionMatchesEdition = session.editionId === edition.id ||
        Number(session.editionYear) === Number(edition.editionYear);
      const expectedCount = EXPECTED_2025_COUNTS[componentType];

      if (normalizedSessionComponent !== componentType) {
        throw new Error(`${componentType}: normalized import-session component type changed.`);
      }
      if (
        expectedDatasetType !== null &&
        normalizeDatasetTypeForComponent(
          session.datasetType ?? candidate.rawDatasetType ?? candidate.recordDatasetType,
          componentType,
        ) !== expectedDatasetType
      ) {
        throw new Error(`${componentType}: normalized dataset type changed.`);
      }
      if (!sessionMatchesEdition) {
        throw new Error(`${componentType}: import session no longer identifies Edition 2025.`);
      }
      if (
        candidate.persistedRows !== expectedCount ||
        refreshed.persistedRecordCount !== expectedCount ||
        refreshed.expectedRecordCount !== expectedCount
      ) {
        throw new Error(`${componentType}: persisted count changed; expected ${expectedCount}, found ${candidate.persistedRows}.`);
      }
      validatedCandidates.set(componentType, { candidate, session, expectedCount });
    }

    const db = await initDatasetDB();
    const existingLinks = await new Promise<ScientistEditionComponentLink[]>((resolve, reject) => {
      const transaction = createSafeTransaction(db, DATASET_STORES.links, "readonly", "links");
      const request = transaction.objectStore(DATASET_STORES.links)
        .index("editionId")
        .getAll(IDBKeyRange.only(edition.id));
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });

    const previousLinks: EditionLinkRepairApplyResult["previousLinks"] = [];
    for (const componentType of REQUIRED_DATASET_COMPONENTS) {
      const matchingLinks = existingLinks.filter(link =>
        normalizeComponentType(link.componentType, link.normalizedDatasetType) === componentType
      );
      if (matchingLinks.length > 1) {
        throw new Error(`${componentType}: more than one existing link state was found.`);
      }
      if (matchingLinks.some(link => link.linkStatus === "authoritative")) {
        throw new Error(`${componentType}: an authoritative link already exists.`);
      }
      previousLinks.push({ componentType, link: matchingLinks[0] || null });
    }

    const appliedAt = new Date().toISOString();
    const appliedLinks = REQUIRED_DATASET_COMPONENTS.map(componentType => {
      const { candidate, expectedCount } = validatedCandidates.get(componentType)!;
      const previous = previousLinks.find(item => item.componentType === componentType)?.link;
      return {
        id: previous?.id || `${edition.id}::${componentType}`,
        editionId: edition.id,
        editionYear: edition.editionYear,
        componentType,
        normalizedDatasetType: expectedDatasetTypeForComponent(componentType),
        importSessionId: candidate.importSessionId,
        ...(candidate.sourceFilename ? { sourceFilename: candidate.sourceFilename } : {}),
        ...(candidate.checksum ? { checksum: candidate.checksum } : {}),
        expectedRecordCount: expectedCount,
        persistedRecordCount: candidate.persistedRows,
        linkStatus: "authoritative" as const,
        createdAt: previous?.createdAt || appliedAt,
        updatedAt: appliedAt,
      };
    });

    await new Promise<void>((resolve, reject) => {
      const transaction = createSafeTransaction(db, DATASET_STORES.links, "readwrite", "links");
      const store = transaction.objectStore(DATASET_STORES.links);
      let failedComponent = "unknown component";

      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(new Error(
        `${failedComponent}: link transaction aborted; all previous link states were preserved.`,
      ));
      transaction.onerror = () => {
        // onabort reports the component and confirms rollback.
      };

      for (const link of appliedLinks) {
        try {
          failedComponent = link.componentType;
          const request = store.put(link);
          request.onerror = () => {
            failedComponent = link.componentType;
          };
        } catch {
          failedComponent = link.componentType;
          transaction.abort();
          break;
        }
      }
    });

    return { appliedAt, previousLinks, appliedLinks, refreshedProposal };
  },

  async auditEditionIntegrity(edition: ScientistDatasetEdition): Promise<ScientistDatasetEdition> {
    const db = await initDatasetDB();
    const links = await new Promise<any[]>((resolve) => {
      const tx = createSafeTransaction(db, DATASET_STORES.links, "readonly", "links");
      const store = tx.objectStore(DATASET_STORES.links);
      const request = store.index("editionId").getAll(IDBKeyRange.only(edition.id));
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => resolve([]);
    });

    const linksByComponent = new Map<CanonicalComponentType, any[]>();
    for (const componentType of REQUIRED_DATASET_COMPONENTS) {
      linksByComponent.set(
        componentType,
        links.filter(link =>
          link.linkStatus === "authoritative" &&
          normalizeComponentType(link.componentType, link.normalizedDatasetType) === componentType
        ),
      );
    }

    const componentLabels: Record<CanonicalComponentType, string> = {
      careerAuthor: "Career Author",
      singleYearAuthor: "Single-Year Author",
      careerThresholds: "Career Thresholds",
      singleYearThresholds: "Single-Year Thresholds",
      careerMaxLog: "Career Max-Log",
      singleYearMaxLog: "Single-Year Max-Log",
      methodologyDocument: "Methodology FAQ",
    };
    const componentStores: Record<CanonicalComponentType, string> = {
      careerAuthor: DATASET_STORES.authors,
      singleYearAuthor: DATASET_STORES.authors,
      careerThresholds: DATASET_STORES.thresholds,
      singleYearThresholds: DATASET_STORES.thresholds,
      careerMaxLog: DATASET_STORES.maxlog,
      singleYearMaxLog: DATASET_STORES.maxlog,
      methodologyDocument: DATASET_STORES.faq,
    };
    const missingComponents: string[] = [];
    const ambiguousComponents: string[] = [];
    const unknownComponents: string[] = [];
    const linkedEvidence = new Map<CanonicalComponentType, { link: any; session: any; persistedRows: number; document?: any }>();
    const linkedSessions = new Map<CanonicalComponentType, any>();
    const expectedCounts: Record<CanonicalComponentType, number | null> = {
      careerAuthor: edition.editionYear === 2025 ? 230333 : null,
      singleYearAuthor: edition.editionYear === 2025 ? 236313 : null,
      careerThresholds: 176,
      singleYearThresholds: 176,
      careerMaxLog: 1,
      singleYearMaxLog: 1,
      methodologyDocument: 1,
    };

    for (const componentType of REQUIRED_DATASET_COMPONENTS) {
      const componentLinks = linksByComponent.get(componentType) || [];
      if (componentLinks.length === 0) {
        missingComponents.push(`${componentLabels[componentType]} (not yet migrated)`);
        continue;
      }
      if (componentLinks.length > 1) {
        ambiguousComponents.push(componentLabels[componentType]);
        continue;
      }

      const link = componentLinks[0];
      if (link.editionId !== edition.id || Number(link.editionYear) !== Number(edition.editionYear)) {
        unknownComponents.push(`${componentLabels[componentType]} (link edition mismatch)`);
        continue;
      }
      const session = await this.getImportSession(link.importSessionId);
      if (!session) {
        unknownComponents.push(`${componentLabels[componentType]} (linked session missing)`);
        continue;
      }
      linkedSessions.set(componentType, session);
      const expectedDatasetType = expectedComparableDatasetTypeForComponent(componentType);
      const normalizedLinkDatasetType = normalizeDatasetTypeForComponent(
        link.normalizedDatasetType,
        componentType,
      );
      const normalizedSessionDatasetType = normalizeDatasetTypeForComponent(
        session.datasetType,
        componentType,
      );
      if (
        normalizedSessionDatasetType !== expectedDatasetType ||
        normalizedLinkDatasetType !== expectedDatasetType ||
        normalizedSessionDatasetType !== normalizedLinkDatasetType
      ) {
        unknownComponents.push(
          `${componentLabels[componentType]} (linked session dataset type mismatch; ` +
          `raw session type=${JSON.stringify(session.datasetType ?? null)}; ` +
          `normalized session type=${normalizedSessionDatasetType ?? "unrecognized"}; ` +
          `raw linked type=${JSON.stringify(link.normalizedDatasetType ?? null)}; ` +
          `linked normalized type=${normalizedLinkDatasetType ?? "unrecognized"}; ` +
          `expected component type=${expectedDatasetType})`,
        );
        continue;
      }
      const normalizedSessionComponent = componentType === "methodologyDocument"
        ? normalizeComponentType(session.componentType, session.datasetType, DATASET_STORES.faq) || "methodologyDocument"
        : normalizeComponentType(session.componentType, session.datasetType, componentStores[componentType]);
      if (normalizedSessionComponent !== componentType) {
        unknownComponents.push(`${componentLabels[componentType]} (linked session component mismatch)`);
        continue;
      }
      if (
        session.editionId !== edition.id &&
        Number(session.editionYear) !== Number(edition.editionYear)
      ) {
        unknownComponents.push(`${componentLabels[componentType]} (linked session edition mismatch)`);
        continue;
      }

      let persistedRows = 0;
      let document: any = undefined;
      if (componentType === "methodologyDocument") {
        const documents = await new Promise<any[]>((resolve) => {
          const tx = createSafeTransaction(db, DATASET_STORES.faq, "readonly", "faq", link.importSessionId);
          const store = tx.objectStore(DATASET_STORES.faq);
          if (!store.indexNames.contains("importSessionId")) return resolve([]);
          const request = store.index("importSessionId").getAll(IDBKeyRange.only(link.importSessionId));
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => resolve([]);
        });
        document = documents[0];
        persistedRows = documents.length;
      } else {
        persistedRows = await new Promise<number>((resolve) => {
          const tx = createSafeTransaction(db, componentStores[componentType], "readonly", componentType, link.importSessionId);
          const store = tx.objectStore(componentStores[componentType]);
          const request = store.index("importSessionId").count(IDBKeyRange.only(link.importSessionId));
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => resolve(0);
        });
      }
      const expectedCount = expectedCounts[componentType];
      if (
        expectedCount === null ||
        persistedRows !== expectedCount ||
        link.persistedRecordCount !== persistedRows ||
        link.expectedRecordCount !== expectedCount
      ) {
        unknownComponents.push(
          `${componentLabels[componentType]} (expected ${expectedCount ?? "known count"}, found ${persistedRows})`,
        );
      }
      if (
        (componentType === "careerAuthor" || componentType === "singleYearAuthor") &&
        Number(session.recordCount) !== expectedCount
      ) {
        unknownComponents.push(
          `${componentLabels[componentType]} source rows (expected ${expectedCount}, found ${session.recordCount ?? "unknown"})`,
        );
      }
      linkedEvidence.set(componentType, { link, session, persistedRows, document });
    }

    const evidenceFor = (componentType: CanonicalComponentType) => linkedEvidence.get(componentType);
    const career = evidenceFor("careerAuthor");
    const singleYear = evidenceFor("singleYearAuthor");
    const parseDuplicateSummary = (session: any) => {
      if (!session?.duplicateSummary) return { duplicateRows: undefined, possibleSameNameCount: undefined };
      try { return JSON.parse(session.duplicateSummary); }
      catch { return { duplicateRows: undefined, possibleSameNameCount: undefined }; }
    };
    const careerDup = parseDuplicateSummary(career?.session);
    const singleYearDup = parseDuplicateSummary(singleYear?.session);
    const faq = evidenceFor("methodologyDocument");
    const positiveCount = (...values: unknown[]): number | undefined => {
      for (const value of values) {
        const numberValue = Number(value);
        if (Number.isFinite(numberValue) && numberValue > 0) return numberValue;
      }
      return undefined;
    };
    const persistedSummaryCount = (
      componentType: CanonicalComponentType,
      previousCount: unknown,
      editionSummaryCount?: unknown,
    ): number => {
      const evidence = evidenceFor(componentType);
      const expectedCount = expectedCounts[componentType];
      if (evidence && expectedCount !== null && evidence.persistedRows === expectedCount) {
        return evidence.persistedRows;
      }
      return positiveCount(
        previousCount,
        editionSummaryCount,
        linkedSessions.get(componentType)?.recordCount,
      ) ?? 0;
    };
    const careerSession = career?.session || linkedSessions.get("careerAuthor");
    const singleYearSession = singleYear?.session || linkedSessions.get("singleYearAuthor");

    const updatedEdition: ScientistDatasetEdition = {
      ...edition,
      careerSourceRows: careerSession?.recordCount ?? edition.careerSourceRows ?? edition.careerRecordCount,
      careerValidRows: careerSession?.validRecordCount ?? edition.careerValidRows,
      careerMalformedRows: careerSession?.malformedRecordCount ?? edition.careerMalformedRows,
      careerExactDuplicateRows: careerDup.duplicateRows ?? edition.careerExactDuplicateRows,
      careerPossibleSameNameRows: careerDup.possibleSameNameCount ?? edition.careerPossibleSameNameRows,
      careerPersistedRows: persistedSummaryCount(
        "careerAuthor",
        edition.careerPersistedRows,
        edition.careerRecordCount,
      ),
      careerUniquePersistedRows: edition.careerUniquePersistedRows,
      careerBatchCount: career
        ? Number.isFinite(Number(career.session.batchCount))
          ? Number(career.session.batchCount)
          : Math.ceil(career.persistedRows / 1000)
        : edition.careerBatchCount ?? 0,
      singleYearSourceRows: singleYearSession?.recordCount ?? edition.singleYearSourceRows ?? edition.singleYearRecordCount,
      singleYearValidRows: singleYearSession?.validRecordCount ?? edition.singleYearValidRows,
      singleYearMalformedRows: singleYearSession?.malformedRecordCount ?? edition.singleYearMalformedRows,
      singleYearExactDuplicateRows: singleYearDup.duplicateRows ?? edition.singleYearExactDuplicateRows,
      singleYearPossibleSameNameRows: singleYearDup.possibleSameNameCount ?? edition.singleYearPossibleSameNameRows,
      singleYearPersistedRows: persistedSummaryCount(
        "singleYearAuthor",
        edition.singleYearPersistedRows,
        edition.singleYearRecordCount,
      ),
      singleYearUniquePersistedRows: edition.singleYearUniquePersistedRows,
      singleYearBatchCount: singleYear
        ? Number.isFinite(Number(singleYear.session.batchCount))
          ? Number(singleYear.session.batchCount)
          : Math.ceil(singleYear.persistedRows / 1000)
        : edition.singleYearBatchCount ?? 0,
      careerThresholdRows: persistedSummaryCount("careerThresholds", edition.careerThresholdRows),
      singleYearThresholdRows: persistedSummaryCount("singleYearThresholds", edition.singleYearThresholdRows),
      careerMaxLogRows: persistedSummaryCount("careerMaxLog", edition.careerMaxLogRows),
      singleYearMaxLogRows: persistedSummaryCount("singleYearMaxLog", edition.singleYearMaxLogRows),
      methodologyDocumentPresent: faq ? faq.persistedRows === 1 : edition.methodologyDocumentPresent,
      methodologyChecksum: faq?.document?.checksum ?? edition.methodologyChecksum,
      integrityMissingComponents: missingComponents,
      integrityAmbiguousComponents: ambiguousComponents,
      integrityUnknownComponents: unknownComponents,
      integrityStatus: "Failed",
      integrityAuditedAt: new Date().toISOString(),
      linkedComponentSummary: REQUIRED_DATASET_COMPONENTS.flatMap(componentType => {
        const evidence = evidenceFor(componentType);
        const expectedRecordCount = expectedCounts[componentType];
        if (!evidence || expectedRecordCount === null) return [];
        return [{
          componentType,
          importSessionId: evidence.link.importSessionId,
          persistedRecordCount: evidence.persistedRows,
          expectedRecordCount,
          linkStatus: "authoritative" as const,
        }];
      }),
    };

    const allCountsPass = REQUIRED_DATASET_COMPONENTS.every(componentType => {
      const expected = expectedCounts[componentType];
      const actual = evidenceFor(componentType)?.persistedRows;
      return expected !== null && actual === expected;
    });
    const allEvidenceGenuine = REQUIRED_DATASET_COMPONENTS.every(componentType => {
      const evidence = evidenceFor(componentType);
      return !!(evidence?.link.checksum || evidence?.session.checksum) &&
        evidence?.session.completionStatus === "completed";
    });
    if (
      missingComponents.length === 0 &&
      ambiguousComponents.length === 0 &&
      unknownComponents.length === 0 &&
      allCountsPass &&
      allEvidenceGenuine
    ) {
      updatedEdition.integrityStatus = "Passed";
      if (updatedEdition.status === "failed") updatedEdition.status = "ready";
    }
    return updatedEdition;
  }
};
