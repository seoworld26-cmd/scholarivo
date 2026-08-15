import { getSupabaseClient } from "@/lib/supabaseClient";
import type { GoogleScholarProfileIdentity } from "@/lib/onboarding";

export interface ScholarSyncSession { sessionId: string; challenge: string; expiresAt: string; provider?: "google_scholar" | "scopus"; externalId?: string; googleScholarUserId?: string; scopusAuthorId?: string }
export interface ScholarSyncEligibility { eligible: boolean; nextSyncAt: string | null; cooldownEnabled: boolean; cooldownHours: number }
export interface ScholarSyncReviewMatch {
  id: string; title: string; authors: string; source: string; year: number | null;
  citations: number | null; googleScholarUrl: string; matchedPubId?: string;
  confidence: "Possible Match" | "Unmatched"; status: string;
  reviewReason: string; persistedDraft: boolean; serverReview: true;
}
export interface ScholarSyncResult {
  citations: number; hIndex: number; i10Index: number; lastSyncedAt: string; nextSyncAt: string | null;
  syncStatus: "synced"; syncSource: "Scholarivo SyncLens"; publications: Record<string, unknown>[];
  reviewMatches: ScholarSyncReviewMatch[];
  publicationSummary: { received: number; matched: number; importedAsDraft: number; requiringReview: number };
}

export interface ScopusScholarSyncResult {
  citations: number | null; hIndex: number | null; documents: number | null; lastSyncedAt: string; nextSyncAt: string | null;
  syncStatus: "synced"; syncSource: "Scholarivo SyncLens"; provider: "scopus"; publications: Record<string, unknown>[];
  reviewMatches: ScholarSyncReviewMatch[];
  publicationSummary: { received: number; matched: number; importedAsDraft: number; requiringReview: number };
}

const scholarSyncFailureMessages: Record<string, string> = {
  authentication_required: "Sign in to Scholarivo before sending SyncLens data.",
  scholar_profile_required: "An active, completed scholar profile is required.",
  scopus_profile_required: "Scopus profile is not linked to this scholar account.",
  google_scholar_profile_required: "Google Scholar profile is not linked to this scholar account.",
  scopus_identity_mismatch: "Scopus author ID does not match this scholar account.",
  sync_session_expired: "The SyncLens session expired. Scan the profile and send again.",
  invalid_scopus_scholarsync_payload: "The Scopus payload is invalid or incomplete.",
  invalid_scholarsync_payload: "The Google Scholar payload is invalid or incomplete.",
  database_persistence_failed: "Scholarivo could not persist the sync in the database.",
  scholarsync_unavailable: "The ScholarSync Edge Function is unavailable.",
  scholarsync_cooldown_active: "ScholarSync cooldown is active for this source.",
};

async function scholarSyncFailure(error: any, data: any, fallback: string): Promise<Error> {
  let code = typeof data?.error === "string" ? data.error : "";
  if (!code && error?.context?.clone) {
    try { code = String((await error.context.clone().json())?.error || ""); } catch { /* non-JSON function failure */ }
  }
  return new Error(scholarSyncFailureMessages[code] || fallback);
}

export async function createScholarSyncSession(provider: "google_scholar" | "scopus" = "google_scholar"): Promise<ScholarSyncSession> {
  const client = getSupabaseClient();
  if (!client) throw new Error("ScholarSync requires configured Supabase.");
  const { data, error } = await client.functions.invoke("scholarsync-session", { body: { action: "create", provider } });
  if (error || !data?.sessionId) throw await scholarSyncFailure(error, data, "ScholarSync session could not be created.");
  return data as ScholarSyncSession;
}

export async function loadScholarSyncEligibility(): Promise<ScholarSyncEligibility> {
  const client = getSupabaseClient();
  if (!client) throw new Error("ScholarSync requires configured Supabase.");
  const { data, error } = await client.functions.invoke("scholarsync-session", { body: { action: "status" } });
  if (error || typeof data?.eligible !== "boolean") throw new Error("ScholarSync availability could not be loaded.");
  return {
    eligible: data.eligible, nextSyncAt: data.nextSyncAt || null,
    cooldownEnabled: data.cooldownEnabled !== false, cooldownHours: Number(data.cooldownHours || 0),
  };
}

export async function submitScholarSyncPayload(session: ScholarSyncSession, payload: unknown): Promise<ScholarSyncResult> {
  const client = getSupabaseClient();
  if (!client) throw new Error("ScholarSync requires configured Supabase.");
  const { data, error } = await client.functions.invoke("scholarsync-submit", {
    body: { sessionId: session.sessionId, challenge: session.challenge, payload },
  });
  if (error || data?.syncStatus !== "synced") throw await scholarSyncFailure(error, data, "ScholarSync payload was rejected.");
  return data as ScholarSyncResult;
}

export async function submitScopusScholarSyncPayload(session: ScholarSyncSession, payload: unknown): Promise<ScopusScholarSyncResult> {
  const client = getSupabaseClient();
  if (!client) throw new Error("ScholarSync requires configured Supabase.");
  const { data, error } = await client.functions.invoke("scholarsync-submit", {
    body: { sessionId: session.sessionId, challenge: session.challenge, payload },
  });
  if (error || data?.syncStatus !== "synced" || data?.provider !== "scopus") throw await scholarSyncFailure(error, data, "Scopus ScholarSync payload was rejected.");
  return data as ScopusScholarSyncResult;
}

export async function saveOwnResearchIdentityLinks(googleScholarProfile: string, scopusProfile: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error("Research identities require configured Supabase.");
  const { error } = await client.rpc("save_own_research_identity_links", {
    p_google_scholar_profile: googleScholarProfile.trim() || null,
    p_scopus_profile: scopusProfile.trim() || null,
  });
  if (error) throw new Error("Use a valid Google Scholar profile URL and Scopus Author ID or profile URL.");
}

export async function saveOwnGoogleScholarIdentity(identity: GoogleScholarProfileIdentity): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error("Google Scholar identity requires configured Supabase.");
  const { error } = await client.rpc("save_own_google_scholar_identity", {
    p_profile_url: identity.normalizedUrl,
    p_user_id: identity.userId,
  });
  if (error) throw new Error("The Google Scholar profile could not be saved.");
}

export async function loadScholarSyncReviewMatches(provider: "google_scholar" | "scopus" = "google_scholar"): Promise<ScholarSyncReviewMatch[]> {
  const client = getSupabaseClient();
  if (!client) return [];
  const { data, error } = await client.from("scholarsync_publication_reviews")
    .select("id,incoming_payload,review_reason,publication_record_id,matched_publication_record_id")
    .eq("status", "pending").eq("provider", provider).order("created_at", { ascending: true });
  if (error) throw new Error("ScholarSync review matches could not be loaded.");
  const matchedIds = [...new Set((data || []).map((row: any) => row.matched_publication_record_id).filter(Boolean))];
  let matchedPayloads = new Map<string, Record<string, unknown>>();
  if (matchedIds.length > 0) {
    const related = await client.from("scholar_content_records").select("id,payload").in("id", matchedIds);
    if (related.error) throw new Error("ScholarSync canonical matches could not be loaded.");
    matchedPayloads = new Map((related.data || []).map((row: any) => [String(row.id), row.payload || {}]));
  }
  return (data || []).map((row: any) => ({
    id: String(row.id), title: String(row.incoming_payload?.title || "Unknown Title"),
    authors: String(row.incoming_payload?.authors || ""), source: String(row.incoming_payload?.sourceTitle || ""),
    year: row.incoming_payload?.year == null ? null : Number(row.incoming_payload.year),
    citations: row.incoming_payload?.citations == null ? null : Number(row.incoming_payload.citations),
    googleScholarUrl: String(row.incoming_payload?.googleScholarUrl || row.incoming_payload?.scopusUrl || ""),
    matchedPubId: row.review_reason === "possible_match"
      ? String(matchedPayloads.get(String(row.matched_publication_record_id))?.id || "") || undefined : undefined,
    confidence: row.review_reason === "possible_match" ? "Possible Match" : "Unmatched",
    status: row.review_reason === "new_publication" ? "New publication" : "Needs Review",
    reviewReason: String(row.review_reason), persistedDraft: row.review_reason === "new_publication", serverReview: true,
  }));
}

export async function rejectScholarSyncReview(reviewId: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  const { error } = await client.from("scholarsync_publication_reviews")
    .update({ status: "rejected", reviewed_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq("id", reviewId);
  if (error) throw new Error("The ScholarSync review could not be dismissed.");
}

export async function publishOwnScholarSyncDrafts(reviewIds: string[]): Promise<{
  published: number; publicationCount: number; publications: Record<string, unknown>[];
}> {
  const client = getSupabaseClient();
  if (!client || reviewIds.length === 0) throw new Error("Select at least one draft publication.");
  const { data, error } = await client.rpc("publish_own_scholarsync_drafts", { p_review_ids: reviewIds });
  if (error || !data || typeof data.published !== "number") {
    throw new Error("Selected ScholarSync drafts could not be published.");
  }
  return {
    published: Number(data.published), publicationCount: Number(data.publicationCount || 0),
    publications: Array.isArray(data.publications) ? data.publications : [],
  };
}
