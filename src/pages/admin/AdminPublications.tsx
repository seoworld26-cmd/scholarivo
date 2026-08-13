import React, { useMemo, useState, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { publications as initialPubs } from "@/data/mockData";
import {
  Plus, Edit, Eye, Download, Star, EyeOff,
  Trash2, Upload, Save, FileText, X, RefreshCw, Link2, FileSearch, AlertCircle, Megaphone,
  Quote, Copy, MoreHorizontal
} from "lucide-react";
import { PublicationShareCardModal } from "@/components/PublicationShareCardModal";
import { useToast } from "@/hooks/use-toast";
import { toast as sonnerToast } from "sonner";
import { AdminPublicationsImportModal } from "@/components/AdminPublicationsImportModal";
import { 
  cleanAbstractText, 
  formatAuthorsFromCrossref, 
  cleanDoiInput,
  getScopusCitations
} from "@/lib/cleanAbstract";
import { useScholarData } from "@/context/ScholarDataContext";
import { 
  verifyAuthorOwnership, 
  getPublicationAuthorsList
} from "@/lib/authorOwnership";
import { WosVerifiedBadges, deriveWosBadgeResolutions } from "@/components/journal-quality/WosVerifiedBadges";
import { AbdcVerifiedBadge, deriveVerifiedAbdcRanks } from "@/components/journal-quality/AbdcVerifiedBadge";
import { PublicationCardFrame } from "@/components/publications/PublicationCardFrame";
import { QuartileBadge } from "@/components/publications/QuartileBadge";
import { usePublicationQuality } from "@/components/journal-quality/usePublicationQuality";
import { resolvePublicationQualityBadges } from "@/lib/journalQualityResolver";
import { useAuthentication } from "@/context/CurrentUserContext";
import { syncOrcidPublications, type OrcidSyncResult } from "@/lib/supabaseOnboardingRepository";
import { OrcidSyncStatusPopover } from "@/components/publications/OrcidSyncStatusPopover";
import { derivePublicationEnrichmentStatus } from "@/lib/publicationEnrichmentStatus";
import { setOwnPublicationPublicVisibility } from "@/lib/supabaseScholarRepository";

const getRelativeTimeString = (dateStr?: string) => {
  if (!dateStr) return "";
  const now = new Date();
  const date = new Date(dateStr);
  const diffMs = now.getTime() - date.getTime();
  if (isNaN(diffMs)) return "Never updated";
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHr = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHr / 24);

  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHr < 24) return `${diffHr} ${diffHr === 1 ? "hour" : "hours"} ago`;
  if (diffDay === 1) return "1 day ago";
  if (diffDay < 7) return `${diffDay} days ago`;
  if (diffDay < 30) {
    const weeks = Math.floor(diffDay / 7);
    return `${weeks} ${weeks === 1 ? "week" : "weeks"} ago`;
  }
  const options: Intl.DateTimeFormatOptions = { month: 'short', year: 'numeric' };
  return date.toLocaleDateString('en-US', options);
};

const formatSyncDate = (dateStr?: string): string => {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return "";
  const day = d.getDate();
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const month = months[d.getMonth()];
  const year = d.getFullYear();
  return `${day} ${month} ${year}`;
};

const getPublicationAuthors = (pub: any): string => {
  if (!pub) return "";
  if (typeof pub.authors === "string") return pub.authors;
  if (Array.isArray(pub.authors)) return pub.authors.filter(Boolean).join(", ");
  if (pub.authorFullNames) return pub.authorFullNames;
  if (pub.authorNames) return pub.authorNames;
  return "";
};

const getPublicationSource = (pub: any): string => {
  if (!pub) return "";
  return pub.journal || pub.source || pub.sourceTitle || pub.publication || pub.journalName || "";
};


const getCitationGrowth = (snapshots: any[], source: string) => {
  if (!snapshots || snapshots.length < 2) return null;
  const filtered = snapshots
    .filter((s) => s.source === source && s.snapshotDate && s.citationCount !== undefined)
    .sort((a, b) => new Date(a.snapshotDate).getTime() - new Date(b.snapshotDate).getTime());
  if (filtered.length < 2) return null;
  const latest = filtered[filtered.length - 1];
  
  const ninetyDaysAgo = new Date();
  ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);
  const qSnapshot = filtered.find((s) => new Date(s.snapshotDate).getTime() >= ninetyDaysAgo.getTime());
  if (qSnapshot && qSnapshot !== latest) {
    const diff = Number(latest.citationCount) - Number(qSnapshot.citationCount);
    if (diff > 0) return `+${diff} this quarter`;
  }

  const currentYear = new Date().getFullYear();
  const firstOfYear = filtered.find((s) => new Date(s.snapshotDate).getFullYear() === currentYear);
  if (firstOfYear && firstOfYear !== latest) {
    const diff = Number(latest.citationCount) - Number(firstOfYear.citationCount);
    if (diff > 0) return `+${diff} this year`;
  }
  return null;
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

const toSentenceCase = (str: string): string => {
  if (!str) return "";
  const clean = str.trim();
  return clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase();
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

type Publication = typeof initialPubs[0] & {
  googleScholarCitations?: number;
  scopusCitations?: number;
  citationSource?: string;
  lastCitationUpdatedAt?: string;
  citationSnapshots?: Array<{ source: string; citationCount: number; snapshotDate: string }>;
  volume?: string;
  issue?: string;
  articleNumber?: string;
  pages?: string;
  pageStart?: string;
  pageEnd?: string;
  pageCount?: number;
  sourceDatabase?: string;
  scopusEid?: string;
  scopusLink?: string;
  openAccessStatus?: string;
  publicationStage?: string;
  publicationType?: string;
  sourceTitle?: string;
  sourceImportedFrom?: string;
  googleScholarLastUpdatedAt?: string;
  scopusLastUpdatedAt?: string;
  lastScopusCitationUpdatedAt?: string;
  syncLensAdded?: boolean;
  metadataQuality?: string;
  metadataVerified?: boolean;
  indexingVerified?: boolean;
  quartileVerified?: boolean;
  publicationTypeCustom?: string;
  quartileSource?: string;
  rankingYear?: number;
  rankingSource?: string;
  verifiedQuartile?: string;
  scimagoSourceId?: string;
  scimagoTitle?: string;
  scimagoType?: string;
  scimagoSJR?: number;
  scimagoHIndex?: number;
  scimagoCategories?: string;
  scimagoAreas?: string;
  quartileVerifiedAt?: string;
  manualQuartile?: string;
  indexingCategory?: string;
  isScopusIndexed?: boolean;
  publicationSequenceNumber?: number;
  canonicalJournalId?: string;
  crossrefIssns?: string[];
  journalMetadataSource?: string;
  journalMetadataRetrievedAt?: string;
};

const QUARTILE_OPTS = ["Q1", "Q2", "Q3", "Q4", "N/A"];
const INDEXING_OPTS = ["Scopus", "WoS", "Scopus, WoS", "PubMed", "Other"];
const STATUS_OPTS = ["Published", "Accepted", "Under Review", "In Press"];
const PUB_TYPES = ["Journal Article", "Conference Paper", "Book Chapter", "Book", "Thesis", "Patent", "Report", "Preprint", "Other"];
const RESEARCH_AREAS = ["Finance", "ESG", "Marketing", "Management", "Economics", "Technology", "Education", "Other"];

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

interface PDFMeta {
  name: string;
  size: number;
  uploadedAt: string;
  dataUrl?: string;
}

function emptyPub(): Omit<Publication, "id"> {
  return {
    title: "", authors: "", journal: "", year: new Date().getFullYear(),
    publicationDate: "", acceptanceDate: "", onlineFirstDate: "",
    indexing: "Scopus", quartile: "Q1", status: "Published",
    doi: "", abstract: "", keywords: [], researchArea: "Finance",
    showOnHomepage: true, featured: false, displayOrder: 999, citations: 0,
    googleScholarCitations: 0,
    scopusCitations: 0,
    citationSource: "",
    lastCitationUpdatedAt: "",
    citationSnapshots: [],
  };
}

interface CrossrefWork {
  title?: string[];
  author?: Array<{ given?: string; family?: string }>;
  "container-title"?: string[];
  "short-container-title"?: string[];
  publisher?: string;
  "published-print"?: { "date-parts": number[][] };
  "published-online"?: { "date-parts": number[][] };
  issued?: { "date-parts": number[][] };
  DOI?: string;
  URL?: string;
  abstract?: string;
  subject?: string[];
  type?: string;
  ISSN?: string[];
}

async function fetchFromCrossref(doi: string): Promise<{
  success: boolean;
  data?: Partial<Publication> & { publisher?: string; url?: string; type?: string };
  error?: string;
}> {
  const cleanDoi = cleanDoiInput(doi);
  if (!cleanDoi) {
    return { success: false, error: "Please enter a valid DOI" };
  }

  try {
    const res = await fetch(`https://api.crossref.org/works/${encodeURIComponent(cleanDoi)}`);
    if (!res.ok) {
      if (res.status === 404) {
        return { success: false, error: "DOI not found in Crossref database" };
      }
      return { success: false, error: "Failed to fetch from Crossref. Please try again." };
    }

    const json = await res.json();
    const work: CrossrefWork = json.message;

    // Extract and clean abstract
    const rawAbstract = work.abstract || "";
    const cleanedAbstract = cleanAbstractText(rawAbstract);

    // Format authors
    const authors = formatAuthorsFromCrossref(work.author);

    // Get year from various date fields
    const year = work["published-print"]?.["date-parts"]?.[0]?.[0]
      || work["published-online"]?.["date-parts"]?.[0]?.[0]
      || work.issued?.["date-parts"]?.[0]?.[0]
      || new Date().getFullYear();

    // Get publication date
    const dateParts = work["published-print"]?.["date-parts"]?.[0]
      || work["published-online"]?.["date-parts"]?.[0]
      || work.issued?.["date-parts"]?.[0];
    const publicationDate = dateParts
      ? `${dateParts[0]}-${String(dateParts[1] || 1).padStart(2, "0")}-${String(dateParts[2] || 1).padStart(2, "0")}`
      : "";

    // Get journal name
    const journal = work["container-title"]?.[0] || work["short-container-title"]?.[0] || "";

    return {
      success: true,
      data: {
        title: work.title?.[0] || "",
        authors,
        journal,
        year,
        publicationDate,
        doi: work.DOI || cleanDoi,
        abstract: cleanedAbstract,
        keywords: work.subject || [],
        publisher: work.publisher || "",
        url: work.URL || "",
        type: work.type || "",
        crossrefIssns: work.ISSN || [],
        journalMetadataSource: "Crossref REST API",
        journalMetadataRetrievedAt: new Date().toISOString(),
      },
    };
  } catch (err) {
    return { success: false, error: "Network error. Please check your connection and try again." };
  }
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function AdminPublications() {
  const { toast } = useToast();
  const { publications: pubs, setPublications: setPubs, scholarProfile, setScholarProfile } = useScholarData();
  const qualityResolutions = usePublicationQuality(pubs);
  const wosResolutions = useMemo(() => deriveWosBadgeResolutions(qualityResolutions), [qualityResolutions]);
  const abdcRanks = useMemo(() => deriveVerifiedAbdcRanks(qualityResolutions), [qualityResolutions]);
  const navigate = useNavigate();
  const authentication = useAuthentication();
  const [orcidSyncing, setOrcidSyncing] = useState(false);
  const [orcidSyncResult, setOrcidSyncResult] = useState<OrcidSyncResult | null>(null);
  const [orcidAttention, setOrcidAttention] = useState<string | null>(null);
  const [orcidAttentionDismissed, setOrcidAttentionDismissed] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editPub, setEditPub] = useState<Partial<Publication> & { id?: number; publisher?: string; url?: string; type?: string } | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [announceOpen, setAnnounceOpen] = useState(false);
  const [announcePub, setAnnouncePub] = useState<Publication | null>(null);
  const [keywordInput, setKeywordInput] = useState("");
  const [sortBy, setSortBy] = useState("updated");
  const [citePub, setCitePub] = useState<Publication | null>(null);

  const runOrcidSync = async () => {
    if (orcidSyncing) return;
    setOrcidSyncing(true);
    try {
      const result = await syncOrcidPublications();
      setOrcidSyncResult(result);
      setPubs(result.publications);
      setOrcidAttention(result.worksRequiringReview > 0
        ? `${result.worksRequiringReview} ORCID publication${result.worksRequiringReview === 1 ? " requires" : "s require"} researcher review.`
        : (result.failedItems || 0) > 0
          ? `${result.failedItems} ORCID item${result.failedItems === 1 ? " failed" : "s failed"} while the remaining records were synchronized.`
          : null);
      setOrcidAttentionDismissed(false);
      sonnerToast.success(`ORCID sync complete: ${result.worksAdded} added, ${result.worksMatched} matched.`, { duration: 5000 });
      void authentication.refreshIdentity();
    } catch (error) {
      const message = error instanceof Error ? error.message : "ORCID synchronization failed.";
      setOrcidAttention(message);
      setOrcidAttentionDismissed(false);
      sonnerToast.error(message);
    } finally { setOrcidSyncing(false); }
  };

  const [ownershipReviewModal, setOwnershipReviewModal] = useState<{
    isOpen: boolean;
    publication: any;
    profileName: string;
    variants: string[];
    authors: string[];
    matchedAuthor?: string;
    confidence: number;
    reason: string;
  } | null>(null);

  const [ownershipBlockedModal, setOwnershipBlockedModal] = useState<{
    isOpen: boolean;
    publication: any;
    profileName: string;
    authors: string[];
    reason: string;
  } | null>(null);

  const [auditResult, setAuditResult] = useState<{
    isOpen: boolean;
    total: number;
    verified: number;
    needsReview: number;
    blocked: number;
  } | null>(null);

  const openCite = (pub: Publication) => {
    setCitePub(pub);
  };

  const getSortedPubs = () => {
    const sorted = [...pubs];
    if (sortBy === "updated") {
      return sorted.sort((a, b) => {
        const dateA = new Date(a.updatedAt || a.importedAt || 0).getTime();
        const dateB = new Date(b.updatedAt || b.importedAt || 0).getTime();
        return dateB - dateA;
      });
    }
    if (sortBy === "year_desc") {
      return sorted.sort((a, b) => (b.year || 0) - (a.year || 0));
    }
    if (sortBy === "year_asc") {
      return sorted.sort((a, b) => (a.year || 0) - (b.year || 0));
    }
    if (sortBy === "gs_desc") {
      return sorted.sort((a, b) => (b.googleScholarCitations || 0) - (a.googleScholarCitations || 0));
    }
    if (sortBy === "scopus_desc") {
      return sorted.sort((a, b) => (b.scopusCitations || 0) - (a.scopusCitations || 0));
    }
    if (sortBy === "title_asc") {
      return sorted.sort((a, b) => (a.title || "").localeCompare(b.title || ""));
    }
    if (sortBy === "imported_desc") {
      return sorted.sort((a, b) => {
        const dateA = new Date(a.importedAt || 0).getTime();
        const dateB = new Date(b.importedAt || 0).getTime();
        return dateB - dateA;
      });
    }
    return sorted;
  };


  // Choice modal state
  const [choiceOpen, setChoiceOpen] = useState(false);
  const [doiInput, setDoiInput] = useState("");
  const [doiFetching, setDoiFetching] = useState(false);
  const [doiError, setDoiError] = useState<string | null>(null);
  const [abstractUnavailable, setAbstractUnavailable] = useState(false);

  // PDF upload state
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const [pdfMeta, setPdfMeta] = useState<PDFMeta | null>(null);

  const openNew = () => {
    setChoiceOpen(true);
    setDoiInput("");
    setDoiError(null);
    setPdfMeta(null);
    setAbstractUnavailable(false);
  };

  const chooseDoi = async () => {
    if (!doiInput.trim()) {
      setDoiError("Please enter a DOI");
      return;
    }

    setDoiFetching(true);
    setDoiError(null);

    const result = await fetchFromCrossref(doiInput.trim());

    if (result.success && result.data) {
      setIsNew(true);
      const resolvedType = resolvePubType(result.data);
      setEditPub({
        id: Date.now(),
        ...emptyPub(),
        ...result.data,
        type: resolvedType,
        publicationType: resolvedType,
        quartile: "Q1",
        indexing: "Scopus",
        status: "Published",
      });
      setChoiceOpen(false);
      setDoiInput("");

      // Check if abstract was unavailable
      if (!result.data.abstract) {
        setAbstractUnavailable(true);
        sonnerToast.success("Metadata fetched. Abstract was not available from DOI. Please paste it manually if needed.");
      } else {
        sonnerToast.success("Metadata fetched successfully. Please review and complete any missing fields.");
      }
    } else {
      setDoiError(result.error || "Could not fetch DOI metadata. Please check the DOI or add manually.");
      sonnerToast.error(result.error || "Could not fetch DOI metadata. Please check the DOI or add manually.");
    }

    setDoiFetching(false);
  };

  const chooseManual = () => {
    setIsNew(true);
    setEditPub({ 
      id: Date.now(), 
      ...emptyPub(), 
      type: "Journal Article", 
      publicationType: "Journal Article" 
    });
    setChoiceOpen(false);
    setDoiInput("");
    setAbstractUnavailable(false);
  };

  const openEdit = (pub: Publication) => {
    setIsNew(false);
    const resolvedType = resolvePubType(pub);
    setEditPub({ 
      ...pub,
      type: resolvedType,
      publicationType: resolvedType,
      scopusCitations: getScopusCitations(pub)
    });
    setKeywordInput("");
    setPdfMeta(null);
    setAbstractUnavailable(false);
  };

  const saveFinalPub = (pubToSave: Publication) => {
    // Check for duplicate DOI
    if (isNew && pubToSave.doi) {
      const existingDoi = pubs.find(p => p.doi?.toLowerCase() === pubToSave.doi?.toLowerCase());
      if (existingDoi) {
        sonnerToast.warning("This DOI already exists in your publication list. You can edit the existing record.");
        return;
      }
    }

    if (isNew) {
      const publicationSequenceNumber = Math.max(0, ...pubs.map(publication => Number(publication.publicationSequenceNumber) || 0)) + 1;
      setPubs([...pubs, { ...pubToSave, publicationSequenceNumber }]);
    } else {
      setPubs(pubs.map((p) => (p.id === pubToSave.id ? pubToSave : p)));
    }
    setEditPub(null);
    setPdfMeta(null);
    toast({ title: isNew ? "Publication added successfully" : "Publication updated" });
  };

  const savePub = () => {
    if (!editPub) return;

    // Check for empty authors first
    const authorsList = getPublicationAuthorsList(editPub);
    if (authorsList.length === 0) {
      sonnerToast.error("This publication cannot be saved with an empty author list.");
      return;
    }

    // Build the citationSnapshots array
    let snapshots = [...(editPub.citationSnapshots || [])];
    const today = new Date().toISOString().split('T')[0];
    
    // Add Google Scholar snapshot if citation count changed or exists
    if (editPub.googleScholarCitations !== undefined && Number(editPub.googleScholarCitations) > 0) {
      const gsIdx = snapshots.findIndex((s: any) => s.source === "Google Scholar" && s.snapshotDate === today);
      if (gsIdx !== -1) {
        snapshots[gsIdx].citationCount = Number(editPub.googleScholarCitations);
      } else {
        snapshots.push({
          source: "Google Scholar",
          citationCount: Number(editPub.googleScholarCitations),
          snapshotDate: today
        });
      }
    }
    
    // Add Scopus snapshot if citation count changed or exists
    if (editPub.scopusCitations !== undefined && Number(editPub.scopusCitations) > 0) {
      const scIdx = snapshots.findIndex((s: any) => s.source === "Scopus" && s.snapshotDate === today);
      if (scIdx !== -1) {
        snapshots[scIdx].citationCount = Number(editPub.scopusCitations);
      } else {
        snapshots.push({
          source: "Scopus",
          citationCount: Number(editPub.scopusCitations),
          snapshotDate: today
        });
      }
    }

    const isScopusSelected = (editPub.indexing || "").toLowerCase().includes("scopus");
    const selectedType = editPub.type || editPub.publicationType || "Journal Article";
    const customTypeVal = selectedType === "Other" ? (editPub.publicationTypeCustom || editPub.publicationType || "") : "";

    const finalPub = {
      ...editPub,
      title: editPub.title || "",
      authors: editPub.authors || "",
      journal: editPub.journal || "",
      year: editPub.year || new Date().getFullYear(),
      abstract: cleanAbstractText(editPub.abstract || ""),
      publicationType: customTypeVal || selectedType,
      type: selectedType,
      documentType: customTypeVal || selectedType,
      publicationTypeCustom: customTypeVal || undefined,
      googleScholarCitations: editPub.googleScholarCitations !== undefined ? Number(editPub.googleScholarCitations) : 0,
      scopusCitations: editPub.scopusCitations !== undefined ? Number(editPub.scopusCitations) : 0,
      citations: editPub.googleScholarCitations !== undefined ? Number(editPub.googleScholarCitations) : (editPub.citations || 0),
      citationSource: editPub.citationSource || "",
      lastCitationUpdatedAt: editPub.lastCitationUpdatedAt || "",
      citationSnapshots: snapshots,
      indexingCategory: isScopusSelected ? "Scopus" : editPub.indexingCategory,
      indexing: isScopusSelected ? "Scopus" : editPub.indexing,
      sourceDatabase: isScopusSelected ? "Scopus" : editPub.sourceDatabase,
      isScopusIndexed: isScopusSelected ? true : editPub.isScopusIndexed,
    } as Publication;

    // Run validator
    const check = verifyAuthorOwnership(finalPub, scholarProfile);

    if (check.status === "VERIFIED") {
      const saved = {
        ...finalPub,
        authorOwnershipStatus: "verified",
        authorOwnershipConfidence: check.confidence,
        authorOwnershipMatchedAuthor: check.matchedAuthor || "",
        authorOwnershipVerifiedAt: new Date().toISOString(),
      } as Publication;
      saveFinalPub(saved);
    } else if (check.status === "NEEDS_REVIEW") {
      setOwnershipReviewModal({
        isOpen: true,
        publication: finalPub,
        profileName: scholarProfile.fullName || scholarProfile.name || "Scholar",
        variants: scholarProfile.publicationNameVariants || [],
        authors: authorsList,
        matchedAuthor: check.matchedAuthor,
        confidence: check.confidence,
        reason: check.reason
      });
    } else {
      setOwnershipBlockedModal({
        isOpen: true,
        publication: finalPub,
        profileName: scholarProfile.fullName || scholarProfile.name || "Scholar",
        authors: authorsList,
        reason: check.reason
      });
    }
  };

  const runOwnershipAudit = () => {
    let verifiedCount = 0;
    let needsReviewCount = 0;
    let blockedCount = 0;

    const auditedPubs = pubs.map((pub) => {
      const check = verifyAuthorOwnership(pub, scholarProfile);
      
      let status: "verified" | "needs_review" | "blocked" = "needs_review";
      if (check.status === "VERIFIED") {
        status = "verified";
        verifiedCount++;
      } else if (check.status === "NEEDS_REVIEW") {
        status = "needs_review";
        needsReviewCount++;
      } else {
        status = "needs_review";
        blockedCount++;
      }

      return {
        ...pub,
        authorOwnershipStatus: status,
        authorOwnershipConfidence: check.confidence,
        authorOwnershipMatchedAuthor: check.matchedAuthor || "",
        authorOwnershipVerifiedAt: pub.authorOwnershipVerifiedAt || new Date().toISOString()
      };
    });

    setPubs(auditedPubs);

    setAuditResult({
      isOpen: true,
      total: auditedPubs.length,
      verified: verifiedCount,
      needsReview: needsReviewCount,
      blocked: blockedCount
    });
  };

  const deletePub = (id: number) => {
    setPubs(pubs.filter((p) => p.id !== id));
    toast({ title: "Publication deleted", variant: "destructive" });
  };

  const toggleFeatured = (id: number) => {
    setPubs(pubs.map((p) => (p.id === id ? { ...p, featured: !p.featured } : p)));
  };

  const toggleVisibility = async (id: number) => {
    const publication = pubs.find(p => p.id === id);
    if (!publication) return;
    const makePublic = publication.showOnHomepage !== true;
    try {
      const saved = await setOwnPublicationPublicVisibility(
        String(authentication.scholarId || ""), String(publication.canonicalRecordId || ""), publication, makePublic,
      );
      setPubs(current => current.map(item => item.id === id ? saved : item));
      toast({ title: makePublic ? "Publication published" : "Publication hidden" });
    } catch (error) {
      sonnerToast.error(error instanceof Error ? error.message : "Publication visibility could not be saved.");
    }
  };

  const addKeyword = () => {
    if (!keywordInput.trim() || !editPub) return;
    setEditPub({ ...editPub, keywords: [...(editPub.keywords || []), keywordInput.trim()] });
    setKeywordInput("");
  };

  const handlePdfSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== "application/pdf") {
      sonnerToast.error("Please upload a PDF file");
      return;
    }
    try {
      const reader = new FileReader();
      reader.onload = () => {
        const meta: PDFMeta = {
          name: file.name,
          size: file.size,
          uploadedAt: new Date().toISOString(),
          dataUrl: reader.result as string,
        };
        setPdfMeta(meta);
        sonnerToast.success("PDF uploaded successfully.");
      };
      reader.onerror = () => sonnerToast.error("Failed to read PDF file");
      reader.readAsDataURL(file);
    } catch {
      sonnerToast.error("Failed to upload PDF. Please try again.");
    }
    e.target.value = "";
  };

  const removePdf = () => {
    setPdfMeta(null);
  };

  const downloadPdf = () => {
    if (!pdfMeta?.dataUrl) return;
    const a = document.createElement("a");
    a.href = pdfMeta.dataUrl;
    a.download = pdfMeta.name;
    a.click();
  };

  const openAnnounce = (pub: Publication) => {
    setAnnouncePub(pub);
    setAnnounceOpen(true);
  };



  return (
    <div className="min-w-0 max-w-7xl space-y-6 overflow-x-clip px-4 py-5 sm:p-6">
      <div className="flex min-w-0 flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold">Publications</h1>
          <p className="text-muted-foreground text-sm mt-0.5">{pubs.length} publications</p>
        </div>
        <div className="flex min-w-0 w-full flex-col gap-3 xl:w-auto xl:items-end">
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <span className="text-xs font-semibold text-slate-500 whitespace-nowrap">Sort by</span>
            <Select value={sortBy} onValueChange={setSortBy}>
              <SelectTrigger className="h-9 min-w-0 flex-1 bg-background text-xs sm:w-[185px] sm:flex-none">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="updated">Latest updated</SelectItem>
                <SelectItem value="year_desc">Newest publication year</SelectItem>
                <SelectItem value="year_asc">Oldest publication year</SelectItem>
                <SelectItem value="gs_desc">Highest Google Scholar citations</SelectItem>
                <SelectItem value="scopus_desc">Highest Scopus citations</SelectItem>
                <SelectItem value="title_asc">Title A to Z</SelectItem>
                <SelectItem value="imported_desc">Recently imported</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:justify-end xl:w-auto">

          <Button onClick={openNew} className="order-1 min-w-0 gap-2 sm:shrink-0">
            <Plus className="h-4 w-4" />
            Add Publication
          </Button>
          <Button variant="outline" onClick={() => setImportOpen(true)} className="order-2 min-w-0 gap-2 border-slate-200 sm:shrink-0">
            <Upload className="h-4 w-4 text-[#2563eb]" />
            Import Records
          </Button>

          <TooltipProvider>
            <Tooltip delayDuration={200}>
              <TooltipTrigger asChild>
                <Button asChild variant="outline" className="order-3 min-w-0 gap-2 border-slate-200 sm:shrink-0">
                  <Link to="/admin/metrics?tab=citation-sync">
                    <RefreshCw className="h-4 w-4 text-[#2563eb]" />
                    Citation Sync
                  </Link>
                </Button>
              </TooltipTrigger>
              <TooltipContent className="p-3 max-w-[280px]">
                {(() => {
                  let latestGSDate: string | undefined = undefined;
                  let latestScopusDate: string | undefined = undefined;

                  pubs.forEach(p => {
                    if (p.googleScholarCitations !== undefined && p.lastCitationUpdatedAt) {
                      if (!latestGSDate || new Date(p.lastCitationUpdatedAt) > new Date(latestGSDate)) {
                        latestGSDate = p.lastCitationUpdatedAt;
                      }
                    }
                    const scopusDate = p.lastScopusCitationUpdatedAt || (p.sourceImportedFrom === "Scopus CSV" && p.lastCitationUpdatedAt ? p.lastCitationUpdatedAt : undefined);
                    if (scopusDate) {
                      if (!latestScopusDate || new Date(scopusDate) > new Date(latestScopusDate)) {
                        latestScopusDate = scopusDate;
                      }
                    }
                  });

                  const storedGSLastSync = localStorage.getItem("scholarivo_last_gs_sync_at") || latestGSDate;
                  const storedGSNextSync = localStorage.getItem("scholarivo_next_gs_sync_available_at");

                  let gsLastSyncText = "Never";
                  if (storedGSLastSync) {
                    gsLastSyncText = getRelativeTimeString(storedGSLastSync);
                  }

                  let scopusText = "Never";
                  if (latestScopusDate) {
                    scopusText = getRelativeTimeString(latestScopusDate);
                  }

                  let gsNextSyncText = "Now";
                  if (storedGSNextSync) {
                    const nextDate = new Date(storedGSNextSync);
                    if (!isNaN(nextDate.getTime()) && nextDate > new Date()) {
                      const day = nextDate.getDate();
                      const monthList = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
                      const month = monthList[nextDate.getMonth()];
                      const year = nextDate.getFullYear();
                      let hours = nextDate.getHours();
                      const ampm = hours >= 12 ? 'PM' : 'AM';
                      hours = hours % 12;
                      hours = hours ? hours : 12;
                      const minutes = String(nextDate.getMinutes()).padStart(2, '0');
                      gsNextSyncText = `${day} ${month} ${year}, ${hours}:${minutes} ${ampm}`;
                    }
                  }

                  return (
                    <div className="text-left space-y-1 text-xs text-slate-700">
                      <p className="text-[11px] leading-relaxed">
                        <span className="font-semibold text-slate-800 block">Last Google Scholar sync:</span>
                        <span className="text-slate-600">{gsLastSyncText}</span>
                      </p>
                      <p className="text-[11px] leading-relaxed">
                        <span className="font-semibold text-slate-800 block">Last Scopus import:</span>
                        <span className="text-slate-600">{scopusText}</span>
                      </p>
                      <p className="text-[11px] leading-relaxed">
                        <span className="font-semibold text-slate-800 block">Next Google Scholar sync available:</span>
                        <span className="text-slate-600">{gsNextSyncText}</span>
                      </p>
                    </div>
                  );
                })()}
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
          {authentication.scholar?.orcidId && <div className="order-4 flex min-w-0 sm:shrink-0">
            <Button variant="outline" disabled={orcidSyncing} onClick={() => void runOrcidSync()} className="min-w-0 flex-1 gap-2 rounded-r-none border-slate-200 sm:flex-none">
              <RefreshCw className={`h-4 w-4 text-emerald-700 ${orcidSyncing ? "animate-spin" : ""}`} />
              {orcidSyncing ? "Syncing ORCID…" : "Sync ORCID"}
            </Button>
            <OrcidSyncStatusPopover
              lastSuccessfulSyncAt={orcidSyncResult?.lastSuccessfulSyncAt || authentication.scholar.orcidLastSuccessAt || authentication.scholar.orcidLastSyncAt}
              result={orcidSyncResult || authentication.scholar.orcidLastSyncResult}
              automaticSyncEnabled={authentication.scholar.orcidAutoSyncEnabled}
              nextSyncAt={authentication.scholar.orcidNextSyncAt}
            />
          </div>}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="order-5 min-w-0 gap-2 border-slate-200 sm:shrink-0" aria-label="More publication actions">
                <MoreHorizontal className="h-4 w-4" /> More
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuLabel>More publication actions</DropdownMenuLabel>
              <DropdownMenuItem onSelect={runOwnershipAudit}>
                <FileSearch className="mr-2 h-4 w-4" /> Audit Ownership
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to="/admin/publications/wos-verification-request">Request WoS verification</Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          </div>
        </div>
      </div>

      {!orcidAttentionDismissed && (orcidAttention || authentication.scholar?.orcidSyncError || ["failed", "partial", "reconnect_required"].includes(authentication.scholar?.orcidLastSyncStatus || "") || (authentication.scholar?.orcidLastSyncResult?.worksRequiringReview || 0) > 0) && <Alert className="border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-400/40 dark:bg-amber-400/10 dark:text-amber-100">
        <AlertCircle />
        <AlertTitle>ORCID synchronization needs attention</AlertTitle>
        <AlertDescription className="text-amber-900 dark:text-amber-200">
          {orcidAttention || authentication.scholar?.orcidSyncError || (authentication.scholar?.orcidLastSyncStatus === "reconnect_required"
            ? "Reconnect ORCID before synchronizing publications again."
            : (authentication.scholar?.orcidLastSyncResult?.worksRequiringReview || 0) > 0
              ? `${authentication.scholar?.orcidLastSyncResult?.worksRequiringReview} publication record(s) require researcher review.`
              : "The last ORCID synchronization did not complete successfully.")}
        </AlertDescription>
        <button type="button" onClick={() => setOrcidAttentionDismissed(true)} className="absolute right-2 top-2 rounded p-1 text-current hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" aria-label="Dismiss ORCID synchronization alert"><X className="h-4 w-4" /></button>
      </Alert>}

      <div className="space-y-3">
        {getSortedPubs().map((pub) => (
          <PublicationCardFrame key={pub.id} publicationId={pub.id} sequenceNumber={pub.publicationSequenceNumber} totalPublications={pubs.length} className="glass-card rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-start gap-2">
              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                  {(() => {
                    const idxBadges = [];
                    const indexingLower = (pub.indexing || "").toLowerCase();
                    const sourceDbLower = (pub.sourceDatabase || "").toLowerCase();
                    const quality = qualityResolutions.get(pub.id) || resolvePublicationQualityBadges(pub);
                    
                    const legacyWosClaim = indexingLower.includes("web of science") || 
                                  indexingLower.includes("wos") ||
                                  sourceDbLower.includes("web of science") ||
                                  sourceDbLower.includes("wos") ||
                                  /(^|\W)(scie|ssci|esci|ahci|sci)(\W|$)/.test(`${indexingLower} ${sourceDbLower}`);

                    const qVal = quality.quartile;

                    if (quality.scopus) {
                      idxBadges.push(
                        <Badge 
                          key="idx-scopus" 
                          variant="outline" 
                          className="text-xs bg-[#fff7ed] text-[#ea580c] border-[#ffedd5] font-semibold"
                        >
                          Scopus
                        </Badge>
                      );
                    }

                    if (qVal) {
                      idxBadges.push(
                        <div key="q-container" className="flex items-center gap-1">
                          <QuartileBadge quartile={qVal} className="cursor-help" title={quality.quartileTooltip} />
                          {quality.fallbackUsed && <span className="text-[10px] font-semibold text-slate-500">Current</span>}
                          {quality.legacyConflict && <span className="text-[10px] font-semibold text-amber-700">Conflict</span>}
                        </div>
                      );
                    }

                    idxBadges.push(<WosVerifiedBadges key="verified-wos" resolution={wosResolutions.get(pub.id)} />);
                    idxBadges.push(<AbdcVerifiedBadge key="verified-abdc" rank={abdcRanks.get(pub.id)} />);
                    const absGrade = qualityResolutions.get(pub.id)?.absGrade;
                    if (absGrade) idxBadges.push(<Badge key="verified-abs" variant="outline" className="text-xs border-cyan-200 bg-cyan-50 text-cyan-700">ABS {absGrade}</Badge>);

                    const enrichment = derivePublicationEnrichmentStatus(pub, quality);
                    if (enrichment) idxBadges.push(
                      <Badge
                        key="orcid-enrichment"
                        variant="outline"
                        className={`cursor-help text-[10px] font-semibold ${enrichment.className}`}
                        title={enrichment.description}
                        data-enrichment-status={enrichment.state}
                      >
                        {enrichment.label}
                      </Badge>
                    );

                    if (!quality.scopus && !legacyWosClaim && pub.indexing && pub.indexing.trim() !== "") {
                      idxBadges.push(<Badge key="idx-fallback" variant="secondary" className="text-xs">{pub.indexing}</Badge>);
                    }
                    return idxBadges;
                  })()}

                  {/* Document Type Badge */}
                  {(() => {
                    const docType = resolvePubType(pub);
                    if (!docType) return null;
                    
                    let docStyle = "bg-slate-50 text-slate-600 border-slate-200";
                    const lower = docType.toLowerCase();
                    if (lower.includes("article")) {
                      docStyle = "bg-blue-50 text-blue-700 border-blue-100";
                    } else if (lower.includes("chapter") || lower.includes("book")) {
                      docStyle = "bg-purple-50 text-purple-700 border-purple-100";
                    } else if (lower.includes("conference") || lower.includes("paper") || lower.includes("proceeding")) {
                      docStyle = "bg-indigo-50 text-indigo-700 border-indigo-100";
                    } else if (lower.includes("review")) {
                      docStyle = "bg-teal-50 text-teal-700 border-teal-100";
                    }
                    
                    return (
                      <Badge variant="outline" className={`text-xs ${docStyle}`}>
                        {docType}
                      </Badge>
                    );
                  })()}

                  {/* Open Access Badge */}
                  {pub.openAccessStatus && pub.openAccessStatus.trim() !== "" && (() => {
                    const rawVal = pub.openAccessStatus;
                    const lower = rawVal.toLowerCase();
                    let label = "Open Access";
                    if (lower.includes("gold") && lower.includes("green")) label = "Gold / Green OA";
                    else if (lower.includes("gold")) label = "Gold OA";
                    else if (lower.includes("green")) label = "Green OA";
                    else if (lower.includes("hybrid")) label = "Hybrid OA";
                    else if (lower.includes("bronze")) label = "Bronze OA";
                    
                    return (
                      <Badge 
                        variant="outline" 
                        className="text-xs bg-emerald-50 text-emerald-700 border-emerald-100 cursor-help" 
                        title={rawVal}
                      >
                        {label}
                      </Badge>
                    );
                  })()}

                  {pub.status && pub.status.trim() !== "" && pub.status.trim().toLowerCase() !== "published" && (
                    <Badge variant="outline" className="text-xs">{pub.status}</Badge>
                  )}

                  {pub.featured && <Badge className="text-xs bg-amber-100 text-amber-700 border-amber-200">Featured</Badge>}
                  {!pub.showOnHomepage && <Badge variant="outline" className="text-xs text-muted-foreground">Hidden</Badge>}
                  {pub.syncLensAdded && (
                    <Badge variant="outline" className="text-xs bg-amber-50/70 text-amber-800 border-amber-200/60 font-medium">
                      Google Scholar metadata only
                    </Badge>
                  )}
                  
                  {/* Author Ownership Badge */}
                  {(() => {
                    const status = pub.authorOwnershipStatus;
                    if (!status) return null;
                    
                    let style = "";
                    let label = "";
                    if (status === "verified") {
                      style = "bg-green-50 text-green-700 border-green-200 hover:bg-green-50";
                      label = "Author verified";
                    } else if (status === "needs_review") {
                      style = "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-50";
                      label = "Author review needed";
                    } else if (status === "blocked") {
                      style = "bg-red-50 text-red-700 border-red-200 hover:bg-red-50";
                      label = "Author not verified";
                    } else {
                      return null;
                    }
                    
                    return (
                      <Badge variant="outline" className={`text-xs font-semibold ${style}`}>
                        {label}
                      </Badge>
                    );
                  })()}
                  
                  {(() => {
                    const gsCites = Number(pub.googleScholarCitations || 0);
                    const scopusCites = getScopusCitations(pub);
                    const genCites = Number(pub.citations || 0);
                    const badges = [];

                    const gsUpdateTime = pub.googleScholarLastUpdatedAt || pub.lastCitationUpdatedAt;
                    const gsTooltip = gsUpdateTime ? `Updated ${getRelativeTimeString(gsUpdateTime)}` : "Never updated";

                    if (gsCites > 0) {
                      badges.push(
                        <Badge 
                          key="gs" 
                          variant="outline" 
                          className="text-xs py-0.5 px-2 bg-blue-50/50 border-[#cfe0ff] text-[#1d5fd8] font-semibold flex items-center gap-1 rounded-full shrink-0 cursor-help"
                          title={gsTooltip}
                        >
                          <span>{gsCites} citations</span>
                          <span className="text-[#53647c] ml-1">· Google Scholar</span>
                          {getCitationGrowth(pub.citationSnapshots || [], "Google Scholar") && (
                            <span className="text-green-600 font-bold ml-1">
                              ({getCitationGrowth(pub.citationSnapshots || [], "Google Scholar")})
                            </span>
                          )}
                        </Badge>
                      );
                    } else if (pub.googleScholarCitations !== undefined && pub.googleScholarCitations === 0) {
                      badges.push(
                        <Badge 
                          key="gs-zero" 
                          variant="outline" 
                          className="text-xs py-0.5 px-2 bg-slate-50 border-slate-200 text-slate-500 font-semibold flex items-center gap-1 rounded-full shrink-0"
                          title={gsTooltip}
                        >
                          <span>0 citations</span>
                          <span className="text-[#53647c] ml-1">· Google Scholar</span>
                        </Badge>
                      );
                    } else if (pub.sourceImportedFrom === "Google Scholar CSV" || pub.sourceDatabase === "Google Scholar" || pub.sourceImportedFrom === "Scholarivo SyncLens") {
                      badges.push(
                        <Badge 
                          key="gs-not-synced" 
                          variant="outline" 
                          className="text-[10px] font-normal py-0.5 px-2 bg-[#fafafa] border-slate-200/80 text-slate-400/90 rounded-full shrink-0"
                        >
                          Citation pending
                        </Badge>
                      );
                    } else if (genCites > 0) {
                      badges.push(
                        <Badge key="gen" variant="outline" className="text-xs text-primary">
                          {genCites} citations
                        </Badge>
                      );
                    }

                    const scopusUpdateTime = pub.scopusLastUpdatedAt || pub.lastScopusCitationUpdatedAt;
                    const scopusTooltip = scopusUpdateTime ? `Updated ${getRelativeTimeString(scopusUpdateTime)}` : "Never updated";

                    if (scopusCites > 0) {
                      badges.push(
                        <Badge 
                          key="scopus" 
                          variant="outline" 
                          className="text-xs py-0.5 px-2 bg-[#f0fdf4] border-[#bbf7d0] text-[#15803d] font-semibold flex items-center gap-1 rounded-full shrink-0 cursor-help"
                          title={scopusTooltip}
                        >
                          <span>{scopusCites} citations</span>
                          <span className="text-[#53647c] ml-1">· Scopus</span>
                          {getCitationGrowth(pub.citationSnapshots || [], "Scopus") && (
                            <span className="text-green-600 font-bold ml-1">
                              ({getCitationGrowth(pub.citationSnapshots || [], "Scopus")})
                            </span>
                          )}
                        </Badge>
                      );
                    }
                    return badges;
                  })()}
                </div>
                <h3 className="font-semibold text-sm leading-snug">{pub.title}</h3>
                <p className="text-xs text-muted-foreground">
                  {getPublicationAuthors(pub)}
                  {getPublicationSource(pub) ? (
                    <>
                      {" · "}
                      <em className="italic">{getPublicationSource(pub)}</em>
                    </>
                  ) : (
                    ""
                  )}
                </p>
                {(() => {
                  const parts = [];

                  if (pub.volume) {
                    if (pub.issue) {
                      parts.push(`Vol. ${pub.volume}(${pub.issue})`);
                    } else {
                      parts.push(`Vol. ${pub.volume}`);
                    }
                  } else if (pub.issue) {
                    parts.push(`Issue ${pub.issue}`);
                  }

                  if (pub.articleNumber) {
                    parts.push(`Article No. ${pub.articleNumber}`);
                  } else if (pub.pages) {
                    const isRange = pub.pages.includes("-") || pub.pages.includes("–");
                    parts.push(isRange ? `pp. ${pub.pages}` : `p. ${pub.pages}`);
                  }



                  if (pub.scopusEid) {
                    const cleanEid = pub.scopusEid.trim();
                    const shortEid = cleanEid.length > 12 ? `2-s2.0...${cleanEid.slice(-4)}` : cleanEid;
                    parts.push(`Scopus EID: ${shortEid}`);
                  }

                  const typeLabel = (pub.publicationType || pub.type || "").toLowerCase();
                  const isBookChapter = typeLabel.includes("chapter") || typeLabel.includes("book");

                  if (isBookChapter) {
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

                  return (
                    <p className="text-[11px] text-slate-500 mt-1 flex flex-wrap items-center gap-1.5 leading-normal">
                      {pub.year && <span className="font-semibold text-slate-600">{pub.year}</span>}
                      {parts.map((part, idx) => {
                        const isEid = typeof part === "string" && part.startsWith("Scopus EID: ");
                        return (
                          <React.Fragment key={idx}>
                            {(idx > 0 || pub.year) && <span className="text-slate-300">·</span>}
                            <span className={isEid ? "text-slate-400 italic font-normal" : ""}>{part}</span>
                          </React.Fragment>
                        );
                      })}
                      {(() => {
                        const gsSyncDateStr = formatSyncDate(pub.googleScholarLastUpdatedAt || pub.lastCitationUpdatedAt);
                        const scopusSyncDateStr = formatSyncDate(pub.scopusLastUpdatedAt || pub.lastScopusCitationUpdatedAt);
                        return (
                          <>
                            {gsSyncDateStr && (
                              <>
                                <span className="text-slate-300">·</span>
                                <span className="text-slate-400 italic">GS synced {gsSyncDateStr}</span>
                              </>
                            )}
                            {scopusSyncDateStr && (
                              <>
                                <span className="text-slate-300">·</span>
                                <span className="text-slate-400 italic">Scopus synced {scopusSyncDateStr}</span>
                              </>
                            )}
                          </>
                        );
                      })()}
                    </p>
                  );
                })()}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-1.5">
              <Button size="sm" variant="outline" className="h-7 gap-1 text-xs justify-center" onClick={() => openEdit(pub)}>
                <Edit className="h-3 w-3" /> Edit
              </Button>
              <Button size="sm" variant="ghost" className="h-7 gap-1 text-xs justify-center" asChild>
                <a href="/publications" target="_blank" rel="noopener noreferrer"><Eye className="h-3 w-3" /> Preview</a>
              </Button>
              <TooltipProvider delayDuration={200}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button size="sm" variant="default" className="h-7 gap-1 text-xs justify-center col-span-2 sm:col-span-1" onClick={() => openAnnounce(pub)}>
                      <Megaphone className="h-3 w-3" /> Announce
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" className="text-xs">
                    Create a downloadable publication announcement card
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
              <Button
                size="sm"
                variant={pub.featured ? "default" : "ghost"}
                className="h-7 gap-1 text-xs justify-center"
                onClick={() => toggleFeatured(pub.id)}
              >
                <Star className="h-3 w-3" /> {pub.featured ? "Unfeature" : "Feature"}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 gap-1 text-xs justify-center"
                onClick={() => toggleVisibility(pub.id)}
              >
                <EyeOff className="h-3 w-3" /> {pub.showOnHomepage ? "Hide" : "Show"}
              </Button>

              <Button
                size="sm"
                variant="ghost"
                className="h-7 gap-1 text-xs text-blue-600 hover:text-blue-700 justify-center"
                onClick={() => openCite(pub)}
              >
                <Quote className="h-3 w-3" /> Cite
              </Button>

              <Button
                size="sm"
                variant="ghost"
                className="h-7 gap-1 text-xs text-destructive hover:text-destructive justify-center"
                onClick={() => deletePub(pub.id)}
              >
                <Trash2 className="h-3 w-3" /> Delete
              </Button>
            </div>
          </PublicationCardFrame>
        ))}
      </div>

      {/* Add Publication Choice Dialog */}
      <Dialog open={choiceOpen} onOpenChange={setChoiceOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Add Publication</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <p className="text-sm text-muted-foreground">How would you like to add this publication?</p>

            {/* Option 1: DOI */}
            <div className="rounded-xl border-2 border-border p-4 space-y-3 bg-card hover:border-primary/50 transition-colors">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                  <Link2 className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <h3 className="font-semibold">Add using DOI</h3>
                  <p className="text-xs text-muted-foreground">Fetch metadata automatically from Crossref</p>
                </div>
              </div>
              <div className="flex gap-2">
                <Input
                  placeholder="e.g. 10.1000/example.doi"
                  value={doiInput}
                  onChange={(e) => { setDoiInput(e.target.value); setDoiError(null); }}
                  onKeyDown={(e) => { if (e.key === "Enter") chooseDoi(); }}
                  className="flex-1"
                />
                <Button onClick={chooseDoi} disabled={doiFetching}>
                  {doiFetching ? (
                    <RefreshCw className="h-4 w-4 animate-spin" />
                  ) : (
                    <FileSearch className="h-4 w-4" />
                  )}
                </Button>
              </div>
              {doiError && (
                <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 p-2.5">
                  <AlertCircle className="h-4 w-4 text-red-600 mt-0.5 shrink-0" />
                  <p className="text-xs text-red-700">{doiError}</p>
                </div>
              )}
            </div>

            {/* Option 2: Manual */}
            <div
              className="rounded-xl border-2 border-border p-4 space-y-2 bg-card hover:border-primary/50 transition-colors cursor-pointer"
              onClick={chooseManual}
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-muted flex items-center justify-center">
                  <Edit className="h-5 w-5 text-muted-foreground" />
                </div>
                <div>
                  <h3 className="font-semibold">Add manually</h3>
                  <p className="text-xs text-muted-foreground">Enter all publication details yourself</p>
                </div>
              </div>
            </div>

            {doiError && (
              <div className="flex gap-2 justify-end">
                <Button variant="outline" size="sm" onClick={chooseDoi} disabled={doiFetching}>
                  Try Again
                </Button>
                <Button variant="outline" size="sm" onClick={chooseManual}>
                  Add Manually
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setChoiceOpen(false)}>
                  Cancel
                </Button>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit / Add Dialog */}
      <Dialog open={!!editPub} onOpenChange={() => { setEditPub(null); setPdfMeta(null); }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{isNew ? "Add Publication" : "Edit Publication"}</DialogTitle>
          </DialogHeader>
          {editPub && (
            <div className="space-y-6 text-left">
              {editPub.syncLensAdded && (
                <div className="bg-amber-50 border border-amber-100/80 rounded-lg p-3 text-xs text-amber-800 space-y-1">
                  <p className="font-bold">This record was added from Google Scholar through Scholarivo SyncLens.</p>
                  <p>Please verify journal, DOI, indexing, quartile, and publication type before making it public.</p>
                </div>
              )}
              {/* SECTION 1: CORE PUBLICATION DETAILS */}
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-slate-800 border-b pb-1.5">Section 1: Core Publication Details</h3>
                
                <div className="space-y-2">
                  <Label>Title *</Label>
                  <Input value={editPub.title || ""} onChange={(e) => setEditPub({ ...editPub, title: e.target.value })} />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Authors</Label>
                    <Input value={editPub.authors || ""} onChange={(e) => setEditPub({ ...editPub, authors: e.target.value })} placeholder="e.g. Smith, J.; Johnson, R.; Williams, K." />
                  </div>
                  <div className="space-y-2">
                    <Label>Journal / Source title</Label>
                    <Input value={editPub.journal || ""} onChange={(e) => setEditPub({ ...editPub, journal: e.target.value })} placeholder="e.g. Journal of Corporate Finance" />
                  </div>
                  <div className="space-y-2">
                    <Label>Publisher</Label>
                    <Input value={editPub.publisher || ""} onChange={(e) => setEditPub({ ...editPub, publisher: e.target.value })} />
                  </div>
                  <div className="space-y-2">
                    <Label>Year</Label>
                    <Input type="number" value={editPub.year || ""} onChange={(e) => setEditPub({ ...editPub, year: Number(e.target.value) || new Date().getFullYear() })} />
                  </div>
                  <div className="space-y-2">
                    <Label>Publication Date</Label>
                    <Input type="date" value={editPub.publicationDate || ""} onChange={(e) => setEditPub({ ...editPub, publicationDate: e.target.value })} />
                  </div>
                  <div className="space-y-2">
                    <Label>DOI</Label>
                    <Input value={editPub.doi || ""} onChange={(e) => setEditPub({ ...editPub, doi: e.target.value })} placeholder="e.g. 10.1000/example.doi" />
                  </div>
                  <div className="space-y-2">
                    <Label>DOI Link / URL</Label>
                    <Input value={editPub.url || editPub.doi ? `https://doi.org/${editPub.doi}` : ""} onChange={(e) => setEditPub({ ...editPub, url: e.target.value })} placeholder="e.g. https://doi.org/10.1000/example.doi" />
                  </div>
                  <div className="space-y-2">
                    <Label>Publication Type</Label>
                    <Select value={editPub.type || "Journal Article"} onValueChange={(v) => setEditPub({ ...editPub, type: v, publicationType: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {PUB_TYPES.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Research Area</Label>
                    <Select value={editPub.researchArea || "Finance"} onValueChange={(v) => setEditPub({ ...editPub, researchArea: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {RESEARCH_AREAS.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Status</Label>
                    <Select value={editPub.status || "Published"} onValueChange={(v) => setEditPub({ ...editPub, status: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {STATUS_OPTS.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Abstract</Label>
                  <Textarea
                    value={editPub.abstract || ""}
                    onChange={(e) => { setEditPub({ ...editPub, abstract: e.target.value }); setAbstractUnavailable(false); }}
                    rows={4}
                    placeholder={abstractUnavailable ? "Paste abstract here if needed" : ""}
                  />
                  {abstractUnavailable && !editPub.abstract && (
                    <p className="text-xs text-muted-foreground">Abstract was not available from the DOI metadata. You can paste or write it manually.</p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label>Keywords</Label>
                  <div className="flex flex-wrap gap-1 mb-2">
                    {(editPub.keywords || []).map((kw) => (
                      <Badge key={kw} variant="secondary" className="gap-1 text-xs">
                        {kw}
                        <button onClick={() => setEditPub({ ...editPub, keywords: (editPub.keywords || []).filter((k) => k !== kw) })} className="ml-1">×</button>
                      </Badge>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <Input value={keywordInput} onChange={(e) => setKeywordInput(e.target.value)} placeholder="Add keyword..." className="flex-1"
                      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addKeyword(); } }} />
                    <Button variant="outline" size="sm" onClick={addKeyword}>Add</Button>
                  </div>
                </div>

                {/* PDF Upload */}
                <div className="space-y-2">
                  <Label>PDF Upload</Label>
                  <input
                    ref={pdfInputRef}
                    type="file"
                    accept=".pdf"
                    className="hidden"
                    onChange={handlePdfSelect}
                  />
                  {pdfMeta ? (
                    <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-3">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-lg bg-red-50 flex items-center justify-center shrink-0">
                          <FileText className="h-5 w-5 text-red-600" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">{pdfMeta.name}</p>
                          <p className="text-xs text-muted-foreground">{formatBytes(pdfMeta.size)} · Uploaded</p>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={() => pdfInputRef.current?.click()}>
                          <RefreshCw className="h-3 w-3" /> Replace
                        </Button>
                        {pdfMeta.dataUrl && (
                          <Button size="sm" variant="ghost" className="h-7 gap-1 text-xs" onClick={downloadPdf}>
                            <Download className="h-3 w-3" /> Download
                          </Button>
                        )}
                        <Button size="sm" variant="ghost" className="h-7 gap-1 text-xs text-destructive" onClick={removePdf}>
                          <X className="h-3 w-3" /> Remove
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div
                      className="border-2 border-dashed border-border rounded-lg p-4 text-center text-sm text-muted-foreground cursor-pointer hover:bg-muted/40 transition-colors"
                      onClick={() => pdfInputRef.current?.click()}
                    >
                      <Upload className="h-5 w-5 mx-auto mb-1" />
                      <p>Click to upload PDF</p>
                      <p className="text-xs">PDF files only</p>
                    </div>
                  )}
                </div>
              </div>

              {/* SECTION 2: INDEXED METADATA */}
              {(() => {
                const isScopusImported = editPub.sourceImportedFrom === "Scopus CSV";
                
                return (
                  <div className="border-t pt-4 space-y-4">
                    <div>
                      <h3 className="text-sm font-bold text-slate-800">Section 2: Indexed Metadata</h3>
                      {isScopusImported && (
                        <p className="text-[11px] text-amber-600 font-medium mt-0.5">
                          Some metadata fields are locked because this publication was imported from Scopus. Missing fields can still be edited.
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-slate-600">Source Database</Label>
                        <Input 
                          value={editPub.sourceDatabase || ""}
                          onChange={(e) => setEditPub({ ...editPub, sourceDatabase: e.target.value })}
                          placeholder="e.g. Scopus"
                          disabled={isScopusImported && !!editPub.sourceDatabase}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-slate-600">Volume</Label>
                        <Input 
                          value={editPub.volume || ""}
                          onChange={(e) => setEditPub({ ...editPub, volume: e.target.value })}
                          placeholder="e.g. 10"
                          disabled={isScopusImported && !!editPub.volume}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-slate-600">Issue</Label>
                        <Input 
                          value={editPub.issue || ""}
                          onChange={(e) => setEditPub({ ...editPub, issue: e.target.value })}
                          placeholder="e.g. 1"
                          disabled={isScopusImported && !!editPub.issue}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-slate-600">Article Number</Label>
                        <Input 
                          value={editPub.articleNumber || ""}
                          onChange={(e) => setEditPub({ ...editPub, articleNumber: e.target.value })}
                          placeholder="e.g. 2101224"
                          disabled={isScopusImported && !!editPub.articleNumber}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-slate-600">Pages</Label>
                        <Input 
                          value={editPub.pages || ""}
                          onChange={(e) => setEditPub({ ...editPub, pages: e.target.value })}
                          placeholder="e.g. 205-214"
                          disabled={isScopusImported && !!editPub.pages}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-slate-600">Page Start</Label>
                        <Input 
                          value={editPub.pageStart || ""}
                          onChange={(e) => setEditPub({ ...editPub, pageStart: e.target.value })}
                          placeholder="e.g. 205"
                          disabled={isScopusImported && !!editPub.pageStart}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-slate-600">Page End</Label>
                        <Input 
                          value={editPub.pageEnd || ""}
                          onChange={(e) => setEditPub({ ...editPub, pageEnd: e.target.value })}
                          placeholder="e.g. 214"
                          disabled={isScopusImported && !!editPub.pageEnd}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-slate-600">Page Count</Label>
                        <Input 
                          type="number"
                          value={editPub.pageCount || ""}
                          onChange={(e) => setEditPub({ ...editPub, pageCount: Number(e.target.value) || undefined })}
                          placeholder="e.g. 10"
                          disabled={isScopusImported && !!editPub.pageCount}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-slate-600">Publication Stage</Label>
                        <Input 
                          value={editPub.publicationStage || ""}
                          onChange={(e) => setEditPub({ ...editPub, publicationStage: e.target.value })}
                          placeholder="e.g. Final"
                          disabled={isScopusImported && !!editPub.publicationStage}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-slate-600">Open Access Status</Label>
                        <Input 
                          value={editPub.openAccessStatus || ""}
                          onChange={(e) => setEditPub({ ...editPub, openAccessStatus: e.target.value })}
                          placeholder="e.g. Gold Open Access"
                          disabled={isScopusImported && !!editPub.openAccessStatus}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-slate-600">Scopus EID</Label>
                        <Input 
                          value={editPub.scopusEid || ""}
                          onChange={(e) => setEditPub({ ...editPub, scopusEid: e.target.value })}
                          placeholder="e.g. 2-s2.0-8513..."
                          disabled={isScopusImported && !!editPub.scopusEid}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-slate-600">Scopus Link</Label>
                        <Input 
                          value={editPub.scopusLink || ""}
                          onChange={(e) => setEditPub({ ...editPub, scopusLink: e.target.value })}
                          placeholder="e.g. https://www.scopus.com/..."
                          disabled={isScopusImported && !!editPub.scopusLink}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-slate-600">Publication Type (Custom)</Label>
                        <Input 
                          value={editPub.publicationType || ""}
                          onChange={(e) => setEditPub({ ...editPub, publicationType: e.target.value })}
                          placeholder="e.g. Article / Book chapter"
                          disabled={isScopusImported && !!editPub.publicationType}
                        />
                      </div>
                      
                      <div className="space-y-2">
                        <Label>Indexing Category</Label>
                        <Select value={editPub.indexing || "Scopus"} onValueChange={(v) => setEditPub({ ...editPub, indexing: v })}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {INDEXING_OPTS.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-2 col-span-2">
                        <Label>Quartile</Label>
                        <Select value={editPub.quartile || ""} onValueChange={(v) => setEditPub({ ...editPub, quartile: v })}>
                          <SelectTrigger><SelectValue placeholder="Select Quartile" /></SelectTrigger>
                          <SelectContent>
                            {QUARTILE_OPTS.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
                          </SelectContent>
                        </Select>
                        <p className="text-[11px] text-slate-400 mt-1">
                          Quartile can be adjusted manually for now. Verified quartile detection will be added later.
                        </p>
                      </div>

                      <div className="space-y-2">
                        <Label>Quartile Source</Label>
                        <Select value={editPub.quartileSource || "Manual"} onValueChange={(v) => setEditPub({ ...editPub, quartileSource: v })}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {["Manual", "SCImago", "Scopus CiteScore", "Journal Citation Reports", "Other"].map((o) => (
                              <SelectItem key={o} value={o}>{o}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-2">
                        <Label>Ranking Year</Label>
                        <Input 
                          type="number" 
                          placeholder="e.g. 2024" 
                          value={editPub.rankingYear || ""} 
                          onChange={(e) => setEditPub({ ...editPub, rankingYear: Number(e.target.value) || undefined })} 
                        />
                      </div>

                      <div className="col-span-2 bg-slate-50 border rounded-xl p-4 text-xs space-y-2 mt-2">
                        <p className="font-bold text-slate-700">Verified Quartile Information</p>
                        {editPub.verifiedQuartile ? (
                          <div className="grid grid-cols-2 gap-2 text-slate-600">
                            <div><span className="font-semibold">Verified Quartile:</span> {editPub.verifiedQuartile}</div>
                            <div><span className="font-semibold">Source:</span> {editPub.quartileSource || "SCImago"}</div>
                            <div><span className="font-semibold">Ranking Year:</span> {editPub.rankingYear || "N/A"}</div>
                            {editPub.scimagoSJR !== undefined && (
                              <div><span className="font-semibold">SJR:</span> {editPub.scimagoSJR}</div>
                            )}
                            {editPub.scimagoHIndex !== undefined && (
                              <div><span className="font-semibold">H index:</span> {editPub.scimagoHIndex}</div>
                            )}
                          </div>
                        ) : (
                          <p className="text-slate-400 italic">No verified ranking match yet.</p>
                        )}
                      </div>

                      <p className="col-span-2 text-[11px] text-slate-400 italic mt-1 text-center leading-normal">
                        Citation counts are managed in Citation Sync Centre. Scopus EID and Google Scholar links can be stored here, but citation counts should be updated through sync tools.
                      </p>
                    </div>
                  </div>
                );
              })()}



              {/* Visibility and Featured Switches */}
              <div className="grid grid-cols-2 gap-4 border-t pt-4">
                <div className="flex items-center justify-between rounded-lg border p-3">
                  <Label className="text-sm">Show on Homepage</Label>
                  <Switch checked={editPub.showOnHomepage || false} onCheckedChange={(v) => setEditPub({ ...editPub, showOnHomepage: v })} />
                </div>
                <div className="flex items-center justify-between rounded-lg border p-3">
                  <Label className="text-sm">Featured</Label>
                  <Switch checked={editPub.featured || false} onCheckedChange={(v) => setEditPub({ ...editPub, featured: v })} />
                </div>
              </div>

              <Button onClick={savePub} className="w-full gap-2">
                <Save className="h-4 w-4" /> {isNew ? "Add Publication" : "Save Changes"}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {announcePub && (
        <PublicationShareCardModal
          open={announceOpen}
          onClose={() => setAnnounceOpen(false)}
          publication={{ ...announcePub, quartile: qualityResolutions.get(announcePub.id)?.quartile }}
        />
      )}

      <AdminPublicationsImportModal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        pubs={pubs}
        setPubs={setPubs}
        onGoToCitationSync={() => {
          setImportOpen(false);
          navigate("/admin/metrics?tab=citation-sync");
        }}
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

      {/* Ownership Review Modal */}
      <Dialog 
        open={!!ownershipReviewModal?.isOpen} 
        onOpenChange={(open) => {
          if (!open) setOwnershipReviewModal(null);
        }}
      >
        <DialogContent className="w-[94vw] md:w-[92vw] max-w-[550px] bg-white p-5 rounded-xl flex flex-col overflow-hidden">
          <DialogHeader className="border-b pb-2 shrink-0">
            <DialogTitle className="text-base font-bold text-amber-600 flex items-center gap-1.5">
              <AlertCircle className="h-5 w-5 text-amber-500" />
              Author ownership needs review
            </DialogTitle>
          </DialogHeader>

          {ownershipReviewModal && (
            <div className="space-y-4 pt-3 text-xs text-slate-700 leading-normal text-left">
              <p>
                We found a possible match between your Scholarivo profile name and the publication author list, but the match is not strong enough to verify automatically.
              </p>

              <div className="space-y-2 bg-slate-50 border rounded-xl p-3.5">
                <div>
                  <span className="font-semibold text-slate-500">Scholar profile name:</span>{" "}
                  <span className="font-bold text-slate-800">{ownershipReviewModal.profileName}</span>
                </div>
                {ownershipReviewModal.variants.length > 0 && (
                  <div>
                    <span className="font-semibold text-slate-500">Approved name variations:</span>{" "}
                    <span className="text-slate-800">{ownershipReviewModal.variants.join(", ")}</span>
                  </div>
                )}
                <div>
                  <span className="font-semibold text-slate-500">Publication authors:</span>{" "}
                  <span className="text-slate-800">{ownershipReviewModal.authors.join(", ")}</span>
                </div>
                {ownershipReviewModal.matchedAuthor && (
                  <div>
                    <span className="font-semibold text-slate-500">Possible matched author:</span>{" "}
                    <span className="font-bold text-[#b45309]">{ownershipReviewModal.matchedAuthor}</span>
                  </div>
                )}
                <div>
                  <span className="font-semibold text-slate-500">Confidence score:</span>{" "}
                  <Badge className="bg-amber-100 text-amber-800 border-amber-200 ml-1 font-bold text-[11px]">
                    {ownershipReviewModal.confidence}%
                  </Badge>
                </div>
                <div>
                  <span className="font-semibold text-slate-500">Reason:</span>{" "}
                  <span className="text-slate-600 italic">{ownershipReviewModal.reason}</span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2 justify-end border-t pt-3">
                <Button 
                  variant="outline" 
                  onClick={() => {
                    setOwnershipReviewModal(null);
                  }}
                  className="h-9 text-xs border-slate-200 hover:bg-slate-50 font-semibold"
                >
                  Edit Authors
                </Button>
                <Button 
                  variant="outline" 
                  onClick={() => {
                    const newVar = prompt("Add approved name variation (e.g. Carter, E.):");
                    if (newVar && newVar.trim()) {
                      const cleaned = newVar.trim().replace(/\s+/g, " ");
                      const current = scholarProfile.publicationNameVariants || [];
                      if (!current.includes(cleaned)) {
                        const updated = [...current, cleaned];
                        setScholarProfile({
                          ...scholarProfile,
                          publicationNameVariants: updated
                        });
                        sonnerToast.success(`Added variation "${cleaned}". Saving publication...`);
                        
                        const updatedProfile = {
                          ...scholarProfile,
                          publicationNameVariants: updated
                        };
                        const check = verifyAuthorOwnership(ownershipReviewModal.publication, updatedProfile);
                        if (check.status === "VERIFIED") {
                          const saved = {
                            ...ownershipReviewModal.publication,
                            authorOwnershipStatus: "verified",
                            authorOwnershipConfidence: check.confidence,
                            authorOwnershipMatchedAuthor: check.matchedAuthor || "",
                            authorOwnershipVerifiedAt: new Date().toISOString(),
                          };
                          saveFinalPub(saved);
                          setOwnershipReviewModal(null);
                        } else {
                          setOwnershipReviewModal({
                            ...ownershipReviewModal,
                            variants: updated,
                            confidence: check.confidence,
                            matchedAuthor: check.matchedAuthor,
                            reason: check.reason
                          });
                        }
                      }
                    }
                  }}
                  className="h-9 text-xs border-slate-200 hover:bg-slate-50 font-semibold"
                >
                  Add Name Variation
                </Button>
                <Button 
                  onClick={() => {
                    const saved = {
                      ...ownershipReviewModal.publication,
                      authorOwnershipStatus: "needs_review",
                      authorOwnershipConfidence: ownershipReviewModal.confidence,
                      authorOwnershipMatchedAuthor: ownershipReviewModal.matchedAuthor || "",
                      authorOwnershipVerifiedAt: new Date().toISOString(),
                    };
                    saveFinalPub(saved);
                    setOwnershipReviewModal(null);
                  }}
                  className="h-9 text-xs bg-amber-600 hover:bg-amber-700 text-white border-none font-bold"
                >
                  Submit for Review
                </Button>
                {localStorage.getItem("scholarivo_super_admin_mode") === "true" && (
                  <Button 
                    onClick={() => {
                      const reason = prompt("Enter override reason:") || "Admin manual verification override";
                      const saved = {
                        ...ownershipReviewModal.publication,
                        authorOwnershipStatus: "verified",
                        authorOwnershipMethod: "admin_override",
                        authorOwnershipVerifiedBy: scholarProfile.fullName || scholarProfile.name,
                        authorOwnershipVerifiedAt: new Date().toISOString(),
                        authorOwnershipOverrideReason: reason
                      };
                      saveFinalPub(saved);
                      setOwnershipReviewModal(null);
                    }}
                    className="h-9 text-xs bg-green-600 hover:bg-green-700 text-white border-none font-bold"
                  >
                    Admin Override Verify
                  </Button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Ownership Blocked Modal */}
      <Dialog 
        open={!!ownershipBlockedModal?.isOpen} 
        onOpenChange={(open) => {
          if (!open) setOwnershipBlockedModal(null);
        }}
      >
        <DialogContent className="w-[94vw] md:w-[92vw] max-w-[500px] bg-white p-5 rounded-xl flex flex-col overflow-hidden">
          <DialogHeader className="border-b pb-2 shrink-0">
            <DialogTitle className="text-base font-bold text-red-600 flex items-center gap-1.5">
              <AlertCircle className="h-5 w-5 text-red-500" />
              Publication ownership could not be verified
            </DialogTitle>
          </DialogHeader>

          {ownershipBlockedModal && (
            <div className="space-y-4 pt-3 text-xs text-slate-700 leading-normal text-left">
              <p>
                This publication cannot be added because your Scholarivo profile name or approved name variations were not found in the author list.
              </p>

              <div className="space-y-2 bg-slate-50 border rounded-xl p-3.5">
                <div>
                  <span className="font-semibold text-slate-500">Scholar profile name:</span>{" "}
                  <span className="font-bold text-slate-800">{ownershipBlockedModal.profileName}</span>
                </div>
                <div>
                  <span className="font-semibold text-slate-500">Publication authors:</span>{" "}
                  <span className="text-slate-800">{ownershipBlockedModal.authors.join(", ")}</span>
                </div>
                <div>
                  <span className="font-semibold text-slate-500">Reason:</span>{" "}
                  <span className="text-red-600 italic font-semibold">{ownershipBlockedModal.reason}</span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2 justify-end border-t pt-3">
                <Button 
                  variant="outline" 
                  onClick={() => {
                    setOwnershipBlockedModal(null);
                  }}
                  className="h-9 text-xs border-slate-200 hover:bg-slate-50 font-semibold"
                >
                  Edit Authors
                </Button>
                <Button 
                  variant="outline" 
                  onClick={() => {
                    const newVar = prompt("Add approved name variation (e.g. Carter, E.):");
                    if (newVar && newVar.trim()) {
                      const cleaned = newVar.trim().replace(/\s+/g, " ");
                      const current = scholarProfile.publicationNameVariants || [];
                      if (!current.includes(cleaned)) {
                        setScholarProfile({
                          ...scholarProfile,
                          publicationNameVariants: [...current, cleaned]
                        });
                        sonnerToast.success(`Added variation "${cleaned}". Please Save again to verify.`);
                        setOwnershipBlockedModal(null);
                      }
                    }
                  }}
                  className="h-9 text-xs border-slate-200 hover:bg-slate-50 font-semibold"
                >
                  Add Name Variation
                </Button>
                <Button 
                  variant="ghost" 
                  onClick={() => setOwnershipBlockedModal(null)}
                  className="h-9 text-xs text-slate-500 font-semibold"
                >
                  Cancel
                </Button>
                {localStorage.getItem("scholarivo_super_admin_mode") === "true" && (
                  <Button 
                    onClick={() => {
                      const reason = prompt("Enter override reason:") || "Admin manual verification override";
                      const saved = {
                        ...ownershipBlockedModal.publication,
                        authorOwnershipStatus: "verified",
                        authorOwnershipMethod: "admin_override",
                        authorOwnershipVerifiedBy: scholarProfile.fullName || scholarProfile.name,
                        authorOwnershipVerifiedAt: new Date().toISOString(),
                        authorOwnershipOverrideReason: reason
                      };
                      saveFinalPub(saved);
                      setOwnershipBlockedModal(null);
                    }}
                    className="h-9 text-xs bg-green-600 hover:bg-green-700 text-white border-none font-bold"
                  >
                    Admin Override Verify
                  </Button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Audit Result Modal */}
      <Dialog 
        open={!!auditResult?.isOpen} 
        onOpenChange={(open) => {
          if (!open) setAuditResult(null);
        }}
      >
        <DialogContent className="w-[94vw] md:w-[92vw] max-w-[500px] bg-white p-5 rounded-xl flex flex-col overflow-hidden text-left">
          <DialogHeader className="border-b pb-2 shrink-0">
            <DialogTitle className="text-base font-bold text-slate-800 flex items-center gap-1.5">
              <FileSearch className="h-5 w-5 text-blue-500" />
              Ownership Audit Completed
            </DialogTitle>
          </DialogHeader>

          {auditResult && (
            <div className="space-y-4 pt-3 text-xs text-slate-700 leading-normal">
              <p>
                We have audited all of your existing publication records against your profile name and variations.
              </p>

              <div className="grid grid-cols-2 gap-3.5 bg-slate-50 border rounded-xl p-4">
                <div>
                  <span className="font-semibold text-slate-500">Total Publications Checked:</span>{" "}
                  <span className="font-bold text-slate-800">{auditResult.total}</span>
                </div>
                <div>
                  <span className="font-semibold text-green-600">Verified (Matched):</span>{" "}
                  <span className="font-bold text-green-700">{auditResult.verified}</span>
                </div>
                <div>
                  <span className="font-semibold text-amber-600">Needs Review:</span>{" "}
                  <span className="font-bold text-amber-700">{auditResult.needsReview}</span>
                </div>
                <div>
                  <span className="font-semibold text-red-500">Unmatched (No Match):</span>{" "}
                  <span className="font-bold text-red-600">{auditResult.blocked}</span>
                </div>
              </div>

              <p className="text-[11px] text-slate-400 italic">
                Note: Existing unmatched publications have been set to "Needs Review" status and will not be displayed on your public page or count towards public research metrics. You can edit their authors or verify them manually.
              </p>

              <div className="flex justify-end border-t pt-3">
                <Button 
                  onClick={() => setAuditResult(null)}
                  className="h-9 text-xs bg-[#2563eb] text-white hover:bg-blue-600 border-none font-bold"
                >
                  Close Results
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

    </div>
  );
}
