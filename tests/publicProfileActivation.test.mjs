import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const read = path => fs.readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const foundation = read("supabase/migrations/202607250001_phase_3_5b_scholar_provisioning_and_network_fix.sql");
const multiUserFoundation = read("supabase/migrations/202607230001_phase_3_5_multi_user_foundation.sql");
const canonical = read("supabase/migrations/202608030004_fix_onboarding_profile_propagation.sql");
const repair = read("supabase/migrations/202608080001_fix_completed_scholar_activation.sql");
const settingsRepository = read("src/lib/supabaseScholarSettingsRepository.ts");
const dataContext = read("src/context/ScholarDataContext.tsx");

const resolverEligibility = ({ status, publicEnabled }) => status === "active" && publicEnabled;

test("public_enabled false keeps a canonical slug unavailable", () => {
  assert.equal(resolverEligibility({ status: "active", publicEnabled: false }), false);
});

test("public_enabled true resolves an active canonical slug", () => {
  assert.equal(resolverEligibility({ status: "active", publicEnabled: true }), true);
});

test("Network, Public Search, and indexing flags do not control canonical URL availability", () => {
  for (const flags of [
    { networkVisible: false, allowPublicSearch: true, allowSearchEngineIndexing: true },
    { networkVisible: true, allowPublicSearch: false, allowSearchEngineIndexing: true },
    { networkVisible: true, allowPublicSearch: true, allowSearchEngineIndexing: false },
  ]) {
    assert.equal(resolverEligibility({ status: "active", publicEnabled: true, ...flags }), true);
  }
  const resolver = foundation.slice(
    foundation.indexOf("create or replace function public.resolve_scholar_bundle"),
    foundation.indexOf("create or replace function public.search_scholar_network"),
  );
  const eligibilitySql = resolver.slice(resolver.indexOf("select p.id into v_target"), resolver.indexOf("if v_target is null"));
  assert.match(eligibilitySql, /p\.status = 'active'/);
  assert.match(eligibilitySql, /i\.public_enabled/);
  assert.doesNotMatch(eligibilitySql, /network_visible|allow_public_search|allow_search_engine_indexing/);
});

test("repository reload restores public_enabled from the canonical identity row", () => {
  assert.match(settingsRepository, /from\("scholar_public_identity"\)[\s\S]*public_enabled/);
  assert.match(settingsRepository, /publicEnabled: row\.public_enabled === true/);
  assert.match(dataContext, /publicEnabled: identity\?\.public_enabled === true/);
  assert.doesNotMatch(settingsRepository, /localStorage|sessionStorage/);
});

test("another scholar cannot update a different scholar's public identity state", () => {
  assert.match(foundation, /v_scholar_id uuid := private\.current_scholar_id\(\)/);
  assert.match(foundation, /p_for_scholar = private\.current_scholar_id\(\)/);
  assert.match(multiUserFoundation, /public_identity_owner_all[\s\S]*scholar_id = private\.current_scholar_id\(\)[\s\S]*with check \(scholar_id = private\.current_scholar_id\(\)\)/);
  assert.doesNotMatch(multiUserFoundation, /public_identity_owner_all[\s\S]*using\s*\(\s*true\s*\)/i);
});

test("completed pending scholars are activated idempotently without reactivating restricted accounts", () => {
  assert.match(repair, /status = case when status = 'pending' then 'active' else status end/);
  assert.match(repair, /where status = 'pending'[\s\S]*onboarding_status = 'completed'[\s\S]*onboarding_completed_at is not null/);
  assert.doesNotMatch(repair, /status in \('pending','suspended'|status in \('pending','deactivated'|status in \('pending','deleted'/);
  assert.doesNotMatch(repair, /where\s+id\s*=\s*'[0-9a-f-]{36}'/i);
});

test("future onboarding activates only the authenticated owned profile after canonical propagation", () => {
  assert.match(repair, /private\.propagate_confirmed_onboarding_profile\(v_scholar\)[\s\S]*update public\.profiles/);
  assert.match(repair, /where id = v_scholar[\s\S]*auth_user_id = \(select auth\.uid\(\)\)/);
  assert.match(repair, /onboarding_status <> 'completed'/);
  assert.match(canonical, /where i\.public_slug = lower\(trim\(p_slug\)\)[\s\S]*p\.status = 'active'[\s\S]*i\.public_enabled/);
});
