import React, { useState, useRef } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { 
  Upload, 
  Check, 
  Edit, 
  X, 
  Info, 
  ArrowRight,
  AlertCircle
} from "lucide-react";
import { toast } from "sonner";
import { useScholarData } from "@/context/ScholarDataContext";
import { 
  verifyAuthorOwnership
} from "@/lib/authorOwnership";

interface AdminPublicationsImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  pubs: any[];
  setPubs: React.Dispatch<React.SetStateAction<any[]>>;
  onGoToCitationSync: () => void;
}

// Zero-dependency robust CSV parser
function parseCSV(text: string): string[][] {
  const result: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const nextChar = text[i + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        cell += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      row.push(cell.trim());
      cell = "";
    } else if ((char === '\r' || char === '\n') && !inQuotes) {
      if (char === '\r' && nextChar === '\n') {
        i++;
      }
      row.push(cell.trim());
      if (row.length > 0 && row.some(c => c !== "")) {
        result.push(row);
      }
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }
  if (cell || row.length > 0) {
    row.push(cell.trim());
    result.push(row);
  }
  return result;
}

// Title similarity helper for duplicate matching
const getSimilarity = (t1: string, t2: string) => {
  const clean = (t: string) => 
    t.toLowerCase()
      .replace(/[^a-z0-9\s]/g, "")
      .split(/\s+/)
      .filter(w => w.length > 2);
  const w1 = new Set(clean(t1));
  const w2 = new Set(clean(t2));
  let intersect = 0;
  for (const w of w1) {
    if (w2.has(w)) intersect++;
  }
  return Math.max(w1.size, w2.size) === 0 ? 0 : intersect / Math.max(w1.size, w2.size);
};

export function AdminPublicationsImportModal({
  isOpen,
  onClose,
  pubs,
  setPubs,
  onGoToCitationSync
}: AdminPublicationsImportModalProps) {
  const { scholarProfile } = useScholarData();
  const [step, setStep] = useState<"select" | "upload" | "review" | "success">("select");
  const [option, setOption] = useState<"scholar" | "scopus" | "doi" | "bibtex" | null>(null);
  
  // DOI Paste State
  const [doiText, setDoiText] = useState("");

  // Parsing & Review States
  const [parsedRecords, setParsedRecords] = useState<any[]>([]);
  const [editingRecord, setEditingRecord] = useState<any | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Success / Error Tracking
  const [importedCount, setImportedCount] = useState(0);
  const [mergedCount, setMergedCount] = useState(0);
  const [ignoredCount, setIgnoredCount] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Return helper to select tab
  const handleSelectOption = (opt: "scholar" | "scopus" | "doi" | "bibtex") => {
    setOption(opt);
    setErrorMessage(null);
    if (opt === "scholar") {
      setStep("upload");
    } else {
      setStep("upload"); // Will show placeholder UI
    }
  };

  // CSV Header Mapper
  const mapHeaders = (headers: string[], opt: string) => {
    const indexes: Record<string, number> = {};
    headers.forEach((h, index) => {
      const cleaned = h.toLowerCase().trim().replace(/['"]/g, "");
      if (opt === "scholar") {
        if (cleaned === "title") indexes.title = index;
        else if (cleaned === "author" || cleaned === "authors") indexes.authors = index;
        else if (cleaned === "publication" || cleaned === "journal" || cleaned === "source") indexes.journal = index;
        else if (cleaned === "year") indexes.year = index;
        else if (cleaned === "volume") indexes.volume = index;
        else if (cleaned === "number" || cleaned === "issue") indexes.issue = index;
        else if (cleaned === "pages") indexes.pages = index;
        else if (cleaned === "publisher") indexes.publisher = index;
      } else {
        // Scopus Mapping (Rule B/C)
        if (cleaned === "title") indexes.title = index;
        else if (cleaned === "authors") indexes.authors = index;
        else if (cleaned === "author full names") indexes.authorFullNames = index;
        else if (cleaned === "author(s) id") indexes.authorIds = index;
        else if (cleaned === "year") indexes.year = index;
        else if (cleaned === "source title") indexes.journal = index;
        else if (cleaned === "volume") indexes.volume = index;
        else if (cleaned === "issue") indexes.issue = index;
        else if (cleaned === "art. no.") indexes.articleNumber = index;
        else if (cleaned === "page start") indexes.pageStart = index;
        else if (cleaned === "page end") indexes.pageEnd = index;
        else if (cleaned === "page count") indexes.pageCount = index;
        else if (cleaned === "cited by") indexes.citedBy = index;
        else if (cleaned === "doi") indexes.doi = index;
        else if (cleaned === "link") indexes.scopusLink = index;
        else if (cleaned === "document type") indexes.publicationType = index;
        else if (cleaned === "publication stage") indexes.publicationStage = index;
        else if (cleaned === "open access") indexes.openAccessStatus = index;
        else if (cleaned === "source") indexes.sourceDatabase = index;
        else if (cleaned === "eid") indexes.scopusEid = index;
      }
    });
    return indexes;
  };

  // Duplicate matching logic
  const detectMatch = (title: string, doi?: string) => {
    if (!title) {
      return { status: "Needs Review", matchedPubId: null };
    }

    // 1. DOI match means Exact Duplicate
    if (doi) {
      const cleanDoi = doi.toLowerCase().trim();
      const doiMatch = pubs.find(p => p.doi && p.doi.toLowerCase().trim() === cleanDoi);
      if (doiMatch) {
        return { status: "Exact Duplicate", matchedPubId: doiMatch.id };
      }
    }

    // 2. Exact title match after normalization means Exact Duplicate
    const normalizeText = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, "").trim();
    const normalizedTitle = normalizeText(title);
    const titleMatch = pubs.find(p => p.title && normalizeText(p.title) === normalizedTitle);
    if (titleMatch) {
      return { status: "Exact Duplicate", matchedPubId: titleMatch.id };
    }

    // 3. High title similarity means Possible Duplicate
    let bestMatch: any = null;
    let maxSim = 0;

    for (const p of pubs) {
      const sim = getSimilarity(title, p.title);
      if (sim > maxSim) {
        maxSim = sim;
        bestMatch = p;
      }
    }

    if (maxSim > 0.7) {
      return { status: "Possible Duplicate", matchedPubId: bestMatch.id };
    }

    // 4. No strong match means New Publication
    return { status: "New Publication", matchedPubId: null };
  };

  // CSV File Handler
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.endsWith(".csv")) {
      toast.error("Please upload a valid CSV file (.csv).");
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      if (!text) {
        toast.error("Failed to read file.");
        return;
      }

      try {
        const rows = parseCSV(text);
        if (rows.length < 2) {
          toast.error("CSV file is empty or missing data rows.");
          return;
        }

        const headers = rows[0];
        const mappings = mapHeaders(headers, option || "scholar");

        const records = rows.slice(1).map((row, idx) => {
          const getValue = (key: string) => {
            const idx = mappings[key];
            return idx !== undefined && idx < row.length ? row[idx].replace(/^"|"$/g, "").trim() : "";
          };

          const title = getValue("title");
          const authors = getValue("authors");
          const journal = getValue("journal");
          const yearStr = getValue("year");
          const volume = getValue("volume");
          const issue = getValue("issue");
          const pages = getValue("pages");

          let year = yearStr ? Number(yearStr) : undefined;
          if (isNaN(year as any)) year = undefined;

          let recordExtra: any = {};
          let doi = "";

          if (option === "scholar") {
            const publisher = getValue("publisher");
            recordExtra = { publisher };
          } else {
            // Scopus CSV
            doi = getValue("doi");
            const authorFullNames = getValue("authorFullNames");
            const authorIds = getValue("authorIds");
            const articleNumber = getValue("articleNumber");
            const pageStart = getValue("pageStart");
            const pageEnd = getValue("pageEnd");
            const pageCount = getValue("pageCount");
            const citedByStr = getValue("citedBy");
            const scopusLink = getValue("scopusLink");
            const publicationType = getValue("publicationType");
            const publicationStage = getValue("publicationStage");
            const openAccessStatus = getValue("openAccessStatus");
            const sourceDatabase = getValue("sourceDatabase");
            const scopusEid = getValue("scopusEid");
            const sourceTitle = getValue("journal");

            const scopusCitations = citedByStr ? Number(citedByStr) : 0;

            // Pages string for Scopus (Page start - Page end or article number)
            let scopusPages = "";
            if (pageStart && pageEnd) {
              scopusPages = `${pageStart}-${pageEnd}`;
            } else if (pageStart) {
              scopusPages = pageStart;
            }

            recordExtra = {
              doi,
              authorFullNames,
              authorIds,
              articleNumber,
              pageStart,
              pageEnd,
              pageCount: pageCount ? Number(pageCount) : undefined,
              scopusCitations: isNaN(scopusCitations) ? 0 : scopusCitations,
              scopusLink,
              publicationType,
              publicationStage,
              openAccessStatus,
              sourceDatabase,
              scopusEid,
              pages: scopusPages || pages,
              sourceTitle: sourceTitle || journal
            };
          }

          const match = detectMatch(title, doi || recordExtra.doi);

          const ownershipCheck = verifyAuthorOwnership({
            title: title || "",
            authors: authors || "",
            journal: journal || "",
            ...recordExtra
          }, scholarProfile);

          return {
            id: `row-${idx}-${Date.now()}-${Math.random()}`,
            title: title || "",
            authors: authors || "",
            journal: journal || "",
            year: year,
            volume: volume || "",
            issue: issue || "",
            pages: recordExtra.pages || pages || "",
            status: match.status,
            matchedPubId: match.matchedPubId,
            ignored: false,
            imported: false,
            merged: false,
            originalStatus: match.status,
            sourceImportedFrom: option === "scopus" ? "Scopus CSV" : "Google Scholar CSV",
            authorOwnershipStatus: ownershipCheck.status.toLowerCase(),
            authorOwnershipConfidence: ownershipCheck.confidence,
            authorOwnershipMatchedAuthor: ownershipCheck.matchedAuthor || "",
            ...recordExtra
          };
        });

        setParsedRecords(records);
        setImportedCount(0);
        setMergedCount(0);
        setIgnoredCount(0);
        setErrorMessage(null);
        setStep("review");
        toast.success(`Successfully parsed ${records.length} records.`);
      } catch (err) {
        toast.error("An error occurred while parsing the CSV file.");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  // Row actions
  const handleImportRow = (record: any) => {
    if (record.authorOwnershipStatus === "blocked") {
      toast.error("This publication is blocked because your author name was not matched.");
      return;
    }

    const today = new Date().toISOString().split("T")[0];
    const generatedId = Date.now() + Math.floor(Math.random() * 100000);
    const newPub: any = {
      id: generatedId,
      title: record.title,
      authors: record.authors || "Unknown Authors",
      journal: record.journal || "",
      year: record.year || new Date().getFullYear(),
      volume: record.volume || "",
      issue: record.issue || "",
      pages: record.pages || "",
      publisher: record.publisher || "",
      status: "Published",
      showOnHomepage: true,
      sourceImportedFrom: record.sourceImportedFrom || (option === "scopus" ? "Scopus CSV" : "Google Scholar CSV"),
      importedAt: today,
      updatedAt: today,
      abstract: "",
      doi: record.doi || "",
      featured: false,
      authorOwnershipStatus: record.authorOwnershipStatus || "verified",
      authorOwnershipConfidence: record.authorOwnershipConfidence || 100,
      authorOwnershipMatchedAuthor: record.authorOwnershipMatchedAuthor || "",
      authorOwnershipVerifiedAt: new Date().toISOString()
    };

    if (newPub.sourceImportedFrom === "Google Scholar CSV") {
      newPub.sourceDatabase = "Google Scholar";
    } else {
      newPub.citations = 0;
    }

    if (newPub.sourceImportedFrom === "Scopus CSV") {
      newPub.authorFullNames = record.authorFullNames || "";
      newPub.authorIds = record.authorIds || "";
      newPub.articleNumber = record.articleNumber || "";
      newPub.pageStart = record.pageStart || "";
      newPub.pageEnd = record.pageEnd || "";
      newPub.pageCount = record.pageCount;
      newPub.scopusCitations = record.scopusCitations || 0;
      newPub.scopusLink = record.scopusLink || "";
      newPub.publicationType = record.publicationType || "";
      newPub.publicationStage = record.publicationStage || "";
      newPub.openAccessStatus = record.openAccessStatus || "";
      newPub.sourceDatabase = record.sourceDatabase || "";
      newPub.scopusEid = record.scopusEid || "";
      newPub.sourceTitle = record.sourceTitle || record.journal || "";

      if (record.scopusCitations !== undefined) {
        newPub.citationSource = "Scopus";
        newPub.lastScopusCitationUpdatedAt = today;
        newPub.citationSnapshots = [
          { source: "Scopus", citationCount: record.scopusCitations, snapshotDate: today }
        ];
      }
    }

    setPubs(prev => [newPub, ...prev]);
    setParsedRecords(prev => prev.map(r => r.id === record.id ? { 
      ...r, 
      imported: true, 
      status: "Imported",
      generatedPubId: generatedId
    } : r));
    setImportedCount(prev => prev + 1);
    setErrorMessage(null);
    toast.success("Publication imported successfully.");
  };

  const handleMergeRow = (record: any) => {
    if (!record.matchedPubId) return;

    let matchedPub = pubs.find(p => p.id === record.matchedPubId);
    if (!matchedPub) return;

    const originalCopy = { ...matchedPub };
    const merged = { ...matchedPub };
    const today = new Date().toISOString().split("T")[0];

    // Allowed Scopus merge fields (Rule F)
    const fieldsToFill = [
      "volume", "issue", "pages", "articleNumber", "publicationType", 
      "publicationStage", "openAccessStatus", "scopusEid", "scopusLink", "sourceDatabase"
    ];

    fieldsToFill.forEach(field => {
      if (!merged[field] && record[field]) {
        merged[field] = record[field];
      }
    });

    // Handle DOI missing
    if (!merged.doi && record.doi) {
      merged.doi = record.doi;
    }

    // Handle Scopus Citations
    if (record.sourceImportedFrom === "Scopus CSV" && record.scopusCitations !== undefined) {
      merged.scopusCitations = record.scopusCitations;
      merged.lastScopusCitationUpdatedAt = today;

      const existingSnapshots = merged.citationSnapshots || [];
      const hasTodayScopus = existingSnapshots.some(
        (s: any) => s.source === "Scopus" && s.snapshotDate === today
      );
      if (!hasTodayScopus) {
        merged.citationSnapshots = [
          ...existingSnapshots,
          { source: "Scopus", citationCount: record.scopusCitations, snapshotDate: today }
        ];
      } else {
        merged.citationSnapshots = existingSnapshots.map((s: any) => 
          s.source === "Scopus" && s.snapshotDate === today 
            ? { ...s, citationCount: record.scopusCitations }
            : s
        );
      }
      merged.citationSource = "Scopus";
    }

    // Google Scholar CSV Merge
    if (record.sourceImportedFrom === "Google Scholar CSV") {
      const gsFields = ["title", "authors", "journal", "year", "volume", "issue", "pages", "publisher"];
      gsFields.forEach(field => {
        const key = field === "journal" ? "journal" : field;
        const currentVal = merged[key];
        const isCurrentEmpty = currentVal === undefined || currentVal === null || String(currentVal).trim() === "";
        if (isCurrentEmpty && record[field]) {
          merged[key] = record[field];
        }
      });
    }

    merged.updatedAt = today;

    setPubs(prev => prev.map(p => p.id === record.matchedPubId ? merged : p));
    setParsedRecords(prev => prev.map(r => r.id === record.id ? { 
      ...r, 
      merged: true, 
      status: "Merged",
      originalPubCopy: originalCopy
    } : r));
    setMergedCount(prev => prev + 1);
    setErrorMessage(null);
    toast.success("Publication records merged successfully.");
  };

  const handleIgnoreRow = (id: string) => {
    setParsedRecords(prev => prev.map(r => r.id === id ? { ...r, ignored: true } : r));
    setIgnoredCount(prev => prev + 1);
    toast.info("Record marked as ignored.");
  };

  const handleUndoRowAction = (record: any) => {
    if (record.imported && record.generatedPubId) {
      setPubs(prev => prev.filter(p => p.id !== record.generatedPubId));
      setParsedRecords(prev => prev.map(r => r.id === record.id ? {
        ...r,
        imported: false,
        status: r.originalStatus,
        generatedPubId: undefined
      } : r));
      setImportedCount(prev => Math.max(0, prev - 1));
      toast.info("Import reverted.");
    } else if (record.merged && record.matchedPubId && record.originalPubCopy) {
      setPubs(prev => prev.map(p => p.id === record.matchedPubId ? record.originalPubCopy : p));
      setParsedRecords(prev => prev.map(r => r.id === record.id ? {
        ...r,
        merged: false,
        status: r.originalStatus,
        originalPubCopy: undefined
      } : r));
      setMergedCount(prev => Math.max(0, prev - 1));
      toast.info("Merge reverted.");
    } else if (record.ignored) {
      setParsedRecords(prev => prev.map(r => r.id === record.id ? { ...r, ignored: false } : r));
      setIgnoredCount(prev => Math.max(0, prev - 1));
      toast.info("Ignored state reverted.");
    }
  };

  // Batch actions
  const handleImportAllNew = () => {
    const newRecords = parsedRecords.filter(r => r.status === "New Publication" && r.authorOwnershipStatus === "verified" && !r.ignored && !r.imported && r.title);
    if (newRecords.length === 0) {
      toast.info("No verified new publications to import.");
      return;
    }

    const today = new Date().toISOString().split("T")[0];
    const newPubs = newRecords.map((record, index) => {
      const generatedId = Date.now() + Math.floor(Math.random() * 100000) + index;
      const pub: any = {
        id: generatedId,
        title: record.title,
        authors: record.authors || "Unknown Authors",
        journal: record.journal || "",
        year: record.year || new Date().getFullYear(),
        volume: record.volume || "",
        issue: record.issue || "",
        pages: record.pages || "",
        publisher: record.publisher || "",
        status: "Published",
        showOnHomepage: true,
        sourceImportedFrom: record.sourceImportedFrom || (option === "scopus" ? "Scopus CSV" : "Google Scholar CSV"),
        importedAt: today,
        updatedAt: today,
        abstract: "",
        doi: record.doi || "",
        featured: false,
        authorOwnershipStatus: record.authorOwnershipStatus || "verified",
        authorOwnershipConfidence: record.authorOwnershipConfidence || 100,
        authorOwnershipMatchedAuthor: record.authorOwnershipMatchedAuthor || "",
        authorOwnershipVerifiedAt: new Date().toISOString()
      };

      if (pub.sourceImportedFrom === "Google Scholar CSV") {
        pub.sourceDatabase = "Google Scholar";
      } else {
        pub.citations = 0;
      }

      if (pub.sourceImportedFrom === "Scopus CSV") {
        pub.authorFullNames = record.authorFullNames || "";
        pub.authorIds = record.authorIds || "";
        pub.articleNumber = record.articleNumber || "";
        pub.pageStart = record.pageStart || "";
        pub.pageEnd = record.pageEnd || "";
        pub.pageCount = record.pageCount;
        pub.scopusCitations = record.scopusCitations || 0;
        pub.scopusLink = record.scopusLink || "";
        pub.publicationType = record.publicationType || "";
        pub.publicationStage = record.publicationStage || "";
        pub.openAccessStatus = record.openAccessStatus || "";
        pub.sourceDatabase = record.sourceDatabase || "";
        pub.scopusEid = record.scopusEid || "";
        pub.sourceTitle = record.sourceTitle || record.journal || "";

        if (record.scopusCitations !== undefined) {
          pub.citationSource = "Scopus";
          pub.lastScopusCitationUpdatedAt = today;
          pub.citationSnapshots = [
            { source: "Scopus", citationCount: record.scopusCitations, snapshotDate: today }
          ];
        }
      }
      return pub;
    });

    setPubs(prev => [...newPubs, ...prev]);

    setParsedRecords(prev => prev.map(r => {
      const match = newRecords.find(nr => nr.id === r.id);
      if (match) {
        const correspondingPub = newPubs.find(np => np.title === r.title);
        return {
          ...r,
          imported: true,
          status: "Imported",
          generatedPubId: correspondingPub?.id
        };
      }
      return r;
    }));

    setImportedCount(prev => prev + newPubs.length);
    setErrorMessage(null);
    toast.success(`Imported ${newPubs.length} new publications.`);
  };

  const handleIgnoreAllDuplicates = () => {
    let count = 0;
    setParsedRecords(prev => prev.map(r => {
      if (r.status === "Exact Duplicate" && !r.ignored && !r.merged) {
        count++;
        return { ...r, ignored: true };
      }
      return r;
    }));
    setIgnoredCount(prev => prev + count);
    toast.success(`Marked ${count} exact duplicate rows as ignored.`);
  };

  const handleClearImport = () => {
    setParsedRecords([]);
    setImportedCount(0);
    setMergedCount(0);
    setIgnoredCount(0);
    setErrorMessage(null);
    setStep("upload");
  };

  // Edit record
  const handleSaveEdit = (saveAndImport: boolean) => {
    if (!editingRecord) return;

    if (!editingRecord.title.trim()) {
      toast.error("Publication title is required.");
      return;
    }

    // Re-evaluate match status based on updated title
    const match = detectMatch(editingRecord.title);
    const updatedRecord = {
      ...editingRecord,
      status: match.status,
      matchedPubId: match.matchedPubId,
      originalStatus: match.status
    };

    if (saveAndImport) {
      const today = new Date().toISOString().split("T")[0];
      const generatedId = Date.now() + Math.floor(Math.random() * 100000);
      const newPub = {
        id: generatedId,
        title: updatedRecord.title,
        authors: updatedRecord.authors || "Unknown Authors",
        journal: updatedRecord.journal || "Google Scholar CSV Import",
        year: updatedRecord.year || new Date().getFullYear(),
        volume: updatedRecord.volume || "",
        issue: updatedRecord.issue || "",
        pages: updatedRecord.pages || "",
        publisher: updatedRecord.publisher || "",
        status: "Published",
        showOnHomepage: true,
        sourceImportedFrom: "Google Scholar CSV",
        importedAt: today,
        abstract: "",
        doi: updatedRecord.doi || "",
        citations: 0,
        featured: false
      };

      setPubs(prev => [newPub, ...prev]);
      setParsedRecords(prev => prev.map(r => r.id === updatedRecord.id ? {
        ...updatedRecord,
        imported: true,
        status: "Imported",
        generatedPubId: generatedId
      } : r));
      setImportedCount(prev => prev + 1);
      setErrorMessage(null);
      toast.success("Publication saved and imported successfully.");
    } else {
      setParsedRecords(prev => prev.map(r => r.id === updatedRecord.id ? updatedRecord : r));
      toast.success("Changes saved to list.");
    }

    setEditingRecord(null);
  };

  // Finish Import handler
  const handleFinishImport = () => {
    // Finish Import should not show success unless at least one record was actually saved or merged successfully.
    if (importedCount === 0 && mergedCount === 0) {
      setErrorMessage("No new records were imported or merged. Please import or merge at least one record to complete the import.");
      return;
    }

    setErrorMessage(null);
    setStep("success");
    toast.success("Import batch completed.");
  };

  const handleCloseModal = () => {
    setStep("select");
    setOption(null);
    setDoiText("");
    setParsedRecords([]);
    setEditingRecord(null);
    setImportedCount(0);
    setMergedCount(0);
    setIgnoredCount(0);
    setErrorMessage(null);
    onClose();
  };

  // Summary counts calculations (Rule C)
  const totalParsed = parsedRecords.length;
  const newCount = parsedRecords.filter(r => r.originalStatus === "New Publication" && !r.imported).length;
  const duplicateCount = parsedRecords.filter(r => r.originalStatus === "Exact Duplicate" && !r.merged).length;
  const possibleCount = parsedRecords.filter(r => r.originalStatus === "Possible Duplicate" && !r.merged).length;
  const needsReviewCount = parsedRecords.filter(r => r.originalStatus === "Needs Review" && !r.imported).length;
  const currentIgnored = parsedRecords.filter(r => r.ignored).length;
  const readyToImport = parsedRecords.filter(r => !r.ignored && !r.imported && !r.merged).length;

  const getDialogClassName = () => {
    const base = "flex flex-col p-0 overflow-hidden bg-white rounded-xl shadow-xl border border-slate-200 select-none transition-all duration-300";
    
    if (step === "select") {
      return `${base} w-[92vw] max-w-[720px] max-h-[80vh]`;
    }
    if (step === "upload") {
      return `${base} w-[92vw] max-w-[760px] max-h-[82vh]`;
    }
    if (step === "review") {
      return `${base} w-[94vw] max-w-[1180px] max-h-[88vh]`;
    }
    if (step === "success") {
      return `${base} w-[92vw] max-w-[720px] max-h-[78vh]`;
    }
    return base;
  };

  return (
    <>
      <Dialog open={isOpen} onOpenChange={(open) => { if (!open) handleCloseModal(); }}>
        <DialogContent className={getDialogClassName()}>
          
          {/* FIXED HEADER */}
          {step !== "success" && (
            <div className="p-5 border-b border-slate-100 shrink-0">
              <DialogHeader className="text-left space-y-1">
                <DialogTitle className="text-lg font-bold text-[#0f172a]">Import Publication Records</DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground leading-relaxed">
                  Bulk import publication metadata from Google Scholar, Scopus, DOI lists, or reference files.
                </DialogDescription>
              </DialogHeader>
            </div>
          )}

          {/* SCROLLABLE BODY */}
          <div className={`flex-1 overflow-y-auto ${
            step === "success" 
              ? "p-4 space-y-4" 
              : step === "upload"
                ? "p-4 space-y-3.5"
                : "p-6 space-y-6"
          }`}>
            
            {/* STEP 1: SELECT IMPORT TYPE */}
            {step === "select" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Google Scholar CSV */}
                <div 
                  onClick={() => handleSelectOption("scholar")}
                  className="border border-slate-200/80 hover:border-[#2563eb] rounded-xl p-4 cursor-pointer transition-all hover:bg-slate-50/55 flex flex-col justify-between text-left space-y-2 h-[130px] hover:shadow-sm"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-[14px] text-[#0f172a]">Google Scholar CSV</span>
                      <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-100 text-[10px] font-bold">CSV</Badge>
                    </div>
                    <p className="text-[11px] leading-relaxed text-slate-500 mt-1">
                      Upload the CSV file exported from your Google Scholar profile page.
                    </p>
                  </div>
                  <div className="text-[11px] text-[#2563eb] font-bold flex items-center gap-1.5 self-end">
                    Select <ArrowRight className="h-3 w-3" />
                  </div>
                </div>

                {/* Scopus CSV */}
                <div 
                  onClick={() => handleSelectOption("scopus")}
                  className="border border-slate-200/80 hover:border-[#2563eb] rounded-xl p-4 cursor-pointer transition-all hover:bg-slate-50/55 flex flex-col justify-between text-left space-y-2 h-[130px] hover:shadow-sm"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-[14px] text-[#0f172a]">Scopus CSV</span>
                      <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-100 text-[10px] font-bold">CSV</Badge>
                    </div>
                    <p className="text-[11px] leading-relaxed text-slate-500 mt-1">
                      Upload the CSV file exported from your Scopus author profile.
                    </p>
                  </div>
                  <div className="text-[11px] text-[#2563eb] font-bold flex items-center gap-1.5 self-end">
                    Select <ArrowRight className="h-3 w-3" />
                  </div>
                </div>

                {/* DOI List (Placeholder) */}
                <div 
                  onClick={() => handleSelectOption("doi")}
                  className="border border-slate-200/80 hover:border-[#2563eb] rounded-xl p-4 cursor-pointer transition-all hover:bg-slate-50/55 flex flex-col justify-between text-left space-y-2 h-[130px] hover:shadow-sm"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-[14px] text-[#0f172a]">DOI List</span>
                      <Badge variant="outline" className="text-[10px] font-bold">List</Badge>
                    </div>
                    <p className="text-[11px] leading-relaxed text-slate-500 mt-1">
                      Paste multiple DOIs and fetch metadata automatically where possible.
                    </p>
                  </div>
                  <div className="text-[11px] text-slate-400 font-bold flex items-center gap-1.5 self-end">
                    Placeholder <ArrowRight className="h-3 w-3" />
                  </div>
                </div>

                {/* BibTeX / RIS (Placeholder) */}
                <div 
                  onClick={() => handleSelectOption("bibtex")}
                  className="border border-slate-200/80 hover:border-[#2563eb] rounded-xl p-4 cursor-pointer transition-all hover:bg-slate-50/55 flex flex-col justify-between text-left space-y-2 h-[130px] hover:shadow-sm"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-[14px] text-[#0f172a]">BibTeX / RIS</span>
                      <Badge variant="outline" className="text-[10px] font-bold">Reference</Badge>
                    </div>
                    <p className="text-[11px] leading-relaxed text-slate-500 mt-1">
                      Import publication records from common reference manager file formats.
                    </p>
                  </div>
                  <div className="text-[11px] text-slate-400 font-bold flex items-center gap-1.5 self-end">
                    Placeholder <ArrowRight className="h-3 w-3" />
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: UPLOAD & INSTRUCTIONS */}
            {step === "upload" && (
              <div className="space-y-5 text-left">
                <Button 
                  variant="ghost" 
                  size="sm" 
                  onClick={() => setStep("select")}
                  className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
                >
                  &larr; Back to options
                </Button>

                {/* A. GOOGLE SCHOLAR UPLOAD */}
                {option === "scholar" && (
                  <div className="space-y-3.5">
                    <div>
                      <h4 className="font-extrabold text-slate-800 text-sm">Upload Google Scholar CSV</h4>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Export your publications from Google Scholar and upload the CSV file here.
                      </p>
                    </div>

                    {/* Upload Drop Zone */}
                    <div 
                      onClick={() => fileInputRef.current?.click()}
                      className="border-2 border-dashed border-slate-200 hover:border-[#2563eb] rounded-xl flex flex-col items-center justify-center cursor-pointer transition-all bg-slate-50/30 hover:bg-slate-50 h-[155px] w-full"
                    >
                      <Upload className="h-7 w-7 text-slate-400 mb-1.5" />
                      <span className="text-xs font-bold text-slate-600">Drag & drop your file or click to browse</span>
                      <span className="text-[10px] text-slate-400 mt-0.5">Supports CSV files only</span>
                      <input 
                        ref={fileInputRef}
                        type="file" 
                        accept=".csv"
                        onChange={handleFileUpload}
                        className="hidden" 
                      />
                    </div>

                    {/* Warning disclaimer */}
                    <div className="bg-blue-50/50 border border-[#cfe0ff] rounded-xl p-3 text-[11px] text-[#1d5fd8] leading-relaxed flex gap-2 items-start">
                      <Info className="h-3.5 w-3.5 shrink-0 text-[#1d5fd8] mt-0.5" />
                      <span>
                        Google Scholar CSV imports publication metadata only. Use Citation Sync Centre to update citation counts.
                      </span>
                    </div>

                    {/* Help section */}
                    <div className="border border-slate-200/80 rounded-xl p-3 bg-slate-50/50 text-[11px] text-slate-600 leading-relaxed">
                      <h5 className="font-extrabold text-slate-700 uppercase tracking-wide text-[9px] mb-1.5">How to export from Google Scholar:</h5>
                      <ol className="list-decimal pl-4 space-y-1 text-slate-600">
                        <li>Open your Google Scholar profile.</li>
                        <li>Select publications using checkboxes.</li>
                        <li>Click Export at the top of the table.</li>
                        <li>Choose CSV.</li>
                        <li>Upload the downloaded CSV here.</li>
                      </ol>
                    </div>
                  </div>
                )}

                {/* B. SCOPUS CSV */}
                {option === "scopus" && (
                  <div className="space-y-3.5">
                    <div>
                      <h4 className="font-extrabold text-slate-800 text-sm">Upload Scopus CSV</h4>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Upload the CSV file exported from your Scopus author profile.
                      </p>
                    </div>

                    {/* Upload Drop Zone */}
                    <div 
                      onClick={() => fileInputRef.current?.click()}
                      className="border-2 border-dashed border-slate-200 hover:border-[#2563eb] rounded-xl flex flex-col items-center justify-center cursor-pointer transition-all bg-slate-50/30 hover:bg-slate-50 h-[155px] w-full"
                    >
                      <Upload className="h-7 w-7 text-slate-400 mb-1.5" />
                      <span className="text-xs font-bold text-slate-600">Drag & drop your file or click to browse</span>
                      <span className="text-[10px] text-slate-400 mt-0.5">Supports CSV files only</span>
                      <input 
                        ref={fileInputRef}
                        type="file" 
                        accept=".csv"
                        onChange={handleFileUpload}
                        className="hidden" 
                      />
                    </div>

                    {/* Scopus Info Note */}
                    <div className="bg-blue-50/50 border border-[#cfe0ff] rounded-xl p-3 text-[11px] text-[#1d5fd8] leading-relaxed flex gap-2 items-start">
                      <Info className="h-3.5 w-3.5 shrink-0 text-[#1d5fd8] mt-0.5" />
                      <span>
                        Scopus CSV may include citation count, DOI, EID, source title, document type, publication stage, and open access information.
                      </span>
                    </div>

                    {/* Help section */}
                    <div className="border border-slate-200/80 rounded-xl p-3 bg-slate-50/50 text-[11px] text-slate-600 leading-relaxed">
                      <h5 className="font-extrabold text-slate-700 uppercase tracking-wide text-[9px] mb-1.5">How to export from Scopus:</h5>
                      <ol className="list-decimal pl-4 space-y-1 text-slate-600">
                        <li>Open your Scopus author profile.</li>
                        <li>Click Export all or select documents.</li>
                        <li>Choose CSV.</li>
                        <li>Include citation information, bibliographic information, DOI, document type, and source details where available.</li>
                        <li>Upload the downloaded CSV here.</li>
                      </ol>
                    </div>
                  </div>
                )}

                {/* C. DOI LIST (Placeholder) */}
                {option === "doi" && (
                  <div className="space-y-4">
                    <div>
                      <h4 className="font-extrabold text-slate-800 text-sm">Paste DOI List</h4>
                      <p className="text-xs text-muted-foreground mt-0.5">DOI batch import will be connected in a future update.</p>
                    </div>
                    <Textarea 
                      value={doiText}
                      onChange={(e) => setDoiText(e.target.value)}
                      placeholder="Enter one DOI per line (e.g. 10.1016/j.jbusres.2023.113524)"
                      rows={6}
                      className="text-xs font-mono"
                    />
                    <div className="flex gap-2 justify-end">
                      <Button disabled className="bg-slate-100 text-slate-400 border-none text-xs font-bold px-4 h-9">
                        Fetch DOIs (Placeholder)
                      </Button>
                    </div>
                  </div>
                )}

                {/* D. BIBTEX / RIS (Placeholder) */}
                {option === "bibtex" && (
                  <div className="space-y-4">
                    <div>
                      <h4 className="font-extrabold text-slate-800 text-sm">Upload BibTeX or RIS file</h4>
                      <p className="text-xs text-muted-foreground mt-0.5">BibTeX and RIS import will be added in a future update.</p>
                    </div>
                    <div className="border border-slate-200/80 rounded-xl p-8 bg-slate-50/30 text-center text-xs text-muted-foreground">
                      BibTeX and RIS import will be added in a future update.
                    </div>
                  </div>
                )}
              </div>
            )}

            {step === "review" && (
              <div className="space-y-4 text-left">
                
                <div className="bg-[#f8fafc] border border-blue-100 rounded-xl p-3.5 text-xs text-slate-600 flex gap-2 items-center leading-relaxed">
                  <Info className="h-4 w-4 shrink-0 text-[#2563eb]" />
                  <span>
                    Scholarivo verifies that your name appears in the author list before allowing a publication to be added.
                  </span>
                </div>
                
                {/* Error Banner inside Modal (Rule G) */}
                {errorMessage && (
                  <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-[11px] text-red-700 flex gap-2 items-center">
                    <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                {/* SUMMARY ROW COUNTS (Rule C) */}
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                  <div className="bg-slate-50 border border-slate-200/50 rounded-lg p-2.5 text-center">
                    <span className="text-[10px] text-slate-500 uppercase font-extrabold block">Parsed</span>
                    <span className="text-base font-black text-slate-800 block mt-0.5">{totalParsed}</span>
                  </div>
                  <div className="bg-green-50 border border-green-200/40 rounded-lg p-2.5 text-center">
                    <span className="text-[10px] text-green-600 uppercase font-extrabold block">New</span>
                    <span className="text-base font-black text-green-700 block mt-0.5">{newCount}</span>
                  </div>
                  <div className="bg-red-50 border border-red-200/40 rounded-lg p-2.5 text-center">
                    <span className="text-[10px] text-red-600 uppercase font-extrabold block">Duplicates</span>
                    <span className="text-base font-black text-red-700 block mt-0.5">{duplicateCount}</span>
                  </div>
                  <div className="bg-amber-50 border border-amber-200/40 rounded-lg p-2.5 text-center">
                    <span className="text-[10px] text-amber-600 uppercase font-extrabold block">Possible</span>
                    <span className="text-base font-black text-amber-700 block mt-0.5">{possibleCount}</span>
                  </div>
                  <div className="bg-slate-50 border border-slate-200/50 rounded-lg p-2.5 text-center">
                    <span className="text-[10px] text-slate-500 uppercase font-extrabold block">Review</span>
                    <span className="text-base font-black text-slate-800 block mt-0.5">{needsReviewCount}</span>
                  </div>
                  <div className="bg-slate-50 border border-slate-200/50 rounded-lg p-2.5 text-center">
                    <span className="text-[10px] text-slate-500 uppercase font-extrabold block">Ignored</span>
                    <span className="text-base font-black text-slate-800 block mt-0.5">{currentIgnored}</span>
                  </div>
                  <div className="bg-blue-50 border border-blue-200/40 rounded-lg p-2.5 text-center col-span-2 sm:col-span-1">
                    <span className="text-[10px] text-blue-600 uppercase font-extrabold block">Remaining</span>
                    <span className="text-base font-black text-blue-700 block mt-0.5">{readyToImport}</span>
                  </div>
                </div>

                {/* Batch Actions row */}
                <div className="flex flex-wrap gap-2 justify-between items-center">
                  <span className="text-[11px] text-slate-500">
                    Verify matching confidences below. Click row level actions to import individually, or use batch tools:
                  </span>
                  <div className="flex gap-2">
                    <Button 
                      onClick={handleImportAllNew}
                      size="sm"
                      className="bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold px-3 h-8 gap-1.5 border-none"
                    >
                      <Check className="h-3.5 w-3.5" /> Import All Ownership-Verified Records
                    </Button>
                    <Button 
                      onClick={handleIgnoreAllDuplicates}
                      variant="outline"
                      size="sm"
                      className="text-slate-700 text-[11px] font-bold border-slate-200 px-3 h-8 gap-1.5"
                    >
                      <X className="h-3.5 w-3.5 text-red-500" /> Ignore All Duplicates
                    </Button>
                    <Button 
                      onClick={handleClearImport}
                      variant="ghost"
                      size="sm"
                      className="text-slate-500 hover:text-slate-800 text-[11px] font-bold px-2 h-8"
                    >
                      Clear Import
                    </Button>
                  </div>
                </div>

                {/* Records Review Table Wrapper (Rule A) */}
                <div className="border border-slate-200 rounded-xl overflow-x-auto overflow-y-auto max-h-[48vh] relative">
                  <table className="w-full text-left text-xs border-collapse min-w-[1100px] table-fixed">
                    <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200">
                      <tr className="text-slate-600 font-bold">
                        <th className="py-2.5 px-3 w-[20%]">Title</th>
                        <th className="py-2.5 px-3 w-[14%]">Authors</th>
                        <th className="py-2.5 px-3 w-[14%]">Source title</th>
                        <th className="py-2.5 px-3 w-[6%]">Year</th>
                        <th className="py-2.5 px-3 w-[10%]">Document Type</th>
                        <th className="py-2.5 px-3 w-[8%]">Cited by</th>
                        <th className="py-2.5 px-3 w-[10%]">DOI</th>
                        <th className="py-2.5 px-3 w-[10%]">EID</th>
                        <th className="py-2.5 px-3 w-[12%]">Ownership Check</th>
                        <th className="py-2.5 px-3 w-[10%]">Match Status</th>
                        <th className="py-2.5 px-3 w-[10%] text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {parsedRecords.map((record) => {
                        // Disable controls flag
                        const isActionDisabled = record.ignored || record.imported || record.merged;

                        return (
                          <tr 
                            key={record.id} 
                            className={`border-b border-slate-100 last:border-0 hover:bg-slate-50/50 transition-colors ${
                              record.ignored ? "opacity-45 bg-slate-50" : ""
                            } ${record.imported || record.merged ? "bg-green-50/20" : ""}`}
                          >
                            {/* Title (wrapped to 2 lines max) */}
                            <td className="py-3 px-3">
                              <span 
                                className="font-extrabold text-slate-800 block line-clamp-2 leading-relaxed" 
                                title={record.title}
                              >
                                {record.title || <span className="text-red-500 font-normal italic">No Title (Needs Review)</span>}
                              </span>
                            </td>

                            {/* Authors (truncated with native title tooltip) */}
                            <td className="py-3 px-3">
                              <span 
                                className="text-slate-500 block truncate" 
                                title={record.authors}
                              >
                                {record.authors || <span className="text-slate-300 italic">None</span>}
                              </span>
                            </td>

                            {/* Journal/Source */}
                            <td className="py-3 px-3">
                              <span 
                                className="text-slate-500 block truncate" 
                                title={record.journal}
                              >
                                {record.journal || <span className="text-slate-300 italic">None</span>}
                              </span>
                            </td>

                            {/* Year */}
                            <td className="py-3 px-3 font-semibold text-slate-600">
                              {record.year || "N/A"}
                            </td>

                            {/* Document Type */}
                            <td className="py-3 px-3 text-slate-500 truncate" title={record.publicationType || record.type || "N/A"}>
                              {record.publicationType || record.type || "N/A"}
                            </td>

                            {/* Cited by / Scopus citations */}
                            <td className="py-3 px-3 font-semibold text-slate-600">
                              {record.scopusCitations !== undefined ? `${record.scopusCitations} (Scopus)` : (record.citations || "0")}
                            </td>

                            {/* DOI */}
                            <td className="py-3 px-3 font-mono text-slate-500 truncate" title={record.doi || "N/A"}>
                              {record.doi || "N/A"}
                            </td>

                            {/* EID */}
                            <td className="py-3 px-3 font-mono text-slate-500 truncate" title={record.scopusEid || "N/A"}>
                              {record.scopusEid || "N/A"}
                            </td>

                            {/* Ownership Check status */}
                             <td className="py-3 px-3">
                               {(() => {
                                 const status = record.authorOwnershipStatus || "blocked";
                                 if (status === "verified") {
                                   return (
                                     <Badge variant="outline" className="bg-green-50/70 text-green-700 border-green-200 text-[9px] uppercase tracking-wide font-black">
                                       Verified
                                     </Badge>
                                   );
                                 } else if (status === "needs_review") {
                                   return (
                                     <Badge variant="outline" className="bg-amber-50/70 text-amber-700 border-amber-200 text-[9px] uppercase tracking-wide font-black">
                                       Needs Review
                                     </Badge>
                                   );
                                 } else {
                                   return (
                                     <Badge variant="outline" className="bg-red-50/70 text-red-700 border-red-200 text-[9px] uppercase tracking-wide font-black">
                                       Blocked
                                     </Badge>
                                   );
                                 }
                               })()}
                             </td>

                            {/* Match Status */}
                            <td className="py-3 px-3">
                              {record.ignored ? (
                                <Badge variant="outline" className="bg-slate-100 text-slate-500 border-slate-200 text-[9px] uppercase tracking-wide font-black">Ignored</Badge>
                              ) : record.imported ? (
                                <Badge variant="outline" className="bg-green-100 text-green-700 border-green-200 text-[9px] uppercase tracking-wide font-black">Imported</Badge>
                              ) : record.merged ? (
                                <Badge variant="outline" className="bg-blue-100 text-blue-700 border-blue-200 text-[9px] uppercase tracking-wide font-black">Merged</Badge>
                              ) : (
                                <Badge 
                                  variant="outline" 
                                  className={`text-[9px] uppercase tracking-wide font-black ${
                                    record.status === "Exact Duplicate" ? "bg-red-50 text-red-700 border-red-100" :
                                    record.status === "Possible Duplicate" ? "bg-amber-50 text-amber-700 border-amber-100" :
                                    record.status === "Needs Review" ? "bg-slate-100 text-slate-600 border-slate-200" :
                                    "bg-green-50 text-green-700 border-green-100"
                                  }`}
                                >
                                  {record.status}
                                </Badge>
                              )}
                            </td>

                            {/* Row Action Buttons (compact & visible) */}
                            <td className="py-3 px-3 text-right space-x-1 whitespace-nowrap">
                              {isActionDisabled ? (
                                <Button 
                                  size="sm" 
                                  variant="ghost"
                                  onClick={() => handleUndoRowAction(record)}
                                  className="h-7 px-2.5 text-[10px] font-extrabold text-blue-600 hover:text-blue-800 hover:bg-blue-50"
                                >
                                  Undo
                                </Button>
                              ) : (
                                <>
                                  {/* Merge/Import Row Action */}
                                  {record.authorOwnershipStatus === "blocked" ? (
                                    <Badge className="bg-red-50 text-red-700 border border-red-200 text-[10px] font-bold py-1 px-2 hover:bg-red-50 cursor-not-allowed select-none">
                                      Author not matched
                                    </Badge>
                                  ) : record.status === "Exact Duplicate" || record.status === "Possible Duplicate" ? (
                                    <Button 
                                      size="sm" 
                                      onClick={() => handleMergeRow(record)}
                                      className="bg-blue-600 hover:bg-blue-700 text-white font-bold h-7 px-2 text-[10px] border-none"
                                      title="Merge missing fields into existing record"
                                    >
                                      Merge
                                    </Button>
                                  ) : (
                                    <Button 
                                      size="sm" 
                                      disabled={record.status === "Needs Review"}
                                      onClick={() => handleImportRow(record)}
                                      className="bg-green-600 hover:bg-green-700 text-white font-bold h-7 px-2 text-[10px] border-none"
                                      title="Import as new publication"
                                    >
                                      Import
                                    </Button>
                                  )}

                                  {/* Edit Row Action */}
                                  <Button 
                                    size="sm" 
                                    variant="outline"
                                    onClick={() => setEditingRecord(record)}
                                    className="border-slate-200 text-slate-700 font-bold h-7 px-2 text-[10px]"
                                    title="Edit metadata values"
                                  >
                                    <Edit className="h-3.5 w-3.5 shrink-0" />
                                  </Button>

                                  {/* Ignore Row Action */}
                                  <Button 
                                    size="sm" 
                                    variant="ghost"
                                    onClick={() => handleIgnoreRow(record.id)}
                                    className="text-red-500 hover:text-red-700 hover:bg-red-50 font-bold h-7 px-2 text-[10px]"
                                    title="Ignore record"
                                  >
                                    Ignore
                                  </Button>
                                </>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* STEP 4: SUCCESS NOTE & REDIRECT */}
            {step === "success" && (
              <div className="text-center py-6 space-y-4">
                <div className="w-12 h-12 bg-green-50 text-green-600 rounded-full flex items-center justify-center mx-auto border border-green-200 shadow-sm">
                  <Check className="h-6 w-6" />
                </div>
                <div className="space-y-1">
                  <h4 className="font-black text-slate-800 text-base">Import completed successfully</h4>
                </div>

                {/* Final counts block summary */}
                <div className="bg-slate-50 border border-slate-200/60 rounded-xl p-3 text-xs text-slate-700 space-y-2 text-left">
                  <div className="flex justify-between items-center">
                    <span>New records imported:</span>
                    <span className="font-bold text-green-700">{importedCount}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span>Existing records merged:</span>
                    <span className="font-bold text-blue-700">{mergedCount}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span>Duplicates ignored:</span>
                    <span className="font-bold text-slate-700">{ignoredCount}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span>Records needing review:</span>
                    <span className="font-bold text-slate-700">{needsReviewCount}</span>
                  </div>
                </div>

                {/* Disclaimer note */}
                <div className="bg-blue-50/50 border border-[#cfe0ff] rounded-xl p-3 text-[11px] text-[#1d5fd8] leading-relaxed flex gap-2 items-start text-left">
                  <Info className="h-3.5 w-3.5 shrink-0 text-[#1d5fd8] mt-0.5" />
                  <span>
                    {option === "scopus" ? (
                      "Scopus citation counts were imported where available."
                    ) : (
                      "Google Scholar CSV does not include citation counts. Use Citation Sync Centre to update citation counts."
                    )}
                  </span>
                </div>
              </div>
            )}

          </div>

          {/* STICKY FOOTER (Rule A) */}
          <div className={`${step === "success" ? "p-3 px-4" : "p-4 px-6"} border-t border-slate-100 bg-slate-50/50 flex justify-between items-center shrink-0`}>
            {step === "review" ? (
              <>
                <Button 
                  variant="outline"
                  onClick={handleClearImport}
                  className="border-slate-200 text-xs font-bold px-4 h-9"
                >
                  Clear Import
                </Button>
                <Button 
                  onClick={handleFinishImport}
                  className="bg-[#2563eb] hover:bg-blue-600 text-white font-bold text-xs px-6 h-9 border-none shadow-sm"
                >
                  Finish Import
                </Button>
              </>
            ) : step === "success" ? (
              <>
                <Button 
                  variant="outline"
                  onClick={handleCloseModal}
                  className="border-slate-200 text-xs font-bold px-4 h-9"
                >
                  Done
                </Button>
                <div className="flex gap-2">
                  <Button 
                    onClick={onGoToCitationSync}
                    className="bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold px-4 h-9 gap-1.5 border-none"
                  >
                    Go to Citation Sync
                  </Button>
                  <Button 
                    onClick={handleCloseModal}
                    className="bg-[#2563eb] hover:bg-blue-600 text-white font-bold text-xs px-4 h-9 border-none shadow-sm"
                  >
                    View Publications
                  </Button>
                </div>
              </>
            ) : (
              <>
                <div />
                <Button 
                  variant="outline"
                  onClick={handleCloseModal}
                  className="border-slate-200 text-xs font-bold px-4 h-9"
                >
                  Close
                </Button>
              </>
            )}
          </div>

        </DialogContent>
      </Dialog>

      {/* EDIT RECORD MODAL (G) */}
      {editingRecord && (
        <Dialog open={true} onOpenChange={(open) => { if (!open) setEditingRecord(null); }}>
          <DialogContent className="max-w-2xl bg-white p-6 rounded-xl select-none">
            <DialogHeader className="text-left space-y-1">
              <DialogTitle className="text-lg font-bold text-[#0f172a]">Edit Imported Record</DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Modify publication metadata details before adding it to your bibliography database.
              </DialogDescription>
            </DialogHeader>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-left py-4 text-xs">
              {/* Title */}
              <div className="space-y-1.5 md:col-span-2">
                <Label className="font-bold text-slate-600">Publication Title *</Label>
                <Input 
                  value={editingRecord.title}
                  onChange={(e) => setEditingRecord({ ...editingRecord, title: e.target.value })}
                  placeholder="Required Title"
                  className="h-9 text-xs"
                />
              </div>

              {/* Authors */}
              <div className="space-y-1.5 md:col-span-2">
                <Label className="font-bold text-slate-600">Authors (comma separated)</Label>
                <Input 
                  value={editingRecord.authors}
                  onChange={(e) => setEditingRecord({ ...editingRecord, authors: e.target.value })}
                  placeholder="e.g. M Ahmad, R Bashir"
                  className="h-9 text-xs"
                />
              </div>

              {/* Journal */}
              <div className="space-y-1.5">
                <Label className="font-bold text-slate-600">Journal/Source</Label>
                <Input 
                  value={editingRecord.journal}
                  onChange={(e) => setEditingRecord({ ...editingRecord, journal: e.target.value })}
                  placeholder="e.g. Cogent Economics"
                  className="h-9 text-xs"
                />
              </div>

              {/* Year */}
              <div className="space-y-1.5">
                <Label className="font-bold text-slate-600">Year</Label>
                <Input 
                  type="number"
                  value={editingRecord.year || ""}
                  onChange={(e) => setEditingRecord({ ...editingRecord, year: e.target.value ? Number(e.target.value) : undefined })}
                  placeholder="e.g. 2022"
                  className="h-9 text-xs"
                />
              </div>

              {/* Volume */}
              <div className="space-y-1.5">
                <Label className="font-bold text-slate-600">Volume</Label>
                <Input 
                  value={editingRecord.volume}
                  onChange={(e) => setEditingRecord({ ...editingRecord, volume: e.target.value })}
                  placeholder="e.g. 10"
                  className="h-9 text-xs"
                />
              </div>

              {/* Issue */}
              <div className="space-y-1.5">
                <Label className="font-bold text-slate-600">Issue/Number</Label>
                <Input 
                  value={editingRecord.issue}
                  onChange={(e) => setEditingRecord({ ...editingRecord, issue: e.target.value })}
                  placeholder="e.g. 1"
                  className="h-9 text-xs"
                />
              </div>

              {/* Pages */}
              <div className="space-y-1.5">
                <Label className="font-bold text-slate-600">Pages</Label>
                <Input 
                  value={editingRecord.pages}
                  onChange={(e) => setEditingRecord({ ...editingRecord, pages: e.target.value })}
                  placeholder="e.g. 210-224"
                  className="h-9 text-xs"
                />
              </div>

              {/* Publisher */}
              <div className="space-y-1.5">
                <Label className="font-bold text-slate-600">Publisher</Label>
                <Input 
                  value={editingRecord.publisher}
                  onChange={(e) => setEditingRecord({ ...editingRecord, publisher: e.target.value })}
                  placeholder="e.g. Cogent OA"
                  className="h-9 text-xs"
                />
              </div>

              {/* DOI */}
              <div className="space-y-1.5">
                <Label className="font-bold text-slate-600">DOI (optional)</Label>
                <Input 
                  value={editingRecord.doi || ""}
                  onChange={(e) => setEditingRecord({ ...editingRecord, doi: e.target.value })}
                  placeholder="e.g. 10.1016/j..."
                  className="h-9 text-xs"
                />
              </div>

              {/* Publication Type */}
              <div className="space-y-1.5">
                <Label className="font-bold text-slate-600">Type (optional)</Label>
                <Input 
                  value={editingRecord.type || ""}
                  onChange={(e) => setEditingRecord({ ...editingRecord, type: e.target.value })}
                  placeholder="e.g. Journal Article"
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 text-xs">
              <Button 
                variant="outline" 
                onClick={() => setEditingRecord(null)}
                className="border-slate-200"
              >
                Cancel
              </Button>
              <Button 
                onClick={() => handleSaveEdit(false)}
                className="bg-slate-800 hover:bg-slate-900 text-white font-bold px-4 border-none"
              >
                Save Changes
              </Button>
              <Button 
                onClick={() => handleSaveEdit(true)}
                className="bg-green-600 hover:bg-green-700 text-white font-bold px-4 border-none"
              >
                Save & Import
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
