import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile(new URL("../src/lib/localDataMigration.ts", import.meta.url), "utf8");
const compilerOptions = { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 };
const visibilityStub = `data:text/javascript;base64,${Buffer.from('export const normalizeVisibility=(v,f)=>["public","network","private"].includes(v)?v:f;').toString("base64")}`;
const publicStub = `data:text/javascript;base64,${Buffer.from('export const validatePublicSlug=v=>({valid:/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v),normalized:v,reason:"invalid slug"});').toString("base64")}`;
const supabaseStub = `data:text/javascript;base64,${Buffer.from('export const repositoryMode="local-development"; export const getSupabaseClient=()=>null;').toString("base64")}`;
const compiled = ts.transpileModule(source, { compilerOptions }).outputText
  .replace('from "@/lib/scholarVisibility"', `from "${visibilityStub}"`)
  .replace('from "@/lib/publicScholarRepository"', `from "${publicStub}"`)
  .replace('from "@/lib/supabaseClient"', `from "${supabaseStub}"`);
const migration = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);

class MemoryStorage {
  values = new Map();
  get length() { return this.values.size; }
  key(index) { return [...this.values.keys()][index] ?? null; }
  getItem(key) { return this.values.get(key) ?? null; }
  setItem(key, value) { this.values.set(key, String(value)); }
}

test("migration preview inventories records, preserves visibility and never deletes local data", async () => {
  const storage = new MemoryStorage();
  storage.setItem("scholar_profile", JSON.stringify({ fullName: "Dr. Muhammad Ahmad" }));
  storage.setItem("scholarivo_active_public_identity_v1", JSON.stringify({ publicSlug: "muhammad-ahmad", visibility: { publicEnabled: true } }));
  storage.setItem("publications_list", JSON.stringify([{ id: "pub-1", visibility: "network" }]));
  storage.setItem("projects_list", JSON.stringify([{ id: "project-1", visibility: "private" }]));
  storage.setItem("research_metrics", JSON.stringify({ hIndex: 12 }));
  const preview = await migration.previewBrowserMigration(storage);
  assert.equal(preview.publicSlug, "muhammad-ahmad");
  assert.equal(preview.localDataWillBeDeleted, false);
  assert.equal(preview.inventory.find(row => row.recordType === "Publications").count, 1);
  assert.equal(preview.inventory.find(row => row.recordType === "Projects").visibilityPreserved, true);
  assert.equal(preview.sourceChecksum.length, 64);
  assert.deepEqual(preview.conflicts, []);
  assert.ok(storage.getItem("publications_list"));
});

test("migration implementation requires checksum confirmation and explicit conflict decisions", async () => {
  const page = await readFile(new URL("../src/pages/owner/OwnerBrowserMigration.tsx", import.meta.url), "utf8");
  assert.match(source, /currentChecksum !== preview\.sourceChecksum/);
  assert.match(source, /preview\.conflicts\.filter/);
  assert.match(source, /keep-server/);
  assert.match(source, /use-local/);
  assert.match(source, /resolutions\.network === "merge"/);
  assert.match(source, /status: "completed"/);
  assert.match(source, /Browser-local data was preserved unchanged/);
  assert.match(page, /MIGRATE PRESERVE LOCAL/);
  assert.match(page, /Owner conflict decisions/);
  assert.match(page, /preview\.conflicts\.some/);
});
