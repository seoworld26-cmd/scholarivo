/**
 * Cleans abstract text from DOI metadata sources (Crossref, etc.)
 * Removes XML/JATS tags, HTML entities, and normalizes spacing.
 */

const HTML_ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&apos;": "'",
  "&#39;": "'",
  "&nbsp;": " ",
  "&#160;": " ",
};

// Common abstract section labels that need spacing fixes
const SECTION_LABELS = [
  "Purpose",
  "Design/methodology/approach",
  "Design methodology approach",
  "Findings",
  "Originality/value",
  "Originality value",
  "Practical implications",
  "Social implications",
  "Research limitations/implications",
  "Research limitations implications",
  "Research limitations",
  "Methods",
  "Methodology",
  "Results",
  "Conclusion",
  "Conclusions",
  "Background",
  "Objective",
  "Objectives",
  "Introduction",
  "Discussion",
  "Implications",
  "Theoretical implications",
  "Managerial implications",
];

function decodeHtmlEntities(text: string): string {
  let decoded = text;
  for (const [entity, char] of Object.entries(HTML_ENTITIES)) {
    decoded = decoded.split(entity).join(char);
  }
  // Decode numeric entities like &#123;
  decoded = decoded.replace(/&#(\d+);/g, (_, num) => String.fromCharCode(parseInt(num, 10)));
  decoded = decoded.replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
  return decoded;
}

const JATS_TAGS = [
  "jats:p", "jats:italic", "jats:bold", "jats:sup", "jats:sub",
  "jats:sec", "jats:title", "jats:underline", "jats:monospace",
  "jats:ext-link", "jats:inline-formula", "jats:disp-formula",
  "p", "italic", "bold", "sup", "sub", "sec", "title",
];

function removeJatsTags(text: string): string {
  let cleaned = text;
  for (const tag of JATS_TAGS) {
    // Self-closing or opening tags
    const openPattern = new RegExp(`\\[/?${tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[^\\]]*\\]`, "gi");
    cleaned = cleaned.replace(openPattern, "");
    // Closing tags
    const closePattern = new RegExp(`</${tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}>`, "gi");
    cleaned = cleaned.replace(closePattern, "");
  }
  return cleaned;
}

function removeHtmlTags(text: string): string {
  // Remove any remaining HTML/XML tags
  return text.replace(/<[^>]+>/g, "");
}

function fixSectionLabelSpacing(text: string): string {
  let fixed = text;

  // Fix patterns like "PurposeIn", "FindingsThis", "MethodsWe", etc.
  // Add period and space after section labels when they're directly followed by text
  for (const label of SECTION_LABELS) {
    // Match label followed immediately by uppercase letter (indicating merged text)
    const pattern = new RegExp(`\\b(${label})([A-Z][a-z])`, "gi");
    fixed = fixed.replace(pattern, "$1. $2");

    // Also handle label followed by lowercase (like "Purposein")
    const patternLower = new RegExp(`\\b(${label})([a-z])`, "gi");
    fixed = fixed.replace(patternLower, "$1. $2");

    // Handle label with slash (like "Originality/valueThis")
    const patternSlash = new RegExp(`(${label})/([A-Z][a-z])`, "gi");
    fixed = fixed.replace(patternSlash, "$1/$2. ");

    // Handle when label is followed by colon and text without space
    const patternColon = new RegExp(`\\b(${label}):([A-Z])`, "gi");
    fixed = fixed.replace(patternColon, "$1: $2");
  }

  return fixed;
}

function normalizeSpacing(text: string): string {
  // Replace multiple spaces, tabs, and line breaks with single space
  let normalized = text.replace(/[\t]+/g, " ");
  // Preserve paragraph breaks (double newlines become marker)
  normalized = normalized.replace(/\n\s*\n/g, " <PARA> ");
  // Single newlines become space
  normalized = normalized.replace(/\n/g, " ");
  // Multiple spaces to single
  normalized = normalized.replace(/ +/g, " ");
  // Restore paragraph breaks
  normalized = normalized.replace(/\s*<PARA>\s*/g, "\n\n");
  return normalized.trim();
}

function isLikelyCodeOrEmpty(text: string): boolean {
  if (!text) return true;
  const trimmed = text.trim();
  if (!trimmed) return true;
  // Check if still contains significant XML/JSON/code patterns
  const codePatterns = [
    /^\s*[\[{]/, // Starts with { or [
    /["\'].*["\']:/, // JSON-like key-value
    /<\?xml/i, // XML declaration
    /<!\[CDATA\[/i, // CDATA sections
    /\]\]>/i,
  ];
  for (const pattern of codePatterns) {
    if (pattern.test(trimmed)) return true;
  }
  // Check if text is mostly non-alphabetic (likely code)
  const alphaCount = (trimmed.match(/[a-zA-Z]/g) || []).length;
  const totalChars = trimmed.replace(/\s/g, "").length;
  if (totalChars > 20 && alphaCount / totalChars < 0.5) return true;
  return false;
}

export function cleanAbstractText(rawAbstract: string | null | undefined): string {
  if (!rawAbstract) return "";

  let cleaned = rawAbstract;

  // Step 1: Remove JATS tags
  cleaned = removeJatsTags(cleaned);

  // Step 2: Remove HTML/XML tags
  cleaned = removeHtmlTags(cleaned);

  // Step 3: Decode HTML entities
  cleaned = decodeHtmlEntities(cleaned);

  // Step 4: Remove namespace prefixes and attributes
  cleaned = cleaned.replace(/\s*xmlns[^\s=]*="[^"]*"/gi, "");
  cleaned = cleaned.replace(/\s*xsi:[^=]+="[^"]*"/gi, "");
  cleaned = cleaned.replace(/\[[a-z]+:[a-z]+\]/gi, "");

  // Step 5: Fix section label spacing (PurposeIn -> Purpose. In)
  cleaned = fixSectionLabelSpacing(cleaned);

  // Step 6: Normalize spacing
  cleaned = normalizeSpacing(cleaned);

  // Step 7: Check if result is still code-like or empty
  if (isLikelyCodeOrEmpty(cleaned)) return "";

  return cleaned;
}

export function formatAuthorsFromCrossref(authors: Array<{ given?: string; family?: string }> | null | undefined): string {
  if (!authors || !Array.isArray(authors) || authors.length === 0) return "";

  const formatted = authors.map((author) => {
    const family = author.family || "";
    const given = author.given || "";
    if (family && given) return `${family}, ${given.charAt(0)}.`;
    if (family) return family;
    if (given) return given;
    return "";
  }).filter(Boolean);

  return formatted.join("; ");
}

export function cleanDoiInput(doi: string): string {
  if (!doi) return "";
  let cleaned = doi.trim();

  const prefixes = [
    "https://doi.org/",
    "http://doi.org/",
    "https://dx.doi.org/",
    "http://dx.doi.org/",
    "doi:",
    "DOI:",
  ];

  for (const prefix of prefixes) {
    if (cleaned.toLowerCase().startsWith(prefix.toLowerCase())) {
      cleaned = cleaned.slice(prefix.length);
      break;
    }
  }

  return cleaned.trim();
}

export function getScopusCitations(pub: any): number {
  if (!pub) return 0;
  if (pub.scopusCitations !== undefined) return Number(pub.scopusCitations || 0);
  if (pub.scopusCitationCount !== undefined) return Number(pub.scopusCitationCount || 0);
  if (pub.citationsByScopus !== undefined) return Number(pub.citationsByScopus || 0);
  
  const isScopusSource = 
    String(pub.citationSource || "").toLowerCase() === "scopus" ||
    String(pub.sourceDatabase || "").toLowerCase() === "scopus" ||
    String(pub.sourceImportedFrom || "").toLowerCase() === "scopus csv";
  if (isScopusSource) {
    if (pub.citationCount !== undefined) return Number(pub.citationCount || 0);
    if (pub.citations !== undefined) return Number(pub.citations || 0);
  }
  return 0;
}

export function getGoogleScholarCitations(pub: any): number {
  if (!pub) return 0;
  if (pub.googleScholarCitations !== undefined) return Number(pub.googleScholarCitations || 0);
  if (pub.googleScholarCitationCount !== undefined) return Number(pub.googleScholarCitationCount || 0);
  const isGSSource = 
    String(pub.citationSource || "").toLowerCase() === "google scholar" ||
    String(pub.sourceDatabase || "").toLowerCase() === "google scholar" ||
    String(pub.sourceImportedFrom || "").toLowerCase() === "google scholar csv" ||
    String(pub.sourceImportedFrom || "").toLowerCase() === "scholarivo synclens";
  if (isGSSource) {
    if (pub.citations !== undefined) return Number(pub.citations || 0);
  }
  return 0;
}

export function getPublicationCitationBadges(pub: any) {
  const badges: Array<{
    source: "Google Scholar" | "Scopus";
    count: number;
    lastSyncAt: string | null;
    url: string | null;
  }> = [];

  // Google Scholar
  const hasGSCitations = pub.googleScholarCitations !== undefined && pub.googleScholarCitations !== null && pub.googleScholarCitations !== "";
  const hasGSCitationCount = pub.googleScholarCitationCount !== undefined && pub.googleScholarCitationCount !== null && pub.googleScholarCitationCount !== "";
  const hasGSUrl = !!pub.googleScholarUrl;
  const hasGSLastSync = !!pub.lastGoogleScholarSyncAt || !!pub.googleScholarLastUpdatedAt || !!pub.lastCitationUpdatedAt;

  if (hasGSCitations || hasGSCitationCount || hasGSUrl || hasGSLastSync) {
    let count = 0;
    if (pub.googleScholarCitations !== undefined) count = Number(pub.googleScholarCitations || 0);
    else if (pub.googleScholarCitationCount !== undefined) count = Number(pub.googleScholarCitationCount || 0);
    
    badges.push({
      source: "Google Scholar",
      count,
      lastSyncAt: pub.lastGoogleScholarSyncAt || pub.googleScholarLastUpdatedAt || pub.lastCitationUpdatedAt || null,
      url: pub.googleScholarUrl || null
    });
  }

  // Scopus
  const hasScopusCitations = pub.scopusCitations !== undefined && pub.scopusCitations !== null && pub.scopusCitations !== "";
  const hasScopusCitationCount = pub.scopusCitationCount !== undefined && pub.scopusCitationCount !== null && pub.scopusCitationCount !== "";
  const hasScopusEid = !!pub.scopusEid;
  const hasScopusLink = !!pub.scopusLink || !!pub.scopusUrl;
  const hasScopusLastSync = !!pub.lastScopusSyncAt || !!pub.lastScopusCitationUpdatedAt || !!pub.scopusLastUpdatedAt;
  
  const isScopusSource = 
    String(pub.citationSource || "").toLowerCase() === "scopus" ||
    String(pub.sourceDatabase || "").toLowerCase() === "scopus" ||
    String(pub.sourceImportedFrom || "").toLowerCase() === "scopus csv";
  
  const hasCitationCountScopus = isScopusSource && (pub.citationCount !== undefined || pub.citations !== undefined);

  if (hasScopusCitations || hasScopusCitationCount || hasScopusEid || hasScopusLink || hasScopusLastSync || hasCitationCountScopus) {
    let count = 0;
    if (pub.scopusCitations !== undefined) count = Number(pub.scopusCitations || 0);
    else if (pub.scopusCitationCount !== undefined) count = Number(pub.scopusCitationCount || 0);
    else if (hasCitationCountScopus) {
      if (pub.citationCount !== undefined) count = Number(pub.citationCount || 0);
      else if (pub.citations !== undefined) count = Number(pub.citations || 0);
    }

    badges.push({
      source: "Scopus",
      count,
      lastSyncAt: pub.lastScopusSyncAt || pub.lastScopusCitationUpdatedAt || pub.scopusLastUpdatedAt || null,
      url: pub.scopusLink || pub.scopusUrl || null
    });
  }

  return badges;
}
