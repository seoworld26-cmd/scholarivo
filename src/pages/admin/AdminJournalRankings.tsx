import React, { useState, useEffect, useRef } from "react";
import { useScholarData } from "@/context/ScholarDataContext";
import { toast } from "sonner";
import { 
  Database, 
  Upload, 
  Play, 
  Check, 
  AlertTriangle, 
  FileSpreadsheet
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { 
  saveJournalRankings, 
  getRankingImports, 
  getAllJournalRankings,
} from "@/lib/rankingDatabase";
import type { JournalRanking, RankingImport } from "@/lib/rankingDatabase";

// Token similarity calculation for title mapping
const tokenSimilarity = (s1: string, s2: string): number => {
  const w1 = new Set(s1.split(' ').filter(w => w.length > 2));
  const w2 = new Set(s2.split(' ').filter(w => w.length > 2));
  if (w1.size === 0 || w2.size === 0) return 0;
  let intersection = 0;
  for (const w of w1) {
    if (w2.has(w)) intersection++;
  }
  return intersection / Math.max(w1.size, w2.size);
};

export function AdminJournalRankings({ embedded = false }: { embedded?: boolean } = {}) {
  const { scholarProfile, publications, setPublications } = useScholarData();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Security Access Check
  const isSuperAdmin = (scholarProfile as any)?.role === "superadmin" || (scholarProfile as any)?.currentUser?.role === "superadmin";
  const superAdminMode = localStorage.getItem("scholarivo_super_admin_mode") === "true";
  const isDev = import.meta.env.DEV;
  const hasAccess = isSuperAdmin || superAdminMode || isDev;

  // State
  const [loading, setLoading] = useState(false);
  const [previousImports, setPreviousImports] = useState<RankingImport[]>([]);
  const [csvData, setCsvData] = useState<{
    fileName: string;
    rankingYear: number;
    totalRecords: number;
    q1Count: number;
    q2Count: number;
    q3Count: number;
    q4Count: number;
    unrankedCount: number;
    journalCount: number;
    bookSeriesCount: number;
    conferenceCount: number;
    tradeJournalCount: number;
    rankings: JournalRanking[];
  } | null>(null);

  const [customYear, setCustomYear] = useState<string>("");
  const [matchingResults, setMatchingResults] = useState<any[]>([]);
  const [showMatches, setShowMatches] = useState(false);
  const [reviewMatch, setReviewMatch] = useState<any | null>(null);

  // Load imports info on mount
  useEffect(() => {
    if (hasAccess) {
      loadImports();
    }
  }, [hasAccess]);

  const loadImports = async () => {
    try {
      const data = await getRankingImports();
      setPreviousImports(data.sort((a, b) => b.rankingYear - a.rankingYear));
    } catch (e) {
      console.error("Failed to load ranking database imports", e);
    }
  };

  if (!hasAccess) {
    return (
      <div className="p-8 max-w-xl mx-auto text-center space-y-4">
        <AlertTriangle className="h-16 w-16 text-amber-500 mx-auto" />
        <h1 className="text-2xl font-bold text-slate-800">Access Denied</h1>
        <p className="text-slate-600">
          This page is platform owner only and should be hidden from normal scholar accounts in production.
        </p>
        <p className="text-xs text-slate-400">
          Superadmin role, development mode, or scholarivo_super_admin_mode override flag required.
        </p>
      </div>
    );
  }

  // Handle CSV Parsing
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Detect year from filename e.g. "scimagojr 2025.csv"
    const yearMatch = file.name.match(/\b(20\d{2})\b/);
    const detectedYear = yearMatch ? parseInt(yearMatch[1]) : 0;
    if (detectedYear) {
      setCustomYear(detectedYear.toString());
    } else {
      setCustomYear("");
    }

    setLoading(true);
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const text = event.target?.result as string;
        if (!text) {
          toast.error("File is empty");
          setLoading(false);
          return;
        }

        const rows = text.split(/\r?\n/).map(row => row.trim()).filter(Boolean);
        if (rows.length < 2) {
          toast.error("Invalid CSV structure: header row and at least one data row required.");
          setLoading(false);
          return;
        }

        // SCImago uses semicolon delimiter
        const headers = rows[0].split(";").map(h => h.replace(/"/g, "").trim());
        
        // Find indices safely (first occurrences only, avoiding duplicate column header breaks)
        const idx = {
          rank: headers.indexOf("Rank"),
          sourceId: headers.indexOf("Sourceid"),
          title: headers.indexOf("Title"),
          type: headers.indexOf("Type"),
          issn: headers.indexOf("Issn"),
          sjr: headers.indexOf("SJR"),
          bestQuartile: headers.indexOf("SJR Best Quartile"),
          hIndex: headers.indexOf("H index"),
          publisher: headers.indexOf("Publisher"),
          country: headers.indexOf("Country"),
          region: headers.indexOf("Region"),
          coverage: headers.indexOf("Coverage"),
          categories: headers.indexOf("Categories"),
          areas: headers.indexOf("Areas"),
        };

        if (idx.title === -1 || idx.sourceId === -1) {
          toast.error("Required columns 'Title' or 'Sourceid' missing from CSV.");
          setLoading(false);
          return;
        }

        const rankingsList: JournalRanking[] = [];
        let q1 = 0, q2 = 0, q3 = 0, q4 = 0, unranked = 0;
        let journals = 0, books = 0, confs = 0, trade = 0;

        const targetYear = detectedYear || parseInt(customYear) || new Date().getFullYear();

        // Process rows (index 1 to length)
        for (let i = 1; i < rows.length; i++) {
          const cols = rows[i].split(";").map(c => c.replace(/"/g, "").trim());
          if (cols.length < Math.max(idx.title, idx.sourceId) + 1) continue;

          const sourceId = cols[idx.sourceId] || "";
          const title = cols[idx.title] || "";
          if (!sourceId || !title) continue;

          // Normalize values
          const rank = idx.rank !== -1 ? cols[idx.rank] : "";
          const type = idx.type !== -1 ? cols[idx.type] : "";
          const issnRaw = idx.issn !== -1 ? cols[idx.issn] : "";
          const sjrRaw = idx.sjr !== -1 ? cols[idx.sjr] : "";
          const quartileRaw = idx.bestQuartile !== -1 ? cols[idx.bestQuartile] : "";
          const hIndexRaw = idx.hIndex !== -1 ? cols[idx.hIndex] : "";
          const publisher = idx.publisher !== -1 ? cols[idx.publisher] : "";
          const country = idx.country !== -1 ? cols[idx.country] : "";
          const region = idx.region !== -1 ? cols[idx.region] : "";
          const coverage = idx.coverage !== -1 ? cols[idx.coverage] : "";
          const categoriesRaw = idx.categories !== -1 ? cols[idx.categories] : "";
          const areasRaw = idx.areas !== -1 ? cols[idx.areas] : "";

          // Cleanup values
          const cleanTitleKey = title.toLowerCase().replace(/[^\w\s]/g, "").replace(/\s+/g, " ").trim();
          const cleanIssns = issnRaw.split(",").map(s => s.replace(/-/g, "").trim()).filter(Boolean);

          // Normalize SJR comma decimal format
          const cleanSjr = sjrRaw ? parseFloat(sjrRaw.replace(/,/g, ".")) || 0 : 0;
          const cleanHIndex = hIndexRaw ? parseInt(hIndexRaw) || 0 : 0;

          // Normalize quartile
          let bestQuartile = "";
          const cleanQ = quartileRaw.toUpperCase().trim();
          if (cleanQ.includes("Q1")) { bestQuartile = "Q1"; q1++; }
          else if (cleanQ.includes("Q2")) { bestQuartile = "Q2"; q2++; }
          else if (cleanQ.includes("Q3")) { bestQuartile = "Q3"; q3++; }
          else if (cleanQ.includes("Q4")) { bestQuartile = "Q4"; q4++; }
          else { unranked++; }

          // Count type breakouts
          const cleanType = type.toLowerCase();
          if (cleanType.includes("journal")) journals++;
          else if (cleanType.includes("book")) books++;
          else if (cleanType.includes("conference") || cleanType.includes("proceeding")) confs++;
          else if (cleanType.includes("trade")) trade++;

          // Parse Categories
          const categoryQuartiles: { category: string; quartile: string }[] = [];
          if (categoriesRaw) {
            const parts = categoriesRaw.split(";");
            for (const p of parts) {
              const match = p.match(/(.+?)\s*\(q([1-4])\)/i);
              if (match) {
                categoryQuartiles.push({
                  category: match[1].trim(),
                  quartile: "Q" + match[2]
                });
              }
            }
          }

          rankingsList.push({
            id: `SCImago_${targetYear}_${sourceId}`,
            sourceId,
            rank,
            title,
            titleKey: cleanTitleKey,
            type,
            issns: cleanIssns,
            publisher,
            sjr: cleanSjr,
            bestQuartile,
            hIndex: cleanHIndex,
            country,
            region,
            coverage,
            categoriesRaw,
            categoryQuartiles,
            areasRaw,
            rankingYear: targetYear,
            source: "SCImago"
          });
        }

        setCsvData({
          fileName: file.name,
          rankingYear: targetYear,
          totalRecords: rankingsList.length,
          q1Count: q1,
          q2Count: q2,
          q3Count: q3,
          q4Count: q4,
          unrankedCount: unranked,
          journalCount: journals,
          bookSeriesCount: books,
          conferenceCount: confs,
          tradeJournalCount: trade,
          rankings: rankingsList
        });

        toast.success(`Successfully parsed ${rankingsList.length} records. Please review details below.`);
      } catch (err) {
        console.error(err);
        toast.error("Failed to parse CSV file. Ensure it is a valid SCImago semicolon-delimited CSV.");
      } finally {
        setLoading(false);
      }
    };
    reader.readAsText(file);
  };

  // Save parsed data to IndexedDB
  const handleSaveRankings = async () => {
    if (!csvData) return;
    setLoading(true);
    try {
      const importInfo: RankingImport = {
        importId: `SCImago_${csvData.rankingYear}`,
        source: "SCImago",
        rankingYear: csvData.rankingYear,
        fileName: csvData.fileName,
        uploadedAt: new Date().toISOString(),
        totalRecords: csvData.totalRecords,
        q1Count: csvData.q1Count,
        q2Count: csvData.q2Count,
        q3Count: csvData.q3Count,
        q4Count: csvData.q4Count,
        unrankedCount: csvData.unrankedCount,
        journalCount: csvData.journalCount,
        bookSeriesCount: csvData.bookSeriesCount,
        conferenceCount: csvData.conferenceCount,
        tradeJournalCount: csvData.tradeJournalCount
      };

      await saveJournalRankings(csvData.rankings, importInfo);
      toast.success("SCImago ranking database saved successfully");
      setCsvData(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      loadImports();
    } catch (e) {
      console.error(e);
      toast.error("Failed to store rankings in IndexedDB.");
    } finally {
      setLoading(false);
    }
  };

  // Run Publication Matching
  const handleRunMatching = async () => {
    setLoading(true);
    try {
      const allRankings = await getAllJournalRankings();
      if (allRankings.length === 0) {
        toast.error("No journal rankings found in database. Please upload SCImago CSV first.");
        setLoading(false);
        return;
      }

      const results = [];

      for (const pub of publications) {
        const pubSource = String(pub.journal || pub.source || pub.sourceTitle || pub.publication || pub.journalName || "").trim();
        const cleanPubSourceKey = pubSource.toLowerCase().replace(/[^\w\s]/g, "").replace(/\s+/g, " ").trim();

        // Rule B2: If publication source title is empty, return No Match
        if (!cleanPubSourceKey) {
          results.push({
            pubId: pub.id,
            pubTitle: pub.title,
            pubSource: "",
            pubYear: pub.year,
            currentQuartile: pub.verifiedQuartile || pub.manualQuartile || pub.quartile || "N/A",
            matchedRecord: null,
            matchType: "No Match" as const,
            confidence: "0%"
          });
          continue;
        }

        // Collect public ISSNs
        const pubIssns = [pub.issn, pub.eissn, pub.printIssn, pub.onlineIssn]
          .map(s => String(s || "").replace(/-/g, "").trim())
          .filter(Boolean);

        let matchedRecord: JournalRanking | null = null;
        let matchType: "ISSN Exact" | "Title Exact" | "Very High Similarity" | "Possible Match" | "No Match" = "No Match";
        let confidence = "0%";

        // 1. ISSN Exact Match (100%)
        if (pubIssns.length > 0) {
          const match = allRankings.find(r => r.issns.some(i => pubIssns.includes(i)));
          if (match) {
            matchedRecord = match;
            matchType = "ISSN Exact";
            confidence = "100% (ISSN Exact)";
          }
        }

        // 2. Title Exact Match (95%)
        if (!matchedRecord && cleanPubSourceKey) {
          const match = allRankings.find(r => r.titleKey === cleanPubSourceKey);
          if (match) {
            matchedRecord = match;
            matchType = "Title Exact";
            confidence = "95% (Title Exact)";
          }
        }

        // 3. Very High Similarity Match (>=92%) / Possible Match (80% - 91%)
        if (!matchedRecord && cleanPubSourceKey) {
          let bestScore = 0;
          let bestMatch: JournalRanking | null = null;

          for (const r of allRankings) {
            const score = tokenSimilarity(cleanPubSourceKey, r.titleKey);
            if (score > bestScore) {
              bestScore = score;
              bestMatch = r;
            }
          }

          if (bestMatch && bestScore >= 0.92) {
            matchedRecord = bestMatch;
            matchType = "Very High Similarity";
            confidence = `${Math.round(bestScore * 100)}% (Very High Similarity)`;
          } else if (bestMatch && bestScore >= 0.80) {
            matchedRecord = bestMatch;
            matchType = "Possible Match";
            confidence = `${Math.round(bestScore * 100)}% (Possible Match)`;
          }
        }

        results.push({
          pubId: pub.id,
          pubTitle: pub.title,
          pubSource: pubSource,
          pubYear: pub.year,
          currentQuartile: pub.verifiedQuartile || pub.manualQuartile || pub.quartile || "N/A",
          matchedRecord,
          matchType,
          confidence
        });
      }

      setMatchingResults(results);
      setShowMatches(true);
      toast.success(`Matched ${results.filter(r => r.matchType !== "No Match").length} publications.`);
    } catch (e) {
      console.error(e);
      toast.error("Error running publication matching.");
    } finally {
      setLoading(false);
    }
  };

  // Apply Single Match
  const handleApplyMatch = (pubId: string, match: JournalRanking) => {
    const updatedPubs = publications.map(pub => {
      if (pub.id !== pubId) return pub;

      const manualQ = pub.manualQuartile || pub.quartile || "";

      return {
        ...pub,
        manualQuartile: manualQ,
        verifiedQuartile: match.bestQuartile,
        quartileSource: "SCImago",
        rankingYear: match.rankingYear,
        scimagoSourceId: match.sourceId,
        scimagoTitle: match.title,
        scimagoType: match.type,
        scimagoSJR: match.sjr,
        scimagoHIndex: match.hIndex,
        scimagoCategories: match.categoriesRaw,
        scimagoAreas: match.areasRaw,
        quartileVerifiedAt: new Date().toISOString()
      };
    });

    setPublications(updatedPubs);

    // Update matches table state
    setMatchingResults(prev => prev.map(m => {
      if (m.pubId === pubId) {
        return { ...m, currentQuartile: match.bestQuartile, isApplied: true };
      }
      return m;
    }));

    toast.success("Verified quartile applied successfully.");
  };

  // Batch Apply
  const handleBatchApply = (typesToApply: string[]) => {
    let appliedCount = 0;
    const updatedPubs = publications.map(pub => {
      const match = matchingResults.find(m => m.pubId === pub.id);
      if (!match || !match.matchedRecord || !typesToApply.includes(match.matchType) || match.isApplied) {
        return pub;
      }

      appliedCount++;
      const manualQ = pub.manualQuartile || pub.quartile || "";

      return {
        ...pub,
        manualQuartile: manualQ,
        verifiedQuartile: match.matchedRecord.bestQuartile,
        quartileSource: "SCImago",
        rankingYear: match.matchedRecord.rankingYear,
        scimagoSourceId: match.matchedRecord.sourceId,
        scimagoTitle: match.matchedRecord.title,
        scimagoType: match.matchedRecord.type,
        scimagoSJR: match.matchedRecord.sjr,
        scimagoHIndex: match.matchedRecord.hIndex,
        scimagoCategories: match.matchedRecord.categoriesRaw,
        scimagoAreas: match.matchedRecord.areasRaw,
        quartileVerifiedAt: new Date().toISOString()
      };
    });

    if (appliedCount > 0) {
      setPublications(updatedPubs);

      setMatchingResults(prev => prev.map(m => {
        if (m.matchedRecord && typesToApply.includes(m.matchType)) {
          return { ...m, currentQuartile: m.matchedRecord.bestQuartile, isApplied: true };
        }
        return m;
      }));

      toast.success(`Successfully batch applied ${appliedCount} verified quartiles.`);
    } else {
      toast.info("No matching records found to batch apply.");
    }
  };

  return (
    <div className={embedded ? "w-full space-y-5 p-3" : "w-full max-w-7xl mx-auto px-4 py-8 space-y-8"}>
      {/* Header */}
      {!embedded && <div className="flex items-center justify-between border-b pb-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <Database className="h-6 w-6 text-indigo-600" />
            Journal Ranking Database
          </h1>
          <p className="text-slate-500 text-sm mt-1">
            Upload and manage verified journal ranking data used to assign quartiles to Scholarivo publications.
          </p>
        </div>
      </div>}

      {/* Top panel: full-width compact database management */}
      <div className="bg-white border rounded-2xl p-5 shadow-sm grid md:grid-cols-2 gap-6 items-start w-full">
        {/* Left: Upload controls */}
        <div className="space-y-4">
          <div>
            <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
              <Upload className="h-4 w-4 text-indigo-500" />
              Upload SCImago Ranking CSV
            </h3>
            <p className="text-xs text-slate-500 leading-normal mt-1">
              Upload the official SCImago ranking CSV file. Scholarivo will use it to match publication sources and assign verified quartiles.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-3 pt-1">
            <div className="space-y-1">
              <Label htmlFor="year-input" className="text-xs font-bold text-slate-600">Ranking Year (Optional override)</Label>
              <Input 
                id="year-input"
                type="number"
                placeholder="e.g. 2025"
                value={customYear}
                onChange={(e) => setCustomYear(e.target.value)}
                className="h-8.5 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="csv-file" className="text-xs font-bold text-slate-600">CSV File</Label>
              <Input 
                id="csv-file"
                type="file"
                accept=".csv"
                ref={fileInputRef}
                onChange={handleFileUpload}
                disabled={loading}
                className="h-8.5 text-xs"
              />
            </div>
          </div>
          <p className="text-[10px] text-slate-400 italic">
            Only the Scholarivo platform admin should upload this file. Scholars cannot upload ranking databases.
          </p>
        </div>

        {/* Right: Loaded Database Status */}
        <div className="bg-slate-50 border border-slate-100 rounded-xl p-4 space-y-3 h-full flex flex-col justify-between">
          <div>
            <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5 mb-2">
              <FileSpreadsheet className="h-4 w-4 text-slate-500" />
              Active Database Status
            </h4>
            {previousImports.length === 0 ? (
              <p className="text-xs text-slate-400 italic">No rankings loaded yet.</p>
            ) : (
              <div className="space-y-2">
                {previousImports.slice(0, 1).map((imp, idx) => (
                  <div key={imp.importId || idx} className="text-xs text-slate-600 space-y-1">
                    <div className="flex items-center justify-between font-bold text-slate-800">
                      <span>Database: SCImago {imp.rankingYear}</span>
                      <Badge className="bg-green-500 text-white border-transparent text-[9px] font-bold py-0.5 px-2 rounded-full uppercase">
                        Active
                      </Badge>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate" title={imp.fileName}>
                      <span className="font-semibold text-slate-600">File Name:</span> {imp.fileName}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      <span className="font-semibold text-slate-600">Total Sources:</span> {imp.totalRecords.toLocaleString()}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      <span className="font-semibold text-slate-600">Uploaded Date:</span> {new Date(imp.uploadedAt).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* CSV Import Preview */}
      {csvData && (
        <div className="bg-white border rounded-2xl p-6 shadow-sm space-y-6 animate-fade-in w-full">
          <div className="flex items-center justify-between border-b pb-3">
            <div>
              <h3 className="text-base font-bold text-slate-800">Import Preview</h3>
              <p className="text-xs text-slate-400 mt-0.5">Year: {csvData.rankingYear} · File: {csvData.fileName}</p>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={() => setCsvData(null)} disabled={loading}>
                Cancel
              </Button>
              <Button size="sm" onClick={handleSaveRankings} disabled={loading} className="gap-1 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs">
                <Check className="h-4 w-4" />
                Save Ranking Database
              </Button>
            </div>
          </div>

          {/* Stats Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="bg-slate-50 rounded-xl p-3 border text-center space-y-1">
              <span className="text-[10px] text-slate-400 uppercase font-semibold">Total Records</span>
              <p className="text-lg font-bold text-slate-800">{csvData.totalRecords.toLocaleString()}</p>
            </div>
            <div className="bg-[#5ac85a]/10 rounded-xl p-3 border border-[#5ac85a]/20 text-center space-y-1">
              <span className="text-[10px] text-[#5ac85a] uppercase font-bold">Q1 Sources</span>
              <p className="text-lg font-bold text-slate-800">{csvData.q1Count.toLocaleString()}</p>
            </div>
            <div className="bg-[#e8d94f]/10 rounded-xl p-3 border border-[#e8d94f]/20 text-center space-y-1">
              <span className="text-[10px] text-[#857912] uppercase font-bold">Q2 Sources</span>
              <p className="text-lg font-bold text-slate-800">{csvData.q2Count.toLocaleString()}</p>
            </div>
            <div className="bg-[#f5a64a]/10 rounded-xl p-3 border border-[#f5a64a]/20 text-center space-y-1">
              <span className="text-[10px] text-[#ad6a1a] uppercase font-bold">Q3 Sources</span>
              <p className="text-lg font-bold text-slate-800">{csvData.q3Count.toLocaleString()}</p>
            </div>
            <div className="bg-[#d9534f]/10 rounded-xl p-3 border border-[#d9534f]/20 text-center space-y-1">
              <span className="text-[10px] text-[#b83531] uppercase font-bold">Q4 Sources</span>
              <p className="text-lg font-bold text-slate-800">{csvData.q4Count.toLocaleString()}</p>
            </div>
          </div>

          {/* Type Grid */}
          <div className="bg-slate-50/50 rounded-xl p-4 border grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <span className="text-[10px] text-slate-400 font-semibold block">Journals</span>
              <p className="text-sm font-bold text-slate-700">{csvData.journalCount.toLocaleString()}</p>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 font-semibold block">Book Series</span>
              <p className="text-sm font-bold text-slate-700">{csvData.bookSeriesCount.toLocaleString()}</p>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 font-semibold block">Conferences</span>
              <p className="text-sm font-bold text-slate-700">{csvData.conferenceCount.toLocaleString()}</p>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 font-semibold block">Trade Journals</span>
              <p className="text-sm font-bold text-slate-700">{csvData.tradeJournalCount.toLocaleString()}</p>
            </div>
          </div>
        </div>
      )}

      {/* Match Publications with Ranking Database Section */}
      <div className="bg-white border rounded-2xl p-5 shadow-sm space-y-4 w-full">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
              <Play className="h-4 w-4 text-indigo-500" />
              Match Publications with Ranking Database
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Compare your publications list against the active ranking database to assign verified quartiles.
            </p>
          </div>
          <Button 
            onClick={handleRunMatching}
            disabled={loading || previousImports.length === 0}
            className="bg-indigo-600 hover:bg-indigo-700 text-white gap-2 font-semibold text-xs py-2 px-4 shadow-sm"
          >
            <Play className="h-4 w-4" />
            Run Matching
          </Button>
        </div>
      </div>

      {/* Matches Review Table */}
      {showMatches && (
        <div className="bg-white border rounded-2xl p-6 shadow-sm space-y-6 animate-fade-in w-full">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b pb-4 gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-800">Match Review</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Match results computed against {publications.length} publication records.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button 
                variant="outline" 
                size="sm" 
                className="text-xs" 
                onClick={() => handleBatchApply(["ISSN Exact"])}
              >
                Apply All ISSN Exact
              </Button>
              <Button 
                variant="outline" 
                size="sm" 
                className="text-xs" 
                onClick={() => handleBatchApply(["Title Exact"])}
              >
                Apply All Title Exact
              </Button>
              <Button 
                variant="outline" 
                size="sm" 
                className="text-xs bg-indigo-50 text-indigo-700 border-indigo-100 hover:bg-indigo-100" 
                onClick={() => handleBatchApply(["ISSN Exact", "Title Exact", "Very High Similarity"])}
              >
                Apply All High Confidence (≥ 92%)
              </Button>
            </div>
          </div>

          {/* Warnings Section D */}
          <div className="bg-amber-50 border border-amber-200/60 rounded-xl p-4 flex items-start gap-2.5 text-xs text-amber-800">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold">Important Data Integrity Note</p>
              <p className="leading-relaxed">
                SCImago quartiles are applied only when a publication source is matched to an official SCImago source record. Possible matches must be reviewed manually. Scholarivo does not infer quartiles from article titles or Google Scholar data.
              </p>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto border rounded-xl">
            <table className="min-w-full text-xs text-left text-slate-700">
              <thead className="bg-slate-50 text-[10px] text-slate-400 uppercase border-b font-bold">
                <tr>
                  <th className="px-4 py-3">Publication Title & Source</th>
                  <th className="px-4 py-3">Current Q</th>
                  <th className="px-4 py-3">Matched SCImago Source</th>
                  <th className="px-4 py-3">Type / SJR</th>
                  <th className="px-4 py-3">Confidence</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {matchingResults.map((res, idx) => (
                  <tr key={res.pubId || idx} className="border-b last:border-0 hover:bg-slate-50/50">
                    <td className="px-4 py-3 space-y-0.5 max-w-[240px]">
                      <p className="font-bold text-slate-800 truncate" title={res.pubTitle}>
                        {res.pubTitle}
                      </p>
                      <p className="text-[10px] text-slate-400 truncate">
                        Source: {res.pubSource || "Unknown"}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-semibold">
                      {res.currentQuartile}
                    </td>
                    <td className="px-4 py-3 space-y-0.5 max-w-[200px]">
                      {res.matchedRecord ? (
                        <>
                          <p className="font-medium text-slate-800 truncate" title={res.matchedRecord.title}>
                            {res.matchedRecord.title}
                          </p>
                          <p className="text-[10px] text-slate-400 truncate">
                            Publisher: {res.matchedRecord.publisher}
                          </p>
                        </>
                      ) : (
                        <span className="text-slate-400 italic">No match found</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {res.matchedRecord ? (
                        <div className="space-y-0.5">
                          <p className="font-medium">{res.matchedRecord.bestQuartile || "Unranked"}</p>
                          <p className="text-[10px] text-slate-400">SJR: {res.matchedRecord.sjr}</p>
                        </div>
                      ) : (
                        "-"
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {res.matchType !== "No Match" ? (
                        <Badge 
                          variant="outline" 
                          className={`text-[10px] font-semibold ${
                            res.matchType === "ISSN Exact" || res.matchType === "Title Exact"
                              ? "bg-green-50 text-green-700 border-green-100"
                              : res.matchType === "Very High Similarity"
                              ? "bg-indigo-50 text-indigo-700 border-indigo-100"
                              : "bg-amber-50 text-amber-700 border-amber-100"
                          }`}
                        >
                          {res.confidence}
                        </Badge>
                      ) : (
                        <span className="text-slate-400 italic">No Match</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {res.matchedRecord ? (
                        res.isApplied ? (
                          <Badge variant="outline" className="bg-slate-50 text-slate-500 border-slate-200 gap-1 py-0.5">
                            <Check className="h-3 w-3" />
                            Applied
                          </Badge>
                        ) : res.isSkipped ? (
                          <Badge variant="outline" className="bg-slate-50 text-slate-400 border-dashed border-slate-200 py-0.5">
                            Skipped
                          </Badge>
                        ) : res.matchType === "ISSN Exact" || res.matchType === "Title Exact" ? (
                          <Button 
                            size="sm" 
                            onClick={() => handleApplyMatch(res.pubId, res.matchedRecord)}
                            className="h-7 px-2 text-[10px] font-semibold bg-green-600 hover:bg-green-700 text-white"
                          >
                            Apply
                          </Button>
                        ) : (
                          <div className="flex justify-end gap-1.5">
                            <Button 
                              size="sm" 
                              variant="outline"
                              onClick={() => setReviewMatch(res)}
                              className="h-7 px-2 text-[10px] font-semibold border-indigo-200 text-indigo-600 hover:bg-indigo-50"
                            >
                              Review Match
                            </Button>
                            {res.matchType === "Possible Match" && (
                              <Button 
                                size="sm" 
                                variant="ghost"
                                onClick={() => {
                                  setMatchingResults(prev => prev.map(m => m.pubId === res.pubId ? { ...m, isSkipped: true } : m));
                                  toast.info("Match skipped.");
                                }}
                                className="h-7 px-2 text-[10px] font-semibold text-slate-400 hover:text-slate-600 hover:bg-slate-50"
                              >
                                Skip
                              </Button>
                            )}
                          </div>
                        )
                      ) : (
                        <span className="text-slate-400 font-medium text-[10px]">No Match</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Review Match Confirmation Dialog (Section E) */}
      {reviewMatch && (
        <Dialog open={!!reviewMatch} onOpenChange={(open) => !open && setReviewMatch(null)}>
          <DialogContent className="max-w-md bg-white p-6 rounded-xl shadow-lg border">
            <DialogHeader>
              <DialogTitle className="text-lg font-bold text-slate-800">Review SCImago Match</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 text-xs mt-3 text-slate-700 text-left">
              <div className="space-y-1">
                <p className="font-bold text-slate-500 uppercase tracking-wider text-[10px]">Your Publication</p>
                <p className="font-semibold text-slate-800">{reviewMatch.pubTitle}</p>
                <p className="text-slate-500">Source: <span className="font-semibold">{reviewMatch.pubSource || "N/A"}</span></p>
              </div>

              <div className="border-t pt-3 space-y-1">
                <p className="font-bold text-slate-500 uppercase tracking-wider text-[10px]">Matched SCImago Record</p>
                <p className="font-semibold text-slate-800">{reviewMatch.matchedRecord.title}</p>
                <p className="text-slate-500">Publisher: <span className="font-semibold">{reviewMatch.matchedRecord.publisher}</span></p>
                <p className="text-slate-500">Type: <span className="font-semibold">{reviewMatch.matchedRecord.type}</span></p>
                <p className="text-slate-500">Best Quartile: <span className="font-semibold text-indigo-600">{reviewMatch.matchedRecord.bestQuartile || "Unranked"}</span></p>
                <p className="text-slate-500">SJR: <span className="font-semibold">{reviewMatch.matchedRecord.sjr}</span> · H-Index: <span className="font-semibold">{reviewMatch.matchedRecord.hIndex}</span></p>
              </div>

              <div className="bg-slate-50 p-2.5 rounded-lg border text-slate-500 italic">
                Match confidence is {reviewMatch.confidence}. Applying this match will assign {reviewMatch.matchedRecord.bestQuartile} as the verified quartile for this publication.
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t">
                <Button 
                  variant="outline" 
                  onClick={() => {
                    // Skip the match in the list
                    setMatchingResults(prev => prev.map(m => m.pubId === reviewMatch.pubId ? { ...m, isSkipped: true } : m));
                    setReviewMatch(null);
                    toast.info("Match skipped.");
                  }}
                  className="text-xs h-8"
                >
                  Skip
                </Button>
                <Button 
                  onClick={() => {
                    handleApplyMatch(reviewMatch.pubId, reviewMatch.matchedRecord);
                    setReviewMatch(null);
                  }}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs h-8"
                >
                  Apply Verified Match
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
