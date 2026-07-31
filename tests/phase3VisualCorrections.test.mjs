import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("local authentication is development-only, session-scoped and documented", async () => {
  const [context, localAuth, login, documentation] = await Promise.all([read("../src/context/CurrentUserContext.tsx"), read("../src/lib/localDevelopmentAuth.ts"), read("../src/pages/admin/AdminLogin.tsx"), read("../docs/LOCAL_AUTHENTICATION.md")]);
  assert.match(context, /import\.meta\.env\.DEV/);
  assert.match(context, /import\("@\/lib\/localDevelopmentAuth"\)/);
  assert.match(localAuth, /scholarivo_local_authenticated_session/);
  assert.match(localAuth, /sessionStorage\.removeItem\(LOCAL_AUTH_SESSION_KEY\)/);
  assert.match(login, /Continue as Demo Scholar/);
  assert.match(documentation, /dr\.james@msu\.edu\.my/);
  assert.match(documentation, /demo1234/);
});

test("login copy accurately describes Scholarivo and exposes the Network feature", async () => {
  const login = await read("../src/pages/admin/AdminLogin.tsx");
  assert.match(login, /Manage, consolidate, and showcase your academic impact\./);
  assert.match(login, /Bring together your publications, research metrics, projects and academic achievements from Google Scholar, Scopus, ORCID and other sources in one professional profile\./);
  assert.match(login, /Sign in to manage your Scholarivo profile and academic portfolio\./);
  assert.match(login, /"Scholar Network"/);
  assert.doesNotMatch(login, /Collaboration Inbox/);
  assert.doesNotMatch(login, /admin dashboard/);
});

test("Network placement uses viewer membership and a reactive desktop breakpoint", async () => {
  const [nav, publicContext, scholarData] = await Promise.all([read("../src/components/PublicNav.tsx"), read("../src/context/PublicScholarContext.tsx"), read("../src/context/ScholarDataContext.tsx")]);
  assert.match(publicContext, /viewerIsNetworkMember: authentication\.isScholarNetworkMember/);
  assert.match(nav, /viewedScholar \? viewedScholar\.viewerIsNetworkMember/);
  assert.match(nav, /setViewportWidth/);
  assert.match(nav, /viewportWidth < 1280/);
  assert.match(nav, /allocatePublicNavigation/);
  assert.match(nav, /showNetwork: networkMember/);
  assert.match(nav, /routeFor = \(label: string\) => \{ if \(label === "Network"\) return "\/network"/);
  assert.match(scholarData, /currentUser\.authenticationSource === "local_prototype"/);
});

test("shared brand component uses the official asset in a fixed light-blue container", async () => {
  const logo = await read("../src/components/ScholarivoLogo.tsx");
  assert.match(logo, /\/brand\/scholarivo-official-logo\.png/);
  assert.match(logo, /bg-\[#EAF3FF\]/);
  assert.match(logo, /sm: \{ icon: 32, container: 40/);
  assert.match(logo, /object-contain/);
});
