import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile(new URL("../src/lib/scholarVisibility.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const visibility = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);

const scholarA = { id: "scholar-a", userId: "user-a", status: "active" };
const scholarB = { id: "scholar-b", userId: "user-b", status: "active" };
const userA = { id: "user-a", role: "scholar" };
const userB = { id: "user-b", role: "scholar" };

test("one central visibility matrix permits exactly Public, Network and owner audiences", () => {
  assert.equal(visibility.canAudienceView("public", "publicVisitor"), true);
  assert.equal(visibility.canAudienceView("public", "networkScholar"), true);
  assert.equal(visibility.canAudienceView("public", "owner"), true);
  assert.equal(visibility.canAudienceView("network", "publicVisitor"), false);
  assert.equal(visibility.canAudienceView("network", "networkScholar"), true);
  assert.equal(visibility.canAudienceView("network", "owner"), true);
  assert.equal(visibility.canAudienceView("private", "publicVisitor"), false);
  assert.equal(visibility.canAudienceView("private", "networkScholar"), false);
  assert.equal(visibility.canAudienceView("private", "owner"), true);
  assert.equal(visibility.canAudienceView("unexpected", "publicVisitor"), false);
});

test("audience resolution uses authenticated active scholar ownership, never entry route", () => {
  assert.equal(visibility.resolveScholarAudience({ authenticated: false, user: userB, viewedScholar: scholarA, activeScholar: scholarB }), "publicVisitor");
  assert.equal(visibility.resolveScholarAudience({ authenticated: true, user: userB, viewedScholar: scholarA, activeScholar: scholarB }), "networkScholar");
  assert.equal(visibility.resolveScholarAudience({ authenticated: true, user: userA, viewedScholar: scholarA, activeScholar: scholarA }), "owner");
  assert.equal(visibility.resolveScholarAudience({ authenticated: true, user: userB, viewedScholar: scholarA, activeScholar: { ...scholarB, status: "suspended" } }), "publicVisitor");
  assert.equal(visibility.resolveScholarAudience({ authenticated: true, user: userB, viewedScholar: scholarA }), "publicVisitor");
});

test("the explicit local development scholar association satisfies central Network membership", () => {
  const user = { id: "local_owner_muhammad_ahmad", role: "platform_owner" };
  const activeScholar = { id: "local_owner_profile", userId: "local_owner_muhammad_ahmad", status: "active" };
  assert.equal(visibility.isScholarNetworkMember(true, user, activeScholar), true);
  assert.equal(visibility.isScholarNetworkMember(false, user, activeScholar), false);
  assert.equal(visibility.isScholarNetworkMember(true, user, { ...activeScholar, status: "suspended" }), false);
});

test("page and item visibility use the more restrictive nested permission", () => {
  assert.equal(visibility.canViewItem("public", "network", "publicVisitor"), false);
  assert.equal(visibility.canViewItem("network", "public", "publicVisitor"), false);
  assert.equal(visibility.canViewItem("network", "public", "networkScholar"), true);
  assert.equal(visibility.canViewItem("private", "public", "networkScholar"), false);
  assert.equal(visibility.canViewItem("private", "private", "owner"), true);
});

test("legacy booleans and editorial labels migrate without conflating Draft and audience", () => {
  assert.equal(visibility.migrateBooleanAudience(true), "public");
  assert.equal(visibility.migrateBooleanAudience(false), "private");
  assert.equal(visibility.resolveLegacyItemVisibility({ showPublicly: false, status: "Published" }, "public"), "private");
  assert.equal(visibility.resolveLegacyItemVisibility({ visibility: "Connected Scholars Only", status: "Published" }, "public"), "network");
  assert.equal(visibility.resolveLegacyItemVisibility({ status: "Draft" }, "private"), "private");
});

test("public route enforcement filters before context override and supports owner preview", async () => {
  const context = await readFile(new URL("../src/context/PublicScholarContext.tsx", import.meta.url), "utf8");
  const nav = await readFile(new URL("../src/components/PublicNav.tsx", import.meta.url), "utf8");
  assert.match(context, /redactBundle\(rawBundle, audience\)/);
  assert.match(context, /canViewItem\(item\?\.visibility, visibility\.pageAudience\[page\]/);
  assert.match(context, /View as Public/); assert.match(context, /View as Scholar/); assert.match(context, /View as Me/);
  assert.match(nav, /viewedScholar\.canViewPage\(page\)/);
  assert.doesNotMatch(context, /referrer/i);
});
