import { Badge } from "@/components/ui/badge";
import { usePublicationQuality } from "@/components/journal-quality/usePublicationQuality";
import type { AbdcRank, PublicationQualityResolution } from "@/lib/journalQualityResolver";

export function deriveVerifiedAbdcRanks(quality: Map<string | number, PublicationQualityResolution>) {
  const ranks = new Map<string | number, AbdcRank>();
  quality.forEach((resolution, id) => { if (resolution.abdcRank) ranks.set(id, resolution.abdcRank); });
  return ranks;
}

export function useVerifiedAbdcRanks(publications: any[]) {
  return deriveVerifiedAbdcRanks(usePublicationQuality(publications));
}

export function AbdcVerifiedBadge({ rank, displayLabel = "ABDC" }: { rank?: AbdcRank; displayLabel?: string }) {
  if (!rank) return null;
  return <Badge title="Verified from an active ABDC Journal Quality List canonical journal match" className="border border-sky-200 bg-sky-50 text-sky-700">{displayLabel} {rank}</Badge>;
}
