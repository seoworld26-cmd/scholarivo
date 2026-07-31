import { Badge } from "@/components/ui/badge";
import type { WosBadgeResolution } from "@/lib/wosVerification";
import { usePublicationQuality } from "@/components/journal-quality/usePublicationQuality";
import type { PublicationQualityResolution } from "@/lib/journalQualityResolver";

export function deriveWosBadgeResolutions(quality: Map<string | number, PublicationQualityResolution>) {
  const resolutions = new Map<string | number, WosBadgeResolution>();
  quality.forEach((item, id) => { if (item.wosCoverage) resolutions.set(id, { coverage: true, indexes: item.wosIndexes, level: item.wosIndexes.length ? "A" : "D", source: item.wosIndexes.length ? "Verified active journal datasets or official evidence" : "Web of Science coverage-only baseline", status: item.wosIndexes.length ? "current" : "coverage_only", canonicalJournalId: item.canonicalJournalId }); });
  return resolutions;
}

export function useWosBadgeResolutions(publications: any[]) {
  return deriveWosBadgeResolutions(usePublicationQuality(publications));
}

export function WosVerifiedBadges({ resolution, displayLabel = "Web of Science" }: { resolution?: WosBadgeResolution; displayLabel?: string }) {
  if (!resolution?.coverage) return null;
  const detail = [
    `Verification level ${resolution.level || "D"}`,
    resolution.source,
    resolution.sourceEdition ? `Edition ${resolution.sourceEdition}` : "",
    resolution.status ? `Status: ${resolution.status}` : "",
    resolution.verifiedAt ? `Verified: ${new Date(resolution.verifiedAt).toLocaleString()}` : "",
  ].filter(Boolean).join(" · ");
  return <>{resolution.indexes.length
    ? resolution.indexes.map(index => <Badge key={index} title={detail} className="border border-indigo-200 bg-indigo-50 text-indigo-700">{index}</Badge>)
    : <Badge title={detail} className="border border-violet-200 bg-violet-50 text-violet-700">{displayLabel}</Badge>}
  </>;
}
