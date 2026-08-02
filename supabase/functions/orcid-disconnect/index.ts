import { corsHeaders, json } from "../_shared/http.ts";
import { authenticatedUser, serviceClient } from "../_shared/supabase.ts";

Deno.serve(async request => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const user = await authenticatedUser(request);
  if (!user) return json({ error: "authentication_required" }, 401);
  const { data, error } = await serviceClient().from("profiles").update({
    orcid_id: null, orcid_connected_at: null, orcid_review_snapshot: null,
    onboarding_status: "identity_pending", onboarding_step: 1,
  }).eq("auth_user_id", user.id).neq("onboarding_status", "completed").is("imported_profile_confirmed_at", null).select("id").maybeSingle();
  if (error) return json({ error: "disconnect_failed" }, 500);
  if (!data) return json({ error: "confirmed_profile_protected" }, 409);
  return json({ disconnected: true });
});
