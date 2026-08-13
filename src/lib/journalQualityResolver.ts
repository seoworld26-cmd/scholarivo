import { initDB } from "@/lib/rankingDatabase";
import type { JournalDatasetEdition, JournalDatasetSource } from "@/lib/journalDatasetRegistry";

export const JOURNAL_QUALITY_CHANGED_EVENT = "scholarivo:journal-quality-changed";
export const JOURNAL_QUALITY_REVISION_STORAGE_KEY = "scholarivo_journal_quality_revision";

export type AbdcRank = "A*" | "A" | "B" | "C";
export type SjrQuartile = "Q1" | "Q2" | "Q3" | "Q4";
export type WosIndex = "SCIE" | "SSCI" | "ESCI" | "AHCI";
export type AbsGrade = "1" | "2" | "3" | "4" | "4*";
export type SjrResolutionStatus = "verified" | "edition_unavailable" | "journal_unmatched" | "not_ranked";
export type ScopusStatus = "verified" | "provisional" | "unverified" | "not_indexed" | "conflict";
export type ScopusEvidence = "scopus_profile_import" | "scopus_eid" | "scopus_source_list_match" | "canonical_journal_match" | "owner_evidence" | "citation_field_only" | "legacy_flag" | "scopus_source_url";
export type LegacyResolutionStatus = "confirmed_historical" | "confirmed_current" | "unsupported" | "conflicting" | "pending_review";

export interface SjrEditionResolution {
  quartile?: SjrQuartile;
  editionYear?: number;
  sourceEditionId?: string;
  matchMethod?: string;
  status: SjrResolutionStatus;
}

export interface LegacyClassificationAudit {
  value?: SjrQuartile;
  originalField?: string;
  importedAt?: string;
  source?: string;
  migratedAt?: string;
  resolutionStatus: LegacyResolutionStatus;
}

export interface PublicationQualityResolverOptions {
  primaryQuartile?: "publication_year" | "current" | "publication_year_with_current_fallback";
  sjrClassifications?: Array<Record<string, unknown>>;
}

export interface CanonicalJournal {
  id: string;
  journalTitle: string;
  normalizedTitle: string;
  alternativeTitles: string[];
  issn?: string;
  eissn?: string;
  additionalIdentifiers: string[];
  publisher?: string;
  sjrClassification?: SjrQuartile;
  wosCoverage: boolean;
  wosIndexes: WosIndex[];
  abdcRank?: AbdcRank;
  absGrade?: AbsGrade;
  sourceEditionIds: string[];
  verificationStatus: "verified" | "owner_verified" | "unresolved";
  updatedAt: string;
  // Compatibility fields retained for existing IndexedDB indexes and WoS services.
  title: string;
  titleKey: string;
  issns: string[];
  classifications: Array<Record<string, unknown>>;
}

export interface PublicationQualityResolution {
  publicationId: string | number;
  canonicalJournalId?: string;
  scopus: boolean;
  scopusStatus: ScopusStatus;
  scopusEvidence: ScopusEvidence[];
  scopusEvidenceLevel: "A" | "B" | "C" | "none";
  quartile?: SjrQuartile;
  quartileVerified: boolean;
  historicalSjr: SjrEditionResolution;
  currentSjr: SjrEditionResolution;
  displayedSjr: SjrEditionResolution;
  quartileDisplayLabel?: string;
  quartileTooltip?: string;
  fallbackUsed: boolean;
  legacyClassification: LegacyClassificationAudit;
  legacyConflict: boolean;
  wosCoverage: boolean;
  wosIndexes: WosIndex[];
  abdcRank?: AbdcRank;
  absGrade?: AbsGrade;
  peerReviewed: boolean;
  openAccess: boolean;
  openAccessType?: "gold" | "green";
  unresolved: boolean;
}

const requestResult = <T>(request: IDBRequest<T>) => new Promise<T>((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

const getAll = async <T>(storeName: string): Promise<T[]> => {
  const db = await initDB();
  return requestResult(db.transaction(storeName, "readonly").objectStore(storeName).getAll());
};

const getAllByIndex = async <T>(storeName: string, indexName: string, value: IDBValidKey): Promise<T[]> => {
  const db = await initDB();
  const store = db.transaction(storeName, "readonly").objectStore(storeName);
  return requestResult(store.index(indexName).getAll(value));
};

export function normalizeJournalTitle(value: unknown) {
  const unicode = String(value ?? "").normalize("NFKC").replace(/&amp;|&#0*38;|&#x0*26;/gi, "&");
  const withoutTrailingAcronym = unicode.replace(/\s*\(([\p{L}\p{N}]{2,10})\)\s*$/u, (full, acronym: string, offset: number, source: string) => {
    const initials = source.slice(0, offset).split(/[^\p{L}\p{N}]+/u).filter(Boolean)
      .filter(word => !["a", "an", "and", "for", "in", "of", "on", "the", "to"].includes(word.toLocaleLowerCase()))
      .map(word => word[0]).join("");
    return initials.toLocaleLowerCase() === acronym.toLocaleLowerCase() ? "" : full;
  });
  const decoded = withoutTrailingAcronym.toLowerCase().replace(/\b(?:and)\b|&/g, " and ");
  return decoded.replace(/[^\p{L}\p{N}]+/gu, " ").replace(/\s+/g, " ").trim();
}

export function normalizeJournalIdentifier(value: unknown) {
  const clean = String(value ?? "").toUpperCase().replace(/[^0-9X]/g, "");
  return /^[0-9]{7}[0-9X]$/.test(clean) ? clean : "";
}

export function notifyJournalQualityChanged(reason: string) {
  invalidatePublicationQualityCache();
  localStorage.setItem(JOURNAL_QUALITY_REVISION_STORAGE_KEY, JSON.stringify({ reason, at: new Date().toISOString() }));
  window.dispatchEvent(new CustomEvent(JOURNAL_QUALITY_CHANGED_EVENT, { detail: { reason } }));
}

const asQuartile = (value: unknown): SjrQuartile | undefined => {
  const clean = String(value ?? "").trim().toUpperCase();
  const match = clean.match(/^(?:Q|QUARTILE\s*)?([1-4])$/);
  return match ? `Q${match[1]}` as SjrQuartile : undefined;
};
const asAbdc = (value: unknown): AbdcRank | undefined => {
  const clean = String(value ?? "").toUpperCase().replace("A-STAR", "A*");
  return (["A*", "A", "B", "C"] as const).find(item => clean === item);
};
const asWosIndexes = (value: unknown): WosIndex[] => Array.isArray(value)
  ? value.map(item => String(item).toUpperCase()).filter((item): item is WosIndex => ["SCIE", "SSCI", "ESCI", "AHCI"].includes(item))
  : [];
const asRecords = (value: unknown): Array<Record<string, any>> => Array.isArray(value) ? value.filter(item => item && typeof item === "object") : [];

const publicationYear = (publication: any) => {
  const value = Number(publication?.year ?? publication?.publicationYear ?? String(publication?.publicationDate ?? "").slice(0, 4));
  return Number.isInteger(value) && value > 1900 && value < 2200 ? value : undefined;
};

const classificationYear = (item: Record<string, unknown>) => {
  const direct = Number(item.editionYear ?? item.rankingYear);
  if (Number.isInteger(direct) && direct > 1900) return direct;
  const match = String(item.editionId ?? item.sourceEditionId ?? "").match(/(?:19|20)\d{2}/);
  return match ? Number(match[0]) : undefined;
};

function legacyClassification(publication: any): LegacyClassificationAudit {
  const fields = ["verifiedQuartile", "scimagoQuartile", "sjrQuartile", "manualQuartile", "quartile"];
  const originalField = fields.find(field => asQuartile(publication?.[field]));
  const value = originalField ? asQuartile(publication[originalField]) : undefined;
  return {
    value,
    originalField,
    importedAt: publication?.quartileVerifiedAt ?? publication?.importedAt ?? publication?.createdAt,
    source: publication?.quartileSource ?? publication?.rankingSource ?? (originalField === "manualQuartile" ? "manual" : undefined),
    migratedAt: undefined,
    resolutionStatus: value ? "pending_review" : "unsupported",
  };
}

export function resolvePublicationSjrQuality(publication: any, canonicalJournal?: CanonicalJournal, options: PublicationQualityResolverOptions = {}) {
  const year = publicationYear(publication);
  const classifications: any[] = asRecords(options.sjrClassifications ?? canonicalJournal?.classifications)
    .filter(item => item.sourceType === "sjr" && (item.verificationStatus === "verified" || item.verificationStatus === "owner_verified"))
    .map(item => ({ ...item, quartile: asQuartile(item.quartile), editionYear: classificationYear(item) }))
    .filter(item => item.quartile);
  if (!classifications.length && canonicalJournal?.sjrClassification) {
    classifications.push({ sourceType: "sjr", quartile: canonicalJournal.sjrClassification, editionYear: undefined, editionId: undefined, verificationStatus: "verified", matchMethod: "canonical_journal" });
  }
  const ordered = [...classifications].sort((a, b) => Number(b.editionYear || 0) - Number(a.editionYear || 0));
  const historicalItem = year ? ordered.find(item => item.editionYear === year) : undefined;
  const currentItem = ordered.find(item => item.isCurrentEdition === true) || ordered[0];
  const historicalSjr: SjrEditionResolution = historicalItem
    ? { quartile: historicalItem.quartile, editionYear: historicalItem.editionYear, sourceEditionId: String(historicalItem.editionId || "") || undefined, matchMethod: String(historicalItem.matchMethod || "canonical_identifier"), status: "verified" }
    : { status: canonicalJournal ? "edition_unavailable" : "journal_unmatched" };
  const currentSjr: SjrEditionResolution = currentItem
    ? { quartile: currentItem.quartile, editionYear: currentItem.editionYear, sourceEditionId: String(currentItem.editionId || "") || undefined, matchMethod: String(currentItem.matchMethod || "canonical_identifier"), status: "verified" }
    : { status: canonicalJournal ? "not_ranked" : "journal_unmatched" };
  const policy = options.primaryQuartile || "publication_year_with_current_fallback";
  const displayedSjr = policy === "current" ? currentSjr : historicalSjr.quartile ? historicalSjr : policy === "publication_year_with_current_fallback" ? currentSjr : historicalSjr;
  const fallbackUsed = policy === "publication_year_with_current_fallback" && !historicalSjr.quartile && Boolean(currentSjr.quartile);
  const legacy = legacyClassification(publication);
  const sourceYearMatch = String(publication?.scimagoSourceId ?? "").match(/(?:19|20)\d{2}/);
  const claimedLegacyYear = Number(publication?.rankingYear || sourceYearMatch?.[0]) || undefined;
  const sameEditionTarget = claimedLegacyYear === historicalSjr.editionYear ? historicalSjr : claimedLegacyYear === currentSjr.editionYear ? currentSjr : undefined;
  const legacyConflict = Boolean(legacy.value && sameEditionTarget?.quartile && legacy.value !== sameEditionTarget.quartile);
  legacy.resolutionStatus = !legacy.value ? "unsupported" : legacyConflict ? "conflicting" : sameEditionTarget?.quartile === legacy.value ? (sameEditionTarget === historicalSjr ? "confirmed_historical" : "confirmed_current") : claimedLegacyYear ? "unsupported" : "pending_review";
  const tooltip = [
    historicalSjr.quartile ? `Publication-year quartile: ${historicalSjr.quartile}${historicalSjr.editionYear ? ` · SJR ${historicalSjr.editionYear}` : ""}` : `Historical SJR edition${year ? ` for ${year}` : ""} is unavailable.`,
    currentSjr.quartile ? `Current journal quartile: ${currentSjr.quartile}${currentSjr.editionYear ? ` · SJR ${currentSjr.editionYear}` : ""}` : "Current SJR quartile unavailable.",
    legacyConflict ? `Legacy ${legacy.originalField}: ${legacy.value} conflicts with the edition-aware classification.` : "",
  ].filter(Boolean).join("\n");
  return { historicalSjr, currentSjr, displayedSjr, fallbackUsed, legacyClassification: legacy, legacyConflict, quartileTooltip: tooltip };
}

export function resolvePublicationSjrQuartile(publication: any, canonicalJournal?: CanonicalJournal, options?: PublicationQualityResolverOptions): SjrQuartile | undefined {
  return resolvePublicationSjrQuality(publication, canonicalJournal, options).displayedSjr.quartile;
}

export function resolvePublicationScopusStatus(publication: any, canonicalJournal?: CanonicalJournal) {
  const evidence = new Set<ScopusEvidence>();
  const importedFrom = String(publication?.sourceImportedFrom ?? "").toLowerCase();
  const eid = String(publication?.scopusEid ?? "").trim();
  if (publication?.scopusProfileVerified === true || (importedFrom.includes("scopus") && (importedFrom.includes("profile") || importedFrom.includes("csv")))) evidence.add("scopus_profile_import");
  if (/^2-s2\.0-\d+$/i.test(eid)) evidence.add("scopus_eid");
  if (publication?.scopusSourceListMatch === true || asRecords(canonicalJournal?.classifications).some(item => item.sourceType === "scopus" && ["verified", "owner_verified"].includes(String(item.verificationStatus)))) evidence.add("scopus_source_list_match");
  if (publication?.scopusCanonicalJournalMatch === true) evidence.add("canonical_journal_match");
  if (publication?.scopusEvidenceApproved === true || publication?.scopusEvidence?.status === "owner_approved") evidence.add("owner_evidence");
  if (/^https?:\/\/(?:www\.)?scopus\.com\//i.test(String(publication?.scopusLink ?? ""))) evidence.add("scopus_source_url");
  if (publication?.scopusCitations !== undefined || publication?.scopusCitationCount !== undefined) evidence.add("citation_field_only");
  if (publication?.isScopusIndexed === true || /scopus/i.test(`${publication?.indexing ?? ""} ${publication?.indexingCategory ?? ""} ${publication?.sourceDatabase ?? ""}`)) evidence.add("legacy_flag");
  const list = [...evidence];
  const levelA = list.some(item => ["scopus_profile_import", "scopus_eid", "scopus_source_list_match", "canonical_journal_match"].includes(item));
  const levelB = list.some(item => ["owner_evidence", "scopus_source_url"].includes(item));
  const status: ScopusStatus = levelA ? "verified" : levelB ? "provisional" : list.length ? "unverified" : "not_indexed";
  return { status, evidence: list, evidenceLevel: levelA ? "A" as const : levelB ? "B" as const : list.length ? "C" as const : "none" as const, verified: status === "verified" };
}

export function isPublicationScopusIndexed(publication: any, canonicalJournal?: CanonicalJournal) {
  return resolvePublicationScopusStatus(publication, canonicalJournal).verified;
}

export function resolvePublicationWosStatus(_publication: any, canonicalJournal?: CanonicalJournal) {
  const indexes = asWosIndexes(canonicalJournal?.wosIndexes);
  return { coverage: canonicalJournal?.wosCoverage === true, indexes, status: canonicalJournal?.wosCoverage ? (indexes.length ? "verified_collections" : "verified_general_coverage") : "unverified" };
}

export function resolvePublicationAbdcStatus(publication: any, canonicalJournal?: CanonicalJournal) {
  const year = publicationYear(publication);
  const editions: any[] = asRecords(canonicalJournal?.classifications).filter(item => item.sourceType === "abdc" && ["verified", "owner_verified"].includes(String(item.verificationStatus))).map(item => ({ ...item, editionYear: classificationYear(item), rank: asAbdc(item.abdcRank) })).filter(item => item.rank).sort((a, b) => Number(b.editionYear || 0) - Number(a.editionYear || 0));
  const effective = editions.find((item, index) => item.editionYear && year && item.editionYear <= year && (!editions[index - 1]?.editionYear || year < Number(editions[index - 1].editionYear))) || editions[0];
  return { rank: effective?.rank || canonicalJournal?.abdcRank, editionYear: effective?.editionYear, sourceEditionId: effective?.editionId, status: effective?.rank || canonicalJournal?.abdcRank ? "verified" : "unverified" };
}

export function resolvePublicationAbsStatus(_publication: any, canonicalJournal?: CanonicalJournal) {
  const classification = asRecords(canonicalJournal?.classifications).find(item => item.sourceType === "abs" && ["verified", "owner_verified"].includes(String(item.verificationStatus)) && ["1", "2", "3", "4", "4*"].includes(String(item.absGrade)));
  const grade = String(classification?.absGrade || canonicalJournal?.absGrade || "");
  return { grade: (["1", "2", "3", "4", "4*"] as string[]).includes(grade) ? grade as AbsGrade : undefined, sourceEditionId: classification?.editionId, status: classification || canonicalJournal?.absGrade ? "verified" : "unverified" };
}

export function resolvePublicationQualityBadges(publication: any, canonicalJournal?: CanonicalJournal, options: PublicationQualityResolverOptions = {}): PublicationQualityResolution {
  const rawPublicationType = String(publication?.publicationType ?? publication?.documentType ?? publication?.type ?? "").trim().toLowerCase();
  const journalQualityApplicable = !rawPublicationType || rawPublicationType === "other" || /(article|journal|review)/.test(rawPublicationType);
  const eligibleCanonicalJournal = journalQualityApplicable ? canonicalJournal : undefined;
  const persistedQuality = publication?.journalQuality && typeof publication.journalQuality === "object" ? publication.journalQuality : undefined;
  const persistedStatus = String(persistedQuality?.status ?? "").toUpperCase();
  const sjr = resolvePublicationSjrQuality(publication, eligibleCanonicalJournal, options);
  const persistedQuartile = journalQualityApplicable ? asQuartile(persistedQuality?.quartile) : undefined;
  const quartile = sjr.displayedSjr.quartile || persistedQuartile;
  const scopus = resolvePublicationScopusStatus(publication, eligibleCanonicalJournal);
  const wos = resolvePublicationWosStatus(publication, eligibleCanonicalJournal);
  const abdc = resolvePublicationAbdcStatus(publication, eligibleCanonicalJournal);
  const abs = resolvePublicationAbsStatus(publication, eligibleCanonicalJournal);
  const oaText = String(publication.openAccessType ?? publication.openAccessStatus ?? publication.oaStatus ?? publication.openAccess ?? "").toLowerCase();
  const openAccessType = oaText.includes("gold") ? "gold" : oaText.includes("green") ? "green" : undefined;
  const journalExpected = journalQualityApplicable && Boolean(publication.journal || publication.sourceTitle || publication.issn || publication.eissn);
  return {
    publicationId: publication.id,
    canonicalJournalId: eligibleCanonicalJournal?.id || (journalQualityApplicable ? publication.canonicalJournalId || persistedQuality?.canonicalJournalId : undefined),
    scopus: eligibleCanonicalJournal ? scopus.verified : journalQualityApplicable && persistedQuality?.scopusIndexed === true,
    scopusStatus: eligibleCanonicalJournal ? scopus.status : journalQualityApplicable && persistedQuality?.scopusIndexed === true ? "verified" : scopus.status,
    scopusEvidence: scopus.evidence,
    scopusEvidenceLevel: scopus.evidenceLevel,
    quartile,
    quartileVerified: Boolean(quartile) && (sjr.displayedSjr.status === "verified" || persistedQuality?.status === "ENRICHED" || persistedQuality?.status === "MATCHED CURRENT FALLBACK"),
    historicalSjr: sjr.historicalSjr,
    currentSjr: sjr.currentSjr,
    displayedSjr: sjr.displayedSjr,
    quartileDisplayLabel: quartile ? `${quartile}${sjr.fallbackUsed || persistedQuality?.currentFallback || options.primaryQuartile === "current" ? " Current" : ""}` : undefined,
    quartileTooltip: sjr.quartileTooltip,
    fallbackUsed: sjr.fallbackUsed || persistedQuality?.currentFallback === true,
    legacyClassification: sjr.legacyClassification,
    legacyConflict: sjr.legacyConflict,
    wosCoverage: wos.coverage,
    wosIndexes: wos.indexes,
    abdcRank: abdc.rank,
    absGrade: abs.grade,
    peerReviewed: publication.peerReviewed === true || String(publication.reviewStatus || "").toLowerCase() === "peer reviewed",
    openAccess: publication.openAccess === true || Boolean(oaText),
    openAccessType,
    unresolved: journalExpected && !eligibleCanonicalJournal && (!persistedQuality || ["NO REGISTRY MATCH", "UNRESOLVED"].includes(persistedStatus)),
  };
}

function hydrateCanonical(raw: any): CanonicalJournal {
  const classifications = asRecords(raw?.classifications);
  const verified = classifications.filter((item: any) => item.verificationStatus === "verified" || item.verificationStatus === "owner_verified");
  const classification = (sourceType: JournalDatasetSource) => verified.find((item: any) => item.sourceType === sourceType);
  const wos = classification("web_of_science");
  const identifiers = [...new Set((Array.isArray(raw?.additionalIdentifiers) ? raw.additionalIdentifiers : Array.isArray(raw?.issns) ? raw.issns : []).map(normalizeJournalIdentifier).filter(Boolean))] as string[];
  return {
    ...raw,
    id: raw.id,
    journalTitle: raw.journalTitle || raw.title || "Unknown journal",
    normalizedTitle: raw.normalizedTitle || raw.titleKey || normalizeJournalTitle(raw.title),
    alternativeTitles: raw.alternativeTitles || [],
    issn: raw.issn,
    eissn: raw.eissn,
    additionalIdentifiers: identifiers,
    publisher: raw.publisher,
    sjrClassification: raw.sjrClassification || asQuartile(classification("sjr")?.quartile),
    wosCoverage: raw.wosCoverage ?? Boolean(wos),
    wosIndexes: raw.wosIndexes || asWosIndexes(wos?.indexes),
    abdcRank: raw.abdcRank || asAbdc(classification("abdc")?.abdcRank),
    absGrade: raw.absGrade || classification("abs")?.absGrade,
    sourceEditionIds: raw.sourceEditionIds || [...new Set(verified.map((item: any) => item.editionId).filter(Boolean))],
    verificationStatus: raw.verificationStatus || (verified.length ? "verified" : "unresolved"),
    updatedAt: raw.updatedAt || new Date(0).toISOString(),
    title: raw.title || raw.journalTitle,
    titleKey: raw.titleKey || raw.normalizedTitle,
    issns: Array.isArray(raw.issns) ? raw.issns : identifiers,
    classifications,
  };
}

export async function listCanonicalJournals() {
  return (await getAll<any>("journal_registry")).filter(item => item && typeof item === "object").map(hydrateCanonical);
}

interface PublicationQualityLookup {
  byId: Map<string, CanonicalJournal>;
  byRecordId: Map<string, CanonicalJournal>;
  byIdentifier: Map<string, CanonicalJournal>;
  byTitle: Map<string, CanonicalJournal>;
  sjrByCanonical: Map<string, Array<Record<string, unknown>>>;
  verifiedMatches: Map<string | number, any[]>;
}

let lookupCache: { revision: string; promise: Promise<PublicationQualityLookup> } | undefined;
let resolutionCache = new WeakMap<any[], Map<string, Promise<Map<string | number, PublicationQualityResolution>>>>();

function currentQualityRevision() {
  if (typeof window === "undefined") return "server";
  return localStorage.getItem(JOURNAL_QUALITY_REVISION_STORAGE_KEY) || "unversioned";
}

export function invalidatePublicationQualityCache() {
  lookupCache = undefined;
  resolutionCache = new WeakMap();
}

const addGrouped = <T>(map: Map<string, T[]>, key: unknown, item: T) => {
  const normalizedKey = String(key ?? "");
  if (!normalizedKey) return;
  const group = map.get(normalizedKey);
  if (group) group.push(item);
  else map.set(normalizedKey, [item]);
};

async function loadPublicationQualityLookup(): Promise<PublicationQualityLookup> {
  const revision = currentQualityRevision();
  if (lookupCache?.revision === revision) return lookupCache.promise;

  const promise = (async () => {
  const [rawRegistry, matches, wosEvents, wosAudits, editions, records] = await Promise.all([
    getAll<any>("journal_registry"), getAll<any>("publication_journal_matches"), getAll<any>("wos_coverage_events"), getAll<any>("wos_verification_audits"),
    getAll<any>("journal_dataset_editions"), getAllByIndex<any>("journal_dataset_records", "sourceType", "sjr"),
  ]);
  const registry = rawRegistry.filter(item => item && typeof item === "object").map(hydrateCanonical);
  const editionById = new Map(editions.map(edition => [edition.id, edition]));
  const latestActiveSjrYear = Math.max(0, ...editions.filter(edition => edition.sourceType === "sjr" && edition.status === "active").map(edition => Number(edition.editionYear) || 0));
  const sjrRecordsByIdentifier = new Map<string, any[]>();
  const sjrRecordsByTitle = new Map<string, any[]>();
  records.forEach(record => {
    const identifiers = [...new Set((Array.isArray(record.issns) ? record.issns : [record.issn, record.eissn]).map(normalizeJournalIdentifier).filter(Boolean))];
    identifiers.forEach(identifier => addGrouped(sjrRecordsByIdentifier, identifier, record));
    const titleKey = record.titleKey || normalizeJournalTitle(record.title);
    if (titleKey) addGrouped(sjrRecordsByTitle, titleKey, record);
  });
  const sjrByCanonical = new Map<string, Array<Record<string, unknown>>>();
  registry.forEach(journal => {
    const identifiers = new Set(journal.issns.map(normalizeJournalIdentifier).filter(Boolean));
    const candidates = identifiers.size
      ? [...identifiers].flatMap(identifier => sjrRecordsByIdentifier.get(identifier) || [])
      : sjrRecordsByTitle.get(journal.titleKey) || [];
    const sjrRecords = [...new Map(candidates.map(record => [record.id, record])).values()];
    const classifications: Array<Record<string, any>> = sjrRecords.map(record => {
      const edition = editionById.get(record.editionId) as any;
      return { sourceType: "sjr", editionId: record.editionId, editionYear: edition?.editionYear, recordId: record.id, quartile: record.quartile, verificationStatus: "verified", matchMethod: identifiers.size ? "exact_identifier" : "canonical_title", isCurrentEdition: edition?.status === "active" && edition?.editionYear === latestActiveSjrYear };
    });
    if (!classifications.length) classifications.push(...journal.classifications.filter(item => item.sourceType === "sjr").map(item => { const edition = editionById.get(String(item.editionId)) as any; return { ...item, editionYear: edition?.editionYear, isCurrentEdition: edition?.status === "active" && edition?.editionYear === latestActiveSjrYear }; }));
    sjrByCanonical.set(journal.id, classifications);
  });
  const wosEventsByCanonical = new Map<string, any[]>();
  const wosAuditsByCanonical = new Map<string, any[]>();
  wosEvents.forEach(event => addGrouped(wosEventsByCanonical, event.canonicalJournalId, event));
  wosAudits.forEach(audit => addGrouped(wosAuditsByCanonical, audit.canonicalJournalId, audit));
  registry.forEach(journal => {
    const activeIndexes = new Set<WosIndex>(journal.wosIndexes);
    const journalEvents = wosEventsByCanonical.get(journal.id) || [];
    journalEvents.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt))).forEach(event => {
      asWosIndexes(event.indexes).forEach(index => event.changeType === "accepted" ? activeIndexes.add(index) : activeIndexes.delete(index));
    });
    const audit = (wosAuditsByCanonical.get(journal.id) || []).filter(item => item.status === "current").sort((a, b) => String(b.verifiedAt).localeCompare(String(a.verifiedAt)))[0];
    asWosIndexes(audit?.indexes).forEach(index => activeIndexes.add(index));
    journal.wosIndexes = [...activeIndexes];
    journal.wosCoverage = journal.wosCoverage || journalEvents.length > 0;
  });
  const byId = new Map(registry.map(journal => [journal.id, journal]));
  const byRecordId = new Map<string, CanonicalJournal>();
  const identifierCandidates = new Map<string, CanonicalJournal[]>();
  const titleCandidates = new Map<string, CanonicalJournal[]>();
  registry.forEach(journal => {
    const identifiers = [journal.issn, journal.eissn, ...journal.additionalIdentifiers, ...journal.issns]
      .map(normalizeJournalIdentifier).filter(Boolean);
    identifiers.forEach(identifier => addGrouped(identifierCandidates, identifier, journal));
    [journal.journalTitle, journal.title, journal.normalizedTitle, journal.titleKey, ...journal.alternativeTitles]
      .map(normalizeJournalTitle).filter(Boolean).forEach(title => addGrouped(titleCandidates, title, journal));
  });
  const byIdentifier = new Map([...identifierCandidates].filter(([, candidates]) => new Set(candidates.map(item => item.id)).size === 1).map(([key, candidates]) => [key, candidates[0]]));
  const byTitle = new Map([...titleCandidates].filter(([, candidates]) => new Set(candidates.map(item => item.id)).size === 1).map(([key, candidates]) => [key, candidates[0]]));
  registry.forEach(journal => journal.classifications.forEach(item => item.recordId && byRecordId.set(String(item.recordId), journal)));
  const verifiedMatches = new Map<string | number, any[]>();
  matches.filter(match => match.verificationStatus === "verified" || match.verificationStatus === "owner_verified").forEach(match => {
    verifiedMatches.set(match.publicationId, [...(verifiedMatches.get(match.publicationId) || []), match]);
  });
  return { byId, byRecordId, byIdentifier, byTitle, sjrByCanonical, verifiedMatches };
  })();

  lookupCache = { revision, promise };
  promise.catch(() => { if (lookupCache?.promise === promise) lookupCache = undefined; });
  return promise;
}

export async function resolvePublicationQuality(publications: any[], options: PublicationQualityResolverOptions = {}) {
  const safePublications = Array.isArray(publications) ? publications : [];
  const policy = options.primaryQuartile || "publication_year_with_current_fallback";
  const revision = currentQualityRevision();
  const cacheKey = `${revision}:${policy}`;
  const cachedByPolicy = resolutionCache.get(safePublications);
  const cached = cachedByPolicy?.get(cacheKey);
  if (cached) return cached;

  const promise = (async () => {
  const { byId, byRecordId, byIdentifier, byTitle, sjrByCanonical, verifiedMatches } = await loadPublicationQualityLookup();
  const resolutions = new Map<string | number, PublicationQualityResolution>();
  safePublications.forEach(publication => {
    const match = (verifiedMatches.get(publication.id) || [])[0];
    const identifiers = [publication.issn, publication.eissn, ...(Array.isArray(publication.issns) ? publication.issns : [])]
      .map(normalizeJournalIdentifier).filter(Boolean);
    const identifierMatches = [...new Set(identifiers.map(identifier => byIdentifier.get(identifier)).filter(Boolean))];
    const canonicalSourceId = String(publication.canonicalJournalId || publication.canonicalSourceId || publication.journalSourceId || "");
    const journalTitle = normalizeJournalTitle(publication.journal || publication.sourceTitle || "");
    const canonical = byId.get(canonicalSourceId) || byId.get(match?.canonicalJournalId) || byRecordId.get(match?.recordId)
      || (identifierMatches.length === 1 ? identifierMatches[0] : undefined)
      || (journalTitle ? byTitle.get(journalTitle) : undefined);
    resolutions.set(publication.id, resolvePublicationQualityBadges(publication, canonical, { ...options, sjrClassifications: canonical ? sjrByCanonical.get(canonical.id) : [] }));
  });
  return resolutions;
  })();

  const byPolicy = cachedByPolicy || new Map<string, Promise<Map<string | number, PublicationQualityResolution>>>();
  byPolicy.set(cacheKey, promise);
  if (!cachedByPolicy) resolutionCache.set(safePublications, byPolicy);
  promise.catch(() => { if (byPolicy.get(cacheKey) === promise) byPolicy.delete(cacheKey); });
  return promise;
}

export async function getJournalMatchReviewData(publications: any[]) {
  const [reviews, records, editions, registry] = await Promise.all([
    getAll<any>("journal_match_reviews"), getAll<any>("journal_dataset_records"),
    getAll<JournalDatasetEdition>("journal_dataset_editions"), getAll<any>("journal_registry"),
  ]);
  const publicationById = new Map(publications.map(item => [item.id, item]));
  const recordById = new Map(records.map(item => [item.id, item]));
  const editionById = new Map(editions.map(item => [item.id, item]));
  const canonicalByRecord = new Map<string, any>();
  registry.forEach(item => (item.classifications || []).forEach((entry: any) => entry.recordId && canonicalByRecord.set(entry.recordId, item)));
  return reviews.map(review => ({ ...review, publication: publicationById.get(review.publicationId), record: recordById.get(review.recordId), edition: editionById.get(review.editionId), canonicalJournal: canonicalByRecord.get(review.recordId) }));
}

async function putMany(storeName: string, records: any[]) {
  const db = await initDB(); const tx = db.transaction(storeName, "readwrite");
  records.forEach(record => tx.objectStore(storeName).put(record));
  await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); });
}

export async function reviewJournalMatch(review: any, action: "approve" | "reject" | "defer", publications: any[], reviewedBy: string) {
  const now = new Date().toISOString();
  if (action !== "approve") {
    await putMany("journal_match_reviews", [{ ...review, reviewStatus: action === "reject" ? "rejected" : "deferred", reviewedAt: now, reviewedBy }]);
    notifyJournalQualityChanged(`journal-match-${action}`);
    return { canonicalJournalId: undefined, publicationIds: [] as Array<string | number> };
  }
  const canonicalJournalId = review.canonicalJournal?.id || review.canonicalJournalId;
  if (!canonicalJournalId) throw new Error("The candidate is not connected to a canonical journal and cannot be approved.");
  const candidateIdentifiers = new Set((review.canonicalJournal?.issns || review.record?.issns || []).map(normalizeJournalIdentifier).filter(Boolean));
  const candidateTitle = normalizeJournalTitle(review.record?.title || review.canonicalJournal?.title);
  const linked = publications.filter(publication => {
    const identifiers = [publication.issn, publication.eissn, publication.printIssn, publication.onlineIssn].map(normalizeJournalIdentifier).filter(Boolean);
    return identifiers.some(identifier => candidateIdentifiers.has(identifier)) || normalizeJournalTitle(publication.journal || publication.sourceTitle) === candidateTitle;
  });
  const publicationIds = [...new Set([review.publicationId, ...linked.map(item => item.id)])];
  const matches = publicationIds.map(publicationId => ({ ...review, id: `${publicationId}:${review.sourceType}:${review.editionId}:owner-approved`, publicationId, canonicalJournalId, verificationStatus: "owner_verified", matchingMethod: "owner_approved_title", matchedAt: now, reviewedAt: now, reviewedBy }));
  await putMany("publication_journal_matches", matches);
  await putMany("journal_match_reviews", [{ ...review, canonicalJournalId, reviewStatus: "approved", reviewedAt: now, reviewedBy, approvedPublicationIds: publicationIds }]);
  notifyJournalQualityChanged("journal-match-approved");
  return { canonicalJournalId, publicationIds };
}
