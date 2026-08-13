# ORCID Sandbox onboarding setup

Sprint 9B-A prepares, but does not deploy, the five Supabase Edge Functions used by Scholarivo onboarding and publication synchronization. Automated tests use mocked records and make no ORCID requests.

## Required sandbox registration

Create an application in the ORCID Sandbox developer tools. Register this exact callback pattern, replacing `your-project-ref` with the linked Supabase project reference:

`https://your-project-ref.supabase.co/functions/v1/orcid-callback`

The callback is the Edge Function itself. It consumes the authorization code server-side and redirects the browser to `/onboarding?orcid=connected` without exposing the code or token to frontend storage.

## Server-side environment variables

- `ORCID_CLIENT_ID`: sandbox application ID.
- `ORCID_CLIENT_SECRET`: sandbox application secret.
- `ORCID_REDIRECT_URI`: the exact callback above.
- `ORCID_BASE_URL`: `https://sandbox.orcid.org`.
- `ORCID_API_BASE_URL`: `https://pub.sandbox.orcid.org/v3.0`.

Set the matching non-secret frontend build variable so every clickable ORCID profile link uses the same environment:

- `VITE_ORCID_BASE_URL`: `https://sandbox.orcid.org` for Sandbox builds.
- `VITE_ORCID_BASE_URL`: `https://orcid.org` for production builds.

This value is a public origin, not an ORCID credential. Keep client IDs, client secrets, and access tokens server-side.
- `APP_URL`: Scholarivo frontend origin, for example `http://localhost:5173` locally.
- `ORCID_DAILY_SYNC_ENABLED`: keep `false` until one reviewed platform scheduler is intentionally enabled.

These are Supabase secrets. Never prefix the secret with `VITE_`, place it in browser code, commit it, or store OAuth codes/access tokens. Supabase supplies `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` to deployed functions.

## Later deployment (not run in this sprint)

First apply the new migration through the normal reviewed migration workflow. Then configure secrets without putting real values in shell history, for example from a local ignored env file:

```sh
supabase secrets set --env-file supabase/.env.orcid
supabase functions deploy orcid-authorize
supabase functions deploy orcid-callback --no-verify-jwt
supabase functions deploy orcid-disconnect
supabase functions deploy orcid-sync
supabase functions deploy orcid-batch-sync
```

Only the callback disables gateway JWT verification because ORCID performs the redirect. The one-time, hashed, expiring state is its request authenticator. Authorize, disconnect, personal sync, and owner/batch sync continue to use gateway JWT verification.

## Local and sandbox testing

Run mocked tests with `npm test`. They exercise state primitives, parser outcomes, missing public fields, duplicate/cancelled handling, review controls, guards, and accessibility source contracts without network calls.

For a later manual sandbox test:

1. Link the intended Supabase test project and apply the reviewed migration.
2. Create `supabase/.env.orcid` locally (it is ignored) with the variables above.
3. Set secrets and deploy the five functions using the commands above.
4. Register the exact deployed callback in ORCID Sandbox.
5. Sign up with a test Scholarivo scholar, select **Connect ORCID**, authenticate a Sandbox account, and verify return to review.
6. Test denial, refresh, reconnect, disconnect before confirmation, duplicate ORCID, missing affiliation/works, and direct navigation to `/admin` before completion.

## Production transition

Create and approve an ORCID production application, register the production callback, rotate to production credentials, change `ORCID_BASE_URL` to `https://orcid.org` and `ORCID_API_BASE_URL` to `https://pub.orcid.org/v3.0`, and repeat security and callback testing. Do not reuse sandbox credentials in production.

## Later scheduled synchronization

Personal, owner-selected, owner-batch, and future scheduled synchronization share the same server-side account runner and canonical publication service. The `orcid-batch-sync` function accepts the service-role-only `scheduled_due` action, selects only connected accounts with `orcid_auto_sync_enabled = true` whose `orcid_next_sync_at` is due, and processes them sequentially with the same per-account claim used by manual sync.

Keep `ORCID_DAILY_SYNC_ENABLED=false` until scheduling is reviewed. A future single daily Supabase Cron job—not one job per scholar—can invoke `orcid-batch-sync` with `{"action":"scheduled_due"}` and a service-role bearer token stored in Supabase Vault. The function rejects that action while the flag is disabled. Owner and researcher manual actions ignore this automation flag. The database claim prevents concurrent synchronization of the same account, and the global batch claim prevents overlapping batch jobs. Premium ORCID webhooks and aggressive browser polling remain outside this sprint.
