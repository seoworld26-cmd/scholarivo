import { getSupabaseClient, repositoryMode } from "@/lib/supabaseClient";
import { listCanonicalJournals } from "@/lib/journalQualityResolver";

export interface PublicationQualityDiagnostic {
  publication_record_id: string; publication_title: string; stored_source: string; normalized_source: string;
  matched_journal: string | null; match_method: string | null; publication_year: number | null;
  sjr_year_used: number | null; scopus_indexed: boolean | null; quartile: string | null; status: string; reason: string;
}

export interface UnresolvedPublicationQualityItem {
  scholar_id: string; scholar_name: string; publication_record_id: string; publication_title: string;
  stored_source: string; publication_type: string; status: string; reason: string;
}

const client = () => {
  if (repositoryMode !== "supabase") throw new Error("Canonical publication-quality services are unavailable.");
  const value = getSupabaseClient();
  if (!value) throw new Error("Canonical publication-quality services are unavailable.");
  return value;
};

export async function publishVerifiedBrowserJournalRegistry() {
  const journals = (await listCanonicalJournals()).filter(item => ["verified", "owner_verified"].includes(item.verificationStatus));
  let imported = 0;
  for (let offset = 0; offset < journals.length; offset += 500) {
    const result = await client().rpc("import_owner_journal_quality_registry", { p_rows: journals.slice(offset, offset + 500) });
    if (result.error) throw new Error("Verified journal registry could not be published.");
    imported += Number(result.data || 0);
  }
  return { imported, available: journals.length };
}

export async function backfillScholarPublicationQuality(scholarId: string) {
  const result = await client().rpc("backfill_owner_scholar_publication_quality", { p_scholar_id: scholarId });
  if (result.error) throw new Error("Publication-quality backfill could not be completed.");
  return result.data as { scholarId: string; matched: number; unmatched: number; completedAt: string };
}

export async function diagnoseScholarPublicationQuality(scholarId: string) {
  const result = await client().rpc("diagnose_owner_scholar_publication_quality", { p_scholar_id: scholarId });
  if (result.error) throw new Error("Publication-quality diagnostics could not be loaded.");
  return (result.data || []) as PublicationQualityDiagnostic[];
}

export async function listUnresolvedPublicationQuality() {
  const result = await client().rpc("list_owner_unresolved_publication_quality");
  if (result.error) throw new Error("Unresolved publication-quality queue could not be loaded.");
  return (result.data || []) as UnresolvedPublicationQualityItem[];
}
