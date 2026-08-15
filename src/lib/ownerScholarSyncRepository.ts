import { getSupabaseClient } from "@/lib/supabaseClient";

export type ScholarSyncProvider = "google_scholar" | "scopus";
export interface OwnerScholarSyncSource {
  scholarId: string; displayName: string; provider: ScholarSyncProvider; externalId: string;
  lastSyncedAt?: string | null; nextSyncAt?: string | null;
}
export interface OwnerScholarSyncSettings {
  cooldownEnabled: boolean; cooldownHours: number; sources: OwnerScholarSyncSource[];
  developmentOverrideActive: boolean;
}

export async function loadOwnerScholarSyncSettings(): Promise<OwnerScholarSyncSettings> {
  const client = getSupabaseClient();
  if (!client) throw new Error("Supabase owner settings are unavailable.");
  const [{ data, error }, sources, override] = await Promise.all([
    client.rpc("get_owner_scholarsync_settings"),
    client.rpc("list_owner_scholarsync_sources"),
    client.functions.invoke("scholarsync-owner-control", { body: { action: "status" } }),
  ]);
  if (error || !data || sources.error || override.error) throw new Error("ScholarSync settings could not be loaded.");
  return {
    cooldownEnabled: data.cooldownEnabled !== false,
    cooldownHours: Math.min(8760, Math.max(0, Number(data.cooldownHours) || 0)),
    developmentOverrideActive: override.data?.developmentOverrideActive === true,
    sources: Array.isArray(sources.data) ? sources.data.map((row: any) => ({
      scholarId: String(row.scholarId), displayName: String(row.displayName || "Scholar"),
      provider: row.provider === "scopus" ? "scopus" : "google_scholar",
      externalId: String(row.externalId || ""),
      lastSyncedAt: row.lastSyncedAt || null, nextSyncAt: row.nextSyncAt || null,
    })) : [],
  };
}

export async function saveOwnerScholarSyncSettings(cooldownEnabled: boolean, cooldownHours: number) {
  const client = getSupabaseClient();
  if (!client || !Number.isInteger(cooldownHours) || cooldownHours < 0 || cooldownHours > 8760) {
    throw new Error("Cooldown hours must be a whole number from 0 to 8760.");
  }
  const { data, error } = await client.rpc("save_owner_scholarsync_settings", {
    p_cooldown_enabled: cooldownEnabled, p_cooldown_hours: cooldownHours,
  });
  if (error || !data) throw new Error("You are not authorised to change ScholarSync settings.");
  return data;
}

export async function unlockOwnerScholarSync(scholarId: string, provider: ScholarSyncProvider) {
  const client = getSupabaseClient();
  if (!client || !scholarId) throw new Error("Select a connected scholar.");
  const { data, error } = await client.rpc("unlock_owner_scholar_scholarsync_source", { p_scholar_id: scholarId,p_provider:provider });
  if (error || !data) throw new Error("You are not authorised to unlock this scholar.");
  return data;
}

export async function restartOwnerScholarSyncCooldown(scholarId: string, provider: ScholarSyncProvider) {
  const client = getSupabaseClient();
  if (!client || !scholarId) throw new Error("Select a connected scholar.");
  const { data, error } = await client.rpc("restart_owner_scholar_scholarsync_source_cooldown", { p_scholar_id: scholarId,p_provider:provider });
  if (error || !data) throw new Error("You are not authorised to restart this cooldown.");
  return data;
}
