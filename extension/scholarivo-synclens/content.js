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

  const matchParam = url.match(/[?&]authorId=(\d+)/i);
  if (matchParam) return matchParam[1];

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

const isElementVisible = (el) => {
  if (!el) return false;
  const style = window.getComputedStyle(el);
  if (style.display === "none") return false;
  if (style.visibility === "hidden") return false;
  if (style.opacity === "0") return false;
  if (el.getAttribute("aria-hidden") === "true") return false;
  
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return false;
  
  let parent = el.parentElement;
  while (parent) {
    const parentStyle = window.getComputedStyle(parent);
    if (parentStyle.display === "none" || parentStyle.visibility === "hidden") return false;
    if (parent.getAttribute("aria-hidden") === "true") return false;
    parent = parent.parentElement;
  }
  
  return true;
};

const findHIndexLabels = () => {
  const candidates = [];
  const allEl = Array.from(document.querySelectorAll("span, a, button, div, p, li, td, th, h1, h2, h3, h4"));
  
  allEl.forEach(el => {
    if (!isElementVisible(el)) return;
    
    const txt = (el.textContent || "").trim();
    const normalized = txt.toLowerCase().replace(/[\s-]/g, "");
    if (normalized === "hindex" || normalized === "hindex:") {
      candidates.push(el);
    }
  });
  
  console.log(`[SyncLens Scopus] h-index label candidates:`, candidates.map(el => ({
    tagName: el.tagName,
    className: el.className,
    text: el.textContent.trim()
  })));
  
  return candidates;
};

const extractNumFromText = (txt, scopusAuthorId, totalCitations, documentsCount) => {
  if (!txt) return null;
  const cleanText = txt.replace(/,/g, '').trim();
  const matches = cleanText.match(/\b\d+\b/g);
  if (!matches) return null;
  
  for (const m of matches) {
    const val = parseInt(m);
    if (val === null || val === undefined) continue;
    if (!Number.isFinite(val) || val < 0) continue;
    if (String(val).length > 6) continue;
    if (scopusAuthorId && String(val) === String(scopusAuthorId)) continue;
    if (totalCitations !== null && val > totalCitations) continue;
    
    return val;
  }
  return null;
};

const extractScopusHIndex = (scopusAuthorId, totalCitations, documentsCount) => {
  const labels = findHIndexLabels();
  
  for (const label of labels) {
    const selfText = label.textContent || "";
    console.log(`[SyncLens Scopus] h-index container text: "${selfText.trim()}"`);
    let val = extractNumFromText(selfText, scopusAuthorId, totalCitations, documentsCount);
    if (val !== null) {
      console.log(`[SyncLens Scopus] h-index extracted: ${val}`);
      console.log(`[SyncLens Scopus] metric extraction method: label self text`);
      return val;
    }
    
    const prev = label.previousElementSibling;
    if (prev) {
      const prevText = prev.textContent || "";
      console.log(`[SyncLens Scopus] h-index container text: "${prevText.trim()}"`);
      val = extractNumFromText(prevText, scopusAuthorId, totalCitations, documentsCount);
      if (val !== null) {
        console.log(`[SyncLens Scopus] h-index extracted: ${val}`);
        console.log(`[SyncLens Scopus] metric extraction method: previousElementSibling`);
        return val;
      }
    }
    
    const next = label.nextElementSibling;
    if (next) {
      const nextText = next.textContent || "";
      console.log(`[SyncLens Scopus] h-index container text: "${nextText.trim()}"`);
      val = extractNumFromText(nextText, scopusAuthorId, totalCitations, documentsCount);
      if (val !== null) {
        console.log(`[SyncLens Scopus] h-index extracted: ${val}`);
        console.log(`[SyncLens Scopus] metric extraction method: nextElementSibling`);
        return val;
      }
    }
    
    const parent = label.parentElement;
    if (parent) {
      const parentText = parent.textContent || "";
      console.log(`[SyncLens Scopus] h-index container text: "${parentText.trim()}"`);
      val = extractNumFromText(parentText, scopusAuthorId, totalCitations, documentsCount);
      if (val !== null) {
        console.log(`[SyncLens Scopus] h-index extracted: ${val}`);
        console.log(`[SyncLens Scopus] metric extraction method: parent container text`);
        return val;
      }
      
      const siblings = Array.from(parent.children);
      for (const sib of siblings) {
        if (sib !== label && sib !== prev && sib !== next) {
          const sibText = sib.textContent || "";
          val = extractNumFromText(sibText, scopusAuthorId, totalCitations, documentsCount);
          if (val !== null) {
            console.log(`[SyncLens Scopus] h-index extracted: ${val}`);
            console.log(`[SyncLens Scopus] metric extraction method: sibling element`);
            return val;
          }
        }
      }
    }
    
    const closestCard = label.closest("[data-testid*='metric'], [class*='metric'], .card, .group, div");
    if (closestCard) {
      const cardText = closestCard.textContent || "";
      console.log(`[SyncLens Scopus] h-index container text: "${cardText.trim()}"`);
      val = extractNumFromText(cardText, scopusAuthorId, totalCitations, documentsCount);
      if (val !== null) {
        console.log(`[SyncLens Scopus] h-index extracted: ${val}`);
        console.log(`[SyncLens Scopus] metric extraction method: closest metrics card`);
        return val;
      }
    }
  }
  
  console.log(`[SyncLens Scopus] DOM relationship extraction failed, attempting robust text fallbacks...`);
  
  const summaryContainers = Array.from(document.querySelectorAll("[data-testid*='metric'], [class*='metric'], .author-metrics, #author-metrics, .metrics-summary, .metrics-group"));
  
  for (const container of summaryContainers) {
    if (!isElementVisible(container)) continue;
    
    const text = (container.textContent || "").trim();
    
    let match = text.match(/h[\s-]*index\s*[:\-]?\s*(\d+)/i);
    if (match) {
      const val = parseInt(match[1]);
      if (isValidMetric(val, scopusAuthorId) && (totalCitations === null || val <= totalCitations)) {
        console.log(`[SyncLens Scopus] h-index extracted: ${val}`);
        console.log(`[SyncLens Scopus] metric extraction method: fallback pattern h-index X`);
        return val;
      }
    }
    
    match = text.match(/(\d+)\s*h[\s-]*index/i);
    if (match) {
      const val = parseInt(match[1]);
      if (isValidMetric(val, scopusAuthorId) && (totalCitations === null || val <= totalCitations)) {
        console.log(`[SyncLens Scopus] h-index extracted: ${val}`);
        console.log(`[SyncLens Scopus] metric extraction method: fallback pattern X h-index`);
        return val;
      }
    }
  }
  
  const bodyText = document.body.innerText || "";
  let match = bodyText.match(/h[\s-]*index\s*[:\-]?\s*(\d+)/i);
  if (match) {
    const val = parseInt(match[1]);
    if (isValidMetric(val, scopusAuthorId) && (totalCitations === null || val <= totalCitations)) {
      console.log(`[SyncLens Scopus] h-index extracted: ${val}`);
      console.log(`[SyncLens Scopus] metric extraction method: fallback body pattern h-index X`);
      return val;
    }
  }
  
  match = bodyText.match(/(\d+)\s*h[\s-]*index/i);
  if (match) {
    const val = parseInt(match[1]);
    if (isValidMetric(val, scopusAuthorId) && (totalCitations === null || val <= totalCitations)) {
      console.log(`[SyncLens Scopus] h-index extracted: ${val}`);
      console.log(`[SyncLens Scopus] metric extraction method: fallback body pattern X h-index`);
      return val;
    }
  }
  
  console.log(`[SyncLens Scopus] h-index extracted: null`);
  console.log(`[SyncLens Scopus] metric extraction method: Not detected`);
  return null;
};

const extractScopusTotalCitations = (scopusAuthorId) => {
  const allEl = Array.from(document.querySelectorAll("span, a, button, div, p, li, td, th, h1, h2, h3, h4"));
  console.log(`[SyncLens Scopus] citation label candidates:`, allEl.filter(el => {
    const t = (el.textContent || "").trim();
    return /citations\s+by/i.test(t) || /cited\s+by/i.test(t);
  }).length);

  for (const el of allEl) {
    if (!isElementVisible(el)) continue;
    
    const text = (el.textContent || "").trim();
    if (/citations\s+by/i.test(text) || /cited\s+by/i.test(text)) {
      const container = el.closest("[data-testid*='metric'], [class*='metric'], .card, .group, div");
      if (container) {
        console.log(`[SyncLens Scopus] profile metric container found:`, container.className || "unclassed");
        const nums = container.textContent.replace(/,/g, '').match(/\b\d+\b/g);
        if (nums) {
          for (const numStr of nums) {
            const val = parseInt(numStr);
            if (isValidMetric(val, scopusAuthorId) && String(val).length <= 6) {
              console.log(`[SyncLens Scopus] total citations extracted: ${val}`);
              return val;
            }
          }
        }
      }
      
      const parent = el.parentElement;
      if (parent) {
        const nums = parent.textContent.replace(/,/g, '').match(/\b\d+\b/g);
        if (nums) {
          for (const numStr of nums) {
            const val = parseInt(numStr);
            if (isValidMetric(val, scopusAuthorId) && String(val).length <= 6) {
              console.log(`[SyncLens Scopus] total citations extracted (parent fallback): ${val}`);
              return val;
            }
          }
        }
      }
    }
  }
  
  const el = document.querySelector("[data-testid='metrics-section-citations-count'] span[data-testid='unclickable-count'], [data-testid='metrics-section-citations-count']");
  if (el && isElementVisible(el)) {
    const val = parseScopusNumber(el.textContent);
    if (isValidMetric(val, scopusAuthorId)) {
      console.log(`[SyncLens Scopus] total citations extracted (testid fallback): ${val}`);
      return val;
    }
  }

  const summaryContainers = Array.from(document.querySelectorAll("[data-testid*='metric'], [class*='metric'], .author-metrics, #author-metrics"));
  for (const container of summaryContainers) {
    if (!isElementVisible(container)) continue;
    const txt = container.textContent || "";
    const match = txt.match(/(\d+)\s+citations\b/i) || txt.match(/cited\s+by\s+(\d+)/i) || txt.match(/citations\s+by\s+(\d+)/i);
    if (match) {
      const val = parseInt(match[1]);
      if (isValidMetric(val, scopusAuthorId)) {
        console.log(`[SyncLens Scopus] total citations extracted (container regex): ${val}`);
        return val;
      }
    }
  }

  console.log(`[SyncLens Scopus] total citations extracted: null`);
  return null;
};

const extractScopusDocumentCount = (scopusAuthorId) => {
  const allEl = Array.from(document.querySelectorAll("span, a, button, div, p, li, td, th, h1, h2, h3, h5"));
  const labels = allEl.filter(el => (el.textContent || "").trim() === "Documents" && isElementVisible(el));
  console.log(`[SyncLens Scopus] documents label candidates:`, labels.length);

  for (const label of labels) {
    const container = label.closest("[data-testid*='metric'], [class*='metric'], .card, .group, div");
    if (container) {
      const nums = container.textContent.replace(/,/g, '').match(/\b\d+\b/g);
      if (nums) {
        for (const numStr of nums) {
          const val = parseInt(numStr);
          if (isValidMetric(val, scopusAuthorId) && String(val).length <= 5) {
            console.log(`[SyncLens Scopus] documents extracted: ${val}`);
            return val;
          }
        }
      }
    }
    
    const parent = label.parentElement;
    if (parent) {
      const nums = parent.textContent.replace(/,/g, '').match(/\b\d+\b/g);
      if (nums) {
        for (const numStr of nums) {
          const val = parseInt(numStr);
          if (isValidMetric(val, scopusAuthorId) && String(val).length <= 5) {
            console.log(`[SyncLens Scopus] documents extracted (parent fallback): ${val}`);
            return val;
          }
        }
      }
    }
  }

  for (const el of allEl) {
    if (!isElementVisible(el)) continue;
    const text = (el.textContent || "").trim();
    const match = text.match(/Documents\s*\(\s*(\d+)\s*\)/i);
    if (match) {
      const val = parseInt(match[1]);
      if (isValidMetric(val, scopusAuthorId)) {
        console.log(`[SyncLens Scopus] documents extracted (tab text fallback): ${val}`);
        return val;
      }
    }
  }

  const el = document.querySelector("[data-testid='metrics-section-document-count'] span[data-testid='unclickable-count'], [data-testid='metrics-section-document-count']");
  if (el && isElementVisible(el)) {
    const val = parseScopusNumber(el.textContent);
    if (isValidMetric(val, scopusAuthorId)) {
      console.log(`[SyncLens Scopus] documents extracted (testid fallback): ${val}`);
      return val;
    }
  }

  console.log(`[SyncLens Scopus] documents extracted: null`);
  return null;
};

const parseScopusAuthorProfile = () => {
  const scopusAuthorId = extractScopusAuthorId();
  const authorName = getScopusProfileName();
  const affiliation = extractAffiliation();
  const orcid = extractOrcid();
  
  console.log("[SyncLens Scopus] Scopus profile detected: " + authorName);
  console.log("[SyncLens Scopus] Author ID: " + scopusAuthorId);

  const totalCitations = extractScopusTotalCitations(scopusAuthorId);
  const documentsCount = extractScopusDocumentCount(scopusAuthorId);
  const hIndex = extractScopusHIndex(scopusAuthorId, totalCitations, documentsCount);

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

const findContainersByShowAbstract = () => {
  const allEl = Array.from(document.querySelectorAll("a, button, span, div"));
  const abstracts = allEl.filter(el => {
    const txt = (el.textContent || "").trim().toLowerCase();
    return txt === "show abstract" || txt === "show-abstract" || (/show\s*abstract/i.test(txt) && txt.length < 20);
  });
  
  const containers = [];
  const scopusAuthorId = extractScopusAuthorId();
  
  abstracts.forEach(el => {
    let curr = el.parentElement;
    while (curr) {
      const subAbstracts = Array.from(curr.querySelectorAll("a, button, span, div")).filter(child => {
        const txt = (child.textContent || "").trim().toLowerCase();
        return txt === "show abstract" || txt === "show-abstract" || (/show\s*abstract/i.test(txt) && txt.length < 20);
      });
      if (subAbstracts.length > 1) {
        break;
      }
      
      const text = curr.textContent || "";
      const hasType = /\b(Article|Book Chapter|Conference Paper|Review|Editorial|Book|Short Survey|Note)\b/i.test(text);
      const hasTitle = curr.querySelector('a[href*="record/display.uri"], a[href*="display.uri"], [data-testid="document-title-link"], a[class*="title"]') !== null || (text.length > 30);
      const hasAuthors = text.includes(",") && (text.length > 10);
      
      if (hasType && hasTitle && hasAuthors) {
        containers.push(curr);
        break;
      }
      
      curr = curr.parentElement;
    }
  });
  
  return containers;
};

const findContainersByTypeAnchors = () => {
  const types = ["Article", "Book Chapter", "Conference Paper", "Review", "Editorial", "Book", "Short Survey", "Note"];
  const allElements = Array.from(document.querySelectorAll("span, div, p, td, li, h3, h4, h5"));
  const typeMarkers = [];
  
  allElements.forEach(el => {
    const txt = (el.textContent || "").trim();
    if (types.includes(txt)) {
      typeMarkers.push(el);
    }
  });
  
  const containers = [];
  typeMarkers.forEach(marker => {
    let curr = marker.parentElement;
    while (curr) {
      const text = curr.textContent || "";
      let typeMatches = 0;
      types.forEach(t => {
        const matches = text.match(new RegExp(`\\b${t}\\b`, "g"));
        if (matches) typeMatches += matches.length;
      });
      
      if (typeMatches > 1) {
        break;
      }
      
      const hasTitle = curr.querySelector('a[href*="record/display.uri"], a[href*="display.uri"], [data-testid="document-title-link"], a[class*="title"]') !== null;
      const hasAuthors = text.includes(",") && text.length > 10;
      
      if (hasTitle && hasAuthors) {
        containers.push(curr);
        break;
      }
      
      curr = curr.parentElement;
    }
  });
  
  return containers;
};

const parseTextFallback = () => {
  const mainEl = document.querySelector("#primary_content, main, #main_content, [role='main'], #results-list, .results-list, body");
  if (!mainEl) return [];
  
  const lines = mainEl.innerText.split("\n").map(l => l.trim()).filter(l => l.length > 0);
  const parsedPubs = [];
  const types = ["Article", "Book Chapter", "Conference Paper", "Review", "Editorial", "Book", "Short Survey", "Note"];
  
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    
    if (types.includes(line)) {
      const pubType = line;
      let openAccess = false;
      let nextIdx = i + 1;
      
      if (nextIdx < lines.length && lines[nextIdx].toLowerCase() === "open access") {
        openAccess = true;
        nextIdx++;
      }
      
      if (nextIdx < lines.length) {
        const title = lines[nextIdx];
        nextIdx++;
        
        if (nextIdx < lines.length) {
          const authors = lines[nextIdx];
          nextIdx++;
          
          if (nextIdx < lines.length) {
            const sourceLine = lines[nextIdx];
            nextIdx++;
            
            let citations = 0;
            while (nextIdx < lines.length) {
              const currentLine = lines[nextIdx];
              
              if (types.includes(currentLine)) {
                break;
              }
              
              const citeMatch = currentLine.match(/(\d+)\s+Citations/i) || currentLine.match(/\bCited by\s+(\d+)/i);
              if (citeMatch) {
                citations = parseInt(citeMatch[1]);
              } else if (currentLine.match(/^\d+$/) && nextIdx + 1 < lines.length && lines[nextIdx + 1].toLowerCase().includes("citations")) {
                citations = parseInt(currentLine);
              }
              
              if (currentLine.toLowerCase().includes("show abstract") || currentLine.toLowerCase().includes("full text")) {
                nextIdx++;
                break;
              }
              
              nextIdx++;
            }
            
            const parsedMeta = parseSourceMetadata(sourceLine);
            
            parsedPubs.push({
              title: title.replace(/\bOpen Access\b/gi, '').replace(/\bArticle\b/gi, '').replace(/\bReview\b/gi, '').replace(/\s+/g, ' ').trim(),
              authors: authors,
              sourceTitle: parsedMeta.sourceTitle,
              publicationType: pubType,
              documentType: pubType,
              openAccess: openAccess,
              year: parsedMeta.year || "",
              volume: parsedMeta.volume || "",
              issue: parsedMeta.issue || "",
              pages: parsedMeta.pages || "",
              articleNumber: parsedMeta.articleNumber || "",
              scopusCitations: citations,
              scopusUrl: window.location.href,
              scopusEid: "",
              doi: "",
              citationSource: "Scopus",
              lastScopusSyncAt: new Date().toISOString(),
              rawSourceLine: sourceLine.slice(0, 150),
              extractionWarnings: []
            });
            
            i = nextIdx - 1;
          }
        }
      }
    }
    i++;
  }
  
  return parsedPubs;
};

const findScopusDocumentContainers = () => {
  const selectors = [
    "[data-testid='document-row']",
    "[data-testid='results-list-item']",
    "tr.aria-result-row",
    "tr.document-row",
    "li.results-list-item",
    ".results-list-item",
    "[id^='result_row_']"
  ];
  for (const s of selectors) {
    const list = Array.from(document.querySelectorAll(s));
    if (list.length > 0) return list;
  }

  const strategy1List = findContainersByShowAbstract();
  if (strategy1List.length > 0) {
    return strategy1List;
  }

  const strategy2List = findContainersByTypeAnchors();
  if (strategy2List.length > 0) {
    return strategy2List;
  }

  return [];
};

const isValidPublicationContainer = (container) => {
  if (!container) return false;
  return container.textContent.trim().length > 10;
};

const parseScopusDocument = (container, idx, rejectionReasons = []) => {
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
    rejectionReasons.push(`Record ${idx + 1}: No title link found`);
    return null;
  }
  
  let title = titleLink.textContent.trim();
  if (!title || title.length < 5) {
    rejectionReasons.push(`Record ${idx + 1}: Title too short or empty`);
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
    publicationType: documentType,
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
      continue;
    }

    if (pub.scopusEid) {
      if (seenEids.has(pub.scopusEid)) {
        duplicatesRemoved++;
        continue;
      }
    }

    const titleYear = `${normTitle}_${pub.year || ''}`;
    if (seenTitleYears.has(titleYear)) {
      duplicatesRemoved++;
      continue;
    }

    if (seenTitles.has(normTitle)) {
      const isDuplicate = deduped.some(p => {
        const pNormTitle = p.title.toLowerCase().replace(/[^a-z0-9]/g, '').trim();
        if (pNormTitle !== normTitle) return false;
        
        const sameAuthors = p.authors && pub.authors && p.authors.slice(0, 15).toLowerCase() === pub.authors.slice(0, 15).toLowerCase();
        const sameSource = p.sourceTitle && pub.sourceTitle && p.sourceTitle.slice(0, 15).toLowerCase() === pub.sourceTitle.slice(0, 15).toLowerCase();
        return sameAuthors || sameSource;
      });
      
      if (isDuplicate) {
        duplicatesRemoved++;
        continue;
      }
    }

    if (pub.scopusEid) {
      seenEids.add(pub.scopusEid);
    }
    seenTitleYears.add(titleYear);
    seenTitles.add(normTitle);

    deduped.push(pub);
  }
  
  if (duplicatesRemoved > 0) {
    console.log(`[SyncLens Scopus] Duplicate records removed: ${duplicatesRemoved}`);
  }

  return deduped;
};

const scrollAndExtractPublicationsWithScrollRestoration = async (expectedDocs, originalScrollPos, rejectionReasons = []) => {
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
        const parsed = parseScopusDocument(c, idx, rejectionReasons);
        if (parsed) currentList.push(parsed);
      }
    });
    
    if (currentList.length === 0) {
      const fallbackList = parseTextFallback();
      if (fallbackList.length > 0) {
        return fallbackList;
      }
    }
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

    window.scrollBy(0, scrollStep);
    await new Promise(r => setTimeout(r, 400));
  }

  return publications;
};

const extractScopusPublications = async (expectedDocs, originalScrollPos, rejectionReasons = []) => {
  return scrollAndExtractPublicationsWithScrollRestoration(expectedDocs, originalScrollPos, rejectionReasons);
};

const isScopusPageStillLoading = () => {
  if (document.readyState !== "complete") return true;
  
  const metricsVisible = 
    document.querySelector("[data-testid*='metric'], [class*='metric'], .author-metrics") !== null ||
    document.body.innerText.includes("Citations by") ||
    document.body.innerText.includes("h-index") ||
    document.body.innerText.includes("Documents");
    
  const docMarkersVisible = 
    findScopusDocumentContainers().length > 0 || 
    document.querySelector("[data-testid='document-row'], [data-testid='results-list-item']") !== null || 
    document.body.innerText.includes("Show abstract") || 
    document.body.innerText.includes("Book Chapter") || 
    document.body.innerText.includes("Article");
    
  return !metricsVisible && !docMarkersVisible;
};

const waitForScopusProfileReady = () => {
  return new Promise((resolve, reject) => {
    if (!isScopus()) {
      resolve();
      return;
    }

    if (!isScopusPageStillLoading()) {
      resolve();
      return;
    }

    const intervalMs = 500;
    const maxWaitMs = 12000;
    let elapsedMs = 0;

    const timer = setInterval(() => {
      elapsedMs += intervalMs;
      if (!isScopusPageStillLoading()) {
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

const runScopusDiagnostics = () => {
  const containers = findScopusDocumentContainers().slice(0, 2);
  const diagResults = [];
  
  containers.forEach((container, idx) => {
    const diag = {
      recordIndex: idx + 1,
      titleTagName: "",
      titleClassNames: "",
      titleAttributes: {},
      parentElements: [],
      nearestShowAbstract: {},
      nearestCitation: {},
      sourceJournalLine: "",
      sharedAncestor: ""
    };
    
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
    
    if (titleLink) {
      diag.titleTagName = titleLink.tagName;
      diag.titleClassNames = titleLink.className;
      
      const attrs = {};
      for (const attr of titleLink.attributes) {
        if (["role", "id", "data-testid", "href"].includes(attr.name)) {
          attrs[attr.name] = attr.value;
        }
      }
      diag.titleAttributes = attrs;
    }
    
    let curr = titleLink ? titleLink.parentElement : container;
    for (let i = 0; i < 3; i++) {
      if (curr) {
        diag.parentElements.push({
          tagName: curr.tagName,
          className: curr.className
        });
        curr = curr.parentElement;
      }
    }
    
    const showAbstractEl = Array.from(container.querySelectorAll("button, a, span, div")).find(el => {
      const txt = (el.textContent || "").toLowerCase();
      return txt.includes("show abstract") || txt.includes("show-abstract");
    });
    if (showAbstractEl) {
      diag.nearestShowAbstract = {
        tagName: showAbstractEl.tagName,
        className: showAbstractEl.className,
        text: showAbstractEl.textContent.trim()
      };
    }
    
    const citationLink = container.querySelector('a[href*="cite"], a[href*="citedby"], td.alignRight, td:last-child, [data-testid="cited-by-count"]');
    if (citationLink) {
      diag.nearestCitation = {
        tagName: citationLink.tagName,
        className: citationLink.className,
        text: citationLink.textContent.trim()
      };
    } else {
      const allSpans = Array.from(container.querySelectorAll("span, a, div, td, p"));
      for (const el of allSpans) {
        const t = (el.textContent || "").trim();
        const matchCitations = t.match(/(\d+)\s+citations\b/i) || t.match(/\bcitations\s*[:\s]\s*(\d+)/i) || t.match(/\bcited\s+by\s+(\d+)/i);
        if (matchCitations) {
          diag.nearestCitation = {
            tagName: el.tagName,
            className: el.className,
            text: t
          };
          break;
        }
      }
    }
    
    const sourceEl = container.querySelector('.source-title, .journal, em, td:nth-child(3), span[class*="source"], [data-testid="source-title"]');
    if (sourceEl) {
      diag.sourceJournalLine = sourceEl.textContent.trim();
    }
    
    diag.sharedAncestor = `tag: ${container.tagName}, class: ${container.className}`;
    
    diagResults.push(diag);
    
    console.log(`[SyncLens DOM Audit Record ${idx + 1}]`, diag);
  });
  
  return diagResults;
};

const runScopusScanAsync = async () => {
  sendProgress("Scanning profile...");
  await waitForScopusProfileReady();
  
  const originalScrollPos = window.scrollY || document.documentElement.scrollTop;

  sendProgress("Loading visible documents...");
  
  // 1. Parse profile metrics BEFORE scrolling
  const initialMetrics = parseScopusAuthorProfile();
  
  const expectedDocs = extractExpectedDocumentsCount() || initialMetrics.documentsCount || 0;
  
  const diagnostics = runScopusDiagnostics();
  
  const rejectionReasons = [];
  const publications = await extractScopusPublications(expectedDocs, originalScrollPos, rejectionReasons);
  
  window.scrollTo({ top: originalScrollPos, behavior: "instant" });

  sendProgress(`${publications.length} documents detected`);
  await new Promise(r => setTimeout(r, 600));
  sendProgress("Scan complete");
  await new Promise(r => setTimeout(r, 400));

  // 3. Parse profile metrics AFTER scrolling
  const postMetrics = parseScopusAuthorProfile();

  // 4. Merge using valid non-null values (E)
  const mergedMetrics = {
    authorName: postMetrics.authorName || initialMetrics.authorName,
    scopusAuthorId: postMetrics.scopusAuthorId || initialMetrics.scopusAuthorId,
    profileUrl: postMetrics.profileUrl || initialMetrics.profileUrl || window.location.href,
    affiliation: postMetrics.affiliation || initialMetrics.affiliation,
    orcid: postMetrics.orcid || initialMetrics.orcid,
    totalCitations: (postMetrics.totalCitations !== null && postMetrics.totalCitations !== undefined) 
      ? postMetrics.totalCitations 
      : initialMetrics.totalCitations,
    documentsCount: (postMetrics.documentsCount !== null && postMetrics.documentsCount !== undefined) 
      ? postMetrics.documentsCount 
      : initialMetrics.documentsCount,
    hIndex: (postMetrics.hIndex !== null && postMetrics.hIndex !== undefined) 
      ? postMetrics.hIndex 
      : initialMetrics.hIndex
  };
  
  const metricsValid = !!(
    mergedMetrics.authorName && 
    mergedMetrics.scopusAuthorId && 
    isValidMetric(mergedMetrics.totalCitations, mergedMetrics.scopusAuthorId) && 
    isValidMetric(mergedMetrics.documentsCount, mergedMetrics.scopusAuthorId) && 
    (mergedMetrics.hIndex === null || (
      isValidMetric(mergedMetrics.hIndex, mergedMetrics.scopusAuthorId) &&
      mergedMetrics.hIndex <= mergedMetrics.totalCitations
    )) &&
    !(mergedMetrics.documentsCount === mergedMetrics.totalCitations && mergedMetrics.documentsCount > 5)
  );
  
  const allEl = Array.from(document.querySelectorAll("button, a, span, div, li, p, td"));
  const showAbstractCount = allEl.filter(el => {
    const txt = (el.textContent || "").trim().toLowerCase();
    return txt === "show abstract" || txt === "show-abstract" || (/show\s*abstract/i.test(txt) && txt.length < 20);
  }).length;

  const pubTypesCount = allEl.filter(el => {
    const txt = (el.textContent || "").trim();
    return ["Article", "Book Chapter", "Conference Paper", "Review", "Editorial", "Book", "Short Survey", "Note"].includes(txt);
  }).length;

  const candidatesCount = findScopusDocumentContainers().length;
  
  console.log(`[SyncLens Scopus] page URL: ${window.location.href}`);
  console.log(`[SyncLens Scopus] document.readyState: ${document.readyState}`);
  console.log(`[SyncLens Scopus] final profile metrics:`, mergedMetrics);
  console.log(`[SyncLens Scopus] publications parsed: ${publications.length}`);
  console.log(`[SyncLens Scopus] number of Show abstract elements found: ${showAbstractCount}`);
  console.log(`[SyncLens Scopus] number of publication type markers found: ${pubTypesCount}`);
  console.log(`[SyncLens Scopus] number of candidate containers found: ${candidatesCount}`);
  console.log(`[SyncLens Scopus] number of successfully parsed records: ${publications.length + rejectionReasons.length}`);
  console.log(`[SyncLens Scopus] number of rejected candidates: ${rejectionReasons.length}`);
  console.log(`[SyncLens Scopus] rejection reasons:`, rejectionReasons);
  console.log(`[SyncLens Scopus] number of records after deduplication: ${publications.length}`);
  
  const publicationsDetected = publications.length;
  const partialDocumentScan = publicationsDetected < expectedDocs;
  const warnings = [];
  if (partialDocumentScan) {
    warnings.push(`${publicationsDetected} of ${expectedDocs} Scopus documents detected. Scroll through the document list and scan again.`);
  }

  const payload = {
    profileMetricsReady: metricsValid,
    publicationsReady: publicationsDetected > 0,
    pageStillLoading: false,
    source: "Scholarivo SyncLens",
    platform: "Scopus",
    exportedAt: new Date().toISOString(),
    profile: {
      name: mergedMetrics.authorName,
      profileUrl: mergedMetrics.profileUrl,
      scopusAuthorId: mergedMetrics.scopusAuthorId,
      scopusId: mergedMetrics.scopusAuthorId,
      affiliation: mergedMetrics.affiliation,
      orcid: mergedMetrics.orcid,
      scopusTotalCitations: mergedMetrics.totalCitations,
      totalCitations: mergedMetrics.totalCitations,
      scopusDocuments: mergedMetrics.documentsCount,
      documents: mergedMetrics.documentsCount,
      scopusHIndex: mergedMetrics.hIndex,
      hIndex: mergedMetrics.hIndex
    },
    validation: {
      expectedDocuments: expectedDocs,
      publicationsDetected,
      profileMetricsReliable: metricsValid,
      publicationExtractionReliable: publicationsDetected > 0 && publicationsDetected === expectedDocs,
      recordsWithWarnings: publications.filter(p => p.extractionWarnings && p.extractionWarnings.length > 0).length,
      showAbstractCount,
      pubTypesCount,
      candidatesCount,
      publicationsParsed: publicationsDetected
    },
    publications,
    diagnostics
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
            profileMetricsReady: true,
            publicationsReady: publications.length > 0,
            pageStillLoading: false,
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
            publications,
            diagnostics: []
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
          profileMetricsReady: true,
          publicationsReady: publications.length > 0,
          pageStillLoading: false,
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
          publications,
          diagnostics: []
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
