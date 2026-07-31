export type VisibilityLevel = "public" | "network" | "private";
export type ScholarAudience = "publicVisitor" | "networkScholar" | "owner";

export interface AudienceUser {
  id: string;
  role: "platform_owner" | "platform_admin" | "scholar";
}

export interface AudienceScholarIdentity {
  id: string;
  userId: string;
  status: "active" | "suspended" | "deleted";
}

export const VISIBILITY_LEVELS: VisibilityLevel[] = ["public", "network", "private"];
export const VISIBILITY_LABELS: Record<VisibilityLevel, string> = { public: "Public", network: "Scholar Network", private: "Private" };
export const VISIBILITY_DESCRIPTIONS: Record<VisibilityLevel, string> = {
  public: "Anyone with your profile link can view this.",
  network: "Only signed-in Scholarivo scholars and you can view this.",
  private: "Only you can view this.",
};

export function normalizeVisibility(value: unknown, fallback: VisibilityLevel = "private"): VisibilityLevel {
  const normalized = String(value ?? "").trim().toLowerCase().replace(/[ _-]+/g, " ");
  if (["public", "published", "everyone"].includes(normalized)) return "public";
  if (["network", "scholar network", "connected scholars only", "authenticated", "members"].includes(normalized)) return "network";
  if (["private", "hidden", "owner only"].includes(normalized)) return "private";
  return fallback;
}

export function isScholarNetworkMember(authenticated: boolean, user: AudienceUser | undefined, activeScholar: AudienceScholarIdentity | undefined): boolean {
  if (!authenticated || !user || !activeScholar || activeScholar.status !== "active") return false;
  if (activeScholar.userId !== user.id) return false;
  return user.role === "scholar" || user.role === "platform_owner" || user.role === "platform_admin";
}

export function resolveScholarAudience(input: { authenticated: boolean; user?: AudienceUser; viewedScholar?: AudienceScholarIdentity; activeScholar?: AudienceScholarIdentity }): ScholarAudience {
  const { authenticated, user, viewedScholar, activeScholar } = input;
  if (authenticated && user && viewedScholar && activeScholar && viewedScholar.id === activeScholar.id && activeScholar.userId === user.id) return "owner";
  return isScholarNetworkMember(authenticated, user, activeScholar) ? "networkScholar" : "publicVisitor";
}

export function canAudienceView(visibility: unknown, audience: ScholarAudience): boolean {
  const level = normalizeVisibility(visibility, "private");
  if (level === "public") return true;
  if (level === "network") return audience === "networkScholar" || audience === "owner";
  return audience === "owner";
}

export function canViewConfiguredKey(key: string, audience: ScholarAudience, levels: Record<string, unknown> | undefined, fallback: VisibilityLevel = "private"): boolean {
  return canAudienceView(normalizeVisibility(levels?.[key], fallback), audience);
}

export function canViewItem(itemVisibility: unknown, pageVisibility: unknown, audience: ScholarAudience, itemFallback: VisibilityLevel = "public"): boolean {
  return canAudienceView(normalizeVisibility(pageVisibility, "private"), audience) && canAudienceView(normalizeVisibility(itemVisibility, itemFallback), audience);
}

export function migrateBooleanAudience(value: unknown, enabledFallback: VisibilityLevel = "public"): VisibilityLevel {
  if (value === true) return enabledFallback;
  if (value === false) return "private";
  return normalizeVisibility(value, enabledFallback);
}

export function resolveLegacyItemVisibility(item: Record<string, unknown> | undefined, fallback: VisibilityLevel): VisibilityLevel {
  if (!item) return fallback;
  if (item.visibility !== undefined) return normalizeVisibility(item.visibility, fallback);
  if (item.authenticatedOnly === true || item.networkOnly === true) return "network";
  if (item.public === false || item.show === false || item.enabled === false || item.isVisible === false || item.displayOnProfile === false || item.showPublicly === false) return "private";
  if (item.public === true || item.show === true || item.enabled === true || item.isVisible === true || item.displayOnProfile === true || item.showPublicly === true) return "public";
  return fallback;
}

export const VISIBILITY_PRESETS = {
  open: { label: "Open Academic Profile", pages: "public", sections: "public", fields: { email: "network", whatsapp: "private", cvDownload: "network" } },
  balanced: { label: "Balanced Academic Profile", pages: "public", pageOverrides: { teaching: "network", network: "network", contact: "network" }, sections: "public", fields: { email: "network", whatsapp: "private", cvDownload: "network" } },
  network: { label: "Network-Focused Profile", pages: "public", pageOverrides: { projects: "network", teaching: "network", network: "network", contact: "network" }, sections: "public", sectionOverrides: { contactSocial: "network", collaboration: "network" }, fields: { email: "network", whatsapp: "private", cvDownload: "network" } },
  minimal: { label: "Minimal Public Profile", pages: "network", pageOverrides: { home: "public", metrics: "public", publications: "public" }, sections: "network", sectionOverrides: { biography: "public", researchImpact: "public", featuredPublications: "public" }, fields: { institution: "public", designation: "public", researchInterests: "public", email: "private", whatsapp: "private", cvDownload: "private" } },
  private: { label: "Fully Private", pages: "private", sections: "private", fields: {} },
} as const;
