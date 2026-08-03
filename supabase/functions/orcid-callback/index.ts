import { appRedirect } from "../_shared/http.ts";
import { normalizeOrcidRecord, sha256 } from "../_shared/orcid.ts";
import { consumeOrcidState } from "../_shared/orcidState.ts";
import { planOrcidPublicationSync } from "../_shared/orcidPublications.ts";
import { serviceClient } from "../_shared/supabase.ts";

const timedFetch = (url: string, init: RequestInit) => {
  const controller = new AbortController(); const timeout = setTimeout(() => controller.abort(), 12_000);
  return fetch(url, { ...init, signal: controller.signal }).finally(() => clearTimeout(timeout));
};

Deno.serve(async request => {
  if (request.method !== "GET") return appRedirect("error");
  const url = new URL(request.url); const state = url.searchParams.get("state") || "";
  if (!state) return appRedirect("error");
  const admin = serviceClient();
  const now = new Date().toISOString();
  const stateRow = await consumeOrcidState(admin, await sha256(state));
  if (!stateRow) return appRedirect("expired");
  if (url.searchParams.get("error") === "access_denied") return appRedirect("denied");
  const code = url.searchParams.get("code");
  if (!code) return appRedirect("error");
  try {
    const base = Deno.env.get("ORCID_BASE_URL") || "https://sandbox.orcid.org";
    const tokenResponse = await timedFetch(new URL("/oauth/token", base).toString(), {
      method: "POST", headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: Deno.env.get("ORCID_CLIENT_ID") || "", client_secret: Deno.env.get("ORCID_CLIENT_SECRET") || "", grant_type: "authorization_code", redirect_uri: Deno.env.get("ORCID_REDIRECT_URI") || "", code }),
    });
    if (!tokenResponse.ok) return appRedirect("error");
    const token = await tokenResponse.json();
    const orcidId = String(token.orcid || "");
    if (!/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(orcidId)) return appRedirect("error");
    const { data: duplicate } = await admin.from("profiles").select("id").eq("orcid_id", orcidId).neq("id", stateRow.scholar_id).maybeSingle();
    if (duplicate) return appRedirect("duplicate");
    const api = Deno.env.get("ORCID_API_BASE_URL") || "https://pub.sandbox.orcid.org/v3.0";
    const recordResponse = await timedFetch(`${api}/${orcidId}/record`, { headers: { Accept: "application/json" } });
    if (!recordResponse.ok) return appRedirect("error");
    const normalized = normalizeOrcidRecord(orcidId, await recordResponse.json(), now);
    const publications = await admin.from("scholar_content_records")
      .select("id,source_record_id,payload,visibility,publication_status")
      .eq("scholar_id", stateRow.scholar_id).eq("content_type", "publication");
    if (publications.error) return appRedirect("error");
    normalized.importSummary = planOrcidPublicationSync(orcidId, normalized.works, (publications.data || []).map(row => ({
      id: row.id, sourceRecordId: row.source_record_id, payload: row.payload || {}, visibility: row.visibility, publicationStatus: row.publication_status,
    }))).summary;
    const { error } = await admin.from("profiles").update({
      orcid_id: orcidId, orcid_connected_at: now, orcid_review_snapshot: normalized,
      imported_profile_confirmed_at: null, orcid_excluded_put_codes: [], onboarding_status: "profile_review_pending", onboarding_step: 2,
    }).eq("id", stateRow.scholar_id).eq("auth_user_id", stateRow.auth_user_id).neq("onboarding_status", "completed");
    return error ? appRedirect(error.code === "23505" ? "duplicate" : "error") : appRedirect("connected");
  } catch { return appRedirect("error"); }
});
