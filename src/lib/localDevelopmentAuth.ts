import type { CurrentScholar, CurrentUser } from "@/context/CurrentUserContext";

const LOCAL_AUTH_SESSION_KEY = "scholarivo_local_authenticated_session";
const LOCAL_DEVELOPMENT_EMAIL = "dr.james@msu.edu.my";
const LOCAL_DEVELOPMENT_PASSWORD = "demo1234";

const localUser: CurrentUser = {
  id: "local_owner_muhammad_ahmad",
  name: "Dr. Muhammad Ahmad",
  email: LOCAL_DEVELOPMENT_EMAIL,
  role: "platform_owner",
  authenticationSource: "local_prototype",
};

const localScholar: CurrentScholar = {
  id: "local_owner_profile",
  authUserId: localUser.id,
  displayName: "Dr. Muhammad Ahmad",
  publicSlug: "muhammad-ahmad",
  status: "active",
  onboardingStatus: "completed",
  onboardingStep: 3,
  onboardingStartedAt: null,
  onboardingCompletedAt: null,
  googleScholarProfileUrl: "",
  googleScholarUserId: "",
  orcidId: "",
  orcidConnectedAt: null,
  orcidLastSyncAt: null,
  orcidLastSuccessAt: null,
  orcidLastSyncStatus: "",
  orcidSyncError: "",
  orcidNextSyncAt: null,
  orcidAutoSyncEnabled: false,
  orcidLastSyncResult: null,
  publicEnabled: true,
  isTestAccount: false,
};

export const readLocalDevelopmentSession = () =>
  sessionStorage.getItem(LOCAL_AUTH_SESSION_KEY) === "true";

export const authenticateLocalDevelopment = (email: string, password: string) => {
  const valid = email.trim().toLowerCase() === LOCAL_DEVELOPMENT_EMAIL && password === LOCAL_DEVELOPMENT_PASSWORD;
  if (valid) sessionStorage.setItem(LOCAL_AUTH_SESSION_KEY, "true");
  return valid;
};

export const createLocalDevelopmentSession = () =>
  sessionStorage.setItem(LOCAL_AUTH_SESSION_KEY, "true");

export const clearLocalDevelopmentSession = () =>
  sessionStorage.removeItem(LOCAL_AUTH_SESSION_KEY);

export const getLocalDevelopmentIdentity = () => ({ user: localUser, scholar: localScholar });
