import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  buildOrcidProfileUrl,
  extractOrcidId,
  ORCID_PRODUCTION_BASE_URL,
  ORCID_SANDBOX_BASE_URL,
} from "../src/lib/orcidProfileUrl.ts";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [context, publicRepository, onboarding, environment] = await Promise.all([
  read("../src/context/ScholarDataContext.tsx"),
  read("../src/lib/supabaseScholarRepository.ts"),
  read("../src/lib/onboarding.ts"),
  read("../.env.example"),
]);

test("Sandbox ORCID identifiers generate sandbox profile URLs", () => {
  assert.equal(
    buildOrcidProfileUrl("0009-0008-7541-7835", ORCID_SANDBOX_BASE_URL),
    "https://sandbox.orcid.org/0009-0008-7541-7835",
  );
});

test("production ORCID configuration generates production profile URLs", () => {
  assert.equal(
    buildOrcidProfileUrl("0009-0008-7541-7835", ORCID_PRODUCTION_BASE_URL),
    "https://orcid.org/0009-0008-7541-7835",
  );
});

test("stored URLs retain a separate canonical ORCID identifier", () => {
  assert.equal(extractOrcidId("https://orcid.org/0009-0008-7541-7835"), "0009-0008-7541-7835");
  assert.equal(extractOrcidId("https://sandbox.orcid.org/0009-0008-7541-7835"), "0009-0008-7541-7835");
  assert.equal(extractOrcidId("https://example.com/0009-0008-7541-7835"), "");
});

test("all canonical frontend profile consumers use the shared configured builder", () => {
  assert.match(context, /configuredOrcidProfileUrl/);
  assert.match(context, /external_id \|\| researchIdentities\.get\("orcid"\)\?\.profile_url/);
  assert.match(publicRepository, /configuredOrcidProfileUrl\(String\(canonical\.orcid/);
  assert.match(onboarding, /configuredOrcidBaseUrl\(\)/);
  assert.match(environment, /VITE_ORCID_BASE_URL=https:\/\/sandbox\.orcid\.org/);
});

test("unapproved ORCID hosts and malformed identifiers fail closed", () => {
  assert.throws(() => buildOrcidProfileUrl("0009-0008-7541-7835", "https://example.com"));
  assert.equal(buildOrcidProfileUrl("not-an-orcid", ORCID_SANDBOX_BASE_URL), "");
});
