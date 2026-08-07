const httpUrl = (value: string) => {
  try {
    const url = new URL(value);
    if (!/^https?:$/.test(url.protocol) || url.username || url.password) return null;
    return url;
  } catch {
    return null;
  }
};

export function resolveInvitationRedirectUrl(
  configuredRedirect: string | undefined,
  applicationUrl: string,
): string | null {
  const app = httpUrl(applicationUrl.trim());
  if (!app) return null;

  const explicit = String(configuredRedirect || "").trim();
  if (!explicit) {
    return `${app.origin}/auth/accept-invite`;
  }

  const redirect = httpUrl(explicit);
  if (
    !redirect ||
    redirect.origin !== app.origin ||
    redirect.pathname.replace(/\/+$/, "") !== "/auth/accept-invite" ||
    redirect.search ||
    redirect.hash
  ) return null;
  return `${redirect.origin}/auth/accept-invite`;
}

export function buildInvitationOptions(redirectTo: string, displayName: string) {
  return {
    redirectTo,
    data: {
      display_name: displayName,
      full_name: displayName,
      scholarivo_invited: true,
    },
  };
}
