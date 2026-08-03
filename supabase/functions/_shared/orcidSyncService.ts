import type { NormalizedOrcidWork } from "./orcid.ts";
import { enrichPublicationFromOrcid, planOrcidPublicationSync, publicationNeedsOrcidUpdate, publicationPayloadFromOrcid, type ExistingPublication } from "./orcidPublications.ts";

export interface OrcidSyncResult {
  worksFound: number; worksAdded: number; worksMatched: number; worksUpdated: number;
  worksRequiringReview: number; lastSuccessfulSyncAt: string; publications: Record<string, any>[];
}

export async function synchronizeOrcidPublications(client: any, profile: { id: string; orcid_id: string }, works: NormalizedOrcidWork[], startedAt: string): Promise<OrcidSyncResult> {
  const existingResult = await client.from("scholar_content_records")
    .select("id,source_record_id,payload,visibility,publication_status")
    .eq("scholar_id", profile.id).eq("content_type", "publication");
  if (existingResult.error) throw existingResult.error;
  const sourceResult = await client.from("orcid_publication_sources")
    .select("publication_record_id,orcid_put_code,available")
    .eq("scholar_id", profile.id).eq("orcid_id", profile.orcid_id);
  if (sourceResult.error) throw sourceResult.error;
  const sources = sourceResult.data || [];
  const existing: ExistingPublication[] = (existingResult.data || []).map((row: any) => ({
    id: row.id, sourceRecordId: row.source_record_id, payload: {
      ...(row.payload || {}),
      orcidSources: [
        ...(Array.isArray(row.payload?.orcidSources) ? row.payload.orcidSources : []),
        ...sources.filter((source: any) => source.publication_record_id === row.id).map((source: any) => ({ orcidId: profile.orcid_id, putCode: source.orcid_put_code, available: source.available })),
      ],
    }, visibility: row.visibility, publicationStatus: row.publication_status,
  }));
  const plan = planOrcidPublicationSync(profile.orcid_id, works, existing);
  let worksAdded = 0; let worksUpdated = 0;
  const seenPutCodes: string[] = works.map(work => work.putCode).filter(Boolean);

  for (const item of plan.items) {
    if (item.action === "review") continue;
    const now = new Date().toISOString(); const incoming = publicationPayloadFromOrcid(profile.orcid_id, item.work, now);
    let publicationRecordId = item.match?.id;
    if (item.action === "ready") {
      const inserted = await client.from("scholar_content_records").insert({
        scholar_id: profile.id, content_type: "publication",
        source_record_id: `orcid:${profile.orcid_id}:${item.work.putCode}`,
        visibility: "public", publication_status: "published", payload: incoming,
      }).select("id").single();
      if (inserted.error) throw inserted.error;
      publicationRecordId = inserted.data.id; worksAdded++;
    } else if (item.match && publicationNeedsOrcidUpdate(item.match.payload, incoming, profile.orcid_id, item.work.putCode)) {
      const enriched = enrichPublicationFromOrcid(item.match.payload, incoming, profile.orcid_id, item.work.putCode, now);
      const updated = await client.from("scholar_content_records").update({ payload: enriched, updated_at: now })
        .eq("id", item.match.id).eq("scholar_id", profile.id);
      if (updated.error) throw updated.error;
      worksUpdated++;
    }
    if (!publicationRecordId || !item.work.putCode) continue;
    const relation = await client.from("orcid_publication_sources").upsert({
      scholar_id: profile.id, publication_record_id: publicationRecordId, orcid_id: profile.orcid_id,
      orcid_put_code: item.work.putCode, source_payload: item.work, available: true,
      last_seen_at: now, unavailable_at: null,
    }, { onConflict: "scholar_id,orcid_id,orcid_put_code" });
    if (relation.error) throw relation.error;
  }

  for (const source of sources.filter((item: any) => item.available && !seenPutCodes.includes(String(item.orcid_put_code)))) {
    const unavailable = await client.from("orcid_publication_sources").update({ available: false, unavailable_at: new Date().toISOString() })
      .eq("scholar_id", profile.id).eq("orcid_id", profile.orcid_id).eq("orcid_put_code", source.orcid_put_code);
    if (unavailable.error) throw unavailable.error;
  }

  const completedAt = new Date().toISOString();
  const result: OrcidSyncResult = {
    worksFound: plan.summary.worksFound, worksAdded, worksMatched: plan.summary.worksMatched,
    worksUpdated, worksRequiringReview: plan.summary.worksRequiringReview,
    lastSuccessfulSyncAt: completedAt, publications: [],
  };
  const run = await client.from("orcid_sync_runs").insert({ scholar_id: profile.id, status: "succeeded",
    works_found: result.worksFound, works_added: worksAdded, works_matched: result.worksMatched,
    works_updated: worksUpdated, works_requiring_review: result.worksRequiringReview,
    started_at: startedAt, completed_at: completedAt });
  if (run.error) throw run.error;
  const profileUpdate = await client.from("profiles").update({
    orcid_last_sync_at: completedAt, orcid_last_success_at: completedAt,
    orcid_last_sync_status: "succeeded", orcid_sync_error: null,
    orcid_next_sync_at: new Date(Date.parse(completedAt) + 86_400_000).toISOString(),
    orcid_last_sync_result: result,
  })
    .eq("id", profile.id).eq("orcid_id", profile.orcid_id);
  if (profileUpdate.error) throw profileUpdate.error;
  const countResult = await client.from("scholar_content_records").select("id", { count: "exact", head: true })
    .eq("scholar_id", profile.id).eq("content_type", "publication").eq("publication_status", "published");
  if (!countResult.error) await client.from("scholar_metric_summaries").upsert({ scholar_id: profile.id, publication_count: countResult.count || 0, updated_at: completedAt }, { onConflict: "scholar_id" });
  const publicationsResult = await client.from("scholar_content_records").select("payload").eq("scholar_id", profile.id).eq("content_type", "publication").order("created_at", { ascending: true });
  if (publicationsResult.error) throw publicationsResult.error;
  result.publications = (publicationsResult.data || []).map((row: any) => row.payload);
  return result;
}
