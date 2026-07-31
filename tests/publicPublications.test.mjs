import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile(new URL("../src/lib/publicPublicationSelectors.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const selectors = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);

const published = (id, overrides = {}) => ({
  id,
  title: `Publication ${id}`,
  status: "Published",
  showOnHomepage: true,
  visibility: "Public",
  publicationSequenceNumber: id,
  ...overrides,
});

test("admin total can be 25 while the shared public selector returns 24 for one draft", () => {
  const publications = Array.from({ length: 25 }, (_, index) => published(index + 1));
  publications[12] = published(13, { status: "Draft" });
  const visible = selectors.getPubliclyVisiblePublications(publications);
  assert.equal(publications.length, 25);
  assert.equal(visible.length, 24);
  assert.equal(visible.some(item => item.status === "Draft"), false);
  assert.deepEqual(visible.slice(11, 14).map(item => item.publicationSequenceNumber), [12, 14, 15]);
});

test("hidden, private, deleted and blocked publications are excluded without changing stable numbers", () => {
  const publications = [
    published(1),
    published(2, { showOnHomepage: false }),
    published(3, { visibility: "Private" }),
    published(4, { deletedAt: "2026-01-01T00:00:00.000Z" }),
    published(5, { authorOwnershipStatus: "blocked" }),
    published(6),
  ];
  assert.deepEqual(selectors.getPubliclyVisiblePublications(publications).map(item => item.publicationSequenceNumber), [1, 6]);
});

test("quality summary counts all quartiles, Scopus unranked and others without double counting", () => {
  const publications = Array.from({ length: 8 }, (_, index) => published(index + 1));
  const resolutions = new Map([
    [1, { scopus: true, quartile: "Q1" }],
    [2, { scopus: true, quartile: "Q2" }],
    [3, { scopus: true, quartile: "Q3" }],
    [4, { scopus: true, quartile: "Q4" }],
    [5, { scopus: true }],
    [6, { scopus: false, quartile: "Q1", quartileVerified: false }],
    [7, { scopus: false }],
    [8, { scopus: false }],
  ]);
  const summary = selectors.derivePublicPublicationQualitySummary(publications, resolutions);
  assert.deepEqual(summary, {
    totalPublications: 8,
    q1Count: 1,
    q2Count: 1,
    q3Count: 1,
    q4Count: 1,
    scopusIndexedCount: 5,
    sjrRankedCount: 4,
    scopusUnrankedCount: 1,
    noSjrQuartileCount: 4,
  });
  const percentageTotal = [summary.q1Count, summary.q2Count, summary.q3Count, summary.q4Count, summary.noSjrQuartileCount]
    .reduce((sum, count) => sum + count / summary.totalPublications * 100, 0);
  assert.ok(Math.abs(percentageTotal - 100) < 0.0001);
});

test("manual quartiles are not counted as verified SJR bar segments", () => {
  const publications = [published(1), published(2)];
  const summary = selectors.derivePublicPublicationQualitySummary(publications, new Map([
    [1, { scopus: true, quartile: "Q1", quartileVerified: true }],
    [2, { scopus: true, quartile: "Q2", quartileVerified: false }],
  ]));
  assert.equal(summary.q1Count, 1);
  assert.equal(summary.q2Count, 0);
  assert.equal(summary.scopusUnrankedCount, 1);
  assert.equal(summary.noSjrQuartileCount, 1);
});

test("Scopus unranked is zero when every verified Scopus publication has an SJR quartile", () => {
  const publications = [published(1), published(2), published(3)];
  const summary = selectors.derivePublicPublicationQualitySummary(publications, new Map([
    [1, { scopus: true, quartile: "Q1" }],
    [2, { scopus: true, quartile: "Q4" }],
    [3, { scopus: false }],
  ]));
  assert.equal(summary.scopusUnrankedCount, 0);
  assert.equal(summary.sjrRankedCount + summary.noSjrQuartileCount, summary.totalPublications);
});

test("collection diagnostics report duplicate and missing IDs without deleting records", () => {
  const publications = [published("same"), published("same"), published(null)];
  const visible = selectors.getPubliclyVisiblePublications(publications);
  const summary = selectors.derivePublicPublicationQualitySummary(visible, new Map());
  const diagnostics = selectors.getPublicationCollectionDiagnostics(publications, visible, visible, summary);
  assert.deepEqual(diagnostics.duplicateIds, ["same"]);
  assert.equal(diagnostics.missingIdCount, 1);
  assert.equal(publications.length, 3);
});

test("legacy string keywords are normalized without mutating the publication record", () => {
  const publication = published(25, { keywords: "Working capital; COVID-19, Financial crisis" });
  assert.deepEqual(selectors.normalizePublicPublicationKeywords(publication.keywords), ["Working capital", "COVID-19", "Financial crisis"]);
  assert.equal(publication.keywords, "Working capital; COVID-19, Financial crisis");
});

test("public selector safely handles undefined collections and skips malformed records without IDs", () => {
  assert.deepEqual(selectors.getPubliclyVisiblePublications(undefined), []);
  assert.deepEqual(selectors.getPubliclyVisiblePublications([{ title: "No ID", status: "Published" }]), []);
});

test("public page has one uncapped card map, stable ID keys, no results row and an unfiltered quality bar", async () => {
  const [page, frame, app, bar, design] = await Promise.all([
    readFile(new URL("../src/pages/public/PublicPublications.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/components/publications/PublicationCardFrame.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/App.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/components/publications/PublicationQualityBar.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/lib/platformDesignSettings.ts", import.meta.url), "utf8"),
  ]);
  assert.match(page, /getPubliclyVisiblePublications\(allPublications\)/);
  assert.match(page, /sortedFiltered\.map\(\(pub, i\) =>/);
  assert.match(page, /key=\{pub\.id\}/);
  assert.doesNotMatch(page, /\{filtered\.length\} results/);
  assert.doesNotMatch(page, /sortedFiltered\.slice|publiclyVisiblePublications\.slice|pageSize|visibleItems/);
  assert.match(page, /glass-card mb-5 flex flex-col/);
  assert.match(page, /No publications match the selected filters\./);
  assert.match(page, /Clear Filters/);
  assert.match(page, /scopusUnrankedCount > 0/);
  assert.match(page, /<PublicationQualityBar summary=\{qualitySummary\}/);
  assert.match(page, /showSequenceNumber=\{false\}/);
  assert.match(frame, /if \(!showSequenceNumber\) return <article/);
  assert.match(frame, /min-w-0 w-full/);
  assert.match(page, /publicationDesign\.pageText\.sjrNote/);
  assert.match(design, /\*Quartiles use the publication-year SJR edition; clearly labelled Current values are fallbacks when that edition is unavailable\./);
  assert.match(page, /All Quartiles/);
  assert.match(page, /SelectTrigger className="w-full sm:w-40"/);
  assert.match(page, /No SJR Quartile/);
  assert.doesNotMatch(page, /\{qVal\} \(SJR\)/);
  assert.match(bar, /animationDuration/);
  assert.match(bar, /motion-reduce:transition-none/);
  assert.match(bar, /useEffect\(\(\) =>/);
  assert.match(bar, /style=\{\{ width: `\$\{segment\.percentage\}%`/);
  assert.doesNotMatch(bar, /rounded-sm[\s\S]*segment\.label/);
  assert.match(frame, /hidden w-11[\s\S]+sm:flex/);
  assert.match(frame, /sm:hidden/);
  assert.match(app, /<main className="flex-1"><PublicRouteErrorBoundary routeName="public application layout">\{children\}<\/PublicRouteErrorBoundary><\/main>[\s\S]*<PublicFooter \/>/);
  assert.match(app, /<PublicRouteErrorBoundary routeName="Publications"><PublicPublications \/><\/PublicRouteErrorBoundary>/);
  assert.match(page, /diagnosticsEnabled[\s\S]*diagnostics.*=== "1"/);
  assert.doesNotMatch(page, /pub\.keywords\.slice/);
});
