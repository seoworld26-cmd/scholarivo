import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const compilerOptions = { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 };
const asModuleUrl = source => `data:text/javascript;base64,${Buffer.from(ts.transpileModule(source, { compilerOptions }).outputText).toString("base64")}`;
const visibilityUrl = asModuleUrl(await readFile(new URL("../src/lib/scholarVisibility.ts", import.meta.url), "utf8"));
const publicSource = (await readFile(new URL("../src/lib/publicScholarRepository.ts", import.meta.url), "utf8")).replaceAll("@/lib/scholarVisibility", visibilityUrl);
const publicUrl = asModuleUrl(publicSource);
const publicRepository = await import(publicUrl);
const networkSource = (await readFile(new URL("../src/lib/scholarNetworkRepository.ts", import.meta.url), "utf8")).replaceAll("@/lib/publicScholarRepository", publicUrl).replaceAll("@/lib/scholarVisibility", visibilityUrl);
const network = await import(asModuleUrl(networkSource));

class MemoryStorage {
  values = new Map();
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
  setItem(key, value) { this.values.set(key, String(value)); }
}

function bundle(identity, marker) {
  return { identity, scholarProfile: { fullName: `Scholar ${marker}`, designation: marker === "B" ? "Associate Professor" : "Professor", affiliation: marker === "B" ? "University of Malaya" : "Scholarivo University", country: "Malaysia", researchAreas: marker === "B" ? ["Responsible AI", "Digital health"] : ["Responsible AI"], googleScholar: `https://scholar.google/${marker}`, orcid: marker === "B" ? "0000-0000-0000-0001" : "", scopus: marker === "B" ? "https://scopus.test/B" : "" }, researchMetrics: { hIndex: marker === "B" ? 24 : 12, i10Index: marker === "B" ? 35 : 18, totalCitations: marker === "B" ? 1200 : 400 }, citationGrowthGS: [], citationGrowthScopus: [], publications: Array.from({ length: marker === "B" ? 3 : 1 }, (_, index) => ({ id: `${marker}-${index}`, status: "Published" })), projects: [], innovations: [], teachingCourses: [], experience: [], awards: [], galleryItems: [], impactSnapshots: [], blogPosts: [], featureSettings: {}, appearanceSettings: {}, networkSettings: {}, designSettings: {} };
}

function setup() {
  const storage = new MemoryStorage();
  for (const marker of ["A", "B", "C", "D"]) {
    const base = publicRepository.createPublicScholarIdentity({ id: `scholar-${marker}`, userId: `user-${marker}`, displayName: `Scholar ${marker}`, publicSlug: `scholar-${marker.toLowerCase()}`, preserveExistingPublicAccess: true }, storage);
    const identity = { ...base, status: marker === "D" ? "suspended" : "active", visibility: { ...base.visibility, publicEnabled: true, networkVisible: marker !== "C", allowPublicSearch: marker === "A", fieldAudience: { ...base.visibility.fieldAudience, institution: "network", researchInterests: "network" } }, networkProfile: { ...base.networkProfile, primaryResearchField: marker === "B" ? "Information Systems" : "Computer Science", methodologicalExpertise: marker === "B" ? ["Machine learning"] : ["Mixed methods"], industryExpertise: marker === "B" ? ["Healthcare"] : [], collaboration: { ...base.networkProfile.collaboration, available: marker === "B", interests: marker === "B" ? ["Co-authorship", "Grant applications"] : [], summary: marker === "B" ? "Available for responsible AI research." : "", visibility: "network" } } };
    publicRepository.savePublicScholarBundle(bundle(identity, marker), storage);
  }
  return storage;
}

test("authenticated directory applies A/B/C/D eligibility, self-exclusion and safe cards", () => {
  const storage = setup();
  const result = network.queryScholarNetworkDirectory({ viewerScholarId: "scholar-A", audience: "owner" }, storage);
  assert.equal(result.access, "allowed");
  assert.deepEqual(result.items.map(item => item.scholarId), ["scholar-B"]);
  assert.equal(result.items[0].publicSlug, "scholar-b");
  assert.equal(result.items[0].publicationCount, 3);
  assert.equal("email" in result.items[0], false);
  assert.equal("userId" in result.items[0], false);
  assert.equal(result.facets.institutions.includes("University of Malaya"), true);
});

test("anonymous access returns no payload and disabled Network fails closed", () => {
  const storage = setup();
  const anonymous = network.queryScholarNetworkDirectory({ viewerScholarId: "", audience: "publicVisitor" }, storage);
  assert.equal(anonymous.access, "authentication-required"); assert.equal(anonymous.items.length, 0); assert.equal(anonymous.facets.fields.length, 0);
  network.saveScholarNetworkFlags({ networkEnabled: false }, storage);
  const disabled = network.queryScholarNetworkDirectory({ viewerScholarId: "scholar-A", audience: "owner" }, storage);
  assert.equal(disabled.access, "disabled"); assert.equal(disabled.items.length, 0);
});

test("missing Network flag defaults enabled while an explicit stored false remains disabled", () => {
  const storage = setup();
  assert.equal(network.readScholarNetworkFlags(storage).networkEnabled, true);
  network.saveScholarNetworkFlags({ networkEnabled: false }, storage);
  assert.equal(network.readScholarNetworkFlags(storage).networkEnabled, false);
  assert.equal(network.queryScholarNetworkDirectory({ viewerScholarId: "scholar-A", audience: "owner" }, storage).access, "disabled");
});

test("search, filters, sorting and transparent recommendations use only visible normalized values", () => {
  const storage = setup();
  const search = network.queryScholarNetworkDirectory({ viewerScholarId: "scholar-A", audience: "networkScholar", query: "RESPONSIBLE-ai", filters: { institution: "university of malaya", method: "machine learning", collaboration: true, scopus: true, orcid: true, minHIndex: 20, minPublications: 3 }, sort: "h-index" }, storage);
  assert.equal(search.total, 1); assert.equal(search.items[0].scholarId, "scholar-B"); assert.ok(search.items[0].recommendationScore > 0); assert.ok(search.items[0].recommendationReasons.some(reason => reason.includes("research interest")));
});

test("private research and institution fields cannot leak through search, filters, facets or recommendations", () => {
  const storage = setup(); const identity = publicRepository.readPublicScholarRegistry(storage).find(item => item.id === "scholar-B"); const original = publicRepository.readPublicScholarBundleById("scholar-B", storage);
  original.identity = { ...identity, visibility: { ...identity.visibility, fieldAudience: { ...identity.visibility.fieldAudience, institution: "private", researchInterests: "private" } } };
  publicRepository.savePublicScholarBundle(original, storage);
  const result = network.queryScholarNetworkDirectory({ viewerScholarId: "scholar-A", audience: "owner", query: "responsible ai" }, storage);
  assert.equal(result.total, 0);
  const all = network.queryScholarNetworkDirectory({ viewerScholarId: "scholar-A", audience: "owner" }, storage);
  assert.equal(all.items[0].affiliation, ""); assert.deepEqual(all.items[0].researchAreas, []); assert.deepEqual(all.items[0].researchFields, []); assert.deepEqual(all.items[0].methodologicalExpertise, []); assert.equal(all.facets.institutions.includes("University of Malaya"), false); assert.equal(all.items[0].recommendationReasons.some(reason => reason.includes("research") || reason.includes("method")), false);
});

test("recommendation opt-out removes matching score without removing an eligible directory card", () => {
  const storage = setup(); const original = publicRepository.readPublicScholarBundleById("scholar-B", storage); original.identity = { ...original.identity, networkProfile: { ...original.identity.networkProfile, allowRecommendationMatching: false } }; publicRepository.savePublicScholarBundle(original, storage);
  const result = network.queryScholarNetworkDirectory({ viewerScholarId: "scholar-A", audience: "owner" }, storage);
  assert.equal(result.total, 1); assert.equal(result.items[0].recommendationScore, 0); assert.deepEqual(result.items[0].recommendationReasons, []);
});

test("saved and recent relationships are private, stable-ID based, deduplicated and self-safe", () => {
  const storage = setup();
  assert.equal(network.setScholarSaved("scholar-A", "scholar-A", true, storage).ok, false);
  assert.equal(network.setScholarSaved("scholar-A", "scholar-B", true, storage).ok, true); network.setScholarSaved("scholar-A", "scholar-B", true, storage);
  assert.deepEqual(network.readSavedScholarIds("scholar-A", storage), ["scholar-B"]); assert.deepEqual(network.readSavedScholarIds("scholar-B", storage), []);
  const changed = publicRepository.changePublicScholarSlug(publicRepository.readPublicScholarRegistry(storage).find(item => item.id === "scholar-B"), "scholar-b-new", storage); assert.equal(changed.identity.publicSlug, "scholar-b-new");
  assert.equal(network.resolveRelationshipSummaries(network.readSavedScholarIds("scholar-A", storage), storage)[0].publicSlug, "scholar-b-new");
  network.recordRecentlyViewed("scholar-A", "scholar-B", storage); network.recordRecentlyViewed("scholar-A", "scholar-B", storage); network.recordRecentlyViewed("scholar-A", "scholar-A", storage); assert.deepEqual(network.readRecentlyViewedScholarIds("scholar-A", storage), ["scholar-B"]); network.clearRecentlyViewed("scholar-A", storage); assert.deepEqual(network.readRecentlyViewedScholarIds("scholar-A", storage), []);
});

test("feature flags bound page size and disable saved, recommendations and collaboration discovery", () => {
  const storage = setup(); network.saveScholarNetworkFlags({ savedScholarsEnabled: false, recommendationsEnabled: false, collaborationDiscoveryEnabled: false, resultsPerPage: 500 }, storage);
  const flags = network.readScholarNetworkFlags(storage); assert.equal(flags.resultsPerPage, 24); assert.equal(network.setScholarSaved("scholar-A", "scholar-B", true, storage).ok, false);
  const result = network.queryScholarNetworkDirectory({ viewerScholarId: "scholar-A", audience: "owner", filters: { collaboration: true } }, storage); assert.equal(result.total, 0);
  const all = network.queryScholarNetworkDirectory({ viewerScholarId: "scholar-A", audience: "owner" }, storage); assert.equal(all.items[0].recommendationScore, 0); assert.equal(all.items[0].collaborationAvailable, false);
});

test("source architecture keeps one canonical directory and canonical scholar profile links", async () => {
  const [app, nav, page, card] = await Promise.all([readFile(new URL("../src/App.tsx", import.meta.url), "utf8"), readFile(new URL("../src/components/PublicNav.tsx", import.meta.url), "utf8"), readFile(new URL("../src/pages/public/PublicNetwork.tsx", import.meta.url), "utf8"), readFile(new URL("../src/components/ScholarNetworkCard.tsx", import.meta.url), "utf8")]);
  assert.equal((app.match(/path="\/network"/g) || []).length, 1); assert.match(app, /path="\/:publicSlug\/network" element={<Navigate to="\/network"/); assert.match(nav, /routeFor[\s\S]*Network[\s\S]*"\/network"/); assert.match(page, /directory\.access !== "allowed"/); assert.match(card, /getCanonicalScholarPath\(scholar\.publicSlug\)/);
});
