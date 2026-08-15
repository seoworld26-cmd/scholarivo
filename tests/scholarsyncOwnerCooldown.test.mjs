import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const read = path => fs.readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const migration = read("supabase/migrations/202608120001_add_scholarsync_owner_cooldown_controls.sql");
const sourceRepair = read("supabase/migrations/202608150001_restore_owner_scholarsync_source_controls.sql");
const transaction = read("supabase/migrations/202608100001_fix_scholarsync_publication_transaction.sql");
const session = read("supabase/functions/scholarsync-session/index.ts");
const repository = read("src/lib/ownerScholarSyncRepository.ts");
const ownerPage = read("src/pages/owner/OwnerScholarSyncSettings.tsx");
const platformSettings = read("src/pages/owner/OwnerPlatformDesignSettings.tsx");
const app = read("src/App.tsx");
const navigation = read("src/config/ownerNavigation.ts");
const ownerStatus = read("supabase/functions/scholarsync-owner-control/index.ts");

test("normal scholars retain the canonical enabled 72-hour cooldown by default", () => {
  assert.match(migration, /"cooldownEnabled":true,"cooldownHours":72/);
  assert.match(session, /cooldownEnabled = setting\.cooldownEnabled !== false/);
  assert.match(session, /configuredHours[\s\S]*: 72/);
  assert.match(session, /scholarsync_cooldown_active/);
  assert.match(transaction, /v_cooldown_enabled boolean := true/);
  assert.match(transaction, /v_cooldown_hours integer := 72/);
});

test("global disable and zero hours are server-enforced ways to allow repeat synchronization", () => {
  assert.match(session, /cooldownEnabled && cooldownHours > 0[\s\S]*Boolean\(nextSyncAt\)/);
  assert.match(transaction, /case when v_cooldown_enabled and v_cooldown_hours > 0[\s\S]*else null end/);
  assert.match(migration, /p_cooldown_hours < 0 or p_cooldown_hours > 8760/);
  assert.match(ownerPage, /min=\{0\}/);
});

test("owner settings and unlock require authenticated platform-owner authorization", () => {
  assert.match(migration, /private\.is_platform_owner_role/);
  assert.match(migration, /p\.account_role = 'platform_owner'/);
  assert.match(migration, /save_owner_scholarsync_settings[\s\S]*private\.is_platform_owner_role\(\)/);
  assert.match(migration, /unlock_owner_scholar_scholarsync[\s\S]*private\.is_platform_owner_role\(\)/);
  assert.match(migration, /raise exception 'owner_authorization_required'/);
  assert.match(migration, /grant execute on function public\.unlock_owner_scholar_scholarsync\(uuid\) to authenticated/);
  assert.doesNotMatch(repository, /service.role|service_role|auth\.admin/i);
});

test("individual unlock clears only next-sync time and writes the existing audit log", () => {
  const unlock = migration.slice(migration.indexOf("create or replace function public.unlock_owner_scholar_scholarsync"));
  assert.match(unlock, /set google_scholar_next_sync_at = null/);
  assert.doesNotMatch(unlock, /citation_count\s*=|h_index\s*=|delete from|truncate/i);
  assert.match(unlock, /insert into public\.scholar_audit_log/);
  assert.match(unlock, /scholarsync_scholar_unlocked/);
});

test("Platform Settings exposes owner-only ScholarSync policy and per-scholar-source controls", () => {
  assert.match(platformSettings, /scholarsync: "ScholarSync"/);
  assert.match(platformSettings, /<OwnerScholarSyncSettings\/>/);
  assert.match(ownerPage, /ScholarSync cooldown enabled/);
  assert.match(ownerPage, /Cooldown hours/);
  assert.match(ownerPage, /Unlock Source/);
  assert.match(repository, /get_owner_scholarsync_settings/);
  assert.match(repository, /save_owner_scholarsync_settings/);
  assert.match(repository, /unlock_owner_scholar_scholarsync/);
  assert.match(repository, /p_scholar_id: scholarId,p_provider:provider/);
});

test("forward repair restores the complete source-specific RPC contract", () => {
  assert.match(sourceRepair, /list_owner_scholarsync_sources\(\)/);
  assert.match(sourceRepair, /unlock_owner_scholar_scholarsync_source\(p_scholar_id uuid,p_provider text\)/);
  assert.match(sourceRepair, /restart_owner_scholar_scholarsync_source_cooldown\(p_scholar_id uuid,p_provider text\)/);
  assert.match(sourceRepair, /p_provider not in\('google_scholar','scopus'\)/);
  assert.match(sourceRepair, /actor\.account_role='platform_owner'/);
  assert.match(sourceRepair, /grant execute on function public\.list_owner_scholarsync_sources\(\) to authenticated/);
  assert.match(sourceRepair, /notify pgrst,'reload schema'/);
  assert.doesNotMatch(sourceRepair, /delete from|truncate|citation_count\s*=|h_index\s*=/i);
});

test("SYSTEM navigation and one dedicated owner route expose ScholarSync Control", () => {
  assert.match(navigation, /ScholarSync Control[\s\S]*\/owner\/scholarsync-control[\s\S]*group: "System"/);
  assert.equal((app.match(/path="scholarsync-control"/g) || []).length, 1);
  assert.match(app, /path="scholarsync-control" element=\{<OwnerScholarSyncSettings \/>\}/);
});

test("restart cooldown is canonical, configured-duration based, owner-only, and audited", () => {
  const restart = migration.slice(migration.indexOf("create or replace function public.restart_owner_scholar_scholarsync_cooldown"));
  assert.match(restart, /private\.is_platform_owner_role\(\)/);
  assert.match(restart, /make_interval\(hours => v_hours\)/);
  assert.match(restart, /google_scholar_next_sync_at = excluded\.google_scholar_next_sync_at/);
  assert.match(restart, /scholarsync_cooldown_restarted/);
  assert.doesNotMatch(restart, /delete from|truncate|citation_count\s*=|h_index\s*=/i);
  assert.match(ownerPage, /Lock \/ Restart Source Cooldown/);
  assert.match(ownerPage, /window\.confirm/);
});

test("development override status is exact-platform-owner protected and reveals no secret", () => {
  assert.match(ownerStatus, /authenticatedUser\(request\)/);
  assert.match(ownerStatus, /owner\.account_role !== "platform_owner"/);
  assert.doesNotMatch(ownerStatus, /platform_admin/);
  assert.match(ownerStatus, /developmentOverrideActive/);
  assert.doesNotMatch(ownerStatus, /return json\([^\n]*SUPABASE_SERVICE_ROLE_KEY/);
});
