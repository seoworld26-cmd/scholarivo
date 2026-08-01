import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("authentication uses one restorable Supabase session source and clears it safely", async () => {
  const [client, context] = await Promise.all([
    read("../src/lib/supabaseClient.ts"),
    read("../src/context/CurrentUserContext.tsx"),
  ]);
  assert.match(client, /persistSession: true/);
  assert.match(client, /autoRefreshToken: true/);
  assert.match(client, /detectSessionInUrl: true/);
  assert.match(context, /auth\.getSession\(\)/);
  assert.match(context, /auth\.onAuthStateChange/);
  assert.match(context, /listener\.subscription\.unsubscribe\(\)/);
  assert.match(context, /activeSessionToken/);
  assert.match(context, /auth\.signOut\(\{ scope: "local" \}\)/);
});

test("authentication inputs are normalized and errors are converted to safe user messages", async () => {
  const [helper, context] = await Promise.all([
    read("../src/lib/authentication.ts"),
    read("../src/context/CurrentUserContext.tsx"),
  ]);
  assert.match(helper, /value\.trim\(\)\.toLowerCase\(\)/);
  assert.match(helper, /MINIMUM_PASSWORD_LENGTH = 10/);
  assert.match(helper, /invalid_credentials/);
  assert.match(helper, /email_not_confirmed/);
  assert.match(helper, /user_already_exists/);
  assert.match(helper, /rate_limit/);
  assert.match(context, /getAuthenticationErrorMessage\("sign-in", error\)/);
  assert.match(context, /getAuthenticationErrorMessage\("sign-up", error\)/);
  assert.doesNotMatch(context, /message:\s*error\.message/);
});

test("signup preserves display-name metadata and distinguishes verification-required flow", async () => {
  const [context, pages] = await Promise.all([
    read("../src/context/CurrentUserContext.tsx"),
    read("../src/pages/auth/AuthPages.tsx"),
  ]);
  assert.match(context, /display_name: displayName\.trim\(\)/);
  assert.match(context, /full_name: displayName\.trim\(\)/);
  assert.match(context, /verificationRequired: true/);
  assert.match(pages, /Check your email to verify your account before signing in\./);
  assert.match(pages, /if \(result\.ok && !result\.verificationRequired\)/);
});

test("protected routes preserve safe destinations and sign-out returns to public UI", async () => {
  const [helper, login, admin, owner] = await Promise.all([
    read("../src/lib/authentication.ts"),
    read("../src/pages/admin/AdminLogin.tsx"),
    read("../src/pages/admin/AdminLayout.tsx"),
    read("../src/pages/owner/OwnerLayout.tsx"),
  ]);
  assert.match(helper, /requested\.startsWith\("\/\/"\)/);
  assert.match(helper, /requested\.startsWith\("\/auth\/"\)/);
  assert.match(login, /safeAuthenticationReturnTo\(searchParams\.get\("returnTo"\)\)/);
  assert.match(login, /requiresScholarOnboarding[\s\S]*"\/onboarding" : getReturnTo\(\)/);
  assert.match(admin, /encodeURIComponent\(requestedRoute\)/);
  assert.match(owner, /encodeURIComponent\(requestedRoute\)/);
  assert.match(admin, /await signOut\(\);[\s\S]*navigate\("\/", \{ replace: true \}\)/);
});

test("password recovery has bounded redirects, neutral feedback and confirmation validation", async () => {
  const [context, pages] = await Promise.all([
    read("../src/context/CurrentUserContext.tsx"),
    read("../src/pages/auth/AuthPages.tsx"),
  ]);
  assert.match(context, /\/auth\/update-password/);
  assert.match(context, /resetPasswordForEmail\(normalizeEmail\(email\), \{ redirectTo \}\)/);
  assert.match(pages, /If the address can receive a reset email, instructions have been sent\./);
  assert.match(pages, /The passwords do not match\./);
  assert.match(pages, /This password-reset link is invalid or has expired\./);
  assert.match(pages, /autoComplete="new-password"/);
});

test("auth forms expose inline accessible errors and duplicate-submit loading states", async () => {
  const [login, pages] = await Promise.all([
    read("../src/pages/admin/AdminLogin.tsx"),
    read("../src/pages/auth/AuthPages.tsx"),
  ]);
  for (const source of [login, pages]) {
    assert.match(source, /aria-invalid=/);
    assert.match(source, /aria-describedby=/);
    assert.match(source, /role="alert"/);
    assert.match(source, /if \(submitting\) return/);
  }
  assert.match(login, /Signing in…/);
  assert.match(pages, /Creating account…/);
  assert.match(pages, /Sending reset link…/);
  assert.match(pages, /Updating password…/);
});
