import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const compilerOptions = { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 };
const visibilitySource = await readFile(new URL("../src/lib/scholarVisibility.ts", import.meta.url), "utf8");
const visibilityCompiled = ts.transpileModule(visibilitySource, { compilerOptions }).outputText;
const visibilityUrl = `data:text/javascript;base64,${Buffer.from(visibilityCompiled).toString("base64")}`;
const repositorySource = (await readFile(new URL("../src/lib/publicScholarRepository.ts", import.meta.url), "utf8")).replace("@/lib/scholarVisibility", visibilityUrl);
const repositoryCompiled = ts.transpileModule(repositorySource, { compilerOptions }).outputText;
const repository = await import(`data:text/javascript;base64,${Buffer.from(repositoryCompiled).toString("base64")}`);

class MemoryStorage {
  values = new Map();
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
  setItem(key, value) { this.values.set(key, String(value)); }
}

const storage = new MemoryStorage();
const makeBundle = (identity, name, marker) => ({ identity, scholarProfile: { fullName: name, designation: `${marker} designation`, affiliation: `${marker} university`, country: marker, researchAreas: [`${marker} research`] }, researchMetrics: { hIndex: marker === "A" ? 10 : 20, i10Index: marker === "A" ? 12 : 24 }, citationGrowthGS: [], citationGrowthScopus: [], publications: [{ id: `${marker}-publication`, title: `${marker} publication`, status: "Published" }], projects: [{ id: `${marker}-project` }], innovations: [], teachingCourses: [], experience: [], awards: [], galleryItems: [], impactSnapshots: [], blogPosts: [], featureSettings: {}, appearanceSettings: {}, networkSettings: {}, designSettings: {} });

test("public slugs are normalized, reserved-route safe, and case-insensitively unique", () => {
  assert.equal(repository.slugifyScholarName("Dr Muhammad Ahmad"), "muhammad-ahmad");
  assert.equal(repository.slugifyScholarName("Prof Sarah Hassan"), "sarah-hassan");
  assert.equal(repository.slugifyScholarName("Dr. Sarah O'Connor"), "sarah-oconnor");
  assert.equal(repository.slugifyScholarName("Professor Sarah Binti Hassan"), "sarah-hassan");
  assert.equal(repository.slugifyScholarName("Assoc. Prof. Ahmad Khan"), "ahmad-khan");
  assert.equal(repository.slugifyScholarName("Dr Muhammad Ali Ahmad"), "muhammad-ahmad");
  assert.equal(repository.slugifyScholarName({ firstName: "Muhammad Ali", lastName: "Ahmad" }), "muhammad-ali-ahmad");
  assert.equal(repository.validatePublicSlug("Admin").valid, false);
  assert.equal(repository.validatePublicSlug("dr--ali").valid, false);
  const scholarA = repository.createPublicScholarIdentity({ id: "scholar-a-id", userId: "user-a", displayName: "Scholar A", publicSlug: "scholar-a", preserveExistingPublicAccess: true }, storage);
  repository.savePublicScholarBundle(makeBundle(scholarA, "Scholar A", "A"), storage);
  assert.equal(repository.isPublicSlugAvailable("SCHOLAR-A", "scholar-b-id", storage), false);
  assert.equal(repository.suggestAvailablePublicSlug("Scholar A", "scholar-b-id", storage), "scholar-a-2");
});

test("legacy generated title slug migrates in place and preserves records, redirect and Network URL", () => {
  const migrationStorage = new MemoryStorage();
  const identity = repository.createPublicScholarIdentity({ id: "muhammad-id", userId: "muhammad-user", displayName: "Dr Muhammad Ahmad", publicSlug: "dr-muhammad-ahmad", preserveExistingPublicAccess: true }, migrationStorage);
  const bundle = makeBundle(identity, "Dr Muhammad Ahmad", "M");
  repository.savePublicScholarBundle(bundle, migrationStorage);
  const result = repository.migrateLegacyGeneratedTitleSlug(identity, "Dr Muhammad Ahmad", migrationStorage);
  assert.equal(result.migrated, true);
  assert.equal(result.identity.id, "muhammad-id");
  assert.equal(result.identity.publicSlug, "muhammad-ahmad");
  assert.equal(repository.readPublicScholarRegistry(migrationStorage).length, 1);
  assert.equal(repository.readPublicScholarBundleById("muhammad-id", migrationStorage).publications[0].id, "M-publication");
  assert.equal(repository.resolvePublicScholarBySlug("dr-muhammad-ahmad", migrationStorage).redirectSlug, "muhammad-ahmad");
  assert.equal(JSON.parse(migrationStorage.getItem(repository.PUBLIC_SCHOLAR_SUMMARIES_KEY))[0].publicSlug, "muhammad-ahmad");
});

test("two scholar bundles resolve independently with no cross-profile records", () => {
  const scholarA = repository.readPublicScholarRegistry(storage).find(item => item.id === "scholar-a-id");
  const scholarB = repository.createPublicScholarIdentity({ id: "scholar-b-id", userId: "user-b", displayName: "Scholar B", publicSlug: "scholar-b", preserveExistingPublicAccess: true }, storage);
  repository.savePublicScholarBundle(makeBundle(scholarB, "Scholar B", "B"), storage);
  const resolvedA = repository.resolvePublicScholarBySlug("scholar-a", storage).bundle;
  const resolvedB = repository.resolvePublicScholarBySlug("SCHOLAR-B", storage).bundle;
  assert.equal(resolvedA.identity.userId, "user-a"); assert.equal(resolvedB.identity.userId, "user-b");
  assert.deepEqual(resolvedA.publications.map(item => item.id), ["A-publication"]);
  assert.deepEqual(resolvedB.publications.map(item => item.id), ["B-publication"]);
  assert.notEqual(scholarA.id, scholarB.id);
});

test("Network summaries and public search use distinct visibility switches and remain bounded", () => {
  for (const identity of repository.readPublicScholarRegistry(storage)) {
    const bundle = repository.readPublicScholarBundleById(identity.id, storage);
    bundle.identity = { ...bundle.identity, visibility: { ...bundle.identity.visibility, networkVisible: identity.id === "scholar-a-id", allowPublicSearch: true } };
    repository.savePublicScholarBundle(bundle, storage);
  }
  const result = repository.listPublicScholarSummaries({ limit: 12, audience: "networkScholar" }, storage);
  assert.equal(result.total, 1); assert.equal(result.items[0].publicSlug, "scholar-a");
  assert.equal("email" in result.items[0], false); assert.equal("userId" in result.items[0], false);
  const publicSearch = repository.listPublicScholarSummaries({ limit: 12, audience: "publicVisitor" }, storage);
  assert.equal(publicSearch.total, 2);
});

test("slug changes preserve an old-link redirect and prevent immediate reuse", () => {
  const identity = repository.readPublicScholarRegistry(storage).find(item => item.id === "scholar-a-id");
  const changed = repository.changePublicScholarSlug(identity, "scholar-a-new", storage);
  assert.equal(changed.identity.publicSlug, "scholar-a-new");
  assert.equal(repository.resolvePublicScholarBySlug("scholar-a", storage).redirectSlug, "scholar-a-new");
  assert.equal(repository.isPublicSlugAvailable("scholar-a", "unrelated-scholar", storage), false);
});

test("router declares static systems before canonical scholar websites and gates every scholar page", async () => {
  const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
  assert.ok(app.indexOf('path="/admin"') < app.indexOf('path="/:publicSlug"'));
  for (const path of ["metrics", "publications", "projects", "network", "awards", "experience", "teaching", "blog", "contact"]) assert.match(app, new RegExp(`path="/:publicSlug/${path}`));
  assert.match(app, /PublicScholarPageGate/); assert.match(app, /LegacyProfileRoute/);
});
