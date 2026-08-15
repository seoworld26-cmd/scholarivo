const cleanSourceTitle = (value, warnings = []) => {
  let val = value ? String(value) : "";
  if (!val) return "";

  // 1. camelCase separator
  val = val.replace(/([a-z])([A-Z])/g, '$1 $2');

  // 2. Remove URLs, DOIs, Amazon links
  const urlPattern = /(https?:\/\/[^\s,]+|www\.[^\s,]+)/gi;
  val = val.replace(urlPattern, '');

  // 3. Remove leading or inline ranking/badge tags
  val = val.replace(/\b\d+\.\d+Q[1-4]SJR\b/gi, '');
  val = val.replace(/\b\d+\.\d+\s*SJR\b/gi, '');
  val = val.replace(/\bSJR\b/gi, '');
  val = val.replace(/\b(NANAABDC|NAABS|ABDC|ABS|ExCITATION)\b/gi, '');
  
  val = val.replace(/^NA(?=[A-Z\s]|$)/, '');
  val = val.replace(/^Q[1-4](?=\s|$)/, '');
  val = val.replace(/^[AB](\*?)(?=\s|$)/, '');
  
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

  // 8. Dirty check
  const dirtyWords = ["Q1", "Q2", "Q3", "Q4", "SJR", "NAABS", "NANAABDC", "http", "amazon.com", "citation_for_view"];
  const lowerVal = val.toLowerCase();
  const hasDirty = dirtyWords.some(w => lowerVal.includes(w.toLowerCase()));
  
  if (hasDirty) {
    warnings.push("Removed dirty sourceTitle containing ranking/URL segments: " + val);
    return "";
  }

  // 9. Meaningless check
  const letterCount = (val.match(/[a-zA-Z]/g) || []).length;
  if (letterCount < 3) {
    if (val) {
      warnings.push("Removed meaningless sourceTitle: " + val);
    }
    return "";
  }

  return val;
};

const validateAndCleanPayload = (payload) => {
  if (!payload || !payload.publications) return payload;
  
  const isScopus = payload.platform === "Scopus";
  
  const cleanedPubs = payload.publications
    .map(pub => {
      if (!pub.title || !pub.title.trim()) return null;
      
      const warnings = pub.extractionWarnings || [];
      let cleanSource = cleanSourceTitle(pub.sourceTitle, warnings);
      
      const lowerSource = cleanSource.toLowerCase();
      if (lowerSource.includes("http") || lowerSource.includes("https") || lowerSource.includes("www") || lowerSource.startsWith("nahttp")) {
        cleanSource = "";
      }
      
      if (isScopus) {
        let cites = null;
        if (pub.scopusCitations !== undefined && pub.scopusCitations !== null) {
          const parsed = parseInt(String(pub.scopusCitations).replace(/[^0-9]/g, ''));
          if (!isNaN(parsed)) {
            cites = parsed;
          }
        }
        return {
          ...pub,
          sourceTitle: cleanSource,
          scopusCitations: cites,
          extractionWarnings: warnings
        };
      } else {
        let cites = 0;
        if (pub.googleScholarCitations !== undefined && pub.googleScholarCitations !== null) {
          const parsed = parseInt(String(pub.googleScholarCitations).replace(/[^0-9]/g, ''));
          if (!isNaN(parsed)) {
            cites = parsed;
          }
        }
        return {
          ...pub,
          sourceTitle: cleanSource,
          googleScholarCitations: cites,
          extractionWarnings: warnings
        };
      }
    })
    .filter(Boolean);
    
  const validation = isScopus ? {
    publicationsDetected: cleanedPubs.length,
    publicationsWithCitations: cleanedPubs.filter(p => p.scopusCitations > 0).length,
    sourceTitlesCleaned: cleanedPubs.filter(p => p.sourceTitle && p.sourceTitle !== p.rawSourceLine).length,
    sourceTitlesRemovedAsDirty: cleanedPubs.filter(p => !p.sourceTitle && p.rawSourceLine && p.rawSourceLine.trim() !== "").length,
    recordsWithWarnings: cleanedPubs.filter(p => p.extractionWarnings && p.extractionWarnings.length > 0).length
  } : {
    publicationsDetected: cleanedPubs.length,
    publicationsWithCitations: cleanedPubs.filter(p => p.googleScholarCitations > 0).length,
    sourceTitlesCleaned: cleanedPubs.filter(p => p.sourceTitle && p.sourceTitle !== p.rawSourceLine).length,
    sourceTitlesRemovedAsDirty: cleanedPubs.filter(p => !p.sourceTitle && p.rawSourceLine && p.rawSourceLine.trim() !== "").length,
    recordsWithWarnings: cleanedPubs.filter(p => p.extractionWarnings && p.extractionWarnings.length > 0).length
  };
    
  return {
    ...payload,
    validation,
    publications: cleanedPubs
  };
};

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

let scanData = null;

async function isScholarivoRunning() {
  try {
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), 1000);
    await fetch("http://localhost:5173/", { method: "GET", mode: "no-cors", signal: controller.signal });
    clearTimeout(id);
    return true;
  } catch (e) {
    return false;
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  const btnScan = document.getElementById("btn-scan");
  const btnSend = document.getElementById("btn-send");
  const btnCopy = document.getElementById("btn-copy");
  const btnDownload = document.getElementById("btn-download");
  const wrongTabWarning = document.getElementById("wrong-tab-warning");
  const summarySection = document.getElementById("summary-section");
  const previewSection = document.getElementById("preview-section");
  const saveOptions = document.getElementById("save-options");
  const syncStatus = document.getElementById("sync-status");
  const titleText = document.getElementById("title-text");
  const subtitleText = document.getElementById("subtitle-text");
  
  // Listen for progress updates
  chrome.runtime.onMessage.addListener((request) => {
    if (request.action === "SCAN_PROGRESS") {
      syncStatus.textContent = request.message;
      syncStatus.style.backgroundColor = "#eff6ff";
      syncStatus.style.color = "#1e40af";
      syncStatus.style.border = "1px solid #bfdbfe";
      syncStatus.classList.remove("hidden");
    }
  });

  // Check active tab
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const isScholar = tab && tab.url && tab.url.includes("scholar.google.com");
  const isScopusTab = tab && tab.url && isScopusAuthorProfile(tab.url);
  
  if (isScholar) {
    wrongTabWarning.classList.add("hidden");
    btnScan.disabled = false;
    if (titleText) titleText.textContent = "SyncLens: Google Scholar Mode";
    if (subtitleText) subtitleText.textContent = "Google Scholar citation helper for Scholarivo";
  } else if (isScopusTab) {
    wrongTabWarning.classList.add("hidden");
    btnScan.disabled = false;
    if (titleText) titleText.textContent = "SyncLens: Scopus Mode";
    if (subtitleText) subtitleText.textContent = "Scopus citation helper for Scholarivo";
  } else {
    wrongTabWarning.classList.remove("hidden");
    btnScan.disabled = true;
  }
  
  btnScan.addEventListener("click", () => {
    const originalText = btnScan.innerHTML;
    btnScan.disabled = true;
    btnScan.innerHTML = "Scanning...";
    
    // Clear status
    syncStatus.classList.add("hidden");

    chrome.tabs.sendMessage(tab.id, { action: "SCAN_PROFILE" }, (response) => {
      btnScan.disabled = false;
      btnScan.innerHTML = originalText;

      if (chrome.runtime.lastError) {
        alert("Failed to communicate with content script. Please refresh the profile page and try again.");
        return;
      }
      
      if (response && response.success) {
        scanData = validateAndCleanPayload(response.data);
        updateUI(scanData);
      } else {
        if (response && response.error) {
          syncStatus.textContent = response.error;
          syncStatus.style.backgroundColor = "#fffbeb";
          syncStatus.style.color = "#b45309";
          syncStatus.style.border = "1px solid #fef3c7";
          syncStatus.classList.remove("hidden");
        } else {
          alert("Error scanning page: " + (response ? response.error : "Unknown error"));
        }
      }
    });
  });

  btnSend.addEventListener("click", async () => {
    if (!scanData) return;
    
    // Clear status
    syncStatus.classList.add("hidden");
    syncStatus.style.backgroundColor = "";
    syncStatus.style.color = "";
    syncStatus.style.border = "";

    const running = await isScholarivoRunning();
    if (!running) {
      syncStatus.textContent = "Scholarivo local server is not running. Start Scholarivo with npm run dev, then try again.";
      syncStatus.style.backgroundColor = "#fef2f2";
      syncStatus.style.color = "#991b1b";
      syncStatus.style.border = "1px solid #fee2e2";
      syncStatus.classList.remove("hidden");
      return;
    }

    const finalData = validateAndCleanPayload(scanData);
    const platform = finalData.platform || "Google Scholar";
    const targetUrl = platform === "Scopus" 
      ? "http://localhost:5173/admin/citation-sync?synclens=1&source=scopus"
      : "http://localhost:5173/admin/citation-sync?synclens=1";

    // Save to chrome local storage so app_receiver.js content script can read it
    chrome.storage.local.set({ pending_synclens_data: finalData }, () => {
      chrome.tabs.create({ url: targetUrl }, () => {
        syncStatus.textContent = "Opened Scholarivo. Waiting for authenticated server confirmation; the redirect alone is not a completed sync.";
        syncStatus.style.backgroundColor = "#eff6ff";
        syncStatus.style.color = "#1e40af";
        syncStatus.style.border = "1px solid #bfdbfe";
        syncStatus.classList.remove("hidden");
      });
    });
  });
  
  btnCopy.addEventListener("click", () => {
    if (!scanData) return;
    const finalData = validateAndCleanPayload(scanData);
    navigator.clipboard.writeText(JSON.stringify(finalData, null, 2))
      .then(() => {
        const originalText = btnCopy.innerHTML;
        btnCopy.innerHTML = "Copied!";
        setTimeout(() => {
          btnCopy.innerHTML = originalText;
        }, 1500);
      })
      .catch(err => {
        alert("Failed to copy JSON: " + err);
      });
  });
  
  btnDownload.addEventListener("click", () => {
    if (!scanData) return;
    const finalData = validateAndCleanPayload(scanData);
    const dateStr = new Date().toISOString().slice(0, 10);
    const blob = new Blob([JSON.stringify(finalData, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    
    const platformName = finalData.platform === "Scopus" ? "scopus" : "google-scholar";
    a.download = `scholarivo-synclens-${platformName}-export-${dateStr}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });
  
  function updateUI(data) {
    summarySection.classList.remove("hidden");
    previewSection.classList.remove("hidden");
    saveOptions.classList.remove("hidden");
    
    const isScopusData = data.platform === "Scopus";
    
    // Fill summary card
    const pubsCount = data.publications ? data.publications.length : 0;
    
    const labelPubs = document.getElementById("label-pubs");
    if (labelPubs) {
      labelPubs.textContent = isScopusData ? "Documents" : "Publications";
    }
    
    const labelCitations = document.getElementById("label-citations");
    if (labelCitations) {
      labelCitations.textContent = isScopusData ? "Scopus Citations" : "Google Scholar Citations";
    }
    
    const itemI10 = document.getElementById("item-i10index");
    if (itemI10) {
      itemI10.style.display = isScopusData ? "none" : "flex";
    }

    const profile = data.profile || {};
    let citationsVal = "Not detected";
    let hIndexVal = "Not detected";
    let docsVal = "Not detected";

    if (isScopusData) {
      const docsCount = profile.scopusDocuments !== undefined && profile.scopusDocuments !== null ? profile.scopusDocuments : null;
      if (docsCount !== null) {
        docsVal = docsCount;
      } else if (pubsCount > 0) {
        docsVal = pubsCount;
      }

      if (profile.scopusTotalCitations !== undefined && profile.scopusTotalCitations !== null) {
        citationsVal = profile.scopusTotalCitations;
      }
      
      if (profile.scopusHIndex !== undefined && profile.scopusHIndex !== null) {
        hIndexVal = profile.scopusHIndex;
      }
      
      document.getElementById("sum-pubs").textContent = docsVal;
      document.getElementById("sum-citations").textContent = citationsVal;
      document.getElementById("sum-hindex").textContent = hIndexVal;
    } else {
      document.getElementById("sum-pubs").textContent = pubsCount;
      
      if (profile.totalCitations !== undefined && profile.totalCitations !== null) {
        citationsVal = profile.totalCitations;
      } else {
        citationsVal = "-";
      }
      
      if (profile.hIndex !== undefined && profile.hIndex !== null) {
        hIndexVal = profile.hIndex;
      } else {
        hIndexVal = "-";
      }
      
      document.getElementById("sum-citations").textContent = citationsVal;
      document.getElementById("sum-hindex").textContent = hIndexVal;
      
      const i10El = document.getElementById("sum-i10index");
      if (i10El) {
        i10El.textContent = (profile.i10Index !== undefined && profile.i10Index !== null) ? profile.i10Index : "-";
      }
    }

    const date = new Date(data.exportedAt || data.extractedAt || new Date());
    document.getElementById("sum-time").textContent = "Extracted: " + date.toLocaleTimeString() + " " + date.toLocaleDateString();
    
    // Google Scholar extraction is reliable when the scanner returned its
    // canonical row list. Scopus applies its additional metric sanity checks.
    // Keep this in the outer scope because the shared diagnostics below also
    // render for Google Scholar.
    let profileMetricsReliable = true;

    // Check validation and warnings
    if (isScopusData) {
      const citations = profile.scopusTotalCitations;
      const hindex = profile.scopusHIndex;
      const docsVal = profile.scopusDocuments;
      const authorId = profile.scopusAuthorId;
      
      const detectedMetrics = [citations, docsVal, hindex].filter(value => value !== null && value !== undefined);
      profileMetricsReliable = Boolean(authorId && (pubsCount > 0 || detectedMetrics.length > 0));

      const expected = data.validation?.expectedDocuments || docsVal || 0;
      
      if (!profileMetricsReliable) {
        btnSend.disabled = true;
        const reason = !authorId ? "Scopus Author ID could not be detected." : "Scan the profile before sending.";
        btnSend.title = reason;
        syncStatus.textContent = reason;
        syncStatus.style.backgroundColor = "#fffbeb";
        syncStatus.style.color = "#b45309";
        syncStatus.style.border = "1px solid #fef3c7";
        syncStatus.classList.remove("hidden");
      } else if (pubsCount === 0) {
        btnSend.disabled = true;
        
        syncStatus.innerHTML = `
          <div style="margin-bottom: 8px;">Profile metrics were detected, but publication records could not be extracted reliably.</div>
          <div style="display: flex; gap: 8px;">
            <button id="btn-status-rescan" class="btn-primary" style="flex: 1; padding: 4px; font-size: 10px; height: auto;">Scan Again</button>
            <button id="btn-status-metrics-only" class="btn-secondary" style="flex: 1; padding: 4px; font-size: 10px; height: auto;">Send Profile Metrics Only</button>
          </div>
        `;
        syncStatus.style.backgroundColor = "#fffbeb";
        syncStatus.style.color = "#b45309";
        syncStatus.style.border = "1px solid #fef3c7";
        syncStatus.classList.remove("hidden");
        
        document.getElementById("btn-status-rescan").addEventListener("click", () => {
          btnScan.click();
        });
        
        document.getElementById("btn-status-metrics-only").addEventListener("click", () => {
          btnSend.disabled = false;
          scanData.publications = [];
          if (scanData.validation) {
            scanData.validation.publicationExtractionReliable = false;
          }
          btnSend.click();
        });
      } else {
        btnSend.title = "A secure Scholarivo session will be requested before anything is saved.";
        const hindexVal = profile.scopusHIndex;
        const citationsVal = profile.scopusTotalCitations;
        if (hindexVal === null || hindexVal === undefined || citationsVal === null || citationsVal === undefined) {
          btnSend.disabled = false;
          syncStatus.textContent = "Publication records were extracted successfully, but some profile metrics could not be detected. Existing Scholarivo metrics will be preserved for missing values.";
          syncStatus.style.backgroundColor = "#fffbeb";
          syncStatus.style.color = "#b45309";
          syncStatus.style.border = "1px solid #fef3c7";
          syncStatus.classList.remove("hidden");
        } else if (data.validation?.partialDocumentScan || pubsCount < expected) {
          btnSend.disabled = false;
          syncStatus.textContent = `${pubsCount} of ${expected} Scopus documents detected. Scroll through the document list and scan again.`;
          syncStatus.style.backgroundColor = "#fffbeb";
          syncStatus.style.color = "#b45309";
          syncStatus.style.border = "1px solid #fef3c7";
          syncStatus.classList.remove("hidden");
        } else {
          btnSend.disabled = false;
          syncStatus.classList.add("hidden");
        }
      }
    } else {
      btnSend.disabled = false;
      syncStatus.classList.add("hidden");
    }

    // Diagnostic details population
    const diagDetails = document.getElementById("diag-details");
    if (diagDetails) {
      document.getElementById("diag-profile-detected").textContent = profile.name || "None";
      document.getElementById("diag-abstract-controls").textContent = data.validation?.abstractControlsCount ?? 0;
      document.getElementById("diag-candidates").textContent = data.validation?.candidatePublicationsCount ?? 0;
      document.getElementById("diag-parsed").textContent = pubsCount;
      document.getElementById("diag-url").textContent = data.url || "Unknown";
      document.getElementById("diag-reason").textContent = data.validation?.failureReason || (pubsCount === 0 ? "Zero publication records parsed." : "None");

      if (pubsCount === 0 || !profileMetricsReliable) {
        diagDetails.classList.remove("hidden");
        diagDetails.open = true;
        diagDetails.scrollIntoView({ behavior: "smooth" });
      } else {
        diagDetails.classList.add("hidden");
      }
    }

    // Fill preview list
    const previewList = document.getElementById("preview-list");
    previewList.innerHTML = "";
    
    const previewItems = data.publications;
    previewItems.forEach(pub => {
      const item = document.createElement("div");
      item.className = "preview-item";
      
      const title = document.createElement("div");
      title.className = "preview-title";
      title.textContent = pub.title;
      
      const meta = document.createElement("div");
      meta.className = "preview-meta";
      
      const year = document.createElement("span");
      year.textContent = pub.year ? "Year: " + pub.year : "";
      
      const cites = document.createElement("span");
      const count = isScopusData ? pub.scopusCitations : pub.googleScholarCitations;
      cites.textContent = count === null || count === undefined
        ? "Citation count unavailable"
        : "Citations: " + count;
      
      item.appendChild(title);
      
      // Render sourceTitle only if it is non-empty/clean
      if (pub.sourceTitle && pub.sourceTitle.trim()) {
        const source = document.createElement("div");
        source.className = "preview-source";
        source.style.fontSize = "10px";
        source.style.color = "#64748b";
        source.style.marginTop = "3px";
        source.style.fontStyle = "italic";
        source.textContent = pub.sourceTitle;
        item.appendChild(source);
      }
      
      meta.appendChild(year);
      meta.appendChild(cites);
      item.appendChild(meta);
      previewList.appendChild(item);
    });
  }
});
