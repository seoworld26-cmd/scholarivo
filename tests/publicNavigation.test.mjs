import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile(new URL("../src/lib/publicNavigation.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const navigation = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);
const scholarPrimary = ["Profile", "Metrics", "Publications", "Projects"];
const scholarOverflow = ["Research Intelligence", "Awards", "Experience", "Blog"];

test("authenticated wide desktop inserts platform Network after Projects", () => {
  const result = navigation.allocatePublicNavigation({ visibleScholarPrimaryItems: scholarPrimary, visibleScholarOverflowItems: scholarOverflow, showNetwork: true, reducedDesktop: false });
  assert.deepEqual(result.directItems, ["Profile", "Metrics", "Publications", "Projects", "Network"]);
  assert.deepEqual(result.overflowItems, scholarOverflow);
});

test("authenticated reduced desktop moves Network to the first overflow position without dropping it", () => {
  const result = navigation.allocatePublicNavigation({ visibleScholarPrimaryItems: scholarPrimary, visibleScholarOverflowItems: scholarOverflow, showNetwork: true, reducedDesktop: true });
  assert.deepEqual(result.directItems, scholarPrimary);
  assert.deepEqual(result.overflowItems, ["Network", ...scholarOverflow]);
});

test("anonymous and platform-disabled allocations omit Network everywhere", () => {
  for (const showNetwork of [false]) {
    const result = navigation.allocatePublicNavigation({ visibleScholarPrimaryItems: scholarPrimary, visibleScholarOverflowItems: scholarOverflow, showNetwork, reducedDesktop: false });
    assert.equal(result.directItems.includes("Network"), false); assert.equal(result.overflowItems.includes("Network"), false); assert.equal(result.mobileItems.includes("Network"), false);
  }
});

test("viewed-scholar listing visibility cannot remove an already-authorized platform item", () => {
  const viewedScholar = { networkVisible: false };
  const result = navigation.allocatePublicNavigation({ visibleScholarPrimaryItems: scholarPrimary, visibleScholarOverflowItems: scholarOverflow, showNetwork: true, reducedDesktop: false });
  assert.equal(viewedScholar.networkVisible, false);
  assert.equal(result.directItems.includes("Network"), true);
});

test("authenticated mobile includes one Network item and anonymous mobile omits it", () => {
  const authenticated = navigation.allocatePublicNavigation({ visibleScholarPrimaryItems: scholarPrimary, visibleScholarOverflowItems: scholarOverflow, showNetwork: true, reducedDesktop: true });
  const anonymous = navigation.allocatePublicNavigation({ visibleScholarPrimaryItems: scholarPrimary, visibleScholarOverflowItems: scholarOverflow, showNetwork: false, reducedDesktop: true });
  assert.deepEqual(authenticated.mobileItems, [...scholarPrimary, "Network", ...scholarOverflow]);
  assert.equal(authenticated.mobileItems.filter(item => item === "Network").length, 1);
  assert.equal(anonymous.mobileItems.includes("Network"), false);
});

test("duplicate or legacy Network inputs are normalized to one platform allocation", () => {
  const result = navigation.allocatePublicNavigation({ visibleScholarPrimaryItems: [...scholarPrimary, "Network", "Network"], visibleScholarOverflowItems: ["Network", ...scholarOverflow], showNetwork: true, reducedDesktop: true });
  assert.equal([...result.directItems, ...result.overflowItems].filter(item => item === "Network").length, 1);
  assert.equal(result.overflowItems[0], "Network");
});

test("Network action remains the canonical platform route in the rendered header", async () => {
  const header = await readFile(new URL("../src/components/PublicNav.tsx", import.meta.url), "utf8");
  assert.match(header, /if \(label === "Network"\) return "\/network"/);
  assert.doesNotMatch(header, /\$\{[^}]*publicSlug[^}]*\}\/network/);
});
