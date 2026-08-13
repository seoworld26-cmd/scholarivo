import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { validateGoogleScholarProfileUrl, validateOptionalScopus } from "../src/lib/onboarding.ts";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [migration, page, repository, context, profilePage, publicRepository, invitationMigration] = await Promise.all([
  read("../supabase/migrations/202608070001_fix_onboarding_canonical_propagation.sql"),
  read("../src/pages/onboarding/ScholarOnboardingPage.tsx"),
  read("../src/lib/supabaseOnboardingRepository.ts"),
  read("../src/context/ScholarDataContext.tsx"),
  read("../src/pages/admin/AdminProfile.tsx"),
  read("../src/lib/supabaseScholarRepository.ts"),
  read("../supabase/migrations/202608050001_invited_user_acceptance.sql"),
]);

test("new invited scholar completion is owner-scoped and atomically propagates before completion", () => {
  assert.match(invitationMigration, /invited_auth_user_id/);
  assert.match(migration, /v_scholar uuid := private\.current_scholar_id\(\)/);
  assert.match(migration, /auth_user_id = \(select auth\.uid\(\)\)/);
  assert.match(migration, /propagate_confirmed_onboarding_profile\(v_scholar\)[\s\S]*onboarding_status = 'completed'/);
  assert.doesNotMatch(migration, /disable row level security|using\s*\(\s*true\s*\)/i);
});

test("canonical ORCID, affiliation, country, and research areas are reconciled idempotently", () => {
  assert.match(migration, /'https:\/\/orcid\.org\/' \|\| v_profile\.orcid_id/);
  assert.match(migration, /scholar_professional_affiliations[\s\S]*regexp_replace\(trim\(a\.institution\)/);
  assert.match(migration, /on conflict \(scholar_id, source_key\) do nothing/);
  assert.match(migration, /country = coalesce\(nullif\(trim\(p\.country\), ''\), v_country\)/);
  assert.match(migration, /profileResearchInterests/);
  assert.doesNotMatch(migration, /onboarding_profile_propagated_at is not null then return true/);
});

test("identity upserts repair onboarding rows but preserve manually edited canonical identities", () => {
  for (const provider of ["orcid", "google_scholar", "scopus"]) assert.match(migration, new RegExp(`'${provider}'`));
  assert.match(migration, /on conflict \(scholar_id, provider\) do update/g);
  assert.match(migration, /source = 'onboarding'[\s\S]*manually_edited_at is null/);
  assert.doesNotMatch(migration, /access_token|refresh_token|service_role/i);
});

test("Google Scholar is mandatory for incomplete onboarding at UI, repository, and transaction boundaries", () => {
  assert.match(page, /Google Scholar Profile URL/);
  assert.match(page, /Add a valid Google Scholar profile URL to continue\./);
  assert.match(page, /required aria-required="true"/);
  assert.match(page, /const gs = validateGoogleScholarProfileUrl\(googleScholar\)/);
  assert.match(repository, /googleScholar: GoogleScholarProfileIdentity;/);
  assert.match(migration, /raise exception 'google_scholar_profile_required'/);
  assert.match(migration, /onboarding_status <> 'completed'/);
});

test("Google Scholar common URL variants normalize to one canonical URL and identifier", () => {
  const variants = [
    "https://scholar.google.com/citations?hl=en&user=AbCdEf_1234",
    "http://scholar.google.co.uk/citations?user=AbCdEf_1234&view_op=list_works",
    "scholar.google.com/citations?user=AbCdEf_1234",
    "'https://scholar.google.com/citations/?user=AbCdEf_1234'",
  ];
  for (const value of variants) {
    const result = validateGoogleScholarProfileUrl(value);
    assert.equal(result.valid, true, value);
    assert.equal(result.identity.userId, "AbCdEf_1234");
    assert.equal(result.identity.normalizedUrl, "https://scholar.google.com/citations?user=AbCdEf_1234&hl=en");
  }
  assert.equal(validateGoogleScholarProfileUrl("https://example.com/citations?user=AbCdEf_1234").valid, false);
  assert.equal(validateGoogleScholarProfileUrl("https://scholar.google.com/scholar?user=AbCdEf_1234").valid, false);
});

test("Scopus remains optional", () => {
  assert.deepEqual(validateOptionalScopus(""), { valid: true, normalizedValue: "" });
  assert.match(page, /Scopus Author ID or author-profile URL \(Optional\)/);
});

test("duplicate completion and completed-account repair remain additive and idempotent", () => {
  assert.match(migration, /A prior timestamp is not proof/);
  assert.match(migration, /on conflict \(scholar_id, provider\) do update/);
  assert.match(migration, /where p\.onboarding_status = 'completed'/);
  assert.doesNotMatch(migration, /delete from|truncate|drop table/i);
});

test("canonical data reloads after completion and drives profile completeness", () => {
  assert.match(context, /authentication\.scholar\?\.onboardingCompletedAt/);
  assert.match(context, /from\("scholar_professional_affiliations"\)/);
  assert.match(context, /from\("scholar_research_identities"\)/);
  assert.match(profilePage, /calculateProfileCompleteness\(\{/);
  assert.match(profilePage, /affiliationCount: experience\.length/);
  assert.match(profilePage, /researchInterests: scholarProfile\.researchAreas/);
});

test("public profile resolves the same canonical affiliations, interests, and identity URLs", () => {
  assert.match(publicRepository, /resolve_scholar_canonical_profile/);
  assert.match(publicRepository, /researchAreas: array\(canonical\.researchAreas\)/);
  assert.match(publicRepository, /experience: array\(canonical\.affiliations\)/);
  assert.match(publicRepository, /googleScholar: String\(canonical\.googleScholar/);
  assert.match(publicRepository, /orcid: configuredOrcidProfileUrl\(String\(canonical\.orcid/);
});

test("existing completed users without Google Scholar remain accessible", () => {
  assert.match(migration, /Existing completed accounts are not blocked/);
  assert.match(migration, /Repair already-completed[\s\S]*without imposing the new Google[\s\S]*retroactively/);
  assert.doesNotMatch(migration, /update public\.profiles[\s\S]*onboarding_status = 'not_started'/);
});
