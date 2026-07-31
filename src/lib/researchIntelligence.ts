import type { ResearchIntelligenceData, ResearchIntelligenceSettings } from "../types/researchIntelligence";
import { calculateCitationProjection } from "./researchIntelligenceCalculations";

const DEFAULT_SETTINGS: ResearchIntelligenceSettings = {
  showPublicly: true,
  showImpactScore: true,
  showProjection: true,
  showUnavailable: false,
  allowShareLinks: true,
  allowImageDownload: true,
  allowPdfDownload: true,
  cardOrder: [
    "journal-portfolio-quality",
    "research-momentum",
    "citation-projection",
    "top-2-percent-scientists",
    "open-benchmark",
    "institution-benchmark",
    "scholarivo-research-intelligence-score",
    "global-rank"
  ],
  cardVisibility: {
    "journal-portfolio-quality": true,
    "research-momentum": true,
    "citation-projection": true,
    "top-2-percent-scientists": true,
    "open-benchmark": true,
    "institution-benchmark": true,
    "scholarivo-research-intelligence-score": true,
    "global-rank": true
  }
};

export function getResearchIntelligenceSettings(): ResearchIntelligenceSettings {
  const saved = localStorage.getItem("scholarivo_research_intelligence_settings");
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      return {
        ...DEFAULT_SETTINGS,
        ...parsed,
        // Make sure nested structures or arrays are safely fallback-merged
        cardOrder: parsed.cardOrder || DEFAULT_SETTINGS.cardOrder,
        cardVisibility: {
          ...DEFAULT_SETTINGS.cardVisibility,
          ...parsed.cardVisibility
        }
      };
    } catch (e) {
      return DEFAULT_SETTINGS;
    }
  }
  return DEFAULT_SETTINGS;
}

export function saveResearchIntelligenceSettings(settings: ResearchIntelligenceSettings) {
  localStorage.setItem("scholarivo_research_intelligence_settings", JSON.stringify(settings));
}

export function getResearchIntelligenceData(
  _scholarProfile: any,
  researchMetrics: any,
  _publications: any[],
  citationGrowthGS: any[],
  _citationGrowthScopus: any[]
): ResearchIntelligenceData {
  const formattedToday = new Date().toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  // Calculate Citation Projections
  const totalGSCitations = Number(researchMetrics?.totalCitations || 0);
  const totalScopusCitations = Number(researchMetrics?.scopusTotalCitations || 0);
  const gsProjection = calculateCitationProjection(totalGSCitations, citationGrowthGS);

  const hasCitationsData = totalGSCitations > 0 || totalScopusCitations > 0;

  return {
    journalPortfolioQuality: {
      id: "journal-portfolio-quality",
      title: "Journal Portfolio Quality",
      status: "Calculated",
      value: "Ready for setup",
      displayValue: "Ready for setup",
      percentile: null,
      topPercentage: null,
      totalPopulation: null,
      previousValue: null,
      change: null,
      source: "Based on verified publication quality",
      sourceYear: new Date().getFullYear(),
      lastUpdated: formattedToday,
      methodology: "Analyzes the balance of your publishing outlets across SCImago Quartiles (Q1, Q2, Q3, Q4) and Scopus indexed databases.",
      isVerified: false,
      isEstimated: true,
      details: {
        about: "Evaluates publication quartile distribution.",
        benchmarks: "Matches with verified SCImago ranking years.",
        scope: "Publication quality index"
      }
    },
    researchMomentum: {
      id: "research-momentum",
      title: "Research Momentum",
      status: "Calculated",
      value: "Ready for setup",
      displayValue: "Ready for setup",
      percentile: null,
      topPercentage: null,
      totalPopulation: null,
      previousValue: null,
      change: null,
      source: "Tracks citation and publication growth",
      sourceYear: new Date().getFullYear(),
      lastUpdated: formattedToday,
      methodology: "Calculates growth velocity using multi-year publication rates and citation accumulation pace over time.",
      isVerified: false,
      isEstimated: true,
      details: {
        about: "Tracks rate of citation and document accumulation.",
        benchmarks: "Compares current year velocity against past years.",
        scope: "Momentum index"
      }
    },
    citationProjection: {
      id: "citation-projection",
      title: "Citation Projection",
      status: "Projection",
      value: hasCitationsData ? gsProjection.conservative.year1 : "Ready for setup",
      displayValue: hasCitationsData ? `${gsProjection.expected.year1.toLocaleString()}` : "Ready for setup",
      percentile: null,
      topPercentage: null,
      totalPopulation: null,
      previousValue: hasCitationsData ? (totalGSCitations || totalScopusCitations) : null,
      change: hasCitationsData ? (gsProjection.expected.year1 - (totalGSCitations || totalScopusCitations)) : null,
      source: "Forecasts future citation development",
      sourceYear: new Date().getFullYear(),
      lastUpdated: formattedToday,
      methodology: "Calculates conservative, expected, and strong growth trajectories based on historical yearly citation statistics, applying safeguards to prevent anomalous predictions.",
      isVerified: false,
      isEstimated: true,
      details: {
        about: "Uses weighted growth rates from your citation history to forecast your citation accumulation over a 1-year and 3-year horizon.",
        benchmarks: "Extrapolated from historical Google Scholar and Scopus citation growth patterns.",
        scope: "Predictive model"
      }
    },
    top2PercentScientists: {
      id: "top-2-percent-scientists",
      title: "Top 2% Scientists",
      status: "Verified",
      value: "Dataset required",
      displayValue: "Dataset required",
      percentile: null,
      topPercentage: null,
      totalPopulation: null,
      previousValue: null,
      change: null,
      source: "Annual Top 2% dataset needed",
      sourceYear: new Date().getFullYear(),
      lastUpdated: formattedToday,
      methodology: "Matches your standardized citation indicators against the Stanford/Elsevier global database for top 2% scientists.",
      isVerified: false,
      isEstimated: false,
      details: {
        about: "Standardized citation metric checking against the global top 2% list.",
        benchmarks: "Stanford/Elsevier database benchmarks.",
        scope: "Stanford Top 2% list"
      }
    },
    openBenchmark: {
      id: "open-benchmark",
      title: "Open Benchmark",
      status: "Data unavailable",
      value: "Coming soon",
      displayValue: "Coming soon",
      percentile: null,
      topPercentage: null,
      totalPopulation: null,
      previousValue: null,
      change: null,
      source: "Open scholarly benchmarking",
      sourceYear: new Date().getFullYear(),
      lastUpdated: formattedToday,
      methodology: "Future benchmarking using approved open scholarly datasets.",
      isVerified: false,
      isEstimated: false,
      details: {
        about: "Future benchmarking using approved open scholarly datasets.",
        benchmarks: "Open database index.",
        scope: "Benchmarking"
      }
    },
    institutionBenchmark: {
      id: "institution-benchmark",
      title: "Institution Benchmark",
      status: "Data unavailable",
      value: "Coming soon",
      displayValue: "Coming soon",
      percentile: null,
      topPercentage: null,
      totalPopulation: null,
      previousValue: null,
      change: null,
      source: "Institution-level comparison",
      sourceYear: new Date().getFullYear(),
      lastUpdated: formattedToday,
      methodology: "Future comparison with verified researchers linked to the same institution.",
      isVerified: false,
      isEstimated: false,
      details: {
        about: "Future comparison with verified researchers linked to the same institution.",
        benchmarks: "Home institution scholar datasets.",
        scope: "Institutional comparison"
      }
    },
    scholarivoResearchIntelligenceScore: {
      id: "scholarivo-research-intelligence-score",
      title: "Scholarivo Research Intelligence Score",
      status: "Data unavailable",
      value: "Coming soon",
      displayValue: "Coming soon",
      percentile: null,
      topPercentage: null,
      totalPopulation: null,
      previousValue: null,
      change: null,
      source: "Scholarivo composite intelligence score",
      sourceYear: new Date().getFullYear(),
      lastUpdated: formattedToday,
      methodology: "A future Scholarivo composite score based on verified research impact indicators.",
      isVerified: false,
      isEstimated: true,
      details: {
        about: "A future Scholarivo composite score based on verified research impact indicators.",
        benchmarks: "Verified Scholarivo composite metrics.",
        scope: "Intelligence score"
      }
    },
    globalRank: {
      id: "global-rank",
      title: "Global Rank",
      status: "Data unavailable",
      value: "Coming soon",
      displayValue: "Coming soon",
      percentile: null,
      topPercentage: null,
      totalPopulation: null,
      previousValue: null,
      change: null,
      source: "Defensible global ranking benchmark",
      sourceYear: new Date().getFullYear(),
      lastUpdated: formattedToday,
      methodology: "Global ranking will be introduced only when sufficient and defensible benchmark coverage is available.",
      isVerified: false,
      isEstimated: false,
      details: {
        about: "Global ranking will be introduced only when sufficient and defensible benchmark coverage is available.",
        benchmarks: "Uses datasets comparing active researchers worldwide.",
        scope: "Global scale comparison"
      }
    }
  };
}
