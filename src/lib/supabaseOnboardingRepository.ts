import { getSupabaseClient } from "@/lib/supabaseClient";
import type { GoogleScholarProfileIdentity } from "@/lib/onboarding";

export interface SaveOnboardingIdentityInput {
  googleScholar: GoogleScholarProfileIdentity | null;
  skipGoogleScholar: boolean;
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
