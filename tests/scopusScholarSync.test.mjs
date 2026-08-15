import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import vm from "node:vm";
import { normalizeScopusPublications, nullableScopusMetric, scopusAuthorId } from "../supabase/functions/_shared/scopusSync.ts";

const read = path => fs.readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const content = read("extension/scholarivo-synclens/content.js");
const popup = read("extension/scholarivo-synclens/popup.js");
const receiver = read("extension/scholarivo-synclens/app_receiver.js");
const citationSync = read("src/pages/admin/AdminCitationSync.tsx");
const repository = read("src/lib/scholarSyncRepository.ts");
const sessionFunction = read("supabase/functions/scholarsync-session/index.ts");
const submitFunction = read("supabase/functions/scholarsync-submit/index.ts");
const migration = read("supabase/migrations/202608130004_add_secure_scopus_scholarsync.sql");
const identityMigration = read("supabase/migrations/202608130005_repair_legacy_research_identities.sql");
const adminLinks = read("src/pages/admin/AdminLinks.tsx");
const scholarContext = read("src/context/ScholarDataContext.tsx");
const qualityMigration = read("supabase/migrations/202608130002_centralize_new_scholar_defaults.sql");
const scopusExtractor = content.slice(content.indexOf("const isScopusAuthorProfile"), content.indexOf("const extractExpectedDocumentsCount"));

const element = text => ({ textContent:text,parentElement:null,previousElementSibling:null,nextElementSibling:null,
  getAttribute:()=>null,getBoundingClientRect:()=>({width:100,height:20}) });

function extractProfile(bodyText="72 Citations by 68 documents\n8 Documents\n2 h-index") {
  const citations=element("72 Citations by 68 documents"),documents=element("8 Documents"),hindex=element("2 h-index"),name=element("Scholar A");
  const all=[citations,documents,hindex];
  const document={body:{innerText:bodyText},querySelector:selector=>selector.includes("author-profile-name")?name:null,
    querySelectorAll:selector=>selector.includes("metrics-section-citations-count")?[citations]:selector.includes("metrics-section-document-count")?[documents]:selector.includes("h-index")||selector.includes("hindex")?[hindex]:selector.includes("span, a, button")?all:[],};
  const window={location:{href:"https://www.scopus.com/authid/detail.uri?authorId=12345678901"},getComputedStyle:()=>({display:"block",visibility:"visible",opacity:"1"})};
  const sandbox={document,window,URL,console,Date,globalThis:{}};
  vm.runInNewContext(`${scopusExtractor}; globalThis.result=parseScopusAuthorProfile(); globalThis.parse=parseScopusMetricText;`,sandbox);
  return sandbox.globalThis;
}

test("split-layout Scopus profile extracts ID, documents, citations, and h-index semantically",()=>{
  const {result}=extractProfile();
  assert.equal(result.scopusAuthorId,"12345678901"); assert.equal(result.documentsCount,8);
  assert.equal(result.totalCitations,72); assert.equal(result.hIndex,2);
});

test("split Scopus metric DOM does not confuse citing documents with authored documents",()=>{
  const value=text=>element(text);
  const citationLabel=value("Citations by 68 documents"),citationValue=value("72");
  const documentsLabel=value("Documents"),documentsValue=value("8");
  const hLabel=value("h-index"),hValue=value("2");
  citationLabel.previousElementSibling=citationValue; documentsLabel.previousElementSibling=documentsValue; hLabel.previousElementSibling=hValue;
  citationLabel.parentElement={textContent:"72 Citations by 68 documents",parentElement:null,getAttribute:()=>null};
  documentsLabel.parentElement={textContent:"8 Documents",parentElement:null,getAttribute:()=>null};
  hLabel.parentElement={textContent:"2 h-index",parentElement:null,getAttribute:()=>null};
  const all=[citationLabel,citationValue,documentsLabel,documentsValue,hLabel,hValue];
  const document={body:{innerText:"72\nCitations by 68 documents\n8\nDocuments\n2\nh-index"},
    querySelector:selector=>selector.includes("author-profile-name")?element("Scholar A"):null,
    querySelectorAll:selector=>selector.includes("metrics-section-citations-count")?[citationLabel]
      :selector.includes("metrics-section-document-count")?[documentsLabel]
      :selector.includes("h-index")||selector.includes("hindex")?[hLabel]
      :selector.includes("span, a, button")?all:[]};
  const window={location:{href:"https://www.scopus.com/authid/detail.uri?authorId=12345678901"},getComputedStyle:()=>({display:"block",visibility:"visible",opacity:"1"})};
  const sandbox={document,window,URL,console,Date,globalThis:{}};
  vm.runInNewContext(`${scopusExtractor}; globalThis.result=parseScopusAuthorProfile();`,sandbox);
  assert.deepEqual({citations:sandbox.globalThis.result.totalCitations,documents:sandbox.globalThis.result.documentsCount,hIndex:sandbox.globalThis.result.hIndex},
    {citations:72,documents:8,hIndex:2});
});

test("Scopus metric parsing distinguishes genuine zero from missing or changed structure",()=>{
  const {parse}=extractProfile();
  assert.equal(parse("0 Citations by 0 documents","citations"),0);
  assert.equal(parse("Citations: 0","citations"),0);
  assert.equal(parse("h-index unavailable","hIndex"),null);
  assert.equal(parse("Profile overview without citation section","citations"),null);
  assert.equal(parse("Documents (8)","documents"),8);
  assert.equal(parse("h-index: 2","hIndex"),2);
});

test("Scopus server normalization keeps failed metrics null and preserves publication evidence",()=>{
  assert.equal(nullableScopusMetric(null),null); assert.equal(nullableScopusMetric(""),null); assert.equal(nullableScopusMetric(0),0);
  assert.equal(scopusAuthorId("https://www.scopus.com/authid/detail.uri?authorId=12345678901"),"12345678901");
  const rows=normalizeScopusPublications([{title:"A canonical multi-user publication",authors:"Scholar A, Collaborator",
    sourceTitle:"International Journal of Banking and Finance (IJBF)",year:2022,scopusCitations:null,
    scopusEid:"2-s2.0-123456789",publicationType:"Article",doi:"10.1000/example"}]);
  assert.equal(rows?.[0].citations,null); assert.equal(rows?.[0].publicationType,"Journal Article");
  assert.equal(rows?.[0].scopusEid,"2-s2.0-123456789");
});

test("Send permits useful partial scans, explains unsafe states, and requests a provider session",()=>{
  assert.match(popup,/detectedMetrics[\s\S]*pubsCount > 0 \|\| detectedMetrics\.length > 0/);
  assert.match(popup,/Scopus Author ID could not be detected/);
  assert.match(popup,/secure Scholarivo session will be requested/);
  assert.match(receiver,/provider.*source.*scopus/);
  assert.match(citationSync,/createScholarSyncSession\(provider\)/);
  assert.match(repository,/Scopus profile is not linked/);
  assert.match(popup,/Citation count unavailable/);
  assert.doesNotMatch(popup,/Sent to Scholarivo\. Review matches/);
  assert.match(receiver,/SCHOLARIVO_SYNCLENS_RESULT/);
  assert.match(receiver,/status === "success"[\s\S]*remove\("pending_synclens_data"\)/);
});

test("legacy canonical identities are repaired without overwriting an existing provider identity",()=>{
  assert.match(identityMigration,/google_scholar_profile_url/);
  assert.match(identityMigration,/normalize_scopus_author_id\(p\.scopus_profile\)/);
  assert.match(identityMigration,/on conflict\(scholar_id,provider\) do nothing/);
  assert.match(identityMigration,/repair_own_legacy_research_identities/);
  assert.match(sessionFunction,/scopusAuthorId\(profile\.scopus_profile\)/);
  assert.match(sessionFunction,/google_scholar_user_id/);
  assert.match(adminLinks,/saveOwnResearchIdentityLinks/);
});

test("Scopus submission is identity-bound, one-time, canonical, and independently cooled down",()=>{
  assert.match(sessionFunction,/provider === "scopus"/); assert.match(sessionFunction,/eq\("provider", provider\)/);
  assert.match(submitFunction,/eq\("auth_user_id", user\.id\)/); assert.match(submitFunction,/p_scholar_id:profile\.id/);
  assert.match(migration,/v_session\.provider<>'scopus'/); assert.match(migration,/v_identity\.external_id<>p_scopus_author_id/);
  assert.match(migration,/status='consumed'/); assert.match(migration,/scopus_next_sync_at/);
  assert.doesNotMatch(submitFunction,/body\.(scholarId|userId)/);
  assert.equal(scopusAuthorId("12345678901"),"12345678901");
  assert.equal(scopusAuthorId("https://www.scopus.com/authid/detail.uri?AUTHORID=12345678901"),"12345678901");
  assert.equal(scopusAuthorId("https://www.scopus.com/authid/detail.uri?authorId=11111111"),"11111111");
});

test("null metrics preserve good canonical values while confidently parsed zero remains valid",()=>{
  assert.match(migration,/scopus_citation_count=coalesce\(excluded\.scopus_citation_count,public\.scholar_metric_summaries\.scopus_citation_count\)/);
  assert.match(migration,/scopus_h_index=coalesce\(excluded\.scopus_h_index,public\.scholar_metric_summaries\.scopus_h_index\)/);
  assert.doesNotMatch(migration,/greatest\([^\n]*scopus_/i);
});

test("Scopus documents enrich canonical matches before creating reviewable private drafts",()=>{
  const doi=migration.indexOf("scholarsync_normalize_doi(c.payload->>'doi')=v_doi");
  const eid=migration.indexOf("lower(c.payload->>'scopusEid')=lower(v_eid)");
  const titleYear=migration.indexOf("scholarsync_normalize_title(c.payload->>'title')=v_normalized_title");
  assert.ok(doi>0&&eid>doi&&titleYear>eid);
  assert.match(migration,/sourceImportedFrom'[\s\S]*Scopus profile import/);
  assert.match(migration,/scopusProfileVerified',true/);
  assert.match(migration,/'private','draft'/);
  assert.match(migration,/on conflict\(scholar_id,google_scholar_user_id,source_key\)/);
  assert.match(repository,/submitScopusScholarSyncPayload/);
  assert.match(migration,/'issn'/); assert.match(migration,/'eissn'/); assert.match(migration,/'openAccess'/);
});

test("Scopus errors are actionable and a redirect cannot masquerade as persistence success",()=>{
  assert.match(submitFunction,/scopus_identity_mismatch/);
  assert.match(submitFunction,/sync_session_expired/);
  assert.match(submitFunction,/database_persistence_failed/);
  assert.match(repository,/Scopus author ID does not match this scholar account/);
  assert.match(citationSync,/Scopus sync completed/);
  assert.match(citationSync,/Scopus citations stored/);
  assert.match(citationSync,/SCHOLARIVO_SYNCLENS_RESULT/);
});

test("canonical metrics survive reload and remain separate from Google Scholar metrics",()=>{
  assert.match(migration,/scopus_citation_count/); assert.match(migration,/scopus_h_index/);
  assert.match(migration,/scopus_document_count/); assert.match(migration,/scopus_last_synced_at/);
  assert.match(scholarContext,/scopusTotalCitations: metricResult\.data\?\.scopus_citation_count/);
  assert.match(scholarContext,/googleScholarTotalCitations:[\s\S]*citation_count/);
  assert.doesNotMatch(migration,/citation_count=excluded\.scopus_citation_count/);
});

test("Scopus enrichment invokes canonical quality resolution and non-journals remain not applicable",()=>{
  assert.match(qualityMigration,/create trigger enrich_canonical_publication_quality/);
  assert.match(qualityMigration,/after insert or update of payload/);
  assert.match(qualityMigration,/NOT APPLICABLE/);
  assert.match(qualityMigration,/book chapter|Book Chapter/i);
});
