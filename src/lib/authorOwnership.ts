export const normalizePersonName = (name: string): string => {
  if (!name) return "";
  let clean = name.toLowerCase().trim();
  // Remove academic titles/prefixes
  clean = clean.replace(/\b(dr|prof|professor|mr|ms|mrs|phd|md)\b\.?/gi, "");
  // Replace punctuation with spaces
  clean = clean.replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g, " ");
  // Remove duplicate spaces
  clean = clean.replace(/\s+/g, " ").trim();
  return clean;
};

export const generateNameTokens = (name: string): string[] => {
  return normalizePersonName(name).split(" ").filter(Boolean);
};

export const parsePublicationAuthors = (authorsInput: any): string[] => {
  if (!authorsInput) return [];
  
  if (Array.isArray(authorsInput)) {
    return authorsInput.map(s => String(s || "").trim()).filter(Boolean);
  }

  if (typeof authorsInput === "string") {
    // Semicolon separator
    if (authorsInput.includes(";")) {
      return authorsInput.split(";").map(s => s.trim()).filter(Boolean);
    }
    
    // Comma separator with smart initials/surname grouping
    const parts = authorsInput.split(",").map(s => s.trim()).filter(Boolean);
    const parsed: string[] = [];
    let temp = "";
    
    for (const p of parts) {
      if (!temp) {
        temp = p;
      } else {
        const clean = p.replace(/\./g, "").trim();
        if (clean.length <= 2 || (clean.length === 3 && /^[A-Z\s]+$/i.test(clean))) {
          temp = `${temp}, ${p}`;
        } else {
          parsed.push(temp);
          temp = p;
        }
      }
    }
    if (temp) {
      parsed.push(temp);
    }
    return parsed;
  }

  return [];
};

export const getPublicationAuthorsList = (pub: any): string[] => {
  if (!pub) return [];
  const fields = [
    pub.authors,
    pub.author,
    pub.authorNames,
    pub.authorFullNames,
    pub.creators,
    pub.contributors
  ];
  for (const f of fields) {
    if (f) {
      const list = parsePublicationAuthors(f);
      if (list.length > 0) return list;
    }
  }
  return [];
};

const getScholarNames = (profile: any): string[] => {
  const list = new Set<string>();
  if (!profile) return [];
  
  if (profile.fullName) list.add(profile.fullName);
  if (profile.name) list.add(profile.name);
  if (profile.displayName) list.add(profile.displayName);
  if (profile.currentUser?.name) list.add(profile.currentUser.name);
  if (profile.publicationNameVariants && Array.isArray(profile.publicationNameVariants)) {
    profile.publicationNameVariants.forEach((v: string) => {
      if (v) list.add(v);
    });
  }
  return Array.from(list);
};

const checkAlignment = (tokensA: string[], tokensB: string[]) => {
  if (tokensA.length === 0 || tokensB.length === 0) {
    return { exactMatches: 0, initialMatches: 0, totalMatched: 0 };
  }
  let matchCount = 0;
  let initialMatchCount = 0;
  const matchedB = new Set<number>();
  
  for (let i = 0; i < tokensA.length; i++) {
    const ta = tokensA[i];
    let found = false;
    
    // Try exact match
    for (let j = 0; j < tokensB.length; j++) {
      if (matchedB.has(j)) continue;
      const tb = tokensB[j];
      if (ta === tb) {
        matchCount++;
        matchedB.add(j);
        found = true;
        break;
      }
    }
    
    if (!found) {
      // Try initial match
      for (let j = 0; j < tokensB.length; j++) {
        if (matchedB.has(j)) continue;
        const tb = tokensB[j];
        if (ta.length === 1 && tb.startsWith(ta)) {
          initialMatchCount++;
          matchedB.add(j);
          found = true;
          break;
        } else if (tb.length === 1 && ta.startsWith(tb)) {
          initialMatchCount++;
          matchedB.add(j);
          found = true;
          break;
        }
      }
    }
  }
  
  return {
    exactMatches: matchCount,
    initialMatches: initialMatchCount,
    totalMatched: matchCount + initialMatchCount
  };
};

export const scoreSingleNameMatch = (
  authorName: string, 
  scholarName: string
): { confidence: number; matchedName: string; reason: string } => {
  const authNorm = normalizePersonName(authorName);
  const scholNorm = normalizePersonName(scholarName);

  if (!authNorm || !scholNorm) {
    return { confidence: 0, matchedName: "", reason: "Empty name comparison" };
  }

  // 1. Exact normalized match (100)
  if (authNorm === scholNorm) {
    return { confidence: 100, matchedName: authorName, reason: "Exact approved variation match" };
  }

  const authTokens = authNorm.split(" ").filter(Boolean);
  const scholTokens = scholNorm.split(" ").filter(Boolean);

  // 2. Reversed order match (95)
  const sortedAuth = [...authTokens].sort().join(" ");
  const sortedSchol = [...scholTokens].sort().join(" ");
  if (sortedAuth === sortedSchol && authTokens.length > 1) {
    return { confidence: 95, matchedName: authorName, reason: "Exact full-name reversed order match" };
  }

  const alignment = checkAlignment(authTokens, scholTokens);
  const { exactMatches, initialMatches, totalMatched } = alignment;

  // 3. Full given name and surname match after punctuation removal (90)
  if (exactMatches === authTokens.length && authTokens.length >= 2) {
    return { confidence: 90, matchedName: authorName, reason: "Full given name and surname match" };
  }

  // 4. Initials plus surname plus middle initials / supporting tokens (80 to 89)
  if (totalMatched === authTokens.length && exactMatches >= 1 && authTokens.length >= 3) {
    return { confidence: 85, matchedName: authorName, reason: "Initials plus surname and supporting tokens match" };
  }

  // 5. Only initials and surname match (NEEDS_REVIEW - 70)
  if (totalMatched === authTokens.length && exactMatches === 1 && initialMatches === 1) {
    return { confidence: 70, matchedName: authorName, reason: "Only initials and surname match" };
  }

  // 6. Abbreviated name partial match (NEEDS_REVIEW - 65)
  if (exactMatches >= 1 && totalMatched >= 2) {
    return { confidence: 65, matchedName: authorName, reason: "Abbreviated name partial match" };
  }

  // 7. Single token match (BLOCKED - 50)
  if (exactMatches === 1 && authTokens.length === 1) {
    return { confidence: 50, matchedName: authorName, reason: "Match uses only one common token" };
  }

  return { confidence: 0, matchedName: "", reason: "No significant match found" };
};

export const verifyAuthorOwnership = (publication: any, profile: any) => {
  const authorsList = getPublicationAuthorsList(publication);
  
  if (authorsList.length === 0) {
    return {
      status: "BLOCKED" as const,
      confidence: 0,
      reason: "Author list is missing or empty"
    };
  }

  const scholarNames = getScholarNames(profile);
  if (scholarNames.length === 0) {
    return {
      status: "BLOCKED" as const,
      confidence: 0,
      reason: "Scholar identity name is missing in profile"
    };
  }

  let bestStatus: "VERIFIED" | "NEEDS_REVIEW" | "BLOCKED" = "BLOCKED";
  let bestConfidence = 0;
  let bestMatchedAuthor = "";
  let bestMatchedNameVariant = "";
  let bestReason = "No matching author name found";

  for (const author of authorsList) {
    for (const scholarName of scholarNames) {
      const result = scoreSingleNameMatch(author, scholarName);
      
      let status: "VERIFIED" | "NEEDS_REVIEW" | "BLOCKED" = "BLOCKED";
      if (result.confidence >= 80) {
        status = "VERIFIED";
      } else if (result.confidence >= 60) {
        status = "NEEDS_REVIEW";
      }

      if (result.confidence > bestConfidence) {
        bestConfidence = result.confidence;
        bestStatus = status;
        bestMatchedAuthor = author;
        bestMatchedNameVariant = scholarName;
        bestReason = result.reason;
      }
    }
  }

  return {
    status: bestStatus,
    confidence: bestConfidence,
    matchedAuthor: bestMatchedAuthor || undefined,
    matchedNameVariant: bestMatchedNameVariant || undefined,
    reason: bestReason
  };
};
