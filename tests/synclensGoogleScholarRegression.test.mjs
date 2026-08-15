import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import vm from "node:vm";

const read = path => fs.readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const currentContent = read("extension/scholarivo-synclens/content.js");
const backupContent = read("extension/scholarivo-synclens_BACKUP_20260710_234647/content.js");
const popup = read("extension/scholarivo-synclens/popup.js");
const receiver = read("extension/scholarivo-synclens/app_receiver.js");
const citationSync = read("src/pages/admin/AdminCitationSync.tsx");
const submitFunction = read("supabase/functions/scholarsync-submit/index.ts");
const migration = read("supabase/migrations/202608080002_fix_network_and_scholarsync.sql");

const googleExtractor = source => source.slice(0, source.indexOf("const isGoogleScholar"));

function textCell(textContent) { return { textContent }; }

function publicationRow(index, citations) {
  const title = `Scholar A publication ${index + 1}`;
  return {
    querySelector(selector) {
      if (selector === "a.gsc_a_at") return {
        textContent: title,
        getAttribute: name => name === "href" ? `/citations?view_op=view_citation&citation_for_view=Scholar-A:${index}` : null,
      };
      if (selector.includes("gsc_a_c")) return textCell(citations ? `Cited by ${citations}` : "");
      if (selector === "td.gsc_a_y") return textCell(String(2026 - index));
      return null;
    },
    querySelectorAll(selector) {
      if (selector === ".gs_gray") return [
        textCell("Scholar A, Coauthor"),
        textCell(`Journal of Finance ${index + 1} (1), 1-10, ${2026 - index}`),
      ];
      return [];
    },
  };
}

function extractScholarAFixture() {
  const citationCounts = [50, 30, 20, 15, 10, 8, 6, 5, 4, 3, 2, 1, 0, 0, 0];
  const publicationRows = citationCounts.map((citations, index) => publicationRow(index, citations));
  const metricRows = [
    ["Citations", "154", "100"],
    ["h-index", "4", "3"],
    ["i10-index", "3", "2"],
  ].map(values => ({ querySelectorAll: () => values.map(textCell) }));
  const metricTable = {
    textContent: "Citations h-index i10-index",
    querySelectorAll(selector) {
      if (selector.includes("gsc_rsb_sth")) return [textCell("All"), textCell("Since 2021")];
      if (selector.includes("gsc_rsb_tr")) return metricRows;
      return [];
    },
  };
  const document = {
    querySelectorAll(selector) {
      if (selector === "tr.gsc_a_tr") return publicationRows;
      if (selector.includes("#gsc_rsb_st")) return [metricTable];
      return [];
    },
    getElementById: id => id === "gsc_prf_in" ? textCell("Scholar A") : null,
  };
  const sandbox = { document, console, globalThis: {} };
  vm.runInNewContext(`${googleExtractor(currentContent)};
    globalThis.result = { profile: getProfileMetrics(), publications: getPublications() };`, sandbox);
  return sandbox.globalThis.result;
}

test("current extension retains the backup's known-good Google Scholar DOM extractor", () => {
  assert.equal(googleExtractor(currentContent), googleExtractor(backupContent));
});

test("Google Scholar fixture extracts Scholar A's complete publication preview and profile metrics", () => {
  const result = extractScholarAFixture();
  assert.equal(result.publications.length, 15);
  assert.equal(result.publications.reduce((sum, publication) => sum + publication.googleScholarCitations, 0), 154);
  assert.equal(result.profile.totalCitations, 154);
  assert.equal(result.profile.hIndex, 4);
  assert.equal(result.profile.i10Index, 3);
  assert.equal(result.publications[0].title, "Scholar A publication 1");
  assert.equal(result.publications[0].year, "2026");
  assert.equal(result.publications[0].googleScholarCitations, 50);
  assert.ok(result.publications.every(publication => publication.title && publication.year));
});

test("Google Scholar preview does not reference a Scopus-only block-scoped diagnostic", () => {
  const declaration = popup.indexOf("let profileMetricsReliable = true");
  const scopusBranch = popup.indexOf("if (isScopusData)", declaration);
  const diagnostics = popup.indexOf("// Diagnostic details population", scopusBranch);
  assert.ok(declaration > 0 && declaration < scopusBranch && scopusBranch < diagnostics);
  assert.match(popup, /profileMetricsReliable = Boolean\(/);
  assert.doesNotMatch(popup, /const profileMetricsReliable = !!\(/);
  assert.match(popup, /previewItems\.forEach[\s\S]*pub\.title[\s\S]*pub\.year[\s\S]*googleScholarCitations/);
});

test("current receiver starts after an already-fired load and retries only the secure session handshake", () => {
  assert.match(receiver, /document\.readyState === "complete"/);
  assert.match(receiver, /SCHOLARIVO_SYNCLENS_SESSION_REQUEST/);
  assert.match(receiver, /SCHOLARIVO_SYNCLENS_SESSION_READY/);
  assert.match(receiver, /attempts >= 5/);
  assert.doesNotMatch(receiver, /window\.localStorage|sessionStorage/);
  assert.doesNotMatch(receiver, /access_token|service_role|authorization/i);
});

test("secure submission persists the authenticated canonical scholar metrics and last-sync timestamp", () => {
  assert.match(citationSync, /createScholarSyncSession/);
  assert.match(citationSync, /submitScholarSyncPayload/);
  assert.match(submitFunction, /eq\("auth_user_id", user\.id\)/);
  assert.match(submitFunction, /p_scholar_id: profile\.id/);
  assert.match(submitFunction, /p_citation_count: citations[\s\S]*p_h_index: hIndex[\s\S]*p_i10_index: i10Index/);
  assert.match(migration, /google_scholar_last_synced_at = excluded\.google_scholar_last_synced_at/);
  assert.match(migration, /status = 'consumed'/);
});
