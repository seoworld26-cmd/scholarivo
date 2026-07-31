import { useEffect, useState } from "react";
import { JOURNAL_QUALITY_CHANGED_EVENT, JOURNAL_QUALITY_REVISION_STORAGE_KEY, resolvePublicationQuality, resolvePublicationQualityBadges, type PublicationQualityResolution } from "@/lib/journalQualityResolver";
import { usePublicationQualityResolutionSettings } from "@/lib/publicationQualitySettings";

const EMPTY_PUBLICATIONS: any[] = [];

const fallbackResolutions = (publications: any[], primaryQuartile: "publication_year" | "current" | "publication_year_with_current_fallback") => {
  const result = new Map<string | number, PublicationQualityResolution>();
  (Array.isArray(publications) ? publications : []).forEach(publication => {
    if (!publication || typeof publication !== "object" || publication.id == null) return;
    try { result.set(publication.id, resolvePublicationQualityBadges(publication, undefined, { primaryQuartile })); }
    catch (error) { if (import.meta.env.DEV) console.warn(`[Publication Quality] Legacy record ${String(publication.id)} could not be resolved; badges were omitted.`, error); }
  });
  return result;
};

export function usePublicationQuality(publications: any[]) {
  const safePublications = Array.isArray(publications) ? publications : EMPTY_PUBLICATIONS;
  const settings = usePublicationQualityResolutionSettings();
  const [resolutions, setResolutions] = useState<Map<string | number, PublicationQualityResolution>>(() => fallbackResolutions(safePublications, settings.primaryQuartile));
  useEffect(() => {
    let active = true;
    const refresh = () => resolvePublicationQuality(safePublications, { primaryQuartile: settings.primaryQuartile }).then(value => active && setResolutions(value)).catch(error => { if (import.meta.env.DEV) console.warn("[Publication Quality] Dataset-backed resolution failed; using safe legacy compatibility results.", error); if (active) setResolutions(fallbackResolutions(safePublications, settings.primaryQuartile)); });
    const refreshFromStorage = (event: StorageEvent) => { if (event.key === JOURNAL_QUALITY_REVISION_STORAGE_KEY) void refresh(); };
    setResolutions(fallbackResolutions(safePublications, settings.primaryQuartile));
    void refresh();
    window.addEventListener(JOURNAL_QUALITY_CHANGED_EVENT, refresh);
    window.addEventListener("storage", refreshFromStorage);
    return () => { active = false; window.removeEventListener(JOURNAL_QUALITY_CHANGED_EVENT, refresh); window.removeEventListener("storage", refreshFromStorage); };
  }, [safePublications, settings.primaryQuartile]);
  return resolutions;
}
