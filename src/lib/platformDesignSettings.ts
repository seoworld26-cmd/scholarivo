import type { CSSProperties } from "react";
import { PLATFORM_SETTINGS_STORAGE_KEY, isHexColour, readPlatformSettings } from "@/lib/publicationQualityColours";

export const PLATFORM_DESIGN_SCHEMA_VERSION = 2;
export const PLATFORM_DESIGN_CHANGED_EVENT = "scholarivo:platform-design-changed";

export type CornerStyle = "current" | "rounded" | "soft-square" | "square";
export type SectionCornerStyle = "inherit" | "rounded" | "soft-square" | "square";
export type ShadowStyle = "none" | "subtle" | "current" | "elevated";
export type CardShadow = "inherit" | "none" | "subtle" | "elevated";
export type CardAnimation = "inherit" | "none" | "lift" | "fade" | "gentle-bounce";
export type AnimationTrigger = "page-load" | "hover" | "page-load-and-hover";

export interface CardDesignSettings {
  cardCornerStyle: SectionCornerStyle;
  cardBackground: string;
  cardBorderColour: string;
  cardBorderStyle: "none" | "solid" | "soft";
  cardShadow: CardShadow;
  cardAnimation: CardAnimation;
  animationTrigger: AnimationTrigger;
}

export interface PlatformDesignSettings {
  schemaVersion: number;
  updatedAt: string;
  updatedBy: string | null;
  general: {
    appearance: "light" | "dark" | "system";
    pageBackground: string; surfaceBackground: string; elevatedSurfaceBackground: string;
    primaryColour: string; secondaryColour: string; accentColour: string;
    primaryTextColour: string; secondaryTextColour: string; mutedTextColour: string;
    borderColour: string; successColour: string; warningColour: string; dangerColour: string; linkColour: string;
    fontFamily: string; headingWeight: number; bodyWeight: number;
    cornerStyle: CornerStyle; shadowStyle: ShadowStyle;
    animationMode: "off" | "subtle" | "standard" | "lively";
    respectReducedMotion: boolean; iconStyle: "current" | "outline" | "filled"; themePresetId: string;
  };
  profile: CardDesignSettings & {
    heroLayout: "current" | "photo-left" | "photo-right" | "centred" | "classic-dark";
    profilePhotoShape: "circle" | "rounded-square";
    profilePhotoPosition: "left" | "centre" | "right";
    showProfilePhoto: boolean; showProfessionalTitle: boolean; showInstitution: boolean; showLocation: boolean;
    showBiography: boolean; showResearchInterests: boolean; showIdentityLinks: boolean; showSocialLinks: boolean;
    showContactButton: boolean; showDownloadCvButton: boolean; showCitationSummary: boolean;
    showCitationGrowthChart: boolean; showResearchImpactCards: boolean;
    identityVisibility: Record<string, boolean>;
    sectionOrder: string[]; iconPosition: "top-left" | "top-right"; sectionHeadingAlignment: "left" | "centre";
    identityGroupLabel: string; socialGroupLabel: string;
    heroCtas: {
      visibility: Record<"publications" | "projects" | "contact", boolean>;
      labels: Record<"publications" | "projects" | "contact", string>;
      order: Array<"publications" | "projects" | "contact">;
      alignment: "left" | "centre" | "right";
      appearance: "classic" | "solid" | "outline";
    };
    researchImpactPlacement: "standard" | "below-hero" | "hidden";
    impactMetricVisibility: Record<string, boolean>;
    impactMetricOrder: string[];
  };
  metrics: CardDesignSettings & {
    coreImpactIconPosition: "top-left" | "top-right";
    indexingQualityIconPosition: "top-left" | "top-right";
    quartileBadgePosition: "top-left" | "top-right";
    showMetricIcons: boolean; showMetricSourceLabels: boolean;
    showCoreResearchImpact: boolean; showIndexingAndQuality: boolean; showCitationGrowth: boolean; showAcademicActivity: boolean;
    visibleMetrics: Record<string, boolean>; sectionOrder: string[];
    cardTypography: {
      fontFamily: string;
      labelWeight: number; valueWeight: number; captionWeight: number;
      labelColour: string; valueColour: string; captionColour: string;
    };
    sectionHeadingTypography: { fontFamily: string; fontWeight: number; fontColour: string };
    sectionLabels: Record<string, string>;
    metricLabels: Record<string, string>;
  };
  publications: CardDesignSettings & {
    showQualityBar: boolean; qualityBarAnimation: boolean; showQualityBarCounts: boolean;
    showQualityBarPercentages: boolean; showSjrExplanation: boolean;
    visibleTags: Record<string, boolean>; visibleButtons: Record<string, boolean>;
    tagOrder: string[]; buttonOrder: string[];
    showAuthors: boolean; showJournalTitle: boolean; showYear: boolean; showPublicationType: boolean;
    showVolumeIssue: boolean; showPageRange: boolean; showScopusEid: boolean;
    filterVisibility: Record<string, boolean>;
    layout: { contentDensity: "comfortable" | "compact"; metadataDensity: "full" | "standard" | "compact"; titleLineLimit: "two" | "three" | "unlimited"; actionRow: "bottom-left" | "wrapped" | "distributed"; showAbstract: boolean; abstractLength: "short" | "medium" | "long" };
    typography: Record<"title" | "authorsSource" | "metadata" | "helper", { fontFamily: string; fontWeight: number; fontColour: string }>;
    buttonLabels: Record<string, string>;
    buttonAppearance: { fontFamily: string; fontWeight: number; textColour: string; backgroundColour: string; borderColour: string; showBorder: boolean; cornerStyle: "existing" | "rounded" | "soft-square" | "square"; appearance: "existing" | "primary" | "outlined" | "soft" | "text" };
    tagLabels: Record<string, string>;
    tagAppearance: { fontFamily: string; fontWeight: number; textColour: string; cornerStyle: "existing" | "pill" | "rounded" | "square"; showBorder: boolean; borderColour: string };
    showQuartileFallbackIndicator: boolean;
    qualityBar: { showPublicCount: boolean; showHelperNote: boolean; showScopusCount: boolean; showScopusUnrankedCount: boolean; showQuartileLabels: boolean; showNoQuartileLabel: boolean; animationStyle: "reveal" | "fade" | "none"; animationDuration: "fast" | "standard" | "slow"; respectReducedMotion: boolean; height: "compact" | "standard"; outerRadius: "small" | "medium" | "large"; backgroundColour: string; dividerSoftness: "none" | "soft" | "visible"; segmentFontFamily: string; segmentFontWeight: number; summaryFontFamily: string; summaryColour: string; helperFontFamily: string; helperColour: string };
    filterLabels: Record<string, string>;
    filterAppearance: { searchPlaceholder: string; cornerStyle: "rounded" | "soft-square" | "square"; backgroundColour: string; borderStyle: "none" | "solid" | "soft"; borderColour: string; textColour: string; focusRingColour: string };
    pageText: { title: string; publicCountWording: string; scopusCountWording: string; scopusUnrankedWording: string; sjrNote: string };
    pageTypography: { title: { fontFamily: string; fontWeight: number; fontColour: string }; summary: { fontFamily: string; fontWeight: number; fontColour: string }; note: { fontFamily: string; fontWeight: number; fontColour: string } };
  };
  navigation: {
    logoPosition: "left"; showLogoText: boolean; showThemeToggle: boolean; showNotifications: boolean;
    showScholarAvatar: boolean; showScholarName: boolean; primaryItems: string[]; moreMenuItems: string[];
    navBackground: string; navTextColour: string; navTextSize: number; navFontWeight: number; activeItemColour: string; activeItemBackground: string; navBorderColour: string;
    activeItemStyle: "current" | "filled" | "outline" | "underline"; stickyHeader: boolean; compactHeader: boolean;
    headerBehavior: {
      mode: "compact-on-scroll" | "always-sticky" | "smart-hide" | "always-compact" | "static";
      scrollThreshold: number;
      compactHeight: "compact" | "balanced" | "spacious";
      navTextScale: number;
      logoScale: number;
      horizontalSpacing: "tight" | "balanced" | "current";
      scrolledBackground: "solid" | "soft-translucent" | "blurred-translucent" | "inherit";
      scrolledShadow: "none" | "subtle" | "medium";
      transition: "none" | "fast" | "smooth" | "relaxed";
      mobileOverride: "inherit" | "compact-sticky" | "smart-hide" | "static";
      respectReducedMotion: true;
    };
  };
}

const PROFILE_SECTIONS = ["biography", "researchIdentity", "researchInterests", "researchImpact", "featuredPublications", "projects", "awards", "contact"];
const HERO_CTA_KEYS = ["publications", "projects", "contact"];
const IMPACT_METRIC_KEYS = ["publications", "citations", "hIndex", "i10Index", "scopusPublications", "q1", "q2", "q3", "q4"];
const METRIC_SECTIONS = ["coreResearchImpact", "indexingAndQuality", "academicActivity", "citationGrowth"];
export const METRIC_FONT_OPTIONS = ["Inter, system-ui, sans-serif", "Manrope, system-ui, sans-serif", "'Plus Jakarta Sans', system-ui, sans-serif", "'Source Sans 3', system-ui, sans-serif", "system-ui, sans-serif"];
export const DEFAULT_METRIC_SECTION_LABELS: Record<string, string> = {
  coreResearchImpact: "Core Research Impact", indexingAndQuality: "Indexing and Publication Quality",
  citationGrowth: "Citation Growth by Year", academicActivity: "Academic Activity",
};
export const DEFAULT_METRIC_LABELS: Record<string, string> = {
  totalPublications: "Total Publications", googleScholarCitations: "Google Scholar Citations",
  googleScholarHIndex: "Google Scholar H Index", googleScholarI10Index: "Google Scholar I10 Index",
  scopusCitations: "Scopus Citations", scopusHIndex: "Scopus H Index", scopus: "Scopus",
  q1: "Q1", q2: "Q2", q3: "Q3", q4: "Q4", webOfScience: "Web of Science",
  scieSci: "SCI / SCIE", ssci: "SSCI", esci: "ESCI", ahci: "AHCI", abdc: "ABDC", abs: "ABS", otherIndexed: "Other Indexed",
};
export const PUBLICATION_TAG_KEYS = ["scopus", "sjrQuartile", "webOfScience", "abdc", "abs", "publicationType", "openAccess", "authorVerified", "googleScholarCitations", "scopusCitations", "featured"];
export const PUBLICATION_BUTTON_KEYS = ["viewAbstract", "doi", "cite", "announce", "aiSummary", "linkedinPost"];
export const PUBLICATION_FONT_OPTIONS = METRIC_FONT_OPTIONS;
export const DEFAULT_PUBLICATION_BUTTON_LABELS: Record<string, string> = { viewAbstract: "View Abstract", doi: "DOI", cite: "Cite", announce: "Announce", aiSummary: "AI Summary", linkedinPost: "LinkedIn Post" };
export const DEFAULT_PUBLICATION_TAG_LABELS: Record<string, string> = { scopus: "Scopus", sjrQuartile: "SJR quartile", webOfScience: "Web of Science", abdc: "ABDC", abs: "ABS", publicationType: "Publication type", openAccess: "Open Access", authorVerified: "Author verified", googleScholarCitations: "Google Scholar citations", scopusCitations: "Scopus citations", featured: "Featured" };
export const DEFAULT_PUBLICATION_FILTER_LABELS: Record<string, string> = { year: "Year", quartile: "Quartile", researchArea: "Research Area", sort: "Sort by" };
export const NAVIGATION_ITEMS = ["Profile", "Metrics", "Publications", "Projects", "Network"];
export const MORE_ITEMS = ["Research Intelligence", "Teaching", "Awards", "Experience", "Blog"];

const cardDefaults: CardDesignSettings = {
  cardCornerStyle: "inherit", cardBackground: "#FFFFFF", cardBorderColour: "#E2E8F0", cardBorderStyle: "soft",
  cardShadow: "inherit", cardAnimation: "inherit", animationTrigger: "page-load-and-hover",
};

export const SCHOLARIVO_DEFAULT_DESIGN_SETTINGS: PlatformDesignSettings = {
  schemaVersion: PLATFORM_DESIGN_SCHEMA_VERSION, updatedAt: "", updatedBy: null,
  general: {
    appearance: "light", pageBackground: "#F8FAFC", surfaceBackground: "#FFFFFF", elevatedSurfaceBackground: "#FFFFFF",
    primaryColour: "#06224A", secondaryColour: "#173B8F", accentColour: "#2563EB",
    primaryTextColour: "#0F172A", secondaryTextColour: "#334155", mutedTextColour: "#64748B",
    borderColour: "#E2E8F0", successColour: "#15803D", warningColour: "#B45309", dangerColour: "#DC2626", linkColour: "#2563EB",
    fontFamily: "Inter, system-ui, sans-serif", headingWeight: 700, bodyWeight: 400,
    cornerStyle: "current", shadowStyle: "current", animationMode: "standard", respectReducedMotion: true,
    iconStyle: "current", themePresetId: "scholarivo-current",
  },
  profile: {
    ...cardDefaults, heroLayout: "current", profilePhotoShape: "circle", profilePhotoPosition: "left",
    showProfilePhoto: true, showProfessionalTitle: true, showInstitution: true, showLocation: true,
    showBiography: true, showResearchInterests: true, showIdentityLinks: true, showSocialLinks: true,
    showContactButton: true, showDownloadCvButton: true, showCitationSummary: true,
    showCitationGrowthChart: true, showResearchImpactCards: true, sectionOrder: PROFILE_SECTIONS,
    identityVisibility: { googleScholar: true, orcid: true, scopus: true, wos: true, linkedin: true, email: true, facebook: true, whatsapp: true, xProfile: true, researchGate: true, website: true },
    iconPosition: "top-left", sectionHeadingAlignment: "left",
    identityGroupLabel: "Research Identity", socialGroupLabel: "Contact and Social",
    heroCtas: { visibility: { publications: false, projects: false, contact: false }, labels: { publications: "View Publications", projects: "Explore Projects", contact: "Contact" }, order: ["publications", "projects", "contact"], alignment: "left", appearance: "classic" },
    researchImpactPlacement: "standard",
    impactMetricVisibility: Object.fromEntries(IMPACT_METRIC_KEYS.map(key => [key, ["publications", "citations", "hIndex"].includes(key)])),
    impactMetricOrder: IMPACT_METRIC_KEYS,
  },
  metrics: {
    ...cardDefaults, coreImpactIconPosition: "top-right", indexingQualityIconPosition: "top-right", quartileBadgePosition: "top-right",
    showMetricIcons: true, showMetricSourceLabels: true, showCoreResearchImpact: true, showIndexingAndQuality: true,
    showCitationGrowth: true, showAcademicActivity: true,
    visibleMetrics: Object.fromEntries(["totalPublications", "googleScholarCitations", "googleScholarHIndex", "googleScholarI10Index", "scopusCitations", "scopusHIndex", "scopus", "q1", "q2", "q3", "q4", "webOfScience", "scieSci", "ssci", "esci", "ahci", "abdc", "abs", "otherIndexed"].map(key => [key, true])),
    sectionOrder: METRIC_SECTIONS,
    cardTypography: { fontFamily: "Inter, system-ui, sans-serif", labelWeight: 500, valueWeight: 700, captionWeight: 400, labelColour: "#64748B", valueColour: "#0F172A", captionColour: "#64748B" },
    sectionHeadingTypography: { fontFamily: "Inter, system-ui, sans-serif", fontWeight: 600, fontColour: "#0F172A" },
    sectionLabels: DEFAULT_METRIC_SECTION_LABELS,
    metricLabels: DEFAULT_METRIC_LABELS,
  },
  publications: {
    ...cardDefaults, showQualityBar: true, qualityBarAnimation: true, showQualityBarCounts: true,
    showQualityBarPercentages: false, showSjrExplanation: true,
    visibleTags: Object.fromEntries(PUBLICATION_TAG_KEYS.map(key => [key, true])),
    visibleButtons: Object.fromEntries(PUBLICATION_BUTTON_KEYS.map(key => [key, true])),
    tagOrder: PUBLICATION_TAG_KEYS, buttonOrder: PUBLICATION_BUTTON_KEYS,
    showAuthors: true, showJournalTitle: true, showYear: true, showPublicationType: true, showVolumeIssue: true,
    showPageRange: true, showScopusEid: true,
    filterVisibility: { search: true, year: true, quartile: true, researchArea: true, sort: true },
    layout: { contentDensity: "comfortable", metadataDensity: "full", titleLineLimit: "unlimited", actionRow: "wrapped", showAbstract: true, abstractLength: "medium" },
    typography: Object.fromEntries(["title", "authorsSource", "metadata", "helper"].map(key => [key, { fontFamily: "Inter, system-ui, sans-serif", fontWeight: key === "title" ? 600 : 400, fontColour: key === "title" ? "#0F172A" : "#64748B" }])) as PlatformDesignSettings["publications"]["typography"],
    buttonLabels: DEFAULT_PUBLICATION_BUTTON_LABELS,
    buttonAppearance: { fontFamily: "Inter, system-ui, sans-serif", fontWeight: 500, textColour: "#334155", backgroundColour: "#FFFFFF", borderColour: "#E2E8F0", showBorder: true, cornerStyle: "existing", appearance: "existing" },
    tagLabels: DEFAULT_PUBLICATION_TAG_LABELS,
    tagAppearance: { fontFamily: "Inter, system-ui, sans-serif", fontWeight: 600, textColour: "#334155", cornerStyle: "existing", showBorder: true, borderColour: "#E2E8F0" }, showQuartileFallbackIndicator: true,
    qualityBar: { showPublicCount: true, showHelperNote: true, showScopusCount: true, showScopusUnrankedCount: true, showQuartileLabels: true, showNoQuartileLabel: true, animationStyle: "reveal", animationDuration: "standard", respectReducedMotion: true, height: "standard", outerRadius: "medium", backgroundColour: "#F1F5F9", dividerSoftness: "soft", segmentFontFamily: "Inter, system-ui, sans-serif", segmentFontWeight: 700, summaryFontFamily: "Inter, system-ui, sans-serif", summaryColour: "#0B1F4D", helperFontFamily: "Inter, system-ui, sans-serif", helperColour: "#64748B" },
    filterLabels: DEFAULT_PUBLICATION_FILTER_LABELS,
    filterAppearance: { searchPlaceholder: "Search publications...", cornerStyle: "rounded", backgroundColour: "#FFFFFF", borderStyle: "soft", borderColour: "#E2E8F0", textColour: "#0F172A", focusRingColour: "#2563EB" },
    pageText: { title: "Publications", publicCountWording: "public publications", scopusCountWording: "Scopus indexed", scopusUnrankedWording: "Scopus without a matched quartile", sjrNote: "*Quartiles use the publication-year SJR edition; clearly labelled Current values are fallbacks when that edition is unavailable." },
    pageTypography: { title: { fontFamily: "Inter, system-ui, sans-serif", fontWeight: 700, fontColour: "#0F172A" }, summary: { fontFamily: "Inter, system-ui, sans-serif", fontWeight: 600, fontColour: "#0B1F4D" }, note: { fontFamily: "Inter, system-ui, sans-serif", fontWeight: 400, fontColour: "#64748B" } },
  },
  navigation: {
    logoPosition: "left", showLogoText: true, showThemeToggle: true, showNotifications: true, showScholarAvatar: true, showScholarName: true,
    primaryItems: NAVIGATION_ITEMS, moreMenuItems: MORE_ITEMS,
    navBackground: "#FFFFFF", navTextColour: "#475569", navTextSize: 14, navFontWeight: 600, activeItemColour: "#2563EB", activeItemBackground: "#EFF6FF",
    navBorderColour: "#E5EAF1", activeItemStyle: "current", stickyHeader: true, compactHeader: false,
    headerBehavior: { mode: "compact-on-scroll", scrollThreshold: 80, compactHeight: "balanced", navTextScale: 92, logoScale: 92, horizontalSpacing: "balanced", scrolledBackground: "blurred-translucent", scrolledShadow: "subtle", transition: "smooth", mobileOverride: "inherit", respectReducedMotion: true },
  },
};

const object = (value: unknown): Record<string, any> => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, any> : {};
const choice = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T => allowed.includes(value as T) ? value as T : fallback;
const bool = (value: unknown, fallback: boolean) => typeof value === "boolean" ? value : fallback;
const colour = (value: unknown, fallback: string) => isHexColour(value) ? String(value).toUpperCase() : fallback;
const weight = (value: unknown, fallback: number) => [300, 400, 500, 600, 700, 800, 900].includes(Number(value)) ? Number(value) : fallback;

const rgb = (value: string): [number, number, number] | null => {
  const match = /^#([0-9a-f]{6})$/i.exec(value);
  if (!match) return null;
  return [
    Number.parseInt(match[1].slice(0, 2), 16),
    Number.parseInt(match[1].slice(2, 4), 16),
    Number.parseInt(match[1].slice(4, 6), 16),
  ];
};

const relativeLuminance = (value: string): number | null => {
  const channels = rgb(value);
  if (!channels) return null;
  const linear = channels.map(channel => {
    const normal = channel / 255;
    return normal <= 0.03928 ? normal / 12.92 : ((normal + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
};

export function ensureReadableTextColour(
  background: string,
  foreground: string,
  minimumContrast = 4.5,
): string {
  const backgroundLuminance = relativeLuminance(background);
  const foregroundLuminance = relativeLuminance(foreground);
  if (backgroundLuminance === null || foregroundLuminance === null) return foreground;
  const contrast = (Math.max(backgroundLuminance, foregroundLuminance) + 0.05) /
    (Math.min(backgroundLuminance, foregroundLuminance) + 0.05);
  if (contrast >= minimumContrast) return foreground;
  return backgroundLuminance > 0.45 ? "#0F172A" : "#F8FAFC";
}

const ordered = (value: unknown, allowed: string[], fallback: string[], required: string[] = []) => {
  const unique = Array.isArray(value) ? [...new Set(value.filter(item => allowed.includes(String(item))).map(String))] : [];
  const resolved = unique.length ? unique : [...fallback];
  required.forEach(item => { if (!resolved.includes(item)) resolved.push(item); });
  return resolved;
};
const boolRecord = (value: unknown, fallback: Record<string, boolean>) => Object.fromEntries(Object.entries(fallback).map(([key, current]) => [key, bool(object(value)[key], current)]));
const labelRecord = (value: unknown, fallback: Record<string, string>) => Object.fromEntries(Object.entries(fallback).map(([key, current]) => { const candidate = object(value)[key]; return [key, typeof candidate === "string" && candidate.trim() ? candidate.trim().slice(0, 80) : current]; }));
const metricFont = (value: unknown, fallback: string) => METRIC_FONT_OPTIONS.includes(String(value)) ? String(value) : fallback;
const boundedNumber = (value: unknown, min: number, max: number, fallback: number) => Number.isFinite(Number(value)) ? Math.min(max, Math.max(min, Number(value))) : fallback;
const boundedLabel = (value: unknown, fallback: string) => typeof value === "string" && value.trim() ? value.trim().slice(0, 80) : fallback;

export function normalizePlatformDesignSettings(value: unknown): PlatformDesignSettings {
  const raw = object(value); const g = object(raw.general); const p = object(raw.profile); const m = object(raw.metrics); const u = object(raw.publications); const n = object(raw.navigation);
  const card = (section: Record<string, any>, fallback: CardDesignSettings): CardDesignSettings => ({
    cardCornerStyle: choice(section.cardCornerStyle, ["inherit", "rounded", "soft-square", "square"], fallback.cardCornerStyle),
    cardBackground: colour(section.cardBackground, fallback.cardBackground), cardBorderColour: colour(section.cardBorderColour, fallback.cardBorderColour),
    cardBorderStyle: choice(section.cardBorderStyle, ["none", "solid", "soft"], fallback.cardBorderStyle),
    cardShadow: choice(section.cardShadow, ["inherit", "none", "subtle", "elevated"], fallback.cardShadow),
    cardAnimation: choice(section.cardAnimation, ["inherit", "none", "lift", "fade", "gentle-bounce"], fallback.cardAnimation),
    animationTrigger: choice(section.animationTrigger, ["page-load", "hover", "page-load-and-hover"], fallback.animationTrigger),
  });
  return {
    schemaVersion: PLATFORM_DESIGN_SCHEMA_VERSION, updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : "", updatedBy: typeof raw.updatedBy === "string" ? raw.updatedBy : null,
    general: {
      appearance: choice(g.appearance, ["light", "dark", "system"], SCHOLARIVO_DEFAULT_DESIGN_SETTINGS.general.appearance),
      pageBackground: colour(g.pageBackground, SCHOLARIVO_DEFAULT_DESIGN_SETTINGS.general.pageBackground), surfaceBackground: colour(g.surfaceBackground, SCHOLARIVO_DEFAULT_DESIGN_SETTINGS.general.surfaceBackground), elevatedSurfaceBackground: colour(g.elevatedSurfaceBackground, SCHOLARIVO_DEFAULT_DESIGN_SETTINGS.general.elevatedSurfaceBackground),
      primaryColour: colour(g.primaryColour, SCHOLARIVO_DEFAULT_DESIGN_SETTINGS.general.primaryColour), secondaryColour: colour(g.secondaryColour, SCHOLARIVO_DEFAULT_DESIGN_SETTINGS.general.secondaryColour), accentColour: colour(g.accentColour, SCHOLARIVO_DEFAULT_DESIGN_SETTINGS.general.accentColour),
      primaryTextColour: colour(g.primaryTextColour, SCHOLARIVO_DEFAULT_DESIGN_SETTINGS.general.primaryTextColour), secondaryTextColour: colour(g.secondaryTextColour, SCHOLARIVO_DEFAULT_DESIGN_SETTINGS.general.secondaryTextColour), mutedTextColour: colour(g.mutedTextColour, SCHOLARIVO_DEFAULT_DESIGN_SETTINGS.general.mutedTextColour), borderColour: colour(g.borderColour, SCHOLARIVO_DEFAULT_DESIGN_SETTINGS.general.borderColour),
      successColour: colour(g.successColour, SCHOLARIVO_DEFAULT_DESIGN_SETTINGS.general.successColour), warningColour: colour(g.warningColour, SCHOLARIVO_DEFAULT_DESIGN_SETTINGS.general.warningColour), dangerColour: colour(g.dangerColour, SCHOLARIVO_DEFAULT_DESIGN_SETTINGS.general.dangerColour), linkColour: colour(g.linkColour, SCHOLARIVO_DEFAULT_DESIGN_SETTINGS.general.linkColour),
      fontFamily: typeof g.fontFamily === "string" && g.fontFamily.trim() ? g.fontFamily.slice(0, 120) : SCHOLARIVO_DEFAULT_DESIGN_SETTINGS.general.fontFamily,
      headingWeight: weight(g.headingWeight, SCHOLARIVO_DEFAULT_DESIGN_SETTINGS.general.headingWeight), bodyWeight: weight(g.bodyWeight, SCHOLARIVO_DEFAULT_DESIGN_SETTINGS.general.bodyWeight),
      cornerStyle: choice(g.cornerStyle, ["current", "rounded", "soft-square", "square"], SCHOLARIVO_DEFAULT_DESIGN_SETTINGS.general.cornerStyle), shadowStyle: choice(g.shadowStyle, ["none", "subtle", "current", "elevated"], SCHOLARIVO_DEFAULT_DESIGN_SETTINGS.general.shadowStyle),
      animationMode: choice(g.animationMode, ["off", "subtle", "standard", "lively"], SCHOLARIVO_DEFAULT_DESIGN_SETTINGS.general.animationMode), respectReducedMotion: bool(g.respectReducedMotion, true), iconStyle: choice(g.iconStyle, ["current", "outline", "filled"], "current"), themePresetId: ["scholarivo-current", "scholarivo-custom"].includes(g.themePresetId) ? g.themePresetId : "scholarivo-current",
    },
    profile: (() => { const d = SCHOLARIVO_DEFAULT_DESIGN_SETTINGS.profile, ctas = object(p.heroCtas); return { ...card(p, d), heroLayout: choice(p.heroLayout, ["current", "photo-left", "photo-right", "centred", "classic-dark"], "current"), profilePhotoShape: choice(p.profilePhotoShape, ["circle", "rounded-square"], "circle"), profilePhotoPosition: choice(p.profilePhotoPosition, ["left", "centre", "right"], "left"), showProfilePhoto: bool(p.showProfilePhoto, true), showProfessionalTitle: bool(p.showProfessionalTitle, true), showInstitution: bool(p.showInstitution, true), showLocation: bool(p.showLocation, true), showBiography: bool(p.showBiography, true), showResearchInterests: bool(p.showResearchInterests, true), showIdentityLinks: bool(p.showIdentityLinks, true), showSocialLinks: bool(p.showSocialLinks, true), showContactButton: bool(p.showContactButton, true), showDownloadCvButton: bool(p.showDownloadCvButton, true), showCitationSummary: bool(p.showCitationSummary, true), showCitationGrowthChart: bool(p.showCitationGrowthChart, true), showResearchImpactCards: bool(p.showResearchImpactCards, true), identityVisibility: boolRecord(p.identityVisibility, d.identityVisibility), sectionOrder: ordered(p.sectionOrder, PROFILE_SECTIONS, PROFILE_SECTIONS), iconPosition: choice(p.iconPosition, ["top-left", "top-right"], "top-left"), sectionHeadingAlignment: choice(p.sectionHeadingAlignment, ["left", "centre"], "left"), identityGroupLabel: boundedLabel(p.identityGroupLabel, d.identityGroupLabel), socialGroupLabel: boundedLabel(p.socialGroupLabel, d.socialGroupLabel), heroCtas: { visibility: boolRecord(ctas.visibility, d.heroCtas.visibility) as typeof d.heroCtas.visibility, labels: labelRecord(ctas.labels, d.heroCtas.labels) as typeof d.heroCtas.labels, order: ordered(ctas.order, HERO_CTA_KEYS, HERO_CTA_KEYS) as typeof d.heroCtas.order, alignment: choice(ctas.alignment, ["left", "centre", "right"], d.heroCtas.alignment), appearance: choice(ctas.appearance, ["classic", "solid", "outline"], d.heroCtas.appearance) }, researchImpactPlacement: choice(p.researchImpactPlacement, ["standard", "below-hero", "hidden"], d.researchImpactPlacement), impactMetricVisibility: boolRecord(p.impactMetricVisibility, d.impactMetricVisibility), impactMetricOrder: ordered(p.impactMetricOrder, IMPACT_METRIC_KEYS, IMPACT_METRIC_KEYS) }; })(),
    metrics: { ...card(m, SCHOLARIVO_DEFAULT_DESIGN_SETTINGS.metrics), coreImpactIconPosition: choice(m.coreImpactIconPosition, ["top-left", "top-right"], "top-right"), indexingQualityIconPosition: choice(m.indexingQualityIconPosition, ["top-left", "top-right"], "top-right"), quartileBadgePosition: choice(m.quartileBadgePosition, ["top-left", "top-right"], "top-right"), showMetricIcons: bool(m.showMetricIcons, true), showMetricSourceLabels: bool(m.showMetricSourceLabels, true), showCoreResearchImpact: bool(m.showCoreResearchImpact, true), showIndexingAndQuality: bool(m.showIndexingAndQuality, true), showCitationGrowth: bool(m.showCitationGrowth, true), showAcademicActivity: bool(m.showAcademicActivity, true), visibleMetrics: boolRecord(m.visibleMetrics, SCHOLARIVO_DEFAULT_DESIGN_SETTINGS.metrics.visibleMetrics), sectionOrder: ordered(m.sectionOrder, METRIC_SECTIONS, METRIC_SECTIONS), cardTypography: { fontFamily: metricFont(object(m.cardTypography).fontFamily, SCHOLARIVO_DEFAULT_DESIGN_SETTINGS.metrics.cardTypography.fontFamily), labelWeight: weight(object(m.cardTypography).labelWeight, 500), valueWeight: weight(object(m.cardTypography).valueWeight, 700), captionWeight: weight(object(m.cardTypography).captionWeight, 400), labelColour: colour(object(m.cardTypography).labelColour, "#64748B"), valueColour: colour(object(m.cardTypography).valueColour, "#0F172A"), captionColour: colour(object(m.cardTypography).captionColour, "#64748B") }, sectionHeadingTypography: { fontFamily: metricFont(object(m.sectionHeadingTypography).fontFamily, SCHOLARIVO_DEFAULT_DESIGN_SETTINGS.metrics.sectionHeadingTypography.fontFamily), fontWeight: weight(object(m.sectionHeadingTypography).fontWeight, 600), fontColour: colour(object(m.sectionHeadingTypography).fontColour, "#0F172A") }, sectionLabels: labelRecord(m.sectionLabels, DEFAULT_METRIC_SECTION_LABELS), metricLabels: labelRecord(m.metricLabels, DEFAULT_METRIC_LABELS) },
    publications: (() => {
      const d = SCHOLARIVO_DEFAULT_DESIGN_SETTINGS.publications, layout = object(u.layout), typography = object(u.typography), buttons = object(u.buttonAppearance), tags = object(u.tagAppearance), quality = object(u.qualityBar), filters = object(u.filterAppearance), pageText = object(u.pageText), pageTypography = object(u.pageTypography);
      const textStyle = (value: unknown, fallback: { fontFamily: string; fontWeight: number; fontColour: string }) => { const item = object(value); return { fontFamily: metricFont(item.fontFamily, fallback.fontFamily), fontWeight: weight(item.fontWeight, fallback.fontWeight), fontColour: colour(item.fontColour, fallback.fontColour) }; };
      const boundedText = (value: unknown, fallback: string, max = 160) => typeof value === "string" && value.trim() ? value.trim().slice(0, max) : fallback;
      return { ...card(u, d), showQualityBar: bool(u.showQualityBar, true), qualityBarAnimation: bool(u.qualityBarAnimation, true), showQualityBarCounts: bool(u.showQualityBarCounts, true), showQualityBarPercentages: bool(u.showQualityBarPercentages, false), showSjrExplanation: bool(u.showSjrExplanation, true), visibleTags: boolRecord(u.visibleTags, d.visibleTags), visibleButtons: boolRecord(u.visibleButtons, d.visibleButtons), tagOrder: ordered(u.tagOrder, PUBLICATION_TAG_KEYS, PUBLICATION_TAG_KEYS), buttonOrder: ordered(u.buttonOrder, PUBLICATION_BUTTON_KEYS, PUBLICATION_BUTTON_KEYS), showAuthors: bool(u.showAuthors, true), showJournalTitle: bool(u.showJournalTitle, true), showYear: bool(u.showYear, true), showPublicationType: bool(u.showPublicationType, true), showVolumeIssue: bool(u.showVolumeIssue, true), showPageRange: bool(u.showPageRange, true), showScopusEid: bool(u.showScopusEid, true), filterVisibility: boolRecord(u.filterVisibility, d.filterVisibility),
        layout: { contentDensity: choice(layout.contentDensity, ["comfortable", "compact"], d.layout.contentDensity), metadataDensity: choice(layout.metadataDensity, ["full", "standard", "compact"], d.layout.metadataDensity), titleLineLimit: choice(layout.titleLineLimit, ["two", "three", "unlimited"], d.layout.titleLineLimit), actionRow: choice(layout.actionRow, ["bottom-left", "wrapped", "distributed"], d.layout.actionRow), showAbstract: bool(layout.showAbstract, true), abstractLength: choice(layout.abstractLength, ["short", "medium", "long"], d.layout.abstractLength) },
        typography: { title: textStyle(typography.title, d.typography.title), authorsSource: textStyle(typography.authorsSource, d.typography.authorsSource), metadata: textStyle(typography.metadata, d.typography.metadata), helper: textStyle(typography.helper, d.typography.helper) },
        buttonLabels: labelRecord(u.buttonLabels, DEFAULT_PUBLICATION_BUTTON_LABELS), buttonAppearance: { fontFamily: metricFont(buttons.fontFamily, d.buttonAppearance.fontFamily), fontWeight: weight(buttons.fontWeight, d.buttonAppearance.fontWeight), textColour: colour(buttons.textColour, d.buttonAppearance.textColour), backgroundColour: colour(buttons.backgroundColour, d.buttonAppearance.backgroundColour), borderColour: colour(buttons.borderColour, d.buttonAppearance.borderColour), showBorder: bool(buttons.showBorder, true), cornerStyle: choice(buttons.cornerStyle, ["existing", "rounded", "soft-square", "square"], d.buttonAppearance.cornerStyle), appearance: choice(buttons.appearance, ["existing", "primary", "outlined", "soft", "text"], d.buttonAppearance.appearance) },
        tagLabels: labelRecord(u.tagLabels, DEFAULT_PUBLICATION_TAG_LABELS), tagAppearance: { fontFamily: metricFont(tags.fontFamily, d.tagAppearance.fontFamily), fontWeight: weight(tags.fontWeight, d.tagAppearance.fontWeight), textColour: colour(tags.textColour, d.tagAppearance.textColour), cornerStyle: choice(tags.cornerStyle, ["existing", "pill", "rounded", "square"], d.tagAppearance.cornerStyle), showBorder: bool(tags.showBorder, true), borderColour: colour(tags.borderColour, d.tagAppearance.borderColour) }, showQuartileFallbackIndicator: bool(u.showQuartileFallbackIndicator, true),
        qualityBar: { showPublicCount: bool(quality.showPublicCount, true), showHelperNote: bool(quality.showHelperNote, true), showScopusCount: bool(quality.showScopusCount, true), showScopusUnrankedCount: bool(quality.showScopusUnrankedCount, true), showQuartileLabels: bool(quality.showQuartileLabels, true), showNoQuartileLabel: bool(quality.showNoQuartileLabel, true), animationStyle: choice(quality.animationStyle, ["reveal", "fade", "none"], d.qualityBar.animationStyle), animationDuration: choice(quality.animationDuration, ["fast", "standard", "slow"], d.qualityBar.animationDuration), respectReducedMotion: bool(quality.respectReducedMotion, true), height: choice(quality.height, ["compact", "standard"], d.qualityBar.height), outerRadius: choice(quality.outerRadius, ["small", "medium", "large"], d.qualityBar.outerRadius), backgroundColour: colour(quality.backgroundColour, d.qualityBar.backgroundColour), dividerSoftness: choice(quality.dividerSoftness, ["none", "soft", "visible"], d.qualityBar.dividerSoftness), segmentFontFamily: metricFont(quality.segmentFontFamily, d.qualityBar.segmentFontFamily), segmentFontWeight: weight(quality.segmentFontWeight, d.qualityBar.segmentFontWeight), summaryFontFamily: metricFont(quality.summaryFontFamily, d.qualityBar.summaryFontFamily), summaryColour: colour(quality.summaryColour, d.qualityBar.summaryColour), helperFontFamily: metricFont(quality.helperFontFamily, d.qualityBar.helperFontFamily), helperColour: colour(quality.helperColour, d.qualityBar.helperColour) },
        filterLabels: labelRecord(u.filterLabels, DEFAULT_PUBLICATION_FILTER_LABELS), filterAppearance: { searchPlaceholder: boundedText(filters.searchPlaceholder, d.filterAppearance.searchPlaceholder, 80), cornerStyle: choice(filters.cornerStyle, ["rounded", "soft-square", "square"], d.filterAppearance.cornerStyle), backgroundColour: colour(filters.backgroundColour, d.filterAppearance.backgroundColour), borderStyle: choice(filters.borderStyle, ["none", "solid", "soft"], d.filterAppearance.borderStyle), borderColour: colour(filters.borderColour, d.filterAppearance.borderColour), textColour: colour(filters.textColour, d.filterAppearance.textColour), focusRingColour: colour(filters.focusRingColour, d.filterAppearance.focusRingColour) },
        pageText: { title: boundedText(pageText.title, d.pageText.title, 80), publicCountWording: boundedText(pageText.publicCountWording, d.pageText.publicCountWording), scopusCountWording: boundedText(pageText.scopusCountWording, d.pageText.scopusCountWording), scopusUnrankedWording: boundedText(pageText.scopusUnrankedWording, d.pageText.scopusUnrankedWording), sjrNote: boundedText(pageText.sjrNote, d.pageText.sjrNote, 320) }, pageTypography: { title: textStyle(pageTypography.title, d.pageTypography.title), summary: textStyle(pageTypography.summary, d.pageTypography.summary), note: textStyle(pageTypography.note, d.pageTypography.note) } };
    })(),
    navigation: (() => { const d = SCHOLARIVO_DEFAULT_DESIGN_SETTINGS.navigation, h = object(n.headerBehavior); const legacyMode = n.compactHeader === true ? "always-compact" : n.stickyHeader === false ? "static" : d.headerBehavior.mode; const legacyPaleText = Number(raw.schemaVersion || 1) < PLATFORM_DESIGN_SCHEMA_VERSION && String(n.navTextColour || "").toUpperCase() === "#64748B"; return { logoPosition: "left" as const, showLogoText: bool(n.showLogoText, true), showThemeToggle: bool(n.showThemeToggle, true), showNotifications: bool(n.showNotifications, true), showScholarAvatar: bool(n.showScholarAvatar, true), showScholarName: bool(n.showScholarName, true), primaryItems: ordered(n.primaryItems, NAVIGATION_ITEMS, NAVIGATION_ITEMS, ["Profile"]), moreMenuItems: ordered(n.moreMenuItems, MORE_ITEMS, MORE_ITEMS), navBackground: colour(n.navBackground, "#FFFFFF"), navTextColour: legacyPaleText ? "#475569" : colour(n.navTextColour, "#475569"), navTextSize: boundedNumber(n.navTextSize, 13, 16, d.navTextSize), navFontWeight: weight(n.navFontWeight, d.navFontWeight), activeItemColour: colour(n.activeItemColour, "#2563EB"), activeItemBackground: colour(n.activeItemBackground, "#EFF6FF"), navBorderColour: colour(n.navBorderColour, "#E5EAF1"), activeItemStyle: choice(n.activeItemStyle, ["current", "filled", "outline", "underline"], "current"), stickyHeader: bool(n.stickyHeader, true), compactHeader: bool(n.compactHeader, false), headerBehavior: { mode: choice(h.mode, ["compact-on-scroll", "always-sticky", "smart-hide", "always-compact", "static"], legacyMode), scrollThreshold: boundedNumber(h.scrollThreshold, 20, 240, d.headerBehavior.scrollThreshold), compactHeight: choice(h.compactHeight, ["compact", "balanced", "spacious"], d.headerBehavior.compactHeight), navTextScale: boundedNumber(h.navTextScale, 85, 100, d.headerBehavior.navTextScale), logoScale: boundedNumber(h.logoScale, 80, 100, d.headerBehavior.logoScale), horizontalSpacing: choice(h.horizontalSpacing, ["tight", "balanced", "current"], d.headerBehavior.horizontalSpacing), scrolledBackground: choice(h.scrolledBackground, ["solid", "soft-translucent", "blurred-translucent", "inherit"], d.headerBehavior.scrolledBackground), scrolledShadow: choice(h.scrolledShadow, ["none", "subtle", "medium"], d.headerBehavior.scrolledShadow), transition: choice(h.transition, ["none", "fast", "smooth", "relaxed"], d.headerBehavior.transition), mobileOverride: choice(h.mobileOverride, ["inherit", "compact-sticky", "smart-hide", "static"], d.headerBehavior.mobileOverride), respectReducedMotion: true as const } }; })(),
  };
}

export function readPlatformDesignSettings() { return normalizePlatformDesignSettings(readPlatformSettings().platformDesignSettings); }
export function savePlatformDesignSettings(settings: PlatformDesignSettings, updatedBy: string) {
  const platform = readPlatformSettings(); const saved = normalizePlatformDesignSettings({ ...settings, updatedAt: new Date().toISOString(), updatedBy });
  localStorage.setItem(PLATFORM_SETTINGS_STORAGE_KEY, JSON.stringify({ ...platform, platformDesignSettings: saved }));
  window.dispatchEvent(new CustomEvent(PLATFORM_DESIGN_CHANGED_EVENT, { detail: saved })); return saved;
}

export function getPublicDesignVariables(settings: PlatformDesignSettings): CSSProperties {
  const g = settings.general; const radius = g.cornerStyle === "square" ? "0px" : g.cornerStyle === "soft-square" ? "8px" : g.cornerStyle === "rounded" ? "20px" : "12px";
  const shadow = g.shadowStyle === "none" || g.shadowStyle === "current" ? "none" : g.shadowStyle === "subtle" ? "0 2px 8px rgba(15,23,42,.06)" : "0 18px 40px rgba(15,23,42,.15)";
  const nativeDark = g.appearance === "dark" && g.themePresetId === "scholarivo-current";
  return { ["--scholarivo-page-bg" as string]: nativeDark ? "#071225" : g.pageBackground, ["--scholarivo-surface" as string]: nativeDark ? "#0F1F38" : g.surfaceBackground, ["--scholarivo-surface-elevated" as string]: nativeDark ? "#142844" : g.elevatedSurfaceBackground, ["--scholarivo-primary" as string]: g.primaryColour, ["--scholarivo-secondary" as string]: g.secondaryColour, ["--scholarivo-accent" as string]: g.accentColour, ["--scholarivo-text-primary" as string]: nativeDark ? "#F8FAFC" : g.primaryTextColour, ["--scholarivo-text-secondary" as string]: nativeDark ? "#CBD5E1" : g.secondaryTextColour, ["--scholarivo-text-muted" as string]: nativeDark ? "#94A3B8" : g.mutedTextColour, ["--scholarivo-border" as string]: nativeDark ? "#334155" : g.borderColour, ["--scholarivo-link" as string]: g.linkColour, ["--scholarivo-success" as string]: g.successColour, ["--scholarivo-warning" as string]: g.warningColour, ["--scholarivo-danger" as string]: g.dangerColour, ["--scholarivo-radius-card" as string]: radius, ["--scholarivo-shadow-card" as string]: shadow, ["--scholarivo-font" as string]: g.fontFamily, ["--scholarivo-heading-weight" as string]: String(g.headingWeight), ["--scholarivo-body-weight" as string]: String(g.bodyWeight) } as CSSProperties;
}

export function getCardDesignStyle(section: CardDesignSettings, general: PlatformDesignSettings["general"]): CSSProperties {
  const unchangedCurrent = section.cardCornerStyle === "inherit" && section.cardBackground === "#FFFFFF" && section.cardBorderColour === "#E2E8F0" && section.cardBorderStyle === "soft" && section.cardShadow === "inherit";
  if (unchangedCurrent) return {};
  const radius = section.cardCornerStyle === "inherit" ? "var(--scholarivo-radius-card)" : section.cardCornerStyle === "square" ? "0px" : section.cardCornerStyle === "soft-square" ? "8px" : "20px";
  const shadow = section.cardShadow === "inherit" ? "var(--scholarivo-shadow-card)" : section.cardShadow === "none" ? "none" : section.cardShadow === "subtle" ? "0 2px 8px rgba(15,23,42,.06)" : "0 18px 40px rgba(15,23,42,.15)";
  return { backgroundColor: section.cardBackground || general.surfaceBackground, borderColor: section.cardBorderColour, borderStyle: section.cardBorderStyle === "none" ? "none" : "solid", borderWidth: section.cardBorderStyle === "none" ? 0 : 1, borderRadius: radius, boxShadow: shadow };
}

export function getCardAnimationClass(section: CardDesignSettings) {
  if (section.cardAnimation === "none") return "";
  if (section.cardAnimation === "fade") return "scholarivo-card-animation-fade";
  if (section.cardAnimation === "gentle-bounce") return "scholarivo-card-animation-gentle-bounce";
  if (section.cardAnimation === "lift") return "scholarivo-card-animation-lift";
  return "hover-lift";
}

export const moveOrderedItem = (items: string[], item: string, direction: -1 | 1) => { const next = [...items]; const index = next.indexOf(item); const target = index + direction; if (index < 0 || target < 0 || target >= next.length) return next; [next[index], next[target]] = [next[target], next[index]]; return next; };
