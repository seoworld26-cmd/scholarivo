import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const compilerOptions = { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX };
const settingsSource = await readFile(new URL("../src/lib/platformDesignSettings.ts", import.meta.url), "utf8");
const stub = `data:text/javascript;base64,${Buffer.from(`export const PLATFORM_SETTINGS_STORAGE_KEY="scholarivo_platform_settings"; export const isHexColour=v=>/^#[0-9A-F]{6}$/i.test(String(v||"")); export const readPlatformSettings=()=>({});`).toString("base64")}`;
const settingsCompiled = ts.transpileModule(settingsSource, { compilerOptions }).outputText.replace('from "@/lib/publicationQualityColours"', `from "${stub}"`);
const design = await import(`data:text/javascript;base64,${Buffer.from(settingsCompiled).toString("base64")}`);

test("design defaults preserve Scholarivo's native public configuration", () => {
  const defaults = design.SCHOLARIVO_DEFAULT_DESIGN_SETTINGS;
  assert.equal(defaults.general.themePresetId, "scholarivo-current");
  assert.equal(defaults.publications.showQualityBar, true);
  assert.equal(defaults.publications.visibleTags.sjrQuartile, true);
  assert.equal(defaults.publications.visibleButtons.doi, true);
  assert.equal(defaults.metrics.cardCornerStyle, "inherit");
  assert.equal(defaults.metrics.quartileBadgePosition, "top-right");
  assert.equal(defaults.metrics.cardTypography.fontFamily, "Inter, system-ui, sans-serif");
  assert.equal(defaults.metrics.sectionHeadingTypography.fontWeight, 600);
  assert.equal(defaults.metrics.sectionLabels.coreResearchImpact, "Core Research Impact");
  assert.equal(defaults.metrics.metricLabels.scieSci, "SCI / SCIE");
  assert.equal("showArticleNumber" in defaults.publications, false);
  assert.equal(defaults.publications.layout.contentDensity, "comfortable");
  assert.equal(defaults.publications.buttonLabels.viewAbstract, "View Abstract");
  assert.equal(defaults.publications.qualityBar.animationStyle, "reveal");
  assert.deepEqual(defaults.navigation.primaryItems, ["Profile", "Metrics", "Publications", "Projects", "Network"]);
  assert.deepEqual(defaults.navigation.moreMenuItems, ["Research Intelligence", "Teaching", "Awards", "Experience", "Blog"]);
  assert.equal(defaults.navigation.navTextSize, 14);
  assert.equal(defaults.navigation.navFontWeight, 600);
  assert.equal(defaults.navigation.navTextColour, "#475569");
  assert.equal(design.ensureReadableTextColour("#FFFFFF", "#CBD5E1"), "#0F172A");
  assert.equal(design.ensureReadableTextColour("#FFFFFF", "#475569"), "#475569");
});

test("invalid and partial design settings safely merge with defaults", () => {
  const normalized = design.normalizePlatformDesignSettings({ general: { accentColour: "red", animationMode: "loop-forever" }, navigation: { primaryItems: ["Metrics", "Metrics", "Unknown"] }, publications: { buttonOrder: ["doi", "doi", "invalid"] } });
  assert.equal(normalized.general.accentColour, "#2563EB");
  assert.equal(normalized.general.animationMode, "standard");
  assert.deepEqual(normalized.navigation.primaryItems, ["Metrics", "Profile"]);
  assert.deepEqual(normalized.publications.buttonOrder, ["doi"]);
  assert.equal(normalized.publications.visibleTags.scopus, true);
});

test("Metrics typography and editable labels normalize to bounded safe values", () => {
  const normalized = design.normalizePlatformDesignSettings({ metrics: {
    cardTypography: { fontFamily: "Comic Sans", labelWeight: 123, valueWeight: 600, captionColour: "red" },
    sectionHeadingTypography: { fontFamily: "Manrope, system-ui, sans-serif", fontWeight: 700, fontColour: "#123456" },
    sectionLabels: { coreResearchImpact: "  Impact overview  ", citationGrowth: "" },
    metricLabels: { totalPublications: "  Outputs  ", q1: "" },
  } });
  assert.equal(normalized.metrics.cardTypography.fontFamily, "Inter, system-ui, sans-serif");
  assert.equal(normalized.metrics.cardTypography.labelWeight, 500);
  assert.equal(normalized.metrics.cardTypography.valueWeight, 600);
  assert.equal(normalized.metrics.cardTypography.captionColour, "#64748B");
  assert.equal(normalized.metrics.sectionHeadingTypography.fontFamily, "Manrope, system-ui, sans-serif");
  assert.equal(normalized.metrics.sectionHeadingTypography.fontWeight, 700);
  assert.equal(normalized.metrics.sectionHeadingTypography.fontColour, "#123456");
  assert.equal(normalized.metrics.sectionLabels.coreResearchImpact, "Impact overview");
  assert.equal(normalized.metrics.sectionLabels.citationGrowth, "Citation Growth by Year");
  assert.equal(normalized.metrics.metricLabels.totalPublications, "Outputs");
  assert.equal(normalized.metrics.metricLabels.q1, "Q1");
});

test("missing navigation arrays restore the complete safe default order", () => {
  const normalized = design.normalizePlatformDesignSettings({ navigation: {} });
  assert.deepEqual(normalized.navigation.primaryItems, ["Profile", "Metrics", "Publications", "Projects", "Network"]);
  assert.deepEqual(normalized.navigation.moreMenuItems, ["Research Intelligence", "Teaching", "Awards", "Experience", "Blog"]);
  assert.equal(design.normalizePlatformDesignSettings({ schemaVersion: 1, navigation: { navTextColour: "#64748B" } }).navigation.navTextColour, "#475569");
  assert.equal(design.normalizePlatformDesignSettings({ schemaVersion: 2, navigation: { navTextColour: "#64748B" } }).navigation.navTextColour, "#64748B");
});

test("Publication presentation settings normalize without restoring article-number configuration", () => {
  const normalized = design.normalizePlatformDesignSettings({ publications: {
    showArticleNumber: true,
    layout: { contentDensity: "dense", titleLineLimit: "three", showAbstract: false },
    typography: { title: { fontFamily: "Comic Sans", fontWeight: 123, fontColour: "red" } },
    buttonLabels: { doi: "Open DOI" }, buttonAppearance: { appearance: "text", showBorder: false },
    tagAppearance: { cornerStyle: "pill" }, qualityBar: { animationStyle: "fade", backgroundColour: "#123456" },
    filterAppearance: { searchPlaceholder: "Find outputs", cornerStyle: "square" }, pageText: { title: "Research outputs" },
  } });
  assert.equal("showArticleNumber" in normalized.publications, false);
  assert.equal(normalized.publications.layout.contentDensity, "comfortable");
  assert.equal(normalized.publications.layout.titleLineLimit, "three");
  assert.equal(normalized.publications.layout.showAbstract, false);
  assert.equal(normalized.publications.typography.title.fontFamily, "Inter, system-ui, sans-serif");
  assert.equal(normalized.publications.buttonLabels.doi, "Open DOI");
  assert.equal(normalized.publications.buttonAppearance.appearance, "text");
  assert.equal(normalized.publications.tagAppearance.cornerStyle, "pill");
  assert.equal(normalized.publications.qualityBar.animationStyle, "fade");
  assert.equal(normalized.publications.filterAppearance.searchPlaceholder, "Find outputs");
  assert.equal(normalized.publications.pageText.title, "Research outputs");
});

test("card design changes produce styles while untouched current defaults do not override cards", () => {
  const defaults = design.SCHOLARIVO_DEFAULT_DESIGN_SETTINGS;
  assert.deepEqual(design.getCardDesignStyle(defaults.publications, defaults.general), {});
  const changed = { ...defaults.publications, cardCornerStyle: "square", cardBackground: "#101010", cardBorderStyle: "none" };
  const style = design.getCardDesignStyle(changed, defaults.general);
  assert.equal(style.borderRadius, "0px");
  assert.equal(style.backgroundColor, "#101010");
  assert.equal(style.borderWidth, 0);
});

test("platform settings shell exposes persistent tabs and safe design actions", async () => {
  const source = await readFile(new URL("../src/pages/owner/OwnerPlatformDesignSettings.tsx", import.meta.url), "utf8");
  for (const tab of ["general", "profile", "metrics", "publications", "navigation", "publication-quality", "diagnostics"]) assert.match(source, new RegExp(`"${tab}"`));
  assert.match(source, /useSearchParams/);
  assert.match(source, /Back to Platform Settings/);
  assert.match(source, /Preview Changes/);
  assert.match(source, /Save Changes/);
  assert.match(source, /Reset This Section/);
  assert.match(source, /Restore Scholarivo Defaults/);
  assert.match(source, /beforeunload/);
});

test("Platform Settings uses one viewport-fixed action bar with responsive sidebar clearance", async () => {
  const [source, css] = await Promise.all([
    readFile(new URL("../src/pages/owner/OwnerPlatformDesignSettings.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/index.css", import.meta.url), "utf8"),
  ]);
  assert.equal((source.match(/<PlatformSettingsActionBar /g) || []).length, 1);
  assert.match(source, /data-testid="platform-settings-action-bar"/);
  assert.match(source, /className="platform-settings-action-bar fixed bottom-0 z-\[100\]/);
  assert.doesNotMatch(source, /sticky bottom-3/);
  assert.match(css, /--owner-sidebar-current-width: 16rem/);
  assert.match(css, /--owner-sidebar-current-width: 4rem/);
  assert.match(css, /left: var\(--owner-sidebar-current-width/);
  assert.match(css, /position: fixed/);
  assert.match(css, /bottom: 0/);
  assert.match(css, /safe-area-inset-bottom/);
  assert.match(css, /scroll-padding-bottom/);
  assert.match(css, /@media \(max-width: 1023px\)/);
});

test("Profile route uses the active scholar and owner visibility settings", async () => {
  const [app, profile, nav] = await Promise.all([readFile(new URL("../src/App.tsx", import.meta.url), "utf8"), readFile(new URL("../src/pages/public/PublicProfile.tsx", import.meta.url), "utf8"), readFile(new URL("../src/components/PublicNav.tsx", import.meta.url), "utf8")]);
  assert.match(app, /path="\/profile"/);
  assert.match(profile, /activeProfileId/);
  assert.match(profile, /demonstrationFallbackUsed/);
  assert.match(profile, /scholarProfile\.fullName \|\| scholarProfile\.name/);
  assert.match(profile, /profile\.sectionOrder\.map/);
  assert.match(nav, /Profile: PUBLIC_PROFILE_ROUTE/);
  assert.doesNotMatch(profile, /Dr\. James/);
});

test("Metrics and Publications consume shared design settings without changing data selectors", async () => {
  const [metrics, publications] = await Promise.all([readFile(new URL("../src/pages/public/PublicResearch.tsx", import.meta.url), "utf8"), readFile(new URL("../src/pages/public/PublicPublications.tsx", import.meta.url), "utf8")]);
  assert.match(metrics, /getPublishedPublications\(publications\)/);
  assert.match(metrics, /getCardDesignStyle\(metricsDesign/);
  assert.match(metrics, /coreImpactIconPosition/);
  assert.match(metrics, /metricsDesign\.sectionOrder\.indexOf/);
  assert.match(metrics, /section === "indexing" \? undefined/);
  assert.match(metrics, /metricsDesign\.cardTypography\.fontFamily/);
  assert.match(metrics, /metricsDesign\.sectionHeadingTypography/);
  assert.match(metrics, /metricsDesign\.sectionLabels\.coreResearchImpact/);
  assert.match(metrics, /metricsDesign\.metricLabels\.totalPublications/);
  assert.match(metrics, /quartileCard \? metricsDesign\.quartileBadgePosition/);
  assert.match(publications, /getPubliclyVisiblePublications\(allPublications\)/);
  assert.match(publications, /publicationDesign\.visibleTags/);
  assert.match(publications, /publicationDesign\.buttonOrder/);
  assert.match(publications, /publicationDesign\.filterVisibility/);
  assert.doesNotMatch(publications, /publicationDesign\.showArticleNumber/);
  assert.doesNotMatch(publications, /Article No\./);
  assert.match(publications, /showQuartileFallbackIndicator/);
  assert.match(publications, /data-quartile-badge/);
  assert.match(publications, /getPubliclyVisiblePublications\(allPublications\)/);
  assert.doesNotMatch(publications, />Published<\/Badge>/);
});

test("all public scholar Metrics pages retain the authoritative global platform design", async () => {
  const [publicContext, supabaseBundle, gateway, metrics] = await Promise.all([
    readFile(new URL("../src/context/PublicScholarContext.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/lib/supabaseScholarRepository.ts", import.meta.url), "utf8"),
    readFile(new URL("../src/lib/platformDesignGateway.ts", import.meta.url), "utf8"),
    readFile(new URL("../src/pages/public/PublicResearch.tsx", import.meta.url), "utf8"),
  ]);
  assert.doesNotMatch(publicContext, /PublicDesignOverrideProvider settings=\{bundle\.designSettings\}/);
  assert.match(publicContext, /Platform design is global/);
  assert.match(supabaseBundle, /scholarId: identity\.id/);
  assert.match(gateway, /get_public_platform_settings/);
  assert.match(gateway, /authoritative\.metrics\.cardBorderColour !== saved\.metrics\.cardBorderColour/);
  assert.match(metrics, /scholarivo-metrics-card/);
});

test("saved Metrics border styling is safe and cannot be replaced by legacy card utilities", async () => {
  const metrics = await readFile(new URL("../src/pages/public/PublicResearch.tsx", import.meta.url), "utf8");
  const configured = design.normalizePlatformDesignSettings({
    metrics: { cardBackground: "#FFFFFF", cardBorderStyle: "solid", cardBorderColour: "#7CA7DF" },
  });
  const style = design.getCardDesignStyle(configured.metrics, configured.general);
  assert.equal(style.backgroundColor, "#FFFFFF");
  assert.equal(style.borderStyle, "solid");
  assert.equal(style.borderColor, "#7CA7DF");
  assert.equal(style.borderWidth, 1);
  assert.doesNotMatch(metrics, /bg-white border border-\[#E2E8F0\]/);
  assert.doesNotMatch(metrics, /hover:border-\[#93C5FD\]/);
  assert.match(metrics, /section === "indexing" \? undefined/);
  assert.ok((metrics.match(/style=\{metricStyle\}/g) || []).length >= 3);
});

test("invalid Metrics colours fall back without changing scholar-specific metric data", async () => {
  const normalized = design.normalizePlatformDesignSettings({
    metrics: { cardBorderColour: "not-a-colour", cardBackground: "transparent<script>" },
  });
  assert.equal(normalized.metrics.cardBorderColour, "#E2E8F0");
  assert.equal(normalized.metrics.cardBackground, "#FFFFFF");
  const metrics = await readFile(new URL("../src/pages/public/PublicResearch.tsx", import.meta.url), "utf8");
  assert.match(metrics, /const \{ researchMetrics, scholarProfile/);
  assert.doesNotMatch(metrics, /setResearchMetrics|update.*researchMetrics/i);
});

test("preview remains transient while Save confirms the public authoritative row", async () => {
  const [provider, owner, gateway] = await Promise.all([
    readFile(new URL("../src/context/PlatformDesignContext.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/pages/owner/OwnerPlatformDesignSettings.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/lib/platformDesignGateway.ts", import.meta.url), "utf8"),
  ]);
  assert.match(provider, /const settings = previewSettings \|\| savedSettings/);
  assert.match(provider, /setPreviewSettings\(undefined\)/);
  assert.match(owner, /Unsaved preview active/);
  assert.match(owner, /Preview applied without saving/);
  assert.match(gateway, /await readAuthoritativePlatformDesign\(\)/);
});

test("Metrics owner controls expose editable names, typography and persistent visibility controls", async () => {
  const source = await readFile(new URL("../src/pages/owner/OwnerPlatformDesignSettings.tsx", import.meta.url), "utf8");
  for (const control of ["Card typography", "Card font family", "Card label weight", "Metric number weight", "Caption weight", "Section heading typography", "Editable display names", "Quartile badge position", "Metric icons", "Source captions", "Section order"]) assert.match(source, new RegExp(control));
  assert.match(source, /DEFAULT_METRIC_SECTION_LABELS/);
  assert.match(source, /DEFAULT_METRIC_LABELS/);
  assert.match(source, /visibleMetrics/);
  assert.doesNotMatch(source, /label="Quality icon position"/);
});

test("Publications owner controls preserve ordering and expose the completed presentation settings", async () => {
  const source = await readFile(new URL("../src/pages/owner/OwnerPlatformDesignSettings.tsx", import.meta.url), "utf8");
  for (const control of ["Publication card appearance", "Card layout", "Content density", "Metadata density", "Title line limit", "Action-button row", "Abstract snippet", "Card typography", "Page typography", "Action buttons", "Button order", "Tags and badges", "Tag order", "Quality summary bar", "Filters and toolbar", "Search placeholder", "Show quartile fallback / Current indicator"]) assert.match(source, new RegExp(control.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.doesNotMatch(source, /"showArticleNumber", "Article number"/);
  assert.match(source, /itemKind="tag"/);
  assert.match(source, /itemKind="button"/);
  assert.match(source, /disabled:opacity-30/);
});

test("design engine is shared and animations terminate with reduced-motion support", async () => {
  const [provider, css, quality] = await Promise.all([readFile(new URL("../src/context/PlatformDesignContext.tsx", import.meta.url), "utf8"), readFile(new URL("../src/index.css", import.meta.url), "utf8"), readFile(new URL("../src/lib/publicationQualityColours.ts", import.meta.url), "utf8")]);
  assert.match(provider, /readPlatformDesignSettings/);
  assert.match(provider, /useMemo/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /animation-iteration-count: 1/);
  assert.match(quality, /--scholarivo-\$\{key\}/);
  assert.doesNotMatch(provider, /journal_dataset|usePublicationQuality/);
});

test("public header behavior settings normalize safely and preserve legacy header choices", () => {
  const defaults = design.SCHOLARIVO_DEFAULT_DESIGN_SETTINGS;
  assert.equal(defaults.navigation.headerBehavior.mode, "compact-on-scroll");
  assert.equal(defaults.navigation.headerBehavior.scrollThreshold, 80);
  assert.equal(defaults.navigation.headerBehavior.respectReducedMotion, true);
  const bounded = design.normalizePlatformDesignSettings({ navigation: { headerBehavior: { mode: "smart-hide", scrollThreshold: 999, navTextScale: 2, logoScale: 500, mobileOverride: "static" } } });
  assert.equal(bounded.navigation.headerBehavior.mode, "smart-hide");
  assert.equal(bounded.navigation.headerBehavior.scrollThreshold, 240);
  assert.equal(bounded.navigation.headerBehavior.navTextScale, 85);
  assert.equal(bounded.navigation.headerBehavior.logoScale, 100);
  assert.equal(bounded.navigation.headerBehavior.mobileOverride, "static");
  assert.equal(design.normalizePlatformDesignSettings({ navigation: { compactHeader: true } }).navigation.headerBehavior.mode, "always-compact");
  assert.equal(design.normalizePlatformDesignSettings({ navigation: { stickyHeader: false } }).navigation.headerBehavior.mode, "static");
});

test("profile enhancements retain current defaults while accepting the classic visual option", () => {
  const defaults = design.SCHOLARIVO_DEFAULT_DESIGN_SETTINGS.profile;
  assert.equal(defaults.heroLayout, "current");
  assert.deepEqual(defaults.heroCtas.visibility, { publications: false, projects: false, contact: false });
  assert.equal(defaults.researchImpactPlacement, "standard");
  assert.equal(defaults.identityVisibility.facebook, true);
  const classic = design.normalizePlatformDesignSettings({ profile: { heroLayout: "classic-dark", researchImpactPlacement: "below-hero", heroCtas: { visibility: { publications: true }, labels: { publications: "My papers" } } } }).profile;
  assert.equal(classic.heroLayout, "classic-dark");
  assert.equal(classic.researchImpactPlacement, "below-hero");
  assert.equal(classic.heroCtas.visibility.publications, true);
  assert.equal(classic.heroCtas.labels.publications, "My papers");
});

test("one shared public header implements all modes without changing route order", async () => {
  const [app, nav, settingsPage] = await Promise.all([readFile(new URL("../src/App.tsx", import.meta.url), "utf8"), readFile(new URL("../src/components/PublicNav.tsx", import.meta.url), "utf8"), readFile(new URL("../src/pages/owner/OwnerPlatformDesignSettings.tsx", import.meta.url), "utf8")]);
  assert.equal((app.match(/<PublicNav \/>/g) || []).length, 1);
  assert.match(nav, /data-testid="shared-public-header"/);
  for (const mode of ["compact-on-scroll", "always-sticky", "smart-hide", "always-compact", "static"]) assert.match(nav, new RegExp(mode));
  assert.match(nav, /requestAnimationFrame/);
  assert.match(nav, /passive: true/);
  assert.deepEqual(design.SCHOLARIVO_DEFAULT_DESIGN_SETTINGS.navigation.primaryItems, ["Profile", "Metrics", "Publications", "Projects", "Network"]);
  assert.match(settingsPage, /Public Header Behaviour/);
  assert.match(settingsPage, /Classic Scholarivo Dark/);
});

test("canonical public profile links and Share Studio avoid admin-route and demo fallbacks", async () => {
  const [routes, profileAdmin, share, studio] = await Promise.all([readFile(new URL("../src/lib/publicRoutes.ts", import.meta.url), "utf8"), readFile(new URL("../src/pages/admin/AdminProfile.tsx", import.meta.url), "utf8"), readFile(new URL("../src/components/ShareModal.tsx", import.meta.url), "utf8"), readFile(new URL("../src/pages/admin/AdminShareStudio.tsx", import.meta.url), "utf8")]);
  assert.match(routes, /PUBLIC_PROFILE_ROUTE = "\/profile"/);
  assert.match(profileAdmin, /getCanonicalScholarPath\(publicIdentity\.publicSlug\)/);
  assert.match(share, /getCanonicalPublicProfileUrl/);
  assert.doesNotMatch(share, /window\.location\.href/);
  for (const demo of ["387 Citations", "Best Researcher 2023", "ESG Integration", "JSFI"]) assert.doesNotMatch(studio, new RegExp(demo));
  assert.match(studio, /getPublishedPublications\(publications\)/);
  assert.match(studio, /No publications available/);
  assert.match(studio, /Coming Soon/);
});
