import type { ScholarivoRole } from "@/context/CurrentUserContext";
import { configuredOrcidBaseUrl } from "./orcidProfileUrl.ts";

export const ONBOARDING_ROUTE = "/onboarding";

export const EXTERNAL_RESEARCH_IDENTITY_URLS = {
  googleScholarProfiles: "https://scholar.google.com/citations",
  orcidRegistration: `${configuredOrcidBaseUrl()}/register`,
} as const;

export interface OrcidWorkPreview {
  id: string;
  title: string;
  year: number | null;
  doi: string;
  source: string;
  putCode?: string;
}

export interface OrcidReviewProfile {
  orcidId: string;
  fullName: string;
  affiliation: string;
  affiliationChoices: string[];
  country: string;
  researchAreas: string[];
  works: OrcidWorkPreview[];
  connectedAt: string;
  confirmedAt: string | null;
  importSummary?: { worksFound: number; worksMatched: number; worksReady: number; worksRequiringReview: number };
}

export interface GoogleScholarProfileIdentity {
  normalizedUrl: string;
  userId: string;
}

export type GoogleScholarProfileValidation =
  | { valid: true; identity: GoogleScholarProfileIdentity }
  | { valid: false; message: string };

export function validateGoogleScholarProfileUrl(value: string): GoogleScholarProfileValidation {
  const trimmed = value.trim().replace(/^(["'])(.*)\1$/, "$2").trim();
  const candidate = /^(?:www\.)?scholar\.google\.[a-z.]+\//i.test(trimmed)
    ? `https://${trimmed.replace(/^www\./i, "")}`
    : trimmed;
  if (!candidate) return { valid: false, message: "Paste your public Google Scholar profile link." };

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return { valid: false, message: "Enter a Google Scholar citations profile URL." };
  }

  const hostname = url.hostname.toLowerCase();
  const googleScholarHost = hostname === "scholar.google.com" || /^scholar\.google\.[a-z.]+$/.test(hostname);
  if (!(["https:", "http:"] as string[]).includes(url.protocol) || !googleScholarHost) {
    return { valid: false, message: "Use a Google Scholar citations profile link." };
  }
  if (url.pathname.replace(/\/+$/, "") !== "/citations") {
    return { valid: false, message: "This is not a Google Scholar citations profile page." };
  }

  const userId = url.searchParams.get("user")?.trim() || "";
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(userId)) {
    return { valid: false, message: "The profile link must include a valid Google Scholar user identifier." };
  }

  const normalized = new URL("https://scholar.google.com/citations");
  normalized.searchParams.set("user", userId);
  normalized.searchParams.set("hl", "en");
  return { valid: true, identity: { normalizedUrl: normalized.toString(), userId } };
}

export type ScopusValidation = { valid: true; normalizedValue: string } | { valid: false; message: string };

export function validateOptionalScopus(value: string): ScopusValidation {
  const candidate = value.trim();
  if (!candidate) return { valid: true, normalizedValue: "" };
  if (/^\d{8,12}$/.test(candidate)) return { valid: true, normalizedValue: candidate };
  try {
    const url = new URL(candidate);
    const validHost = /(^|\.)scopus\.com$/i.test(url.hostname);
    const authorId = url.searchParams.get("authorId") || url.searchParams.get("authorID");
    if (url.protocol === "https:" && validHost && authorId && /^\d{8,12}$/.test(authorId)) {
      return { valid: true, normalizedValue: url.toString() };
    }
  } catch { /* user-facing validation below */ }
  return { valid: false, message: "Enter an 8–12 digit Scopus Author ID or a Scopus author-profile URL." };
}

export function isOnboardingExemptRole(role: ScholarivoRole | null): boolean {
  return role === "platform_owner" || role === "platform_admin";
}

export function requiresScholarOnboarding(input: {
  authenticated: boolean;
  role: ScholarivoRole | null;
  status: string | null | undefined;
}): boolean {
  return input.authenticated && !isOnboardingExemptRole(input.role) && input.status !== "completed";
}

export function shortenExternalProfileUrl(value: string): string {
  try {
    const url = new URL(value);
    const user = url.searchParams.get("user");
    return user ? `${url.hostname}/citations?user=${user}` : value;
  } catch {
    return value;
  }
}
