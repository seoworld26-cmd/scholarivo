import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { getSupabaseClient, repositoryMode, type RepositoryMode } from "@/lib/supabaseClient";
import { resolveScholarDisplayName } from "@/lib/scholarIdentity";
import { getAuthenticationErrorMessage, normalizeEmail } from "@/lib/authentication";

export type ScholarivoRole = "platform_owner" | "platform_admin" | "scholar";
export type ScholarStatus = "pending" | "active" | "suspended" | "deactivated" | "deleted";
export type OnboardingStatus = "not_started" | "in_progress" | "identity_pending" | "profile_review_pending" | "completed";

export interface CurrentScholar {
  id: string;
  authUserId: string;
  displayName: string;
  publicSlug: string;
  status: ScholarStatus;
  onboardingStatus: OnboardingStatus;
  onboardingStep: number;
  onboardingStartedAt: string | null;
  onboardingCompletedAt: string | null;
  googleScholarProfileUrl: string;
  googleScholarUserId: string;
  orcidId: string;
  orcidConnectedAt: string | null;
  orcidLastSyncAt: string | null;
  orcidLastSuccessAt: string | null;
  orcidLastSyncStatus: string;
  orcidSyncError: string;
  orcidNextSyncAt: string | null;
  orcidAutoSyncEnabled: boolean;
  orcidLastSyncResult: {
    worksFound: number;
    worksAdded: number;
    worksMatched: number;
    worksUpdated: number;
    worksRequiringReview: number;
    failedItems?: number;
  } | null;
  publicEnabled: boolean;
  isTestAccount: boolean;
}

export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  role: ScholarivoRole;
  authenticationSource: "local_prototype" | "supabase" | "anonymous";
}

export interface AuthenticationResult {
  ok: boolean;
  message?: string;
  verificationRequired?: boolean;
}

interface AuthenticationContextValue {
  session: Session | null;
  user: CurrentUser;
  scholar: CurrentScholar | null;
  scholarId: string | null;
  accountRole: ScholarivoRole | null;
  scholarStatus: ScholarStatus | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isScholarNetworkMember: boolean;
  isPlatformOwner: boolean;
  mode: RepositoryMode;
  configurationError?: string;
  signIn: (email: string, password: string) => Promise<AuthenticationResult>;
  signInDemo: () => Promise<AuthenticationResult>;
  signOut: () => Promise<void>;
  signUp: (email: string, password: string, displayName: string) => Promise<AuthenticationResult>;
  resetPassword: (email: string) => Promise<AuthenticationResult>;
  updatePassword: (password: string) => Promise<AuthenticationResult>;
  refreshIdentity: () => Promise<void>;
}

const anonymousUser: CurrentUser = {
  id: "",
  name: "Signed-out visitor",
  email: "",
  role: "scholar",
  authenticationSource: "anonymous",
};
const CurrentUserContext = createContext<CurrentUser>(anonymousUser);
const AuthenticationContext = createContext<AuthenticationContextValue | undefined>(undefined);

const safeRole = (value: unknown): ScholarivoRole =>
  value === "platform_owner" || value === "platform_admin" ? value : "scholar";
const safeStatus = (value: unknown): ScholarStatus =>
  ["pending", "active", "suspended", "deactivated", "deleted"].includes(String(value))
    ? value as ScholarStatus
    : "pending";
const safeOnboarding = (value: unknown): OnboardingStatus =>
  ["not_started", "in_progress", "identity_pending", "profile_review_pending", "completed"].includes(String(value))
    ? value as OnboardingStatus
    : "not_started";

const safeOrcidSyncResult = (value: unknown): CurrentScholar["orcidLastSyncResult"] => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const result = value as Record<string, unknown>;
  return {
    worksFound: Number(result.worksFound) || 0,
    worksAdded: Number(result.worksAdded) || 0,
    worksMatched: Number(result.worksMatched) || 0,
    worksUpdated: Number(result.worksUpdated) || 0,
    worksRequiringReview: Number(result.worksRequiringReview) || 0,
    failedItems: Number(result.failedItems ?? result.worksFailed) || 0,
  };
};

export function isValidNetworkMembership(
  authenticated: boolean,
  scholar: CurrentScholar | null,
): boolean {
  return Boolean(
    authenticated &&
    scholar &&
    scholar.status === "active" &&
    scholar.onboardingStatus === "completed",
  );
}

async function loadSupabaseIdentity(session: Session): Promise<{
  user: CurrentUser;
  scholar: CurrentScholar | null;
}> {
  const client = getSupabaseClient();
  if (!client) return { user: anonymousUser, scholar: null };
  const { data, error } = await client
    .from("profiles")
    .select("id,auth_user_id,display_name,account_role,status,onboarding_status,onboarding_step,onboarding_started_at,onboarding_completed_at,google_scholar_profile_url,google_scholar_user_id,orcid_id,orcid_connected_at,orcid_last_sync_at,orcid_last_success_at,orcid_last_sync_status,orcid_sync_error,orcid_next_sync_at,orcid_auto_sync_enabled,orcid_last_sync_result,is_test_account,scholar_public_identity(public_slug,public_enabled)")
    .eq("auth_user_id", session.user.id)
    .maybeSingle();
  if (error) throw error;
  const identity = Array.isArray(data?.scholar_public_identity)
    ? data?.scholar_public_identity[0]
    : data?.scholar_public_identity;
  const user: CurrentUser = {
    id: session.user.id,
    name: resolveScholarDisplayName(data?.display_name, session.user.user_metadata),
    email: String(session.user.email || ""),
    role: safeRole(data?.account_role || session.user.app_metadata?.role),
    authenticationSource: "supabase",
  };
  const scholar = data ? {
    id: String(data.id),
    authUserId: String(data.auth_user_id),
    displayName: String(data.display_name || user.name),
    publicSlug: String(identity?.public_slug || ""),
    status: safeStatus(data.status),
    onboardingStatus: safeOnboarding(data.onboarding_status),
    onboardingStep: Number.isFinite(Number(data.onboarding_step)) ? Number(data.onboarding_step) : 1,
    onboardingStartedAt: data.onboarding_started_at ? String(data.onboarding_started_at) : null,
    onboardingCompletedAt: data.onboarding_completed_at ? String(data.onboarding_completed_at) : null,
    googleScholarProfileUrl: String(data.google_scholar_profile_url || ""),
    googleScholarUserId: String(data.google_scholar_user_id || ""),
    orcidId: String(data.orcid_id || ""),
    orcidConnectedAt: data.orcid_connected_at ? String(data.orcid_connected_at) : null,
    orcidLastSyncAt: data.orcid_last_sync_at ? String(data.orcid_last_sync_at) : null,
    orcidLastSuccessAt: data.orcid_last_success_at ? String(data.orcid_last_success_at) : null,
    orcidLastSyncStatus: String(data.orcid_last_sync_status || ""),
    orcidSyncError: data.orcid_sync_error ? "Synchronization needs attention." : "",
    orcidNextSyncAt: data.orcid_next_sync_at ? String(data.orcid_next_sync_at) : null,
    orcidAutoSyncEnabled: data.orcid_auto_sync_enabled === true,
    orcidLastSyncResult: safeOrcidSyncResult(data.orcid_last_sync_result),
    publicEnabled: identity?.public_enabled === true,
    isTestAccount: data.is_test_account === true,
  } satisfies CurrentScholar : null;
  return { user, scholar };
}

export function CurrentUserProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<CurrentUser>(anonymousUser);
  const [scholar, setScholar] = useState<CurrentScholar | null>(null);
  const [isLoading, setLoading] = useState(repositoryMode !== "unavailable");
  const [configurationError, setConfigurationError] = useState<string>();
  const sessionRequest = useRef(0);
  const activeSessionToken = useRef<string | null>(null);

  const applySession = useCallback(async (next: Session | null): Promise<boolean> => {
    const request = ++sessionRequest.current;
    const token = next?.access_token || null;
    activeSessionToken.current = token;
    setSession(next);
    if (!next) {
      setUser(anonymousUser);
      setScholar(null);
      setLoading(false);
      return true;
    }
    setLoading(true);
    try {
      const identity = await loadSupabaseIdentity(next);
      if (request !== sessionRequest.current && token !== activeSessionToken.current) return false;
      setUser(identity.user);
      setScholar(identity.scholar);
      setConfigurationError(undefined);
      return true;
    } catch {
      if (request !== sessionRequest.current && token !== activeSessionToken.current) return false;
      setUser(anonymousUser);
      setScholar(null);
      setConfigurationError("Your authenticated Scholarivo profile could not be loaded.");
      return false;
    } finally {
      if (token === activeSessionToken.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (repositoryMode === "local-development") {
      let active = true;
      if (import.meta.env.DEV) {
        void import("@/lib/localDevelopmentAuth").then(local => {
          if (!active) return;
          const authenticated = local.readLocalDevelopmentSession();
          const identity = local.getLocalDevelopmentIdentity();
          setUser(authenticated ? identity.user : anonymousUser);
          setScholar(authenticated ? identity.scholar : null);
          setLoading(false);
        });
      } else {
        setUser(anonymousUser);
        setScholar(null);
        setLoading(false);
      }
      return () => { active = false; };
    }
    if (repositoryMode === "unavailable") {
      setConfigurationError("Supabase configuration is required in production.");
      setUser(anonymousUser);
      setScholar(null);
      setLoading(false);
      return;
    }
    const client = getSupabaseClient();
    if (!client) return;
    let active = true;
    void client.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) {
        setConfigurationError("Scholarivo could not restore your secure session. Sign in again.");
        void applySession(null);
        return;
      }
      void applySession(data.session);
    }).catch(() => {
      if (!active) return;
      setConfigurationError("Scholarivo authentication is temporarily unavailable. Try again shortly.");
      void applySession(null);
    });
    const { data: listener } = client.auth.onAuthStateChange((_event, next) => {
      queueMicrotask(() => { if (active) void applySession(next); });
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [applySession]);

  const signIn = async (email: string, password: string): Promise<AuthenticationResult> => {
    if (repositoryMode === "local-development") {
      if (!import.meta.env.DEV) return { ok: false, message: "Production authentication is not configured." };
      const local = await import("@/lib/localDevelopmentAuth");
      if (!local.authenticateLocalDevelopment(email, password)) {
        return { ok: false, message: "The email or password is incorrect." };
      }
      const identity = local.getLocalDevelopmentIdentity();
      setUser(identity.user);
      setScholar(identity.scholar);
      return { ok: true };
    }
    const client = getSupabaseClient();
    if (!client) return { ok: false, message: "Production authentication is not configured." };
    setLoading(true);
    try {
      const { data, error } = await client.auth.signInWithPassword({ email: normalizeEmail(email), password });
      if (error || !data.session) {
        setLoading(false);
        return { ok: false, message: getAuthenticationErrorMessage("sign-in", error) };
      }
      const restored = await applySession(data.session);
      return restored
        ? { ok: true }
        : { ok: false, message: "Your account was authenticated, but the Scholarivo profile could not be loaded." };
    } catch (error) {
      setLoading(false);
      return { ok: false, message: getAuthenticationErrorMessage("sign-in", error) };
    }
  };

  const signInDemo = async (): Promise<AuthenticationResult> => {
    if (!import.meta.env.DEV || repositoryMode !== "local-development") {
      return { ok: false, message: "Demo sign-in is available only in local development." };
    }
    const local = await import("@/lib/localDevelopmentAuth");
    local.createLocalDevelopmentSession();
    const identity = local.getLocalDevelopmentIdentity();
    setUser(identity.user);
    setScholar(identity.scholar);
    return { ok: true };
  };

  const signOut = async () => {
    if (import.meta.env.DEV && repositoryMode === "local-development") {
      const local = await import("@/lib/localDevelopmentAuth");
      local.clearLocalDevelopmentSession();
    }
    if (repositoryMode === "supabase") {
      try {
        await getSupabaseClient()?.auth.signOut({ scope: "local" });
      } catch {
        // Local authentication state is still cleared below and protected routes fail closed.
      }
    }
    setConfigurationError(undefined);
    await applySession(null);
  };

  const refreshIdentity = async () => {
    if (repositoryMode !== "supabase" || !session) return;
    const identity = await loadSupabaseIdentity(session);
    setUser(identity.user);
    setScholar(identity.scholar);
    setConfigurationError(undefined);
  };

  const signUp = async (
    email: string,
    password: string,
    displayName: string,
  ): Promise<AuthenticationResult> => {
    const client = getSupabaseClient();
    if (!client) return { ok: false, message: "Supabase signup is unavailable in local demo mode." };
    const redirectTo = `${String(import.meta.env.VITE_APP_URL || window.location.origin).replace(/\/$/, "")}/auth/callback`;
    setLoading(true);
    try {
      const { data, error } = await client.auth.signUp({
        email: normalizeEmail(email),
        password,
        options: {
          emailRedirectTo: redirectTo,
          data: {
            display_name: displayName.trim(),
            full_name: displayName.trim(),
          },
        },
      });
      if (error) {
        setLoading(false);
        return { ok: false, message: getAuthenticationErrorMessage("sign-up", error) };
      }
      if (!data.session) {
        setLoading(false);
        return { ok: true, verificationRequired: true };
      }
      const restored = await applySession(data.session);
      return restored
        ? { ok: true, verificationRequired: false }
        : { ok: false, message: "Your account was created, but the Scholarivo profile could not be loaded." };
    } catch (error) {
      setLoading(false);
      return { ok: false, message: getAuthenticationErrorMessage("sign-up", error) };
    }
  };

  const resetPassword = async (email: string): Promise<AuthenticationResult> => {
    const client = getSupabaseClient();
    if (!client) return { ok: false, message: "Password reset requires Supabase configuration." };
    const redirectTo = `${String(import.meta.env.VITE_APP_URL || window.location.origin).replace(/\/$/, "")}/auth/update-password`;
    try {
      const { error } = await client.auth.resetPasswordForEmail(normalizeEmail(email), { redirectTo });
      return error
        ? { ok: false, message: getAuthenticationErrorMessage("password-reset", error) }
        : { ok: true };
    } catch (error) {
      return { ok: false, message: getAuthenticationErrorMessage("password-reset", error) };
    }
  };

  const updatePassword = async (password: string): Promise<AuthenticationResult> => {
    const client = getSupabaseClient();
    if (!client) return { ok: false, message: "Password update requires Supabase configuration." };
    try {
      const { error } = await client.auth.updateUser({ password });
      return error
        ? { ok: false, message: getAuthenticationErrorMessage("password-update", error) }
        : { ok: true };
    } catch (error) {
      return { ok: false, message: getAuthenticationErrorMessage("password-update", error) };
    }
  };

  const isAuthenticated = Boolean(
    repositoryMode === "local-development"
      ? user.authenticationSource === "local_prototype"
      : session && user.authenticationSource === "supabase",
  );
  const value = useMemo<AuthenticationContextValue>(() => ({
    session,
    user,
    scholar,
    scholarId: scholar?.id || null,
    accountRole: isAuthenticated ? user.role : null,
    scholarStatus: scholar?.status || null,
    isAuthenticated,
    isLoading,
    isScholarNetworkMember: isValidNetworkMembership(isAuthenticated, scholar),
    isPlatformOwner: isAuthenticated && (user.role === "platform_owner" || user.role === "platform_admin"),
    mode: repositoryMode,
    configurationError,
    signIn,
    signInDemo,
    signOut,
    signUp,
    resetPassword,
    updatePassword,
    refreshIdentity,
  }), [configurationError, isAuthenticated, isLoading, scholar, session, user]);

  return <CurrentUserContext.Provider value={user}>
    <AuthenticationContext.Provider value={value}>{children}</AuthenticationContext.Provider>
  </CurrentUserContext.Provider>;
}

export function useCurrentUser(): CurrentUser {
  return useContext(CurrentUserContext);
}

export function useAuthentication(): AuthenticationContextValue {
  const value = useContext(AuthenticationContext);
  if (!value) throw new Error("useAuthentication must be used within CurrentUserProvider");
  return value;
}

export function hasRole(user: Pick<CurrentUser, "role">, ...roles: ScholarivoRole[]): boolean {
  return roles.includes(user.role);
}

export function canAccessOwnerPanel(user: Pick<CurrentUser, "role" | "authenticationSource">): boolean {
  return user.authenticationSource !== "anonymous" && hasRole(user, "platform_owner", "platform_admin");
}
