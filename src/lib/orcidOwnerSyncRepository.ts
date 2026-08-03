import { getSupabaseClient } from "@/lib/supabaseClient";

export interface OwnerOrcidAccount {
  scholarId: string; displayName: string; orcidId: string; lastSyncAt: string | null;
  lastSuccessAt: string | null; syncStatus: string; syncError: string | null;
  nextSyncAt: string | null; autoSyncEnabled: boolean;
}
export interface OwnerOrcidBatchSummary {
  batchJobId: string; accountsSelected: number; accountsProcessed: number; accountsUpdated: number;
  newPublicationsAdded: number; existingPublicationsMatched: number;
  publicationsRequiringReview: number; failedAccounts: number; startedAt: string; completedAt: string;
}

async function invokeOwnerOrcid<T>(body: Record<string, unknown>): Promise<T> {
  const client = getSupabaseClient();
  if (!client) throw new Error("Owner ORCID synchronization requires configured Supabase.");
  const { data, error } = await client.functions.invoke("orcid-batch-sync", { body });
  if (error || !data || data.error) {
    if (data?.error === "batch_already_running") throw new Error("An ORCID batch is already running. Wait for it to finish and refresh.");
    if (data?.error === "owner_authorization_required") throw new Error("Verified platform-owner authorization is required.");
    throw new Error("Owner ORCID synchronization is temporarily unavailable.");
  }
  return data as T;
}

export const listOwnerOrcidAccounts = async () =>
  (await invokeOwnerOrcid<{ accounts: OwnerOrcidAccount[] }>({ action: "list" })).accounts;
export const syncOwnerOrcidAccount = (scholarId: string) =>
  invokeOwnerOrcid<OwnerOrcidBatchSummary>({ action: "sync_selected", scholarId });
export const syncAllOwnerOrcidAccounts = () =>
  invokeOwnerOrcid<OwnerOrcidBatchSummary>({ action: "sync_all" });
