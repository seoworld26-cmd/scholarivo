import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const read = path => fs.readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const migration = read("supabase/migrations/202607250001_phase_3_5b_scholar_provisioning_and_network_fix.sql");
const currentUser = read("src/context/CurrentUserContext.tsx");
const identity = read("src/lib/scholarIdentity.ts");
const routes = read("src/App.tsx");
const publicRepository = read("src/lib/publicScholarRepository.ts");
const publicRoutes = read("src/lib/publicRoutes.ts");
const networkPage = read("src/pages/public/PublicNetwork.tsx");
const networkGateway = read("src/lib/scholarNetworkGateway.ts");
const networkSettings = read("src/pages/admin/AdminNetwork.tsx");
const profile = read("src/pages/admin/AdminProfile.tsx");
const authShell = read("src/components/auth/ScholarivoAuthShell.tsx");
const authCss = read("src/index.css");

test("Phase 3.5B uses an additive idempotent four-row provisioning migration", () => {
  assert.match(migration, /insert into public\.profiles[\s\S]*on conflict \(auth_user_id\) do update/i);
  assert.match(migration, /insert into public\.scholar_public_identity[\s\S]*on conflict \(scholar_id\) do nothing/i);
  assert.match(migration, /insert into public\.scholar_visibility_settings[\s\S]*on conflict \(scholar_id\) do nothing/i);
  assert.match(migration, /insert into public\.scholar_network_settings[\s\S]*on conflict \(scholar_id\) do nothing/i);
  assert.match(migration, /public_enabled, network_visible[\s\S]*false, false, false, false/i);
  assert.doesNotMatch(migration, /drop table|disable row level security/i);
});

test("signup and trigger prefer supplied full name and never provision from email local-part", () => {
  assert.match(currentUser, /display_name:\s*displayName\.trim\(\)/);
  assert.match(currentUser, /full_name:\s*displayName\.trim\(\)/);
  assert.match(migration, /raw_user_meta_data->>'display_name'[\s\S]*raw_user_meta_data->>'full_name'/);
  assert.match(migration, /coalesce\(v_requested_name, 'Scholar'\)/);
  assert.doesNotMatch(migration, /coalesce\([^)]*split_part\(new\.email/);
});

test("display name and avatar initials use profile-first scholar identity", () => {
  assert.match(identity, /profileDisplayName[\s\S]*metadata\?\.display_name[\s\S]*metadata\?\.full_name[\s\S]*"Scholar"/);
  assert.match(identity, /getScholarInitials/);
  assert.doesNotMatch(identity, /email|publicSlug|public_slug/);
  assert.match(read("src/pages/admin/AdminLayout.tsx"), /getScholarInitials\(currentUser\.name\)/);
});

test("reserved signup compatibility route cannot be claimed as a scholar slug", () => {
  assert.match(routes, /path="\/signup" element={<Navigate to="\/auth\/signup" replace \/>}/);
  for (const value of ["signup", "signin", "login", "auth", "admin", "owner", "network", "profile", "settings"]) {
    assert.ok(publicRepository.includes(`"${value}"`), `${value} must be reserved in the frontend`);
    assert.ok(migration.includes(`'${value}'`), `${value} must be reserved in PostgreSQL`);
  }
});

test("Network access waits for authoritative membership and directory resolution", () => {
  assert.match(networkPage, /authentication\.isLoading \|\| !flagsLoaded/);
  assert.match(networkPage, /!directoryResolved/);
  assert.match(networkPage, /if \(!member\)/);
  assert.match(networkGateway, /ScholarNetworkGatewayError/);
  assert.match(migration, /p\.status = 'active'[\s\S]*p\.onboarding_status = 'completed'/);
  const membership = migration.slice(migration.indexOf("create or replace function private.is_active_network_member"), migration.indexOf("create or replace function public.save_own_scholar_public_settings"));
  assert.doesNotMatch(membership, /network_visible|email_verified_at/);
});

test("Network directory uses canonical aliases, useful eligibility, and self exclusion", () => {
  assert.match(migration, /end as profile_photo_url/);
  assert.match(migration, /p\.id <> v_viewer/);
  assert.match(migration, /i\.public_enabled[\s\S]*i\.network_visible/);
  assert.match(migration, /designation[\s\S]*affiliation[\s\S]*cardinality\(ns\.research_interests\) > 0/);
  assert.match(migration, /revoke all on function public\.search_scholar_network[\s\S]*grant execute[\s\S]*to authenticated/);
});

test("public settings use one authenticated atomic RPC and environment-aware URLs", () => {
  assert.match(migration, /create or replace function public\.save_own_scholar_public_settings/);
  assert.match(read("src/lib/supabaseScholarSettingsRepository.ts"), /rpc\("save_own_scholar_public_settings"/);
  assert.match(networkSettings, /Check Availability/);
  assert.match(networkSettings, /Regenerate from Name/);
  assert.match(networkSettings, /Update Address/);
  assert.match(publicRoutes, /VITE_APP_URL/);
  assert.match(publicRoutes, /window\.location\.origin/);
});

test("profile completeness has accessible red, amber, blue, and green states", () => {
  for (const label of ["Profile needs attention", "Profile in progress", "Nearly complete", "Profile complete"]) {
    assert.ok(identity.includes(label));
  }
  assert.match(profile, /completenessState\.label/);
  assert.match(networkSettings, /completenessState\.label/);
});

test("new Supabase scholars do not read inherited local profile and education fixtures", () => {
  assert.match(read("src/context/ScholarDataContext.tsx"), /const localPersistenceEnabled = authentication\.mode === "local-development"/);
  assert.match(profile, /authentication\.mode === "supabase"\) return \[\]/);
  assert.match(profile, /saveAuthoritativeScholarProfile/);
  const affiliationImport = profile.slice(
    profile.indexOf("const handleImportProfileAffiliation"),
    profile.indexOf("const handleAutofillCurrentProfile"),
  );
  assert.doesNotMatch(affiliationImport, /Management and Science University|Lecturer in Finance|Malaysia/);
  assert.match(affiliationImport, /Add your own affiliation details before importing them/);
  assert.match(profile, /Emily Carter[\s\S]*Carter, E\.[\s\S]*E\. Carter[\s\S]*Carter, Emily/);
});

test("approved auth theme uses dynamic viewport height and compact laptop rules", () => {
  assert.match(authShell, /min-h-\[100dvh\]/);
  assert.match(authCss, /min-width: 768px[\s\S]*max-height: 820px/);
  assert.match(authCss, /scholarivo-auth-card/);
  assert.match(authCss, /prefers-reduced-motion: reduce/);
});
