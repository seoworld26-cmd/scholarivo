import { useState, useEffect } from "react";
import { useSearchParams, useParams } from "react-router-dom";
import { BookMarked } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useScholarData } from "@/context/ScholarDataContext";
import { useOptionalPublicScholar } from "@/context/PublicScholarContext";
import { getResearchIntelligenceData, getResearchIntelligenceSettings } from "../lib/researchIntelligence";
import { ResearchIntelligenceCard } from "../components/research-intelligence/ResearchIntelligenceCard";
import { ResearchIntelligenceDetail } from "../components/research-intelligence/ResearchIntelligenceDetail";
import { PositionSummary } from "../components/research-intelligence/PositionSummary";
import { ScholarivoIntelligenceLoader } from "../components/research-intelligence/ScholarivoIntelligenceLoader";
import {
  datasetRepository,
  initDatasetDB,
} from "../lib/researchIntelligenceDatasetRepository";
import type {
  ScientistDatasetEdition,
  ScholarDatasetMatch,
  ScientistAuthorRecord
} from "../lib/researchIntelligenceDatasetRepository";
import { calculateMatchConfidence, normaliseCompareString } from "../lib/topScientistsMatching";
import { TopPercentResultPanel } from "../components/research-intelligence/TopPercentResultPanel";
import { toast } from "sonner";

// Import local SVG icon assets
import journalQualityIcon from "../assets/research-intelligence/icons/journal-portfolio-quality.svg";
import momentumIcon from "../assets/research-intelligence/icons/research-momentum.svg";
import projectionIcon from "../assets/research-intelligence/icons/citation-projection.svg";
import scientistsIcon from "../assets/research-intelligence/icons/top-2-percent-scientists.svg";
import openBenchmarkIcon from "../assets/research-intelligence/icons/open-benchmark.svg";
import institutionBenchmarkIcon from "../assets/research-intelligence/icons/institution-benchmark.svg";
import intelligenceScoreIcon from "../assets/research-intelligence/icons/research-intelligence-score.svg";
import globalRankIcon from "../assets/research-intelligence/icons/global-rank.svg";

async function scanScholarTopScientistsMatch(scholarProfile: any, activeEditionId: string) {
  const db = await initDatasetDB();
  const matchedRecords: { record: ScientistAuthorRecord; confidence: number; method: string; matchedFields: string[]; unmatchedFields: string[] }[] = [];

  const scopusId = scholarProfile.scopus ? scholarProfile.scopus.match(/authorId=(\d+)/)?.[1] || scholarProfile.scopus.replace(/\D/g, "") : "";
  const orcid = scholarProfile.orcid ? scholarProfile.orcid.match(/orcid\.org\/([0-9X-]+)/)?.[1] || scholarProfile.orcid : "";

  const matchInputs = {
    ...scholarProfile,
    scopusId,
    orcid
  };

  // A. Search by Scopus ID index
  if (scopusId) {
    const records = await queryIndex(db, "scopusAuthorId", scopusId);
    for (const r of records) {
      if (r.editionId === activeEditionId) {
        const evalResult = calculateMatchConfidence({ scholarProfile: matchInputs, record: r });
        if (evalResult.isMatch) matchedRecords.push({ record: r, ...evalResult });
      }
    }
  }

  // B. Search by ORCID index
  if (orcid && matchedRecords.length === 0) {
    const records = await queryIndex(db, "orcid", orcid);
    for (const r of records) {
      if (r.editionId === activeEditionId) {
        const evalResult = calculateMatchConfidence({ scholarProfile: matchInputs, record: r });
        if (evalResult.isMatch) matchedRecords.push({ record: r, ...evalResult });
      }
    }
  }

  // C. Search by Name
  if (matchedRecords.length === 0) {
    const normName = normaliseCompareString(scholarProfile.fullName);
    let records = await queryIndex(db, "normalisedName", normName);
    
    // try reversed name
    const parts = normName.split(" ");
    if (parts.length === 2) {
      const reversed = `${parts[1]} ${parts[0]}`;
      const revRecords = await queryIndex(db, "normalisedName", reversed);
      records = [...records, ...revRecords];
    }
    
    for (const r of records) {
      if (r.editionId === activeEditionId) {
        const evalResult = calculateMatchConfidence({ scholarProfile: matchInputs, record: r });
        if (evalResult.isMatch) matchedRecords.push({ record: r, ...evalResult });
      }
    }
  }

  return matchedRecords;
}

function queryIndex(db: IDBDatabase, indexName: string, value: string): Promise<ScientistAuthorRecord[]> {
  return new Promise((resolve) => {
    const transaction = db.transaction("scientist_author_records", "readonly");
    const store = transaction.objectStore("scientist_author_records");
    const idx = store.index(indexName);
    const results: ScientistAuthorRecord[] = [];
    const request = idx.openCursor(IDBKeyRange.only(value));
    
    request.onsuccess = (e: any) => {
      const cursor = e.target.result;
      if (cursor) {
        results.push(cursor.value);
        cursor.continue();
      } else {
        resolve(results);
      }
    };
    request.onerror = () => resolve([]);
  });
}

export function ResearchIntelligence() {
  const { scholarProfile, researchMetrics, publications, citationGrowthGS, citationGrowthScopus, publicIdentity } = useScholarData();
  const viewedScholar = useOptionalPublicScholar();
  const scholarId = publicIdentity.id;
  const canEditViewedScholar = !viewedScholar || viewedScholar.isOwner;
  const [searchParams, setSearchParams] = useSearchParams();
  const { metric: pathMetric } = useParams();
  const [showHowItWorks, setShowHowItWorks] = useState(false);
  const [loading, setLoading] = useState(false);

  // Top 2% Match & Database State
  const [matchRecord, setMatchRecord] = useState<ScholarDatasetMatch | null>(null);
  const [careerRecord, setCareerRecord] = useState<ScientistAuthorRecord | null>(null);
  const [singleYearRecord, setSingleYearRecord] = useState<ScientistAuthorRecord | null>(null);
  const [activeEdition, setActiveEdition] = useState<ScientistDatasetEdition | null>(null);
  const [editionsList, setEditionsList] = useState<ScientistDatasetEdition[]>([]);
  const [selectedEditionYear, setSelectedEditionYear] = useState<number>(2025);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [allMatches, setAllMatches] = useState<ScholarDatasetMatch[]>([]);

  const loadTop2PercentState = async () => {
    try {
      const eds = await datasetRepository.getEditions();
      setEditionsList(eds);
      
      const active = eds.find(e => e.status === "active" && e.integrityStatus === "Passed");
      if (active) {
        setActiveEdition(active);
        setSelectedEditionYear(active.editionYear);
        
        // Load match record
        const m = await datasetRepository.getMatchesForScholarAndEdition(scholarId, active.id);
        const scholarMatches = await datasetRepository.getMatchesForScholar(scholarId);
        setAllMatches(scholarMatches);

        if (m) {
          setMatchRecord(m);
          
          if (m.careerAuthorRecordId) {
            const cr = await datasetRepository.findAuthorRecordById(m.careerAuthorRecordId);
            setCareerRecord(cr);
          } else {
            setCareerRecord(null);
          }
          
          if (m.singleYearAuthorRecordId) {
            const sr = await datasetRepository.findAuthorRecordById(m.singleYearAuthorRecordId);
            setSingleYearRecord(sr);
          } else {
            setSingleYearRecord(null);
          }
        } else {
          setMatchRecord(null);
          setCareerRecord(null);
          setSingleYearRecord(null);
        }
      } else {
        setActiveEdition(null);
        setMatchRecord(null);
        setCareerRecord(null);
        setSingleYearRecord(null);
      }
    } catch (e) {
      console.error("Failed to load Top 2% status:", e);
    }
  };

  useEffect(() => {
    loadTop2PercentState();
  }, [scholarProfile]);

  const handleScanStatus = async () => {
    if (!canEditViewedScholar) { toast.error("Only the authenticated profile owner can scan or change this scholar's match."); return; }
    if (!activeEdition) {
      toast.error("An active dataset edition is required before scanning.");
      return;
    }
    
    setIsScanning(true);
    try {
      const candidates = await scanScholarTopScientistsMatch(scholarProfile, activeEdition.id);
      
      if (candidates.length > 0) {
        candidates.sort((a, b) => b.confidence - a.confidence);
        const best = candidates[0];
        
        // Insert candidate record as possible match
        const newMatch: ScholarDatasetMatch = {
          id: `match_${scholarId}_${activeEdition.id}`,
          scholarId,
          editionId: activeEdition.id,
          careerAuthorRecordId: best.record.datasetType === "career" ? best.record.id : undefined,
          singleYearAuthorRecordId: best.record.datasetType === "single_year" ? best.record.id : undefined,
          matchMethod: best.method,
          matchConfidence: best.confidence,
          reviewStatus: "possible_match",
          confirmedByScholar: false,
          confirmedByAdmin: false,
          publicVisibility: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        
        const otherType = best.record.datasetType === "career" ? "single_year" : "career";
        const otherCandidate = candidates.find(c => c.record.datasetType === otherType);
        if (otherCandidate) {
          if (otherType === "career") {
            newMatch.careerAuthorRecordId = otherCandidate.record.id;
          } else {
            newMatch.singleYearAuthorRecordId = otherCandidate.record.id;
          }
        }

        await datasetRepository.saveMatch(newMatch);
        toast.success("Possible matched record found! Please review and confirm your details.");
        loadTop2PercentState();
      } else {
        const noMatch: ScholarDatasetMatch = {
          id: `match_${scholarId}_${activeEdition.id}`,
          scholarId,
          editionId: activeEdition.id,
          matchMethod: "Scan: Name & ID Search",
          matchConfidence: 0.0,
          reviewStatus: "no_match",
          confirmedByScholar: false,
          confirmedByAdmin: false,
          publicVisibility: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        await datasetRepository.saveMatch(noMatch);
        toast.info("No matching record was found in this dataset edition.");
        loadTop2PercentState();
      }
    } catch (e: any) {
      toast.error(`Scan error: ${e.message}`);
    } finally {
      setIsScanning(false);
    }
  };

  const handleConfirmMatch = async () => {
    if (!canEditViewedScholar) return;
    if (!matchRecord) return;
    try {
      const updated: ScholarDatasetMatch = {
        ...matchRecord,
        reviewStatus: "confirmed",
        confirmedByScholar: true,
        confirmedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      await datasetRepository.saveMatch(updated);
      toast.success("Record confirmed!");
      loadTop2PercentState();
    } catch (e) {
      toast.error("Failed to confirm record.");
    }
  };

  const handleRejectMatch = async () => {
    if (!canEditViewedScholar) return;
    if (!matchRecord) return;
    try {
      const updated: ScholarDatasetMatch = {
        ...matchRecord,
        reviewStatus: "rejected",
        updatedAt: new Date().toISOString()
      };
      await datasetRepository.saveMatch(updated);
      toast.success("Match rejected.");
      loadTop2PercentState();
    } catch (e) {
      toast.error("Failed to reject match.");
    }
  };

  // Load persistence settings
  const settings = getResearchIntelligenceSettings();
  const cardOrder = settings.cardOrder || [
    "journal-portfolio-quality",
    "research-momentum",
    "citation-projection",
    "top-2-percent-scientists",
    "open-benchmark",
    "institution-benchmark",
    "scholarivo-research-intelligence-score",
    "global-rank"
  ];
  const cardVisibility = settings.cardVisibility || {};

  // Compile datasets
  const data = getResearchIntelligenceData(
    scholarProfile,
    researchMetrics,
    publications,
    citationGrowthGS,
    citationGrowthScopus
  );

  // Determine Top 2% indicator state
  let top2PercentValue = "Check my status";
  if (editionsList.length === 0) {
    top2PercentValue = "Dataset required";
  } else if (matchRecord) {
    if (matchRecord.reviewStatus === "confirmed") {
      const confirmedCount = allMatches.filter(m => m.reviewStatus === "confirmed").length;
      if (confirmedCount > 1) {
        top2PercentValue = `Listed for ${confirmedCount} years`;
      } else {
        top2PercentValue = `Listed in ${selectedEditionYear}`;
      }
    } else if (matchRecord.reviewStatus === "possible_match") {
      top2PercentValue = "Review possible match";
    } else if (matchRecord.reviewStatus === "rejected" || matchRecord.reviewStatus === "no_match") {
      top2PercentValue = `Not found in ${selectedEditionYear} edition`;
    }
  }

  // Map ALL cards static and styling configuration
  const ALL_CARDS = [
    {
      id: "journal-portfolio-quality",
      title: "Journal Portfolio Quality",
      metric: data.journalPortfolioQuality,
      icon: journalQualityIcon,
      gradient: "linear-gradient(135deg, #EEFFF2 0%, #CFF7D9 58%, #ACEBBC 100%)",
      borderColor: "#6AD582",
      accentColor: "#149D48",
      tileGradient: "linear-gradient(145deg, #53D37B 0%, #149D48 100%)",
      tileShadow: "0 8px 18px rgba(20, 157, 72, 0.28)",
      isComingSoon: false,
    },
    {
      id: "research-momentum",
      title: "Research Momentum",
      metric: data.researchMomentum,
      icon: momentumIcon,
      gradient: "linear-gradient(135deg, #F6F0FF 0%, #E2D1FF 58%, #CDB8FF 100%)",
      borderColor: "#B48CFF",
      accentColor: "#6941E8",
      tileGradient: "linear-gradient(145deg, #A979FF 0%, #6941E8 100%)",
      tileShadow: "0 8px 18px rgba(105, 65, 232, 0.28)",
      isComingSoon: false,
    },
    {
      id: "citation-projection",
      title: "Citation Projection",
      metric: data.citationProjection,
      icon: projectionIcon,
      gradient: "linear-gradient(135deg, #EEFDFF 0%, #CEF5FA 58%, #AEE9F1 100%)",
      borderColor: "#5CCADA",
      accentColor: "#08A7C0",
      tileGradient: "linear-gradient(145deg, #54D4E5 0%, #08A7C0 100%)",
      tileShadow: "0 8px 18px rgba(8, 167, 192, 0.28)",
      isComingSoon: false,
    },
    {
      id: "top-2-percent-scientists",
      title: "Top 2% Scientists",
      metric: {
        ...data.top2PercentScientists,
        displayValue: top2PercentValue
      },
      icon: scientistsIcon,
      gradient: "linear-gradient(135deg, #FFF9DF 0%, #FFE6A9 58%, #FFD376 100%)",
      borderColor: "#F4BC4C",
      accentColor: "#FF950D",
      tileGradient: "linear-gradient(145deg, #FFC95B 0%, #FF950D 100%)",
      tileShadow: "0 8px 18px rgba(255, 149, 13, 0.30)",
      isComingSoon: false,
    },
    {
      id: "open-benchmark",
      title: "Open Benchmark",
      metric: data.openBenchmark,
      icon: openBenchmarkIcon,
      gradient: "linear-gradient(135deg, #EDF6FF 0%, #D1E6FF 58%, #B5D5FF 100%)",
      borderColor: "#7EB4F8",
      accentColor: "#2373E6",
      tileGradient: "linear-gradient(145deg, #66B4FF 0%, #2373E6 100%)",
      tileShadow: "0 8px 18px rgba(35, 115, 230, 0.28)",
      isComingSoon: true,
    },
    {
      id: "institution-benchmark",
      title: "Institution Benchmark",
      metric: data.institutionBenchmark,
      icon: institutionBenchmarkIcon,
      gradient: "linear-gradient(135deg, #FFF3EC 0%, #FFD9C4 58%, #FFB992 100%)",
      borderColor: "#F59A66",
      accentColor: "#F15A24",
      tileGradient: "linear-gradient(145deg, #FF9B5E 0%, #F15A24 100%)",
      tileShadow: "0 8px 18px rgba(241, 90, 36, 0.28)",
      isComingSoon: true,
    },
    {
      id: "scholarivo-research-intelligence-score",
      title: "Scholarivo Research Intelligence Score",
      metric: data.scholarivoResearchIntelligenceScore,
      icon: intelligenceScoreIcon,
      gradient: "linear-gradient(135deg, #FFF0F7 0%, #FFD0E6 58%, #FFADD2 100%)",
      borderColor: "#FF86BA",
      accentColor: "#EC2D83",
      tileGradient: "linear-gradient(145deg, #FF75B6 0%, #EC2D83 100%)",
      tileShadow: "0 8px 18px rgba(236, 45, 131, 0.28)",
      isComingSoon: true,
    },
    {
      id: "global-rank",
      title: "Global Rank",
      metric: data.globalRank,
      icon: globalRankIcon,
      gradient: "linear-gradient(135deg, #EEF4FF 0%, #D2DFFF 58%, #B7CAFF 100%)",
      borderColor: "#7FA3F7",
      accentColor: "#1B55DD",
      tileGradient: "linear-gradient(145deg, #5D92FF 0%, #1B55DD 100%)",
      tileShadow: "0 8px 18px rgba(27, 85, 221, 0.30)",
      isComingSoon: true,
    },
  ];

  // Resolve ordering and visibility
  const visibleCards = cardOrder
    .map(id => ALL_CARDS.find(c => c.id === id))
    .filter((c): c is typeof ALL_CARDS[number] => !!c)
    .filter(c => cardVisibility[c.id] !== false);

  // Set default metric parameter (do not default to global rank)
  const defaultMetricId = visibleCards.length > 0 ? visibleCards[0].id : "journal-portfolio-quality";
  
  // Custom mapping for research-intelligence-score in slug
  const normalizedPathMetric = pathMetric === "research-intelligence-score"
    ? "scholarivo-research-intelligence-score"
    : pathMetric;

  const activeMetricId = normalizedPathMetric || searchParams.get("metric") || defaultMetricId;

  // Auto-switch selected card if the current selection becomes hidden
  const isSelectedVisible = visibleCards.some(c => c.id === activeMetricId);
  useEffect(() => {
    if (visibleCards.length > 0 && !isSelectedVisible) {
      setSearchParams({ metric: visibleCards[0].id });
    }
  }, [visibleCards, isSelectedVisible, setSearchParams]);

  // Simulate short loading experience (600 - 1200ms) on metric changes
  const handleMetricSelect = (id: string) => {
    setLoading(true);
    setSearchParams({ metric: id });
    const delay = Math.floor(Math.random() * (1200 - 600 + 1)) + 600;
    setTimeout(() => {
      setLoading(false);
    }, delay);
  };

  // Selected metric details
  const activeCardInfo = ALL_CARDS.find((c) => c.id === activeMetricId) || ALL_CARDS[0];
  const activeMetricObj = activeCardInfo.metric;

  // Font Stack Style
  const fontStyle = {
    fontFamily: '"Inter", "Manrope", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  };

  // Window overflow checks for safety
  useEffect(() => {
    document.documentElement.style.overflowX = "hidden";
    document.body.style.overflowX = "hidden";
    return () => {
      document.documentElement.style.overflowX = "";
      document.body.style.overflowX = "";
    };
  }, []);

  const getComingSoonExplanation = (id: string) => {
    switch (id) {
      case "open-benchmark":
        return "Future benchmarking using approved open scholarly datasets.";
      case "institution-benchmark":
        return "Future comparison with verified researchers linked to the same institution.";
      case "scholarivo-research-intelligence-score":
        return "A future Scholarivo composite score based on verified research impact indicators.";
      case "global-rank":
        return "Global ranking will be introduced only when sufficient and defensible benchmark coverage is available.";
      default:
        return "This intelligence module is planned for a future Scholarivo release.";
    }
  };

  return (
    <div style={fontStyle} className="w-full max-w-[1440px] mx-auto px-4 md:px-5 lg:px-6 xl:px-8 py-6 select-none box-border">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shrink-0 mb-[12px]">
        <div className="space-y-1">
          <h1 className="text-[28px] md:text-[31px] lg:text-[34px] font-[800] tracking-[-0.035em] leading-[1.1] text-[#0B1F4D]">
            Research Intelligence
          </h1>
          <p className="text-[16px] font-[500] leading-[1.45] text-[#5E6D8A]">
            Advanced analytics, benchmarking, projections, and research impact insights.
          </p>
        </div>

        <Button
          onClick={() => setShowHowItWorks(true)}
          className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs h-9 px-4 rounded-xl flex items-center gap-1.5 shrink-0 shadow-xs border-none"
        >
          <BookMarked className="h-4 w-4 shrink-0" />
          How It Works
        </Button>
      </div>

      {/* Colourful Intelligence Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-[18px] gap-y-[16px] mb-[16px]">
        {visibleCards.map((card) => (
          <ResearchIntelligenceCard
            key={card.id}
            id={card.id}
            title={card.title}
            value={card.metric.displayValue}
            subtitle={card.metric.source}
            icon={card.icon}
            gradient={card.gradient}
            borderColor={card.borderColor}
            accentColor={card.accentColor}
            tileGradient={card.tileGradient}
            tileShadow={card.tileShadow}
            isActive={activeMetricId === card.id}
            isComingSoon={card.isComingSoon}
            onClick={() => handleMetricSelect(card.id)}
            loading={loading && activeMetricId === card.id}
          />
        ))}
      </div>

      {/* Selected Metric Detail & Sidebar Layout */}
      {loading ? (
        <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-xs flex items-center justify-center min-h-[300px]">
          <ScholarivoIntelligenceLoader />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start mt-[16px]">
          {/* Details Column */}
          <div className="lg:col-span-3 w-full">
            {activeCardInfo.isComingSoon ? (
              <div className="bg-white border border-slate-200/80 rounded-2xl p-8 shadow-xs flex flex-col items-center justify-center text-center space-y-4 min-h-[350px]">
                <div
                  className="flex items-center justify-center w-[54px] h-[54px] rounded-[14px]"
                  style={{
                    background: activeCardInfo.tileGradient,
                    boxShadow: activeCardInfo.tileShadow,
                  }}
                >
                  <img
                    src={activeCardInfo.icon}
                    className="w-[28px] h-[28px] shrink-0"
                    alt=""
                  />
                </div>

                <div className="space-y-1">
                  <h3 className="text-lg font-bold text-slate-800 tracking-tight">
                    {activeCardInfo.title}
                  </h3>
                  <span className="inline-block px-1.5 py-0.5 rounded-md bg-[#0B1F4D]/10 text-[#0B1F4D] text-[11px] font-bold uppercase tracking-[0.02em]">
                    Coming Soon
                  </span>
                </div>

                <p className="text-sm text-slate-500 max-w-sm leading-normal">
                  {getComingSoonExplanation(activeCardInfo.id)}
                </p>

                <div className="text-xs text-slate-400 border-t border-slate-100 pt-3 w-full max-w-sm">
                  This intelligence module is planned for a future Scholarivo release.
                </div>
              </div>
            ) : activeCardInfo.id === "top-2-percent-scientists" ? (
              <TopPercentResultPanel
                scholarProfile={scholarProfile}
                activeEdition={activeEdition}
                matchRecord={matchRecord}
                careerRecord={careerRecord}
                singleYearRecord={singleYearRecord}
                editionsList={editionsList}
                onConfirmMatch={handleConfirmMatch}
                onRejectMatch={handleRejectMatch}
                onScanStatus={handleScanStatus}
                isScanning={isScanning}
                readOnly={!canEditViewedScholar}
              />
            ) : (
              <ResearchIntelligenceDetail
                metric={activeMetricObj}
                googleScholarGrowth={citationGrowthGS}
                scopusGrowth={citationGrowthScopus}
              />
            )}
          </div>

          {/* Position Summary Column */}
          <div className="w-full">
            <PositionSummary data={data} scholarProfile={scholarProfile} />
          </div>
        </div>
      )}

      {/* How It Works Dialog */}
      <Dialog open={showHowItWorks} onOpenChange={setShowHowItWorks}>
        <DialogContent className="max-w-md w-full p-6 bg-white text-slate-900 rounded-2xl border-none">
          <DialogHeader className="border-b pb-3">
            <DialogTitle className="text-sm font-black text-slate-800 uppercase tracking-widest">
              How It Works
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3.5 my-4 text-xs leading-relaxed text-slate-600">
            <p>
              Results are generated from your verified <strong>Scholarivo profile data</strong> and approved institutional ranking datasets.
            </p>
            <p>
              Ranks are compared using regional benchmarking, while some analytics (such as Research Impact and Citations) are calculated or estimated based on projections.
            </p>
            <p className="bg-amber-50 text-amber-800 p-2.5 rounded-xl border border-amber-200/60 font-semibold">
              Estimated and projected values are always clearly labeled to reflect that they are mathematical predictions rather than verified external standings.
            </p>
            <p>
              Dataset references, update schedules, and sources are clearly detailed next to each metric.
            </p>
          </div>

          <div className="flex justify-end pt-2 border-t">
            <Button
              onClick={() => setShowHowItWorks(false)}
              className="bg-slate-950 hover:bg-slate-850 text-white font-bold text-xs h-9 px-4 rounded-xl"
            >
              Understand
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
