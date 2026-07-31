export interface IntelligenceMetricHistory {
  year: number;
  value: number;
  percentile?: number;
}

export interface IntelligenceMetricDetails {
  about?: string;
  benchmarks?: string;
  scope?: string;
}

export interface IntelligenceMetric {
  id: string;
  title: string;
  status: "Verified" | "Calculated" | "Estimated" | "Projection" | "Data unavailable";
  value: number | string | null;
  displayValue: string;
  percentile: number | null;
  topPercentage: number | null;
  totalPopulation: number | null;
  previousValue: number | string | null;
  change: number | null;
  source: string;
  sourceYear: number | null;
  lastUpdated: string;
  methodology: string;
  isVerified: boolean;
  isEstimated: boolean;
  details: IntelligenceMetricDetails;
  history?: IntelligenceMetricHistory[];
}

export interface ResearchIntelligenceData {
  journalPortfolioQuality: IntelligenceMetric;
  researchMomentum: IntelligenceMetric;
  citationProjection: IntelligenceMetric;
  top2PercentScientists: IntelligenceMetric;
  openBenchmark: IntelligenceMetric;
  institutionBenchmark: IntelligenceMetric;
  scholarivoResearchIntelligenceScore: IntelligenceMetric;
  globalRank: IntelligenceMetric;
}

export interface ResearchIntelligenceSettings {
  showPublicly: boolean;
  showImpactScore: boolean;
  showProjection: boolean;
  showUnavailable: boolean;
  allowShareLinks: boolean;
  allowImageDownload: boolean;
  allowPdfDownload: boolean;
  cardOrder?: string[];
  cardVisibility?: Record<string, boolean>;
}
