const ORCID_ID_PATTERN = /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/i;
const ORCID_PROFILE_HOSTS = new Set(["orcid.org", "sandbox.orcid.org"]);

export const ORCID_PRODUCTION_BASE_URL = "https://orcid.org";
export const ORCID_SANDBOX_BASE_URL = "https://sandbox.orcid.org";

export function normalizeOrcidBaseUrl(value: string): string {
  const candidate = value.trim().replace(/\/+$/, "");
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    throw new Error("ORCID profile base URL is invalid.");
  }
  if (url.protocol !== "https:" || !ORCID_PROFILE_HOSTS.has(url.hostname.toLowerCase()) || (url.pathname !== "/" && url.pathname !== "")) {
    throw new Error("ORCID profile base URL must be an approved ORCID environment.");
  }
  return `${url.protocol}//${url.hostname.toLowerCase()}`;
}

export function extractOrcidId(value: string): string {
  const candidate = value.trim();
  if (ORCID_ID_PATTERN.test(candidate)) return candidate.toUpperCase();
  try {
    const url = new URL(candidate);
    if (!ORCID_PROFILE_HOSTS.has(url.hostname.toLowerCase())) return "";
    const id = url.pathname.replace(/^\/+|\/+$/g, "");
    return ORCID_ID_PATTERN.test(id) ? id.toUpperCase() : "";
  } catch {
    return "";
  }
}

export function buildOrcidProfileUrl(orcidIdOrUrl: string, baseUrl: string): string {
  const orcidId = extractOrcidId(orcidIdOrUrl);
  if (!orcidId) return "";
  return `${normalizeOrcidBaseUrl(baseUrl)}/${orcidId}`;
}

export function configuredOrcidProfileUrl(orcidIdOrUrl: string): string {
  return buildOrcidProfileUrl(orcidIdOrUrl, configuredOrcidBaseUrl());
}

export function configuredOrcidBaseUrl(): string {
  const environment = import.meta.env;
  const configuredBase = String(environment?.VITE_ORCID_BASE_URL || "").trim();
  const fallback = environment?.DEV ? ORCID_SANDBOX_BASE_URL : ORCID_PRODUCTION_BASE_URL;
  try {
    return normalizeOrcidBaseUrl(configuredBase || fallback);
  } catch {
    return fallback;
  }
}
