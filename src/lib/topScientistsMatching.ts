import type { ScientistAuthorRecord } from "./researchIntelligenceDatasetRepository";

/**
 * Normalise strings for comparison (remove punctuation, lower case, collapse spaces)
 */
export function normaliseCompareString(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Split a name into tokens for intersection checks
 */
export function getNameTokens(name: string): string[] {
  return normaliseCompareString(name)
    .split(" ")
    .filter(t => t.length > 1); // ignore single letter initials for overlap
}

/**
 * Check match variant variants
 */
export function evaluateNameSimilarity(scholarName: string, datasetName: string): { matches: boolean; score: number } {
  const sNorm = normaliseCompareString(scholarName);
  const dNorm = normaliseCompareString(datasetName);

  if (sNorm === dNorm) {
    return { matches: true, score: 1.0 };
  }

  // Check reversed name (e.g. Surname, GivenName vs GivenName Surname)
  const dParts = dNorm.split(" ");
  const sParts = sNorm.split(" ");

  if (dParts.length === 2 && sParts.length === 2) {
    if (dParts[0] === sParts[1] && dParts[1] === sParts[0]) {
      return { matches: true, score: 0.95 };
    }
  }

  // Check intersection of tokens
  const sTokens = getNameTokens(scholarName);
  const dTokens = getNameTokens(datasetName);

  if (sTokens.length === 0 || dTokens.length === 0) {
    return { matches: false, score: 0.0 };
  }

  const intersection = sTokens.filter(t => dTokens.includes(t));
  const unionSize = new Set([...sTokens, ...dTokens]).size;
  const jaccard = intersection.length / unionSize;

  // If we share at least all main tokens or have a high Jaccard coefficient
  if (jaccard >= 0.5 || (sTokens.length > 1 && intersection.length === Math.min(sTokens.length, dTokens.length))) {
    return { matches: true, score: 0.5 + jaccard * 0.4 };
  }

  return { matches: false, score: 0.0 };
}

/**
 * Evaluates institution matches
 */
export function evaluateInstitutionSimilarity(scholarInst: string, datasetInst: string): { matches: boolean; score: number } {
  const sNorm = normaliseCompareString(scholarInst);
  const dNorm = normaliseCompareString(datasetInst);

  if (!sNorm || !dNorm) return { matches: false, score: 0 };
  if (sNorm === dNorm) return { matches: true, score: 1.0 };

  // Fuzzy check: e.g. "Management and Science University" vs "management & science univ"
  const sTokens = sNorm.split(" ");
  const dTokens = dNorm.split(" ");
  const intersection = sTokens.filter(t => dTokens.includes(t) && t.length > 2); // ignore small words like and/of/univ
  
  if (intersection.length >= 2) {
    return { matches: true, score: 0.8 };
  }

  return { matches: false, score: 0 };
}

interface MatchInputs {
  scholarProfile: {
    fullName: string;
    alternativeNames?: string[];
    citationName?: string;
    institution?: string;
    country?: string;
    orcid?: string;
    scopusId?: string;
    researchAreas?: string[];
    firstPublicationYear?: number;
  };
  record: ScientistAuthorRecord;
}

export function calculateMatchConfidence(inputs: MatchInputs): {
  isMatch: boolean;
  confidence: number;
  method: string;
  matchedFields: string[];
  unmatchedFields: string[];
} {
  const { scholarProfile, record } = inputs;
  const matchedFields: string[] = [];
  const unmatchedFields: string[] = [];

  // 1. Stable author identifier exact matches
  if (scholarProfile.orcid && record.orcid && scholarProfile.orcid === record.orcid) {
    return {
      isMatch: true,
      confidence: 1.0,
      method: "ORCID Exact Match",
      matchedFields: ["orcid"],
      unmatchedFields: []
    };
  }

  if (scholarProfile.scopusId && record.scopusAuthorId && scholarProfile.scopusId === record.scopusAuthorId) {
    return {
      isMatch: true,
      confidence: 1.0,
      method: "Scopus Author ID Exact Match",
      matchedFields: ["scopusAuthorId"],
      unmatchedFields: []
    };
  }

  // 2. Evaluate Name Sim
  let bestNameMatch = evaluateNameSimilarity(scholarProfile.fullName, record.authFull);
  
  if (scholarProfile.alternativeNames) {
    for (const alt of scholarProfile.alternativeNames) {
      const match = evaluateNameSimilarity(alt, record.authFull);
      if (match.score > bestNameMatch.score) {
        bestNameMatch = match;
      }
    }
  }
  if (scholarProfile.citationName) {
    const match = evaluateNameSimilarity(scholarProfile.citationName, record.authFull);
    if (match.score > bestNameMatch.score) {
      bestNameMatch = match;
    }
  }

  if (!bestNameMatch.matches) {
    return {
      isMatch: false,
      confidence: 0,
      method: "No Match",
      matchedFields: [],
      unmatchedFields: ["fullName"]
    };
  }

  matchedFields.push("fullName");

  // 3. Institution match
  const instMatch = evaluateInstitutionSimilarity(scholarProfile.institution || "", record.institutionName);
  if (instMatch.matches) {
    matchedFields.push("institution");
  } else {
    unmatchedFields.push("institution");
  }

  // 4. Country match
  const countryMatch = scholarProfile.country && record.country && 
    normaliseCompareString(scholarProfile.country) === normaliseCompareString(record.country);
  if (countryMatch) {
    matchedFields.push("country");
  } else {
    unmatchedFields.push("country");
  }

  // 5. Research Field / Areas match
  let fieldMatch = false;
  if (scholarProfile.researchAreas && record.primaryField) {
    const rfNorm = record.primaryField.toLowerCase();
    fieldMatch = scholarProfile.researchAreas.some(area => 
      rfNorm.includes(area.toLowerCase()) || area.toLowerCase().includes(rfNorm)
    );
  }
  if (fieldMatch) {
    matchedFields.push("researchAreas");
  } else {
    unmatchedFields.push("researchAreas");
  }

  // Compute confidence scenarios
  // Scenario A: Name match + Institution + Country
  if (bestNameMatch.score >= 0.9 && instMatch.score >= 0.9 && countryMatch) {
    return {
      isMatch: true,
      confidence: 0.95,
      method: "Exact Name, Institution & Country Match",
      matchedFields,
      unmatchedFields
    };
  }

  // Scenario B: Name match + Fuzzy Institution + Field Match
  if (bestNameMatch.score >= 0.8 && instMatch.matches && fieldMatch) {
    return {
      isMatch: true,
      confidence: 0.85,
      method: "Fuzzy Name & Institution Match with Field Verify",
      matchedFields,
      unmatchedFields
    };
  }

  // Scenario C: Name match + Country + Field Match
  if (bestNameMatch.score >= 0.8 && countryMatch && fieldMatch) {
    return {
      isMatch: true,
      confidence: 0.75,
      method: "Fuzzy Name & Country Match with Field Verify",
      matchedFields,
      unmatchedFields
    };
  }

  // Scenario D: Name Match + Country + Publication Period overlap
  const periodMatch = scholarProfile.firstPublicationYear && record.firstPublicationYear &&
    Math.abs(scholarProfile.firstPublicationYear - record.firstPublicationYear) <= 5;
  
  if (bestNameMatch.score >= 0.8 && countryMatch && periodMatch) {
    matchedFields.push("firstPublicationYear");
    return {
      isMatch: true,
      confidence: 0.70,
      method: "Name & Country Match with Publication Period Verify",
      matchedFields,
      unmatchedFields
    };
  }

  // Standard fallback scenario (manual review required)
  const confidence = bestNameMatch.score * 0.4 + (instMatch.score * 0.3) + (countryMatch ? 0.2 : 0) + (fieldMatch ? 0.1 : 0);
  
  return {
    isMatch: confidence >= 0.45,
    confidence: Number(confidence.toFixed(2)),
    method: "Potential Name Match (Requires Review)",
    matchedFields,
    unmatchedFields
  };
}
