type AuthMetadata = Record<string, unknown> | null | undefined;

const cleanName = (value: unknown): string =>
  typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, 120) : "";

export function resolveScholarDisplayName(
  profileDisplayName: unknown,
  metadata?: AuthMetadata,
): string {
  return (
    cleanName(profileDisplayName) ||
    cleanName(metadata?.display_name) ||
    cleanName(metadata?.full_name) ||
    "Scholar"
  );
}

export function getScholarInitials(displayName: unknown): string {
  const name = cleanName(displayName);
  if (!name || name === "Scholar") return "S";
  const parts = name
    .replace(/^(?:dr|prof(?:essor)?|mr|mrs|ms)\.?\s+/i, "")
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return "S";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function getProfileCompletenessState(percent: number) {
  const value = Number.isFinite(percent) ? Math.min(100, Math.max(0, percent)) : 0;
  if (value < 50) return {
    label: "Profile needs attention",
    textClass: "text-red-700 dark:text-red-300",
    backgroundClass: "bg-red-600 dark:bg-red-500",
    stroke: "#dc2626",
  };
  if (value < 80) return {
    label: "Profile in progress",
    textClass: "text-amber-700 dark:text-amber-300",
    backgroundClass: "bg-amber-500",
    stroke: "#d97706",
  };
  if (value < 100) return {
    label: "Nearly complete",
    textClass: "text-blue-700 dark:text-blue-300",
    backgroundClass: "bg-blue-600 dark:bg-blue-500",
    stroke: "#2563eb",
  };
  return {
    label: "Profile complete",
    textClass: "text-green-700 dark:text-green-300",
    backgroundClass: "bg-green-600 dark:bg-green-500",
    stroke: "#16a34a",
  };
}
