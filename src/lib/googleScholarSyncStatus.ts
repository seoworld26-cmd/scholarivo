export type GoogleScholarSyncState = "not-connected" | "ready" | "synced" | "error";

export function resolveGoogleScholarSyncStatus(input: {
  profileUrl?: string;
  status?: string;
  lastSyncedAt?: string;
}): { state: GoogleScholarSyncState; message: string } {
  if (!input.profileUrl) return { state: "not-connected", message: "Connect Scholarivo SyncLens to import Google Scholar metrics." };
  if (input.status === "error") return { state: "error", message: "Google Scholar metrics could not be synchronized. Try again." };
  if (input.status === "synced" && input.lastSyncedAt) {
    const date = new Date(input.lastSyncedAt);
    const formatted = Number.isNaN(date.getTime()) ? input.lastSyncedAt : date.toLocaleString();
    return { state: "synced", message: `Last synced ${formatted} using Scholarivo SyncLens.` };
  }
  return { state: "ready", message: "Google Scholar profile linked. Sync metrics using Scholarivo SyncLens." };
}
