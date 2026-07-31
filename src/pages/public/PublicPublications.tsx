import React, { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PublicationShareCardModal } from "@/components/PublicationShareCardModal";
import { AIPlaceholderModal } from "@/components/AIPlaceholderModal";
import { useScholarData } from "@/context/ScholarDataContext";
import { ExternalLink, Eye, Search, Megaphone, Sparkles, Quote, Copy } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { 
  cleanAbstractText
} from "@/lib/cleanAbstract";
import { toast as sonnerToast } from "sonner";
import { WosVerifiedBadges, deriveWosBadgeResolutions } from "@/components/journal-quality/WosVerifiedBadges";
import { AbdcVerifiedBadge, deriveVerifiedAbdcRanks } from "@/components/journal-quality/AbdcVerifiedBadge";
import { PublicationCardFrame } from "@/components/publications/PublicationCardFrame";
import { usePublicationQuality } from "@/components/journal-quality/usePublicationQuality";
import { derivePublicPublicationQualitySummary, getPublicationCollectionDiagnostics, getPubliclyVisiblePublications, normalizePublicPublicationKeywords } from "@/lib/publicPublicationSelectors";
import { PublicationQualityBar } from "@/components/publications/PublicationQualityBar";
import { PublicRouteErrorBoundary } from "@/components/publications/PublicRouteErrorBoundary";
import { QuartileBadge } from "@/components/publications/QuartileBadge";
import { resolvePublicationQualityBadges } from "@/lib/journalQualityResolver";
import { usePlatformDesign } from "@/context/PlatformDesignContext";
import { getCardAnimationClass, getCardDesignStyle } from "@/lib/platformDesignSettings";

const EMPTY_PUBLICATIONS: any[] = [];

const getPublicationTitle = (pub: any): string => {
  if (!pub) return "";
  return typeof pub.title === "string" ? pub.title : String(pub.title ?? "");
};

const getPublicationAuthors = (pub: any): string => {
  if (!pub) return "";
  if (typeof pub.authors === "string") return pub.authors;
  if (Array.isArray(pub.authors)) return pub.authors.filter(Boolean).join(", ");
  if (pub.authorFullNames) return Array.isArray(pub.authorFullNames) ? pub.authorFullNames.filter(Boolean).join(", ") : String(pub.authorFullNames);
  if (pub.authorNames) return Array.isArray(pub.authorNames) ? pub.authorNames.filter(Boolean).join(", ") : String(pub.authorNames);
  return "";
};

const getPublicationSource = (pub: any): string => {
  if (!pub) return "";
  return String(pub.journal || pub.source || pub.sourceTitle || pub.publication || pub.journalName || "");
};

const getPublicationKeywords = (pub: any): string[] => {
  const value = pub?.keywords;
  const normalized = normalizePublicPublicationKeywords(value);
  if (!normalized.length && value != null && typeof value !== "string" && !Array.isArray(value) && import.meta.env.DEV) console.warn(`[Public Publications] Ignored unsupported keywords for record ${String(pub?.id ?? "unknown")}.`, value);
  return normalized;
};

const getPublicationYear = (pub: any): number => {
  if (!pub) return 0;
  const y = pub.year || pub.publicationYear;
  if (!y) return 0;
  return Number(y) || 0;
};

const getVerifiedGoogleScholarCitations = (pub: any) => {
  if (pub.googleScholarCitations !== undefined && pub.googleScholarCitations !== null && pub.googleScholarCitations !== "") {
    return Number(pub.googleScholarCitations);
  }
  if (pub.googleScholarCitationCount !== undefined && pub.googleScholarCitationCount !== null && pub.googleScholarCitationCount !== "") {
    return Number(pub.googleScholarCitationCount);
  }
  return null;
};

const getVerifiedScopusCitations = (pub: any) => {
  if (pub.scopusCitations !== undefined && pub.scopusCitations !== null && pub.scopusCitations !== "") {
    return Number(pub.scopusCitations);
  }
  if (pub.scopusCitationCount !== undefined && pub.scopusCitationCount !== null && pub.scopusCitationCount !== "") {
    return Number(pub.scopusCitationCount);
  }
  const isScopusSource = 
    String(pub.citationSource || "").toLowerCase() === "scopus" ||
    String(pub.sourceDatabase || "").toLowerCase() === "scopus" ||
    String(pub.sourceImportedFrom || "").toLowerCase() === "scopus csv";
  if (isScopusSource) {
    if (pub.citationCount !== undefined && pub.citationCount !== null && pub.citationCount !== "") {
      return Number(pub.citationCount);
    }
    if (pub.citations !== undefined && pub.citations !== null && pub.citations !== "") {
      return Number(pub.citations);
    }
  }
  return null;
};

const resolvePubType = (pub: any): string => {
  if (!pub) return "Other";
  const candidates = [
    pub.publicationTypeCustom,
    pub.publicationType,
    pub.documentType,
    pub.type
  ];
  
  for (const c of candidates) {
    if (!c || typeof c !== "string") continue;
    const val = c.toLowerCase().trim();
    
    if (val.includes("article") || val.includes("journal")) {
      return "Journal Article";
    }
    if (val.includes("book chapter") || val.includes("chapter")) {
      return "Book Chapter";
    }
    if (val.includes("conference") || val.includes("proceedings") || val.includes("paper")) {
      return "Conference Paper";
    }
    if (val.includes("book")) {
      return "Book";
    }
    if (val.includes("thesis")) {
      return "Thesis";
    }
    if (val.includes("patent")) {
      return "Patent";
    }
    if (val.includes("report")) {
      return "Report";
    }
    if (val.includes("preprint")) {
      return "Preprint";
    }
    return c;
  }
  return "Other";
};

const getPublicationPages = (pub: any): string => {
  if (!pub) return "";
  if (pub.pages) return pub.pages;
  if (pub.pageRange) return pub.pageRange;
  if (pub.pageStart || pub.pageEnd) {
    return [pub.pageStart, pub.pageEnd].filter(Boolean).join("–");
  }
  return "";
};

const toSentenceCase = (str: string): string => {
  if (!str) return "";
  const clean = str.trim();
  return clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase();
};



const parseAuthorsList = (authorsStr: string): string[] => {
  if (!authorsStr) return [];
  const trimmed = authorsStr.trim();
  if (trimmed.includes(";")) {
    return trimmed.split(";").map(s => s.trim()).filter(Boolean);
  }
  
  let norm = trimmed.replace(/\s+and\s+/ig, " & ").replace(/;/g, " & ");
  if (norm.includes(" & ")) {
    return norm.split(" & ").map(s => s.trim()).filter(Boolean);
  }
  
  const commaParts = trimmed.split(",").map(s => s.trim()).filter(Boolean);
  let isPairs = false;
  if (commaParts.length > 1 && commaParts.length % 2 === 0) {
    isPairs = true;
  }
  
  if (isPairs) {
    const list: string[] = [];
    for (let i = 0; i < commaParts.length; i += 2) {
      list.push(`${commaParts[i]}, ${commaParts[i+1]}`);
    }
    return list;
  }
  return commaParts;
};

interface ParsedAuthor {
  surname: string;
  givenNames: string;
  initials: string;
}

const parseAuthorName = (name: string): ParsedAuthor => {
  let cleanName = name.trim();
  
  if (cleanName.includes(",")) {
    const parts = cleanName.split(",");
    const surname = parts[0].trim();
    const givenNames = parts.slice(1).join(",").trim();
    
    const initials = givenNames
      .split(/\s+/)
      .map(n => n.trim())
      .filter(Boolean)
      .map(n => {
        const firstLetter = n[0].toUpperCase();
        return `${firstLetter}.`;
      })
      .join(" ");
      
    return { surname, givenNames, initials };
  }

  const parts = cleanName.split(/\s+/).map(s => s.trim()).filter(Boolean);
  if (parts.length === 1) {
    return { surname: cleanName, givenNames: "", initials: "" };
  }
  
  const lastPart = parts[parts.length - 1];
  const isLastPartInitials = /^[A-Z]\.?$/.test(lastPart) || /^[A-Z]\.[A-Z]\.?$/.test(lastPart);
  
  if (isLastPartInitials) {
    const surname = parts.slice(0, -1).join(" ");
    const initials = lastPart.endsWith(".") ? lastPart : `${lastPart}.`;
    return { surname, givenNames: initials, initials };
  }
  
  const compoundPrefixes = ["abd", "mohd", "md", "al", "bin", "binti"];
  let surnameIndex = parts.length - 1;
  
  if (parts.length >= 2) {
    const prevWord = parts[parts.length - 2].toLowerCase().replace(/[^a-z]/g, "");
    if (compoundPrefixes.includes(prevWord)) {
      surnameIndex = parts.length - 2;
    }
  }
  
  const surname = parts.slice(surnameIndex).join(" ");
  const givenNames = parts.slice(0, surnameIndex).join(" ");
  const initials = parts.slice(0, surnameIndex)
    .map(n => n[0] ? `${n[0].toUpperCase()}.` : "")
    .filter(Boolean)
    .join(" ");
    
  return { surname, givenNames, initials };
};

const getAPAAuthorsStr = (parsedAuthors: ParsedAuthor[]): string => {
  if (parsedAuthors.length === 0) return "";
  const list = parsedAuthors.map(a => `${a.surname}, ${a.initials}`);
  if (list.length === 1) return list[0];
  if (list.length === 2) {
    return `${list[0]}, & ${list[1]}`;
  }
  return `${list.slice(0, -1).join(", ")}, & ${list[list.length - 1]}`;
};

const getMLAAuthorsStr = (parsedAuthors: ParsedAuthor[]): string => {
  if (parsedAuthors.length === 0) return "";
  const list = parsedAuthors.map(a => {
    if (a.givenNames) {
      return `${a.surname}, ${a.givenNames}`;
    }
    return a.surname;
  });
  
  if (list.length === 1) return list[0];
  if (list.length === 2) {
    const first = list[0];
    const secondA = parsedAuthors[1];
    const secondNormal = secondA.givenNames ? `${secondA.givenNames} ${secondA.surname}` : secondA.surname;
    return `${first}, and ${secondNormal}`;
  }
  return `${list[0]}, et al.`;
};

const getChicagoAuthorsStr = (parsedAuthors: ParsedAuthor[]): string => {
  if (parsedAuthors.length === 0) return "";
  const list = parsedAuthors.map(a => {
    if (a.givenNames) {
      return `${a.surname}, ${a.givenNames}`;
    }
    return a.surname;
  });
  if (list.length === 1) return list[0];
  if (list.length === 2) {
    const first = list[0];
    const secondA = parsedAuthors[1];
    const secondNormal = secondA.givenNames ? `${secondA.givenNames} ${secondA.surname}` : secondA.surname;
    return `${first}, and ${secondNormal}`;
  }
  const first = list[0];
  const rest = parsedAuthors.slice(1).map(a => a.givenNames ? `${a.givenNames} ${a.surname}` : a.surname);
  return `${first}, ${rest.slice(0, -1).join(", ")}, and ${rest[rest.length - 1]}`;
};

const getHarvardAuthorsStr = (parsedAuthors: ParsedAuthor[]): string => {
  if (parsedAuthors.length === 0) return "";
  const list = parsedAuthors.map(a => `${a.surname}, ${a.initials}`);
  if (list.length === 1) return list[0];
  if (list.length === 2) {
    return `${list[0]} & ${list[1]}`;
  }
  return `${list[0]} et al.`;
};

const getVancouverAuthorsStr = (parsedAuthors: ParsedAuthor[]): string => {
  if (parsedAuthors.length === 0) return "";
  return parsedAuthors
    .map(a => {
      const cleanInitials = a.initials.replace(/\./g, "").replace(/\s+/g, "");
      return `${a.surname} ${cleanInitials}`;
    })
    .join(", ");
};

const getCitationsData = (pub: any) => {
  const parsedList = parseAuthorsList(pub.authors || "");
  const parsedAuthors = parsedList.map(parseAuthorName);

  const titleRaw = pub.title ? pub.title.trim() : "";
  const journalRaw = pub.journal ? pub.journal.trim() : "";
  const vol = pub.volume ? pub.volume.trim() : "";
  const iss = pub.issue ? pub.issue.trim() : "";
  const year = pub.year ? String(pub.year).trim() : "";
  const pages = pub.pages ? pub.pages.trim() : "";
  const doi = pub.doi ? pub.doi.trim() : "";

  const mlaAuthors = getMLAAuthorsStr(parsedAuthors);
  const apaAuthors = getAPAAuthorsStr(parsedAuthors);
  const chicagoAuthors = getChicagoAuthorsStr(parsedAuthors);
  const harvardAuthors = getHarvardAuthorsStr(parsedAuthors);
  const vancouverAuthors = getVancouverAuthorsStr(parsedAuthors);

  // 1. MLA
  const mlaTitle = titleRaw ? `“${titleRaw.replace(/\.*$/, "")}.”` : "";
  const mlaVol = vol ? `vol. ${vol}` : "";
  const mlaIss = iss ? `no. ${iss}` : "";
  const mlaPages = pages ? `pp. ${pages}` : "";
  const mlaDoi = doi ? `https://doi.org/${doi}` : "";
  const mlaVolIssYearPages = [mlaVol, mlaIss, year, mlaPages].filter(Boolean).join(", ");
  const mlaSourceCombined = [journalRaw, mlaVolIssYearPages].filter(Boolean).join(", ");
  
  const mlaCopyText = [
    mlaAuthors ? `${mlaAuthors}.` : "",
    mlaTitle,
    mlaSourceCombined ? `${mlaSourceCombined}.` : "",
    mlaDoi ? `${mlaDoi}.` : ""
  ].filter(Boolean).join(" ");

  const mlaUI = (
    <span>
      {mlaAuthors ? `${mlaAuthors}. ` : ""}
      {mlaTitle ? `${mlaTitle} ` : ""}
      {journalRaw ? <em className="italic">{journalRaw}</em> : ""}
      {journalRaw && mlaVolIssYearPages ? ", " : ""}
      {mlaVolIssYearPages ? `${mlaVolIssYearPages}.` : ""}
      {mlaDoi ? ` ${mlaDoi}.` : ""}
    </span>
  );

  // 2. APA
  const apaTitle = titleRaw ? toSentenceCase(titleRaw).replace(/\.*$/, "") + "." : "";
  const apaYear = year ? `(${year}).` : "";
  const apaVolInfoCopy = vol ? (iss ? `${vol}(${iss})` : vol) : "";
  const apaJournalPartCopy = [journalRaw, apaVolInfoCopy, pages].filter(Boolean).join(", ");
  const apaDoi = doi ? `https://doi.org/${doi}` : "";

  const apaCopyText = [
    apaAuthors ? `${apaAuthors}` : "",
    apaYear,
    apaTitle,
    apaJournalPartCopy ? `${apaJournalPartCopy}.` : "",
    apaDoi
  ].filter(Boolean).join(" ");

  const apaUI = (
    <span>
      {apaAuthors ? `${apaAuthors} ` : ""}
      {apaYear ? `${apaYear} ` : ""}
      {apaTitle ? `${apaTitle} ` : ""}
      {journalRaw ? <em className="italic">{journalRaw}</em> : ""}
      {journalRaw && (vol || pages) ? ", " : ""}
      {vol ? <em className="italic">{vol}</em> : ""}
      {iss ? `(${iss})` : ""}
      {pages ? `, ${pages}.` : journalRaw || vol ? "." : ""}
      {apaDoi ? ` ${apaDoi}` : ""}
    </span>
  );

  // 3. Chicago
  const chicagoTitle = titleRaw ? `“${titleRaw.replace(/\.*$/, "")}.”` : "";
  const chicagoIss = iss ? `, no. ${iss}` : "";
  const chicagoYear = year ? ` (${year})` : "";
  const chicagoPages = pages ? `: ${pages}` : "";
  const chicagoVolPartCopy = `${vol}${chicagoIss}${chicagoYear}${chicagoPages}`;
  const chicagoSourcePartCopy = [journalRaw, chicagoVolPartCopy].filter(w => w !== "").join(" ");
  const chicagoDoi = doi ? `https://doi.org/${doi}` : "";

  const chicagoCopyText = [
    chicagoAuthors ? `${chicagoAuthors}.` : "",
    chicagoTitle,
    chicagoSourcePartCopy ? `${chicagoSourcePartCopy}.` : "",
    chicagoDoi ? `${chicagoDoi}` : ""
  ].filter(Boolean).join(" ");

  const chicagoUI = (
    <span>
      {chicagoAuthors ? `${chicagoAuthors}. ` : ""}
      {chicagoTitle ? `${chicagoTitle} ` : ""}
      {journalRaw ? <em className="italic">{journalRaw}</em> : ""}
      {vol ? ` ${vol}` : ""}
      {iss ? `, no. ${iss}` : ""}
      {year ? ` (${year})` : ""}
      {pages ? `: ${pages}.` : journalRaw || vol || iss || year ? "." : ""}
      {chicagoDoi ? ` ${chicagoDoi}` : ""}
    </span>
  );

  // 4. Harvard
  const harvardTitle = titleRaw ? titleRaw.replace(/\.*$/, "") : "";
  const harvardVol = vol ? vol : "";
  const harvardIss = iss ? `(${iss})` : "";
  const harvardPages = pages ? `pp. ${pages}` : "";
  const harvardVolIssPages = [harvardVol ? `${harvardVol}${harvardIss}` : "", harvardPages].filter(Boolean).join(", ");
  const harvardSourcePartCopy = [journalRaw, harvardVolIssPages].filter(Boolean).join(", ");
  const harvardDoi = doi ? `Available at: https://doi.org/${doi}` : "";

  const harvardCopyText = [
    harvardAuthors ? `${harvardAuthors},` : "",
    year ? `${year}.` : "",
    harvardTitle ? `${harvardTitle}.` : "",
    harvardSourcePartCopy ? `${harvardSourcePartCopy}.` : "",
    harvardDoi ? `${harvardDoi}.` : ""
  ].filter(Boolean).join(" ");

  const harvardUI = (
    <span>
      {harvardAuthors ? `${harvardAuthors}, ` : ""}
      {year ? `${year}. ` : ""}
      {harvardTitle ? <em className="italic">{harvardTitle}</em> : ""}
      {harvardTitle ? ". " : ""}
      {journalRaw ? `${journalRaw}` : ""}
      {journalRaw && harvardVolIssPages ? ", " : ""}
      {harvardVolIssPages ? `${harvardVolIssPages}.` : journalRaw ? "." : ""}
      {harvardDoi ? ` ${harvardDoi}.` : ""}
    </span>
  );

  // 5. Vancouver
  const vancouverTitle = titleRaw ? titleRaw.replace(/\.*$/, "") + "." : "";
  const vancouverJournal = journalRaw ? journalRaw.replace(/\.*$/, "") + "." : "";
  const vancouverVol = vol ? vol : "";
  const vancouverIss = iss ? `(${iss})` : "";
  const vancouverPages = pages ? `:${pages}` : "";
  const vancouverSourcePartCopy = `${vancouverJournal} ${year ? `${year}` : ""}${vancouverVol ? `;${vancouverVol}` : ""}${vancouverIss}${vancouverPages}`;
  const vancouverDoi = doi ? `https://doi.org/${doi}` : "";

  const vancouverCopyText = [
    vancouverAuthors ? `${vancouverAuthors}.` : "",
    vancouverTitle,
    vancouverSourcePartCopy ? `${vancouverSourcePartCopy}.` : "",
    vancouverDoi ? `${vancouverDoi}.` : ""
  ].filter(Boolean).join(" ");

  const vancouverUI = (
    <span>
      {vancouverAuthors ? `${vancouverAuthors}. ` : ""}
      {vancouverTitle ? `${vancouverTitle} ` : ""}
      {journalRaw ? `${journalRaw}. ` : ""}
      {year ? `${year}` : ""}
      {vol ? `;${vol}` : ""}
      {iss ? `(${iss})` : ""}
      {pages ? `:${pages}.` : year || vol || iss ? "." : ""}
      {vancouverDoi ? ` ${vancouverDoi}.` : ""}
    </span>
  );

  return [
    { label: "MLA", copyText: mlaCopyText, renderUI: mlaUI },
    { label: "APA", copyText: apaCopyText, renderUI: apaUI },
    { label: "Chicago", copyText: chicagoCopyText, renderUI: chicagoUI },
    { label: "Harvard", copyText: harvardCopyText, renderUI: harvardUI },
    { label: "Vancouver", copyText: vancouverCopyText, renderUI: vancouverUI },
  ];
};

const getBibTeX = (pub: any) => {
  const key = pub.authors ? pub.authors.split(/\s+/)[0].replace(/[^a-zA-Z]/g, "") + (pub.year || "") : "pubkey";
  const type = (pub.publicationType || pub.type || "").toLowerCase().includes("book") ? "incollection" : "article";
  return `@${type}{${key.toLowerCase()},\n  author = {${pub.authors || ""}},\n  title = {${pub.title || ""}},\n  journal = {${pub.journal || ""}},\n  year = {${pub.year || ""}},\n  volume = {${pub.volume || ""}},\n  number = {${pub.issue || ""}},\n  pages = {${pub.pages || ""}},\n  doi = {${pub.doi || ""}}\n}`;
};

const getRIS = (pub: any) => {
  const type = (pub.publicationType || pub.type || "").toLowerCase().includes("book") ? "CHAP" : "JOUR";
  const lines = [
    `TY  - ${type}`,
    `TI  - ${pub.title || ""}`,
    `AU  - ${pub.authors || ""}`,
    `JO  - ${pub.journal || ""}`,
    `PY  - ${pub.year || ""}`,
    `VL  - ${pub.volume || ""}`,
    `IS  - ${pub.issue || ""}`,
    `SP  - ${pub.pages || ""}`,
    `DO  - ${pub.doi || ""}`,
    "ER  - "
  ];
  return lines.join("\n");
};

export function PublicPublications() {
  const { publications, activeProfileId } = useScholarData();
  const allPublications = Array.isArray(publications) ? publications : EMPTY_PUBLICATIONS;
  const { settings } = usePlatformDesign();
  const publicationDesign = settings.publications;
  const publicationCardStyle = getCardDesignStyle(publicationDesign, settings.general);
  const publicationAnimationClass = getCardAnimationClass(publicationDesign);
  const textStyle = (key: keyof typeof publicationDesign.typography): React.CSSProperties => ({ fontFamily: publicationDesign.typography[key].fontFamily, fontWeight: publicationDesign.typography[key].fontWeight, color: publicationDesign.typography[key].fontColour });
  const titleClamp = publicationDesign.layout.titleLineLimit === "two" ? "line-clamp-2" : publicationDesign.layout.titleLineLimit === "three" ? "line-clamp-3" : "";
  const abstractClamp = publicationDesign.layout.abstractLength === "short" ? "line-clamp-1" : publicationDesign.layout.abstractLength === "long" ? "line-clamp-4" : "line-clamp-2";
  const fieldRadius = publicationDesign.filterAppearance.cornerStyle === "square" ? 0 : publicationDesign.filterAppearance.cornerStyle === "soft-square" ? 6 : 10;
  const fieldStyle: React.CSSProperties = { backgroundColor: publicationDesign.filterAppearance.backgroundColour, borderColor: publicationDesign.filterAppearance.borderStyle === "none" ? "transparent" : publicationDesign.filterAppearance.borderColour, borderStyle: publicationDesign.filterAppearance.borderStyle === "none" ? "none" : "solid", color: publicationDesign.filterAppearance.textColour, borderRadius: fieldRadius, ["--ring" as string]: publicationDesign.filterAppearance.focusRingColour };
  const buttonRadius = publicationDesign.buttonAppearance.cornerStyle === "square" ? 0 : publicationDesign.buttonAppearance.cornerStyle === "soft-square" ? 6 : publicationDesign.buttonAppearance.cornerStyle === "rounded" ? 14 : undefined;
  const buttonStyle: React.CSSProperties = { fontFamily: publicationDesign.buttonAppearance.fontFamily, fontWeight: publicationDesign.buttonAppearance.fontWeight, color: publicationDesign.buttonAppearance.appearance === "existing" ? undefined : publicationDesign.buttonAppearance.appearance === "primary" ? "#FFFFFF" : publicationDesign.buttonAppearance.textColour, backgroundColor: publicationDesign.buttonAppearance.appearance === "existing" ? undefined : publicationDesign.buttonAppearance.appearance === "text" || publicationDesign.buttonAppearance.appearance === "outlined" ? "transparent" : publicationDesign.buttonAppearance.appearance === "primary" ? settings.general.primaryColour : publicationDesign.buttonAppearance.backgroundColour, borderColor: publicationDesign.buttonAppearance.appearance === "existing" ? undefined : publicationDesign.buttonAppearance.showBorder ? publicationDesign.buttonAppearance.borderColour : "transparent", borderWidth: publicationDesign.buttonAppearance.appearance === "existing" ? undefined : publicationDesign.buttonAppearance.showBorder ? 1 : 0, borderRadius: buttonRadius };
  const tagStyle = { ["--publication-tag-text" as string]: publicationDesign.tagAppearance.textColour, ["--publication-tag-border" as string]: publicationDesign.tagAppearance.showBorder ? publicationDesign.tagAppearance.borderColour : "transparent", ["--publication-tag-radius" as string]: publicationDesign.tagAppearance.cornerStyle === "square" ? "0px" : publicationDesign.tagAppearance.cornerStyle === "rounded" ? "6px" : publicationDesign.tagAppearance.cornerStyle === "pill" ? "999px" : undefined, ["--publication-tag-weight" as string]: String(publicationDesign.tagAppearance.fontWeight), fontFamily: publicationDesign.tagAppearance.fontFamily } as React.CSSProperties;
  const tagOverrideClass = `${publicationDesign.tagAppearance.textColour !== "#334155" ? "[&_[data-slot=badge]:not([data-quartile-badge])]:!text-[var(--publication-tag-text)]" : ""} ${publicationDesign.tagAppearance.borderColour !== "#E2E8F0" || !publicationDesign.tagAppearance.showBorder ? "[&_[data-slot=badge]:not([data-quartile-badge])]:!border-[var(--publication-tag-border)]" : ""} ${publicationDesign.tagAppearance.cornerStyle !== "existing" ? "[&_[data-slot=badge]]:rounded-[var(--publication-tag-radius)]" : ""} [&_[data-slot=badge]]:!font-[var(--publication-tag-weight)]`;
  const publiclyVisiblePublications = useMemo(() => getPubliclyVisiblePublications(allPublications), [allPublications]);
  const qualityResolutions = usePublicationQuality(publiclyVisiblePublications);
  const wosResolutions = useMemo(() => deriveWosBadgeResolutions(qualityResolutions), [qualityResolutions]);
  const abdcRanks = useMemo(() => deriveVerifiedAbdcRanks(qualityResolutions), [qualityResolutions]);
  const [search, setSearch] = useState("");
  const [yearFilter, setYearFilter] = useState("all");
  const [quartileFilter, setQuartileFilter] = useState("all");
  const [areaFilter, setAreaFilter] = useState("all");
  const [abstractPub, setAbstractPub] = useState<any | null>(null);
  const [announceOpen, setAnnounceOpen] = useState(false);
  const [announcePub, setAnnouncePub] = useState<any | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiTarget, setAiTarget] = useState<any | null>(null);
  const [aiMode, setAiMode] = useState<"summary" | "linkedin">("summary");
  const [sortBy, setSortBy] = useState("year_desc");
  const [citePub, setCitePub] = useState<any | null>(null);

  const openCite = (pub: any) => {
    setCitePub(pub);
  };

  const years = useMemo(() => [...new Set(publiclyVisiblePublications.map((p) => getPublicationYear(p)).filter(Boolean))].sort((a, b) => b - a), [publiclyVisiblePublications]);
  const areas = useMemo(() => [...new Set(publiclyVisiblePublications.map((p) => p.researchArea).filter((a): a is string => typeof a === "string" && a.trim() !== ""))], [publiclyVisiblePublications]);

  const filtered = useMemo(() => publiclyVisiblePublications.filter((p) => {
    const title = getPublicationTitle(p).toLowerCase();
    const authors = getPublicationAuthors(p).toLowerCase();
    const source = getPublicationSource(p).toLowerCase();
    const searchTerm = search.toLowerCase();
    const resolvedQuartile = (qualityResolutions.get(p.id) || resolvePublicationQualityBadges(p)).quartile;
    return (!searchTerm || title.includes(searchTerm) || authors.includes(searchTerm) || source.includes(searchTerm))
      && (yearFilter === "all" || getPublicationYear(p) === Number(yearFilter))
      && (quartileFilter === "all" || (quartileFilter === "no_sjr" ? !resolvedQuartile : resolvedQuartile === quartileFilter))
      && (areaFilter === "all" || p.researchArea === areaFilter);
  }), [areaFilter, publiclyVisiblePublications, qualityResolutions, quartileFilter, search, yearFilter]);

  const sortedFiltered = useMemo(() => {
    const sorted = [...filtered];
    if (sortBy === "year_desc") {
      return sorted.sort((a, b) => getPublicationYear(b) - getPublicationYear(a));
    }
    if (sortBy === "year_asc") {
      return sorted.sort((a, b) => getPublicationYear(a) - getPublicationYear(b));
    }
    if (sortBy === "citations_desc") {
      return sorted.sort((a, b) => {
        const citesA = Math.max(
          Number(a.googleScholarCitations || 0),
          Number(a.scopusCitations || 0),
          Number(a.citations || 0),
          Number(a.citationCount || 0)
        );
        const citesB = Math.max(
          Number(b.googleScholarCitations || 0),
          Number(b.scopusCitations || 0),
          Number(b.citations || 0),
          Number(b.citationCount || 0)
        );
        return citesB - citesA;
      });
    }
    if (sortBy === "title_asc") {
      return sorted.sort((a, b) => getPublicationTitle(a).localeCompare(getPublicationTitle(b)));
    }
    return sorted;
  }, [filtered, sortBy]);

  const openAI = (pub: any, mode: "summary" | "linkedin") => {
    setAiTarget(pub);
    setAiMode(mode);
    setAiOpen(true);
  };

  const qualitySummary = useMemo(
    () => derivePublicPublicationQualitySummary(publiclyVisiblePublications, qualityResolutions),
    [publiclyVisiblePublications, qualityResolutions],
  );

  const clearFilters = () => {
    setSearch("");
    setYearFilter("all");
    setQuartileFilter("all");
    setAreaFilter("all");
  };

  useEffect(() => {
    const requestedAt = Date.parse(sessionStorage.getItem("scholarivo_public_publication_audit_requested_at") || "");
    if (!Number.isFinite(requestedAt) || Date.now() - requestedAt > 60 * 60 * 1000) return;
    const frame = window.requestAnimationFrame(() => {
      const mountedIds = [...document.querySelectorAll<HTMLElement>("article[data-publication-id]")].map(element => element.dataset.publicationId).filter(Boolean);
      sessionStorage.setItem("scholarivo_public_publication_dom_audit", JSON.stringify({
        capturedAt: new Date().toISOString(), activeProfileId,
        eligibleIds: publiclyVisiblePublications.map(item => String(item.id)),
        passedToRendererIds: sortedFiltered.map(item => String(item.id)),
        mountedIds: [...new Set(mountedIds)],
        filtersActive: Boolean(search || yearFilter !== "all" || quartileFilter !== "all" || areaFilter !== "all"),
      }));
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeProfileId, areaFilter, publiclyVisiblePublications, quartileFilter, search, sortedFiltered, yearFilter]);

  useEffect(() => {
    const diagnosticsEnabled = import.meta.env.DEV && new URLSearchParams(window.location.search).get("diagnostics") === "1";
    if (!diagnosticsEnabled) return;
    const diagnostics = getPublicationCollectionDiagnostics(allPublications, publiclyVisiblePublications, sortedFiltered, qualitySummary, qualityResolutions);
    console.debug("[Public Publications] collection diagnostics", diagnostics);
    if (!diagnostics.arithmeticValid || diagnostics.renderedRecordsBeforeFilters !== diagnostics.publiclyVisibleRecords || diagnostics.duplicateIds.length || diagnostics.missingIdCount) {
      console.warn("[Public Publications] collection integrity warning", diagnostics);
    }
    return undefined;
  }, [allPublications, areaFilter, publiclyVisiblePublications, qualityResolutions, qualitySummary, quartileFilter, search, sortedFiltered, yearFilter]);

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 md:px-5 lg:px-6 xl:px-8 py-10 box-border">
      <div className="mb-6 space-y-3">
        <h1 className="text-3xl font-bold text-foreground" style={{ fontFamily: publicationDesign.pageTypography.title.fontFamily, fontWeight: publicationDesign.pageTypography.title.fontWeight, color: publicationDesign.pageTypography.title.fontColour }}>{publicationDesign.pageText.title}</h1>
        <PublicRouteErrorBoundary
          routeName="publication-quality summary"
          fallback={<p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Some publication-quality details are temporarily unavailable.</p>}
        >
          {publicationDesign.showQualityBar && <PublicationQualityBar summary={qualitySummary} animated={publicationDesign.qualityBarAnimation} showCounts={publicationDesign.showQualityBarCounts} showPercentages={publicationDesign.showQualityBarPercentages} design={publicationDesign.qualityBar} />}
        </PublicRouteErrorBoundary>
        <div className="space-y-0.5">
          {(publicationDesign.qualityBar.showPublicCount || publicationDesign.qualityBar.showScopusCount || publicationDesign.qualityBar.showScopusUnrankedCount) && <p className="text-sm font-semibold" style={{ fontFamily: publicationDesign.pageTypography.summary.fontFamily || publicationDesign.qualityBar.summaryFontFamily, fontWeight: publicationDesign.pageTypography.summary.fontWeight, color: publicationDesign.pageTypography.summary.fontColour || publicationDesign.qualityBar.summaryColour }}>{[publicationDesign.qualityBar.showPublicCount ? `${qualitySummary.totalPublications} ${publicationDesign.pageText.publicCountWording}` : "", publicationDesign.qualityBar.showScopusCount ? `${qualitySummary.scopusIndexedCount} ${publicationDesign.pageText.scopusCountWording}` : "", publicationDesign.qualityBar.showScopusUnrankedCount && qualitySummary.scopusUnrankedCount > 0 ? `${qualitySummary.scopusUnrankedCount} ${publicationDesign.pageText.scopusUnrankedWording}` : ""].filter(Boolean).join(" · ")}</p>}
          {publicationDesign.showSjrExplanation && publicationDesign.qualityBar.showHelperNote && <p className="text-xs" style={{ fontFamily: publicationDesign.pageTypography.note.fontFamily || publicationDesign.qualityBar.helperFontFamily, fontWeight: publicationDesign.pageTypography.note.fontWeight, color: publicationDesign.pageTypography.note.fontColour || publicationDesign.qualityBar.helperColour }}>{publicationDesign.pageText.sjrNote}</p>}
        </div>
      </div>

      {/* Filters */}
      {Object.values(publicationDesign.filterVisibility).some(Boolean) && <div className="glass-card mb-5 flex flex-col gap-3 rounded-xl p-4 sm:flex-row">
        {publicationDesign.filterVisibility.search &&
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder={publicationDesign.filterAppearance.searchPlaceholder}
            className="pl-9"
            style={fieldStyle}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        }
        {publicationDesign.filterVisibility.year && <Select value={yearFilter} onValueChange={setYearFilter}>
          <SelectTrigger className="w-full sm:w-32" style={fieldStyle}>
            <SelectValue placeholder={publicationDesign.filterLabels.year} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Years</SelectItem>
            {years.map((y) => (
              <SelectItem key={y} value={String(y)}>{y}</SelectItem>
            ))}
          </SelectContent>
        </Select>}
        {publicationDesign.filterVisibility.quartile && <Select value={quartileFilter} onValueChange={setQuartileFilter}>
          <SelectTrigger className="w-full sm:w-40" style={fieldStyle}>
            <SelectValue placeholder={publicationDesign.filterLabels.quartile} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Quartiles</SelectItem>
            {["Q1", "Q2", "Q3", "Q4"].map((q) => (
              <SelectItem key={q} value={q}>{q}</SelectItem>
            ))}
            <SelectItem value="no_sjr">No SJR Quartile</SelectItem>
          </SelectContent>
        </Select>}
        {publicationDesign.filterVisibility.researchArea && <Select value={areaFilter} onValueChange={setAreaFilter}>
          <SelectTrigger className="w-full sm:w-48" style={fieldStyle}>
            <SelectValue placeholder={publicationDesign.filterLabels.researchArea} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Areas</SelectItem>
            {areas.map((a) => (
              <SelectItem key={a} value={a}>{a}</SelectItem>
            ))}
          </SelectContent>
        </Select>}
        {publicationDesign.filterVisibility.sort && <Select value={sortBy} onValueChange={setSortBy}>
          <SelectTrigger className="w-full sm:w-44" style={fieldStyle}>
            <SelectValue placeholder={publicationDesign.filterLabels.sort} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="year_desc">Newest year</SelectItem>
            <SelectItem value="year_asc">Oldest year</SelectItem>
            <SelectItem value="citations_desc">Highest citations</SelectItem>
            <SelectItem value="title_asc">Title A to Z</SelectItem>
          </SelectContent>
        </Select>}
      </div>}

      <div className="space-y-4">
        {sortedFiltered.map((pub, i) => (
          <PublicationCardFrame
            key={pub.id}
            publicationId={pub.id}
            sequenceNumber={pub.publicationSequenceNumber}
            totalPublications={allPublications.length}
            showSequenceNumber={false}
            className={`glass-card rounded-xl ${publicationDesign.layout.contentDensity === "compact" ? "p-4 space-y-2" : "p-5 space-y-3 sm:p-6"} ${publicationAnimationClass}`}
            style={{ ...publicationCardStyle, animationDelay: `${i * 30}ms` }}
          >
            <div className={`flex flex-wrap items-center gap-x-2 gap-y-1.5 ${tagOverrideClass}`} style={tagStyle}>
              {(() => {
                const firstRowBadges = [];
                const indexingLower = (pub.indexing || pub.indexingCategory || "").toLowerCase();
                const sourceDbLower = (pub.sourceDatabase || "").toLowerCase();
                const quality = qualityResolutions.get(pub.id) || resolvePublicationQualityBadges(pub);
                const isScopus = quality.scopus;

                // 1. Scopus indexing badge, when applicable
                if (isScopus && publicationDesign.visibleTags.scopus) {
                  firstRowBadges.push(
                    <Badge 
                      key="idx-scopus" 
                      variant="outline" 
                      className="text-xs bg-[#fff7ed] text-[#ea580c] border-[#ffedd5] font-semibold"
                    >
                      {publicationDesign.tagLabels.scopus}
                    </Badge>
                  );
                }

                // Quartile badge, when available
                const qVal = quality.quartile;
                if (qVal && publicationDesign.visibleTags.sjrQuartile) {
                  firstRowBadges.push(
                    <div key="q-container" className="flex items-center gap-1">
                      <QuartileBadge quartile={qVal} displayLabel={publicationDesign.tagLabels.sjrQuartile === "SJR quartile" ? qVal : publicationDesign.tagLabels.sjrQuartile} className="cursor-help" title={quality.quartileTooltip} />
                      {quality.fallbackUsed && publicationDesign.showQuartileFallbackIndicator && <span className="text-[10px] font-semibold text-slate-500">Current</span>}
                      {quality.legacyConflict && <span className="text-[10px] font-semibold text-amber-700">Conflict</span>}
                    </div>
                  );
                }

                // Other indexing badges
                const legacyWosClaim = indexingLower.includes("web of science") || 
                              indexingLower.includes("wos") ||
                              sourceDbLower.includes("web of science") ||
                              sourceDbLower.includes("wos") ||
                              /(^|\W)(scie|ssci|esci|ahci|sci)(\W|$)/.test(`${indexingLower} ${sourceDbLower}`);
                if (publicationDesign.visibleTags.webOfScience) firstRowBadges.push(<WosVerifiedBadges key="verified-wos" resolution={wosResolutions.get(pub.id)} displayLabel={publicationDesign.tagLabels.webOfScience} />);
                if (publicationDesign.visibleTags.abdc) firstRowBadges.push(<AbdcVerifiedBadge key="verified-abdc" rank={abdcRanks.get(pub.id)} displayLabel={publicationDesign.tagLabels.abdc} />);
                const absGrade = qualityResolutions.get(pub.id)?.absGrade;
                if (absGrade && publicationDesign.visibleTags.abs) firstRowBadges.push(<Badge key="verified-abs" variant="outline" className="text-xs border-cyan-200 bg-cyan-50 text-cyan-700">{publicationDesign.tagLabels.abs} {absGrade}</Badge>);

                const primaryIndexing = pub.indexing || pub.indexingCategory || pub.sourceDatabase || pub.sourceImportedFrom || "";
                if (publicationDesign.visibleTags.publicationType && !isScopus && !legacyWosClaim && primaryIndexing && String(primaryIndexing).trim() !== "") {
                  firstRowBadges.push(<Badge key="idx-fallback" variant="outline" className="text-xs">{primaryIndexing}</Badge>);
                }

                // 3. Publication type badge
                const docType = resolvePubType(pub);
                if (docType && publicationDesign.visibleTags.publicationType) {
                  let docStyle = "bg-slate-50 text-slate-600 border-slate-200";
                  const lower = String(docType).toLowerCase();
                  if (lower.includes("article")) {
                    docStyle = "bg-blue-50 text-blue-700 border-blue-100";
                  } else if (lower.includes("chapter") || lower.includes("book")) {
                    docStyle = "bg-purple-50 text-purple-700 border-purple-100";
                  } else if (lower.includes("conference") || lower.includes("paper") || lower.includes("proceeding")) {
                    docStyle = "bg-indigo-50 text-indigo-700 border-indigo-100";
                  } else if (lower.includes("review")) {
                    docStyle = "bg-teal-50 text-teal-700 border-teal-100";
                  }
                  
                  firstRowBadges.push(
                    <Badge key="doc-type" variant="outline" className={`text-xs ${docStyle}`}>
                      {publicationDesign.tagLabels.publicationType === "Publication type" ? docType : publicationDesign.tagLabels.publicationType}
                    </Badge>
                  );
                }

                // Open Access Badge
                if (publicationDesign.visibleTags.openAccess && pub.openAccessStatus && String(pub.openAccessStatus).trim() !== "") {
                  const rawVal = pub.openAccessStatus;
                  const lower = String(rawVal).toLowerCase();
                  let label = "Open Access";
                  if (lower.includes("gold") && lower.includes("green")) label = "Gold / Green OA";
                  else if (lower.includes("gold")) label = "Gold OA";
                  else if (lower.includes("green")) label = "Green OA";
                  else if (lower.includes("hybrid")) label = "Hybrid OA";
                  else if (lower.includes("bronze")) label = "Bronze OA";
                  
                  firstRowBadges.push(
                    <Badge 
                      key="open-access"
                      variant="outline" 
                      className="text-xs bg-emerald-50 text-emerald-700 border-emerald-100 cursor-help" 
                      title={rawVal}
                    >
                      {publicationDesign.tagLabels.openAccess === "Open Access" ? label : publicationDesign.tagLabels.openAccess}
                    </Badge>
                  );
                }

                // 4. Publication status
                if (pub.status && String(pub.status).trim() !== "" && String(pub.status).trim().toLowerCase() !== "published") {
                  firstRowBadges.push(
                    <Badge key="pub-status" variant="outline" className="text-xs">{pub.status}</Badge>
                  );
                }

                if (publicationDesign.visibleTags.featured && pub.featured) firstRowBadges.push(<Badge key="featured" className="text-xs border-amber-200 bg-amber-100 text-amber-700">{publicationDesign.tagLabels.featured}</Badge>);
                if (publicationDesign.visibleTags.authorVerified && pub.authorOwnershipStatus === "verified") firstRowBadges.push(<Badge key="author-verified" variant="outline" className="text-xs font-semibold border-green-200 bg-green-50 text-green-700">{publicationDesign.tagLabels.authorVerified}</Badge>);

                // 5. Google Scholar citation badge, when available
                const gsCites = getVerifiedGoogleScholarCitations(pub);
                if (publicationDesign.visibleTags.googleScholarCitations && gsCites !== null && gsCites > 0) {
                  firstRowBadges.push(
                    <Badge 
                      key="gs-citations" 
                      variant="outline" 
                      className="text-[10px] py-0.5 px-2 bg-[#eff6ff] text-[#1d4ed8] border-[#dbeafe] font-semibold rounded-full shrink-0 animate-fade-in"
                    >
                      {gsCites} {gsCites === 1 ? "citation" : "citations"} · {publicationDesign.tagLabels.googleScholarCitations}
                    </Badge>
                  );
                }

                // 6. Scopus citation badge, when available
                const scopusCites = getVerifiedScopusCitations(pub);
                if (publicationDesign.visibleTags.scopusCitations && scopusCites !== null && scopusCites > 0) {
                  firstRowBadges.push(
                    <Badge 
                      key="scopus-citations" 
                      variant="outline" 
                      className="text-[10px] py-0.5 px-2 bg-[#f0fdf4] border-[#bbf7d0] text-[#15803d] font-semibold rounded-full shrink-0 animate-fade-in"
                    >
                      {scopusCites} {scopusCites === 1 ? "citation" : "citations"} · {publicationDesign.tagLabels.scopusCitations}
                    </Badge>
                  );
                }

                const tagKeyByElementKey: Record<string, string> = { "idx-scopus": "scopus", "q-container": "sjrQuartile", "verified-wos": "webOfScience", "verified-abdc": "abdc", "verified-abs": "abs", "idx-fallback": "publicationType", "doc-type": "publicationType", "open-access": "openAccess", featured: "featured", "author-verified": "authorVerified", "gs-citations": "googleScholarCitations", "scopus-citations": "scopusCitations" };
                return firstRowBadges.sort((a: any, b: any) => publicationDesign.tagOrder.indexOf(tagKeyByElementKey[String(a.key)] || "") - publicationDesign.tagOrder.indexOf(tagKeyByElementKey[String(b.key)] || ""));
              })()}
            </div>
            <div>
              <h3 className={`text-base leading-snug ${titleClamp}`} style={textStyle("title")}>{getPublicationTitle(pub)}</h3>
              {(publicationDesign.showAuthors || publicationDesign.showJournalTitle) && <p className="text-sm text-muted-foreground mt-1" style={textStyle("authorsSource")}>
                {publicationDesign.showAuthors ? getPublicationAuthors(pub) : ""}
                {publicationDesign.showAuthors && publicationDesign.showJournalTitle && getPublicationSource(pub) ? (
                  <>
                    {" · "}
                    <em className="italic">{getPublicationSource(pub)}</em>
                  </>
                ) : publicationDesign.showJournalTitle && getPublicationSource(pub) ? <em className="italic">{getPublicationSource(pub)}</em> : ""}
              </p>}
              {(() => {
                const parts = [];

                const volume = pub.volume;
                const issue = pub.issue || pub.number;
                const pages = getPublicationPages(pub);

                if (publicationDesign.showVolumeIssue && volume) {
                  if (issue) {
                    parts.push(`Vol. ${volume}(${issue})`);
                  } else {
                    parts.push(`Vol. ${volume}`);
                  }
                } else if (publicationDesign.showVolumeIssue && issue) {
                  parts.push(`Issue ${issue}`);
                }

                if (publicationDesign.showPageRange && pages) {
                  const isRange = pages.includes("-") || pages.includes("–");
                  parts.push(isRange ? `pp. ${pages}` : `p. ${pages}`);
                }

                const rawEid = pub.scopusEid || pub.eid;
                if (publicationDesign.showScopusEid && rawEid) {
                  const cleanEid = String(rawEid).trim();
                  const shortEid = cleanEid.length > 12 ? `2-s2.0...${cleanEid.slice(-4)}` : cleanEid;
                  parts.push(`Scopus EID: ${shortEid}`);
                }

                const typeLabel = String(pub.publicationType || pub.documentType || pub.publicationTypeCustom || pub.type || "").toLowerCase();
                const isBookChapter = typeLabel.includes("chapter") || typeLabel.includes("book");

                if (!publicationDesign.showPublicationType) {
                  // Publication type remains stored but is hidden from the public card.
                } else if (isBookChapter) {
                  parts.unshift("Book chapter");
                } else if (typeLabel.includes("conference") || typeLabel.includes("proceedings")) {
                  parts.unshift("Conference Paper");
                } else if (typeLabel.includes("thesis")) {
                  parts.unshift("Thesis");
                } else if (typeLabel.includes("patent")) {
                  parts.unshift("Patent");
                } else if (typeLabel.includes("report")) {
                  parts.unshift("Report");
                } else if (typeLabel.includes("preprint")) {
                  parts.unshift("Preprint");
                } else if (typeLabel.includes("book")) {
                  parts.unshift("Book");
                } else if (typeLabel.includes("article") || typeLabel.includes("journal")) {
                  parts.unshift("Journal Article");
                } else {
                  parts.unshift(pub.publicationType || pub.type || "Other");
                }

                const yearVal = getPublicationYear(pub);

                return (
                  <p className={`text-xs text-slate-500 mt-1.5 flex flex-wrap items-center gap-1.5 leading-normal ${publicationDesign.layout.metadataDensity === "compact" ? "text-[10px]" : publicationDesign.layout.metadataDensity === "standard" ? "text-[11px]" : ""}`} style={textStyle("metadata")}>
                    {publicationDesign.showYear && yearVal > 0 && <span className="font-semibold text-slate-600">{yearVal}</span>}
                    {parts.map((part, idx) => {
                      const isEid = typeof part === "string" && part.startsWith("Scopus EID: ");
                      return (
                        <React.Fragment key={idx}>
                          {(idx > 0 || (publicationDesign.showYear && yearVal > 0)) && <span className="text-slate-300">·</span>}
                          <span className={isEid ? "text-slate-400 font-normal" : ""}>{part}</span>
                        </React.Fragment>
                      );
                    })}
                  </p>
                );
              })()}
            </div>
            {publicationDesign.layout.showAbstract && cleanAbstractText(typeof pub.abstract === "string" ? pub.abstract : String(pub.abstract ?? "")) && <p className={`text-sm text-muted-foreground ${abstractClamp}`} style={textStyle("helper")}>{cleanAbstractText(typeof pub.abstract === "string" ? pub.abstract : String(pub.abstract ?? ""))}</p>}
            <div className="flex flex-wrap gap-1">
              {getPublicationKeywords(pub).slice(0, 4).map((kw: string) => (
                <Badge key={kw} variant="outline" className="text-xs">{kw}</Badge>
              ))}
            </div>
            <div className={`${publicationDesign.layout.actionRow === "distributed" ? "grid grid-cols-2 sm:grid-cols-3 [&>*]:w-full" : publicationDesign.layout.actionRow === "bottom-left" ? "flex flex-wrap justify-start" : "grid grid-cols-2 sm:flex sm:flex-wrap"} gap-2 pt-1`}>
              {(() => {
                const actions: Record<string, React.ReactNode> = {
                  viewAbstract: cleanAbstractText(typeof pub.abstract === "string" ? pub.abstract : String(pub.abstract ?? "")) ? <Button key="viewAbstract" size="sm" variant="outline" style={buttonStyle} className="gap-1.5 justify-center" onClick={() => setAbstractPub(pub)}><Eye className="h-3.5 w-3.5" />{publicationDesign.buttonLabels.viewAbstract}</Button> : null,
                  doi: pub.doi ? <Button key="doi" size="sm" variant="outline" style={buttonStyle} className="gap-1.5 justify-center" asChild><a href={`https://doi.org/${pub.doi}`} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-3.5 w-3.5" />{publicationDesign.buttonLabels.doi}</a></Button> : null,
                  cite: <Button key="cite" size="sm" variant="outline" style={buttonStyle} className="gap-1.5 justify-center" onClick={() => openCite(pub)}><Quote className="h-3.5 w-3.5" />{publicationDesign.buttonLabels.cite}</Button>,
                  announce: <Button key="announce" size="sm" variant="default" style={buttonStyle} className="gap-1.5 justify-center col-span-2 sm:col-span-1" onClick={() => { setAnnouncePub(pub); setAnnounceOpen(true); }}><Megaphone className="h-3.5 w-3.5" />{publicationDesign.buttonLabels.announce}</Button>,
                  aiSummary: <Button key="aiSummary" size="sm" variant="outline" style={buttonStyle} className="gap-1.5 justify-center" onClick={() => openAI(pub, "summary")}><Sparkles className="h-3.5 w-3.5" />{publicationDesign.buttonLabels.aiSummary}</Button>,
                  linkedinPost: <Button key="linkedinPost" size="sm" variant="outline" style={buttonStyle} className="gap-1.5 justify-center" onClick={() => openAI(pub, "linkedin")}><Sparkles className="h-3.5 w-3.5" />{publicationDesign.buttonLabels.linkedinPost}</Button>,
                };
                return publicationDesign.buttonOrder.filter(key => publicationDesign.visibleButtons[key]).map(key => actions[key]);
              })()}
            </div>
          </PublicationCardFrame>
        ))}
        {sortedFiltered.length === 0 && (
          <div className="glass-card rounded-xl p-8 text-center">
            <p className="font-medium text-slate-700">No publications match the selected filters.</p>
            <Button className="mt-4" variant="outline" onClick={clearFilters}>Clear Filters</Button>
          </div>
        )}
      </div>

      {/* Abstract Modal */}
      <Dialog open={!!abstractPub} onOpenChange={() => setAbstractPub(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-base leading-snug">{getPublicationTitle(abstractPub)}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {abstractPub && qualityResolutions.get(abstractPub.id)?.quartile && <QuartileBadge quartile={qualityResolutions.get(abstractPub.id)!.quartile!} title={qualityResolutions.get(abstractPub.id)?.quartileTooltip} />}
              {(abstractPub?.indexing || abstractPub?.indexingCategory) && (
                <Badge variant="outline">{abstractPub.indexing || abstractPub.indexingCategory}</Badge>
              )}
              {getPublicationYear(abstractPub) > 0 && (
                <span className="text-sm text-muted-foreground">{getPublicationYear(abstractPub)}</span>
              )}
            </div>
            <p className="text-sm text-muted-foreground">{getPublicationAuthors(abstractPub)}</p>
            {getPublicationSource(abstractPub) && (
              <p className="text-sm text-muted-foreground italic">{getPublicationSource(abstractPub)}</p>
            )}
            <div>
              <p className="text-sm font-medium mb-1">Abstract</p>
              <p className="text-sm text-muted-foreground leading-relaxed">{cleanAbstractText(typeof abstractPub?.abstract === "string" ? abstractPub.abstract : String(abstractPub?.abstract ?? ""))}</p>
            </div>
            <div>
              <p className="text-sm font-medium mb-2">Keywords</p>
              <div className="flex flex-wrap gap-1">
                {getPublicationKeywords(abstractPub).map((kw: string) => (
                  <Badge key={kw} variant="outline" className="text-xs">{kw}</Badge>
                ))}
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {announcePub && (
        <PublicationShareCardModal
          open={announceOpen}
          onClose={() => setAnnounceOpen(false)}
          publication={{ ...announcePub, quartile: qualityResolutions.get(announcePub.id)?.quartile }}
        />
      )}

      <AIPlaceholderModal
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        title={aiMode === "summary" ? "AI Summary" : "Create LinkedIn Post"}
        inputText={aiTarget ? `${aiTarget.title}\n${aiTarget.authors}\n${aiTarget.journal} (${aiTarget.year})\n\n${aiTarget.abstract}` : ""}
        presets={aiMode === "linkedin" ? ["Professional", "Engaging", "Storytelling", "Academic", "Concise"] : ["Professional", "Concise", "Detailed", "Academic", "Bullet Points"]}
        infoMessage="Scholarivo AI writing assistant will be enabled in your selected plan."
      />

      {/* Cite Modal */}
      <Dialog open={!!citePub} onOpenChange={() => setCitePub(null)}>
        <DialogContent className="w-[94vw] md:w-[92vw] max-w-[720px] max-h-[82vh] bg-white p-5 rounded-xl select-none flex flex-col overflow-hidden">
          <DialogHeader className="flex flex-row items-center justify-between border-b pb-2.5 shrink-0">
            <DialogTitle className="text-base font-bold text-slate-900 flex items-center gap-1.5">
              <Quote className="h-4 w-4 text-[#2563eb]" />
              Cite
            </DialogTitle>
          </DialogHeader>

          {citePub && (() => {
            const citations = getCitationsData(citePub);

            const copyToClipboard = (text: string, formatName: string) => {
              navigator.clipboard.writeText(text);
              sonnerToast.success(`${formatName} citation copied to clipboard!`);
            };

            const downloadFormat = (format: string) => {
              let text = "";
              let ext = "";
              if (format === "BibTeX") {
                text = getBibTeX(citePub);
                ext = "bib";
              } else {
                text = getRIS(citePub);
                ext = "ris";
              }
              const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
              const url = URL.createObjectURL(blob);
              const link = document.createElement("a");
              link.href = url;
              link.download = `citation_${citePub.id || "record"}.${ext}`;
              link.click();
              URL.revokeObjectURL(url);
              sonnerToast.success(`${format} file downloaded!`);
            };

            return (
              <div className="flex-1 flex flex-col overflow-hidden pt-2 min-h-0">
                {/* Scrollable list area */}
                <div 
                  className="flex-1 overflow-y-auto pr-1 space-y-0.5 divide-y divide-slate-100 min-h-0 select-text max-h-[460px] md:max-h-[520px] [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:bg-slate-200 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-track]:bg-transparent"
                  style={{ scrollbarWidth: "thin" }}
                >
                  {citations.map((cit) => (
                    <div key={cit.label} className="py-2.5 flex flex-col sm:flex-row items-start justify-between gap-1.5 sm:gap-4 first:pt-0 last:pb-0">
                      <div className="w-auto sm:w-[72px] shrink-0 text-xs font-bold text-slate-400 select-none uppercase tracking-wide pt-0.5">
                        {cit.label}
                      </div>
                      <div className="flex-1 text-xs text-slate-700 leading-relaxed pr-2 text-left">
                        {cit.renderUI}
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 w-7 p-0 hover:bg-slate-100 rounded-full shrink-0 flex items-center justify-center text-slate-400 hover:text-blue-600 transition-colors select-none self-end sm:self-start"
                        onClick={() => copyToClipboard(cit.copyText, cit.label)}
                        title={`Copy ${cit.label} citation`}
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>

                {/* Footer Export Section */}
                <div className="border-t pt-3 mt-3 shrink-0 flex items-center justify-between">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider select-none">Export Citation</span>
                  <div className="flex gap-1.5">
                    {["BibTeX", "EndNote", "RefMan", "RefWorks"].map((exp) => (
                      <Button
                        key={exp}
                        variant="outline"
                        size="sm"
                        className="h-7 px-2.5 text-[11px] font-semibold text-slate-700 border-slate-200 hover:bg-slate-50"
                        onClick={() => downloadFormat(exp)}
                      >
                        {exp}
                      </Button>
                    ))}
                  </div>
                </div>
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>

    </div>
  );
}
