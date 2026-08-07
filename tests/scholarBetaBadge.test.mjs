import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [badge, logo, adminLayout, ownerLayout, publicNav, onboarding] = await Promise.all([
  read("../src/components/ScholarBetaBadge.tsx"),
  read("../src/components/ScholarivoLogo.tsx"),
  read("../src/pages/admin/AdminLayout.tsx"),
  read("../src/pages/owner/OwnerLayout.tsx"),
  read("../src/components/PublicNav.tsx"),
  read("../src/pages/onboarding/ScholarOnboardingPage.tsx"),
]);

test("shared Beta badge is subtle, compact, and keyboard-tooltip accessible", () => {
  assert.match(badge, />\s*Beta\s*</);
  assert.match(badge, /compact \? "px-1 py-0 text-\[9px\]/);
  assert.match(badge, /rounded-full/);
  assert.match(badge, /bg-blue-50/);
  assert.match(badge, /tabIndex=\{0\}/);
  assert.match(badge, /TooltipTrigger asChild/);
  assert.match(badge, /Scholarivo is currently in beta\. We’re continuously improving profile, publication, and research-impact features\./);
  assert.doesNotMatch(badge, /amber|yellow|red|destructive|warning/i);
});

test("authenticated workspaces place the smaller shared badge in the dark sidebar brand block", () => {
  assert.match(adminLayout, /relative flex items-center[\s\S]*ScholarivoLogo[\s\S]*ScholarBetaBadge compact className="absolute bottom-2 right-2"/);
  assert.match(ownerLayout, /relative border-b[\s\S]*ScholarivoLogo[\s\S]*ScholarBetaBadge compact/);
  assert.doesNotMatch(logo, /ScholarBetaBadge|showBeta/);
});

test("public scholar navigation and onboarding do not display the authenticated sidebar badge", () => {
  assert.match(publicNav, /data-testid="shared-public-header"/);
  assert.doesNotMatch(publicNav, /ScholarBetaBadge/);
  assert.doesNotMatch(onboarding, /ScholarBetaBadge|showBeta/);
});

test("Beta badge does not appear beneath or beside the scholar account name", () => {
  assert.doesNotMatch(adminLayout, /currentUser\.name[\s\S]{0,180}<ScholarBetaBadge/);
  const scholarIdentity = publicNav.slice(publicNav.indexOf("aria-label={`Open ${scholarName}"));
  assert.doesNotMatch(scholarIdentity, /ScholarBetaBadge/);
});

test("Beta badge does not modify navigation, authentication, or profile data", () => {
  assert.doesNotMatch(badge, /useAuthentication|useScholarData|navigate|localStorage|sessionStorage|fetch|rpc\(/);
});
