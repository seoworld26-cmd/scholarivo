import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const read = path => fs.readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const migration = read("supabase/migrations/202608130002_centralize_new_scholar_defaults.sql");
const ownerPage = read("src/pages/owner/OwnerNewScholarDefaults.tsx");
const repository = read("src/lib/newScholarDefaultsRepository.ts");
const app = read("src/App.tsx");
const navigation = read("src/config/ownerNavigation.ts");
const syncCooldown = read("supabase/migrations/202608120001_add_scholarsync_owner_cooldown_controls.sql");

test("future scholars receive one server-authoritative activation policy", () => {
  assert.match(migration, /'new_scholar_defaults'/);
  assert.match(migration, /private\.initialize_scholar_defaults/);
  assert.match(migration, /complete_own_onboarding_after_verified_identity[\s\S]*propagate_confirmed_onboarding_profile[\s\S]*initialize_scholar_defaults\(v_scholar,true,false\)/);
  assert.match(migration, /'publicProfileEnabled', true/);
  assert.match(migration, /'networkVisible', true/);
  assert.match(migration, /'allowPublicSearch', true/);
  assert.match(migration, /'allowSearchEngineIndexing', false/);
});

test("Auth creation reserves canonical rows but cannot expose incomplete accounts", () => {
  const trigger = migration.slice(migration.indexOf("create or replace function public.handle_new_auth_user"));
  assert.match(trigger, /initialize_scholar_defaults\(v_profile_id,false,false\)/);
  assert.match(migration, /case when p_activate then \(v_policy->>'publicProfileEnabled'\)::boolean else false end/);
  assert.match(migration, /status='completed'/);
});

test("provisioning is idempotent and preserves established slugs and scholar choices", () => {
  assert.match(migration, /scholar_id uuid primary key/);
  assert.match(migration, /on conflict \(scholar_id\) do nothing/);
  assert.match(migration, /not coalesce\(v_previously_activated,false\)/);
  assert.doesNotMatch(migration, /public_slug\s*=\s*excluded\.public_slug/);
  assert.doesNotMatch(migration, /delete from public\.scholar_research_identities|delete from public\.scholar_metric_summaries/i);
});

test("required identities remain enforced while Scopus remains optional", () => {
  assert.match(migration, /google_scholar_profile_required/);
  assert.match(migration, /verified_orcid_and_confirmed_profile_required/);
  assert.match(migration, /'orcid','required','googleScholar','required','scopus','optional'/);
  assert.match(ownerPage, /ORCID[\s\S]*Required/);
  assert.match(ownerPage, /Google Scholar[\s\S]*Required/);
  assert.match(ownerPage, /Scopus[\s\S]*Optional/);
});

test("owner settings are owner-only, audited, and do not duplicate ScholarSync cooldown", () => {
  assert.match(migration, /save_owner_new_scholar_defaults[\s\S]*private\.is_platform_owner_role\(\)/);
  assert.match(migration, /new_scholar_defaults_updated/);
  assert.doesNotMatch(migration, /cooldownHours|cooldownEnabled/);
  assert.match(syncCooldown, /'scholarsync'/);
  assert.match(ownerPage, /Cooldowns remain scholar-and-source scoped under ScholarSync Control/);
  assert.doesNotMatch(repository, /service_role|auth\.admin/i);
});

test("safe existing-scholar repair fills missing rows only and is audited", () => {
  const repair = migration.slice(
    migration.indexOf("create or replace function public.apply_owner_new_scholar_defaults_to_existing"),
    migration.indexOf("revoke all on function public.get_owner_new_scholar_defaults"),
  );
  assert.match(repair, /if coalesce\(p_override,false\) then raise exception 'explicit_override_confirmation_required'/);
  assert.match(repair, /initialize_scholar_defaults\(v_profile\.id,false,false\)/);
  assert.match(repair, /'mode','fill_missing'/);
  assert.match(repair, /new_scholar_defaults_backfill/);
  assert.doesNotMatch(repair, /delete from|truncate/i);
});

test("every canonical publication write enters verified quality enrichment", () => {
  assert.match(migration, /create trigger enrich_canonical_publication_quality after insert or update of payload/);
  assert.match(migration, /exact_issn/);
  assert.match(migration, /approved_alias/);
  assert.match(migration, /normalized_exact_title/);
  assert.match(migration, /MATCHED CURRENT FALLBACK/);
  assert.match(migration, /'status','NO REGISTRY MATCH'[\s\S]*'quartile',null/);
  assert.match(migration, /pg_trigger_depth\(\) > 1/);
});

test("Platform Settings exposes the dedicated New Scholar Defaults route", () => {
  assert.match(navigation, /New Scholar Defaults[\s\S]*\/owner\/settings\/new-scholar-defaults/);
  assert.match(app, /path="settings\/new-scholar-defaults" element=\{<OwnerNewScholarDefaults \/>\}/);
  assert.match(ownerPage, /Apply Safe Fill-Missing Backfill/);
  assert.match(repository, /get_owner_new_scholar_defaults/);
  assert.match(repository, /save_owner_new_scholar_defaults/);
});
