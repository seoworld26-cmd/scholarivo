import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";

const required = [
  "SUPABASE_STAGING_URL",
  "SUPABASE_STAGING_ANON_KEY",
  "SCHOLAR_A_EMAIL",
  "SCHOLAR_A_PASSWORD",
  "SCHOLAR_B_EMAIL",
  "SCHOLAR_B_PASSWORD",
  "SCHOLAR_D_EMAIL",
  "SCHOLAR_D_PASSWORD",
];

const missing = required.filter(name => !String(process.env[name] || "").trim());
if (missing.length) {
  throw new Error(`Staging validation is blocked. Missing environment variables: ${missing.join(", ")}`);
}
if (process.env.SUPABASE_STAGING_CONFIRM !== "SCHOLARIVO STAGING") {
  throw new Error("Refusing to run without SUPABASE_STAGING_CONFIRM=SCHOLARIVO STAGING.");
}

const url = process.env.SUPABASE_STAGING_URL;
const anonKey = process.env.SUPABASE_STAGING_ANON_KEY;
const projectRef = new URL(url).hostname.split(".")[0];
if (!/^[a-z0-9-]+$/.test(projectRef)) throw new Error("The staging Supabase URL is invalid.");
if (projectRef === String(process.env.SUPABASE_PRODUCTION_PROJECT_REF || "").trim()) {
  throw new Error("Refusing to run against the configured production project reference.");
}

const makeClient = () => createClient(url, anonKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});
const anonymous = makeClient();
const scholarA = makeClient();
const scholarB = makeClient();
const scholarD = makeClient();
const results = [];

const check = async (name, operation) => {
  try {
    await operation();
    results.push({ name, status: "PASS" });
  } catch (error) {
    results.push({ name, status: "FAIL", detail: error instanceof Error ? error.message : "Unknown failure" });
  }
};

const login = async (client, emailName, passwordName) => {
  const { data, error } = await client.auth.signInWithPassword({
    email: process.env[emailName],
    password: process.env[passwordName],
  });
  assert.ifError(error);
  assert.ok(data.session, "Expected a real authenticated Supabase session.");
};

await Promise.all([
  login(scholarA, "SCHOLAR_A_EMAIL", "SCHOLAR_A_PASSWORD"),
  login(scholarB, "SCHOLAR_B_EMAIL", "SCHOLAR_B_PASSWORD"),
  login(scholarD, "SCHOLAR_D_EMAIL", "SCHOLAR_D_PASSWORD"),
]);

const ownProfile = async client => {
  const { data: userData, error: userError } = await client.auth.getUser();
  assert.ifError(userError);
  const { data, error } = await client
    .from("profiles")
    .select("id,auth_user_id,account_role,status,onboarding_status,display_name")
    .eq("auth_user_id", userData.user.id)
    .single();
  assert.ifError(error);
  return data;
};

const [profileA, profileB, profileD] = await Promise.all([
  ownProfile(scholarA),
  ownProfile(scholarB),
  ownProfile(scholarD),
]);

await check("Muhammad Ahmad is unique and canonical", async () => {
  const { data, error } = await scholarA
    .from("scholar_public_identity")
    .select("scholar_id,public_slug")
    .eq("scholar_id", profileA.id)
    .single();
  assert.ifError(error);
  assert.equal(data.public_slug, "muhammad-ahmad");
  assert.equal(profileA.account_role, "platform_owner");
  assert.equal(profileA.status, "active");
});

await check("Sarah Hassan is active and canonical", async () => {
  const { data, error } = await scholarB
    .from("scholar_public_identity")
    .select("scholar_id,public_slug")
    .eq("scholar_id", profileB.id)
    .single();
  assert.ifError(error);
  assert.equal(data.public_slug, "sarah-hassan");
  assert.equal(profileB.account_role, "scholar");
  assert.equal(profileB.status, "active");
});

await check("Anonymous receives only bounded Public projection", async () => {
  const { data, error } = await anonymous.rpc("resolve_scholar_bundle", { p_slug: "muhammad-ahmad" });
  assert.ifError(error);
  assert.equal(data.audience, "public");
  assert.deepEqual(data.visibility, {});
  assert.equal("authUserId" in data.identity, false);
  assert.equal("email" in data.identity, false);
});

await check("Anonymous Network directory access is denied", async () => {
  const { error } = await anonymous.rpc("search_scholar_network", {
    p_query: "", p_filters: {}, p_sort: "recommended", p_limit: 12, p_offset: 0,
  });
  assert.ok(error, "Anonymous Network search unexpectedly succeeded.");
});

await check("Active scholar receives Network but not raw settings", async () => {
  const { data, error } = await scholarB.rpc("resolve_scholar_bundle", { p_slug: "muhammad-ahmad" });
  assert.ifError(error);
  assert.equal(data.audience, "network");
  assert.deepEqual(data.visibility, {});
});

await check("Owner receives own owner projection", async () => {
  const { data, error } = await scholarA.rpc("resolve_scholar_bundle", { p_slug: "muhammad-ahmad" });
  assert.ifError(error);
  assert.equal(data.audience, "owner");
});

await check("Platform owner receives only Network projection for Sarah", async () => {
  const { data, error } = await scholarA.rpc("resolve_scholar_bundle", { p_slug: "sarah-hassan" });
  assert.ifError(error);
  assert.equal(data.audience, "network");
  assert.deepEqual(data.visibility, {});
});

await check("Suspended scholar has no Network access", async () => {
  assert.equal(profileD.status, "suspended");
  const { error } = await scholarD.rpc("search_scholar_network", {
    p_query: "", p_filters: {}, p_sort: "recommended", p_limit: 12, p_offset: 0,
  });
  assert.ok(error, "Suspended scholar unexpectedly received Network results.");
});

await check("Cross-scholar profile update is denied", async () => {
  const { data, error } = await scholarB
    .from("profiles")
    .update({ biography: "UNAUTHORISED" })
    .eq("id", profileA.id)
    .select("id");
  assert.ok(error || !data?.length, "Cross-scholar profile update unexpectedly succeeded.");
});

await check("Cross-scholar slug update is denied", async () => {
  const { data, error } = await scholarB
    .from("scholar_public_identity")
    .update({ public_slug: "unauthorised-slug" })
    .eq("scholar_id", profileA.id)
    .select("scholar_id");
  assert.ok(error || !data?.length, "Cross-scholar slug update unexpectedly succeeded.");
});

await check("Cross-scholar visibility update is denied", async () => {
  const { data, error } = await scholarB
    .from("scholar_visibility_settings")
    .update({ settings_json: {} })
    .eq("scholar_id", profileA.id)
    .select("scholar_id");
  assert.ok(error || !data?.length, "Cross-scholar visibility update unexpectedly succeeded.");
});

await check("Self-save is rejected", async () => {
  const { error } = await scholarA.rpc("set_saved_scholar", { p_target: profileA.id, p_saved: true });
  assert.ok(error, "Self-save unexpectedly succeeded.");
});

await check("Saved Scholar is idempotent and owner-scoped", async () => {
  const first = await scholarA.rpc("set_saved_scholar", { p_target: profileB.id, p_saved: true });
  assert.ifError(first.error);
  const second = await scholarA.rpc("set_saved_scholar", { p_target: profileB.id, p_saved: true });
  assert.ifError(second.error);
  const { data, error } = await scholarA.rpc("list_saved_network_scholars");
  assert.ifError(error);
  assert.equal(data.filter(row => row.scholar_id === profileB.id).length, 1);
});

await check("Ordinary scholar cannot write platform settings", async () => {
  const { error } = await scholarB.from("platform_settings").upsert({
    key: "scholar_network",
    value_json: { networkEnabled: false },
    public_readable: true,
    updated_by: profileB.id,
  });
  assert.ok(error, "Ordinary scholar platform-setting write unexpectedly succeeded.");
});

await check("Ordinary scholar cannot create browser migration runs", async () => {
  const { error } = await scholarB.from("browser_migration_runs").insert({
    scholar_id: profileB.id,
    migration_version: 999,
    source_checksum: `denial-test-${Date.now()}`,
    status: "started",
  });
  assert.ok(error, "Ordinary scholar migration-run write unexpectedly succeeded.");
});

await check("Private Storage rejects cross-folder upload", async () => {
  const path = `${profileA.id}/cross-folder-denial-${Date.now()}.pdf`;
  const { error } = await scholarB.storage
    .from("scholar-private-files")
    .upload(path, new Uint8Array([37, 80, 68, 70]), { contentType: "application/pdf" });
  assert.ok(error, "Cross-folder private upload unexpectedly succeeded.");
});

await check("Owner private Storage round-trip succeeds", async () => {
  const path = `${profileB.id}/private-owner-test-${Date.now()}.pdf`;
  const upload = await scholarB.storage
    .from("scholar-private-files")
    .upload(path, new Uint8Array([37, 80, 68, 70]), { contentType: "application/pdf" });
  assert.ifError(upload.error);
  const download = await scholarB.storage.from("scholar-private-files").download(path);
  assert.ifError(download.error);
  const anonymousDownload = await anonymous.storage.from("scholar-private-files").download(path);
  assert.ok(anonymousDownload.error, "Anonymous private-file download unexpectedly succeeded.");
  const otherDownload = await scholarA.storage.from("scholar-private-files").download(path);
  assert.ok(otherDownload.error, "Another scholar's private-file download unexpectedly succeeded.");
  const removal = await scholarB.storage.from("scholar-private-files").remove([path]);
  assert.ifError(removal.error);
});

await Promise.all([
  scholarA.auth.signOut(),
  scholarB.auth.signOut(),
  scholarD.auth.signOut(),
]);

const failed = results.filter(result => result.status === "FAIL");
for (const result of results) {
  console.log(`${result.status}: ${result.name}${result.detail ? ` — ${result.detail}` : ""}`);
}
console.log(`Staging project: ${projectRef.slice(0, 3)}…${projectRef.slice(-3)}`);
console.log(`Result: ${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) process.exitCode = 1;
