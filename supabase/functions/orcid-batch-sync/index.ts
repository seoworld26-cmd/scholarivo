import { runOrcidSyncBatch, selectConnectedOrcidProfiles, type OrcidBatchMode } from "../_shared/orcidBatchService.ts";
import { corsHeaders, json } from "../_shared/http.ts";
import { authenticatedUser, serviceClient } from "../_shared/supabase.ts";

const isUuid = (value: unknown) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || ""));
const sha256 = async (value: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
const equalBytes = (left: Uint8Array, right: Uint8Array) => {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index++) difference |= left[index] ^ right[index];
  return difference === 0;
};
const isScheduledServiceRequest = async (request: Request) => {
  const provided = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const expected = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  return Boolean(provided && expected) && equalBytes(await sha256(provided), await sha256(expected));
};

Deno.serve(async request => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const admin = serviceClient();
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return json({ error: "invalid_request" }, 400); }
  const action = String(body.action || "");

  if (action === "scheduled_due") {
    if (!await isScheduledServiceRequest(request)) return json({ error: "owner_authorization_required" }, 403);
    if (Deno.env.get("ORCID_DAILY_SYNC_ENABLED") !== "true") return json({ error: "automatic_sync_disabled" }, 409);
    const summary = await runOrcidSyncBatch(admin, { mode: "due", requestedBy: null });
    return summary ? json(summary) : json({ error: "batch_already_running" }, 409);
  }

  const user = await authenticatedUser(request);
  if (!user) return json({ error: "authentication_required" }, 401);
  const { data: owner, error: ownerError } = await admin.from("profiles")
    .select("id,account_role,status").eq("auth_user_id", user.id).single();
  if (ownerError || owner?.status !== "active" || !["platform_owner", "platform_admin"].includes(owner?.account_role)) {
    return json({ error: "owner_authorization_required" }, 403);
  }

  if (action === "list") {
    const profiles = await selectConnectedOrcidProfiles(admin, "all");
    return json({ accounts: profiles.map((profile: any) => ({
      scholarId: profile.id, displayName: String(profile.display_name || "Scholar"), orcidId: profile.orcid_id,
      lastSyncAt: profile.orcid_last_sync_at, lastSuccessAt: profile.orcid_last_success_at,
      syncStatus: profile.orcid_last_sync_status || "never", syncError: profile.orcid_sync_error,
      nextSyncAt: profile.orcid_next_sync_at, autoSyncEnabled: profile.orcid_auto_sync_enabled === true,
    })) });
  }

  let mode: OrcidBatchMode;
  let selectedScholarId: string | undefined;
  if (action === "sync_selected" && isUuid(body.scholarId)) {
    mode = "selected"; selectedScholarId = String(body.scholarId);
  } else if (action === "sync_all") {
    mode = "all";
  } else {
    return json({ error: "invalid_request" }, 400);
  }
  try {
    const summary = await runOrcidSyncBatch(admin, { mode, requestedBy: owner.id, selectedScholarId });
    return summary ? json(summary) : json({ error: "batch_already_running" }, 409);
  } catch (error) {
    console.error("orcid_batch_failed", {
      operation: "run_orcid_sync_batch",
      message: error instanceof Error ? error.message.replace(/[A-Za-z0-9_-]{40,}/g, "[redacted]").slice(0, 200) : "unknown",
    });
    return json({ error: "orcid_batch_failed" }, 503);
  }
});
