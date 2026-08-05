import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [app, authPages, authContext, supabaseClient, onboarding, repository, ownerRepository, inviteFunction, migration, docs] = await Promise.all([
  read("../src/App.tsx"),
  read("../src/pages/auth/AuthPages.tsx"),
  read("../src/context/CurrentUserContext.tsx"),
  read("../src/lib/supabaseClient.ts"),
  read("../src/pages/onboarding/ScholarOnboardingPage.tsx"),
  read("../src/lib/supabaseInvitationRepository.ts"),
  read("../src/lib/scholarInvitationRepository.ts"),
  read("../supabase/functions/invite-scholar/index.ts"),
  read("../supabase/migrations/202608050001_invited_user_acceptance.sql"),
  read("../docs/INVITED_USER_ACCEPTANCE.md"),
]);
const acceptancePage = authPages.slice(authPages.indexOf("export function AcceptInvite"), authPages.indexOf("export function AuthCallback"));

test("valid invitation creates a password for the authenticated invitee and enters onboarding", () => {
  assert.match(app, /path="\/auth\/accept-invite" element=\{<AcceptInvite \/>\}/);
  assert.match(acceptancePage, /getOwnInvitationAcceptance\(\)/);
  assert.match(acceptancePage, /authentication\.updatePassword\(password\)/);
  assert.match(acceptancePage, /acceptOwnInvitation\(\)/);
  assert.match(acceptancePage, /navigate\("\/onboarding", \{ replace: true \}\)/);
  assert.match(migration, /where i\.invited_auth_user_id = v_user_id[\s\S]*for update/);
  assert.match(migration, /set status = 'accepted', accepted_at = now\(\)/);
});

test("expired invitation is rejected by both inspection and locked acceptance", () => {
  assert.equal((migration.match(/expires_at <= now\(\)/g) || []).length >= 2, true);
  assert.match(migration, /set status = 'expired'/);
  assert.match(authPages, /This invitation has expired/);
});

test("reused invitation cannot be accepted twice", () => {
  assert.match(migration, /v_invitation\.status = 'accepted'[\s\S]*invitation_reused/);
  assert.match(migration, /where id = v_invitation\.id and status = 'pending'/);
  assert.match(authPages, /invitation_reused/);
});

test("invitation can be opened in a different browser without frontend email or stored state", () => {
  assert.match(supabaseClient, /detectSessionInUrl: true/);
  assert.match(migration, /v_user_id uuid := auth\.uid\(\)/);
  assert.match(migration, /v_auth_email <> lower\(v_invitation\.invited_email::text\)/);
  assert.doesNotMatch(acceptancePage, /type="email"|setEmail|searchParams|getItem|localStorage|sessionStorage/);
  assert.doesNotMatch(repository, /email|userId|scholarId/);
});

test("unauthenticated direct onboarding access fails closed to sign in", () => {
  assert.match(onboarding, /if \(!authentication\.isAuthenticated \|\| !authentication\.scholarId\) return <Navigate to="\/auth\/signin\?returnTo=%2Fonboarding" replace \/>/);
});

test("authenticated onboarding and invitation operations cannot target another user", () => {
  assert.match(authContext, /\.eq\("auth_user_id", session\.user\.id\)/);
  assert.match(repository, /rpc\("get_own_invitation_acceptance"\)/);
  assert.match(repository, /rpc\("accept_own_invitation"\)/);
  assert.match(migration, /where p\.auth_user_id = v_user_id/);
  assert.doesNotMatch(repository, /\.from\("profiles"\)|p_target|scholarId|userId/);
  assert.match(onboarding, /onboardingCompleted[\s\S]*<Navigate to="\/admin" replace \/>/);
});

test("normal public signup remains separate and unchanged", () => {
  assert.match(app, /path="\/auth\/signup" element=\{<ScholarSignUp \/>\}/);
  assert.match(authContext, /client\.auth\.signUp\(/);
  assert.match(authContext, /emailRedirectTo: redirectTo/);
  assert.match(authContext, /\/auth\/callback/);
  assert.match(authPages, /result\.ok && !result\.verificationRequired[\s\S]*navigate\("\/onboarding"/);
  assert.doesNotMatch(authContext.slice(authContext.indexOf("const signUp"), authContext.indexOf("const resetPassword")), /accept-invite|scholar_invitations/);
});

test("owner-only server function uses the dedicated allow-listed invitation redirect", () => {
  assert.match(inviteFunction, /authenticatedUser\(request\)/);
  assert.match(inviteFunction, /\["platform_owner", "platform_admin"\]/);
  assert.match(inviteFunction, /admin\.auth\.admin\.inviteUserByEmail\(email/);
  assert.match(inviteFunction, /new URL\("\/auth\/accept-invite", appUrl\.origin\)/);
  assert.match(inviteFunction, /APP_URL/);
  assert.match(inviteFunction, /register_scholar_invitation/);
  assert.doesNotMatch(ownerRepository, /SERVICE_ROLE|secret|access_token/);
  assert.doesNotMatch(inviteFunction, /console\.error[\s\S]{0,300}\bemail\s*:/);
});

test("invitation RLS is additive and ownership protections are not weakened", () => {
  assert.match(migration, /alter table public\.scholar_invitations enable row level security/);
  assert.match(migration, /using \(private\.is_platform_owner\(\)\)/);
  assert.match(migration, /grant execute on function public\.register_scholar_invitation[\s\S]*to service_role/);
  assert.match(migration, /revoke all on function public\.register_scholar_invitation[\s\S]*authenticated/);
  assert.match(migration, /grant execute on function public\.accept_own_invitation\(\) to authenticated/);
  assert.doesNotMatch(migration, /disable row level security|using\s*\(\s*true\s*\)|drop table|drop column|delete from/i);
});

test("hosted Site URL, allow-list and Invite User template requirements are documented without applying configuration", () => {
  assert.match(docs, /Site URL/);
  assert.match(docs, /exact production redirect URL/);
  assert.match(docs, /http:\/\/localhost:5173\/auth\/accept-invite.*only for local development/);
  assert.match(docs, /\{\{ \.ConfirmationURL \}\}/);
  assert.match(docs, /Supabase ignores an unlisted `redirectTo`/);
  assert.match(docs, /No configuration was changed/);
  assert.match(docs, /Do not deploy `invite-scholar` with `--no-verify-jwt`/);
});
