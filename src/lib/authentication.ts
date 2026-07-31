export const AUTHENTICATED_ENTRY_ROUTE = "/admin";
export const MINIMUM_PASSWORD_LENGTH = 10;

export type AuthenticationAction = "sign-in" | "sign-up" | "password-reset" | "password-update";

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function isValidEmail(value: string): boolean {
  const normalized = normalizeEmail(value);
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized);
}

export function isSecurePassword(value: string): boolean {
  return Array.from(value).length >= MINIMUM_PASSWORD_LENGTH;
}

export function safeAuthenticationReturnTo(value: string | null | undefined): string {
  const requested = String(value || "").trim();
  if (
    !requested.startsWith("/") ||
    requested.startsWith("//") ||
    requested === "/admin/login" ||
    requested.startsWith("/auth/")
  ) {
    return AUTHENTICATED_ENTRY_ROUTE;
  }
  return requested;
}

export function getAuthenticationErrorMessage(
  action: AuthenticationAction,
  error: unknown,
): string {
  const candidate = error as { code?: unknown; message?: unknown; status?: unknown } | null;
  const code = String(candidate?.code || "").toLowerCase();
  const message = String(candidate?.message || "").toLowerCase();
  const status = Number(candidate?.status || 0);

  if (code.includes("email_not_confirmed") || message.includes("email not confirmed")) {
    return "Verify your email address before signing in.";
  }
  if (
    code.includes("invalid_credentials") ||
    message.includes("invalid login credentials") ||
    message.includes("invalid credentials")
  ) {
    return "The email or password is incorrect.";
  }
  if (
    code.includes("user_already_exists") ||
    code.includes("email_exists") ||
    message.includes("already registered") ||
    message.includes("already been registered") ||
    message.includes("user already exists")
  ) {
    return "An account already uses this email address. Sign in or reset your password.";
  }
  if (code.includes("weak_password") || message.includes("password should be at least")) {
    return `Use a password with at least ${MINIMUM_PASSWORD_LENGTH} characters.`;
  }
  if (code.includes("signup_disabled") || message.includes("signups not allowed")) {
    return "Account creation is temporarily unavailable.";
  }
  if (
    status === 429 ||
    code.includes("rate_limit") ||
    message.includes("rate limit") ||
    message.includes("too many requests")
  ) {
    return "Too many authentication attempts were made. Wait a moment and try again.";
  }
  if (
    status >= 500 ||
    code.includes("request_timeout") ||
    message.includes("failed to fetch") ||
    message.includes("network") ||
    message.includes("timeout")
  ) {
    return "Scholarivo authentication is temporarily unavailable. Try again shortly.";
  }

  if (action === "sign-up") return "Your account could not be created. Try again.";
  if (action === "password-reset") return "The reset request could not be completed. Try again shortly.";
  if (action === "password-update") return "Your password could not be updated. Request a new reset link and try again.";
  return "Sign-in could not be completed. Try again.";
}
