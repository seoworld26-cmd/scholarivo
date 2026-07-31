export interface JournalRanking {
  id: string; // source + "_" + rankingYear + "_" + sourceId
  sourceId: string;
  rank: string;
  title: string;
  titleKey: string;
  type: string;
  issns: string[];
  publisher: string;
  sjr: number;
  bestQuartile: string;
  hIndex: number;
  country: string;
  region: string;
  coverage: string;
  categoriesRaw: string;
  categoryQuartiles: { category: string; quartile: string }[];
  areasRaw: string;
  rankingYear: number;
  source: string;
}

export interface RankingImport {
  importId: string;
  source: string;
  rankingYear: number;
  fileName: string;
  uploadedAt: string;
  totalRecords: number;
  q1Count: number;
  q2Count: number;
  q3Count: number;
  q4Count: number;
  unrankedCount: number;
  journalCount: number;
  bookSeriesCount: number;
  conferenceCount: number;
  tradeJournalCount: number;
}

const DB_NAME = "scholarivoRankingDB";
const DB_VERSION = 3;

export const initDB = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => {
      reject(request.error);
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("journalRankings")) {
        const store = db.createObjectStore("journalRankings", { keyPath: "id" });
        store.createIndex("issns", "issns", { unique: false, multiEntry: true });
        store.createIndex("titleKey", "titleKey", { unique: false });
      }
      if (!db.objectStoreNames.contains("rankingImports")) {
        db.createObjectStore("rankingImports", { keyPath: "importId" });
      }
      if (!db.objectStoreNames.contains("journal_dataset_editions")) {
        const editions = db.createObjectStore("journal_dataset_editions", { keyPath: "id" });
        editions.createIndex("sourceType", "sourceType", { unique: false });
        editions.createIndex("status", "status", { unique: false });
        editions.createIndex("checksum", "checksum", { unique: false });
      }
      if (!db.objectStoreNames.contains("journal_dataset_records")) {
        const records = db.createObjectStore("journal_dataset_records", { keyPath: "id" });
        records.createIndex("editionId", "editionId", { unique: false });
        records.createIndex("sourceType", "sourceType", { unique: false });
        records.createIndex("issns", "issns", { unique: false, multiEntry: true });
        records.createIndex("titleKey", "titleKey", { unique: false });
      }
      if (!db.objectStoreNames.contains("journal_registry")) {
        const registry = db.createObjectStore("journal_registry", { keyPath: "id" });
        registry.createIndex("issns", "issns", { unique: false, multiEntry: true });
        registry.createIndex("titleKey", "titleKey", { unique: false });
      }
      if (!db.objectStoreNames.contains("publication_journal_matches")) {
        const matches = db.createObjectStore("publication_journal_matches", { keyPath: "id" });
        matches.createIndex("publicationId", "publicationId", { unique: false });
        matches.createIndex("sourceType", "sourceType", { unique: false });
      }
      if (!db.objectStoreNames.contains("journal_match_reviews")) {
        db.createObjectStore("journal_match_reviews", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("wos_change_imports")) {
        db.createObjectStore("wos_change_imports", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("wos_coverage_events")) {
        const events = db.createObjectStore("wos_coverage_events", { keyPath: "id" });
        events.createIndex("canonicalJournalId", "canonicalJournalId", { unique: false });
        events.createIndex("importId", "importId", { unique: false });
      }
      if (!db.objectStoreNames.contains("wos_verification_evidence")) {
        const evidence = db.createObjectStore("wos_verification_evidence", { keyPath: "id" });
        evidence.createIndex("canonicalJournalId", "canonicalJournalId", { unique: false });
        evidence.createIndex("status", "status", { unique: false });
      }
      if (!db.objectStoreNames.contains("wos_verification_audits")) {
        const audits = db.createObjectStore("wos_verification_audits", { keyPath: "id" });
        audits.createIndex("canonicalJournalId", "canonicalJournalId", { unique: false });
      }
      if (!db.objectStoreNames.contains("wos_title_relationships")) {
        db.createObjectStore("wos_title_relationships", { keyPath: "id" });
      }
    };
  });
};

export const saveJournalRankings = async (
  rankings: JournalRanking[],
  importInfo: RankingImport
): Promise<void> => {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(["journalRankings", "rankingImports"], "readwrite");
    const rankingsStore = transaction.objectStore("journalRankings");
    const importsStore = transaction.objectStore("rankingImports");

    transaction.oncomplete = () => {
      resolve();
    };

    transaction.onerror = () => {
      reject(transaction.error);
    };

    // Save import info
    importsStore.put(importInfo);

    // Save rankings
    for (const r of rankings) {
      rankingsStore.put(r);
    }
  });
};

export const getRankingImports = async (): Promise<RankingImport[]> => {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("rankingImports", "readonly");
    const store = transaction.objectStore("rankingImports");
    const request = store.getAll();

    request.onsuccess = () => {
      resolve(request.result || []);
    };

    request.onerror = () => {
      reject(request.error);
    };
  });
};

export const findRankingByIssn = async (issn: string): Promise<JournalRanking[]> => {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("journalRankings", "readonly");
    const store = transaction.objectStore("journalRankings");
    const index = store.index("issns");
    const request = index.getAll(issn);

    request.onsuccess = () => {
      resolve(request.result || []);
    };
    request.onerror = () => {
      reject(request.error);
    };
  });
};

export const findRankingByTitleKey = async (titleKey: string): Promise<JournalRanking[]> => {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("journalRankings", "readonly");
    const store = transaction.objectStore("journalRankings");
    const index = store.index("titleKey");
    const request = index.getAll(titleKey);

    request.onsuccess = () => {
      resolve(request.result || []);
    };
    request.onerror = () => {
      reject(request.error);
    };
  });
};

export const getAllJournalRankings = async (): Promise<JournalRanking[]> => {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("journalRankings", "readonly");
    const store = transaction.objectStore("journalRankings");
    const request = store.getAll();

    request.onsuccess = () => {
      resolve(request.result || []);
    };

    request.onerror = () => {
      reject(request.error);
    };
  });
};
