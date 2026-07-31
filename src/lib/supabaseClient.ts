import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type RepositoryMode = "local-development" | "supabase" | "unavailable";

const supabaseUrl = String(import.meta.env.VITE_SUPABASE_URL || "").trim();
const supabaseAnonKey = String(
  import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "",
).trim();

const looksLikeSupabaseUrl = /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(supabaseUrl);
const looksLikePublicKey = /^(eyJ|sb_publishable_)/.test(supabaseAnonKey);

export const supabaseConfiguration = {
  configured: looksLikeSupabaseUrl && looksLikePublicKey,
  hasUrl: Boolean(supabaseUrl),
  hasPublicKey: Boolean(supabaseAnonKey),
  invalid:
    (Boolean(supabaseUrl) || Boolean(supabaseAnonKey)) &&
    !(looksLikeSupabaseUrl && looksLikePublicKey),
} as const;

export const repositoryMode: RepositoryMode = supabaseConfiguration.configured
  ? "supabase"
  : import.meta.env.DEV
    ? "local-development"
    : "unavailable";

let client: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!supabaseConfiguration.configured) return null;
  if (!client) {
    client = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return client;
}

export function requireSupabaseClient(): SupabaseClient {
  const resolved = getSupabaseClient();
  if (!resolved) {
    throw new Error(
      import.meta.env.DEV
        ? "Supabase is not configured. The explicit local-development adapter remains active."
        : "Scholarivo production authentication is unavailable because Supabase is not configured.",
    );
  }
  return resolved;
}

export function assertNoPrivilegedFrontendSecrets(): boolean {
  const names = Object.keys(import.meta.env);
  return !names.some(name =>
    /SERVICE_ROLE|DATABASE_PASSWORD|JWT_SECRET|SMTP_PASSWORD|SUPABASE_SECRET/i.test(name),
  );
}
