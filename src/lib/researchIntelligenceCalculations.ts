interface ImpactScoreResult {
  score: number;
  citationImpact: number;
  hIndexContribution: number;
  publicationQuality: number;
  scopusOutput: number;
  collaborationBreadth: number;
  researchConsistency: number;
  band: "Excellent Impact" | "Very High Impact" | "High Impact" | "Moderate Impact" | "Developing";
}

export function calculateResearchImpactScore(
  metrics: any,
  publications: any[],
  qualityResolutions?: Map<string | number, { currentSjr?: { quartile?: string } }>,
): ImpactScoreResult {
  const totalCitations = Number(metrics?.totalCitations || 0);
  const hIndex = Number(metrics?.hIndex || 0);
  const totalPubs = publications ? publications.length : Number(metrics?.totalPublications || 0);

  // 1. Citation Impact (30%): benchmark is 1000 citations for max points
  const citationImpactRaw = Math.min(100, (totalCitations / 1000) * 100);
  const citationImpact = citationImpactRaw * 0.3;

  // 2. h-index (20%): benchmark is 30 for max points
  const hIndexRaw = Math.min(100, (hIndex / 30) * 100);
  const hIndexContribution = hIndexRaw * 0.2;

  // 3. Publication Quality (20%): Q1/Q2 ratio
  // Count Q1/Q2 from publications if available
  let q1Count = Number(metrics?.q1Publications || 0);
  let q2Count = Number(metrics?.q2Publications || 0);
  if (publications && publications.length > 0) {
    q1Count = 0;
    q2Count = 0;
    publications.forEach((p) => {
      const currentQuartile = qualityResolutions?.get(p.id)?.currentSjr?.quartile;
      if (currentQuartile === "Q1") q1Count++;
      if (currentQuartile === "Q2") q2Count++;
    });
  }
  const qualityRatio = totalPubs > 0 ? (q1Count + q2Count) / totalPubs : 0;
  const qualityRaw = qualityRatio * 100;
  const publicationQuality = qualityRaw * 0.2;

  // 4. Scopus indexed output (10%): ratio of Scopus publications to total publications
  const scopusCount = Number(metrics?.scopusPublications || 0);
  const scopusRatio = totalPubs > 0 ? scopusCount / totalPubs : 0;
  const scopusRaw = Math.min(100, scopusRatio * 100);
  const scopusOutput = scopusRaw * 0.1;

  // 5. Collaboration Breadth (10%): number of collaboration countries
  const countries = metrics?.collaborationCountries || [];
  const countriesCount = Array.isArray(countries) ? countries.length : 0;
  const collaborationRaw = Math.min(100, (countriesCount / 10) * 100);
  const collaborationBreadth = collaborationRaw * 0.1;

  // 6. Research Consistency (10%): total publications benchmark of 40
  const consistencyRaw = Math.min(100, (totalPubs / 40) * 100);
  const researchConsistency = consistencyRaw * 0.1;

  const totalScore = parseFloat(
    (
      citationImpact +
      hIndexContribution +
      publicationQuality +
      scopusOutput +
      collaborationBreadth +
      researchConsistency
    ).toFixed(1)
  );

  let band: "Excellent Impact" | "Very High Impact" | "High Impact" | "Moderate Impact" | "Developing" = "Developing";
  if (totalScore >= 80) band = "Excellent Impact";
  else if (totalScore >= 60) band = "Very High Impact";
  else if (totalScore >= 45) band = "High Impact";
  else if (totalScore >= 25) band = "Moderate Impact";

  return {
    score: totalScore,
    citationImpact: parseFloat(citationImpactRaw.toFixed(1)),
    hIndexContribution: parseFloat(hIndexRaw.toFixed(1)),
    publicationQuality: parseFloat(qualityRaw.toFixed(1)),
    scopusOutput: parseFloat(scopusRaw.toFixed(1)),
    collaborationBreadth: parseFloat(collaborationRaw.toFixed(1)),
    researchConsistency: parseFloat(consistencyRaw.toFixed(1)),
    band,
  };
}

export interface ProjectionScenario {
  year1: number;
  year3: number;
  yearlyCitations: { [year: string]: number };
}

export interface CitationProjectionResult {
  current: number;
  conservative: ProjectionScenario;
  expected: ProjectionScenario;
  strong: ProjectionScenario;
  growthRate: number; // percentage (e.g. 15 for 15% annual growth)
}

export function calculateCitationProjection(
  currentCitations: number,
  growthHistory: any[] // array of { year, citations }
): CitationProjectionResult {
  const currentVal = Number(currentCitations || 0);

  // Compute growth rates from history
  let avgRate = 0.15; // default 15% annual growth rate if no history is present
  const validHistory = growthHistory
    .filter((h) => h && h.year && h.citations !== "" && !isNaN(Number(h.citations)))
    .map((h) => ({ year: Number(h.year), citations: Number(h.citations) }))
    .sort((a, b) => a.year - b.year);

  if (validHistory.length >= 2) {
    const rates: number[] = [];
    for (let i = 1; i < validHistory.length; i++) {
      const prev = validHistory[i - 1].citations;
      const curr = validHistory[i].citations;
      if (prev > 0) {
        rates.push((curr - prev) / prev);
      }
    }
    if (rates.length > 0) {
      const sum = rates.reduce((acc, r) => acc + r, 0);
      avgRate = sum / rates.length;
    }
  }

  // Minimum & Maximum growth rate safeguards (5% to 50%)
  avgRate = Math.max(0.05, Math.min(0.50, avgRate));

  const currentYear = new Date().getFullYear();

  const generateScenario = (rate: number): ProjectionScenario => {
    const yr1 = Math.round(currentVal * (1 + rate));
    const yr3 = Math.round(currentVal * Math.pow(1 + rate, 3));
    
    const yearlyCitations: { [year: string]: number } = {};
    for (let offset = 0; offset <= 3; offset++) {
      yearlyCitations[String(currentYear + offset)] = Math.round(currentVal * Math.pow(1 + rate, offset));
    }
    
    return {
      year1: yr1,
      year3: yr3,
      yearlyCitations,
    };
  };

  return {
    current: currentVal,
    conservative: generateScenario(avgRate * 0.6), // conservative is 60% of expected rate
    expected: generateScenario(avgRate),
    strong: generateScenario(avgRate * 1.4), // strong is 140% of expected rate
    growthRate: parseFloat((avgRate * 100).toFixed(1)),
  };
}
