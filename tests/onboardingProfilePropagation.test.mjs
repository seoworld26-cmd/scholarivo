import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { displayCountry } from "../src/lib/countryDisplay.ts";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [migration, context, publicRepository, profilePage, onboarding9b, publicationService, batchService] = await Promise.all([
  read("../supabase/migrations/202608030004_fix_onboarding_profile_propagation.sql"),
  read("../src/context/ScholarDataContext.tsx"), read("../src/lib/supabaseScholarRepository.ts"),
  read("../src/pages/admin/AdminProfile.tsx"), read("../supabase/migrations/202608020001_sprint_9b_orcid_onboarding.sql"),
  read("../supabase/functions/_shared/orcidSyncService.ts"), read("../supabase/functions/_shared/orcidBatchService.ts"),
]);

test("audit identifies every staged onboarding field used by canonical propagation", () => {
  for (const field of ["onboarding_affiliation", "onboarding_country", "onboarding_research_areas", "orcid_id", "orcid_connected_at", "google_scholar_profile_url", "google_scholar_user_id", "scopus_profile"]) {
    assert.match(onboarding9b + migration, new RegExp(field));
  }
});

test("new-user completion atomically propagates before marking onboarding complete", () => {
  assert.match(migration, /complete_own_onboarding_after_verified_identity[\s\S]*propagate_confirmed_onboarding_profile\(v_scholar\)[\s\S]*onboarding_status = 'completed'/);
  assert.match(migration, /display_name = coalesce\(nullif\(trim\(p\.display_name\), ''\), v_approved_name\)/);
  assert.match(migration, /verified_orcid_and_confirmed_profile_required/);
});

test("completed accounts receive one narrowly scoped idempotent backfill", () => {
  assert.match(migration, /where p\.onboarding_status = 'completed'[\s\S]*p\.imported_profile_confirmed_at is not null[\s\S]*p\.onboarding_profile_propagated_at is null/);
  assert.match(migration, /if v_profile\.onboarding_profile_propagated_at is not null then return true/);
  assert.match(migration, /onboarding_profile_propagated_at = now\(\)/);
});

test("first affiliation is canonical and duplicate or manually edited affiliations are preserved", () => {
  assert.match(migration, /create table if not exists public\.scholar_professional_affiliations/);
  assert.match(migration, /v_affiliation is not null and not exists[\s\S]*scholar_professional_affiliations/);
  assert.match(migration, /unique \(scholar_id, source_key\)/);
  assert.match(migration, /on conflict \(scholar_id, source_key\) do nothing/);
  assert.match(context, /from\("scholar_professional_affiliations"\)/);
  assert.match(context, /setExperience\(\(affiliationsResult\.data/);
});

test("ORCID, Google Scholar, and Scopus canonical identities retain IDs and canonical URLs", () => {
  assert.match(migration, /'orcid', v_profile\.orcid_id, 'https:\/\/orcid\.org\/' \|\| v_profile\.orcid_id/);
  assert.match(migration, /'google_scholar', v_profile\.google_scholar_user_id, v_profile\.google_scholar_profile_url/);
  assert.match(migration, /'https:\/\/www\.scopus\.com\/authid\/detail\.uri\?authorId=' \|\| v_scopus_id/);
  assert.match(migration, /on conflict \(scholar_id, provider\) do nothing/);
  assert.doesNotMatch(migration, /access_token|refresh_token/);
});

test("country code is preserved and rendered as a human-readable country", () => {
  assert.match(migration, /country_code = coalesce\(p\.country_code, v_country_code\)/);
  assert.equal(displayCountry("MY", "en"), "Malaysia");
  assert.equal(displayCountry("Malaysia", "en"), "Malaysia");
  assert.match(context, /displayCountry\(profile\.country \|\| profile\.country_code/);
  assert.match(publicRepository, /country: displayCountry/);
});

test("research areas are deduplicated into canonical Profile & Bio settings", () => {
  assert.match(migration, /profileResearchInterests/);
  assert.match(migration, /group by lower\(trim\(value\)\)/);
  assert.match(context, /visibility\.profileResearchInterests/);
  assert.doesNotMatch(migration, /update public\.scholar_network_settings/);
});

test("profile completeness uses canonical affiliation, interests, and identity links", () => {
  assert.match(profilePage, /hasPersonalInfo = !!\(scholarProfile\.fullName && scholarProfile\.affiliation && scholarProfile\.country\)/);
  assert.match(profilePage, /hasAffiliations = experience\.length > 0/);
  assert.match(profilePage, /hasResearchIdentity = !!\(scholarProfile\.orcid \|\| scholarProfile\.googleScholar \|\| scholarProfile\.scopus\)/);
  assert.match(profilePage, /completedCount \/ 7/);
});

test("admin and public profiles load the same canonical identities, interests, and affiliations", () => {
  for (const provider of ["google_scholar", "orcid", "scopus"]) assert.match(context, new RegExp(`researchIdentities\\.get\\("${provider}"\\)`));
  assert.match(publicRepository, /resolve_scholar_canonical_profile/);
  assert.match(publicRepository, /researchAreas: array\(canonical\.researchAreas\)/);
  assert.match(publicRepository, /experience: array\(canonical\.affiliations\)/);
  assert.match(migration, /fieldAudience,googleScholar/);
  assert.match(migration, /fieldAudience,orcid/);
  assert.match(migration, /fieldAudience,scopus/);
});

test("personal repair is owner-scoped and cross-user propagation is unavailable", () => {
  assert.match(migration, /repair_own_completed_onboarding_profile/);
  assert.match(migration, /v_scholar uuid := private\.current_scholar_id\(\)/);
  assert.match(migration, /p\.auth_user_id = \(select auth\.uid\(\)\)/);
  assert.match(migration, /grant execute on function public\.repair_own_completed_onboarding_profile\(\) to authenticated/);
  assert.doesNotMatch(migration, /grant execute on function private\.propagate_confirmed_onboarding_profile.*authenticated/);
});

test("profile repair leaves canonical publications and synchronization architecture unchanged", () => {
  assert.doesNotMatch(migration, /scholar_content_records|orcid_publication_sources|delete from|truncate|drop table/i);
  assert.match(publicationService, /scholar_content_records/);
  assert.match(batchService, /processSequentially/);
});
