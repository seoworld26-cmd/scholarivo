import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const landing = readFileSync(new URL("../src/pages/marketing/MarketingLandingPage.tsx", import.meta.url), "utf8");
const data = readFileSync(new URL("../src/pages/marketing/landingData.ts", import.meta.url), "utf8");
const styles = readFileSync(new URL("../src/pages/marketing/marketingLandingPage.css", import.meta.url), "utf8");
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");

test("the root route alone uses the marketing landing page", () => {
  assert.match(app, /path="\/"[\s\S]*element=\{<MarketingLandingPage \/>}/);
  assert.match(app, /path="\/:publicSlug"[\s\S]*<PublicProfile \/>/);
  assert.match(app, /path="\/:publicSlug\/publications"/);
  assert.match(app, /path="\/admin"/);
  assert.match(app, /path="\/owner"/);
});

test("landing sections retain the approved order and demo-only data boundary", () => {
  const orderedComponents = [
    "<LandingHeader />",
    "<HeroSection />",
    "<GlobalStats />",
    "<PublicationsShowcase />",
    "<ResearchImpact />",
    "<QuartileSection />",
    "<CommunitySection />",
    "<ImportSources />",
    "<HowItWorks />",
    "<FinalCta />",
    "<LandingFooter />",
  ];
  let previousIndex = -1;
  for (const component of orderedComponents) {
    const index = landing.indexOf(component);
    assert.ok(index > previousIndex, `${component} should remain in the approved order`);
    previousIndex = index;
  }
  assert.equal((data.match(/id: "[^"]+",\n    title:/g) || []).length, 6);
  for (const scholar of ["Dr. Ethan Walker", "Dr. Emily Carter", "Dr. Li Wei"]) {
    assert.match(data, new RegExp(scholar.replace(".", "\\.")));
  }
  for (const source of ["ORCID", "Google Scholar CSV", "Scopus CSV", "DOI List", "BibTeX / RIS"]) {
    assert.match(data, new RegExp(source.replace("/", "\\/")));
  }
  assert.doesNotMatch(landing, /useScholarData|indexedDB|datasetRepository|supabase/i);
});

test("auth actions map to the existing Vite routes and no Next APIs are imported", () => {
  assert.ok((landing.match(/to="\/auth\/signin"/g) || []).length >= 2);
  assert.ok((landing.match(/to="\/auth\/signup"/g) || []).length >= 3);
  assert.doesNotMatch(landing, /next\/(link|image|navigation)|Metadata|generateMetadata|use server/);
  assert.match(landing, /from "react-router-dom"/);
});

test("interactive controls and accessible fallbacks are present", () => {
  assert.match(landing, /aria-controls="slp-mobile-menu"/);
  assert.match(landing, /event\.key === "Escape"/);
  assert.match(landing, /aria-roledescription="carousel"/);
  assert.match(landing, /event\.key === "ArrowLeft"/);
  assert.match(landing, /event\.key === "ArrowRight"/);
  assert.match(landing, /aria-label="Citation chart style"/);
  assert.match(landing, /Donut chart: 28 Q1, 16 Q2, 8 Q3 and 4 Q4 publications/);
  assert.match(landing, /Illustrative scholar collaboration network/);
  assert.match(landing, /data-network-node-id=\{node\.id\}/);
  assert.match(landing, /aria-pressed=\{selected === node\.id\}/);
  assert.match(landing, /onPointerDown=\{\(event\) =>/);
  assert.match(landing, /event\.key === "Enter" \|\| event\.key === " "/);
  assert.match(landing, /className="slp-network-hit-target"/);
  assert.match(landing, /width=\{96\} height=\{96\}/);
  assert.match(styles, /\.slp-network-svg \.slp-network-hit-target[\s\S]*pointer-events: all/);
  assert.match(styles, /\.slp-network-svg g:focus-visible circle/);
  assert.match(landing, /Skip to main content/);
});

test("landing styles are namespaced, responsive and reduced-motion safe", () => {
  assert.match(styles, /^\.slp \{/m);
  assert.doesNotMatch(styles, /(^|\n)(button|a|h1|h2|article|\*)\s*\{/);
  assert.match(styles, /@media \(max-width: 1100px\)/);
  assert.match(styles, /@media \(max-width: 920px\)/);
  assert.match(styles, /@media \(max-width: 700px\)/);
  assert.match(styles, /@media \(max-width: 430px\)/);
  assert.match(styles, /prefers-reduced-motion: reduce/);
  assert.match(styles, /overflow-x: clip/);
});

test("the Vite document provides crawlable homepage metadata", () => {
  assert.match(html, /Build Your Academic Profile and Showcase Research \| Scholarivo/);
  assert.match(html, /name="description"/);
  assert.match(html, /property="og:title"/);
  assert.match(html, /rel="canonical" href="https:\/\/scholarivo\.com\/"/);
  assert.match(landing, /application\/ld\+json/);
  assert.equal((landing.match(/<h1/g) || []).length, 1);
});
