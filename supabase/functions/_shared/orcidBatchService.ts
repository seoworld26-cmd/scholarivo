import { synchronizeConnectedOrcidProfile, type ConnectedOrcidProfile } from "./orcidSyncRunner.ts";

export type OrcidBatchMode = "selected" | "all" | "due";
export interface OrcidBatchSummary {
  batchJobId: string; accountsSelected: number; accountsProcessed: number; accountsUpdated: number;
  newPublicationsAdded: number; existingPublicationsMatched: number;
  publicationsRequiringReview: number; failedAccounts: number;
  startedAt: string; completedAt: string;
}

export async function processSequentially<T, R>(items: T[], worker: (item: T) => Promise<R>) {
  const outcomes: Array<{ ok: true; value: R } | { ok: false }> = [];
  for (const item of items) {
    try { outcomes.push({ ok: true, value: await worker(item) }); }
    catch { outcomes.push({ ok: false }); }
  }
  return outcomes;
}

export async function selectConnectedOrcidProfiles(client: any, mode: OrcidBatchMode, selectedScholarId?: string) {
  let query = client.from("profiles")
    .select("id,display_name,orcid_id,orcid_connected_at,orcid_excluded_put_codes,orcid_last_sync_at,orcid_last_success_at,orcid_last_sync_status,orcid_sync_error,orcid_next_sync_at,orcid_auto_sync_enabled")
    .not("orcid_id", "is", null).not("orcid_connected_at", "is", null).order("id", { ascending: true });
  if (mode === "selected") query = query.eq("id", selectedScholarId || "00000000-0000-0000-0000-000000000000");
  if (mode === "due") query = query.eq("orcid_auto_sync_enabled", true).or(`orcid_next_sync_at.is.null,orcid_next_sync_at.lte.${new Date().toISOString()}`);
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

export async function runOrcidSyncBatch(client: any, input: {
  mode: OrcidBatchMode; requestedBy: string | null; selectedScholarId?: string;
}): Promise<OrcidBatchSummary | null> {
  const { data: batchJobId, error: batchError } = await client.rpc("create_orcid_sync_batch", {
    p_requested_by: input.requestedBy, p_mode: input.mode,
  });
  if (batchError) throw batchError;
  if (!batchJobId) return null;
  const startedAt = new Date().toISOString();
  const profiles = await selectConnectedOrcidProfiles(client, input.mode, input.selectedScholarId);
  await client.from("orcid_sync_batch_jobs").update({ accounts_selected: profiles.length }).eq("id", batchJobId);
  let accountsProcessed = 0; let accountsUpdated = 0; let newPublicationsAdded = 0;
  let existingPublicationsMatched = 0; let publicationsRequiringReview = 0; let failedAccounts = 0;

  // One controlled worker processes accounts sequentially; failures are isolated per account.
  const accountOutcomes = await processSequentially(profiles as ConnectedOrcidProfile[], async profile => {
    const accountStart = new Date().toISOString();
    const accountInsert = await client.from("orcid_sync_batch_accounts").insert({
      batch_job_id: batchJobId, scholar_id: profile.id, status: "running", started_at: accountStart,
    }).select("id").single();
    if (accountInsert.error) throw accountInsert.error;
    let outcome;
    try {
      outcome = await synchronizeConnectedOrcidProfile(client, profile);
    } catch {
      outcome = { status: "failed" as const, errorCode: "sync_failed" as const };
    }
    accountsProcessed++;
    const completedAt = new Date().toISOString();
    if (outcome.status === "succeeded") {
      const result = outcome.result;
      accountsUpdated += result.worksAdded + result.worksUpdated > 0 ? 1 : 0;
      newPublicationsAdded += result.worksAdded;
      existingPublicationsMatched += result.worksMatched;
      publicationsRequiringReview += result.worksRequiringReview;
      const { publications: _researcherOnlyPublications, ...sanitizedResult } = result;
      await client.from("orcid_sync_batch_accounts").update({ status: "succeeded", result: sanitizedResult, completed_at: completedAt }).eq("id", accountInsert.data.id);
    } else {
      failedAccounts++;
      await client.from("orcid_sync_batch_accounts").update({
        status: outcome.status, error_code: outcome.errorCode, completed_at: completedAt,
      }).eq("id", accountInsert.data.id);
    }
    return outcome.status;
  });
  failedAccounts += accountOutcomes.filter(outcome => !outcome.ok).length;

  const completedAt = new Date().toISOString();
  const status = failedAccounts === 0 ? "succeeded" : accountsProcessed > failedAccounts ? "partial" : "failed";
  const summary = { batchJobId, accountsSelected: profiles.length, accountsProcessed, accountsUpdated,
    newPublicationsAdded, existingPublicationsMatched, publicationsRequiringReview,
    failedAccounts, startedAt, completedAt };
  const { error: completionError } = await client.from("orcid_sync_batch_jobs").update({
    status, accounts_processed: accountsProcessed, accounts_updated: accountsUpdated,
    new_publications_added: newPublicationsAdded, existing_publications_matched: existingPublicationsMatched,
    publications_requiring_review: publicationsRequiringReview, failed_accounts: failedAccounts,
    completed_at: completedAt,
  }).eq("id", batchJobId);
  if (completionError) throw completionError;
  return summary;
}
