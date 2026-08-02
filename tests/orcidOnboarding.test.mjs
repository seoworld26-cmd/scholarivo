import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { normalizeOrcidRecord, randomState, sha256 } from "../supabase/functions/_shared/orcid.ts";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const fixture = JSON.parse(await read("./fixtures/orcid-full.json"));
const [page, repository, migration, authorize, callback, disconnect, docs] = await Promise.all([
  read("../src/pages/onboarding/ScholarOnboardingPage.tsx"), read("../src/lib/supabaseOnboardingRepository.ts"),
  read("../supabase/migrations/202608020001_sprint_9b_orcid_onboarding.sql"), read("../supabase/functions/orcid-authorize/index.ts"),
  read("../supabase/functions/orcid-callback/index.ts"), read("../supabase/functions/orcid-disconnect/index.ts"), read("../docs/ORCID_SANDBOX_SETUP.md"),
]);

test("state is cryptographically random, hashed, expiring, one-time, and owner-associated", async () => {
  const first = randomState(); const second = randomState();
  assert.notEqual(first, second); assert.equal(first.length >= 43, true); assert.notEqual(await sha256(first), first);
  assert.match(authorize, /crypto|randomState/); assert.match(authorize, /auth_user_id: user\.id/); assert.match(authorize, /10 \* 60_000/);
  assert.match(callback, /is\("used_at", null\)/); assert.match(callback, /gt\("expires_at", now\)/); assert.match(callback, /eq\("auth_user_id", stateRow\.auth_user_id\)/);
});

test("full public ORCID record is normalized and limited to two recent works", () => {
  const profile = normalizeOrcidRecord("0000-0002-1825-0097", fixture, "2026-08-02T00:00:00Z");
  assert.equal(profile.fullName, "Dr Aisha Rahman"); assert.equal(profile.affiliation, "Universiti Malaya");
  assert.equal(profile.country, "MY"); assert.deepEqual(profile.researchAreas, ["Machine learning", "Research integrity"]);
  assert.equal(profile.works.length, 2); assert.equal(profile.works[0].title, "Recent work"); assert.equal(profile.works[0].doi, "10.1/recent");
});

test("partially public records normalize without failing", () => {
  const base = { person: { name: { "given-names": { value: "Lin" } } }, "activities-summary": {} };
  const profile = normalizeOrcidRecord("0000-0002-1825-0097", base);
  assert.equal(profile.affiliation, ""); assert.deepEqual(profile.researchAreas, []); assert.deepEqual(profile.works, []);
  assert.match(page, /Affiliation not identified/); assert.match(page, /Research areas not identified/); assert.match(page, /No public publications were found/);
});

test("callback and disconnect handle duplicate, cancellation, replay, and protected confirmation", () => {
  assert.match(callback, /access_denied/); assert.match(callback, /appRedirect\("duplicate"\)/); assert.match(page, /already connected to another Scholarivo account/);
  assert.match(disconnect, /neq\("onboarding_status", "completed"\)/); assert.match(disconnect, /is\("imported_profile_confirmed_at", null\)/);
  assert.match(repository, /disconnectPendingOrcid/); assert.match(page, /Cancel connection/);
});

test("review is editable, ORCID is read-only, works removable, and completion is controlled", () => {
  assert.match(page, /id="review-name"/); assert.match(page, /id="review-affiliation"/); assert.match(page, /id="review-areas"/);
  assert.match(page, /id="review-orcid"[\s\S]*readOnly/); assert.match(page, /Remove \$\{work\.title\} from preview/);
  assert.match(page, /Confirm and continue/); assert.match(repository, /complete_own_onboarding_after_verified_identity/);
  assert.match(migration, /imported_profile_confirmed_at is not null/); assert.match(migration, /auth_user_id = \(select auth\.uid\(\)\)/);
});

test("optional profiles, routing resilience, and accessible responsive controls are present", () => {
  assert.match(page, /Google Scholar profile URL \(Optional\)/); assert.match(page, /Scopus Author ID or author-profile URL \(Optional\)/);
  assert.match(page, /loadOnboardingReview/); assert.match(page, /min-h-11/); assert.match(page, /overflow-x-hidden/); assert.match(page, /aria-live="polite"/);
  assert.match(page, /aria-label="Onboarding progress"/); assert.match(page, /Complete Profile and Bio/); assert.match(page, /Add or Import Publications/);
  assert.match(docs, /no ORCID requests/); assert.doesNotMatch(`${page}\n${repository}`, /ORCID_CLIENT_SECRET|access_token|localStorage|sessionStorage/);
});
