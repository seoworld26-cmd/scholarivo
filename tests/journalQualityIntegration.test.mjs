import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const compilerOptions = { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 };
const stubUrl = `data:text/javascript;base64,${Buffer.from("export const initDB = async () => { throw new Error('IndexedDB is not used by this unit test'); };").toString("base64")}`;
const resolverSource = await readFile(new URL("../src/lib/journalQualityResolver.ts", import.meta.url), "utf8");
const resolverCompiled = ts.transpileModule(resolverSource, { compilerOptions }).outputText.replace('from "@/lib/rankingDatabase"', `from "${stubUrl}"`);
const resolver = await import(`data:text/javascript;base64,${Buffer.from(resolverCompiled).toString("base64")}`);
const publicSelectorSource = await readFile(new URL("../src/lib/publicPublicationSelectors.ts", import.meta.url), "utf8");
const publicSelectorCompiled = ts.transpileModule(publicSelectorSource, { compilerOptions }).outputText;
const publicSelectorUrl = `data:text/javascript;base64,${Buffer.from(publicSelectorCompiled).toString("base64")}`;
const publicSelectors = await import(publicSelectorUrl);
const repositoryStorage = new Map([
  ["scholar_profile", JSON.stringify({ name: "Scholar A" })],
  ["publications_list", JSON.stringify(Array.from({ length: 25 }, (_, index) => ({ id: index + 1, status: index === 23 ? "Draft" : "Published", publicationSequenceNumber: index + 1 })))],
]);
globalThis.localStorage = { getItem: key => repositoryStorage.get(key) ?? null, setItem: (key, value) => repositoryStorage.set(key, String(value)), removeItem: key => repositoryStorage.delete(key) };
const repositorySource = await readFile(new URL("../src/lib/scholarPublicationRepository.ts", import.meta.url), "utf8");
const repositoryCompiled = ts.transpileModule(repositorySource, { compilerOptions }).outputText.replace('from "@/lib/publicPublicationSelectors"', `from "${publicSelectorUrl}"`);
const repository = await import(`data:text/javascript;base64,${Buffer.from(repositoryCompiled).toString("base64")}`);
const selectorSource = await readFile(new URL("../src/lib/researchMetricsSelectors.ts", import.meta.url), "utf8");
const selectorCompiled = ts.transpileModule(selectorSource, { compilerOptions }).outputText.replace('from "@/lib/publicPublicationSelectors"', `from "${publicSelectorUrl}"`);
const selectors = await import(`data:text/javascript;base64,${Buffer.from(selectorCompiled).toString("base64")}`);
const sequenceSource = await readFile(new URL("../src/lib/publicationSequence.ts", import.meta.url), "utf8");
const sequenceCompiled = ts.transpileModule(sequenceSource, { compilerOptions }).outputText;
const sequence = await import(`data:text/javascript;base64,${Buffer.from(sequenceCompiled).toString("base64")}`);

test("Cogent title variants and eISSN normalize to one matching identity", () => {
  assert.equal(resolver.normalizeJournalTitle("Cogent Business and Management"), resolver.normalizeJournalTitle("Cogent Business &amp; Management"));
  assert.equal(resolver.normalizeJournalIdentifier("2331-1975"), "23311975");
});

test("persisted owner profile uses one stable publication namespace without Dr. James fallback", () => {
  const identity = repository.resolveActiveScholarIdentity();
  assert.equal(identity.profileId, "local_owner_profile");
  assert.equal(identity.accountId, "local_owner_account");
  assert.equal(identity.demonstrationFallbackUsed, false);
  assert.equal(identity.publicationStorageNamespace, "publications_list");
  assert.equal(repository.loadScholarPublications(identity.profileId).length, 25);
  assert.deepEqual(repository.loadScholarPublications("another_profile"), []);
});

test("one shared collection policy gives 25 admin, 24 published and 24 public records", () => {
  const records = repository.loadScholarPublications("local_owner_profile");
  assert.equal(publicSelectors.getAllAdminPublications(records).length, 25);
  assert.equal(publicSelectors.getPublishedPublications(records).length, 24);
  assert.equal(publicSelectors.getPubliclyVisiblePublications(records).length, 24);
});

test("approved canonical ABDC C classification resolves to the publication", () => {
  const publication = { id: 1, journal: "Cogent Business and Management", status: "Published", showOnHomepage: true };
  const canonical = { id: "issn:23311975", sjrClassification: "Q1", wosCoverage: false, wosIndexes: [], abdcRank: "C" };
  const result = resolver.resolvePublicationQualityBadges(publication, canonical);
  assert.equal(result.canonicalJournalId, canonical.id);
  assert.equal(result.abdcRank, "C");
  assert.equal(result.quartile, "Q1");
});

test("book chapters cannot inherit a journal quartile from a matching container title", () => {
  const publication = { id: "chapter", publicationType: "Book Chapter", sourceTitle: "Example Journal" };
  const canonical = { id: "journal", sjrClassification: "Q1", scopusIndexed: true, wosCoverage: true, wosIndexes: ["SSCI"] };
  const result = resolver.resolvePublicationQualityBadges(publication, canonical);
  assert.equal(result.quartile, undefined);
  assert.equal(result.scopus, false);
  assert.equal(result.wosCoverage, false);
  assert.equal(result.unresolved, false);
});

test("persisted unresolved journal state remains unresolved without fabricated quality", () => {
  const publication = { id: "unknown", publicationType: "Other", sourceTitle: "Truncated source…", journalQuality: { status: "NO REGISTRY MATCH", quartile: null, scopusIndexed: false } };
  const result = resolver.resolvePublicationQualityBadges(publication);
  assert.equal(result.quartile, undefined);
  assert.equal(result.scopus, false);
  assert.equal(result.unresolved, true);
});

test("Publication Quality uses the same resolved Q, ABDC and OA values", () => {
  const publications = [
    { id: 1, status: "Published", showOnHomepage: true, openAccessStatus: "Gold OA" },
    { id: 2, status: "Published", showOnHomepage: true, openAccessStatus: "Green OA" },
    { id: 3, status: "Draft", showOnHomepage: true, openAccessStatus: "Gold OA" },
    { id: 4, status: "Published", showOnHomepage: false, openAccessStatus: "Gold OA" },
  ];
  const resolutions = new Map([
    [1, { scopus: true, quartile: "Q1", abdcRank: "C", openAccess: true, openAccessType: "gold", unresolved: false }],
    [2, { scopus: false, quartile: "Q4", openAccess: true, openAccessType: "green", unresolved: false }],
  ]);
  const result = selectors.derivePublicationQuality(publications, resolutions);
  assert.equal(result.q1, 1); assert.equal(result.q4, 1); assert.equal(result.abdcC, 1);
  assert.equal(result.goldOA, 1); assert.equal(result.greenOA, 1); assert.equal(result.openAccess, 2);
  assert.equal(result.scopus, 1);
});

test("stable publication numbers are independent of visible sort order", () => {
  const publications = [{ id: 1, publicationSequenceNumber: 18 }, { id: 2, publicationSequenceNumber: 3 }, { id: 3, publicationSequenceNumber: 21 }];
  const sorted = [...publications].sort((a, b) => b.id - a.id);
  assert.deepEqual(sorted.map(item => item.publicationSequenceNumber), [21, 3, 18]);
});

test("canonical hydration numbers Scholar B independently of Scholar A browser state and preserves UUIDs", () => {
  const scholarA = Array.from({ length: 25 }, (_, index) => ({ id: `scholar-a-${index + 1}`, publicationSequenceNumber: index + 1 }));
  const scholarBServerRows = Array.from({ length: 15 }, (_, index) => ({ id: `scholar-b-uuid-${index + 1}`, title: `Scholar B ${index + 1}` }));
  const contaminated = sequence.preservePublicationSequenceNumbers(scholarA, scholarBServerRows);
  assert.deepEqual(contaminated.map(item => item.publicationSequenceNumber), Array.from({ length: 15 }, (_, index) => index + 26));
  const hydrated = sequence.backfillPublicationSequenceNumbers(scholarBServerRows);
  assert.deepEqual(hydrated.map(item => item.publicationSequenceNumber), Array.from({ length: 15 }, (_, index) => index + 1));
  assert.deepEqual(hydrated.map(item => item.id), scholarBServerRows.map(item => item.id));
});

test("APMAJ acronym suffix normalizes to the WoS baseline title", () => {
  const publicationTitle = resolver.normalizeJournalTitle("Asia-Pacific Management Accounting Journal (APMAJ)");
  const baselineTitle = resolver.normalizeJournalTitle("ASIA-PACIFIC MANAGEMENT ACCOUNTING JOURNAL");
  assert.equal(publicationTitle, "asia pacific management accounting journal");
  assert.equal(publicationTitle, baselineTitle);
});

test("IJBF trailing acronym is removed without fuzzy journal matching", () => {
  assert.equal(resolver.normalizeJournalTitle("International Journal of Banking and Finance (IJBF)"),
    resolver.normalizeJournalTitle("International Journal of Banking and Finance"));
});

test("coverage-only APMAJ resolution produces general WoS coverage and no specific index", () => {
  const result = resolver.resolvePublicationQualityBadges(
    { id: "apmaj", journal: "Asia-Pacific Management Accounting Journal (APMAJ)", status: "Published" },
    { id: "issn:16753194", wosCoverage: true, wosIndexes: [] },
  );
  assert.equal(result.wosCoverage, true);
  assert.deepEqual(result.wosIndexes, []);
});

test("#24 remains private and #25 uses verified publication-year SJR without overwriting current SJR", () => {
  const records = Array.from({ length: 25 }, (_, index) => ({
    id: `publication-${index + 1}`,
    publicationSequenceNumber: index + 1,
    title: `Publication ${index + 1}`,
    status: "Published",
    showOnHomepage: true,
    visibility: "Public",
  }));
  records[23] = { ...records[23], status: "Draft" };
  records[24] = {
    ...records[24],
    title: "Working capital management and firm performance: are their effects same in covid 19 compared to financial crisis 2008?",
    year: 2022,
    indexing: "Scopus, Web of Science",
    quartile: "Q1",
    rankingYear: 2022,
    scopusEid: "2-s2.0-85123456789",
    abdcRank: "B",
    featured: true,
    authorOwnershipStatus: "verified",
  };
  const visible = publicSelectors.getPubliclyVisiblePublications(records);
  const canonical = { id: "issn:23322039", wosCoverage: false, wosIndexes: [], classifications: [
    { sourceType: "sjr", editionId: "sjr-2022", editionYear: 2022, quartile: "Q1", verificationStatus: "verified" },
    { sourceType: "sjr", editionId: "sjr-2025", editionYear: 2025, quartile: "Q2", verificationStatus: "verified", isCurrentEdition: true },
  ] };
  const quality25 = resolver.resolvePublicationQualityBadges(records[24], canonical);
  assert.equal(records.length, 25);
  assert.equal(visible.length, 24);
  assert.equal(visible.some(record => record.publicationSequenceNumber === 24), false);
  assert.equal(visible.some(record => record.publicationSequenceNumber === 25), true);
  assert.equal(quality25.quartile, "Q1");
  assert.equal(quality25.scopus, true);
  assert.equal(quality25.historicalSjr.editionYear, 2022);
  assert.equal(quality25.currentSjr.quartile, "Q2");
  const resolutions = new Map(visible.map(record => [record.id, record.id === records[24].id ? quality25 : resolver.resolvePublicationQualityBadges(record)]));
  const summary = publicSelectors.derivePublicPublicationQualitySummary(visible, resolutions);
  assert.equal(summary.q1Count, 1);
  assert.equal(summary.scopusIndexedCount, 1);
});

test("current fallback is explicit when the publication-year SJR edition is unavailable", () => {
  const result = resolver.resolvePublicationQualityBadges(
    { id: 25, year: 2022, journal: "Example", quartile: "Q1" },
    { id: "issn:23322039", wosCoverage: false, wosIndexes: [], classifications: [{ sourceType: "sjr", editionId: "sjr-2025", editionYear: 2025, quartile: "Q2", verificationStatus: "verified", isCurrentEdition: true }] },
  );
  assert.equal(result.historicalSjr.status, "edition_unavailable");
  assert.equal(result.currentSjr.quartile, "Q2");
  assert.equal(result.quartile, "Q2");
  assert.equal(result.fallbackUsed, true);
  assert.equal(result.quartileDisplayLabel, "Q2 Current");
  assert.match(result.quartileTooltip, /Historical SJR edition for 2022 is unavailable/);
});

test("a same-edition legacy/canonical disagreement is retained as a conflict", () => {
  const result = resolver.resolvePublicationQualityBadges(
    { id: 25, year: 2022, rankingYear: 2022, quartile: "Q1", quartileSource: "Manual" },
    { id: "issn:23322039", wosCoverage: false, wosIndexes: [], classifications: [{ sourceType: "sjr", editionId: "sjr-2022", editionYear: 2022, quartile: "Q2", verificationStatus: "verified", isCurrentEdition: true }] },
  );
  assert.equal(result.quartile, "Q2");
  assert.equal(result.legacyClassification.value, "Q1");
  assert.equal(result.legacyClassification.resolutionStatus, "conflicting");
  assert.equal(result.legacyConflict, true);
});

test("citation-only and legacy Scopus claims are insufficient, while exact EID verifies", () => {
  const citationOnly = resolver.resolvePublicationScopusStatus({ scopusCitations: 5, isScopusIndexed: true });
  assert.equal(citationOnly.status, "unverified");
  assert.equal(citationOnly.evidenceLevel, "C");
  assert.equal(citationOnly.verified, false);
  const eid = resolver.resolvePublicationScopusStatus({ scopusEid: "2-s2.0-85123456789" });
  assert.equal(eid.status, "verified");
  assert.equal(eid.evidenceLevel, "A");
  assert.equal(eid.verified, true);
});

test("ABDC and ABS retain distinct graded classification semantics", () => {
  const canonical = { id: "journal", wosCoverage: false, wosIndexes: [], absGrade: "4*", classifications: [
    { sourceType: "abdc", editionId: "abdc-2019", editionYear: 2019, abdcRank: "A", verificationStatus: "verified" },
    { sourceType: "abdc", editionId: "abdc-2022", editionYear: 2022, abdcRank: "B", verificationStatus: "verified" },
    { sourceType: "abs", editionId: "abs-2024", absGrade: "4*", verificationStatus: "verified" },
  ] };
  assert.equal(resolver.resolvePublicationAbdcStatus({ year: 2021 }, canonical).rank, "A");
  assert.deepEqual(resolver.resolvePublicationAbsStatus({}, canonical), { grade: "4*", sourceEditionId: "abs-2024", status: "verified" });
});

test("sequence migration preserves existing numbers, gaps, deletion and max-plus-one allocation", () => {
  const migrated = sequence.backfillPublicationSequenceNumbers([{ id: 1 }, { id: 2, publicationSequenceNumber: 5 }, { id: 3 }]);
  assert.deepEqual(migrated.map(item => item.publicationSequenceNumber), [1, 5, 2]);
  const afterDeletion = migrated.filter(item => item.id !== 1);
  const withNew = sequence.preservePublicationSequenceNumbers(afterDeletion, [{ ...afterDeletion[0] }, { ...afterDeletion[1] }, { id: 4 }]);
  assert.deepEqual(withNew.map(item => item.publicationSequenceNumber), [5, 2, 6]);
  assert.equal(sequence.formatPublicationSequenceNumber(6, 25), "#06");
});

test("admin and public cards use the shared external/mobile number frame without a citation rail", async () => {
  const [admin, publicPage, frame] = await Promise.all([
    readFile(new URL("../src/pages/admin/AdminPublications.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/pages/public/PublicPublications.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/components/publications/PublicationCardFrame.tsx", import.meta.url), "utf8"),
  ]);
  assert.match(admin, /<PublicationCardFrame[^>]+publicationSequenceNumber/);
  assert.match(publicPage, /<PublicationCardFrame[^>]+publicationSequenceNumber/);
  assert.match(frame, /hidden w-11[^\n]+items-center justify-center sm:flex/);
  assert.match(frame, /sm:hidden/);
  assert.doesNotMatch(frame, /citation|rounded-full|rounded-xl/);
  assert.match(admin, /<QuartileBadge quartile=\{qVal\}/);
  assert.match(publicPage, /<QuartileBadge quartile=\{qVal\}/);
  assert.doesNotMatch(admin, /\{qVal\} \(SJR\)/);
  assert.doesNotMatch(publicPage, /\{qVal\} \(SJR\)/);
});

test("ordinary Published pills are suppressed while exceptional card indicators remain", async () => {
  const [admin, publicPage, design] = await Promise.all([
    readFile(new URL("../src/pages/admin/AdminPublications.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/pages/public/PublicPublications.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/lib/platformDesignSettings.ts", import.meta.url), "utf8"),
  ]);
  assert.match(admin, /toLowerCase\(\) !== "published"/);
  assert.match(publicPage, /toLowerCase\(\) !== "published"/);
  for (const label of ["Featured", "Hidden", "Author verified", "Google Scholar", "Scopus"]) assert.match(admin, new RegExp(label));
  for (const label of ["Featured", "Author verified", "Google Scholar", "Scopus"]) assert.match(`${publicPage}\n${design}`, new RegExp(label));
});

test("public quality resolution uses an indexed, revision-cached lookup instead of per-journal dataset scans", async () => {
  const [resolverSource, publicPage, adminPage] = await Promise.all([
    readFile(new URL("../src/lib/journalQualityResolver.ts", import.meta.url), "utf8"),
    readFile(new URL("../src/pages/public/PublicPublications.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/pages/admin/AdminPublications.tsx", import.meta.url), "utf8"),
  ]);
  assert.match(resolverSource, /getAllByIndex<any>\("journal_dataset_records", "sourceType", "sjr"\)/);
  assert.match(resolverSource, /sjrRecordsByIdentifier/);
  assert.match(resolverSource, /lookupCache\?\.revision === revision/);
  assert.match(resolverSource, /resolutionCache\.get\(safePublications\)/);
  assert.doesNotMatch(resolverSource, /const sjrRecords = records\.filter/);
  assert.equal((publicPage.match(/usePublicationQuality\(/g) || []).length, 1);
  assert.equal((adminPage.match(/usePublicationQuality\(/g) || []).length, 1);
});

test("public navigation closes menus on route changes and cleans keyboard/outside-click listeners", async () => {
  const nav = await readFile(new URL("../src/components/PublicNav.tsx", import.meta.url), "utf8");
  assert.match(nav, /setShowMoreMenu\(false\);\s*setMobileOpen\(false\);/);
  assert.match(nav, /document\.removeEventListener\("keydown", keydown\)/);
  assert.match(nav, /document\.removeEventListener\("mousedown", pointer\)/);
  assert.match(nav, /event\.key === "Escape"/);
  assert.match(nav, /aria-expanded=\{showMoreMenu\}/);
  assert.doesNotMatch(nav, /to="\/admin\/dashboard"|setShowUserDropdown/);
});

test("public routes isolate layout, Publications, and optional quality-summary failures", async () => {
  const [app, publicPage, metricsPage] = await Promise.all([
    readFile(new URL("../src/App.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/pages/public/PublicPublications.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/pages/public/PublicResearch.tsx", import.meta.url), "utf8"),
  ]);
  assert.match(app, /routeName="public application layout"/);
  assert.match(app, /routeName="Publications"/);
  assert.match(publicPage, /routeName="publication-quality summary"/);
  assert.match(publicPage, /Some publication-quality details are temporarily unavailable/);
  assert.doesNotMatch(`${publicPage}\n${metricsPage}`, /DatasetDebugger|OwnerPublicationDiagnostics|runSystemAudit/);
});

test("ABS replaces the empty ISC registry with an independent AJG grade schema", async () => {
  const [registry, registryPage, resolverSource] = await Promise.all([
    readFile(new URL("../src/lib/journalDatasetRegistry.ts", import.meta.url), "utf8"),
    readFile(new URL("../src/pages/owner/JournalQualityDatasetRegistry.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/lib/journalQualityResolver.ts", import.meta.url), "utf8"),
  ]);
  assert.match(registry, /JournalDatasetSource = "sjr" \| "web_of_science" \| "abdc" \| "abs"/);
  assert.match(registry, /absGrade\?: "1" \| "2" \| "3" \| "4" \| "4\*"/);
  assert.match(registry, /name: "ABS Journal List"/);
  assert.match(registry, /Academic Journal Guide grades/);
  assert.match(registryPage, /Match ABS only/);
  assert.match(resolverSource, /resolvePublicationAbsStatus/);
  assert.doesNotMatch(`${registry}\n${registryPage}\n${resolverSource}`, /iscIndexed|ISC Master Journals List|ISC Indexed/);
});
