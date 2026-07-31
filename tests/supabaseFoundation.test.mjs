import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const migration = await read("../supabase/migrations/202607230001_phase_3_5_multi_user_foundation.sql");

test("citext is installed and referenced through the Supabase extensions schema", () => {
  assert.match(migration, /create extension if not exists citext with schema extensions;/);
  assert.equal(migration.match(/extensions\.citext/g)?.length, 6);
  const withoutExtensionStatement = migration.replace(
    "create extension if not exists citext with schema extensions;",
    "",
  );
  assert.doesNotMatch(withoutExtensionStatement, /(^|[^.\w])citext([^\w]|$)/m);
});

test("Supabase migration creates the bounded multi-user data model", () => {
  for (const table of [
    "profiles", "scholar_public_identity", "scholar_slug_history",
    "scholar_visibility_settings", "scholar_network_settings", "scholar_metric_summaries",
    "scholar_content_records", "saved_scholars", "recently_viewed_scholars",
    "platform_settings", "browser_migration_runs", "scholar_audit_log",
  ]) assert.match(migration, new RegExp(`create table if not exists public\\.${table}\\b`));
  assert.match(migration, /auth_user_id uuid not null unique references auth\.users/);
  assert.match(migration, /unique \(scholar_id, content_type, source_record_id\)/);
  assert.match(migration, /unique \(owner_scholar_id, target_scholar_id\)/);
});

test("all private tables enable RLS and use owner-scoped checks", () => {
  for (const table of [
    "profiles", "scholar_public_identity", "scholar_slug_history",
    "scholar_visibility_settings", "scholar_network_settings", "scholar_metric_summaries",
    "scholar_content_records", "saved_scholars", "recently_viewed_scholars",
    "platform_settings", "browser_migration_runs", "scholar_audit_log",
  ]) assert.match(migration, new RegExp(`alter table public\\.${table} enable row level security`));
  assert.doesNotMatch(migration, /using\s*\(\s*true\s*\)/i);
  assert.match(migration, /auth_user_id = \(select auth\.uid\(\)\)/);
  assert.match(migration, /scholar_id = private\.current_scholar_id\(\)/);
  assert.match(migration, /owner_scholar_id = private\.current_scholar_id\(\)/);
  const profileGrant = migration.match(/grant update \(([^)]*)\) on public\.profiles/)?.[1] || "";
  assert.match(profileGrant, /display_name/);
  assert.doesNotMatch(profileGrant, /(?:^|,)\s*account_role\s*(?:,|$)/);
  assert.doesNotMatch(profileGrant, /(?:^|,)\s*status\s*(?:,|$)/);
});

test("security-definer projections are bounded and do not return auth identifiers", () => {
  const search = migration.slice(migration.indexOf("create or replace function public.search_scholar_network"), migration.indexOf("create or replace function public.set_saved_scholar"));
  assert.match(search, /private\.is_active_network_member\(\)/);
  assert.match(search, /least\(coalesce\(p_limit, 12\), 24\)/);
  assert.match(search, /p\.id <> v_viewer/);
  assert.match(search, /not p\.is_test_account/);
  assert.match(search, /p\.status = 'active'/);
  assert.match(search, /count\(\*\) over\(\)/);
  const returnedColumns = search.slice(search.indexOf("returns table"), search.indexOf("language plpgsql"));
  assert.doesNotMatch(returnedColumns, /auth_user_id|email/);
  assert.match(search, /fieldAudience,profilePhoto/);
  assert.match(search, /fieldAudience,researchInterests/);
  assert.match(migration, /revoke all on function public\.search_scholar_network[\s\S]*from public, anon/);
  assert.match(migration, /set search_path = ''/);
});

test("public resolution and Storage expose only visibility-approved projections", () => {
  const resolver = migration.slice(migration.indexOf("create or replace function public.resolve_public_scholar"), migration.indexOf("create or replace function private.can_view_visibility"));
  assert.doesNotMatch(resolver, /profilePhotoUrl|designation|affiliation|country|biography/);
  assert.match(migration, /public_asset_public_read/);
  assert.match(migration, /fieldAudience,profilePhoto}' = 'public'/);
  assert.match(migration, /public_asset_network_read/);
  assert.match(migration, /owner_id = \(select auth\.uid\(\)\)::text/);
  assert.match(migration, /allowed_mime_types/);
  assert.match(migration, /file_size_limit/);
  assert.match(migration, /'visibility', case when v_audience = 'owner' then v_visibility else '\{\}'::jsonb end/);
  assert.match(migration, /private\.can_view_visibility\(ns\.collaboration_visibility::text, v_audience\)/);
  assert.match(migration, /and p\.profile_photo_url = name/);
  assert.match(migration, /storage\.foldername\(name\)\)\[1\] = private\.current_scholar_id\(\)::text/);
});

test("live-search inputs and migration execution fail safely", () => {
  assert.match(migration, /private\.safe_filter_boolean/);
  assert.match(migration, /private\.safe_filter_integer/);
  assert.doesNotMatch(migration, /\(p_filters->>'(?:collaboration|scopus|orcid)'\)::boolean/);
  assert.doesNotMatch(migration, /\(p_filters->>'(?:minHIndex|minPublications)'\)::integer/);
  assert.match(migration, /migration_owner_all[\s\S]*private\.is_platform_owner\(\)/);
});

test("slug history, saved relationships and browser-local recent history are protected", async () => {
  const gateway = await read("../src/lib/scholarNetworkGateway.ts");
  assert.match(migration, /prevent_scholar_slug_reuse/);
  assert.match(migration, /public_slug_reserved_by_history/);
  assert.match(migration, /target_not_network_eligible/);
  assert.match(migration, /resolve_network_scholars\(p_targets uuid\[\]\)/);
  assert.match(gateway, /Privacy-first production choice/);
  assert.match(gateway, /recordLocalRecentlyViewed/);
  assert.match(gateway, /resolve_network_scholars/);
});

test("frontend configuration is public-key only and production fails closed", async () => {
  const [client, env, auth] = await Promise.all([
    read("../src/lib/supabaseClient.ts"),
    read("../.env.example"),
    read("../src/context/CurrentUserContext.tsx"),
  ]);
  assert.match(client, /VITE_SUPABASE_ANON_KEY|VITE_SUPABASE_PUBLISHABLE_KEY/);
  assert.match(client, /import\.meta\.env\.DEV[\s\S]*"local-development"[\s\S]*"unavailable"/);
  assert.doesNotMatch(env, /^VITE_.*(?:SERVICE_ROLE|PASSWORD|SECRET)=/im);
  assert.match(env, /VITE_SUPABASE_URL=/);
  assert.match(env, /VITE_SUPABASE_ANON_KEY=/);
  assert.match(auth, /Supabase configuration is required in production/);
  assert.match(auth, /import\("@\/lib\/localDevelopmentAuth"\)/);
  assert.doesNotMatch(auth, /demo1234|dr\.james@msu\.edu\.my|scholarivo_local_authenticated_session/);
});
