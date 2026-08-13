import { corsHeaders, json } from "../_shared/http.ts";
import { authenticatedUser, serviceClient } from "../_shared/supabase.ts";

Deno.serve(async request => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const user = await authenticatedUser(request);
  if (!user) return json({ error: "authentication_required" }, 401);
  const admin = serviceClient();
  const { data: owner } = await admin.from("profiles").select("account_role,status")
    .eq("auth_user_id", user.id).single();
  if (owner?.status !== "active" || owner.account_role !== "platform_owner") {
    return json({ error: "owner_authorization_required" }, 403);
  }
  return json({ developmentOverrideActive: Deno.env.get("SCHOLARSYNC_DEV_COOLDOWN_BYPASS") === "true" });
});
