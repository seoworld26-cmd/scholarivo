import {
  SCHOLARIVO_DEFAULT_DESIGN_SETTINGS,
  normalizePlatformDesignSettings,
  readPlatformDesignSettings,
  savePlatformDesignSettings,
  type PlatformDesignSettings,
} from "@/lib/platformDesignSettings";
import { getSupabaseClient, repositoryMode } from "@/lib/supabaseClient";

export async function readAuthoritativePlatformDesign(): Promise<PlatformDesignSettings> {
  if (repositoryMode === "local-development") return readPlatformDesignSettings();
  const client = getSupabaseClient();
  if (!client) return SCHOLARIVO_DEFAULT_DESIGN_SETTINGS;
  const { data, error } = await client.rpc("get_public_platform_settings");
  if (error) throw new Error("Public design settings are temporarily unavailable.");
  const row = Array.isArray(data) ? data.find(item => item.key === "platform_design") : undefined;
  return normalizePlatformDesignSettings(row?.value_json || SCHOLARIVO_DEFAULT_DESIGN_SETTINGS);
}

export async function saveAuthoritativePlatformDesign(
  settings: PlatformDesignSettings,
  updatedByName: string,
  updatedByScholarId: string | null,
): Promise<PlatformDesignSettings> {
  const saved = normalizePlatformDesignSettings({
    ...settings,
    updatedAt: new Date().toISOString(),
    updatedBy: updatedByName,
  });
  if (repositoryMode === "local-development") return savePlatformDesignSettings(saved, updatedByName);
  const client = getSupabaseClient();
  if (!client || !updatedByScholarId) throw new Error("Supabase owner identity is required to save platform design settings.");
  const { error } = await client.from("platform_settings").upsert({
    key: "platform_design",
    value_json: saved,
    public_readable: true,
    updated_by: updatedByScholarId,
    updated_at: saved.updatedAt,
  });
  if (error) throw new Error("You are not authorised to save platform design settings.");
  const authoritative = await readAuthoritativePlatformDesign();
  if (
    authoritative.updatedAt !== saved.updatedAt ||
    authoritative.metrics.cardBorderColour !== saved.metrics.cardBorderColour ||
    authoritative.metrics.cardBorderStyle !== saved.metrics.cardBorderStyle
  ) {
    throw new Error("The saved platform design could not be confirmed from the public settings source.");
  }
  return authoritative;
}
