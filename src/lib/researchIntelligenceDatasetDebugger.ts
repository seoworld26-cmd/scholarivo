import {
  DATASET_DB_NAME,
  DATASET_DB_VERSION,
  DATASET_STORES,
  REQUIRED_DATASET_COMPONENTS,
  expectedComparableDatasetTypeForComponent,
  initDatasetDB,
  normalizeComponentType,
  normalizeDatasetTypeForComponent,
  type CanonicalComponentType,
  type ScientistEditionComponentLink,
} from "./researchIntelligenceDatasetDb";
import {
  datasetRepository,
  type ScientistAuthorRecord,
  type ScientistDatasetEdition,
} from "./researchIntelligenceDatasetRepository";
import {
  calculateMatchConfidence,
  normaliseCompareString,
} from "./topScientistsMatching";

export interface DebugProgress {
  stage: string;
  percentage: number;
  recordsScanned: number;
}

export interface DebugLogRecord {
  id: string;
  timestamp: string;
  owner: string;
  action: string;
  edition?: string;
  component?: string;
  result: "Passed" | "Warning" | "Failed" | "Cancelled" | "Completed";
  durationMs: number;
  counts?: Record<string, number>;
  summary?: string;
}

export interface SchemaStoreReport {
  name: string;
  keyPath: string | string[] | null;
  autoIncrement: boolean;
  approximateRecordCount: number;
  status: "Present" | "Missing" | "Unexpected" | "Index incomplete";
  indexes: Array<{ name: string; keyPath: string | string[]; unique: boolean; multiEntry: boolean }>;
}

export interface SystemOverviewReport {
  generatedAt: string;
  databaseName: string;
  databaseVersion: number;
  objectStoreCount: number;
  activeEdition: string | null;
  importedEditionCount: number;
  totalAuthorRecords: number;
  totalThresholdRecords: number;
  totalMaxLogRecords: number;
  faqDocumentCount: number;
  importSessionCount: number;
  authoritativeLinkCount: number;
  orphanSessionCount: number;
  storageEstimate: { usage?: number; quota?: number };
  lastIntegrityCheck: string | null;
  lastRepairAction: string | null;
  health: "Healthy" | "Warning" | "Critical" | "Not checked";
  statusMessage: string;
  warnings: string[];
  schema: SchemaStoreReport[];
}

export interface EditionInspectionReport {
  generatedAt: string;
  edition: ScientistDatasetEdition;
  auditedEdition: ScientistDatasetEdition;
  authoritativeLinkCount: number;
  candidateSessionCount: number;
  warnings: string[];
  components: Array<{
    componentType: CanonicalComponentType;
    importSessionId: string | null;
    normalizedDatasetType: string | null;
    sourceFilename?: string;
    checksumAvailable: boolean;
    expectedCount: number | null;
    persistedCount: number;
    malformedCount?: number;
    duplicateCount?: number;
    linkStatus: string;
    auditStatus: "Passed" | "Failed";
  }>;
}

export interface LinkDiagnosticRow extends ScientistEditionComponentLink {
  diagnostics: string[];
}

export interface SessionDiagnosticRow {
  sessionId: string;
  session: any;
  normalizedComponentType: CanonicalComponentType | null;
  normalizedDatasetType: string | null;
  linkedEdition: string | null;
  classification:
    | "Authoritative and linked"
    | "Superseded but populated"
    | "Empty failed session"
    | "Cancelled session"
    | "Stale session"
    | "Ambiguous session"
    | "Orphaned FAQ/document session"
    | "Orphaned component session";
  authoritativeReference: boolean;
  anyLinkReference: boolean;
  recordsReferenceSession: boolean;
  expectedRecordCount: number | null;
  persistedRows: number | null;
  faqDocuments: number;
  cleanupEligible: boolean;
  archiveEligible: boolean;
  activeEditionDependency: boolean;
  belongsToOtherValidEdition: boolean;
  awaitingImportCompletion: boolean;
  dependencyCount: number;
  scholarMatchCount: number;
  proposedAction: "Delete" | "Archive or retain" | "Protect";
  riskLevel: "Low" | "Medium" | "High" | "Protected";
  estimatedStorageReclaimBytes: number;
  protectionReason: string;
  reason: string;
}

export interface OrphanCleanupPreview {
  generatedAt: string;
  databaseVersion: number;
  activeEditionId: string | null;
  authoritativeSessionCount: number;
  authoritativeSessionIds: string[];
  orphanSessionCount: number;
  safeToRemoveCount: number;
  requiringReviewCount: number;
  deleteSessions: SessionDiagnosticRow[];
  archiveSessions: SessionDiagnosticRow[];
  retainedSessions: SessionDiagnosticRow[];
  recordCountsAffected: number;
  faqDocumentsAffected: number;
  componentLinksAffected: number;
  estimatedStorageReclaimBytes: number;
  integrityDiagnostics: CleanupIntegrityDiagnostics | null;
}

export interface CleanupIntegrityDiagnostics {
  activeEditionId: string;
  storedIntegrityStatus: unknown;
  computedLiveIntegrityStatus: string;
  latestAuditTimestampUtc: string | null;
  latestAuditTimestampLocal: string | null;
  authoritativeLinkCount: number;
  totalImportSessionCount: number;
  orphanCandidateCount: number;
  components: CleanupComponentCountComparison[];
  cleanupGuardResult: "Passed" | "Failed";
  failures: string[];
}

export interface CleanupComponentCountComparison {
  componentType: CanonicalComponentType;
  expectedComponentCount: number;
  livePersistedComponentCount: number;
  boundedPersistedComponentCount: number;
  normalizedDatasetType: "career" | "single_year" | "document";
  linkedImportSessionId: string | null;
}

export interface CleanupVerificationSnapshot {
  importSessions: number;
  editionComponentLinks: number;
  authoritativeSessions: number;
  authoritativeSessionIds: string[];
  orphanSessions: number;
  authors: number;
  careerAuthors: number;
  singleYearAuthors: number;
  thresholds: number;
  maxLog: number;
  faqDocuments: number;
  activeLinksReferencingDeletedSessions: number;
  activeEditionDependenciesReferencingDeletedSessions: number;
  activeEditionIntegrity: "Passed" | "Failed";
}

export interface CleanupAuditEntry {
  cleanupAuditId: string;
  cleanupId?: string;
  timestamp: string;
  localTimestamp?: string;
  ownerIdentity: string;
  databaseName: string;
  schemaVersion: number;
  importSessionCountBefore?: number;
  importSessionCountAfter?: number;
  deletedSessionIds: string[];
  deletedSessionCount: number;
  recordsAffected: number;
  recordCountAffected?: number;
  authoritativeLinkCountBefore?: number;
  authoritativeLinkCountAfter?: number;
  authoritativeSessionIdsBefore?: string[];
  authoritativeSessionIdsAfter?: string[];
  authorCountBefore?: number;
  authorCountAfter?: number;
  thresholdCountBefore?: number;
  thresholdCountAfter?: number;
  maxLogCountBefore?: number;
  maxLogCountAfter?: number;
  faqCountBefore?: number;
  faqCountAfter?: number;
  orphanSessionCountBefore?: number;
  orphanSessionCountAfter?: number;
  storageEstimateBefore?: number;
  storageEstimateAfter?: number;
  activeEditionId: string | null;
  activeEditionIntegrityBefore: string;
  activeEditionIntegrityAfter: string;
  result: "Success" | "Failed";
  failureReason?: string;
  technicalDetails?: { name?: string; message?: string; stack?: string };
  integrityDiagnosticsBefore?: CleanupIntegrityDiagnostics;
  integrityDiagnosticsAfter?: CleanupIntegrityDiagnostics;
  verificationBefore?: CleanupVerificationSnapshot;
  verificationAfter?: CleanupVerificationSnapshot;
}

export interface ControlledCleanupResult {
  audit: CleanupAuditEntry;
  previewAfter: OrphanCleanupPreview;
}

export interface RecordSampleReport {
  generatedAt: string;
  editionId: string;
  datasetType: "career" | "single_year";
  totalPersistedRows: number;
  recordsScanned: number;
  sampleSize: number;
  issueCounts: Record<string, number>;
  rowsBySession: Record<string, number>;
  sample: ScientistAuthorRecord[];
}

export interface MatchDebugInput {
  fullName: string;
  alternativeName?: string;
  affiliation?: string;
  country?: string;
  scopusId?: string;
  orcid?: string;
  emailDomain?: string;
  editionId: string;
  datasetType: "career" | "single_year";
}

export interface MatchDebugReport {
  generatedAt: string;
  input: MatchDebugInput;
  exactNameCandidateCount: number;
  normalizedNameCandidateCount: number;
  affiliationCandidateCount: number;
  countryCandidateCount: number;
  scopusIdMatchCount: number;
  orcidMatchCount: number;
  decision: "Verified match" | "Possible match" | "Ambiguous" | "Not found" | "Insufficient information";
  reason: string;
  stages: Array<{
    stage: string;
    query: string;
    indexUsed: string;
    recordsScanned: number;
    candidatesFound: number;
    rejectionReason: string | null;
    elapsedMs: number;
  }>;
  generatedNameVariants: string[];
  notFoundExplanation?: {
    idFieldsAbsentOrUnmatched: string;
    nameVariantResult: string;
    institutionCountryFiltering: string;
    nearCandidateResult: string;
    applicationStatus: string;
  };
  candidates: Array<{
    record: ScientistAuthorRecord;
    confidence: number;
    method: string;
    matchedFields: string[];
    unmatchedFields: string[];
  }>;
}

const DEBUG_LOG_KEY = "scholarivo_dataset_debug_logs_v1";
const CLEANUP_AUDIT_KEY = "scholarivo_dataset_cleanup_audits_v1";
const EXPECTED_INDEXES: Partial<Record<string, string[]>> = {
  [DATASET_STORES.editions]: ["editionYear", "status"],
  [DATASET_STORES.authors]: ["editionId", "datasetType", "editionId_datasetType", "importSessionId", "normalisedName"],
  [DATASET_STORES.thresholds]: ["editionId", "datasetType", "importSessionId"],
  [DATASET_STORES.maxlog]: ["editionId", "datasetType", "importSessionId"],
  [DATASET_STORES.faq]: ["editionId", "importSessionId"],
  [DATASET_STORES.sessions]: ["editionId", "editionYear", "componentType", "datasetType"],
  [DATASET_STORES.links]: ["editionId", "componentType", "importSessionId", "editionId_componentType"],
  [DATASET_STORES.matches]: ["scholarId", "editionId", "scholarId_editionId"],
};

function abortIfNeeded(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException("This diagnostic was cancelled.", "AbortError");
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function getAll(db: IDBDatabase, storeName: string): Promise<any[]> {
  return requestResult(db.transaction(storeName, "readonly").objectStore(storeName).getAll());
}

async function countByIndex(db: IDBDatabase, storeName: string, indexName: string, key: IDBValidKey): Promise<number> {
  const store = db.transaction(storeName, "readonly").objectStore(storeName);
  if (!store.indexNames.contains(indexName)) return 0;
  return requestResult(store.index(indexName).count(IDBKeyRange.only(key)));
}

async function getByIndex(db: IDBDatabase, storeName: string, indexName: string, key: IDBValidKey, limit = 100): Promise<any[]> {
  const store = db.transaction(storeName, "readonly").objectStore(storeName);
  if (!store.indexNames.contains(indexName)) return [];
  return requestResult(store.index(indexName).getAll(IDBKeyRange.only(key), limit));
}

async function getByIndexPrefix(
  db: IDBDatabase,
  storeName: string,
  indexName: string,
  prefix: string,
  limit = 100,
): Promise<any[]> {
  if (!prefix) return [];
  const store = db.transaction(storeName, "readonly").objectStore(storeName);
  if (!store.indexNames.contains(indexName)) return [];
  const range = IDBKeyRange.bound(prefix, `${prefix}\uffff`);
  return requestResult(store.index(indexName).getAll(range, limit));
}

const EXPECTED_2025_COMPONENT_COUNTS: Record<CanonicalComponentType, number> = {
  careerAuthor: 230333,
  singleYearAuthor: 236313,
  careerThresholds: 176,
  singleYearThresholds: 176,
  careerMaxLog: 1,
  singleYearMaxLog: 1,
  methodologyDocument: 1,
};

function componentStore(componentType: CanonicalComponentType): string {
  if (componentType.endsWith("Author")) return DATASET_STORES.authors;
  if (componentType.endsWith("Thresholds")) return DATASET_STORES.thresholds;
  if (componentType.endsWith("MaxLog")) return DATASET_STORES.maxlog;
  return DATASET_STORES.faq;
}

function componentCount(edition: ScientistDatasetEdition, componentType: CanonicalComponentType): number {
  const values: Record<CanonicalComponentType, number | undefined> = {
    careerAuthor: edition.careerPersistedRows,
    singleYearAuthor: edition.singleYearPersistedRows,
    careerThresholds: edition.careerThresholdRows,
    singleYearThresholds: edition.singleYearThresholdRows,
    careerMaxLog: edition.careerMaxLogRows,
    singleYearMaxLog: edition.singleYearMaxLogRows,
    methodologyDocument: edition.methodologyDocumentPresent ? 1 : 0,
  };
  return values[componentType] ?? 0;
}

function formatAuditTimestampForBrowser(timestamp?: string): string | null {
  if (!timestamp) return null;
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleString();
}

function isEquivalentPassedIntegrity(value: unknown): boolean {
  if (value === true) return true;
  if (typeof value !== "string") return false;
  return ["passed", "pass", "true"].includes(value.trim().toLowerCase());
}

async function runLiveCleanupIntegrityAudit(
  edition: ScientistDatasetEdition,
  orphanCandidateCount = 0,
): Promise<CleanupIntegrityDiagnostics> {
  const auditedEdition = await datasetRepository.auditEditionIntegrity(edition);
  const db = await initDatasetDB();
  const [links, sessions] = await Promise.all([
    getByIndex(db, DATASET_STORES.links, "editionId", edition.id, 50),
    getAll(db, DATASET_STORES.sessions),
  ]);
  const authoritativeLinkCount = links.filter(link => link.linkStatus === "authoritative").length;
  const components = REQUIRED_DATASET_COMPONENTS.map(componentType => {
    const link = links.find(item =>
      item.linkStatus === "authoritative" &&
      normalizeComponentType(item.componentType, item.normalizedDatasetType) === componentType
    );
    const summary = (auditedEdition.linkedComponentSummary || []).find(item => item.componentType === componentType);
    return {
      componentType,
      expectedComponentCount: EXPECTED_2025_COMPONENT_COUNTS[componentType],
      livePersistedComponentCount: componentCount(auditedEdition, componentType),
      boundedPersistedComponentCount: summary?.persistedRecordCount ?? 0,
      normalizedDatasetType: expectedComparableDatasetTypeForComponent(componentType),
      linkedImportSessionId: link?.importSessionId || null,
    };
  });
  const failures = [
    ...(auditedEdition.integrityMissingComponents || []),
    ...(auditedEdition.integrityAmbiguousComponents || []),
    ...(auditedEdition.integrityUnknownComponents || []),
  ];
  const liveIntegrityPassed = isEquivalentPassedIntegrity(auditedEdition.integrityStatus);
  for (const component of components) {
    if (!component.linkedImportSessionId) failures.push(`${component.componentType}: authoritative session link is missing.`);
    if (component.livePersistedComponentCount !== component.expectedComponentCount) {
      failures.push(`${component.componentType}: live persisted count ${component.livePersistedComponentCount}, expected ${component.expectedComponentCount}.`);
    }
    if (component.boundedPersistedComponentCount !== component.expectedComponentCount) {
      failures.push(`${component.componentType}: authoritative bounded count ${component.boundedPersistedComponentCount}, expected ${component.expectedComponentCount}.`);
    }
  }
  const guardPassed = edition.id === "edition_2025" && liveIntegrityPassed &&
    authoritativeLinkCount === REQUIRED_DATASET_COMPONENTS.length && failures.length === 0;
  if (!liveIntegrityPassed && failures.length === 0) {
    failures.push(`Live integrity audit returned ${auditedEdition.integrityStatus || "Not Checked"}.`);
  }
  return {
    activeEditionId: edition.id,
    storedIntegrityStatus: edition.integrityStatus ?? "Not Checked",
    computedLiveIntegrityStatus: liveIntegrityPassed ? "Passed" : String(auditedEdition.integrityStatus || "Not Checked"),
    latestAuditTimestampUtc: auditedEdition.integrityAuditedAt || edition.integrityAuditedAt || null,
    latestAuditTimestampLocal: formatAuditTimestampForBrowser(auditedEdition.integrityAuditedAt || edition.integrityAuditedAt),
    authoritativeLinkCount,
    totalImportSessionCount: sessions.length,
    orphanCandidateCount,
    components,
    cleanupGuardResult: guardPassed ? "Passed" : "Failed",
    failures,
  };
}

async function collectCleanupVerificationSnapshot(
  db: IDBDatabase,
  activeEditionId: string | null,
  deletedSessionIds: string[] = [],
  integrityDiagnostics: CleanupIntegrityDiagnostics,
): Promise<CleanupVerificationSnapshot> {
  const stores = [DATASET_STORES.sessions, DATASET_STORES.links, DATASET_STORES.editions];
  const transaction = db.transaction(stores, "readonly");
  const sessionsStore = transaction.objectStore(DATASET_STORES.sessions);
  const linksStore = transaction.objectStore(DATASET_STORES.links);
  const editionsStore = transaction.objectStore(DATASET_STORES.editions);
  const sessionsRequest = sessionsStore.getAll();
  const linksRequest = linksStore.getAll();
  const editionRequest = activeEditionId ? editionsStore.get(activeEditionId) : null;
  const [sessions, links, activeEdition] = await Promise.all([
    requestResult(sessionsRequest), requestResult(linksRequest),
    editionRequest ? requestResult(editionRequest) : Promise.resolve(null),
  ]);
  const sessionIds = new Set(sessions.map((session: any) => session.importSessionId));
  const authoritativeLinks = links.filter((link: any) =>
    link.editionId === activeEditionId && link.linkStatus === "authoritative"
  );
  const authoritativeComponentTypes = new Set(
    authoritativeLinks.map((link: any) => normalizeComponentType(link.componentType, link.normalizedDatasetType)),
  );
  const authoritativeSessionIds = new Set(
    links.filter((link: any) => link.linkStatus === "authoritative").map((link: any) => link.importSessionId),
  );
  const deletedIds = new Set(deletedSessionIds);
  const activeLinksReferencingDeletedSessions = authoritativeLinks.filter((link: any) => deletedIds.has(link.importSessionId)).length;
  const activeEditionDependenciesReferencingDeletedSessions = (activeEdition?.linkedComponentSummary || [])
    .filter((component: any) => deletedIds.has(component.importSessionId)).length;
  const countFor = (componentType: CanonicalComponentType) =>
    integrityDiagnostics.components.find(component => component.componentType === componentType)?.boundedPersistedComponentCount ?? 0;
  const careerAuthors = countFor("careerAuthor");
  const singleYearAuthors = countFor("singleYearAuthor");
  const thresholds = countFor("careerThresholds") + countFor("singleYearThresholds");
  const maxLog = countFor("careerMaxLog") + countFor("singleYearMaxLog");
  const faqDocuments = countFor("methodologyDocument");
  const integrityPassed = !!activeEdition &&
    integrityDiagnostics.cleanupGuardResult === "Passed" &&
    authoritativeLinks.length === REQUIRED_DATASET_COMPONENTS.length &&
    REQUIRED_DATASET_COMPONENTS.every(componentType => authoritativeComponentTypes.has(componentType)) &&
    authoritativeLinks.every((link: any) => sessionIds.has(link.importSessionId)) &&
    careerAuthors === EXPECTED_2025_COMPONENT_COUNTS.careerAuthor &&
    singleYearAuthors === EXPECTED_2025_COMPONENT_COUNTS.singleYearAuthor &&
    thresholds === EXPECTED_2025_COMPONENT_COUNTS.careerThresholds + EXPECTED_2025_COMPONENT_COUNTS.singleYearThresholds &&
    maxLog === EXPECTED_2025_COMPONENT_COUNTS.careerMaxLog + EXPECTED_2025_COMPONENT_COUNTS.singleYearMaxLog &&
    faqDocuments === EXPECTED_2025_COMPONENT_COUNTS.methodologyDocument &&
    activeLinksReferencingDeletedSessions === 0 && activeEditionDependenciesReferencingDeletedSessions === 0;
  return {
    importSessions: sessions.length,
    editionComponentLinks: links.length,
    authoritativeSessions: authoritativeLinks.length,
    authoritativeSessionIds: authoritativeLinks.map((link: any) => link.importSessionId).sort(),
    orphanSessions: sessions.filter((session: any) => !authoritativeSessionIds.has(session.importSessionId)).length,
    authors: careerAuthors + singleYearAuthors,
    careerAuthors, singleYearAuthors,
    thresholds, maxLog, faqDocuments, activeLinksReferencingDeletedSessions,
    activeEditionDependenciesReferencingDeletedSessions,
    activeEditionIntegrity: integrityPassed ? "Passed" : "Failed",
  };
}

function generateNameVariants(name: string): string[] {
  const parts = name.replace(/,/g, " ").split(/\s+/).filter(Boolean);
  if (parts.length < 2) return name.trim() ? [name.trim()] : [];
  const first = parts[0];
  const last = parts.at(-1)!;
  const given = parts.slice(0, -1).join(" ");
  return Array.from(new Set([
    parts.join(" "),
    `${last}, ${given}`,
    `${last} ${first[0].toUpperCase()}`,
    `${first[0].toUpperCase()} ${last}`,
    `${first} ${last[0].toUpperCase()}`,
    `${last}, ${first[0].toUpperCase()}.`,
  ]));
}

export function readDebugLogs(): DebugLogRecord[] {
  try { return JSON.parse(localStorage.getItem(DEBUG_LOG_KEY) || "[]"); }
  catch { return []; }
}

export function appendDebugLog(log: Omit<DebugLogRecord, "id" | "timestamp">): DebugLogRecord {
  const record = { ...log, id: crypto.randomUUID(), timestamp: new Date().toISOString() };
  const logs = [record, ...readDebugLogs()].slice(0, 200);
  localStorage.setItem(DEBUG_LOG_KEY, JSON.stringify(logs));
  return record;
}

export function clearDebugLogs(): void {
  localStorage.removeItem(DEBUG_LOG_KEY);
}

export function readCleanupAuditEntries(): CleanupAuditEntry[] {
  try { return JSON.parse(localStorage.getItem(CLEANUP_AUDIT_KEY) || "[]"); }
  catch { return []; }
}

function appendCleanupAuditEntry(entry: CleanupAuditEntry): CleanupAuditEntry {
  localStorage.setItem(CLEANUP_AUDIT_KEY, JSON.stringify([entry, ...readCleanupAuditEntries()]));
  return entry;
}

export const datasetDebugger = {
  async listEditions(): Promise<ScientistDatasetEdition[]> {
    return datasetRepository.getEditions();
  },

  async findSessionConflicts(editionYear: number): Promise<any[]> {
    const db = await initDatasetDB();
    return getByIndex(db, DATASET_STORES.sessions, "editionYear", editionYear, 500);
  },

  async inspectSystem(
    signal?: AbortSignal,
    onProgress?: (progress: DebugProgress) => void,
  ): Promise<SystemOverviewReport> {
    const db = await initDatasetDB();
    abortIfNeeded(signal);
    const expectedStores = Object.values(DATASET_STORES);
    const actualStores = Array.from(db.objectStoreNames);
    const schema: SchemaStoreReport[] = [];
    const storesToInspect = Array.from(new Set([...expectedStores, ...actualStores]));
    for (let index = 0; index < storesToInspect.length; index += 1) {
      abortIfNeeded(signal);
      const name = storesToInspect[index];
      if (!db.objectStoreNames.contains(name)) {
        schema.push({ name, keyPath: null, autoIncrement: false, approximateRecordCount: 0, status: "Missing", indexes: [] });
        continue;
      }
      const tx = db.transaction(name, "readonly");
      const store = tx.objectStore(name);
      const indexes = Array.from(store.indexNames).map(indexName => {
        const item = store.index(indexName);
        return { name: item.name, keyPath: item.keyPath, unique: item.unique, multiEntry: item.multiEntry };
      });
      const requiredIndexes = EXPECTED_INDEXES[name] || [];
      const incomplete = requiredIndexes.some(required => !store.indexNames.contains(required));
      const approximateRecordCount = await requestResult(store.count());
      schema.push({
        name,
        keyPath: store.keyPath,
        autoIncrement: store.autoIncrement,
        approximateRecordCount,
        status: expectedStores.includes(name as any) ? (incomplete ? "Index incomplete" : "Present") : "Unexpected",
        indexes,
      });
      onProgress?.({ stage: `Inspecting ${name}`, percentage: Math.round(((index + 1) / storesToInspect.length) * 65), recordsScanned: 0 });
    }
    abortIfNeeded(signal);
    const [editions, sessions, links] = await Promise.all([
      getAll(db, DATASET_STORES.editions),
      getAll(db, DATASET_STORES.sessions),
      getAll(db, DATASET_STORES.links),
    ]);
    const authoritativeSessionIds = new Set(links.filter(link => link.linkStatus === "authoritative").map(link => link.importSessionId));
    const orphanSessionCount = sessions.filter(session => !authoritativeSessionIds.has(session.importSessionId)).length;
    const warnings: string[] = [];
    if (db.version !== DATASET_DB_VERSION) warnings.push(`Schema version ${db.version}; expected ${DATASET_DB_VERSION}.`);
    const incompleteStores = schema.filter(item => item.status !== "Present");
    if (incompleteStores.length) warnings.push(`${incompleteStores.length} schema store issue(s).`);
    const activeEdition = editions.find(item => item.status === "active") || null;
    const authoritativeLinkCount = links.filter(link => link.linkStatus === "authoritative").length;
    const activeLinks = activeEdition ? links.filter(link => link.editionId === activeEdition.id && link.linkStatus === "authoritative").length : 0;
    if (activeEdition && activeLinks !== 7) warnings.push(`Active edition has ${activeLinks}/7 authoritative links.`);
    if (!activeEdition) warnings.push("No active edition is configured.");
    if (activeEdition && activeEdition.integrityStatus !== "Passed") warnings.push(`Active edition integrity is ${activeEdition.integrityStatus || "not checked"}.`);
    if (orphanSessionCount && activeEdition?.integrityStatus === "Passed" && activeLinks === 7) {
      warnings.push(`Active edition is healthy, but ${orphanSessionCount} non-authoritative import sessions require review.`);
    } else if (orphanSessionCount) {
      warnings.push(`${orphanSessionCount} non-authoritative import session(s) require review.`);
    }
    const storageEstimate = await navigator.storage?.estimate?.() || {};
    if (storageEstimate.usage && storageEstimate.quota && storageEstimate.usage / storageEstimate.quota > 0.8) {
      warnings.push("Browser storage usage exceeds 80% of the available quota.");
    }
    const critical = db.version !== DATASET_DB_VERSION ||
      schema.some(item => item.status === "Missing") ||
      !!(activeEdition && (activeEdition.integrityStatus === "Failed" || activeLinks !== 7));
    onProgress?.({ stage: "Overview complete", percentage: 100, recordsScanned: 0 });
    return {
      generatedAt: new Date().toISOString(), databaseName: DATASET_DB_NAME, databaseVersion: db.version,
      objectStoreCount: db.objectStoreNames.length, activeEdition: activeEdition?.id || null,
      importedEditionCount: editions.length,
      totalAuthorRecords: schema.find(item => item.name === DATASET_STORES.authors)?.approximateRecordCount || 0,
      totalThresholdRecords: schema.find(item => item.name === DATASET_STORES.thresholds)?.approximateRecordCount || 0,
      totalMaxLogRecords: schema.find(item => item.name === DATASET_STORES.maxlog)?.approximateRecordCount || 0,
      faqDocumentCount: schema.find(item => item.name === DATASET_STORES.faq)?.approximateRecordCount || 0,
      importSessionCount: sessions.length, authoritativeLinkCount, orphanSessionCount,
      storageEstimate: { usage: storageEstimate.usage, quota: storageEstimate.quota },
      lastIntegrityCheck: editions.map(item => item.integrityAuditedAt).filter(Boolean).sort().at(-1) || null,
      lastRepairAction: editions.map(item => item.lastLinkRepairAudit?.timestamp).filter(Boolean).sort().at(-1) || null,
      health: critical ? "Critical" : warnings.length ? "Warning" : "Healthy",
      statusMessage: activeEdition?.integrityStatus === "Passed" && activeLinks === 7 && orphanSessionCount === 0
        ? "Active edition is healthy. All seven authoritative component sessions are linked, integrity has passed, and no orphan import sessions remain."
        : orphanSessionCount > 0
          ? `Active edition retains ${orphanSessionCount} non-authoritative import session(s) requiring review.`
          : "Dataset health checks require owner review.",
      warnings, schema,
    };
  },

  async inspectEdition(editionId: string, signal?: AbortSignal): Promise<EditionInspectionReport> {
    abortIfNeeded(signal);
    const edition = await datasetRepository.getEdition(editionId);
    if (!edition) throw new Error("The selected edition no longer exists.");
    const db = await initDatasetDB();
    const [links, sessions] = await Promise.all([
      getByIndex(db, DATASET_STORES.links, "editionId", editionId, 50),
      getByIndex(db, DATASET_STORES.sessions, "editionId", editionId, 500),
    ]);
    abortIfNeeded(signal);
    const auditedEdition = await datasetRepository.auditEditionIntegrity(edition);
    const sessionMap = new Map(sessions.map(session => [session.importSessionId, session]));
    const components = REQUIRED_DATASET_COMPONENTS.map(componentType => {
      const link = links.find(item => item.componentType === componentType && item.linkStatus === "authoritative");
      const session = link ? sessionMap.get(link.importSessionId) : null;
      const persistedCount = componentCount(auditedEdition, componentType);
      return {
        componentType, importSessionId: link?.importSessionId || null,
        normalizedDatasetType: link ? normalizeDatasetTypeForComponent(link.normalizedDatasetType, componentType) : null,
        sourceFilename: link?.sourceFilename || session?.fileName,
        checksumAvailable: !!(link?.checksum || session?.checksum), expectedCount: link?.expectedRecordCount ?? null,
        persistedCount, malformedCount: session?.malformedRecordCount,
        duplicateCount: (() => {
          if (!session?.duplicateSummary) return undefined;
          try { return JSON.parse(session.duplicateSummary).duplicateRows; }
          catch { return undefined; }
        })(),
        linkStatus: link?.linkStatus || "missing",
        auditStatus: link && persistedCount === link.expectedRecordCount ? "Passed" as const : "Failed" as const,
      };
    });
    return {
      generatedAt: new Date().toISOString(), edition, auditedEdition,
      authoritativeLinkCount: links.filter(item => item.linkStatus === "authoritative").length,
      candidateSessionCount: sessions.length,
      warnings: [
        ...(auditedEdition.integrityMissingComponents || []),
        ...(auditedEdition.integrityAmbiguousComponents || []),
        ...(auditedEdition.integrityUnknownComponents || []),
      ], components,
    };
  },

  async inspectLinks(): Promise<LinkDiagnosticRow[]> {
    const db = await initDatasetDB();
    const [links, sessions, editions] = await Promise.all([
      getAll(db, DATASET_STORES.links), getAll(db, DATASET_STORES.sessions), getAll(db, DATASET_STORES.editions),
    ]);
    const sessionsById = new Map(sessions.map(session => [session.importSessionId, session]));
    const rows = await Promise.all(links.map(async link => {
      const diagnostics: string[] = [];
      const session = sessionsById.get(link.importSessionId);
      if (!session) diagnostics.push("Stale session reference");
      const expectedType = expectedComparableDatasetTypeForComponent(link.componentType);
      const linkType = normalizeDatasetTypeForComponent(link.normalizedDatasetType, link.componentType);
      const sessionType = session ? normalizeDatasetTypeForComponent(session.datasetType, link.componentType) : null;
      if (linkType !== expectedType || (session && sessionType !== expectedType)) diagnostics.push("Dataset-type mismatch");
      if (session && session.editionId !== link.editionId && Number(session.editionYear) !== Number(link.editionYear)) diagnostics.push("Edition-year mismatch");
      const actual = session ? await countByIndex(db, componentStore(link.componentType), "importSessionId", link.importSessionId) : 0;
      if (actual === 0) diagnostics.push("Linked session is empty");
      if (link.expectedRecordCount !== null && actual !== link.expectedRecordCount) diagnostics.push(`Count mismatch: ${actual}/${link.expectedRecordCount}`);
      if (!link.sourceFilename || !link.checksum) diagnostics.push("Missing source metadata");
      return { ...link, diagnostics };
    }));
    for (const edition of editions) {
      for (const componentType of REQUIRED_DATASET_COMPONENTS) {
        const canonicalRows = rows.filter(row =>
          row.editionId === edition.id &&
          normalizeComponentType(row.componentType, row.normalizedDatasetType, componentStore(componentType)) === componentType
        );
        const authoritativeRows = canonicalRows.filter(row => row.linkStatus === "authoritative");
        if (authoritativeRows.length > 1) authoritativeRows.forEach(row => row.diagnostics.push("Duplicate authoritative link"));
        if (authoritativeRows.length === 0) {
          rows.push({
            id: `${edition.id}::missing::${componentType}`, editionId: edition.id,
            editionYear: edition.editionYear, componentType,
            normalizedDatasetType: componentType === "methodologyDocument" ? null : expectedComparableDatasetTypeForComponent(componentType) as "career" | "single_year",
            importSessionId: "", expectedRecordCount: null, persistedRecordCount: null,
            linkStatus: "missing", createdAt: "", updatedAt: "", diagnostics: ["Missing required authoritative link"],
          });
        }
      }
    }
    return rows;
  },

  async inspectSessions(): Promise<SessionDiagnosticRow[]> {
    const db = await initDatasetDB();
    const [sessions, links, editions, matches] = await Promise.all([
      getAll(db, DATASET_STORES.sessions), getAll(db, DATASET_STORES.links),
      getAll(db, DATASET_STORES.editions), getAll(db, DATASET_STORES.matches),
    ]);
    const activeEdition = editions.find(edition => edition.status === "active") || null;
    const activeEditionSummarySessionIds = new Set(
      (activeEdition?.linkedComponentSummary || []).map((component: any) => component.importSessionId),
    );
    const validEditions = editions.filter(edition =>
      edition.integrityStatus === "Passed" || ["active", "ready", "archived"].includes(edition.status)
    );
    const rows: SessionDiagnosticRow[] = [];
    for (const session of sessions) {
      const sessionLinks = links.filter(link => link.importSessionId === session.importSessionId);
      const authoritativeLink = sessionLinks.find(link => link.linkStatus === "authoritative");
      const componentType: CanonicalComponentType | null = normalizeComponentType(session.componentType, session.datasetType) || authoritativeLink?.componentType || sessionLinks[0]?.componentType || null;
      const persistedRows = componentType
        ? await countByIndex(db, componentStore(componentType), "importSessionId", session.importSessionId)
        : null;
      const faqDocuments = componentType === "methodologyDocument" ? persistedRows || 0 : 0;
      const sameComponentAuthoritative = componentType ? links.find(link =>
        link.linkStatus === "authoritative" &&
        link.componentType === componentType &&
        (link.editionId === session.editionId || Number(link.editionYear) === Number(session.editionYear))
      ) : null;
      const status = String(session.completionStatus || session.status || session.validationStatus || "").toLowerCase();
      const awaitingImportCompletion = ["pending", "processing", "importing", "queued", "validating", "running", "in_progress", "in progress"]
        .some(value => status === value || status.includes(value));
      const hasRecords = (persistedRows || 0) > 0;
      const owningValidEdition = validEditions.find(edition =>
        edition.id === session.editionId || Number(edition.editionYear) === Number(session.editionYear)
      );
      const otherEditionSummaryDependencies = validEditions.filter(edition =>
        edition.id !== activeEdition?.id &&
        (edition.linkedComponentSummary || []).some((component: any) => component.importSessionId === session.importSessionId)
      );
      const belongsToOtherValidEdition = (!!owningValidEdition && owningValidEdition.id !== activeEdition?.id) ||
        otherEditionSummaryDependencies.length > 0;
      const activeEditionDependency = sessionLinks.some(link => link.editionId === activeEdition?.id) ||
        activeEditionSummarySessionIds.has(session.importSessionId);
      const editionSummaryDependencyCount = editions.reduce((count: number, edition: any) => count +
        (edition.linkedComponentSummary || []).filter((component: any) => component.importSessionId === session.importSessionId).length, 0);
      const scholarMatchCount = matches.filter((match: any) => match.importSessionId === session.importSessionId).length;
      const dependencyCount = sessionLinks.length + editionSummaryDependencyCount + scholarMatchCount;
      let classification: SessionDiagnosticRow["classification"];
      let reason: string;
      if (authoritativeLink) {
        classification = "Authoritative and linked";
        reason = `Referenced by authoritative ${authoritativeLink.componentType} link.`;
      } else if (sessionLinks.length > 0) {
        classification = "Ambiguous session";
        reason = "Referenced by a non-authoritative link; ownership requires review.";
      } else if (status.includes("cancel")) {
        classification = "Cancelled session";
        reason = hasRecords ? "Cancelled session still owns persisted records and must be retained." : "Cancelled, unlinked, and contains no persisted records.";
      } else if (!hasRecords && (status.includes("fail") || status.includes("invalid") || status.includes("error"))) {
        classification = "Empty failed session";
        reason = "Failed, unlinked, and contains no persisted records or FAQ document.";
      } else if (!componentType || (!session.editionId && !session.editionYear)) {
        classification = "Ambiguous session";
        reason = "Edition or component ownership cannot be proven.";
      } else if (componentType === "methodologyDocument" && hasRecords) {
        classification = "Orphaned FAQ/document session";
        reason = "Unlinked methodology document exists; retain until ownership is explicitly resolved.";
      } else if (hasRecords && sameComponentAuthoritative) {
        classification = "Superseded but populated";
        reason = `A different authoritative ${componentType} session exists, but this session still owns ${persistedRows?.toLocaleString()} records.`;
      } else if (hasRecords) {
        classification = "Orphaned component session";
        reason = "Populated and unlinked; unique-record equivalence has not been proven.";
      } else {
        classification = "Stale session";
        reason = "Unlinked session contains no persisted records and is not authoritative.";
      }
      const cleanupEligible = !authoritativeLink &&
        sessionLinks.length === 0 &&
        !hasRecords &&
        faqDocuments === 0 &&
        scholarMatchCount === 0 &&
        !awaitingImportCompletion &&
        !activeEditionDependency &&
        !belongsToOtherValidEdition &&
        classification === "Stale session";
      const archiveEligible = !activeEditionDependency && !belongsToOtherValidEdition && !sessionLinks.length && (classification === "Superseded but populated" ||
        classification === "Orphaned FAQ/document session" ||
        classification === "Orphaned component session");
      const proposedAction = cleanupEligible ? "Delete" as const : archiveEligible ? "Archive or retain" as const : "Protect" as const;
      const riskLevel = cleanupEligible ? "Low" as const : archiveEligible ? "High" as const : "Protected" as const;
      const estimatedStorageReclaimBytes = cleanupEligible ? new Blob([JSON.stringify(session)]).size : 0;
      const protectionReason = authoritativeLink
        ? "Protected: referenced by an authoritative component link."
        : sessionLinks.length > 0
          ? "Protected: referenced by an existing component link."
          : activeEditionDependency
            ? `Protected: referenced by active edition ${activeEdition?.id}.`
          : belongsToOtherValidEdition
            ? `Protected: belongs to valid edition ${owningValidEdition?.id}.`
            : scholarMatchCount > 0
              ? `Protected: ${scholarMatchCount} scholar match dependency record(s) reference this session.`
              : awaitingImportCompletion
                ? "Protected: import completion is still pending."
            : hasRecords || faqDocuments > 0
              ? "Protected from deletion: populated data is not proven to be safely duplicated."
              : classification === "Ambiguous session"
                ? "Protected: session ownership or component identity is ambiguous."
                : "No active dependency, link reference, document, or persisted record was found.";
      const expectedRecordCount = authoritativeLink?.expectedRecordCount ??
        sameComponentAuthoritative?.expectedRecordCount ??
        (componentType && Number(session.editionYear) === 2025 ? EXPECTED_2025_COMPONENT_COUNTS[componentType] : null);
      rows.push({
        sessionId: session.importSessionId, session, normalizedComponentType: componentType,
        normalizedDatasetType: componentType ? normalizeDatasetTypeForComponent(session.datasetType, componentType) : null,
        linkedEdition: authoritativeLink?.editionId || sessionLinks[0]?.editionId || null,
        classification, authoritativeReference: !!authoritativeLink,
        anyLinkReference: sessionLinks.length > 0, recordsReferenceSession: hasRecords,
        expectedRecordCount, persistedRows, faqDocuments, cleanupEligible, archiveEligible,
        activeEditionDependency,
        belongsToOtherValidEdition,
        awaitingImportCompletion, dependencyCount, scholarMatchCount,
        proposedAction, riskLevel, estimatedStorageReclaimBytes, protectionReason, reason,
      });
    }
    return rows;
  },

  async previewOrphanCleanup(): Promise<OrphanCleanupPreview> {
    const db = await initDatasetDB();
    const [rows, editions] = await Promise.all([this.inspectSessions(), datasetRepository.getEditions()]);
    const activeEdition = editions.find(edition => edition.status === "active") || null;
    const deleteSessions = rows.filter(row => row.cleanupEligible);
    const archiveSessions = rows.filter(row => row.archiveEligible && !row.anyLinkReference);
    const integrityDiagnostics = activeEdition
      ? await runLiveCleanupIntegrityAudit(activeEdition, deleteSessions.length)
      : null;
    const proposedIds = new Set([...deleteSessions, ...archiveSessions].map(row => row.session.importSessionId));
    const retainedSessions = rows.filter(row => !proposedIds.has(row.session.importSessionId));
    const violatesSafety = deleteSessions.some(row =>
      row.authoritativeReference || row.anyLinkReference || row.activeEditionDependency ||
      row.belongsToOtherValidEdition || row.awaitingImportCompletion || row.dependencyCount !== 0 ||
      row.scholarMatchCount !== 0 || row.recordsReferenceSession || row.faqDocuments > 0
    );
    if (violatesSafety) throw new Error("Cleanup preview failed its authoritative-data safety proof.");
    return {
      generatedAt: new Date().toISOString(), databaseVersion: db.version,
      activeEditionId: activeEdition?.id || null,
      authoritativeSessionCount: rows.filter(row => row.authoritativeReference).length,
      authoritativeSessionIds: rows.filter(row => row.authoritativeReference).map(row => row.sessionId).sort(),
      orphanSessionCount: rows.filter(row => !row.authoritativeReference).length,
      safeToRemoveCount: deleteSessions.length,
      requiringReviewCount: rows.filter(row => !row.authoritativeReference && !row.cleanupEligible).length,
      deleteSessions, archiveSessions, retainedSessions,
      recordCountsAffected: [...deleteSessions, ...archiveSessions].reduce((sum, row) => sum + (row.persistedRows || 0), 0),
      faqDocumentsAffected: deleteSessions.reduce((sum, row) => sum + row.faqDocuments, 0),
      componentLinksAffected: 0,
      estimatedStorageReclaimBytes: deleteSessions.reduce((sum, row) => sum + row.estimatedStorageReclaimBytes, 0),
      integrityDiagnostics,
    };
  },

  async deleteVerifiedEmptySessions(
    approvedPreview: OrphanCleanupPreview,
    ownerIdentity: string,
  ): Promise<ControlledCleanupResult> {
    const cleanupAuditId = `cleanup_${crypto.randomUUID()}`;
    const timestamp = new Date().toISOString();
    const localTimestamp = new Date(timestamp).toLocaleString();
    const storageEstimateBefore = (await navigator.storage?.estimate?.())?.usage;
    let activeEditionId: string | null = approvedPreview.activeEditionId;
    let activeEditionIntegrityBefore = "Unknown";
    let verificationBefore: CleanupVerificationSnapshot | undefined;
    let verificationAfter: CleanupVerificationSnapshot | undefined;
    let liveIntegrityDiagnosticsBefore: CleanupIntegrityDiagnostics | undefined;
    let candidateSessionIds: string[] = [];
    let committed = false;
    try {
      const refreshed = await this.previewOrphanCleanup();
      activeEditionId = refreshed.activeEditionId;
      if (activeEditionId !== "edition_2025") {
        throw new Error(`Cleanup aborted because the active edition changed during verification. Expected edition_2025; found ${activeEditionId || "none"}. No sessions were deleted.`);
      }
      const currentActiveEdition = await datasetRepository.getEdition("edition_2025");
      if (!currentActiveEdition || currentActiveEdition.status !== "active") {
        throw new Error("Cleanup stopped: edition_2025 is no longer the active edition. No sessions were deleted.");
      }
      const liveIntegrity = await runLiveCleanupIntegrityAudit(currentActiveEdition, refreshed.deleteSessions.length);
      if (liveIntegrity.activeEditionId !== "edition_2025") {
        throw new Error("Cleanup stopped: the live integrity audit did not evaluate edition_2025. No sessions were deleted.");
      }
      liveIntegrityDiagnosticsBefore = liveIntegrity;
      if (liveIntegrity.cleanupGuardResult !== "Passed") {
        throw new Error(`Cleanup stopped: live integrity audit failed: ${liveIntegrity.failures.join("; ") || liveIntegrity.computedLiveIntegrityStatus}. No sessions were deleted.`);
      }
      if (liveIntegrity.authoritativeLinkCount !== REQUIRED_DATASET_COMPONENTS.length) {
        throw new Error(`Cleanup stopped: live integrity audit found ${liveIntegrity.authoritativeLinkCount}/7 authoritative links. No sessions were deleted.`);
      }
      const approvedIds = approvedPreview.deleteSessions.map(row => row.sessionId).sort();
      candidateSessionIds = refreshed.deleteSessions.map(row => row.sessionId).sort();
      if (approvedIds.length !== candidateSessionIds.length || approvedIds.some((id, index) => id !== candidateSessionIds[index])) {
        throw new Error("Cleanup preview changed: run the orphan cleanup preview again before deleting sessions.");
      }
      if (!candidateSessionIds.length) throw new Error("Cleanup stopped: no verified empty session remains eligible for deletion.");
      if (refreshed.recordCountsAffected !== 0) throw new Error("Cleanup stopped: records potentially affected must equal zero.");
      if (refreshed.requiringReviewCount !== 0) throw new Error("Cleanup stopped: sessions requiring review must equal zero.");
      const invalidPreviewRow = refreshed.deleteSessions.find(row =>
        row.classification !== "Stale session" || row.persistedRows !== 0 || row.faqDocuments !== 0 ||
        row.authoritativeReference || row.anyLinkReference || row.activeEditionDependency ||
        row.belongsToOtherValidEdition || row.awaitingImportCompletion || row.scholarMatchCount !== 0 ||
        row.dependencyCount !== 0 || row.proposedAction !== "Delete"
      );
      if (invalidPreviewRow) {
        throw new Error(`Session ${invalidPreviewRow.sessionId} failed preview rule: only unlinked, zero-record stale sessions may be deleted.`);
      }
      if (!activeEditionId) throw new Error("Cleanup stopped: no active edition is available for protection checks.");

      const db = await initDatasetDB();
      verificationBefore = await collectCleanupVerificationSnapshot(db, activeEditionId, candidateSessionIds, liveIntegrity);
      activeEditionIntegrityBefore = liveIntegrity.computedLiveIntegrityStatus;
      const componentMismatch = liveIntegrity.components.find(component =>
        component.livePersistedComponentCount !== component.expectedComponentCount ||
        component.boundedPersistedComponentCount !== component.expectedComponentCount ||
        component.livePersistedComponentCount !== component.boundedPersistedComponentCount ||
        !component.linkedImportSessionId
      );
      if (componentMismatch) {
        throw new Error(
          `Cleanup stopped: ${componentMismatch.componentType} count mismatch; ` +
          `expected=${componentMismatch.expectedComponentCount}, live=${componentMismatch.livePersistedComponentCount}, ` +
          `bounded=${componentMismatch.boundedPersistedComponentCount}, datasetType=${componentMismatch.normalizedDatasetType}, ` +
          `session=${componentMismatch.linkedImportSessionId || "missing"}. No sessions were deleted.`
        );
      }
      const expectedSessionCount = liveIntegrity.authoritativeLinkCount + candidateSessionIds.length;
      if (verificationBefore.importSessions !== expectedSessionCount || verificationBefore.orphanSessions !== candidateSessionIds.length) {
        throw new Error(
          `Cleanup stopped: session relationship mismatch; total=${verificationBefore.importSessions}, ` +
          `authoritative=${liveIntegrity.authoritativeLinkCount}, verifiedOrphans=${candidateSessionIds.length}, ` +
          `expected total=${expectedSessionCount}. No sessions were deleted.`
        );
      }
      if (verificationBefore.activeEditionIntegrity !== "Passed") {
        throw new Error(`Cleanup stopped: authoritative session/link validation failed for ${activeEditionId}. No sessions were deleted.`);
      }

      const transactionStores = [
        DATASET_STORES.sessions, DATASET_STORES.authors, DATASET_STORES.thresholds,
        DATASET_STORES.maxlog, DATASET_STORES.faq, DATASET_STORES.links,
        DATASET_STORES.editions, DATASET_STORES.matches,
      ];
      const transaction = db.transaction(transactionStores, "readwrite");
      const sessionsStore = transaction.objectStore(DATASET_STORES.sessions);
      const authorsStore = transaction.objectStore(DATASET_STORES.authors);
      const thresholdsStore = transaction.objectStore(DATASET_STORES.thresholds);
      const maxLogStore = transaction.objectStore(DATASET_STORES.maxlog);
      const faqStore = transaction.objectStore(DATASET_STORES.faq);
      const linksStore = transaction.objectStore(DATASET_STORES.links);
      const editionsStore = transaction.objectStore(DATASET_STORES.editions);
      const matchesStore = transaction.objectStore(DATASET_STORES.matches);
      const perSessionPromise = Promise.all(candidateSessionIds.map(sessionId => {
        const sessionPromise = requestResult(sessionsStore.get(sessionId));
        const authorsPromise = requestResult(authorsStore.index("importSessionId").count(IDBKeyRange.only(sessionId)));
        const thresholdsPromise = requestResult(thresholdsStore.index("importSessionId").count(IDBKeyRange.only(sessionId)));
        const maxLogPromise = requestResult(maxLogStore.index("importSessionId").count(IDBKeyRange.only(sessionId)));
        const faqPromise = requestResult(faqStore.index("importSessionId").count(IDBKeyRange.only(sessionId)));
        const linksPromise = requestResult(linksStore.index("importSessionId").count(IDBKeyRange.only(sessionId)));
        return Promise.all([sessionPromise, authorsPromise, thresholdsPromise, maxLogPromise, faqPromise, linksPromise])
          .then(([session, authors, thresholds, maxLog, faq, links]) => ({
            sessionId, session, authors, thresholds, maxLog, faq, links,
          }));
      }));
      const allLinksRequest = linksStore.getAll();
      const allSessionsRequest = sessionsStore.getAll();
      const allEditionsRequest = editionsStore.getAll();
      const allMatchesRequest = matchesStore.getAll();
      const activeEditionRequest = editionsStore.get(activeEditionId);
      const authoritativeComponentCountsPromise = Promise.all(liveIntegrity.components.map(component => {
        if (!component.linkedImportSessionId) return Promise.resolve({ componentType: component.componentType, count: 0 });
        const store = transaction.objectStore(componentStore(component.componentType));
        const countRequest = store.index("importSessionId").count(IDBKeyRange.only(component.linkedImportSessionId));
        return requestResult(countRequest).then(count => ({ componentType: component.componentType, count }));
      }));
      const [perSession, allLinks, allSessions, allEditions, allMatches, activeEdition, authoritativeComponentCounts] = await Promise.all([
        perSessionPromise,
        requestResult(allLinksRequest), requestResult(allSessionsRequest), requestResult(allEditionsRequest), requestResult(allMatchesRequest),
        requestResult(activeEditionRequest), authoritativeComponentCountsPromise,
      ]);

      const validEditions = allEditions.filter((edition: any) =>
        edition.integrityStatus === "Passed" || ["active", "ready", "archived"].includes(edition.status)
      );
      const failRule = (sessionId: string, rule: string): never => {
        try { transaction.abort(); } catch { /* transaction may already be inactive */ }
        throw new Error(`Session ${sessionId} failed execution-time rule: ${rule}. Cleanup aborted; nothing was deleted.`);
      };
      for (const checks of perSession) {
        if (!checks.session) failRule(checks.sessionId, "session metadata no longer exists");
        const currentComponent = normalizeComponentType(checks.session.componentType, checks.session.datasetType);
        const currentStatus = String(checks.session.completionStatus || checks.session.status || checks.session.validationStatus || "").toLowerCase();
        const awaitingCompletion = ["pending", "processing", "importing", "queued", "validating", "running", "in_progress", "in progress"]
          .some(value => currentStatus === value || currentStatus.includes(value));
        if (!currentComponent || (!checks.session.editionId && !checks.session.editionYear)) failRule(checks.sessionId, "session is now ambiguous rather than stale");
        if (awaitingCompletion) failRule(checks.sessionId, "import completion is still pending");
        if (currentStatus.includes("cancel") || currentStatus.includes("fail") || currentStatus.includes("invalid") || currentStatus.includes("error")) {
          failRule(checks.sessionId, "session classification is no longer Stale session");
        }
        if (checks.authors !== 0) failRule(checks.sessionId, `persisted author records = ${checks.authors}, expected 0`);
        if (checks.thresholds !== 0) failRule(checks.sessionId, `persisted threshold records = ${checks.thresholds}, expected 0`);
        if (checks.maxLog !== 0) failRule(checks.sessionId, `persisted max-log records = ${checks.maxLog}, expected 0`);
        if (checks.faq !== 0) failRule(checks.sessionId, `FAQ documents = ${checks.faq}, expected 0`);
        if (checks.links !== 0) failRule(checks.sessionId, `component links = ${checks.links}, expected 0`);
        const activeDependencies =
          allLinks.filter((link: any) => link.editionId === activeEditionId && link.importSessionId === checks.sessionId).length +
          (activeEdition?.linkedComponentSummary || []).filter((component: any) => component.importSessionId === checks.sessionId).length;
        if (activeDependencies !== 0) failRule(checks.sessionId, `active edition dependencies = ${activeDependencies}, expected 0`);
        const scholarMatches = allMatches.filter((match: any) => match.importSessionId === checks.sessionId).length;
        if (scholarMatches !== 0) failRule(checks.sessionId, `scholar matches = ${scholarMatches}, expected 0`);
        const authoritativeLinks = allLinks.filter((link: any) => link.linkStatus === "authoritative" && link.importSessionId === checks.sessionId).length;
        if (authoritativeLinks !== 0) failRule(checks.sessionId, `authoritative link references = ${authoritativeLinks}, expected 0`);
        const otherValidEdition = validEditions.find((edition: any) =>
          edition.id !== activeEditionId &&
          (edition.id === checks.session.editionId ||
            Number(edition.editionYear) === Number(checks.session.editionYear) ||
            (edition.linkedComponentSummary || []).some((component: any) => component.importSessionId === checks.sessionId))
        );
        if (otherValidEdition) failRule(checks.sessionId, `belongs to valid edition ${otherValidEdition.id}`);
      }
      const activeLinks = allLinks.filter((link: any) => link.editionId === activeEditionId && link.linkStatus === "authoritative");
      const currentSessionIds = new Set(allSessions.map((session: any) => session.importSessionId));
      if (!activeEdition || activeEdition.id !== "edition_2025") failRule(activeEditionId, "active edition changed during verification");
      if (activeLinks.length !== REQUIRED_DATASET_COMPONENTS.length) failRule(activeEditionId, `authoritative component links = ${activeLinks.length}, expected 7`);
      const authoritativeComponentTypes = new Set(activeLinks.map((link: any) => normalizeComponentType(link.componentType, link.normalizedDatasetType)));
      const missingAuthoritativeComponent = REQUIRED_DATASET_COMPONENTS.find(componentType => !authoritativeComponentTypes.has(componentType));
      if (missingAuthoritativeComponent) failRule(activeEditionId, `authoritative component ${missingAuthoritativeComponent} is missing`);
      if (activeLinks.some((link: any) => !currentSessionIds.has(link.importSessionId))) failRule(activeEditionId, "an authoritative component session is missing");
      for (const component of liveIntegrity.components) {
        const boundedCount = authoritativeComponentCounts.find(item => item.componentType === component.componentType)?.count ?? 0;
        if (boundedCount !== component.expectedComponentCount) {
          failRule(
            component.linkedImportSessionId || activeEditionId,
            `${component.componentType} authoritative count = ${boundedCount}, expected ${component.expectedComponentCount} ` +
            `(datasetType=${component.normalizedDatasetType})`,
          );
        }
      }

      const transactionCompleted = new Promise<void>((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onabort = () => reject(transaction.error || new Error("Cleanup transaction was aborted."));
        transaction.onerror = () => reject(transaction.error || new Error("Cleanup transaction failed."));
      });
      candidateSessionIds.forEach(sessionId => sessionsStore.delete(sessionId));
      await transactionCompleted;
      committed = true;

      const previewAfter = await this.previewOrphanCleanup();
      if (!previewAfter.integrityDiagnostics) {
        throw new Error("Post-cleanup verification failed: live integrity diagnostics are unavailable.");
      }
      verificationAfter = await collectCleanupVerificationSnapshot(
        db, activeEditionId, candidateSessionIds, previewAfter.integrityDiagnostics,
      );
      const postFailure =
        verificationAfter.importSessions !== 7 ? `import-session count is ${verificationAfter.importSessions}, expected 7` :
        verificationAfter.editionComponentLinks !== verificationBefore.editionComponentLinks ? "edition-component link count changed" :
        verificationAfter.authoritativeSessions !== 7 ? "seven authoritative sessions were not preserved" :
        verificationAfter.orphanSessions !== 0 ? `${verificationAfter.orphanSessions} orphan session(s) remain` :
        verificationAfter.activeEditionIntegrity !== "Passed" ? "active edition integrity is not Passed" :
        verificationAfter.authors !== 466646 ? "total author count changed" :
        verificationAfter.careerAuthors !== 230333 ? "Career Author count changed" :
        verificationAfter.singleYearAuthors !== 236313 ? "Single-Year Author count changed" :
        verificationAfter.thresholds !== 352 ? "threshold count changed" :
        verificationAfter.maxLog !== 2 ? "Max-Log count changed" :
        verificationAfter.faqDocuments !== 1 ? "FAQ count changed" :
        verificationAfter.activeLinksReferencingDeletedSessions !== 0 ? "an active link references a deleted session" : null;
      const activeDependencyFailure = verificationAfter.activeEditionDependenciesReferencingDeletedSessions !== 0
        ? "active edition metadata references a deleted session"
        : null;
      if (postFailure || activeDependencyFailure) throw new Error(`Post-cleanup verification failed: ${postFailure || activeDependencyFailure}.`);
      if (previewAfter.integrityDiagnostics?.cleanupGuardResult !== "Passed") {
        throw new Error(`Post-cleanup verification failed: live integrity audit returned ${previewAfter.integrityDiagnostics?.computedLiveIntegrityStatus || "Not Checked"}.`);
      }
      if (previewAfter.safeToRemoveCount !== 0 || previewAfter.requiringReviewCount !== 0 || previewAfter.recordCountsAffected !== 0) {
        throw new Error(
          `Post-cleanup verification failed: cleanup preview reports safe-to-remove=${previewAfter.safeToRemoveCount}, ` +
          `requiring-review=${previewAfter.requiringReviewCount}, records-potentially-affected=${previewAfter.recordCountsAffected}.`
        );
      }
      const storageEstimateAfter = (await navigator.storage?.estimate?.())?.usage;
      const audit = appendCleanupAuditEntry({
        cleanupAuditId, timestamp, localTimestamp, ownerIdentity, databaseName: DATASET_DB_NAME, schemaVersion: DATASET_DB_VERSION,
        importSessionCountBefore: verificationBefore.importSessions, importSessionCountAfter: verificationAfter.importSessions,
        deletedSessionIds: candidateSessionIds, deletedSessionCount: candidateSessionIds.length, recordsAffected: 0,
        authoritativeLinkCountBefore: verificationBefore.authoritativeSessions,
        authoritativeLinkCountAfter: verificationAfter.authoritativeSessions,
        authoritativeSessionIdsBefore: verificationBefore.authoritativeSessionIds,
        authoritativeSessionIdsAfter: verificationAfter.authoritativeSessionIds,
        authorCountBefore: verificationBefore.authors, authorCountAfter: verificationAfter.authors,
        thresholdCountBefore: verificationBefore.thresholds, thresholdCountAfter: verificationAfter.thresholds,
        maxLogCountBefore: verificationBefore.maxLog, maxLogCountAfter: verificationAfter.maxLog,
        faqCountBefore: verificationBefore.faqDocuments, faqCountAfter: verificationAfter.faqDocuments,
        orphanSessionCountBefore: verificationBefore.orphanSessions,
        orphanSessionCountAfter: verificationAfter.orphanSessions,
        storageEstimateBefore, storageEstimateAfter, activeEditionId,
        activeEditionIntegrityBefore,
        activeEditionIntegrityAfter: previewAfter.integrityDiagnostics.computedLiveIntegrityStatus,
        integrityDiagnosticsBefore: liveIntegrityDiagnosticsBefore,
        integrityDiagnosticsAfter: previewAfter.integrityDiagnostics,
        result: "Success", verificationBefore, verificationAfter,
      });
      return { audit, previewAfter };
    } catch (error: any) {
      console.error("[Dataset Debugger] Controlled orphan-session cleanup failed.", error);
      const storageEstimateAfter = (await navigator.storage?.estimate?.())?.usage;
      const technicalDetails = { name: error?.name, message: error?.message, stack: error?.stack };
      const ownerFacingMessage = error instanceof Error && /^(Cleanup|Session|Post-cleanup)/.test(error.message)
        ? error.message
        : "Cleanup could not be completed safely. No sessions were deleted. Review the cleanup audit for technical details.";
      appendCleanupAuditEntry({
        cleanupAuditId, timestamp, localTimestamp, ownerIdentity, databaseName: DATASET_DB_NAME, schemaVersion: DATASET_DB_VERSION,
        importSessionCountBefore: verificationBefore?.importSessions,
        importSessionCountAfter: verificationAfter?.importSessions,
        deletedSessionIds: committed ? candidateSessionIds : [],
        deletedSessionCount: committed ? candidateSessionIds.length : 0,
        recordsAffected: 0,
        authoritativeLinkCountBefore: verificationBefore?.authoritativeSessions,
        authoritativeLinkCountAfter: verificationAfter?.authoritativeSessions,
        authoritativeSessionIdsBefore: verificationBefore?.authoritativeSessionIds,
        authoritativeSessionIdsAfter: verificationAfter?.authoritativeSessionIds,
        authorCountBefore: verificationBefore?.authors, authorCountAfter: verificationAfter?.authors,
        thresholdCountBefore: verificationBefore?.thresholds, thresholdCountAfter: verificationAfter?.thresholds,
        maxLogCountBefore: verificationBefore?.maxLog, maxLogCountAfter: verificationAfter?.maxLog,
        faqCountBefore: verificationBefore?.faqDocuments, faqCountAfter: verificationAfter?.faqDocuments,
        orphanSessionCountBefore: verificationBefore?.orphanSessions,
        orphanSessionCountAfter: verificationAfter?.orphanSessions,
        storageEstimateBefore, storageEstimateAfter,
        activeEditionId, activeEditionIntegrityBefore,
        activeEditionIntegrityAfter: verificationAfter?.activeEditionIntegrity || activeEditionIntegrityBefore,
        integrityDiagnosticsBefore: liveIntegrityDiagnosticsBefore || approvedPreview.integrityDiagnostics || undefined,
        result: "Failed", failureReason: ownerFacingMessage, technicalDetails,
        verificationBefore, verificationAfter,
      });
      throw new Error(ownerFacingMessage);
    }
  },

  async sampleAuthorRecords(
    editionId: string,
    datasetType: "career" | "single_year",
    sampleSize = 100,
    signal?: AbortSignal,
    onProgress?: (progress: DebugProgress) => void,
  ): Promise<RecordSampleReport> {
    const boundedSize = Math.min(500, Math.max(1, sampleSize));
    const db = await initDatasetDB();
    const tx = db.transaction(DATASET_STORES.authors, "readonly");
    const store = tx.objectStore(DATASET_STORES.authors);
    const index = store.index("editionId_datasetType");
    const range = IDBKeyRange.only([editionId, datasetType]);
    const totalPersistedRows = await requestResult(index.count(range));
    abortIfNeeded(signal);
    const sample: ScientistAuthorRecord[] = [];
    const rowsBySession: Record<string, number> = {};
    const issueCounts: Record<string, number> = {
      missingAuthorName: 0, missingInstitution: 0, missingCountry: 0, malformedNumericFields: 0,
      duplicateRecordIds: 0, duplicateAuthorInstitution: 0, possibleSameName: 0,
      invalidRank: 0, invalidCompositeScore: 0, missingFieldClassification: 0,
    };
    const ids = new Set<string>();
    const authorInstitutions = new Set<string>();
    const names = new Map<string, string>();
    let recordsScanned = 0;
    await new Promise<void>((resolve, reject) => {
      const request = index.openCursor(range);
      const abortHandler = () => {
        try { tx.abort(); } catch { /* transaction may already be closed */ }
        reject(new DOMException("This diagnostic was cancelled.", "AbortError"));
      };
      signal?.addEventListener("abort", abortHandler, { once: true });
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor || sample.length >= boundedSize) {
          signal?.removeEventListener("abort", abortHandler);
          resolve();
          return;
        }
        const record = cursor.value as ScientistAuthorRecord;
        recordsScanned += 1;
        const sessionId = record.importSessionId || "missing";
        rowsBySession[sessionId] = (rowsBySession[sessionId] || 0) + 1;
        if (!record.authFull?.trim()) issueCounts.missingAuthorName += 1;
        if (!record.institutionName?.trim()) issueCounts.missingInstitution += 1;
        if (!record.country?.trim()) issueCounts.missingCountry += 1;
        if (![record.papersCount, record.hIndexAll, record.compositeScoreAll].every(Number.isFinite)) issueCounts.malformedNumericFields += 1;
        if (ids.has(record.id)) issueCounts.duplicateRecordIds += 1;
        ids.add(record.id);
        const authorInstitution = `${record.normalisedName}|${record.normalisedInstitution}`;
        if (authorInstitutions.has(authorInstitution)) issueCounts.duplicateAuthorInstitution += 1;
        authorInstitutions.add(authorInstitution);
        if (names.has(record.normalisedName) && names.get(record.normalisedName) !== record.normalisedInstitution) issueCounts.possibleSameName += 1;
        names.set(record.normalisedName, record.normalisedInstitution);
        if (record.rankAllCitations < 0 || record.rankNoSelfCitations < 0) issueCounts.invalidRank += 1;
        if (record.compositeScoreAll < 0 || record.compositeScoreNoSelf < 0) issueCounts.invalidCompositeScore += 1;
        if (!record.primaryField || !record.primarySubfield) issueCounts.missingFieldClassification += 1;
        sample.push(record);
        onProgress?.({ stage: "Sampling author records", percentage: Math.round((sample.length / boundedSize) * 100), recordsScanned });
        cursor.continue();
      };
      request.onerror = () => reject(request.error);
    });
    return { generatedAt: new Date().toISOString(), editionId, datasetType, totalPersistedRows, recordsScanned, sampleSize: sample.length, issueCounts, rowsBySession, sample };
  },

  async debugMatch(input: MatchDebugInput): Promise<MatchDebugReport> {
    if (!input.fullName.trim() && !input.scopusId && !input.orcid) {
      return { generatedAt: new Date().toISOString(), input, exactNameCandidateCount: 0, normalizedNameCandidateCount: 0, affiliationCandidateCount: 0, countryCandidateCount: 0, scopusIdMatchCount: 0, orcidMatchCount: 0, decision: "Insufficient information", reason: "Provide a researcher name or stable author identifier.", stages: [], generatedNameVariants: [], candidates: [] };
    }
    const db = await initDatasetDB();
    const stages: MatchDebugReport["stages"] = [];
    const candidateMap = new Map<string, ScientistAuthorRecord>();
    const inScope = (records: ScientistAuthorRecord[]) => records.filter(record =>
      record.editionId === input.editionId && record.datasetType === input.datasetType
    );
    const add = (records: ScientistAuthorRecord[]) => inScope(records).forEach(record => candidateMap.set(record.id, record));
    const runStage = async (
      stage: string,
      query: string,
      indexUsed: string,
      operation: () => Promise<ScientistAuthorRecord[]>,
    ) => {
      const started = performance.now();
      const records = await operation();
      const scoped = inScope(records);
      add(scoped);
      stages.push({
        stage, query: query || "Not supplied", indexUsed,
        recordsScanned: records.length, candidatesFound: scoped.length,
        rejectionReason: query ? (scoped.length ? null : "Index returned no candidates in the selected edition and dataset type.") : "Search field was not supplied.",
        elapsedMs: Math.round((performance.now() - started) * 100) / 100,
      });
      return scoped;
    };

    const normalizedName = normaliseCompareString(input.fullName);
    const generatedNameVariants = generateNameVariants(input.fullName);
    if (input.alternativeName) generatedNameVariants.push(...generateNameVariants(input.alternativeName));
    const displayNameVariants = Array.from(new Set(generatedNameVariants));
    const uniqueVariants = Array.from(new Set(displayNameVariants.map(normaliseCompareString)));
    const nameParts = normalizedName.split(" ").filter(Boolean);
    const reversedName = nameParts.length > 1 ? `${nameParts.at(-1)} ${nameParts.slice(0, -1).join(" ")}` : "";
    const initialVariants = uniqueVariants.filter(variant => variant !== normalizedName && variant !== reversedName);

    const scopusMatches = await runStage("Exact Scopus Author ID", input.scopusId || "", "scopusAuthorId", () =>
      input.scopusId ? getByIndex(db, DATASET_STORES.authors, "scopusAuthorId", input.scopusId, 100) : Promise.resolve([])
    );
    const orcidMatches = await runStage("Exact ORCID", input.orcid || "", "orcid", () =>
      input.orcid ? getByIndex(db, DATASET_STORES.authors, "orcid", input.orcid, 100) : Promise.resolve([])
    );
    const exactName = await runStage("Exact normalized full name", normalizedName, "normalisedName", () =>
      normalizedName ? getByIndex(db, DATASET_STORES.authors, "normalisedName", normalizedName, 100) : Promise.resolve([])
    );
    await runStage("Reversed name order", reversedName, "normalisedName", () =>
      reversedName ? getByIndex(db, DATASET_STORES.authors, "normalisedName", reversedName, 100) : Promise.resolve([])
    );
    await runStage("Initial-based variants", initialVariants.join(" | "), "normalisedName", async () => {
      const result = await Promise.all(initialVariants.slice(0, 8).map(variant => getByIndex(db, DATASET_STORES.authors, "normalisedName", variant, 50)));
      return result.flat();
    });

    const nameCandidatesBeforeFiltering = Array.from(candidateMap.values());
    const institutionStarted = performance.now();
    const institutionCandidates = input.affiliation ? nameCandidatesBeforeFiltering.filter(record =>
      normaliseCompareString(record.institutionName).includes(normaliseCompareString(input.affiliation || "")) ||
      normaliseCompareString(input.affiliation || "").includes(normaliseCompareString(record.institutionName))
    ) : [];
    add(institutionCandidates);
    stages.push({ stage: "Name plus institution", query: input.affiliation || "Not supplied", indexUsed: "bounded name candidates (in-memory filter)", recordsScanned: nameCandidatesBeforeFiltering.length, candidatesFound: institutionCandidates.length, rejectionReason: input.affiliation ? (institutionCandidates.length ? null : "Institution filtering removed all name candidates.") : "Institution was not supplied.", elapsedMs: Math.round((performance.now() - institutionStarted) * 100) / 100 });

    const countryStarted = performance.now();
    const countryCandidates = input.country ? nameCandidatesBeforeFiltering.filter(record =>
      normaliseCompareString(record.country) === normaliseCompareString(input.country || "")
    ) : [];
    add(countryCandidates);
    stages.push({ stage: "Name plus country", query: input.country || "Not supplied", indexUsed: "bounded name candidates (in-memory filter)", recordsScanned: nameCandidatesBeforeFiltering.length, candidatesFound: countryCandidates.length, rejectionReason: input.country ? (countryCandidates.length ? null : "Country filtering removed all name candidates.") : "Country was not supplied.", elapsedMs: Math.round((performance.now() - countryStarted) * 100) / 100 });

    const approximatePrefixes = Array.from(new Set(nameParts.filter(part => part.length >= 3).map(part => part.slice(0, Math.min(5, part.length))))).slice(0, 3);
    const approximateCandidates = await runStage("Approximate name search", approximatePrefixes.join(" | "), "normalisedName prefix range (bounded 100 each)", async () => {
      const result = await Promise.all(approximatePrefixes.map(prefix => getByIndexPrefix(db, DATASET_STORES.authors, "normalisedName", prefix, 100)));
      return result.flat();
    });

    const profile = { fullName: input.fullName, alternativeNames: input.alternativeName ? [input.alternativeName] : [], institution: input.affiliation, country: input.country, scopusId: input.scopusId, orcid: input.orcid };
    const rankStarted = performance.now();
    const candidates = Array.from(candidateMap.values()).map(record => ({ record, ...calculateMatchConfidence({ scholarProfile: profile, record }) })).sort((a, b) => b.confidence - a.confidence);
    stages.push({
      stage: "Near-candidate ranking", query: uniqueVariants.join(" | "),
      indexUsed: "bounded candidate union + existing matcher", recordsScanned: candidateMap.size,
      candidatesFound: candidates.filter(candidate => candidate.confidence > 0).length,
      rejectionReason: candidates.some(candidate => candidate.confidence > 0) ? null : "No bounded near candidate produced a positive matching score.",
      elapsedMs: Math.round((performance.now() - rankStarted) * 100) / 100,
    });
    const accepted = candidates.filter(item => item.isMatch && item.confidence >= 0.75);
    const decision = accepted.length === 1 ? (accepted[0].confidence >= 0.95 ? "Verified match" : "Possible match") : accepted.length > 1 ? "Ambiguous" : "Not found";
    const notFoundExplanation = decision === "Not found" ? {
      idFieldsAbsentOrUnmatched: !input.scopusId && !input.orcid ? "No Scopus Author ID or ORCID was supplied." : `Supplied identifiers returned ${scopusMatches.length + orcidMatches.length} scoped candidate(s).`,
      nameVariantResult: `${uniqueVariants.length} generated name variant(s) returned ${candidateMap.size - approximateCandidates.length} exact/indexed candidate hit(s).`,
      institutionCountryFiltering: `Institution filtering retained ${institutionCandidates.length}; country filtering retained ${countryCandidates.length}.`,
      nearCandidateResult: `${approximateCandidates.length} bounded prefix candidate(s) were found; none satisfied the existing acceptance rules.`,
      applicationStatus: "Absence from the selected Science-Wide Indicator edition does not imply an application or database error.",
    } : undefined;
    return {
      generatedAt: new Date().toISOString(), input,
      exactNameCandidateCount: exactName.length,
      normalizedNameCandidateCount: candidates.length,
      affiliationCandidateCount: institutionCandidates.length,
      countryCandidateCount: countryCandidates.length,
      scopusIdMatchCount: scopusMatches.length,
      orcidMatchCount: orcidMatches.length,
      decision,
      reason: decision === "Not found" ? "Not found in the selected Science-Wide Indicator edition." : decision === "Ambiguous" ? "Multiple candidates satisfy the acceptance threshold." : candidates[0]?.method || "Candidate evidence evaluated.",
      stages, generatedNameVariants: displayNameVariants, notFoundExplanation,
      candidates: candidates.map(({ record, confidence, method, matchedFields, unmatchedFields }) => ({ record, confidence, method, matchedFields, unmatchedFields })),
    };
  },
};
