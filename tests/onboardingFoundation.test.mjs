import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [app, page, helper, repository, context, adminLayout, login, authPages, migration, css] = await Promise.all([
  read("../src/App.tsx"),
  read("../src/pages/onboarding/ScholarOnboardingPage.tsx"),
  read("../src/lib/onboarding.ts"),
  read("../src/lib/supabaseOnboardingRepository.ts"),
  read("../src/context/CurrentUserContext.tsx"),
  read("../src/pages/admin/AdminLayout.tsx"),
  read("../src/pages/admin/AdminLogin.tsx"),
  read("../src/pages/auth/AuthPages.tsx"),
  read("../supabase/migrations/202608010001_sprint_9a_onboarding_foundation.sql"),
  read("../src/pages/onboarding/scholarOnboarding.css"),
]);

test("Sprint 9A exposes one canonical onboarding route and retires the old placeholder", () => {
  assert.match(app, /path="\/onboarding" element=\{<ScholarOnboardingPage \/>}/);
  assert.match(app, /path="\/auth\/onboarding" element=\{<Navigate to="\/onboarding" replace \/>}/);
  assert.doesNotMatch(authPages, /function ScholarOnboarding/);
});

test("persisted onboarding status centrally gates scholar routes without blocking owner roles", () => {
  assert.match(adminLayout, /requiresScholarOnboarding/);
  assert.match(adminLayout, /<Navigate to="\/onboarding" replace/);
  assert.match(login, /requiresScholarOnboarding/);
  assert.match(helper, /role === "platform_owner" \|\| role === "platform_admin"/);
  assert.match(helper, /status !== "completed"/);
  assert.match(context, /onboarding_status,onboarding_step,onboarding_started_at,onboarding_completed_at/);
});

test("new signup and callback enter onboarding while local development preserves its dashboard behavior", () => {
  assert.match(authPages, /result\.ok && !result\.verificationRequired[\s\S]*navigate\("\/onboarding"/);
  assert.match(authPages, /import\.meta\.env\.DEV && mode === "local-development"[\s\S]*navigate\("\/admin"/);
  assert.match(authPages, /requiresScholarOnboarding[\s\S]*"\/onboarding" : "\/admin"/);
  assert.match(authPages, /After creating your account, you will connect ORCID/);
});

test("migration preserves existing accounts and removes direct onboarding completion privileges", () => {
  for (const column of [
    "onboarding_step", "onboarding_started_at", "onboarding_completed_at",
    "google_scholar_profile_url", "google_scholar_user_id", "orcid_id", "orcid_connected_at",
  ]) assert.match(migration, new RegExp(`add column if not exists ${column}`));
  assert.match(migration, /update public\.profiles[\s\S]*onboarding_status = 'completed'/);
  assert.match(migration, /revoke update \(onboarding_status\) on public\.profiles from authenticated/);
  assert.match(migration, /security definer[\s\S]*set search_path = ''/);
  assert.match(migration, /private\.current_scholar_id\(\)/);
  assert.doesNotMatch(migration, /disable row level security|using\s*\(\s*true\s*\)/i);
});

test("identity progress uses an owner-scoped RPC and completion requires verified ORCID", () => {
  assert.match(repository, /rpc\("save_own_onboarding_identity"/);
  assert.match(migration, /complete_own_onboarding_after_verified_identity/);
  assert.match(migration, /orcid_id is not null[\s\S]*orcid_connected_at is not null/);
  assert.match(migration, /raise exception 'verified_orcid_required'/);
  assert.doesNotMatch(page, /complete_own_onboarding_after_verified_identity/);
});

test("ORCID actions are honest, centralized, and externally safe", () => {
  assert.match(page, />Connect ORCID</);
  assert.match(page, /Don’t have an ORCID iD\?/);
  assert.match(page, /Create an ORCID iD/);
  assert.match(helper, /orcidRegistration: "https:\/\/orcid\.org\/register"/);
  assert.match(page, /href=\{EXTERNAL_RESEARCH_IDENTITY_URLS\.orcidRegistration\}/);
  assert.match(page, /target="_blank"[\s\S]*rel="noopener noreferrer"/);
  assert.match(page, /No information has been saved/);
  assert.doesNotMatch(page, /orcid_connected_at|orcidId\s*:/);
});

test("Google Scholar helper validates a citations profile and stores its user identifier", () => {
  assert.match(helper, /url\.protocol !== "https:"/);
  assert.match(helper, /"\/citations"/);
  assert.match(helper, /searchParams\.get\("user"\)/);
  assert.match(helper, /\^\[A-Za-z0-9_-\]\{6,64\}\$/);
  assert.match(page, /Open Google Scholar/);
  assert.match(page, /How to copy your Google Scholar profile link/);
  assert.match(page, /Skip Google Scholar for now/);
  assert.match(page, /Google Scholar profile added/);
});

test("Step 2 remains a bounded placeholder and cannot unlock the workspace", () => {
  assert.match(page, /Your ORCID information will appear here for review after the secure ORCID connection is added/);
  assert.match(page, /does not complete onboarding or unlock your Scholarivo workspace/);
  assert.match(page, /Back to research identity/);
  assert.doesNotMatch(page, /Enter dashboard|Complete onboarding/);
});

test("onboarding keeps mobile controls bounded and accessible", () => {
  assert.match(page, /min-h-\[100dvh\] overflow-x-hidden/);
  assert.match(page, /aria-live="polite"/);
  assert.match(page, /aria-expanded=\{scholarHelpOpen\}/);
  assert.match(page, /opens in a new tab/);
  assert.match(page, /min-h-11/);
  assert.match(css, /max-width: 639px/);
  assert.match(css, /max-width: 100%/);
  assert.match(css, /prefers-reduced-motion: reduce/);
});
