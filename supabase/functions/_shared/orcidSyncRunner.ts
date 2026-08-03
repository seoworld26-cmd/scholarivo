import { fetchPublicOrcidWorks } from "./orcidWorks.ts";
import { synchronizeOrcidPublications, type OrcidSyncResult } from "./orcidSyncService.ts";

export interface ConnectedOrcidProfile {
  id: string;
  orcid_id: string;
  orcid_excluded_put_codes?: string[] | null;
}

export type ConnectedProfileSyncOutcome =
  | { status: "succeeded"; result: OrcidSyncResult }
  | { status: "already_running"; errorCode: "already_running" }
  | { status: "failed"; errorCode: "sync_failed" };

const safeDiagnostic = (error: unknown) => ({
  operation: "synchronize_public_works",
  message: error instanceof Error
    ? error.message.replace(/[A-Za-z0-9_-]{40,}/g, "[redacted]").slice(0, 200)
    : "unknown",
});

export async function synchronizeConnectedOrcidProfile(client: any, profile: ConnectedOrcidProfile): Promise<ConnectedProfileSyncOutcome> {
  const { data: claimed, error: claimError } = await client.rpc("claim_orcid_sync", { p_scholar_id: profile.id });
  if (claimError) throw claimError;
  if (!claimed) return { status: "already_running", errorCode: "already_running" };
  const startedAt = new Date().toISOString();
  try {
    const excluded = new Set((profile.orcid_excluded_put_codes || []).map(String));
    const works = (await fetchPublicOrcidWorks(profile.orcid_id)).filter(work => !excluded.has(work.putCode));
    return { status: "succeeded", result: await synchronizeOrcidPublications(client, profile, works, startedAt) };
  } catch (error) {
    console.error("orcid_sync_failed", safeDiagnostic(error));
    const completedAt = new Date().toISOString();
    await client.from("orcid_sync_runs").insert({
      scholar_id: profile.id, status: "failed", started_at: startedAt,
      completed_at: completedAt, error_code: "sync_failed",
    });
    await client.from("profiles").update({
      orcid_last_sync_at: completedAt, orcid_last_sync_status: "failed",
      orcid_sync_error: "sync_failed",
    }).eq("id", profile.id);
    return { status: "failed", errorCode: "sync_failed" };
  }
}
