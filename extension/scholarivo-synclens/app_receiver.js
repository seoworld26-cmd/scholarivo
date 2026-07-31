// Scholarivo SyncLens app_receiver.js content script
window.addEventListener("load", () => {
  if (window.location.search.includes("synclens=1")) {
    chrome.storage.local.get("pending_synclens_data", (result) => {
      if (result && result.pending_synclens_data) {
        const payload = result.pending_synclens_data;
        const payloadStr = JSON.stringify(payload);
        
        // Write to page's localStorage as a robust fallback
        window.localStorage.setItem("scholarivo_pending_synclens_import", payloadStr);

        // Emit postMessage event
        window.postMessage({
          type: "SCHOLARIVO_SYNCLENS_DATA",
          payload: payload
        }, "*");

        console.log("Scholarivo SyncLens: Scanned payload injected successfully via postMessage and localStorage.");
        
        // Clean up pending data from extension storage
        chrome.storage.local.remove("pending_synclens_data");
      }
    });
  }
});
