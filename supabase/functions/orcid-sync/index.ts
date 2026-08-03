import { corsHeaders, json } from "../_shared/http.ts";
import { synchronizeConnectedOrcidProfile } from "../_shared/orcidSyncRunner.ts";
import { authenticatedUser, serviceClient } from "../_shared/supabase.ts";

Deno.serve(async request => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const user = await authenticatedUser(request);
  if (!user) return json({ error: "authentication_required" }, 401);
  const admin = serviceClient();
  const { data: profile, error: profileError } = await admin.from("profiles")
    .select("id,orcid_id,orcid_connected_at,orcid_excluded_put_codes").eq("auth_user_id", user.id).single();
  if (profileError || !profile?.orcid_id || !profile.orcid_connected_at) return json({ error: "connected_orcid_required" }, 403);
  try {
    const outcome = await synchronizeConnectedOrcidProfile(admin, profile);
    if (outcome.status === "already_running") return json({ error: "orcid_sync_already_running" }, 409);
    if (outcome.status === "failed") return json({ error: "orcid_sync_failed" }, 503);
    return json(outcome.result);
  } catch (error) {
    console.error("orcid_sync_request_failed", { operation: "claim_orcid_sync", message: error instanceof Error ? error.message.slice(0, 160) : "unknown" });
    return json({ error: "orcid_sync_failed" }, 503);
  }
});
