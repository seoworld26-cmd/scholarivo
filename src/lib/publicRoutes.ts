import { readActivePublicIdentity, validatePublicSlug, type PublicScholarPage } from "@/lib/publicScholarRepository";

export const PUBLIC_PROFILE_ROUTE = "/profile";
const browserOrigin = typeof window !== "undefined" ? window.location.origin : "";
export const SCHOLARIVO_PUBLIC_ORIGIN = String(
  import.meta.env.VITE_APP_URL ||
  import.meta.env.VITE_PUBLIC_SITE_ORIGIN ||
  browserOrigin ||
  "https://scholarivo.com",
).replace(/\/$/, "");

export function getCanonicalScholarPath(publicSlug: string) {
  const checked = validatePublicSlug(publicSlug);
  return checked.valid ? `/${checked.normalized}` : PUBLIC_PROFILE_ROUTE;
}

export function getScholarPagePath(publicSlug: string, page: Exclude<PublicScholarPage, "home"> | string) {
  const root = getCanonicalScholarPath(publicSlug);
  const safePage = String(page || "").toLowerCase().replace(/[^a-z0-9-]/g, "");
  return root === PUBLIC_PROFILE_ROUTE || !safePage || safePage === "home" ? root : `${root}/${safePage}`;
}

export function getCanonicalScholarUrl(publicSlug: string, origin = SCHOLARIVO_PUBLIC_ORIGIN) {
  return new URL(getCanonicalScholarPath(publicSlug), `${origin.replace(/\/$/, "")}/`).toString().replace(/\/$/, "");
}

export function getScholarPageUrl(publicSlug: string, page: Exclude<PublicScholarPage, "home"> | string, origin = SCHOLARIVO_PUBLIC_ORIGIN) {
  return new URL(getScholarPagePath(publicSlug, page), `${origin.replace(/\/$/, "")}/`).toString().replace(/\/$/, "");
}

export function getCanonicalPublicProfilePath() {
  const identity = readActivePublicIdentity();
  return identity ? getCanonicalScholarPath(identity.publicSlug) : PUBLIC_PROFILE_ROUTE;
}

export function getCanonicalPublicProfileUrl(origin = SCHOLARIVO_PUBLIC_ORIGIN) {
  const identity = readActivePublicIdentity();
  return identity ? getCanonicalScholarUrl(identity.publicSlug, origin) : new URL(PUBLIC_PROFILE_ROUTE, `${origin.replace(/\/$/, "")}/`).toString().replace(/\/$/, "");
}
