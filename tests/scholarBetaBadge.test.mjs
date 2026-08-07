import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [badge, adminLayout, publicNav] = await Promise.all([
  read("../src/components/ScholarBetaBadge.tsx"),
  read("../src/pages/admin/AdminLayout.tsx"),
  read("../src/components/PublicNav.tsx"),
]);

test("shared Beta badge is subtle, compact, and keyboard-tooltip accessible", () => {
  assert.match(badge, />\s*Beta\s*</);
  assert.match(badge, /text-\[10px\]/);
  assert.match(badge, /rounded-full/);
  assert.match(badge, /bg-blue-50/);
  assert.match(badge, /tabIndex=\{0\}/);
  assert.match(badge, /TooltipTrigger asChild/);
  assert.match(badge, /Scholarivo is currently in Beta\. We’re continuously improving features based on scholar feedback\./);
  assert.doesNotMatch(badge, /amber|yellow|red|destructive|warning/i);
});

test("authenticated scholar header places the shared badge with the scholar name without increasing header height", () => {
  assert.match(adminLayout, /import \{ ScholarBetaBadge \}/);
  assert.match(adminLayout, /h-14[\s\S]*currentUser\.name[\s\S]*<ScholarBetaBadge/);
  assert.equal((adminLayout.match(/<ScholarBetaBadge/g) || []).length, 1);
});

test("owner public-profile preview reuses the badge in the shared responsive scholar header", () => {
  assert.match(publicNav, /data-testid="shared-public-header"/);
  assert.match(publicNav, /authentication\.isAuthenticated && <ScholarBetaBadge/);
  assert.doesNotMatch(publicNav, /<ScholarBetaBadge className="hidden/);
  assert.equal((publicNav.match(/<ScholarBetaBadge/g) || []).length, 1);
});

test("Beta badge does not modify navigation, authentication, or profile data", () => {
  assert.doesNotMatch(badge, /useAuthentication|useScholarData|navigate|localStorage|sessionStorage|fetch|rpc\(/);
});
