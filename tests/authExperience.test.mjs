import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("canonical auth routes share the restrained Scholarivo animated shell", async () => {
  const [app, shell, css, signin, signup] = await Promise.all([
    read("../src/App.tsx"),
    read("../src/components/auth/ScholarivoAuthShell.tsx"),
    read("../src/index.css"),
    read("../src/pages/admin/AdminLogin.tsx"),
    read("../src/pages/auth/AuthPages.tsx"),
  ]);
  assert.match(app, /path="\/auth\/signin" element=\{<AdminLogin \/>}/);
  assert.match(app, /path="\/auth\/signup" element=\{<ScholarSignUp \/>}/);
  assert.match(shell, /ScholarivoLogo/);
  assert.match(shell, /scholarivo-auth-card/);
  assert.match(shell, /scholarivo-auth-blob/);
  assert.match(shell, /scholarivo-auth-dots/);
  assert.match(css, /@keyframes scholarivoAuthCardEnter/);
  assert.match(css, /@keyframes scholarivoAuthFloatOne/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(signin, /ScholarivoAuthShell/);
  assert.match(signup, /ScholarivoAuthShell/);
  assert.match(signup, /ScholarivoAuthNotice/);
});

test("development signup still enters the dashboard without changing Supabase signup", async () => {
  const signup = await read("../src/pages/auth/AuthPages.tsx");
  assert.match(signup, /import\.meta\.env\.DEV && mode === "local-development"/);
  assert.match(signup, /const result = await signInDemo\(\)/);
  assert.match(signup, /navigate\("\/admin", \{ replace: true \}\)/);
  assert.match(signup, /const result = await signUp\(form\.email\.trim\(\), form\.password, form\.name\.trim\(\)\)/);
});

test("dashboard statistics normalize invalid numeric values to zero", async () => {
  const [dashboard, statCard] = await Promise.all([
    read("../src/pages/admin/AdminDashboard.tsx"),
    read("../src/components/StatCard.tsx"),
  ]);
  assert.match(dashboard, /const finiteCount =/);
  assert.match(dashboard, /finiteCount\(researchMetrics\.ongoingProjects\) \+ finiteCount\(researchMetrics\.completedProjects\)/);
  assert.match(statCard, /Number\.isFinite\(value\) \? 0 : value/);
});
