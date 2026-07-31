import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { getScholarNetworkEligibility } from "../src/lib/scholarNetworkEligibility.ts";

const read = path => fs.readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const migration = read("supabase/migrations/202607250001_phase_3_5b_scholar_provisioning_and_network_fix.sql");
const networkPage = read("src/pages/admin/AdminNetwork.tsx");
const settingsRepository = read("src/lib/supabaseScholarSettingsRepository.ts");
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
  assert.match(settingsRepository, /saveAuthoritativePublicIdentity[\s\S]*readAuthoritativeNetworkProfile/);
  assert.match(settingsRepository, /from\("scholar_network_settings"\)[\s\S]*primary_research_field[\s\S]*research_interests[\s\S]*methods[\s\S]*industries/);
  assert.match(networkPage, /await saveAuthoritativePublicIdentity\(identityToSave\)[\s\S]*authoritativeNetworkProfile/);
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
