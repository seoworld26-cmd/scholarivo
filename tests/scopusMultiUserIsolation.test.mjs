import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { normalizeScopusPublications, scopusAuthorId } from "../supabase/functions/_shared/scopusSync.ts";

const read = path => fs.readFileSync(new URL(`../${path}`,import.meta.url),"utf8");
const session = read("supabase/functions/scholarsync-session/index.ts");
const submit = read("supabase/functions/scholarsync-submit/index.ts");
const scopusMigration = read("supabase/migrations/202608130004_add_secure_scopus_scholarsync.sql");
const identityMigration = read("supabase/migrations/202608130005_repair_legacy_research_identities.sql");
const defaultsMigration = read("supabase/migrations/202608130002_centralize_new_scholar_defaults.sql");
const numberingMigration = read("supabase/migrations/202608130003_fix_scholar_publication_numbering_quality.sql");
const citationSync = read("src/pages/admin/AdminCitationSync.tsx");
const context = read("src/context/ScholarDataContext.tsx");
const ownerRepository = read("src/lib/ownerScholarSyncRepository.ts");

const scholar = (label,digit) => ({label,id:randomUUID(),authUserId:randomUUID(),scopusId:digit.repeat(11)});

test("Scholar A cannot target Scholar B and Scholar B has an independent canonical session",()=>{
  const scholarA=scholar("Scholar A","1"),scholarB=scholar("Scholar B","2");
  assert.notEqual(scholarA.id,scholarB.id); assert.notEqual(scholarA.scopusId,scholarB.scopusId);
  assert.match(session,/eq\("auth_user_id", user\.id\)/);
  assert.match(session,/scholar_id: profile\.id/);
  assert.match(submit,/eq\("auth_user_id", user\.id\)/);
  assert.match(submit,/p_scholar_id:profile\.id/);
  assert.match(scopusMigration,/v_session\.scholar_id<>p_scholar_id/);
  assert.match(scopusMigration,/v_identity\.external_id<>p_scopus_author_id/);
  assert.doesNotMatch(submit,/body\.(scholarId|authUserId|email)/);
});

test("Scholar A and Scholar B metrics, publications, reviews and cooldowns are scholar scoped",()=>{
  assert.match(scopusMigration,/on conflict\(scholar_id\) do update/);
  assert.match(scopusMigration,/where c\.scholar_id=p_scholar_id and c\.content_type='publication'/);
  assert.match(scopusMigration,/where r\.scholar_id=p_scholar_id and r\.provider='scopus'/);
  assert.match(scopusMigration,/scopus-sync:'\|\|p_scholar_id::text/);
  assert.match(session,/provider === "scopus" \? metricSummary\?\.scopus_next_sync_at : metricSummary\?\.google_scholar_next_sync_at/);
  assert.match(identityMigration,/unlock_owner_scholar_scholarsync_source\(p_scholar_id uuid,p_provider text\)/);
  assert.match(identityMigration,/p_provider='scopus'[\s\S]*scopus_next_sync_at=null[\s\S]*google_scholar_next_sync_at=null/);
  assert.match(ownerRepository,/p_scholar_id: scholarId,p_provider:provider/);
});

test("newly provisioned Scholar C can connect Scopus later and sync without another migration",()=>{
  const scholarC=scholar("New Scholar C","3");
  assert.equal(scopusAuthorId(scholarC.scopusId),scholarC.scopusId);
  assert.match(defaultsMigration,/insert into public\.scholar_metric_summaries\(scholar_id, updated_at\)/);
  assert.match(defaultsMigration,/'scopus','optional'/);
  assert.match(identityMigration,/save_own_research_identity_links/);
  assert.match(identityMigration,/v_scholar_id uuid:=private\.current_scholar_id\(\)/);
  assert.match(identityMigration,/values\(v_scholar_id,'scopus',v_scopus_id/);
  assert.match(session,/eq\("scholar_id", profile\.id\)[\s\S]*eq\("provider", provider\)/);
});

test("future Scopus publications persist citations and invoke quality resolution for their owning scholar",()=>{
  const eid = `2-s2.0-${"4".repeat(9)}`;
  const rows=normalizeScopusPublications([{title:"Scholar A future work",authors:"Scholar A, Collaborator",year:new Date().getUTCFullYear(),
    scopusEid:eid,scopusCitations:7,publicationType:"Article",sourceTitle:"Verified Journal"}]);
  assert.equal(rows?.[0].citations,7); assert.equal(rows?.[0].scopusEid,eid);
  assert.match(scopusMigration,/'scopusCitations',v_citations/);
  assert.match(scopusMigration,/'citationSnapshots'/);
  assert.match(defaultsMigration,/create trigger enrich_canonical_publication_quality after insert or update of payload/);
  assert.match(defaultsMigration,/publication_year[\s\S]*sjr_year_used[\s\S]*current_fallback/);
  assert.match(defaultsMigration,/NOT APPLICABLE/);
});

test("review navigation, publication numbering and canonical reload remain scholar scoped",()=>{
  assert.match(citationSync,/setActiveTab\("review"\)/);
  assert.match(citationSync,/Review \{syncSuccess\.requiringReview\} Publication/);
  assert.match(numberingMigration,/publication-sequence:' \|\| new\.scholar_id::text/);
  assert.match(numberingMigration,/where c\.scholar_id=new\.scholar_id/);
  assert.match(context,/client\.from\("scholar_metric_summaries"\)[\s\S]*eq\("scholar_id", scholarId\)/);
  assert.match(context,/scopusTotalCitations: metricResult\.data\?\.scopus_citation_count/);
  assert.doesNotMatch(session+submit,/localStorage|sessionStorage/);
});

test("production Scopus ownership code contains no account-specific identity",()=>{
  const production=[session,submit,scopusMigration,identityMigration,citationSync].join("\n");
  assert.doesNotMatch(production,/[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i);
  assert.doesNotMatch(production,/@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
  assert.doesNotMatch(production,/where\s+(?:scholar_id|auth_user_id)\s*=\s*['"][^'"]+['"]/i);
});
