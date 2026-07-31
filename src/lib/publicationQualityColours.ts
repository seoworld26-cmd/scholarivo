import { useEffect, useState } from "react";

export type QuartileColourKey = "q1" | "q2" | "q3" | "q4" | "other";
export type QuartileValue = "Q1" | "Q2" | "Q3" | "Q4" | "Other";
export interface ColourPair { background: string; text: string; }
export interface PublicationQualityColours {
  q1: ColourPair;
  q2: ColourPair;
  q3: ColourPair;
  q4: ColourPair;
  other: ColourPair;
  updatedAt?: string;
  updatedBy?: string;
}

export interface ScholarivoPlatformSettings {
  publicationQualityColours?: PublicationQualityColours;
  publicationQualityResolution?: unknown;
  [key: string]: unknown;
}

export const PLATFORM_SETTINGS_STORAGE_KEY = "scholarivo_platform_settings";
export const PUBLICATION_QUALITY_COLOURS_CHANGED_EVENT = "scholarivo:publication-quality-colours-changed";
export const SCHOLARIVO_DEFAULT_PUBLICATION_QUALITY_COLOURS: PublicationQualityColours = {
  q1: { background: "#15803D", text: "#FFFFFF" },
  q2: { background: "#0369A1", text: "#FFFFFF" },
  q3: { background: "#B45309", text: "#FFFFFF" },
  q4: { background: "#C2410C", text: "#FFFFFF" },
  other: { background: "#E2E8F0", text: "#334155" },
};

export const isHexColour = (value: unknown): value is string => /^#[0-9A-F]{6}$/i.test(String(value ?? "").trim());

const normalizePair = (value: any, fallback: ColourPair): ColourPair => ({
  background: isHexColour(value?.background) ? value.background.toUpperCase() : fallback.background,
  text: isHexColour(value?.text) ? value.text.toUpperCase() : fallback.text,
});

export function normalizePublicationQualityColours(value: any): PublicationQualityColours {
  return {
    q1: normalizePair(value?.q1, SCHOLARIVO_DEFAULT_PUBLICATION_QUALITY_COLOURS.q1),
    q2: normalizePair(value?.q2, SCHOLARIVO_DEFAULT_PUBLICATION_QUALITY_COLOURS.q2),
    q3: normalizePair(value?.q3, SCHOLARIVO_DEFAULT_PUBLICATION_QUALITY_COLOURS.q3),
    q4: normalizePair(value?.q4, SCHOLARIVO_DEFAULT_PUBLICATION_QUALITY_COLOURS.q4),
    other: normalizePair(value?.other, SCHOLARIVO_DEFAULT_PUBLICATION_QUALITY_COLOURS.other),
    updatedAt: typeof value?.updatedAt === "string" ? value.updatedAt : undefined,
    updatedBy: typeof value?.updatedBy === "string" ? value.updatedBy : undefined,
  };
}

export function readPlatformSettings(): ScholarivoPlatformSettings {
  if (typeof window === "undefined") return {};
  try {
    const parsed = JSON.parse(localStorage.getItem(PLATFORM_SETTINGS_STORAGE_KEY) || "{}");
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function readPublicationQualityColours() {
  return normalizePublicationQualityColours(readPlatformSettings().publicationQualityColours);
}

export function savePublicationQualityColours(colours: PublicationQualityColours, updatedBy: string) {
  const platformSettings = readPlatformSettings();
  const normalized = normalizePublicationQualityColours(colours);
  const saved = { ...normalized, updatedAt: new Date().toISOString(), updatedBy };
  localStorage.setItem(PLATFORM_SETTINGS_STORAGE_KEY, JSON.stringify({ ...platformSettings, publicationQualityColours: saved }));
  window.dispatchEvent(new CustomEvent(PUBLICATION_QUALITY_COLOURS_CHANGED_EVENT, { detail: saved }));
  return saved;
}

export function resetPublicationQualityColours(updatedBy: string) {
  return savePublicationQualityColours(SCHOLARIVO_DEFAULT_PUBLICATION_QUALITY_COLOURS, updatedBy);
}

export function getQuartileColourTokens(quartile: QuartileValue | string, platformSettings?: ScholarivoPlatformSettings | PublicationQualityColours) {
  const candidate = platformSettings && "q1" in platformSettings
    ? platformSettings as PublicationQualityColours
    : (platformSettings as ScholarivoPlatformSettings | undefined)?.publicationQualityColours;
  const colours = normalizePublicationQualityColours(candidate || readPlatformSettings().publicationQualityColours);
  const key = String(quartile).toLowerCase() as QuartileColourKey;
  return colours[key in colours ? key : "other"] as ColourPair;
}

export function applyPublicationQualityColourVariables(colours: PublicationQualityColours) {
  if (typeof document === "undefined") return;
  (["q1", "q2", "q3", "q4", "other"] as QuartileColourKey[]).forEach(key => {
    document.documentElement.style.setProperty(`--quartile-${key}-bg`, colours[key].background);
    document.documentElement.style.setProperty(`--quartile-${key}-text`, colours[key].text);
    document.documentElement.style.setProperty(key === "other" ? "--scholarivo-no-quartile" : `--scholarivo-${key}`, colours[key].background);
  });
}

export function usePublicationQualityColours() {
  const [colours, setColours] = useState(readPublicationQualityColours);
  useEffect(() => {
    const refresh = () => setColours(readPublicationQualityColours());
    const refreshFromStorage = (event: StorageEvent) => { if (event.key === PLATFORM_SETTINGS_STORAGE_KEY) refresh(); };
    window.addEventListener(PUBLICATION_QUALITY_COLOURS_CHANGED_EVENT, refresh);
    window.addEventListener("storage", refreshFromStorage);
    return () => {
      window.removeEventListener(PUBLICATION_QUALITY_COLOURS_CHANGED_EVENT, refresh);
      window.removeEventListener("storage", refreshFromStorage);
    };
  }, []);
  return colours;
}

export function PublicationQualityColourStyles() {
  const colours = usePublicationQualityColours();
  useEffect(() => applyPublicationQualityColourVariables(colours), [colours]);
  return null;
}

const channel = (hex: string, offset: number) => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
const luminanceChannel = (value: number) => value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
export function getContrastRatio(background: string, text: string) {
  if (!isHexColour(background) || !isHexColour(text)) return 0;
  const luminance = (hex: string) => 0.2126 * luminanceChannel(channel(hex, 1)) + 0.7152 * luminanceChannel(channel(hex, 3)) + 0.0722 * luminanceChannel(channel(hex, 5));
  const [lighter, darker] = [luminance(background), luminance(text)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

export function getContrastRating(background: string, text: string) {
  const ratio = getContrastRatio(background, text);
  return { ratio, label: ratio >= 4.5 ? "Good" : ratio >= 3 ? "Warning" : "Poor" } as const;
}
