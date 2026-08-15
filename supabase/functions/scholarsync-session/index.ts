import { corsHeaders, json } from "../_shared/http.ts";
import { randomChallenge, SCHOLARSYNC_SESSION_TTL_MS, sha256 } from "../_shared/scholarSync.ts";
import { scopusAuthorId } from "../_shared/scopusSync.ts";
import { authenticatedUser, serviceClient } from "../_shared/supabase.ts";

Deno.serve(async request => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const user = await authenticatedUser(request);
  if (!user) return json({ error: "authentication_required" }, 401);
  let action = "create";
  let provider: "google_scholar" | "scopus" = "google_scholar";
  try {
    const body = await request.json();
    action = body?.action === "status" ? "status" : "create";
    provider = body?.provider === "scopus" ? "scopus" : "google_scholar";
  } catch { /* empty legacy request remains create */ }

  const admin = serviceClient();
  const { data: profile } = await admin.from("profiles")
    .select("id,status,onboarding_status,google_scholar_profile_url,google_scholar_user_id,scopus_profile").eq("auth_user_id", user.id).single();
  if (!profile || profile.status !== "active" || profile.onboarding_status !== "completed") {
    return json({ error: "scholar_profile_required" }, 403);
  }
  let { data: identity } = await admin.from("scholar_research_identities")
    .select("external_id,connected").eq("scholar_id", profile.id)
    .eq("provider", provider).maybeSingle();
  if (!identity) {
    const legacyExternalId = provider === "scopus" ? scopusAuthorId(profile.scopus_profile)
      : (/^[A-Za-z0-9_-]{6,64}$/.test(profile.google_scholar_user_id || "")
        && String(profile.google_scholar_profile_url || "").includes(`user=${profile.google_scholar_user_id}`)
        ? profile.google_scholar_user_id : null);
    if (legacyExternalId) {
      const profileUrl = provider === "scopus"
        ? `https://www.scopus.com/authid/detail.uri?authorId=${legacyExternalId}`
        : `https://scholar.google.com/citations?user=${legacyExternalId}&hl=en`;
      const repaired = await admin.from("scholar_research_identities").insert({
        scholar_id:profile.id,provider,external_id:legacyExternalId,profile_url:profileUrl,
        connected:true,source:"onboarding",
      }).select("external_id,connected").maybeSingle();
      if (!repaired.error) identity = repaired.data;
      else {
        const existing = await admin.from("scholar_research_identities").select("external_id,connected")
          .eq("scholar_id",profile.id).eq("provider",provider).maybeSingle();
        identity = existing.data;
      }
    }
  }
  const validIdentity = provider === "scopus" ? /^\d{8,12}$/.test(identity?.external_id || "")
    : /^[A-Za-z0-9_-]{6,64}$/.test(identity?.external_id || "");
  if (!identity?.connected || !validIdentity) {
    return json({ error: provider === "scopus" ? "scopus_profile_required" : "google_scholar_profile_required" }, 409);
  }

  const [{ data: metricSummary }, { data: settingRow }] = await Promise.all([
    admin.from("scholar_metric_summaries").select("google_scholar_next_sync_at,scopus_next_sync_at").eq("scholar_id", profile.id).maybeSingle(),
    admin.from("platform_settings").select("value_json").eq("key", "scholarsync").maybeSingle(),
  ]);
  const setting = settingRow?.value_json && typeof settingRow.value_json === "object"
    ? settingRow.value_json as Record<string, unknown> : {};
  const cooldownEnabled = setting.cooldownEnabled !== false;
  const configuredHours = Number(setting.cooldownHours);
  const cooldownHours = Number.isInteger(configuredHours) && configuredHours >= 0 && configuredHours <= 8760
    ? configuredHours : 72;
  const configuredBypass = Deno.env.get("SCHOLARSYNC_DEV_COOLDOWN_BYPASS") === "true";
  let localApplication = false;
  try { localApplication = new URL(Deno.env.get("APP_URL") || "").hostname === "localhost"; } catch { /* fail closed */ }
  const bypassCooldown = configuredBypass && localApplication;
  const nextSyncAt = provider === "scopus" ? metricSummary?.scopus_next_sync_at : metricSummary?.google_scholar_next_sync_at;
  const cooldownActive = !bypassCooldown && cooldownEnabled && cooldownHours > 0
    && Boolean(nextSyncAt) && Date.parse(nextSyncAt) > Date.now();
  if (action === "status") {
    return json({
      eligible: !cooldownActive,
      nextSyncAt: cooldownActive ? nextSyncAt : null,
      cooldownEnabled: cooldownEnabled && !bypassCooldown,
      cooldownHours,
    });
  }
  if (cooldownActive) {
    return json({ error: "scholarsync_cooldown_active", nextSyncAt }, 429);
  }

  const challenge = randomChallenge();
  const expiresAt = new Date(Date.now() + SCHOLARSYNC_SESSION_TTL_MS).toISOString();
  const { data: session, error } = await admin.from("scholarsync_sessions").insert({
    scholar_id: profile.id,
    challenge_hash: await sha256(challenge),
    google_scholar_user_id: identity.external_id,
    provider,
    external_id: identity.external_id,
    expires_at: expiresAt,
  }).select("id").single();
  if (error || !session) {
    console.error("scholarsync_session_failed", { operation: "create_session", code: error?.code, message: error?.message, details: error?.details, hint: error?.hint });
    return json({ error: "scholarsync_unavailable" }, 503);
  }
  return json({ sessionId: session.id, challenge, expiresAt, provider, externalId: identity.external_id,
    googleScholarUserId: provider === "google_scholar" ? identity.external_id : undefined,
    scopusAuthorId: provider === "scopus" ? identity.external_id : undefined });
});
