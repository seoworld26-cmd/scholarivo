import { getSupabaseClient } from "@/lib/supabaseClient";
import type { GoogleScholarProfileIdentity, OrcidReviewProfile } from "@/lib/onboarding";

export interface SaveOnboardingIdentityInput {
  googleScholar: GoogleScholarProfileIdentity | null;
  skipGoogleScholar: boolean;
}

const friendlyFunctionError = (message = "") => {
  if (message.includes("duplicate_orcid")) return "This ORCID iD is already connected to another Scholarivo account. Please sign in to that account or contact Scholarivo support.";
  if (message.includes("expired_state")) return "This ORCID connection expired. Please connect again.";
  if (message.includes("invalid_state") || message.includes("state_")) return "The ORCID connection could not be verified. Please connect again.";
  return "ORCID is temporarily unavailable. Please try again.";
};

export async function beginOrcidConnection(): Promise<string> {
  const client = getSupabaseClient();
  if (!client) throw new Error("ORCID connection requires the configured Supabase sandbox.");
  const { data, error } = await client.functions.invoke("orcid-authorize", { body: {} });
  if (error || typeof data?.authorizationUrl !== "string") throw new Error(friendlyFunctionError(error?.message));
  return data.authorizationUrl;
}

export async function loadOnboardingReview(): Promise<OrcidReviewProfile | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data, error } = await client.rpc("get_own_orcid_onboarding_review");
  if (error) throw new Error("Your ORCID review could not be restored. Try again.");
  return (data as OrcidReviewProfile | null) || null;
}

export async function confirmOrcidReview(input: Pick<OrcidReviewProfile, "fullName" | "affiliation" | "country" | "researchAreas" | "works">): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error("Supabase onboarding is unavailable.");
  const { error } = await client.rpc("confirm_own_orcid_onboarding_review", { p_review: input });
  if (error) throw new Error("Your reviewed profile could not be saved. Check your full name and try again.");
}

export async function saveOptionalResearchProfiles(input: { googleScholar: GoogleScholarProfileIdentity; scopus: string }): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error("Supabase onboarding is unavailable.");
  const { error } = await client.rpc("save_own_optional_research_profiles", {
    p_google_scholar_profile_url: input.googleScholar?.normalizedUrl || null,
    p_google_scholar_user_id: input.googleScholar?.userId || null,
    p_scopus_profile: input.scopus || null,
  });
  if (error) throw new Error("Your Google Scholar profile could not be saved. Check the profile URL and try again.");
}

export async function completeOnboarding(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error("Supabase onboarding is unavailable.");
  const { error } = await client.rpc("complete_own_onboarding_after_verified_identity");
  if (error) throw new Error("Confirm your reviewed ORCID profile and add a valid Google Scholar profile before completing setup.");
}

export async function disconnectPendingOrcid(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error("Supabase onboarding is unavailable.");
  const { error } = await client.functions.invoke("orcid-disconnect", { body: {} });
  if (error) throw new Error("The pending ORCID connection could not be cancelled.");
}

export interface OrcidSyncResult {
  worksFound: number;
  worksAdded: number;
  worksMatched: number;
  worksUpdated: number;
  worksRequiringReview: number;
  failedItems?: number;
  lastSuccessfulSyncAt: string;
  publications: Record<string, unknown>[];
}

export async function syncOrcidPublications(): Promise<OrcidSyncResult> {
  const client = getSupabaseClient();
  if (!client) throw new Error("ORCID synchronization requires configured Supabase.");
  const { data, error } = await client.functions.invoke("orcid-sync", { body: {} });
  if (error || !data || typeof data.worksFound !== "number") throw new Error("ORCID publications could not be synchronized. Try again later.");
  return data as OrcidSyncResult;
}

export async function saveOnboardingIdentity(input: SaveOnboardingIdentityInput): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error("Supabase onboarding is unavailable.");
  if (!input.skipGoogleScholar && !input.googleScholar) {
    throw new Error("Add a valid Google Scholar profile or choose to skip it for now.");
  }

  const { error } = await client.rpc("save_own_onboarding_identity", {
    p_google_scholar_profile_url: input.googleScholar?.normalizedUrl || null,
    p_google_scholar_user_id: input.googleScholar?.userId || null,
    p_skip_google_scholar: input.skipGoogleScholar,
  });
  if (error) throw new Error("Your research identity progress could not be saved. Try again.");
}
