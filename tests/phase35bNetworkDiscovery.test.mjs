import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { getScholarNetworkEligibility } from "../src/lib/scholarNetworkEligibility.ts";

const read = path => fs.readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const migration = read("supabase/migrations/202607250001_phase_3_5b_scholar_provisioning_and_network_fix.sql");
const networkPage = read("src/pages/admin/AdminNetwork.tsx");
const settingsRepository = read("src/lib/supabaseScholarSettingsRepository.ts");
const publicRepository = read("src/lib/supabaseScholarRepository.ts");
const profilePage = read("src/pages/admin/AdminProfile.tsx");
const ownerParticipationMigration = read("supabase/migrations/202607260001_phase_3_5b_platform_owner_network_participation.sql");

const completeCandidate = {
  status: "active",
  onboardingStatus: "completed",
  publicEnabled: true,
  networkVisible: true,
  displayName: "Sarah Hassan",
  designation: "Researcher",
  affiliation: "",
  researchInterests: ["Sustainable finance"],
  isTestAccount: false,
};

test("owner eligibility diagnostics mirror every live directory candidate predicate", () => {
  for (const predicate of [
    "p.status = 'active'",
    "p.onboarding_status = 'completed'",
    "i.public_enabled",
    "i.network_visible",
    "length(trim(p.display_name)) > 0",
    "nullif(trim(p.designation), '')",
    "nullif(trim(p.affiliation), '')",
    "cardinality(ns.research_interests) > 0",
    "p.id <> v_viewer",
    "not p.is_test_account",
  ]) {
    assert.ok(migration.includes(predicate), `missing SQL predicate: ${predicate}`);
  }
  assert.deepEqual(getScholarNetworkEligibility(completeCandidate), { eligible: true, missing: [] });
  const missingInterests = getScholarNetworkEligibility({ ...completeCandidate, researchInterests: [] });
  assert.equal(missingInterests.eligible, false);
  assert.deepEqual(missingInterests.missing, ["Add at least one Network research interest."]);
});

test("Network Profile exposes the complete discovery editor and exact eligibility status", () => {
  for (const label of [
    "Primary research field",
    "Secondary research fields",
    "Network research interests",
    "Methods",
    "Industries",
    "Research-interest discovery",
    "Recommendation matching",
    "Eligible for Network directory",
    "Incomplete Network profile",
    "Use Profile Research Interests",
    "Save Network Profile",
  ]) {
    assert.ok(networkPage.includes(label), `missing Network Profile control: ${label}`);
  }
});

test("Supabase Network saves reload the authoritative scholar_network_settings row", () => {
  assert.match(settingsRepository, /saveAuthoritativePublicIdentity[\s\S]*readAuthoritativePublicIdentity/);
  assert.match(settingsRepository, /from\("scholar_network_settings"\)[\s\S]*primary_research_field[\s\S]*research_interests[\s\S]*methods[\s\S]*industries/);
  assert.match(networkPage, /await saveAuthoritativePublicIdentity\(identityToSave\)[\s\S]*authoritativeIdentity\.networkProfile/);
});

test("public publishing saves and reloads the canonical identity row before updating the UI", () => {
  assert.match(settingsRepository, /from\("scholar_public_identity"\)[\s\S]*public_slug,public_enabled,network_visible,allow_public_search,allow_search_engine_indexing/);
  assert.match(settingsRepository, /p_public_enabled: identity\.visibility\.publicEnabled/);
  assert.match(settingsRepository, /authoritativePublishingState[\s\S]*expectedPublishingState/);
  assert.match(networkPage, /saveAuthoritativePublicIdentity\(next\)[\s\S]*setPublicIdentity\(current => current\.id === next\.id \? authoritativeIdentity : current\)/);
  assert.doesNotMatch(networkPage.slice(networkPage.indexOf("const persistIdentity"), networkPage.indexOf("const updateSetting")), /setPublicIdentity\(next\);[\s\S]*authentication\.mode === "supabase"/);
});

test("the public resolver uses canonical slug and public_enabled independently of directory and indexing flags", () => {
  const resolver = migration.slice(migration.indexOf("create or replace function public.resolve_scholar_bundle"), migration.indexOf("create or replace function public.search_scholar_network"));
  assert.match(resolver, /i\.public_slug = lower\(trim\(p_slug\)\)/);
  assert.match(resolver, /and \(i\.public_enabled or p\.id = v_viewer\)/);
  const eligibility = resolver.slice(resolver.indexOf("select p.id into v_target"), resolver.indexOf("if v_target is null"));
  assert.doesNotMatch(eligibility, /network_visible|allow_public_search|allow_search_engine_indexing/);
  assert.match(publicRepository, /client\.rpc\("resolve_scholar_bundle", \{ p_slug: publicSlug \}\)/);
});

test("disabled profiles stay unavailable publicly while enabled owner state survives repository reload", () => {
  assert.match(migration, /and \(i\.public_enabled or p\.id = v_viewer\)/);
  assert.match(settingsRepository, /publicEnabled: row\.public_enabled === true/);
  assert.match(settingsRepository, /networkVisible: row\.network_visible === true/);
  assert.match(settingsRepository, /allowPublicSearch: row\.allow_public_search === true/);
  assert.match(settingsRepository, /allowSearchEngineIndexing: row\.allow_search_engine_indexing === true/);
});

test("linked owner and admin scholar profiles retain role-neutral Network settings ownership", () => {
  assert.doesNotMatch(ownerParticipationMigration, /account_role/);
  assert.match(ownerParticipationMigration, /owner_profile\.auth_user_id = \(select auth\.uid\(\)\)/);
  assert.match(ownerParticipationMigration, /for select[\s\S]*for insert[\s\S]*for update/);
  assert.match(ownerParticipationMigration, /for update[\s\S]*using \([\s\S]*with check \(/);
  assert.doesNotMatch(ownerParticipationMigration, /using\s*\(\s*true\s*\)/i);
});

test("Network Profile has controlled drafts and persistent save feedback", () => {
  assert.match(networkPage, /researchInterestsDraft[\s\S]*setResearchInterestsDraft/);
  assert.match(networkPage, /state: "saving"[\s\S]*state: "saved"[\s\S]*state: "error"/);
  assert.match(networkPage, /role="status"[\s\S]*aria-live="polite"/);
  assert.match(settingsRepository, /authoritative Network settings reread did not match it/);
});

test("Profile interests remain separate until the owner explicitly copies them", () => {
  const profileSave = settingsRepository.slice(
    settingsRepository.indexOf("saveAuthoritativeScholarProfile"),
    settingsRepository.indexOf("readAuthoritativeNetworkProfile"),
  );
  assert.doesNotMatch(profileSave, /from\("scholar_network_settings"\)/);
  assert.match(profileSave, /profileResearchInterests/);
  assert.match(profilePage, /profileResearchInterests: updated/);
  assert.match(networkPage, /Use Profile Research Interests[\s\S]*Save Network Profile/);
});
