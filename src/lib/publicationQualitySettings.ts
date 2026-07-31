import { useEffect, useState } from "react";
import { PLATFORM_SETTINGS_STORAGE_KEY, readPlatformSettings, type ScholarivoPlatformSettings } from "@/lib/publicationQualityColours";

export type PublicationQuartilePolicy = "publication_year" | "current" | "publication_year_with_current_fallback";

export interface PublicationQualityResolutionSettings {
  primaryQuartile: PublicationQuartilePolicy;
  showCurrentQuartileInTooltip: boolean;
  showSjrEditionInTooltip: boolean;
  warnOnLegacyCanonicalConflicts: boolean;
  blockUnsupportedManualQuartiles: boolean;
  includeDraftInPrivateMetricsOnly: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export const PUBLICATION_QUALITY_SETTINGS_CHANGED_EVENT = "scholarivo:publication-quality-resolution-settings-changed";
export const DEFAULT_PUBLICATION_QUALITY_RESOLUTION_SETTINGS: PublicationQualityResolutionSettings = {
  primaryQuartile: "publication_year_with_current_fallback",
  showCurrentQuartileInTooltip: true,
  showSjrEditionInTooltip: true,
  warnOnLegacyCanonicalConflicts: true,
  blockUnsupportedManualQuartiles: true,
  includeDraftInPrivateMetricsOnly: true,
};

export function normalizePublicationQualityResolutionSettings(value: any): PublicationQualityResolutionSettings {
  const policy = ["publication_year", "current", "publication_year_with_current_fallback"].includes(value?.primaryQuartile)
    ? value.primaryQuartile as PublicationQuartilePolicy
    : DEFAULT_PUBLICATION_QUALITY_RESOLUTION_SETTINGS.primaryQuartile;
  const boolean = (key: keyof PublicationQualityResolutionSettings) => typeof value?.[key] === "boolean"
    ? value[key]
    : DEFAULT_PUBLICATION_QUALITY_RESOLUTION_SETTINGS[key];
  return {
    primaryQuartile: policy,
    showCurrentQuartileInTooltip: boolean("showCurrentQuartileInTooltip") as boolean,
    showSjrEditionInTooltip: boolean("showSjrEditionInTooltip") as boolean,
    warnOnLegacyCanonicalConflicts: boolean("warnOnLegacyCanonicalConflicts") as boolean,
    blockUnsupportedManualQuartiles: boolean("blockUnsupportedManualQuartiles") as boolean,
    includeDraftInPrivateMetricsOnly: boolean("includeDraftInPrivateMetricsOnly") as boolean,
    updatedAt: typeof value?.updatedAt === "string" ? value.updatedAt : undefined,
    updatedBy: typeof value?.updatedBy === "string" ? value.updatedBy : undefined,
  };
}

export function readPublicationQualityResolutionSettings() {
  return normalizePublicationQualityResolutionSettings(readPlatformSettings().publicationQualityResolution);
}

export function savePublicationQualityResolutionSettings(settings: PublicationQualityResolutionSettings, updatedBy: string) {
  const platformSettings: ScholarivoPlatformSettings = readPlatformSettings();
  const saved = { ...normalizePublicationQualityResolutionSettings(settings), updatedAt: new Date().toISOString(), updatedBy };
  localStorage.setItem(PLATFORM_SETTINGS_STORAGE_KEY, JSON.stringify({ ...platformSettings, publicationQualityResolution: saved }));
  window.dispatchEvent(new CustomEvent(PUBLICATION_QUALITY_SETTINGS_CHANGED_EVENT, { detail: saved }));
  return saved;
}

export function usePublicationQualityResolutionSettings() {
  const [settings, setSettings] = useState(readPublicationQualityResolutionSettings);
  useEffect(() => {
    const refresh = () => setSettings(readPublicationQualityResolutionSettings());
    const refreshFromStorage = (event: StorageEvent) => { if (event.key === PLATFORM_SETTINGS_STORAGE_KEY) refresh(); };
    window.addEventListener(PUBLICATION_QUALITY_SETTINGS_CHANGED_EVENT, refresh);
    window.addEventListener("storage", refreshFromStorage);
    return () => {
      window.removeEventListener(PUBLICATION_QUALITY_SETTINGS_CHANGED_EVENT, refresh);
      window.removeEventListener("storage", refreshFromStorage);
    };
  }, []);
  return settings;
}
