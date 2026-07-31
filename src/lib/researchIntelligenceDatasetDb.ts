export const DATASET_DB_NAME = "scholarivoScienceWideDB";
export const DATASET_DB_PREVIOUS_VERSION = 4;
export const DATASET_DB_VERSION = 5;

export const DATASET_STORES = {
  editions: "scientist_dataset_editions",
  authors: "scientist_author_records",
  thresholds: "scientist_thresholds",
  maxlog: "scientist_maxlog_values",
  faq: "scientist_faq_documents",
  sessions: "scientist_import_sessions",
  links: "scientist_edition_component_links",
  matches: "scholar_dataset_matches",
} as const;

export const REQUIRED_DATASET_COMPONENTS = [
  "careerAuthor",
  "singleYearAuthor",
  "careerThresholds",
  "singleYearThresholds",
  "careerMaxLog",
  "singleYearMaxLog",
  "methodologyDocument",
] as const;

export type CanonicalComponentType = typeof REQUIRED_DATASET_COMPONENTS[number];
export type CanonicalDatasetType = "career" | "single_year";
export type CanonicalComparableDatasetType = CanonicalDatasetType | "document";

export interface ScientistEditionComponentLink {
  id: string;
  editionId: string;
  editionYear: number;
  componentType: CanonicalComponentType;
  normalizedDatasetType: CanonicalDatasetType | null;
  importSessionId: string;
  sourceFilename?: string;
  checksum?: string;
  expectedRecordCount: number | null;
  persistedRecordCount: number | null;
  linkStatus: "authoritative" | "active" | "stale" | "ambiguous" | "missing";
  createdAt: string;
  updatedAt: string;
}

const DATASET_TYPE_ALIASES: Record<string, CanonicalDatasetType | null> = {
  career: "career",
  career_author: "career",
  careerauthor: "career",
  career_threshold: "career",
  career_thresholds: "career",
  careerthreshold: "career",
  careerthresholds: "career",
  career_maxlog: "career",
  career_max_log: "career",
  careermaxlog: "career",
  single_year: "single_year",
  singleyear: "single_year",
  single_year_author: "single_year",
  singleyearauthor: "single_year",
  single_threshold: "single_year",
  single_year_threshold: "single_year",
  single_year_thresholds: "single_year",
  singlethreshold: "single_year",
  singleyearthreshold: "single_year",
  singleyearthresholds: "single_year",
  single_maxlog: "single_year",
  single_max_log: "single_year",
  single_year_maxlog: "single_year",
  single_year_max_log: "single_year",
  singlemaxlog: "single_year",
  singleyearmaxlog: "single_year",
  author: null,
  threshold: null,
  maxlog: null,
};

const COMPONENT_TYPE_ALIASES: Record<string, CanonicalComponentType | null> = {
  career: "careerAuthor",
  career_author: "careerAuthor",
  careerauthor: "careerAuthor",
  single_year: "singleYearAuthor",
  single_year_author: "singleYearAuthor",
  singleyearauthor: "singleYearAuthor",
  career_threshold: "careerThresholds",
  career_thresholds: "careerThresholds",
  careerthreshold: "careerThresholds",
  careerthresholds: "careerThresholds",
  single_threshold: "singleYearThresholds",
  single_year_threshold: "singleYearThresholds",
  single_year_thresholds: "singleYearThresholds",
  singleyearthreshold: "singleYearThresholds",
  singleyearthresholds: "singleYearThresholds",
  career_maxlog: "careerMaxLog",
  career_max_log: "careerMaxLog",
  careermaxlog: "careerMaxLog",
  single_maxlog: "singleYearMaxLog",
  single_max_log: "singleYearMaxLog",
  single_year_maxlog: "singleYearMaxLog",
  single_year_max_log: "singleYearMaxLog",
  singleyearmaxlog: "singleYearMaxLog",
  methodology_document: "methodologyDocument",
  methodologydocument: "methodologyDocument",
  faq: "methodologyDocument",
  author: null,
  threshold: null,
  maxlog: null,
};

function normalizeLegacyValue(value: unknown): string {
  return String(value ?? "")
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/[\s-]+/g, "_")
    .toLowerCase();
}

export function normalizeDatasetType(value: unknown): CanonicalDatasetType | null {
  return DATASET_TYPE_ALIASES[normalizeLegacyValue(value)] ?? null;
}

const DOCUMENT_DATASET_TYPE_ALIASES = new Set([
  "document",
  "methodology",
  "methodology_document",
  "methodologydocument",
  "faq",
]);

const COMPONENT_FALLBACK_DATASET_TYPES = new Set([
  "",
  "author",
  "threshold",
  "thresholds",
  "maxlog",
  "max_log",
  ...DOCUMENT_DATASET_TYPE_ALIASES,
]);

export function expectedComparableDatasetTypeForComponent(
  componentType: CanonicalComponentType,
): CanonicalComparableDatasetType {
  if (componentType.startsWith("career")) return "career";
  if (componentType.startsWith("singleYear")) return "single_year";
  return "document";
}

export function normalizeDatasetTypeForComponent(
  value: unknown,
  componentType: CanonicalComponentType,
): CanonicalComparableDatasetType | null {
  const normalized = normalizeDatasetType(value);
  if (normalized) return normalized;

  const legacyValue = normalizeLegacyValue(value);
  if (DOCUMENT_DATASET_TYPE_ALIASES.has(legacyValue)) return "document";
  if (COMPONENT_FALLBACK_DATASET_TYPES.has(legacyValue)) {
    return expectedComparableDatasetTypeForComponent(componentType);
  }
  return null;
}

export function normalizeComponentType(
  componentType: unknown,
  datasetType?: unknown,
  storeName?: string,
): CanonicalComponentType | null {
  const direct = COMPONENT_TYPE_ALIASES[normalizeLegacyValue(componentType)];
  if (direct) return direct;

  const normalizedDatasetType = normalizeDatasetType(datasetType);
  if (!normalizedDatasetType) return null;
  if (storeName === DATASET_STORES.authors) {
    return normalizedDatasetType === "career" ? "careerAuthor" : "singleYearAuthor";
  }
  if (storeName === DATASET_STORES.thresholds) {
    return normalizedDatasetType === "career" ? "careerThresholds" : "singleYearThresholds";
  }
  if (storeName === DATASET_STORES.maxlog) {
    return normalizedDatasetType === "career" ? "careerMaxLog" : "singleYearMaxLog";
  }
  if (storeName === DATASET_STORES.faq) return "methodologyDocument";
  return null;
}

export function expectedDatasetTypeForComponent(
  componentType: CanonicalComponentType,
): CanonicalDatasetType | null {
  if (componentType.startsWith("career")) return "career";
  if (componentType.startsWith("singleYear")) return "single_year";
  return null;
}

let cachedDbPromise: Promise<IDBDatabase> | null = null;

export function clearCachedDatabaseConnection(): void {
  cachedDbPromise = null;
}

function getOrCreateStore(
  db: IDBDatabase,
  transaction: IDBTransaction,
  storeName: string,
  keyPath: string,
): IDBObjectStore {
  return db.objectStoreNames.contains(storeName)
    ? transaction.objectStore(storeName)
    : db.createObjectStore(storeName, { keyPath });
}

function createIndexSafely(
  store: IDBObjectStore,
  name: string,
  keyPath: string | string[],
  unique = false,
): void {
  if (!store.indexNames.contains(name)) {
    store.createIndex(name, keyPath, { unique });
  }
}

function applyDatasetSchema(db: IDBDatabase, transaction: IDBTransaction): void {
  const editions = getOrCreateStore(db, transaction, DATASET_STORES.editions, "id");
  createIndexSafely(editions, "editionYear", "editionYear");
  createIndexSafely(editions, "status", "status");
  createIndexSafely(editions, "createdAt", "createdAt");

  const authors = getOrCreateStore(db, transaction, DATASET_STORES.authors, "id");
  createIndexSafely(authors, "editionId", "editionId");
  createIndexSafely(authors, "datasetType", "datasetType");
  createIndexSafely(authors, "editionId_datasetType", ["editionId", "datasetType"]);
  createIndexSafely(authors, "normalisedName", "normalisedName");
  createIndexSafely(authors, "normalisedInstitution", "normalisedInstitution");
  createIndexSafely(authors, "scopusAuthorId", "scopusAuthorId");
  createIndexSafely(authors, "orcid", "orcid");
  createIndexSafely(authors, "country", "country");
  createIndexSafely(authors, "primaryField", "primaryField");
  createIndexSafely(authors, "primarySubfield", "primarySubfield");
  createIndexSafely(authors, "importSessionId", "importSessionId");
  createIndexSafely(authors, "createdAt", "createdAt");

  const thresholds = getOrCreateStore(db, transaction, DATASET_STORES.thresholds, "id");
  createIndexSafely(thresholds, "editionId", "editionId");
  createIndexSafely(thresholds, "datasetType", "datasetType");
  createIndexSafely(thresholds, "editionId_datasetType", ["editionId", "datasetType"]);
  createIndexSafely(thresholds, "importSessionId", "importSessionId");
  createIndexSafely(thresholds, "createdAt", "createdAt");

  const maxlog = getOrCreateStore(db, transaction, DATASET_STORES.maxlog, "id");
  createIndexSafely(maxlog, "editionId", "editionId");
  createIndexSafely(maxlog, "datasetType", "datasetType");
  createIndexSafely(maxlog, "editionId_datasetType", ["editionId", "datasetType"]);
  createIndexSafely(maxlog, "importSessionId", "importSessionId");
  createIndexSafely(maxlog, "createdAt", "createdAt");

  const faq = getOrCreateStore(db, transaction, DATASET_STORES.faq, "id");
  createIndexSafely(faq, "editionId", "editionId");
  createIndexSafely(faq, "importSessionId", "importSessionId");
  createIndexSafely(faq, "createdAt", "createdAt");

  const sessions = getOrCreateStore(db, transaction, DATASET_STORES.sessions, "importSessionId");
  createIndexSafely(sessions, "editionId", "editionId");
  createIndexSafely(sessions, "editionYear", "editionYear");
  createIndexSafely(sessions, "componentType", "componentType");
  createIndexSafely(sessions, "datasetType", "datasetType");
  createIndexSafely(sessions, "importSessionId", "importSessionId");
  createIndexSafely(sessions, "status", "status");
  createIndexSafely(sessions, "createdAt", "createdAt");
  createIndexSafely(sessions, "editionId_componentType", ["editionId", "componentType"]);

  const links = getOrCreateStore(db, transaction, DATASET_STORES.links, "id");
  createIndexSafely(links, "editionId", "editionId");
  createIndexSafely(links, "editionYear", "editionYear");
  createIndexSafely(links, "componentType", "componentType");
  createIndexSafely(links, "datasetType", "normalizedDatasetType");
  createIndexSafely(links, "importSessionId", "importSessionId");
  createIndexSafely(links, "status", "linkStatus");
  createIndexSafely(links, "createdAt", "createdAt");
  createIndexSafely(links, "editionId_componentType", ["editionId", "componentType"], true);
  createIndexSafely(links, "editionId_datasetType", ["editionId", "normalizedDatasetType"]);

  const matches = getOrCreateStore(db, transaction, DATASET_STORES.matches, "id");
  createIndexSafely(matches, "scholarId", "scholarId");
  createIndexSafely(matches, "scholarId_editionId", ["scholarId", "editionId"]);
  createIndexSafely(matches, "editionId", "editionId");
  createIndexSafely(matches, "status", "reviewStatus");
  createIndexSafely(matches, "createdAt", "createdAt");
}

export function initDatasetDB(): Promise<IDBDatabase> {
  if (cachedDbPromise) return cachedDbPromise;

  cachedDbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DATASET_DB_NAME, DATASET_DB_VERSION);

    request.onupgradeneeded = (event) => {
      const transaction = request.transaction;
      if (!transaction) {
        throw new Error("Dataset Centre schema upgrade transaction was unavailable.");
      }
      applyDatasetSchema(request.result, transaction);
      console.info(`[Scholarivo IDB] Dataset schema upgraded from version ${event.oldVersion} to version ${DATASET_DB_VERSION}.`);
    };

    request.onerror = () => {
      cachedDbPromise = null;
      console.error("[Scholarivo IDB] Version 5 schema upgrade failed. Existing data was not cleared.", request.error);
      reject(request.error || new Error("Dataset Centre schema upgrade failed."));
    };

    request.onblocked = () => {
      cachedDbPromise = null;
      const error = new Error("Dataset Centre storage upgrade is blocked. Close other Scholarivo tabs, then reload this page.");
      error.name = "DatabaseUpgradeBlockedError";
      console.error("[Scholarivo IDB] Version 5 schema upgrade blocked. Existing version 4 data remains unchanged.");
      reject(error);
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        clearCachedDatabaseConnection();
      };
      resolve(db);
    };
  });

  return cachedDbPromise;
}
