import { validatePublicSlug } from "@/lib/publicScholarRepository";
import { getSupabaseClient } from "@/lib/supabaseClient";

export interface ScholarOnboardingInput {
  scholarId: string;
  displayName: string;
  publicSlug: string;
  affiliation: string;
  designation: string;
  researchField: string;
  interests: string[];
  joinNetwork: boolean;
  publishProfile: boolean;
}

export async function completeScholarOnboarding(input: ScholarOnboardingInput): Promise<string> {
  const slug = validatePublicSlug(input.publicSlug);
  if (!slug.valid) throw new Error(slug.reason);
  const client = getSupabaseClient();
  if (!client) throw new Error("Supabase onboarding is unavailable.");
  const available = await client.rpc("is_public_slug_available", {
    p_slug: slug.normalized,
    p_for_scholar: input.scholarId,
  });
  if (available.error || available.data !== true) throw new Error("That public address is already reserved.");
  const profile = await client.from("profiles").update({
    display_name: input.displayName.trim(),
    affiliation: input.affiliation.trim() || null,
    designation: input.designation.trim() || null,
    onboarding_status: "completed",
    updated_at: new Date().toISOString(),
  }).eq("id", input.scholarId);
  if (profile.error) throw new Error("Your profile details could not be saved.");
  const identity = await client.from("scholar_public_identity").upsert({
    scholar_id: input.scholarId,
    public_slug: slug.normalized,
    public_enabled: input.publishProfile,
    network_visible: input.joinNetwork,
    allow_public_search: input.publishProfile,
    allow_search_engine_indexing: false,
  }, { onConflict: "scholar_id" });
  if (identity.error) throw new Error(identity.error.code === "23505" ? "That public address is already reserved." : "Your public identity could not be saved.");
  const network = await client.from("scholar_network_settings").upsert({
    scholar_id: input.scholarId,
    primary_research_field: input.researchField.trim() || null,
    research_interests: input.interests,
    allow_research_discovery: input.joinNetwork,
    allow_institution_discovery: input.joinNetwork,
    allow_collaboration_discovery: false,
    allow_recommendation_matching: input.joinNetwork,
  }, { onConflict: "scholar_id" });
  if (network.error) throw new Error("Your Network preferences could not be saved.");
  return "Onboarding is complete. Your account remains pending until Scholarivo activates membership. Publication was applied only if you explicitly selected it.";
}
