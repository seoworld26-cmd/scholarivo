# Scholarivo invited-user acceptance

## Application behavior

- Owner invitations are created only by the authenticated `invite-scholar` Edge Function.
- The function validates an active `platform_owner` or `platform_admin` profile before using the server-side admin client.
- `inviteUserByEmail` always receives the validated server-side `INVITE_REDIRECT_URL`. When it is unset, Scholarivo derives `${APP_URL}/auth/accept-invite` without changing the meaning of `APP_URL`.
- The browser acceptance page never asks for or submits an email address. It uses the authenticated Supabase session and the server-side invitation record associated with `auth.uid()`.
- Invitation records are expiring, user-bound and one-time. Acceptance RPCs take no user ID or email arguments.
- Successful acceptance updates the authenticated user's password and redirects directly to `/onboarding`.
- Public `/auth/signup`, its `/auth/callback`, and password recovery remain separate and unchanged.

## Hosted Supabase Auth configuration audit

The repository does not contain or control the hosted project's Auth URL settings or hosted email template, so these values must be checked in the Supabase Dashboard before deployment. No configuration was changed by this work.

In **Authentication → URL Configuration**:

1. Set **Site URL** to the canonical deployed Scholarivo frontend origin, for example `https://app.example.org`. Do not leave localhost as the production Site URL.
2. Add the exact production redirect URL `https://app.example.org/auth/accept-invite` to **Redirect URLs**.
3. Add `http://localhost:5173/auth/accept-invite` only for local development.
4. Add preview-host wildcards only when previews are intentional. Prefer exact paths in production.
5. Keep `APP_URL` set to the Scholarivo frontend origin. Set `INVITE_REDIRECT_URL` to that origin plus `/auth/accept-invite`, for example `https://app.example.org/auth/accept-invite`.
6. If `INVITE_ACCEPTANCE_TTL_HOURS` is set, keep it no longer than the project's **Email OTP Expiration**. The default prepared by this repository is one hour. Supabase Auth link expiry remains authoritative and cannot be extended by the application record.

Supabase ignores an unlisted `redirectTo` and falls back to Site URL without returning an error. The exact allow-list entry is therefore mandatory.

## Invite User email template audit

In **Authentication → Email Templates → Invite user**, retain the Supabase-generated confirmation URL rather than constructing an acceptance URL from an email address:

```html
<h2>You are invited to Scholarivo</h2>
<p>An account has been prepared for you. Use the secure one-time link below to create your password and begin onboarding.</p>
<p><a href="{{ .ConfirmationURL }}">Accept Scholarivo invitation</a></p>
<p>If you were not expecting this invitation, you can ignore this email.</p>
```

`{{ .ConfirmationURL }}` includes Supabase's verification token and the allow-listed `redirectTo` supplied by `inviteUserByEmail`. Do not replace it with a link containing a plain email parameter. Disable click tracking for authentication emails because link rewriting can break verification. If the mail provider prefetches and consumes one-time links, use Supabase's documented intermediate-confirmation or OTP pattern as a separate follow-up hardening task.

Do not construct the Invite User link with `{{ .SiteURL }}` or manually set a `redirect_to` query parameter. Either pattern replaces the Edge Function's full acceptance path with the global application origin.

## Safe commands (not run automatically)

```bash
npx supabase db push --include-all
npx supabase secrets set APP_URL=https://app.example.org INVITE_REDIRECT_URL=https://app.example.org/auth/accept-invite INVITE_ACCEPTANCE_TTL_HOURS=1
npx supabase functions deploy invite-scholar
```

Do not deploy `invite-scholar` with `--no-verify-jwt`. Apply the migration before deploying the function. Configure the hosted Site URL, redirect allow-list and Invite User template manually in the Supabase Dashboard.
