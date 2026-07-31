export interface ScholarNetworkEligibilityInput {
  status: string;
  onboardingStatus: string;
  publicEnabled: boolean;
  networkVisible: boolean;
  displayName: string;
  designation: string;
  affiliation: string;
  researchInterests: string[];
  isTestAccount?: boolean;
}

export interface ScholarNetworkEligibility {
  eligible: boolean;
  missing: string[];
}

/**
 * Mirrors the candidate predicates in public.search_scholar_network().
 * The viewer self-exclusion is intentionally not an owner-profile deficiency.
 */
export function getScholarNetworkEligibility(
  input: ScholarNetworkEligibilityInput,
): ScholarNetworkEligibility {
  const missing: string[] = [];
  if (input.status !== "active") missing.push("Account status must be active.");
  if (input.onboardingStatus !== "completed") missing.push("Scholar onboarding must be completed.");
  if (!input.publicEnabled) missing.push("Enable the public scholar profile.");
  if (!input.networkVisible) missing.push("Enable Scholar Network directory listing.");
  if (!input.displayName.trim()) missing.push("Add a scholar display name.");
  if (!input.designation.trim() && !input.affiliation.trim()) {
    missing.push("Add a designation or affiliation.");
  }
  if (!Array.isArray(input.researchInterests) || input.researchInterests.length === 0) {
    missing.push("Add at least one Network research interest.");
  }
  if (input.isTestAccount === true) missing.push("Test accounts are excluded from the directory.");
  return { eligible: missing.length === 0, missing };
}
