import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile(new URL("../src/lib/publicationQualityColours.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
  .replace('import { useEffect, useState } from "react";', 'const useEffect = () => {}; const useState = value => [typeof value === "function" ? value() : value, () => {}];');
const colours = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);

const storage = new Map();
globalThis.localStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) };
globalThis.window = { dispatchEvent() {}, addEventListener() {}, removeEventListener() {} };
globalThis.CustomEvent = class { constructor(type, options) { this.type = type; this.detail = options?.detail; } };

test("Scholarivo defaults define accessible global tokens for Q1-Q4 and unranked publications", () => {
  for (const key of ["q1", "q2", "q3", "q4", "other"]) {
    const pair = colours.SCHOLARIVO_DEFAULT_PUBLICATION_QUALITY_COLOURS[key];
    assert.match(pair.background, /^#[0-9A-F]{6}$/);
    assert.match(pair.text, /^#[0-9A-F]{6}$/);
    assert.ok(colours.getContrastRatio(pair.background, pair.text) >= 4.5);
  }
});

test("saving colours preserves unrelated platform settings and survives a fresh read", () => {
  storage.set(colours.PLATFORM_SETTINGS_STORAGE_KEY, JSON.stringify({ existingPolicy: "preserve" }));
  const draft = structuredClone(colours.SCHOLARIVO_DEFAULT_PUBLICATION_QUALITY_COLOURS);
  draft.q2 = { background: "#112233", text: "#FFFFFF" };
  colours.savePublicationQualityColours(draft, "Platform Owner");
  const platform = colours.readPlatformSettings();
  assert.equal(platform.existingPolicy, "preserve");
  assert.deepEqual(colours.readPublicationQualityColours().q2, draft.q2);
  assert.equal(platform.publicationQualityColours.updatedBy, "Platform Owner");
});

test("reset restores Scholarivo defaults", () => {
  colours.resetPublicationQualityColours("Platform Owner");
  const restored = colours.readPublicationQualityColours();
  for (const key of ["q1", "q2", "q3", "q4", "other"]) assert.deepEqual(restored[key], colours.SCHOLARIVO_DEFAULT_PUBLICATION_QUALITY_COLOURS[key]);
});

test("invalid or missing stored colours fall back safely and contrast ratings identify poor combinations", () => {
  storage.set(colours.PLATFORM_SETTINGS_STORAGE_KEY, JSON.stringify({ publicationQualityColours: { q1: { background: "bad", text: "#FFFFFF" } } }));
  assert.deepEqual(colours.readPublicationQualityColours().q1, colours.SCHOLARIVO_DEFAULT_PUBLICATION_QUALITY_COLOURS.q1);
  assert.equal(colours.getContrastRating("#FFFFFF", "#FFFFFE").label, "Poor");
});

test("owner route exposes all controls, live previews and explicit low-contrast confirmation", async () => {
  const [ownerPage, app, publicPage, adminPage, badge, css] = await Promise.all([
    readFile(new URL("../src/pages/owner/OwnerPublicationQualityColours.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/App.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/pages/public/PublicPublications.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/pages/admin/AdminPublications.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/components/publications/QuartileBadge.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/index.css", import.meta.url), "utf8"),
  ]);
  assert.match(app, /settings\/publication-quality-colours/);
  for (const label of ["Background colour", "Text colour", "Save Colours", "Reset to Scholarivo Defaults", "Live preview", "Contrast warning"]) assert.match(ownerPage, new RegExp(label));
  assert.match(ownerPage, /window\.confirm/);
  assert.match(ownerPage, /PublicationQualityBar/);
  assert.match(publicPage, /<QuartileBadge quartile=\{qVal\}/);
  assert.match(adminPage, /<QuartileBadge quartile=\{qVal\}/);
  assert.match(badge, /var\(--quartile-\$\{key\}-bg\)/);
  for (const token of ["q1-bg", "q1-text", "q2-bg", "q2-text", "q3-bg", "q3-text", "q4-bg", "q4-text", "other-bg", "other-text"]) assert.match(css, new RegExp(`--quartile-${token}`));
});
