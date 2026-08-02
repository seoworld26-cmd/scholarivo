import { corsHeaders, json } from "../_shared/http.ts";
import { randomState, sha256 } from "../_shared/orcid.ts";
import { authenticatedUser, serviceClient } from "../_shared/supabase.ts";

Deno.serve(async request => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const user = await authenticatedUser(request);
  if (!user) return json({ error: "authentication_required" }, 401);
  const admin = serviceClient();
  const { data: profile } = await admin.from("profiles").select("id,onboarding_status").eq("auth_user_id", user.id).single();
  if (!profile || profile.onboarding_status === "completed") return json({ error: "incomplete_scholar_required" }, 403);
  const state = randomState();
  const { error } = await admin.schema("private").from("orcid_oauth_states").insert({
    state_hash: await sha256(state), scholar_id: profile.id, auth_user_id: user.id,
    expires_at: new Date(Date.now() + 10 * 60_000).toISOString(),
  });
  if (error) return json({ error: "state_creation_failed" }, 503);
  const base = Deno.env.get("ORCID_BASE_URL") || "https://sandbox.orcid.org";
  const authorizationUrl = new URL("/oauth/authorize", base);
  authorizationUrl.searchParams.set("client_id", Deno.env.get("ORCID_CLIENT_ID") || "");
  authorizationUrl.searchParams.set("response_type", "code");
  authorizationUrl.searchParams.set("scope", "/authenticate");
  authorizationUrl.searchParams.set("redirect_uri", Deno.env.get("ORCID_REDIRECT_URI") || "");
  authorizationUrl.searchParams.set("state", state);
  return json({ authorizationUrl: authorizationUrl.toString(), expiresIn: 600 });
});
