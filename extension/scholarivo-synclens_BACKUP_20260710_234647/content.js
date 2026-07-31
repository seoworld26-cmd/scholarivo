const cleanSourceTitle = (value, warnings = []) => {
  let val = value ? String(value) : "";
  if (!val) return "";

  // 1. camelCase separator
  val = val.replace(/([a-z])([A-Z])/g, '$1 $2');

  // 2. Remove URLs, DOIs, Amazon links
  const urlPattern = /(https?:\/\/[^\s,]+|www\.[^\s,]+)/gi;
  val = val.replace(urlPattern, '');

  // 3. Remove leading or inline ranking/badge tags
  // SJR/ranking fragments, ABDC, ABS, ExCITATION, flag emojis, plus symbols
  val = val.replace(/\b\d+\.\d+Q[1-4]SJR\b/gi, '');
  val = val.replace(/\b\d+\.\d+\s*SJR\b/gi, '');
  val = val.replace(/\bSJR\b/gi, '');
  val = val.replace(/\b(NANAABDC|NAABS|ABDC|ABS|ExCITATION)\b/gi, '');
  
  // Remove leading NA, Q1-Q4, A, B badges
  val = val.replace(/^NA(?=[A-Z\s]|$)/, '');
  val = val.replace(/^Q[1-4](?=\s|$)/, '');
  val = val.replace(/^[AB](\*?)(?=\s|$)/, '');
  
  // Remove plus symbols
  val = val.replace(/\+/g, '');

  // 4. Remove Google Scholar UI words
  const uiWords = /\b(Save|Cite|Cited by|Related articles|View all|Show more)\b/gi;
  val = val.replace(uiWords, '');

  // 5. Remove country flag symbols
  const flagPattern = /[\uD83C][\uDDE6-\uDDFF][\uD83C][\uDDE6-\uDDFF]|[\uD83C][\uDDE6-\uDDFF]/g;
  val = val.replace(flagPattern, '');
  const emojiPattern = /[\uD83C-\uDDBF\uD83D-\uDFFF\u2600-\u27BF]/g;
  val = val.replace(emojiPattern, '');

  // 6. Fix repeated source names
  val = val.replace(/(.{4,})\1/g, '$1');
  val = val.replace(/\b(\w{3,})\s+\1\b/g, '$1');

  // 7. Trim extra spaces and repeated separators
  val = val.replace(/\s+/g, ' ');
  val = val.replace(/^[\s,.\-/]+|[\s,.\-/]+$/g, '').trim();

  // 8. Dirty sourceTitle detection:
  // If it still contains any of the dirty substrings, clean it fully to empty and add warning
  const dirtyWords = ["Q1", "Q2", "Q3", "Q4", "SJR", "NAABS", "NANAABDC", "http", "amazon.com", "citation_for_view"];
  const lowerVal = val.toLowerCase();
  const hasDirty = dirtyWords.some(w => lowerVal.includes(w.toLowerCase()));
  
  if (hasDirty) {
    warnings.push("Removed dirty sourceTitle containing ranking/URL segments: " + val);
    return "";
  }

  // 9. Meaningless check (mostly URL or meaningless, e.g. no letters)
  const letterCount = (val.match(/[a-zA-Z]/g) || []).length;
  if (letterCount < 3) {
    if (val) {
      warnings.push("Removed meaningless sourceTitle: " + val);
    }
    return "";
  }

  return val;
};

const parseSourceMetadata = (rawLine) => {
  const result = {
    sourceTitle: "",
    volume: "",
    issue: "",
    pages: "",
    articleNumber: "",
    year: "",
    warnings: []
  };
  
  if (!rawLine) return result;
  
  let line = rawLine.trim();
  
  // 1. Try to extract year from the end of the line, e.g. ", 2026" or " 2026"
  const yearMatch = line.match(/(?:,|\s)\s*([12][0-9]{3})\s*$/);
  if (yearMatch) {
    result.year = yearMatch[1];
    line = line.substring(0, yearMatch.index).trim();
  }
  
  // 2. Try to extract volume and issue in parentheses, e.g. " 10 (1)" or " Vol 27 (3)" or " 18 (3)"
  const volIssueMatch = line.match(/(?:Vol\s*|Volume\s*)?(\d+)\s*\((\d+)\)/i);
  if (volIssueMatch) {
    result.volume = volIssueMatch[1];
    result.issue = volIssueMatch[2];
    result.sourceTitle = line.substring(0, volIssueMatch.index).trim();
    
    let remaining = line.substring(volIssueMatch.index + volIssueMatch[0].length).trim();
    remaining = remaining.replace(/^[\s,]+|[\s,]+$/g, '').trim();
    
    if (remaining) {
      if (remaining.match(/^\d+[-–]\d+$/)) {
        result.pages = remaining;
      } else if (remaining.match(/^\d+$/)) {
        if (remaining.length >= 4) {
          result.articleNumber = remaining;
        } else {
          result.pages = remaining;
        }
      } else {
        result.warnings.push("Unparsed remaining metadata: " + remaining);
      }
    }
  } else {
    // Volume & pages without issue, e.g. " 1232, 399-408"
    const volPagesMatch = line.match(/(?:Vol\s*|Volume\s*)?(\d+)\s*,\s*(\d+[-–]\d+)/i);
    if (volPagesMatch) {
      result.volume = volPagesMatch[1];
      result.pages = volPagesMatch[2];
      result.sourceTitle = line.substring(0, volPagesMatch.index).trim();
    } else {
      // Pages only, e.g. ", 39-68"
      const pagesMatch = line.match(/,\s*(\d+[-–]\d+)\s*$/);
      if (pagesMatch) {
        result.pages = pagesMatch[1];
        result.sourceTitle = line.substring(0, pagesMatch.index).trim();
      } else {
        // Volume only, e.g. " Vol 10" or " 10"
        const volMatch = line.match(/(?:Vol\s*|Volume\s*)\s*(\d+)\s*$/i);
        if (volMatch) {
          result.volume = volMatch[1];
          result.sourceTitle = line.substring(0, volMatch.index).trim();
        } else {
          result.sourceTitle = line;
        }
      }
    }
  }
  
  result.sourceTitle = result.sourceTitle.replace(/^[\s,.\-/]+|[\s,.\-/]+$/g, '').trim();
  
  return result;
};

const getProfileName = () => {
  const nameEl = document.getElementById("gsc_prf_in");
  return nameEl ? nameEl.textContent.trim() : "";
};

const getProfileMetrics = () => {
  const metrics = {
    totalCitations: null,
    hIndex: null,
    i10Index: null,
    sinceYear: null,
    sinceCitations: null,
    sinceHIndex: null,
    sinceI10Index: null,
    extractedAt: new Date().toISOString(),
    source: "Google Scholar"
  };
  
  try {
    // 1. Find the cited-by table by searching all tables on the page for "Citations", "h-index", "i10-index"
    const tables = Array.from(document.querySelectorAll("table, #gsc_rsb_st, .gsc_rsb_table"));
    let targetTable = null;
    for (const tab of tables) {
      const text = (tab.textContent || "").toLowerCase();
      if (text.includes("citations") && text.includes("h-index")) {
        targetTable = tab;
        break;
      }
    }

    if (targetTable) {
      // Find year from table header
      const headers = Array.from(targetTable.querySelectorAll("th, td, .gsc_rsb_sth"));
      headers.forEach(h => {
        const txt = h.textContent.trim();
        const yearMatch = txt.match(/\b(20\d{2})\b/);
        if (yearMatch) {
          metrics.sinceYear = parseInt(yearMatch[1]);
        }
      });

      // Scan rows
      const rows = Array.from(targetTable.querySelectorAll("tr, .gsc_rsb_tr"));
      rows.forEach(row => {
        const cells = Array.from(row.querySelectorAll("td, th, .gsc_rsb_sc"));
        if (cells.length >= 2) {
          const label = cells[0].textContent.trim().toLowerCase();
          
          // Find all numbers in the rest of the cells
          const numbers = [];
          for (let c = 1; c < cells.length; c++) {
            const val = parseInt(cells[c].textContent.trim().replace(/,/g, ''));
            if (!isNaN(val)) {
              numbers.push(val);
            }
          }

          if (label.includes("citations")) {
            if (numbers.length >= 1) metrics.totalCitations = numbers[0];
            if (numbers.length >= 2) metrics.sinceCitations = numbers[1];
          } else if (label.includes("h-index")) {
            if (numbers.length >= 1) metrics.hIndex = numbers[0];
            if (numbers.length >= 2) metrics.sinceHIndex = numbers[1];
          } else if (label.includes("i10-index")) {
            if (numbers.length >= 1) metrics.i10Index = numbers[0];
            if (numbers.length >= 2) metrics.sinceI10Index = numbers[1];
          }
        }
      });
    }
  } catch (e) {
    console.warn("SyncLens table-based metric parse failed, trying fallbacks", e);
  }

  // 2. Sibling cell search fallback (scans td/th/a elements)
  if (metrics.totalCitations === null || metrics.hIndex === null || metrics.i10Index === null) {
    try {
      const tds = Array.from(document.querySelectorAll("td, th, a, span"));
      tds.forEach((td, idx) => {
        const txt = td.textContent.trim().toLowerCase();
        
        // Citations fallback
        if (txt === "citations" && metrics.totalCitations === null) {
          const siblingNumbers = [];
          for (let offset = 1; offset <= 5; offset++) {
            if (idx + offset < tds.length) {
              const val = parseInt(tds[idx + offset].textContent.trim().replace(/,/g, ''));
              if (!isNaN(val)) siblingNumbers.push(val);
            }
          }
          if (siblingNumbers.length >= 1) metrics.totalCitations = siblingNumbers[0];
          if (siblingNumbers.length >= 2) metrics.sinceCitations = siblingNumbers[1];
        }
        
        // h-index fallback
        if (txt === "h-index" && metrics.hIndex === null) {
          const siblingNumbers = [];
          for (let offset = 1; offset <= 5; offset++) {
            if (idx + offset < tds.length) {
              const val = parseInt(tds[idx + offset].textContent.trim().replace(/,/g, ''));
              if (!isNaN(val)) siblingNumbers.push(val);
            }
          }
          if (siblingNumbers.length >= 1) metrics.hIndex = siblingNumbers[0];
          if (siblingNumbers.length >= 2) metrics.sinceHIndex = siblingNumbers[1];
        }
        
        // i10-index fallback
        if (txt === "i10-index" && metrics.i10Index === null) {
          const siblingNumbers = [];
          for (let offset = 1; offset <= 5; offset++) {
            if (idx + offset < tds.length) {
              const val = parseInt(tds[idx + offset].textContent.trim().replace(/,/g, ''));
              if (!isNaN(val)) siblingNumbers.push(val);
            }
          }
          if (siblingNumbers.length >= 1) metrics.i10Index = siblingNumbers[0];
          if (siblingNumbers.length >= 2) metrics.sinceI10Index = siblingNumbers[1];
        }
      });
    } catch (e) {
      console.warn("SyncLens cell-adjacent search failed", e);
    }
  }

  // 3. Document-wide absolute fallback: find text containing labels and extract trailing numbers
  if (metrics.totalCitations === null || metrics.hIndex === null || metrics.i10Index === null) {
    try {
      const textNodes = Array.from(document.querySelectorAll("tr, div, p"));
      textNodes.forEach(node => {
        if (node.children.length > 3) return;
        const text = node.textContent || "";
        const cleanText = text.trim();
        if (!cleanText) return;

        const lowerText = cleanText.toLowerCase();
        const numbers = cleanText.match(/\b\d+\b/g);
        if (!numbers) return;
        const parsedNums = numbers.map(n => parseInt(n));

        if (lowerText.startsWith("citations") && metrics.totalCitations === null) {
          if (parsedNums.length >= 1) metrics.totalCitations = parsedNums[0];
          if (parsedNums.length >= 2) metrics.sinceCitations = parsedNums[1];
        } else if (lowerText.startsWith("h-index") && metrics.hIndex === null) {
          if (parsedNums.length >= 1) metrics.hIndex = parsedNums[0];
          if (parsedNums.length >= 2) metrics.sinceHIndex = parsedNums[1];
        } else if (lowerText.startsWith("i10-index") && metrics.i10Index === null) {
          if (parsedNums.length >= 1) metrics.i10Index = parsedNums[0];
          if (parsedNums.length >= 2) metrics.sinceI10Index = parsedNums[1];
        }
      });
    } catch (e) {
      console.warn("SyncLens document-wide absolute fallback failed", e);
    }
  }

  return metrics;
};

const getPublications = () => {
  const rows = document.querySelectorAll("tr.gsc_a_tr");
  const pubs = [];
  
  rows.forEach((row, idx) => {
    try {
      const titleEl = row.querySelector("a.gsc_a_at");
      if (!titleEl) return;
      
      const title = titleEl.textContent.trim();
      let googleScholarUrl = "";
      const href = titleEl.getAttribute("href");
      if (href) {
        googleScholarUrl = href.startsWith("http") ? href : `https://scholar.google.com${href}`;
      }
      
      const grayEls = row.querySelectorAll(".gs_gray");
      const authors = grayEls[0] ? grayEls[0].textContent.trim() : "";
      const rawSourceLine = grayEls[1] ? grayEls[1].textContent.trim() : "";
      
      const extractionWarnings = [];
      const parsedMeta = parseSourceMetadata(rawSourceLine);
      const sourceTitle = cleanSourceTitle(parsedMeta.sourceTitle, extractionWarnings);
      
      if (parsedMeta.warnings.length > 0) {
        extractionWarnings.push(...parsedMeta.warnings);
      }
      
      const citeEl = row.querySelector("td.gsc_a_c a.gsc_a_ac, a.gsc_a_ac, td.gsc_a_c");
      let citations = 0;
      if (citeEl) {
        const text = citeEl.textContent.trim().replace(/[^0-9]/g, '');
        const parsed = parseInt(text);
        if (!isNaN(parsed)) {
          citations = parsed;
        }
      }
      
      const yearEl = row.querySelector("td.gsc_a_y");
      let year = "";
      if (yearEl) {
        year = yearEl.textContent.trim();
      }
      if (!year && parsedMeta.year) {
        year = parsedMeta.year;
      }
      
      pubs.push({
        title,
        authors,
        sourceTitle,
        volume: parsedMeta.volume || "",
        issue: parsedMeta.issue || "",
        pages: parsedMeta.pages || "",
        articleNumber: parsedMeta.articleNumber || "",
        year,
        googleScholarCitations: citations,
        googleScholarUrl,
        citationSource: "Google Scholar",
        lastGoogleScholarSyncAt: new Date().toISOString(),
        rawSourceLine,
        extractionWarnings
      });
    } catch (err) {
      console.warn("SyncLens failed to parse row " + idx, err);
    }
  });
  
  return pubs;
};

const isGoogleScholar = () => window.location.hostname.includes("scholar.google.com");
const isScopusAuthorProfile = (url) => {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    if (!parsed.hostname.includes("scopus.com")) return false;
    
    const pathname = parsed.pathname.toLowerCase();
    const search = parsed.search.toLowerCase();
    
    if (pathname.includes("/record/") || pathname.includes("/source/")) return false;
    if (pathname.includes("/search/") || pathname.includes("/results/")) return false;
    
    if (pathname.includes("/pages/authors/") || pathname.includes("/authid/")) return true;
    if (search.includes("authorid=")) return true;
  } catch (e) {}
  return false;
};

const isScopus = () => isScopusAuthorProfile(window.location.href);

const getScopusProfileName = () => {
  const el = document.querySelector("[data-testid='author-profile-name'] strong, [data-testid='author-profile-name'], h1, h2, .author-name");
  return el ? el.textContent.replace(/[\n\r]+/g, ' ').replace(/\s+/g, ' ').trim() : "";
};

const extractScopusAuthorId = () => {
  const url = window.location.href;
  const match = url.match(/\/pages\/authors\/(\d+)/i);
  if (match) return match[1];

  const allElements = Array.from(document.querySelectorAll("div, span, td, th, p, li, h1, h2, h3"));
  for (const el of allElements) {
    const text = (el.textContent || "").trim();
    if (text.startsWith("Scopus ID:") || text.includes("Scopus ID")) {
      const idMatch = text.match(/\b\d+\b/);
      if (idMatch) return idMatch[0];
    }
  }
  return null;
};

const isValidMetric = (val, scopusAuthorId) => {
  if (val === null || val === undefined) return false;
  if (!Number.isFinite(val) || val < 0) return false;
  if (String(val).length > 7) return false;
  if (scopusAuthorId && String(val) === String(scopusAuthorId)) return false;
  return true;
};

const normaliseScopusText = (text) => {
  if (!text) return "";
  return text.trim().replace(/\s+/g, ' ');
};

const parseScopusNumber = (str) => {
  if (!str) return null;
  const cleaned = str.replace(/,/g, '').trim();
  const match = cleaned.match(/\b\d+\b/);
  return match ? parseInt(match[0]) : null;
};

const extractAffiliation = () => {
  const el = document.querySelector("[data-testid='authorInstitute'], [data-testid='author-affiliation'], [data-testid='author-org'], .affiliation, .institution");
  if (el) return el.textContent.replace(/[\n\r]+/g, ' ').replace(/\s+/g, ' ').trim();
  return "";
};

const extractOrcid = () => {
  const orcidLink = document.querySelector('a[href*="orcid.org"]');
  if (orcidLink) {
    const href = orcidLink.getAttribute("href") || "";
    const match = href.match(/orcid\.org\/([0-9X-]{19})/i);
    if (match) return match[1];
  }
  const allElements = Array.from(document.querySelectorAll("span, a, p, div"));
  const orcidRegex = /\b\d{4}-\d{4}-\d{4}-\d{3}[0-9X]\b/;
  for (const el of allElements) {
    const text = el.textContent || "";
    const match = text.match(orcidRegex);
    if (match) return match[0];
  }
  return "";
};

const parseScopusAuthorProfile = () => {
  const scopusAuthorId = extractScopusAuthorId();
  const authorName = getScopusProfileName();
  const affiliation = extractAffiliation();
  const orcid = extractOrcid();
  
  // Developer console diagnostic
  console.log("[SyncLens Scopus] Scopus profile detected: " + authorName);
  console.log("[SyncLens Scopus] Author ID: " + scopusAuthorId);

  // 1. Documents Count
  let documentsCount = null;
  const allElements = Array.from(document.querySelectorAll("span, a, button, h1, h2, h3, div, li, p, td, th"));
  console.log("[SyncLens Scopus] Metric block candidates found: " + allElements.length);

  // Strategy 1a: Active tab or navigation labels like "Documents (12)" or "Documents ( 12 )"
  for (const el of allElements) {
    const text = (el.textContent || "").trim();
    const match = text.match(/Documents\s*\(\s*(\d+)\s*\)/i);
    if (match) {
      const val = parseInt(match[1]);
      if (isValidMetric(val, scopusAuthorId)) {
        documentsCount = val;
        break;
      }
    }
  }
  
  // Strategy 1b: Match "12 Documents" or "Documents 12" exactly, avoiding citation texts
  if (documentsCount === null) {
    for (const el of allElements) {
      const text = (el.textContent || "").trim();
      if (/Citations|cited|by/i.test(text)) continue;
      
      const matchForward = text.match(/^Documents\s+(\d+)$/i);
      if (matchForward) {
        const val = parseInt(matchForward[1]);
        if (isValidMetric(val, scopusAuthorId)) {
          documentsCount = val;
          break;
        }
      }
      const matchBackward = text.match(/^(\d+)\s+Documents$/i);
      if (matchBackward) {
        const val = parseInt(matchBackward[1]);
        if (isValidMetric(val, scopusAuthorId)) {
          documentsCount = val;
          break;
        }
      }
    }
  }
  
  // Strategy 1c: Sibling/Parent lookup for exact "Documents" label
  if (documentsCount === null) {
    for (const el of allElements) {
      const text = (el.textContent || "").trim().toLowerCase();
      if (text === "documents" || text === "documents:") {
        const parent = el.parentElement;
        if (parent) {
          const parentText = parent.textContent || "";
          if (/Citations|cited|by/i.test(parentText)) continue;
          const nums = parentText.replace(/,/g, '').match(/\b\d+\b/g);
          if (nums) {
            for (const numStr of nums) {
              const val = parseInt(numStr);
              if (isValidMetric(val, scopusAuthorId)) {
                documentsCount = val;
                break;
              }
            }
          }
        }
      }
      if (documentsCount !== null) break;
    }
  }

  // Fallback to data-testid attribute if needed
  if (documentsCount === null) {
    const el = document.querySelector("[data-testid='metrics-section-document-count'] span[data-testid='unclickable-count'], [data-testid='metrics-section-document-count']");
    if (el) {
      const val = parseScopusNumber(el.textContent);
      if (isValidMetric(val, scopusAuthorId)) documentsCount = val;
    }
  }
  
  console.log("[SyncLens Scopus] Document count candidate: " + documentsCount);

  // 2. Citations Count
  let totalCitations = null;
  
  // Strategy 2a: Match "Citations by 65 documents" or "Cited by 65 documents" or similar description block
  for (const el of allElements) {
    const text = (el.textContent || "").trim();
    if (/citations\s+by\s+(\d+)/i.test(text) || /cited\s+by\s+(\d+)/i.test(text) || /citations\s+by\s+\b\d+\b\s+documents/i.test(text)) {
      const nums = text.replace(/,/g, '').match(/\b\d+\b/g);
      if (nums) {
        // Citations by 65 documents -> first number is the citation count
        const val = parseInt(nums[0]);
        if (isValidMetric(val, scopusAuthorId)) {
          totalCitations = val;
          break;
        }
      }
    }
  }
  
  // Strategy 2b: Sibling/Parent lookup for exact "Citations" or "Citation count" label
  if (totalCitations === null) {
    for (const el of allElements) {
      const text = (el.textContent || "").trim().toLowerCase();
      if (text === "citations" || text === "citation count" || text === "citations count") {
        const parent = el.parentElement;
        if (parent) {
          const parentText = parent.textContent || "";
          const nums = parentText.replace(/,/g, '').match(/\b\d+\b/g);
          if (nums) {
            for (const numStr of nums) {
              const val = parseInt(numStr);
              if (isValidMetric(val, scopusAuthorId)) {
                totalCitations = val;
                break;
              }
            }
          }
        }
      }
      if (totalCitations !== null) break;
    }
  }

  // Fallback to data-testid attribute if needed
  if (totalCitations === null) {
    const el = document.querySelector("[data-testid='metrics-section-citations-count'] span[data-testid='unclickable-count'], [data-testid='metrics-section-citations-count']");
    if (el) {
      const val = parseScopusNumber(el.textContent);
      if (isValidMetric(val, scopusAuthorId)) totalCitations = val;
    }
  }
  
  console.log("[SyncLens Scopus] Citation count candidate: " + totalCitations);

  // 3. h-index
  let hIndex = null;
  
  // Strategy 3a: Match "h-index: 2" or "h-index 2" in any text element
  for (const el of allElements) {
    const text = (el.textContent || "").trim();
    const match = text.match(/\bh-index\s*[:\s]\s*(\d+)\b/i);
    if (match) {
      const val = parseInt(match[1]);
      if (isValidMetric(val, scopusAuthorId)) {
        hIndex = val;
        break;
      }
    }
  }
  
  // Strategy 3b: Sibling/Parent lookup for exact "h-index" label
  if (hIndex === null) {
    for (const el of allElements) {
      const text = (el.textContent || "").trim().toLowerCase();
      if (text === "h-index" || text === "h-index:") {
        const next = el.nextElementSibling;
        if (next) {
          const val = parseScopusNumber(next.textContent);
          if (isValidMetric(val, scopusAuthorId)) {
            hIndex = val;
            break;
          }
        }
        const parent = el.parentElement;
        if (parent) {
          const pMatch = parent.textContent.match(/\bh-index\s*[:\s]\s*(\d+)\b/i);
          if (pMatch) {
            const val = parseInt(pMatch[1]);
            if (isValidMetric(val, scopusAuthorId)) {
              hIndex = val;
              break;
            }
          }
        }
      }
      if (hIndex !== null) break;
    }
  }

  // Fallback to data-testid attribute if needed
  if (hIndex === null) {
    const el = document.querySelector("[data-testid='metrics-section-h-index'] span[data-testid='unclickable-count'], [data-testid='metrics-section-h-index']");
    if (el) {
      const val = parseScopusNumber(el.textContent);
      if (isValidMetric(val, scopusAuthorId)) hIndex = val;
    }
  }
  
  console.log("[SyncLens Scopus] h-index candidate: " + hIndex);

  return {
    authorName,
    scopusAuthorId,
    profileUrl: window.location.href,
    affiliation,
    orcid,
    totalCitations,
    documentsCount,
    hIndex,
    extractedAt: new Date().toISOString()
  };
};

const extractExpectedDocumentsCount = () => {
  const allElements = Array.from(document.querySelectorAll("span, a, button, h1, h2, h3, div"));
  for (const el of allElements) {
    const text = (el.textContent || "").trim();
    const match = text.match(/Documents\s*\((\d+)\)/i);
    if (match) {
      return parseInt(match[1]);
    }
  }
  
  const docCountEl = document.querySelector('[data-testid="author-document-count"], .doc-count, .document-count');
  if (docCountEl) {
    const match = docCountEl.textContent.match(/\b\d+\b/);
    if (match) return parseInt(match[0]);
  }
  
  return null;
};

const findScopusDocumentContainers = () => {
  const allElements = Array.from(document.querySelectorAll("button, a, span, div, li, p, td"));
  
  // Find all visible "Show abstract" elements
  const abstractElements = allElements.filter(el => {
    const txt = (el.textContent || "").trim().toLowerCase();
    return txt === "show abstract" || txt === "show-abstract" || (/show\s*abstract/i.test(txt) && txt.length < 20);
  });
  
  const uniqueContainers = new Set();
  
  abstractElements.forEach(el => {
    let curr = el;
    let best = null;
    
    // Climb up the DOM tree to get the smallest parent representing exactly one publication
    while (curr) {
      const parent = curr.parentElement;
      if (!parent) break;
      
      // Count how many "Show abstract" elements are in this parent
      const subAbstracts = Array.from(parent.querySelectorAll("button, a, span, div, li, p, td")).filter(child => {
        const txt = (child.textContent || "").trim().toLowerCase();
        return txt === "show abstract" || txt === "show-abstract" || (/show\s*abstract/i.test(txt) && txt.length < 20);
      });
      
      if (subAbstracts.length > 1) {
        // If parent contains multiple, then `curr` is the largest container representing exactly one publication
        best = curr;
        break;
      }
      
      curr = parent;
    }
    
    if (best) {
      uniqueContainers.add(best);
    }
  });
  
  const list = Array.from(uniqueContainers);
  
  // Diagnostics
  console.log(`[SyncLens Scopus] Publication containers found: ${list.length}`);
  
  return list;
};

const isValidPublicationContainer = (container) => {
  if (!container) return false;
  return container.textContent.trim().length > 10;
};

const parseScopusDocument = (container, idx) => {
  // Find title link: a link pointing to Scopus record display or similar
  let titleLink = container.querySelector('a[href*="record/display.uri"], a[href*="display.uri"], [data-testid="document-title-link"], a[class*="title"], a[id*="title"]');
  if (!titleLink) {
    const links = Array.from(container.querySelectorAll('a'));
    for (const link of links) {
      const href = link.getAttribute("href") || "";
      if (href.includes("display.uri") || href.includes("record/display") || href.includes("display.co")) {
        titleLink = link;
        break;
      }
    }
  }
  if (!titleLink) {
    titleLink = container.querySelector('h3 a, h4 a, a[class*="title"], [class*="title"] a, a');
  }
  
  if (!titleLink) {
    console.log(`[SyncLens Scopus] Records rejected and reason: No title link found in container ${idx}`);
    return null;
  }
  
  let title = titleLink.textContent.trim();
  if (!title || title.length < 5) {
    console.log(`[SyncLens Scopus] Records rejected and reason: Title empty or too short in container ${idx}`);
    return null;
  }
  
  // Clean title: extract the publication title only
  title = title.replace(/\bOpen Access\b/gi, '')
               .replace(/\bArticle\b/gi, '')
               .replace(/\bReview\b/gi, '')
               .replace(/\bBook Chapter\b/gi, '')
               .replace(/\bConference Paper\b/gi, '')
               .replace(/\s+/g, ' ')
               .trim();

  const href = titleLink.getAttribute("href") || "";
  const scopusUrl = href.startsWith("http") ? href : `https://www.scopus.com${href}`;

  const eidMatch = scopusUrl.match(/eid=(2-s2\.0-\d+)/i) || scopusUrl.match(/(2-s2\.0-\d+)/i);
  const scopusEid = eidMatch ? eidMatch[1] : "";

  // Extract Authors
  let authors = "";
  const authorsEl = container.querySelector('.author-list, .authors, td:nth-child(2), [data-testid="author-list"], span[class*="author"]');
  if (authorsEl) {
    authors = authorsEl.textContent.trim();
  } else {
    const children = Array.from(container.querySelectorAll('span, div, p'));
    for (const child of children) {
      const text = child.textContent.trim();
      if (text && child !== titleLink && text.includes(",") && text.length > 5 && text.length < 200) {
        if (!/show abstract|full text|citations|cited|source/i.test(text)) {
          authors = text;
          break;
        }
      }
    }
  }

  // Extract Source Title & Metadata
  let sourceTitle = "";
  let volume = "";
  let issue = "";
  let pages = "";
  let articleNumber = "";
  let year = "";

  const extractionWarnings = [];
  const sourceEl = container.querySelector('.source-title, .journal, em, td:nth-child(3), span[class*="source"], [data-testid="source-title"]');
  if (sourceEl) {
    const sourceLine = sourceEl.textContent.trim();
    const parsedMeta = parseSourceMetadata(sourceLine);
    sourceTitle = parsedMeta.sourceTitle;
    volume = parsedMeta.volume || "";
    issue = parsedMeta.issue || "";
    pages = parsedMeta.pages || "";
    articleNumber = parsedMeta.articleNumber || "";
    if (parsedMeta.year) year = parsedMeta.year;
  } else {
    const allEl = Array.from(container.querySelectorAll("span, div, em, p"));
    for (const el of allEl) {
      const text = el.textContent.trim();
      if (text && el !== titleLink && (text.match(/\b(19\d{2}|20\d{2})\b/) || text.includes("pp.") || text.match(/\d+\(\d+\)/))) {
        if (!/show abstract|full text|citations|cited/i.test(text)) {
          const parsedMeta = parseSourceMetadata(text);
          sourceTitle = parsedMeta.sourceTitle;
          volume = parsedMeta.volume || "";
          issue = parsedMeta.issue || "";
          pages = parsedMeta.pages || "";
          articleNumber = parsedMeta.articleNumber || "";
          if (parsedMeta.year) year = parsedMeta.year;
          break;
        }
      }
    }
  }

  const containerText = container.textContent || "";
  if (!year) {
    const yearMatches = containerText.match(/\b(19\d{2}|20\d{2})\b/g);
    if (yearMatches && yearMatches.length > 0) {
      year = yearMatches[yearMatches.length - 1];
    }
  }

  const containerTextLower = containerText.toLowerCase();
  let documentType = "Article";
  if (containerTextLower.includes("conference paper") || containerTextLower.includes("conference proceeding") || containerTextLower.includes("proceedings")) {
    documentType = "Conference Paper";
  } else if (containerTextLower.includes("book chapter")) {
    documentType = "Book Chapter";
  } else if (containerTextLower.includes("review")) {
    documentType = "Review";
  } else if (containerTextLower.includes("book")) {
    documentType = "Book";
  }

  const openAccess = containerTextLower.includes("open access");

  // Extract Citation Count
  let citations = 0;
  let citationsFound = false;
  const citationLink = container.querySelector('a[href*="cite"], a[href*="citedby"], td.alignRight, td:last-child, [data-testid="cited-by-count"]');
  if (citationLink) {
    const match = citationLink.textContent.match(/\b\d+\b/);
    if (match) {
      citations = parseInt(match[0]);
      citationsFound = true;
    }
  }
  
  if (!citationsFound) {
    const allSpans = Array.from(container.querySelectorAll("span, a, div, td, p"));
    for (const el of allSpans) {
      const t = (el.textContent || "").trim();
      const matchCitations = t.match(/(\d+)\s+citations\b/i) || t.match(/\bcitations\s*[:\s]\s*(\d+)/i) || t.match(/\bcited\s+by\s+(\d+)/i);
      if (matchCitations) {
        citations = parseInt(matchCitations[1]);
        citationsFound = true;
        break;
      }
    }
  }

  if (!citationsFound) {
    const allSpans = Array.from(container.querySelectorAll("span, a, div, td, p"));
    for (const el of allSpans) {
      const t = (el.textContent || "").trim().toLowerCase();
      if (t === "citations" || t === "citations:" || t === "cited by") {
        const parentText = (el.parentElement?.textContent || "").trim();
        const numMatch = parentText.match(/\b\d+\b/);
        if (numMatch) {
          citations = parseInt(numMatch[0]);
          citationsFound = true;
          break;
        }
      }
    }
  }

  let doi = "";
  const doiRegex = /\b10\.\d{4,9}\/[-._;()/:A-Z0-9]+\b/i;
  const doiMatch = containerText.match(doiRegex);
  if (doiMatch) {
    doi = doiMatch[0];
  }

  return {
    title,
    authors,
    sourceTitle,
    documentType,
    year,
    volume,
    issue,
    pages,
    articleNumber,
    scopusCitations: citations,
    scopusUrl,
    scopusEid,
    openAccess,
    doi,
    citationSource: "Scopus",
    lastScopusSyncAt: new Date().toISOString(),
    extractionWarnings
  };
};

const deduplicateScopusPublications = (publications) => {
  const seenEids = new Set();
  const seenTitleYears = new Set();
  const seenTitles = new Set();
  const deduped = [];
  let duplicatesRemoved = 0;

  for (const pub of publications) {
    const normTitle = pub.title.toLowerCase().replace(/[^a-z0-9]/g, '').trim();
    if (!normTitle) {
      console.log("[SyncLens Scopus] Records rejected and reason: Empty title");
      continue;
    }

    if (pub.scopusEid) {
      if (seenEids.has(pub.scopusEid)) {
        duplicatesRemoved++;
        continue;
      }
      seenEids.add(pub.scopusEid);
    }

    const titleYear = `${normTitle}_${pub.year || ''}`;
    if (seenTitleYears.has(titleYear)) {
      duplicatesRemoved++;
      continue;
    }
    seenTitleYears.add(titleYear);

    if (seenTitles.has(normTitle)) {
      duplicatesRemoved++;
      continue;
    }
    seenTitles.add(normTitle);

    deduped.push(pub);
  }
  
  if (duplicatesRemoved > 0) {
    console.log(`[SyncLens Scopus] Duplicate records removed: ${duplicatesRemoved}`);
  }

  return deduped;
};

const scrollAndExtractPublicationsWithScrollRestoration = async (expectedDocs, originalScrollPos) => {
  let publications = [];
  let attemptsWithNoNewData = 0;
  const maxAttempts = 6;
  const timeoutMs = 12000;
  const startTime = Date.now();
  const scrollStep = 300;

  const extractCurrentVisible = () => {
    const containers = findScopusDocumentContainers();
    const currentList = [];
    containers.forEach((c, idx) => {
      if (isValidPublicationContainer(c)) {
        const parsed = parseScopusDocument(c, idx);
        if (parsed) currentList.push(parsed);
      }
    });
    return currentList;
  };

  const initialList = extractCurrentVisible();
  publications = deduplicateScopusPublications(initialList);

  if (expectedDocs && publications.length >= expectedDocs) {
    return publications;
  }

  while (Date.now() - startTime < timeoutMs) {
    const currentList = extractCurrentVisible();
    const beforeCount = publications.length;
    publications = deduplicateScopusPublications([...publications, ...currentList]);
    const afterCount = publications.length;

    if (expectedDocs && publications.length >= expectedDocs) {
      break;
    }

    if (afterCount === beforeCount) {
      attemptsWithNoNewData++;
    } else {
      attemptsWithNoNewData = 0;
    }

    if (attemptsWithNoNewData >= maxAttempts) {
      break;
    }

    // Scroll window gradually
    window.scrollBy(0, scrollStep);
    await new Promise(r => setTimeout(r, 600));
  }

  return publications;
};

const extractScopusPublications = async (expectedDocs, originalScrollPos) => {
  return scrollAndExtractPublicationsWithScrollRestoration(expectedDocs, originalScrollPos);
};

const waitForScopusProfileReady = () => {
  return new Promise((resolve, reject) => {
    if (!isScopus()) {
      resolve();
      return;
    }

    const checkReady = () => {
      const metrics = parseScopusAuthorProfile();
      const docContainers = findScopusDocumentContainers();
      
      const ready = !!(
        metrics.authorName && 
        metrics.scopusAuthorId && 
        metrics.totalCitations !== null && 
        metrics.documentsCount !== null && 
        metrics.hIndex !== null && 
        docContainers.length > 0
      );
      return ready;
    };

    if (checkReady()) {
      resolve();
      return;
    }

    const intervalMs = 500;
    const maxWaitMs = 12000;
    let elapsedMs = 0;

    const timer = setInterval(() => {
      elapsedMs += intervalMs;
      if (checkReady()) {
        clearInterval(timer);
        resolve();
      } else if (elapsedMs >= maxWaitMs) {
        clearInterval(timer);
        reject(new Error("Scopus content is still loading. Please wait a moment and scan again."));
      }
    }, intervalMs);
  });
};

const sendProgress = (msg) => {
  try {
    chrome.runtime.sendMessage({ action: "SCAN_PROGRESS", message: msg });
  } catch (e) {}
};

const runScopusScanAsync = async () => {
  sendProgress("Scanning profile...");
  await waitForScopusProfileReady();
  
  const originalScrollPos = window.scrollY || document.documentElement.scrollTop;

  sendProgress("Loading visible documents...");
  
  const metrics = parseScopusAuthorProfile();
  
  // Validation for incorrect results where documents/h-index are mistakenly set to citation count
  const metricsValid = !!(
    metrics.authorName && 
    metrics.scopusAuthorId && 
    isValidMetric(metrics.totalCitations, metrics.scopusAuthorId) && 
    isValidMetric(metrics.documentsCount, metrics.scopusAuthorId) && 
    isValidMetric(metrics.hIndex, metrics.scopusAuthorId) &&
    !(metrics.documentsCount === metrics.totalCitations && metrics.hIndex === metrics.totalCitations) &&
    !(metrics.totalCitations > 5 && metrics.documentsCount === metrics.totalCitations) &&
    !(metrics.totalCitations > 5 && metrics.hIndex === metrics.totalCitations)
  );
  
  const expectedDocs = extractExpectedDocumentsCount() || metrics.documentsCount || 0;
  
  const publications = await extractScopusPublications(expectedDocs, originalScrollPos);
  
  // Scroll back to original position
  window.scrollTo({ top: originalScrollPos, behavior: "instant" });

  sendProgress(`${publications.length} documents detected`);
  await new Promise(r => setTimeout(r, 600));
  sendProgress("Scan complete");
  await new Promise(r => setTimeout(r, 400));
  
  // Diagnostics outputs
  console.log(`[SyncLens Scopus]\nProfile metrics:\ndocuments = ${metrics.documentsCount}\ncitations = ${metrics.totalCitations}\nhIndex = ${metrics.hIndex}\npublicationContainers = ${findScopusDocumentContainers().length}\nuniquePublications = ${publications.length}`);
  
  const publicationsDetected = publications.length;
  const partialDocumentScan = publicationsDetected < expectedDocs;
  const warnings = [];
  if (partialDocumentScan) {
    warnings.push(`${publicationsDetected} of ${expectedDocs} Scopus documents detected. Scroll through the document list and scan again.`);
  }

  const payload = {
    source: "Scholarivo SyncLens",
    platform: "Scopus",
    exportedAt: new Date().toISOString(),
    profile: {
      name: metrics.authorName,
      profileUrl: metrics.profileUrl,
      scopusAuthorId: metrics.scopusAuthorId,
      affiliation: metrics.affiliation,
      orcid: metrics.orcid,
      scopusTotalCitations: metrics.totalCitations,
      scopusDocuments: metrics.documentsCount,
      scopusHIndex: metrics.hIndex
    },
    validation: {
      expectedDocuments: expectedDocs,
      publicationsDetected,
      profileMetricsReliable: metricsValid,
      publicationExtractionReliable: publicationsDetected > 0 && publicationsDetected === expectedDocs,
      recordsWithWarnings: publications.filter(p => p.extractionWarnings && p.extractionWarnings.length > 0).length
    },
    publications
  };
  
  return {
    success: true,
    data: payload
  };
};

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "SCAN_PROFILE") {
    try {
      if (isGoogleScholar()) {
        const name = getProfileName();
        const profileMetrics = getProfileMetrics();
        const publications = getPublications();
        
        const validation = {
          publicationsDetected: publications.length,
          publicationsWithCitations: publications.filter(p => p.googleScholarCitations > 0).length,
          sourceTitlesCleaned: publications.filter(p => p.sourceTitle && p.sourceTitle !== p.rawSourceLine).length,
          sourceTitlesRemovedAsDirty: publications.filter(p => !p.sourceTitle && p.rawSourceLine.trim() !== "").length,
          recordsWithWarnings: publications.filter(p => p.extractionWarnings.length > 0).length
        };
        
        sendResponse({
          success: true,
          data: {
            source: "Scholarivo SyncLens",
            platform: "Google Scholar",
            exportedAt: new Date().toISOString(),
            profile: {
              name,
              profileUrl: window.location.href,
              totalCitations: profileMetrics.totalCitations,
              hIndex: profileMetrics.hIndex,
              i10Index: profileMetrics.i10Index,
              sinceYear: profileMetrics.sinceYear,
              sinceCitations: profileMetrics.sinceCitations,
              sinceHIndex: profileMetrics.sinceHIndex,
              sinceI10Index: profileMetrics.sinceI10Index
            },
            validation,
            publications
          }
        });
      } else if (isScopus()) {
        runScopusScanAsync()
          .then(res => sendResponse(res))
          .catch(err => sendResponse({ success: false, error: err.message }));
        return true; // Keep message channel open!
      } else {
        sendResponse({
          success: false,
          error: "Not on a supported profile page."
        });
      }
    } catch (error) {
      sendResponse({
        success: false,
        error: error.message
      });
    }
    return true;
  }

  if (request.action === "SCAN_GOOGLE_SCHOLAR_PROFILE") {
    try {
      const name = getProfileName();
      const profileMetrics = getProfileMetrics();
      const publications = getPublications();
      
      const validation = {
        publicationsDetected: publications.length,
        publicationsWithCitations: publications.filter(p => p.googleScholarCitations > 0).length,
        sourceTitlesCleaned: publications.filter(p => p.sourceTitle && p.sourceTitle !== p.rawSourceLine).length,
        sourceTitlesRemovedAsDirty: publications.filter(p => !p.sourceTitle && p.rawSourceLine.trim() !== "").length,
        recordsWithWarnings: publications.filter(p => p.extractionWarnings.length > 0).length
      };
      
      sendResponse({
        success: true,
        data: {
          source: "Scholarivo SyncLens",
          platform: "Google Scholar",
          exportedAt: new Date().toISOString(),
          profile: {
            name,
            profileUrl: window.location.href,
            totalCitations: profileMetrics.totalCitations,
            hIndex: profileMetrics.hIndex,
            i10Index: profileMetrics.i10Index,
            sinceYear: profileMetrics.sinceYear,
            sinceCitations: profileMetrics.sinceCitations,
            sinceHIndex: profileMetrics.sinceHIndex,
            sinceI10Index: profileMetrics.sinceI10Index
          },
          validation,
          publications
        }
      });
    } catch (error) {
      sendResponse({
        success: false,
        error: error.message
      });
    }
  }
  return true; // Keep message channel open
});
