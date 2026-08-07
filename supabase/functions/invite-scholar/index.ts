import { authenticatedUser, serviceClient } from "../_shared/supabase.ts";
import { buildInvitationOptions, resolveInvitationRedirectUrl } from "../_shared/invitationRedirect.ts";

const json = (body: unknown, status: number, origin: string | null) => new Response(
  JSON.stringify(body),
  {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      ...(origin ? {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Vary": "Origin",
      } : {}),
    },
  },
);

const configuredApp = () => {
  try {
    const url = new URL(Deno.env.get("APP_URL") || "");
    if (!/^https?:$/.test(url.protocol)) return null;
    return url;
  } catch {
    return null;
  }
};

const safeOrigin = (request: Request, appUrl: URL | null) => {
  const requestOrigin = request.headers.get("Origin");
  return requestOrigin && appUrl && requestOrigin === appUrl.origin ? requestOrigin : null;
};

const normalizedEmail = (value: unknown) => String(value || "").trim().toLowerCase();
const validEmail = (value: string) => value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const cleanName = (value: unknown) => String(value || "").trim().replace(/\s+/g, " ").slice(0, 120);
const finiteTtlHours = () => {
  const configured = Number(Deno.env.get("INVITE_ACCEPTANCE_TTL_HOURS") || "1");
  return Number.isFinite(configured) && configured >= 1 && configured <= 168 ? configured : 1;
};

Deno.serve(async request => {
  const appUrl = configuredApp();
  const origin = safeOrigin(request, appUrl);
  const redirectTo = appUrl
    ? resolveInvitationRedirectUrl(Deno.env.get("INVITE_REDIRECT_URL"), appUrl.toString())
    : null;
  if (request.method === "OPTIONS") {
    return origin ? json({ ok: true }, 200, origin) : json({ error: "origin_not_allowed" }, 403, null);
  }
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405, origin);
  if (!appUrl || !redirectTo) return json({ error: "invitation_unavailable" }, 503, origin);

  const user = await authenticatedUser(request);
  if (!user) return json({ error: "authentication_required" }, 401, origin);
  const admin = serviceClient();
  const { data: owner, error: ownerError } = await admin.from("profiles")
    .select("id,account_role,status")
    .eq("auth_user_id", user.id)
    .maybeSingle();
  if (ownerError || owner?.status !== "active" || !["platform_owner", "platform_admin"].includes(String(owner?.account_role))) {
    return json({ error: "owner_authorization_required" }, 403, origin);
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid_request" }, 400, origin);
  }
  const email = normalizedEmail(body.email);
  const displayName = cleanName(body.displayName);
  if (!validEmail(email) || !displayName) return json({ error: "invalid_request" }, 400, origin);

  const inviteOptions = buildInvitationOptions(redirectTo, displayName);
  console.info("scholar_invitation_redirect_resolved", {
    operation: "invite_user_by_email",
    redirectPath: new URL(inviteOptions.redirectTo).pathname,
    source: Deno.env.get("INVITE_REDIRECT_URL")?.trim() ? "invite_redirect_url" : "app_url_fallback",
  });
  const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, inviteOptions);
  if (inviteError || !invited.user?.id) {
    console.error("scholar_invitation_failed", {
      operation: "invite_user_by_email",
      code: String((inviteError as { code?: unknown } | null)?.code || "auth_invite_failed").slice(0, 80),
      status: Number((inviteError as { status?: unknown } | null)?.status || 0),
    });
    return json({ error: "invitation_failed" }, 503, origin);
  }

  const expiresAt = new Date(Date.now() + finiteTtlHours() * 60 * 60 * 1000).toISOString();
  const { error: recordError } = await admin.rpc("register_scholar_invitation", {
    p_invited_auth_user_id: invited.user.id,
    p_invited_by_scholar_id: owner.id,
    p_expires_at: expiresAt,
  });
  if (recordError) {
    console.error("scholar_invitation_failed", {
      operation: "register_scholar_invitation",
      code: String(recordError.code || "database_error").slice(0, 80),
      message: String(recordError.message || "record_failed").slice(0, 200),
      details: String(recordError.details || "").slice(0, 200),
      hint: String(recordError.hint || "").slice(0, 200),
    });
    return json({ error: "invitation_failed" }, 503, origin);
  }

  return json({ invited: true, expiresAt }, 200, origin);
});
