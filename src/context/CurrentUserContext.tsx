import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { getSupabaseClient, repositoryMode, type RepositoryMode } from "@/lib/supabaseClient";
import { resolveScholarDisplayName } from "@/lib/scholarIdentity";

export type ScholarivoRole = "platform_owner" | "platform_admin" | "scholar";
export type ScholarStatus = "pending" | "active" | "suspended" | "deactivated" | "deleted";
export type OnboardingStatus = "not_started" | "in_progress" | "completed";

export interface CurrentScholar {
  id: string;
  authUserId: string;
  displayName: string;
  publicSlug: string;
  status: ScholarStatus;
  onboardingStatus: OnboardingStatus;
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
  ["not_started", "in_progress", "completed"].includes(String(value))
    ? value as OnboardingStatus
    : "not_started";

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
    .select("id,auth_user_id,display_name,account_role,status,onboarding_status,is_test_account,scholar_public_identity(public_slug,public_enabled)")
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
    const applySession = async (next: Session | null) => {
      if (!active) return;
      setSession(next);
      if (!next) {
        setUser(anonymousUser);
        setScholar(null);
        setLoading(false);
        return;
      }
      try {
        const identity = await loadSupabaseIdentity(next);
        if (!active) return;
        setUser(identity.user);
        setScholar(identity.scholar);
        setConfigurationError(undefined);
      } catch {
        if (!active) return;
        setUser(anonymousUser);
        setScholar(null);
        setConfigurationError("Your authenticated Scholarivo profile could not be loaded.");
      } finally {
        if (active) setLoading(false);
      }
    };
    client.auth.getSession().then(({ data }) => applySession(data.session));
    const { data: listener } = client.auth.onAuthStateChange((_event, next) => {
      queueMicrotask(() => applySession(next));
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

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
    const { data, error } = await client.auth.signInWithPassword({ email: email.trim(), password });
    if (error || !data.session) return { ok: false, message: error?.message || "Sign-in failed." };
    return { ok: true };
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
    if (repositoryMode === "supabase") await getSupabaseClient()?.auth.signOut();
    setSession(null);
    setUser(anonymousUser);
    setScholar(null);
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
    const { data, error } = await client.auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo: redirectTo,
        data: {
          display_name: displayName.trim(),
          full_name: displayName.trim(),
        },
      },
    });
    if (error) return { ok: false, message: error.message };
    return { ok: true, verificationRequired: !data.session };
  };

  const resetPassword = async (email: string): Promise<AuthenticationResult> => {
    const client = getSupabaseClient();
    if (!client) return { ok: false, message: "Password reset requires Supabase configuration." };
    const redirectTo = `${String(import.meta.env.VITE_APP_URL || window.location.origin).replace(/\/$/, "")}/auth/update-password`;
    const { error } = await client.auth.resetPasswordForEmail(email.trim(), { redirectTo });
    return error ? { ok: false, message: error.message } : { ok: true };
  };

  const updatePassword = async (password: string): Promise<AuthenticationResult> => {
    const client = getSupabaseClient();
    if (!client) return { ok: false, message: "Password update requires Supabase configuration." };
    const { error } = await client.auth.updateUser({ password });
    return error ? { ok: false, message: error.message } : { ok: true };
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
