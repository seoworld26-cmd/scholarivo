import { corsHeaders, json } from "../_shared/http.ts";
import { googleScholarUserId, metric, normalizeScholarSyncPublications, sha256 } from "../_shared/scholarSync.ts";
import { authenticatedUser, serviceClient } from "../_shared/supabase.ts";

Deno.serve(async request => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const user = await authenticatedUser(request);
  if (!user) return json({ error: "authentication_required" }, 401);

  let body: Record<string, any>;
  try { body = await request.json(); } catch { return json({ error: "invalid_request" }, 400); }
  const sessionId = typeof body.sessionId === "string" ? body.sessionId : "";
  const challenge = typeof body.challenge === "string" ? body.challenge : "";
  const payload = body.payload && typeof body.payload === "object" ? body.payload : null;
  const profilePayload = payload?.profile;
  const externalId = googleScholarUserId(profilePayload?.profileUrl || profilePayload?.url);
  const citations = metric(profilePayload?.totalCitations);
  const hIndex = metric(profilePayload?.hIndex);
  const i10Index = metric(profilePayload?.i10Index);
  const publications = normalizeScholarSyncPublications(payload?.publications);
  const publicationIdentityMismatch = publications?.some(item =>
    item.sourceKey.includes(":") && item.googleScholarUrl && !item.sourceKey.startsWith(`${externalId}:`));
  if (!/^[0-9a-f-]{36}$/i.test(sessionId) || !/^[a-f0-9]{64}$/i.test(challenge)
    || !externalId || citations === null || hIndex === null || i10Index === null || !publications || publicationIdentityMismatch) {
    return json({ error: "invalid_scholarsync_payload" }, 400);
  }

  const admin = serviceClient();
  const { data: profile } = await admin.from("profiles").select("id")
    .eq("auth_user_id", user.id).eq("status", "active").single();
  if (!profile) return json({ error: "scholar_profile_required" }, 403);

  const syncedAt = typeof payload.exportedAt === "string" && !Number.isNaN(Date.parse(payload.exportedAt))
    ? new Date(payload.exportedAt).toISOString() : new Date().toISOString();
  console.info("scholarsync_submit_received", {
    operation: "persist_complete_sync", scholarId: profile.id,
    googleScholarUserId: externalId, publicationCount: publications.length,
    citations, hIndex, i10Index,
  });
  const { data, error } = await admin.rpc("consume_scholarsync_publication_session", {
    p_session_id: sessionId, p_scholar_id: profile.id,
    p_challenge_hash: await sha256(challenge), p_google_scholar_user_id: externalId,
    p_citation_count: citations, p_h_index: hIndex, p_i10_index: i10Index, p_synced_at: syncedAt,
    p_publications: publications,
  });
  if (error || !data) {
    console.error("scholarsync_submit_failed", { operation: "consume_session", code: error?.code, message: error?.message, details: error?.details, hint: error?.hint });
    return json({ error: "scholarsync_rejected" }, 409);
  }
  const result = data;
  return json({
    citations: Number(result.citationCount), hIndex: Number(result.hIndex),
    i10Index: Number(result.i10Index), lastSyncedAt: result.lastSyncedAt,
    nextSyncAt: result.nextSyncAt, syncStatus: result.syncStatus,
    syncSource: "Scholarivo SyncLens", publications: result.publications,
    reviewMatches: result.reviewMatches, publicationSummary: result.publicationSummary,
  });
});
