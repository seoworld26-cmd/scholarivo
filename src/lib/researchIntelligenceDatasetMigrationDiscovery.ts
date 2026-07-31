import {
  DATASET_DB_VERSION,
  DATASET_STORES,
  REQUIRED_DATASET_COMPONENTS,
  expectedDatasetTypeForComponent,
  normalizeDatasetTypeForComponent,
  initDatasetDB,
  normalizeComponentType,
  type CanonicalComponentType,
  type CanonicalDatasetType,
} from "./researchIntelligenceDatasetDb";

export type RepairProposalStatus =
  | "Safe candidate"
  | "Ambiguous"
  | "Missing"
  | "Empty session only"
  | "Type mismatch"
  | "Count mismatch";

export interface EditionComponentCandidate {
  importSessionId: string;
  rawComponentType?: string;
  normalizedComponentType: CanonicalComponentType | null;
  rawDatasetType?: string;
  normalizedDatasetType: CanonicalDatasetType | null;
  recordDatasetType?: string;
  editionId?: string;
  editionYear?: number;
  exactEditionIdMatch: boolean;
  exactEditionYearMatch: boolean;
  persistedRows: number;
  sourceRows?: number;
  validRows?: number;
  malformedRows?: number;
  exactDuplicateRows?: number;
  possibleSameNameRows?: number;
  uniqueIndexableRows?: number;
  sourceFilename?: string;
  checksum?: string;
  checksumAvailable: boolean;
  completionStatus?: string;
  completedAt?: string;
  reason: string;
}

export interface EditionComponentProposal {
  componentType: CanonicalComponentType;
  expectedDatasetType: CanonicalDatasetType | null;
  normalizedDatasetType: CanonicalDatasetType | null;
  expectedRecordCount: number | null;
  proposedImportSessionId: string | null;
  persistedRecordCount: number | null;
  sourceFilename?: string;
  checksum?: string;
  checksumAvailable: boolean;
  confidence: "High" | "Medium" | "Low" | "None";
  reasonSelected: string;
  alternativeCandidateCount: number;
  status: RepairProposalStatus;
  candidates: EditionComponentCandidate[];
}

export interface EditionLinkRepairProposal {
  dryRun: true;
  generatedAt: string;
  databaseVersion: number;
  editionId: string;
  editionYear: number;
  existingAuthoritativeLinkCount: number;
  legacyComponentTypeValues: string[];
  legacyDatasetTypeValues: string[];
  components: EditionComponentProposal[];
}

export const EXPECTED_2025_COUNTS: Record<CanonicalComponentType, number> = {
  careerAuthor: 230333,
  singleYearAuthor: 236313,
  careerThresholds: 176,
  singleYearThresholds: 176,
  careerMaxLog: 1,
  singleYearMaxLog: 1,
  methodologyDocument: 1,
};

const COMPONENT_STORES: Record<CanonicalComponentType, string> = {
  careerAuthor: DATASET_STORES.authors,
  singleYearAuthor: DATASET_STORES.authors,
  careerThresholds: DATASET_STORES.thresholds,
  singleYearThresholds: DATASET_STORES.thresholds,
  careerMaxLog: DATASET_STORES.maxlog,
  singleYearMaxLog: DATASET_STORES.maxlog,
  methodologyDocument: DATASET_STORES.faq,
};

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function getAll(db: IDBDatabase, storeName: string): Promise<any[]> {
  const tx = db.transaction(storeName, "readonly");
  return requestResult(tx.objectStore(storeName).getAll());
}

async function countBySession(db: IDBDatabase, storeName: string, sessionId: string): Promise<number> {
  const tx = db.transaction(storeName, "readonly");
  const store = tx.objectStore(storeName);
  if (!store.indexNames.contains("importSessionId")) return 0;
  return requestResult(store.index("importSessionId").count(IDBKeyRange.only(sessionId)));
}

async function firstRecordBySession(db: IDBDatabase, storeName: string, sessionId: string): Promise<any | null> {
  const tx = db.transaction(storeName, "readonly");
  const store = tx.objectStore(storeName);
  if (!store.indexNames.contains("importSessionId")) return null;
  return new Promise((resolve) => {
    const request = store.index("importSessionId").openCursor(IDBKeyRange.only(sessionId));
    request.onsuccess = () => resolve(request.result?.value || null);
    request.onerror = () => resolve(null);
  });
}

async function collectDistinctDatasetTypes(db: IDBDatabase, storeName: string): Promise<string[]> {
  const tx = db.transaction(storeName, "readonly");
  const store = tx.objectStore(storeName);
  if (!store.indexNames.contains("datasetType")) return [];
  return new Promise((resolve) => {
    const values = new Set<string>();
    const request = store.index("datasetType").openKeyCursor(null, "nextunique");
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return resolve(Array.from(values));
      values.add(String(cursor.key));
      cursor.continue();
    };
    request.onerror = () => resolve(Array.from(values));
  });
}

function duplicateSummary(session: any): { exactDuplicateRows?: number; possibleSameNameRows?: number } {
  if (!session?.duplicateSummary) return {};
  try {
    const parsed = JSON.parse(session.duplicateSummary);
    return {
      exactDuplicateRows: Number.isFinite(Number(parsed.duplicateRows)) ? Number(parsed.duplicateRows) : undefined,
      possibleSameNameRows: Number.isFinite(Number(parsed.possibleSameNameCount)) ? Number(parsed.possibleSameNameCount) : undefined,
    };
  } catch {
    return {};
  }
}

function completedAt(session: any): string | undefined {
  return session?.completedAt || session?.validatedAt || session?.updatedAt || session?.selectedAt || undefined;
}

function rankingVector(candidate: EditionComponentCandidate, componentType: CanonicalComponentType): Array<number | string> {
  const expectedDatasetType = expectedDatasetTypeForComponent(componentType);
  return [
    candidate.exactEditionIdMatch ? 1 : 0,
    candidate.exactEditionYearMatch ? 1 : 0,
    candidate.normalizedComponentType === componentType ? 1 : 0,
    candidate.normalizedDatasetType === expectedDatasetType || expectedDatasetType === null ? 1 : 0,
    candidate.persistedRows > 0 ? 1 : 0,
    candidate.persistedRows,
    candidate.sourceFilename && candidate.checksumAvailable ? 1 : 0,
    candidate.completionStatus === "completed" ? 1 : 0,
    candidate.completedAt || "",
  ];
}

function compareCandidates(
  left: EditionComponentCandidate,
  right: EditionComponentCandidate,
  componentType: CanonicalComponentType,
): number {
  const leftVector = rankingVector(left, componentType);
  const rightVector = rankingVector(right, componentType);
  for (let index = 0; index < leftVector.length; index += 1) {
    if (leftVector[index] === rightVector[index]) continue;
    return leftVector[index] > rightVector[index] ? -1 : 1;
  }
  return left.importSessionId.localeCompare(right.importSessionId);
}

function sameRankingEvidence(
  left: EditionComponentCandidate,
  right: EditionComponentCandidate,
  componentType: CanonicalComponentType,
): boolean {
  return JSON.stringify(rankingVector(left, componentType)) === JSON.stringify(rankingVector(right, componentType));
}

function candidateReason(candidate: EditionComponentCandidate, componentType: CanonicalComponentType): string {
  const reasons: string[] = [];
  if (candidate.exactEditionIdMatch) reasons.push("exact edition ID");
  else if (candidate.exactEditionYearMatch) reasons.push("exact edition year");
  if (candidate.normalizedComponentType === componentType) reasons.push("component type matched");
  if (candidate.normalizedDatasetType === expectedDatasetTypeForComponent(componentType)) reasons.push("dataset type matched");
  reasons.push(`${candidate.persistedRows.toLocaleString()} persisted row${candidate.persistedRows === 1 ? "" : "s"}`);
  if (candidate.sourceFilename) reasons.push("source filename available");
  if (candidate.checksumAvailable) reasons.push("checksum available");
  if (candidate.completionStatus === "completed") reasons.push("import completed");
  return reasons.join("; ");
}

function createProposal(
  componentType: CanonicalComponentType,
  candidates: EditionComponentCandidate[],
  editionYear: number,
): EditionComponentProposal {
  const expectedDatasetType = expectedDatasetTypeForComponent(componentType);
  const expectedRecordCount = editionYear === 2025 ? EXPECTED_2025_COUNTS[componentType] : null;
  const ranked = [...candidates].sort((a, b) => compareCandidates(a, b, componentType));
  const proposed = ranked[0] || null;
  const ambiguous = !!(proposed && ranked[1] && sameRankingEvidence(proposed, ranked[1], componentType));

  let status: RepairProposalStatus = "Safe candidate";
  if (!proposed) status = "Missing";
  else if (ambiguous) status = "Ambiguous";
  else if (ranked.every(candidate => candidate.persistedRows === 0)) status = "Empty session only";
  else if (
    proposed.normalizedComponentType !== componentType ||
    (expectedDatasetType !== null && proposed.normalizedDatasetType !== expectedDatasetType)
  ) status = "Type mismatch";
  else if (expectedRecordCount !== null && proposed.persistedRows !== expectedRecordCount) status = "Count mismatch";

  const confidence = status === "Safe candidate"
    ? "High"
    : status === "Count mismatch"
      ? "Medium"
      : proposed
        ? "Low"
        : "None";

  return {
    componentType,
    expectedDatasetType,
    normalizedDatasetType: proposed?.normalizedDatasetType ?? null,
    expectedRecordCount,
    proposedImportSessionId: status === "Ambiguous" || status === "Missing" ? null : proposed?.importSessionId || null,
    persistedRecordCount: proposed?.persistedRows ?? null,
    sourceFilename: proposed?.sourceFilename,
    checksum: proposed?.checksum,
    checksumAvailable: proposed?.checksumAvailable ?? false,
    confidence,
    reasonSelected: proposed
      ? ambiguous
        ? "Top candidates have identical ranking evidence; owner review is required."
        : candidateReason(proposed, componentType)
      : "No genuine session and stored-record candidate was found.",
    alternativeCandidateCount: Math.max(0, ranked.length - 1),
    status,
    candidates: ranked,
  };
}

export async function discoverEditionComponentCandidates(
  edition: { id: string; editionYear: number },
): Promise<EditionLinkRepairProposal> {
  const db = await initDatasetDB();
  const [sessions, faqDocuments, existingLinks, authorTypes, thresholdTypes, maxlogTypes] = await Promise.all([
    getAll(db, DATASET_STORES.sessions),
    getAll(db, DATASET_STORES.faq),
    getAll(db, DATASET_STORES.links),
    collectDistinctDatasetTypes(db, DATASET_STORES.authors),
    collectDistinctDatasetTypes(db, DATASET_STORES.thresholds),
    collectDistinctDatasetTypes(db, DATASET_STORES.maxlog),
  ]);

  const relevantSessions = sessions.filter((session: any) =>
    session.editionId === edition.id || Number(session.editionYear) === Number(edition.editionYear)
  );
  const relevantFaqDocuments = faqDocuments.filter((document: any) =>
    document.editionId === edition.id || document.id === `${edition.id}_faq`
  );

  const legacyComponentTypeValues = new Set<string>();
  const legacyDatasetTypeValues = new Set<string>([...authorTypes, ...thresholdTypes, ...maxlogTypes]);
  relevantSessions.forEach((session: any) => {
    if (session.componentType !== undefined) legacyComponentTypeValues.add(String(session.componentType));
    if (session.datasetType !== undefined && session.datasetType !== null) legacyDatasetTypeValues.add(String(session.datasetType));
  });

  const components: EditionComponentProposal[] = [];
  for (const componentType of REQUIRED_DATASET_COMPONENTS) {
    const storeName = COMPONENT_STORES[componentType];
    const candidates: EditionComponentCandidate[] = [];

    if (componentType === "methodologyDocument") {
      for (const document of relevantFaqDocuments) {
        if (!document.importSessionId) continue;
        const session = relevantSessions.find((item: any) => item.importSessionId === document.importSessionId);
        const duplicates = duplicateSummary(session);
        const candidate: EditionComponentCandidate = {
          importSessionId: document.importSessionId,
          rawComponentType: session?.componentType,
          normalizedComponentType: "methodologyDocument",
          normalizedDatasetType: null,
          editionId: document.editionId || session?.editionId,
          editionYear: session?.editionYear,
          exactEditionIdMatch: document.editionId === edition.id || session?.editionId === edition.id,
          exactEditionYearMatch: Number(session?.editionYear) === Number(edition.editionYear),
          persistedRows: 1,
          sourceRows: session?.recordCount,
          validRows: session?.validRecordCount,
          malformedRows: session?.malformedRecordCount,
          ...duplicates,
          sourceFilename: document.fileName || session?.fileName,
          checksum: document.checksum || session?.checksum,
          checksumAvailable: !!(document.checksum || session?.checksum),
          completionStatus: session?.completionStatus,
          completedAt: completedAt(session),
          reason: "Stored methodology document linked to this import session.",
        };
        candidate.reason = candidateReason(candidate, componentType);
        candidates.push(candidate);
      }
    } else {
      for (const session of relevantSessions) {
        const [persistedRows, sampleRecord] = await Promise.all([
          countBySession(db, storeName, session.importSessionId),
          firstRecordBySession(db, storeName, session.importSessionId),
        ]);
        const rawDatasetType = session.datasetType ?? sampleRecord?.datasetType;
        const normalizedComparableDatasetType = normalizeDatasetTypeForComponent(
          rawDatasetType ?? session.componentType,
          componentType,
        );
        const normalizedDatasetType = normalizedComparableDatasetType === "document"
          ? null
          : normalizedComparableDatasetType;
        const normalizedComponentType = normalizeComponentType(
          session.componentType,
          rawDatasetType,
          storeName,
        ) || normalizeComponentType(undefined, sampleRecord?.datasetType, storeName);
        if (sampleRecord?.datasetType !== undefined) legacyDatasetTypeValues.add(String(sampleRecord.datasetType));
        if (normalizedComponentType !== componentType) continue;

        const duplicates = duplicateSummary(session);
        const candidate: EditionComponentCandidate = {
          importSessionId: session.importSessionId,
          rawComponentType: session.componentType,
          normalizedComponentType,
          rawDatasetType: session.datasetType,
          normalizedDatasetType,
          recordDatasetType: sampleRecord?.datasetType,
          editionId: session.editionId || sampleRecord?.editionId,
          editionYear: session.editionYear,
          exactEditionIdMatch: session.editionId === edition.id || sampleRecord?.editionId === edition.id,
          exactEditionYearMatch: Number(session.editionYear) === Number(edition.editionYear),
          persistedRows,
          sourceRows: Number.isFinite(Number(session.recordCount)) ? Number(session.recordCount) : undefined,
          validRows: Number.isFinite(Number(session.validRecordCount)) ? Number(session.validRecordCount) : undefined,
          malformedRows: Number.isFinite(Number(session.malformedRecordCount)) ? Number(session.malformedRecordCount) : undefined,
          ...duplicates,
          sourceFilename: session.fileName || undefined,
          checksum: session.checksum || undefined,
          checksumAvailable: !!session.checksum,
          completionStatus: session.completionStatus,
          completedAt: completedAt(session),
          reason: "",
        };
        candidate.reason = candidateReason(candidate, componentType);
        candidates.push(candidate);
      }
    }

    components.push(createProposal(componentType, candidates, edition.editionYear));
  }

  return {
    dryRun: true,
    generatedAt: new Date().toISOString(),
    databaseVersion: db.version || DATASET_DB_VERSION,
    editionId: edition.id,
    editionYear: edition.editionYear,
    existingAuthoritativeLinkCount: existingLinks.filter((link: any) =>
      link.editionId === edition.id && link.linkStatus === "authoritative"
    ).length,
    legacyComponentTypeValues: Array.from(legacyComponentTypeValues).sort(),
    legacyDatasetTypeValues: Array.from(legacyDatasetTypeValues).sort(),
    components,
  };
}
