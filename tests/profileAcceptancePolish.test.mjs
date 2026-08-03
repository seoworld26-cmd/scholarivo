import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { calculateProfileCompleteness, PROFILE_COMPLETENESS_TASK_KEYS } from "../src/lib/profileCompleteness.ts";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [profilePage, dashboard, profileStyles, adminLayout, ownerLayout, propagationTest] = await Promise.all([
  read("../src/pages/admin/AdminProfile.tsx"),
  read("../src/pages/admin/AdminDashboard.tsx"),
  read("../src/pages/admin/adminProfile.css"),
  read("../src/pages/admin/AdminLayout.tsx"),
  read("../src/pages/owner/OwnerLayout.tsx"),
  read("./onboardingProfilePropagation.test.mjs"),
]);

const incompleteCanonicalProfile = {
  fullName: "Dr Ada Scholar",
  affiliation: "Scholarivo University",
  country: "Malaysia",
  affiliationCount: 1,
  researchInterests: ["Open science"],
  orcid: "https://orcid.org/0000-0000-0000-0001",
  googleScholar: "",
  scopus: "",
  hasPortrait: false,
  shortBio: "",
  longBio: "",
};

test("six canonical tasks are equally weighted and four complete tasks display 67 percent", () => {
  assert.deepEqual(PROFILE_COMPLETENESS_TASK_KEYS, [
    "personalInformation", "affiliations", "researchInterests",
    "researchIdentity", "portrait", "biography",
  ]);
  const result = calculateProfileCompleteness(incompleteCanonicalProfile);
  assert.equal(result.completedCount, 4);
  assert.equal(result.totalCount, 6);
  assert.equal(result.percent, 67);
  assert.match(profilePage, /of \{totalCount\} equally weighted tasks complete/);
  assert.match(dashboard, /of \{profileCompleteness\.totalCount\} equally weighted tasks/);
});

test("canonical profile changes recalculate completeness without browser-cached percentages", () => {
  const before = calculateProfileCompleteness(incompleteCanonicalProfile);
  const after = calculateProfileCompleteness({
    ...incompleteCanonicalProfile,
    hasPortrait: true,
    shortBio: "A canonical biography.",
  });
  assert.equal(before.percent, 67);
  assert.equal(after.percent, 100);
  assert.doesNotMatch(profilePage + dashboard, /localStorage.*(?:completeness|percent)|sessionStorage.*(?:completeness|percent)/i);
  assert.match(profilePage, /calculateProfileCompleteness\(\{/);
  assert.match(dashboard, /calculateProfileCompleteness\(\{/);
});

test("dark profile surfaces use semantic dark-navy tokens and readable muted text", () => {
  for (const token of ["--card", "--muted", "--foreground", "--muted-foreground", "--border", "--ring"]) {
    assert.match(profileStyles, new RegExp(token.replace("-", "\\-")));
  }
  assert.match(profileStyles, /\.dark \.scholarivo-profile-page \.text-slate-800/);
  assert.match(profileStyles, /color: var\(--profile-text\) !important/);
  assert.match(profileStyles, /color: var\(--profile-text-muted\) !important/);
  assert.doesNotMatch(profileStyles, /color:\s*(?:black|#000(?:000)?)/i);
});

test("disabled controls, placeholders, focus rings, and external identities remain visible", () => {
  assert.match(profileStyles, /:disabled/);
  assert.match(profileStyles, /opacity: 0\.7/);
  assert.match(profileStyles, /::placeholder[\s\S]*opacity: 1/);
  assert.match(profileStyles, /:focus-visible[\s\S]*outline: 2px solid var\(--profile-focus\)/);
  assert.match(profilePage, /profile-external-value/);
  assert.match(profilePage, /target="_blank" rel="noreferrer"/);
  assert.match(profileStyles, /overflow-wrap: anywhere/);
});

test("desktop, tablet, and 390 by 844 mobile layouts are constrained without horizontal overflow", () => {
  assert.match(profilePage, /grid grid-cols-1 lg:grid-cols-3/);
  assert.match(profilePage, /flex flex-col md:flex-row/);
  assert.match(profileStyles, /@media \(max-width: 767px\)/);
  assert.match(profileStyles, /@media \(max-width: 430px\)/);
  assert.match(profileStyles, /grid-template-columns: minmax\(0, 1fr\)/);
  assert.match(profileStyles, /overflow-x: clip/);
  assert.match(profilePage, /px-4 py-5 sm:p-6/);
});

test("authenticated branding keeps Scholarivo primary while preserving attribution support elsewhere", () => {
  assert.match(adminLayout, /showByline=\{false\}/);
  assert.match(ownerLayout, /showByline=\{false\}/);
  assert.doesNotMatch(adminLayout + ownerLayout, /showByline=\{!collapsed\}/);
});

test("ORCID profile propagation and canonical publication protections remain covered", () => {
  assert.match(propagationTest, /ORCID, Google Scholar, and Scopus canonical identities retain IDs and canonical URLs/);
  assert.match(propagationTest, /profile repair leaves canonical publications and synchronization architecture unchanged/);
  assert.doesNotMatch(profilePage + dashboard, /setPublications|orcidSync|orcidBatch|citationCount\s*=/);
});
