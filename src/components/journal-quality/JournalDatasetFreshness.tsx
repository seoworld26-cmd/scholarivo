import { useEffect, useState } from "react";
import { listJournalDatasetEditions, JOURNAL_SOURCE_CONFIG, type JournalDatasetEdition, type JournalDatasetSource } from "@/lib/journalDatasetRegistry";
import { JOURNAL_QUALITY_CHANGED_EVENT } from "@/lib/journalQualityResolver";

const sources: JournalDatasetSource[] = ["sjr", "web_of_science", "abdc", "abs"];
const date = (value?: string) => value ? new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }) : "missing";

export function JournalDatasetFreshness({ detailed = false }: { detailed?: boolean }) {
  const [editions, setEditions] = useState<JournalDatasetEdition[]>([]);
  useEffect(() => {
    let active = true;
    const refresh = () => listJournalDatasetEditions().then(value => active && setEditions(value)).catch(() => active && setEditions([]));
    void refresh(); window.addEventListener(JOURNAL_QUALITY_CHANGED_EVENT, refresh);
    return () => { active = false; window.removeEventListener(JOURNAL_QUALITY_CHANGED_EVENT, refresh); };
  }, []);
  const active = sources.map(source => editions.find(edition => edition.sourceType === source && edition.status === "active"));
  const latestActive = active.filter(Boolean).sort((a, b) => new Date(b!.activatedAt || 0).getTime() - new Date(a!.activatedAt || 0).getTime())[0];
  return <div className="text-xs text-muted-foreground"><p>Journal indexing and ranking data are based on Scholarivo datasets last updated on {latestActive?.activatedAt ? date(latestActive.activatedAt) : "no active dataset date"}.</p>{detailed && <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">{sources.map((source, index) => { const edition = active[index]; const coverageStatus = edition?.datasetMode === "coverage_only" ? "Active — Coverage Only" : null; return <span key={source}><strong>{JOURNAL_SOURCE_CONFIG[source].shortName}:</strong> {coverageStatus ? `${edition!.editionYear} · ${coverageStatus} · ${(edition!.sourceRowCount || 0).toLocaleString()} source rows · ${(edition!.canonicalRecordCount || edition!.recordCount).toLocaleString()} journals` : edition?.activatedAt ? `activated ${date(edition.activatedAt)}` : "no active edition"}</span>; })}</div>}</div>;
}
