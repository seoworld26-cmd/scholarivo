export const LEGACY_PUBLICATION_STORAGE_KEY = "publications_list";
export const ACTIVE_ACCOUNT_ID_STORAGE_KEY = "scholarivo_active_account_id";
export const ACTIVE_PROFILE_ID_STORAGE_KEY = "scholarivo_active_profile_id";

interface BootstrapState {
  hadPersistedProfile: boolean;
  hadPersistedPublications: boolean;
  demonstrationFallbackUsed: boolean;
}

const safeParse = (key: string) => {
  try { const value = JSON.parse(localStorage.getItem(key) || "null"); return value && typeof value === "object" ? value : undefined; }
  catch { return undefined; }
};

export const INITIAL_SCHOLAR_BOOTSTRAP_STATE: BootstrapState = {
  hadPersistedProfile: localStorage.getItem("scholar_profile") !== null,
  hadPersistedPublications: localStorage.getItem(LEGACY_PUBLICATION_STORAGE_KEY) !== null,
  demonstrationFallbackUsed: localStorage.getItem("scholar_profile") === null && localStorage.getItem(LEGACY_PUBLICATION_STORAGE_KEY) === null,
};

const explicitId = (...values: unknown[]) => values.map(value => String(value ?? "").trim()).find(Boolean);

export function resolveActiveScholarIdentity() {
  const profile = safeParse("scholar_profile") as any;
  const account = safeParse("account_settings") as any;
  const demonstrationFallbackUsed = INITIAL_SCHOLAR_BOOTSTRAP_STATE.demonstrationFallbackUsed;
  const accountId = explicitId(
    localStorage.getItem(ACTIVE_ACCOUNT_ID_STORAGE_KEY), account?.accountId, account?.id,
    profile?.accountId,
  ) || (demonstrationFallbackUsed ? "demo_account" : "local_owner_account");
  const profileId = explicitId(
    localStorage.getItem(ACTIVE_PROFILE_ID_STORAGE_KEY), profile?.profileId, profile?.id, account?.profileId,
  ) || (demonstrationFallbackUsed ? "demo_profile" : "local_owner_profile");
  const namespacedKey = `scholarivo_publications:${profileId}`;
  const publicationStorageNamespace = localStorage.getItem(namespacedKey) !== null ? namespacedKey : LEGACY_PUBLICATION_STORAGE_KEY;
  return {
    accountId,
    profileId,
    displayName: String(profile?.name || profile?.fullName || account?.displayName || "Unnamed scholar"),
    publicationStorageNamespace,
    demonstrationFallbackUsed,
  };
}

const publicationBelongsToProfile = (publication: any, profileId: string, accountId: string) => {
  const owner = explicitId(publication?.profileId, publication?.scholarProfileId, publication?.accountId);
  return !owner || owner === profileId || owner === accountId;
};

export function loadScholarPublications(profileId: string) {
  const identity = resolveActiveScholarIdentity();
  if (!profileId || profileId !== identity.profileId) return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(identity.publicationStorageNamespace) || "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(publication => publication && typeof publication === "object" && publicationBelongsToProfile(publication, identity.profileId, identity.accountId));
  } catch {
    return [];
  }
}

export function saveScholarPublications(profileId: string, publications: any[]) {
  const identity = resolveActiveScholarIdentity();
  if (profileId !== identity.profileId) throw new Error("Publication storage does not belong to the active scholar profile.");
  localStorage.setItem(identity.publicationStorageNamespace, JSON.stringify(Array.isArray(publications) ? publications : []));
}

export function getScholarPublicationRuntimeDiagnostics(profileId: string) {
  const identity = resolveActiveScholarIdentity();
  const records = loadScholarPublications(profileId);
  return { ...identity, recordsLoaded: records.length };
}
