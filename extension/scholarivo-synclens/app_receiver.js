// Scholarivo SyncLens app_receiver.js content script
const startScholarSyncHandshake = () => {
  if (!window.location.search.includes("synclens=1")) return;

  let completed = false;
  let attempts = 0;
  let retryTimer;

  const cleanup = () => {
    if (retryTimer) window.clearTimeout(retryTimer);
    window.removeEventListener("message", receiveSession);
  };

  const requestSession = () => {
    if (completed || attempts >= 5) return;
    attempts += 1;
    const provider = new URLSearchParams(window.location.search).get("source") === "scopus" ? "scopus" : "google_scholar";
    window.postMessage({ type: "SCHOLARIVO_SYNCLENS_SESSION_REQUEST", provider }, window.location.origin);
    retryTimer = window.setTimeout(requestSession, 2000);
  };

  const receiveSession = (event) => {
    if (event.source !== window || event.origin !== window.location.origin) return;
    if (event.data?.type === "SCHOLARIVO_SYNCLENS_SESSION_ERROR") {
      completed = true;
      cleanup();
      chrome.storage.local.set({ last_synclens_result: {
        status: "error", error: event.data.error || "ScholarSync session could not be created.",
        completedAt: new Date().toISOString(),
      } });
      return;
    }
    if (event.data?.type !== "SCHOLARIVO_SYNCLENS_SESSION_READY" || completed) return;
    completed = true;
    cleanup();
    chrome.storage.local.get("pending_synclens_data", (result) => {
      if (!result?.pending_synclens_data) return;
      window.postMessage({
        type: "SCHOLARIVO_SYNCLENS_DATA",
        payload: result.pending_synclens_data,
        session: event.data.session,
      }, window.location.origin);
    });
  };

  const receiveResult = (event) => {
    if (event.source !== window || event.origin !== window.location.origin
      || event.data?.type !== "SCHOLARIVO_SYNCLENS_RESULT") return;
    chrome.storage.local.set({ last_synclens_result: event.data.result }, () => {
      if (event.data.result?.status === "success") chrome.storage.local.remove("pending_synclens_data");
    });
  };

  window.addEventListener("message", receiveSession);
  window.addEventListener("message", receiveResult);
  requestSession();
};

// document_idle content scripts may run either before or after the page load
// event. Start immediately when load has already completed.
if (document.readyState === "complete") {
  startScholarSyncHandshake();
} else {
  window.addEventListener("load", startScholarSyncHandshake, { once: true });
}
