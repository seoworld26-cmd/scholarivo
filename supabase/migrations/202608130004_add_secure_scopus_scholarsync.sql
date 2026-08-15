-- Secure Scopus SyncLens persistence using the existing ScholarSync session, review,
-- canonical publication, metrics, cooldown, and quality-enrichment architecture.

alter table public.scholar_metric_summaries
  add column if not exists scopus_citation_count bigint check (scopus_citation_count is null or scopus_citation_count>=0),
  add column if not exists scopus_h_index integer check (scopus_h_index is null or scopus_h_index>=0),
  add column if not exists scopus_document_count integer check (scopus_document_count is null or scopus_document_count>=0),
  add column if not exists scopus_last_synced_at timestamptz,
  add column if not exists scopus_next_sync_at timestamptz,
  add column if not exists scopus_sync_status text check (scopus_sync_status is null or scopus_sync_status in ('ready','synced','error')),
  add column if not exists scopus_sync_source text,
  add column if not exists scopus_sync_error text;

alter table public.scholarsync_sessions
  add column if not exists provider text not null default 'google_scholar'
    check (provider in ('google_scholar','scopus')),
  add column if not exists external_id text;
update public.scholarsync_sessions set external_id=google_scholar_user_id where external_id is null;
alter table public.scholarsync_sessions alter column external_id set not null;

alter table public.scholarsync_publication_reviews
  add column if not exists provider text not null default 'google_scholar'
    check (provider in ('google_scholar','scopus'));

create or replace function public.consume_scopus_scholarsync_session(
  p_session_id uuid,p_scholar_id uuid,p_challenge_hash text,p_scopus_author_id text,
  p_citation_count bigint,p_h_index integer,p_document_count integer,p_synced_at timestamptz,p_publications jsonb
)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_session public.scholarsync_sessions%rowtype; v_identity public.scholar_research_identities%rowtype;
  v_item jsonb; v_title text; v_normalized_title text; v_source_key text; v_source_record_id text;
  v_doi text; v_eid text; v_year integer; v_citations bigint; v_first_author text; v_record_id uuid;
  v_record_payload jsonb; v_candidate_ids uuid[]; v_candidate_count integer; v_candidate_id uuid;
  v_now timestamptz:=coalesce(p_synced_at,now()); v_snapshot_date text; v_snapshots jsonb;
  v_imported integer:=0; v_matched integer:=0; v_review integer:=0; v_publication_count integer;
  v_publications jsonb; v_reviews jsonb; v_cooldown_enabled boolean:=true; v_cooldown_hours integer:=72;
  v_next_sync_at timestamptz; v_publication_type text;
begin
  if p_scopus_author_id !~ '^\d{8,12}$' or jsonb_typeof(p_publications)<>'array'
    or jsonb_array_length(p_publications)>500 or p_citation_count<0 or p_h_index<0 or p_document_count<0
  then raise exception 'invalid_scopus_scholarsync_payload'; end if;
  perform pg_advisory_xact_lock(hashtext('scopus-sync:'||p_scholar_id::text));
  select * into v_session from public.scholarsync_sessions where id=p_session_id for update;
  if not found or v_session.scholar_id<>p_scholar_id or v_session.provider<>'scopus'
    or v_session.status<>'pending' or v_session.expires_at<=now() or v_session.challenge_hash<>p_challenge_hash
  then raise exception 'invalid_or_expired_scholarsync_session'; end if;
  if v_session.external_id<>p_scopus_author_id then raise exception 'scopus_identity_mismatch'; end if;
  select * into v_identity from public.scholar_research_identities where scholar_id=p_scholar_id
    and provider='scopus' and connected=true;
  if not found or v_identity.external_id<>p_scopus_author_id then raise exception 'scopus_identity_mismatch'; end if;

  v_snapshot_date:=to_char(v_now at time zone 'UTC','YYYY-MM-DD');
  for v_item in select value from jsonb_array_elements(p_publications) loop
    v_title:=nullif(trim(v_item->>'title'),''); v_normalized_title:=private.scholarsync_normalize_title(v_title);
    v_source_key:=nullif(trim(v_item->>'sourceKey'),''); v_doi:=nullif(private.scholarsync_normalize_doi(v_item->>'doi'),'');
    v_eid:=case when coalesce(v_item->>'scopusEid','') ~* '^2-s2\.0-\d+$' then v_item->>'scopusEid' else '' end;
    v_year:=case when coalesce(v_item->>'year','')~'^\d{4}$' then (v_item->>'year')::integer end;
    v_citations:=case when coalesce(v_item->>'citations','')~'^\d+$' then (v_item->>'citations')::bigint end;
    v_first_author:=private.scholarsync_normalize_title(v_item->>'normalizedFirstAuthor');
    v_publication_type:=private.normalize_canonical_publication_type(coalesce(v_item->>'publicationType',v_item->>'documentType',v_item->>'type'));
    if v_title is null or v_normalized_title='' or v_source_key is null then raise exception 'invalid_scopus_publication'; end if;
    v_source_record_id:='scopus:'||p_scopus_author_id||':'||md5(v_source_key);
    v_record_id:=null; v_record_payload:=null; v_candidate_ids:=null; v_candidate_count:=0;

    if v_doi is not null then
      select array_agg(c.id order by c.created_at,c.id),count(*) into v_candidate_ids,v_candidate_count
      from public.scholar_content_records c where c.scholar_id=p_scholar_id and c.content_type='publication'
        and private.scholarsync_normalize_doi(c.payload->>'doi')=v_doi;
    end if;
    if v_record_id is null and coalesce(v_candidate_count,0)=0 and v_eid<>'' then
      select array_agg(c.id order by c.created_at,c.id),count(*) into v_candidate_ids,v_candidate_count
      from public.scholar_content_records c where c.scholar_id=p_scholar_id and c.content_type='publication'
        and lower(c.payload->>'scopusEid')=lower(v_eid);
    end if;
    if v_record_id is null and coalesce(v_candidate_count,0)=0 and v_year is not null then
      select array_agg(c.id order by c.created_at,c.id),count(*) into v_candidate_ids,v_candidate_count
      from public.scholar_content_records c where c.scholar_id=p_scholar_id and c.content_type='publication'
        and private.scholarsync_normalize_title(c.payload->>'title')=v_normalized_title
        and case when coalesce(c.payload->>'year','')~'^\d{4}$' then (c.payload->>'year')::integer end=v_year;
    end if;
    if v_record_id is null and coalesce(v_candidate_count,0)=0 then
      select c.id,c.payload into v_record_id,v_record_payload from public.scholar_content_records c
      where c.scholar_id=p_scholar_id and c.content_type='publication' and c.source_record_id=v_source_record_id limit 1;
    end if;
    if v_record_id is null and coalesce(v_candidate_count,0)=0 and v_first_author<>'' then
      select array_agg(c.id order by c.created_at,c.id),count(*) into v_candidate_ids,v_candidate_count
      from public.scholar_content_records c where c.scholar_id=p_scholar_id and c.content_type='publication'
        and private.scholarsync_normalize_title(c.payload->>'title')=v_normalized_title
        and private.scholarsync_normalize_title(split_part(coalesce(c.payload->>'authors',''),',',1))=v_first_author;
    end if;
    if v_record_id is null and v_candidate_count=1 then
      v_record_id:=v_candidate_ids[1]; select payload into v_record_payload from public.scholar_content_records where id=v_record_id;
    elsif v_record_id is null and v_candidate_count>1 then
      insert into public.scholarsync_publication_reviews(scholar_id,session_id,google_scholar_user_id,source_key,
        incoming_payload,review_reason,status,provider,updated_at)
      values(p_scholar_id,p_session_id,p_scopus_author_id,v_source_key,v_item,'ambiguous_match','pending','scopus',now())
      on conflict(scholar_id,google_scholar_user_id,source_key) do update set session_id=excluded.session_id,
        incoming_payload=excluded.incoming_payload,review_reason='ambiguous_match',status='pending',provider='scopus',updated_at=now();
      v_review:=v_review+1; continue;
    end if;

    if v_record_id is null then
      insert into public.scholar_content_records(scholar_id,content_type,source_record_id,visibility,publication_status,payload)
      values(p_scholar_id,'publication',v_source_record_id,'private','draft',jsonb_build_object(
        'id',gen_random_uuid()::text,'title',v_title,'authors',coalesce(v_item->>'authors',''),
        'journal',coalesce(v_item->>'sourceTitle',''),'sourceTitle',coalesce(v_item->>'sourceTitle',''),
        'year',v_year,'doi',coalesce(v_doi,''),'type',v_publication_type,'publicationType',v_publication_type,
        'documentType',v_publication_type,'volume',coalesce(v_item->>'volume',''),'issue',coalesce(v_item->>'issue',''),
        'pages',coalesce(v_item->>'pages',''),'articleNumber',coalesce(v_item->>'articleNumber',''),
        'issn',coalesce(v_item->>'issn',''),'eissn',coalesce(v_item->>'eissn',''),
        'scopusSourceId',coalesce(v_item->>'sourceIdentifier',''),'openAccess',v_item->'openAccess',
        'scopusEid',v_eid,'scopusLink',coalesce(v_item->>'scopusUrl',''),'scopusCitations',v_citations,
        'scopusProfileVerified',true,
        'source','Scopus','sourceDatabase','Scopus','sourceImportedFrom','Scopus profile import',
        'citationSource','Scopus','requiresResearcherReview',true,'status','Draft','visibility','private',
        'lastScopusSyncAt',v_now,'citationSnapshots',case when v_citations is null then '[]'::jsonb else
          jsonb_build_array(jsonb_build_object('source','Scopus','citationCount',v_citations,'snapshotDate',v_snapshot_date,'syncMethod','Scholarivo SyncLens')) end
      )) returning id,payload into v_record_id,v_record_payload;
      insert into public.scholarsync_publication_reviews(scholar_id,session_id,publication_record_id,google_scholar_user_id,
        source_key,incoming_payload,review_reason,status,provider,updated_at)
      values(p_scholar_id,p_session_id,v_record_id,p_scopus_author_id,v_source_key,v_item,'new_publication','pending','scopus',now())
      on conflict(scholar_id,google_scholar_user_id,source_key) do update set session_id=excluded.session_id,
        publication_record_id=excluded.publication_record_id,incoming_payload=excluded.incoming_payload,status='pending',provider='scopus',updated_at=now();
      v_imported:=v_imported+1; v_review:=v_review+1;
    else
      select coalesce(jsonb_agg(s.value),'[]'::jsonb) into v_snapshots from jsonb_array_elements(
        case when jsonb_typeof(v_record_payload->'citationSnapshots')='array' then v_record_payload->'citationSnapshots' else '[]'::jsonb end) s(value)
        where not(s.value->>'source'='Scopus' and s.value->>'snapshotDate'=v_snapshot_date);
      update public.scholar_content_records set payload=v_record_payload||jsonb_build_object(
        'authors',coalesce(nullif(v_record_payload->>'authors',''),nullif(v_item->>'authors',''),''),
        'journal',coalesce(nullif(v_record_payload->>'journal',''),nullif(v_item->>'sourceTitle',''),''),
        'sourceTitle',coalesce(nullif(v_record_payload->>'sourceTitle',''),nullif(v_item->>'sourceTitle',''),''),
        'year',coalesce(v_record_payload->'year',to_jsonb(v_year)),'doi',coalesce(nullif(v_record_payload->>'doi',''),v_doi,''),
        'type',case when private.normalize_canonical_publication_type(coalesce(v_record_payload->>'publicationType',v_record_payload->>'documentType',v_record_payload->>'type'))='Other' and v_publication_type<>'Other' then v_publication_type else coalesce(nullif(v_record_payload->>'type',''),v_publication_type) end,
        'publicationType',case when private.normalize_canonical_publication_type(coalesce(v_record_payload->>'publicationType',v_record_payload->>'documentType',v_record_payload->>'type'))='Other' and v_publication_type<>'Other' then v_publication_type else coalesce(nullif(v_record_payload->>'publicationType',''),v_publication_type) end,
        'documentType',case when private.normalize_canonical_publication_type(coalesce(v_record_payload->>'publicationType',v_record_payload->>'documentType',v_record_payload->>'type'))='Other' and v_publication_type<>'Other' then v_publication_type else coalesce(nullif(v_record_payload->>'documentType',''),v_publication_type) end,
        'volume',coalesce(nullif(v_record_payload->>'volume',''),nullif(v_item->>'volume',''),''),
        'issue',coalesce(nullif(v_record_payload->>'issue',''),nullif(v_item->>'issue',''),''),
        'pages',coalesce(nullif(v_record_payload->>'pages',''),nullif(v_item->>'pages',''),''),
        'articleNumber',coalesce(nullif(v_record_payload->>'articleNumber',''),nullif(v_item->>'articleNumber',''),''),
        'issn',coalesce(nullif(v_record_payload->>'issn',''),nullif(v_item->>'issn',''),''),
        'eissn',coalesce(nullif(v_record_payload->>'eissn',''),nullif(v_item->>'eissn',''),''),
        'scopusSourceId',coalesce(nullif(v_record_payload->>'scopusSourceId',''),nullif(v_item->>'sourceIdentifier',''),''),
        'openAccess',coalesce(v_record_payload->'openAccess',v_item->'openAccess'),
        'scopusEid',coalesce(nullif(v_record_payload->>'scopusEid',''),v_eid,''),
        'scopusLink',coalesce(nullif(v_record_payload->>'scopusLink',''),nullif(v_item->>'scopusUrl',''),''),
        'scopusProfileVerified',true,
        'scopusCitations',case when v_citations is null then v_record_payload->'scopusCitations' else to_jsonb(v_citations) end,
        'sourceImportedFrom',coalesce(nullif(v_record_payload->>'sourceImportedFrom',''),'Scopus profile import'),
        'lastScopusSyncAt',v_now,'citationSnapshots',case when v_citations is null then v_snapshots else v_snapshots||
          jsonb_build_array(jsonb_build_object('source','Scopus','citationCount',v_citations,'snapshotDate',v_snapshot_date,'syncMethod','Scholarivo SyncLens')) end
      ),updated_at=now() where id=v_record_id and scholar_id=p_scholar_id;
      v_matched:=v_matched+1;
    end if;
  end loop;

  select coalesce((ps.value_json->>'cooldownEnabled')::boolean,true),greatest(0,least(8760,
    coalesce((ps.value_json->>'cooldownHours')::integer,72))) into v_cooldown_enabled,v_cooldown_hours
  from public.platform_settings ps where ps.key='scholarsync';
  v_cooldown_enabled:=coalesce(v_cooldown_enabled,true); v_cooldown_hours:=coalesce(v_cooldown_hours,72);
  v_next_sync_at:=case when v_cooldown_enabled and v_cooldown_hours>0 then v_now+make_interval(hours=>v_cooldown_hours) end;
  insert into public.scholar_metric_summaries(scholar_id,scopus_citation_count,scopus_h_index,scopus_document_count,
    scopus_last_synced_at,scopus_next_sync_at,scopus_sync_status,scopus_sync_source,scopus_sync_error,has_scopus_profile,updated_at)
  values(p_scholar_id,p_citation_count,p_h_index,p_document_count,v_now,v_next_sync_at,'synced','Scholarivo SyncLens',null,true,now())
  on conflict(scholar_id) do update set
    scopus_citation_count=coalesce(excluded.scopus_citation_count,public.scholar_metric_summaries.scopus_citation_count),
    scopus_h_index=coalesce(excluded.scopus_h_index,public.scholar_metric_summaries.scopus_h_index),
    scopus_document_count=coalesce(excluded.scopus_document_count,public.scholar_metric_summaries.scopus_document_count),
    scopus_last_synced_at=excluded.scopus_last_synced_at,scopus_next_sync_at=excluded.scopus_next_sync_at,
    scopus_sync_status='synced',scopus_sync_source='Scholarivo SyncLens',scopus_sync_error=null,has_scopus_profile=true,updated_at=now();
  update public.scholarsync_sessions set status='consumed',consumed_at=now() where id=p_session_id;
  select count(*) into v_publication_count from public.scholar_content_records where scholar_id=p_scholar_id
    and content_type='publication' and publication_status='published';
  select coalesce(jsonb_agg(c.payload order by c.created_at,c.id),'[]'::jsonb) into v_publications
    from public.scholar_content_records c where c.scholar_id=p_scholar_id and c.content_type='publication';
  select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'title',r.incoming_payload->>'title','authors',r.incoming_payload->>'authors',
    'source',r.incoming_payload->>'sourceTitle','year',r.incoming_payload->'year','citations',r.incoming_payload->'citations',
    'scopusEid',r.incoming_payload->>'scopusEid','status',case when r.review_reason='new_publication' then 'New publication' else 'Needs Review' end,
    'reviewReason',r.review_reason,'persistedDraft',r.review_reason='new_publication','serverReview',true) order by r.created_at),'[]'::jsonb)
  into v_reviews from public.scholarsync_publication_reviews r where r.scholar_id=p_scholar_id and r.provider='scopus' and r.status='pending';
  return jsonb_build_object('citationCount',(select scopus_citation_count from public.scholar_metric_summaries where scholar_id=p_scholar_id),
    'hIndex',(select scopus_h_index from public.scholar_metric_summaries where scholar_id=p_scholar_id),
    'documentCount',(select scopus_document_count from public.scholar_metric_summaries where scholar_id=p_scholar_id),
    'lastSyncedAt',v_now,'nextSyncAt',v_next_sync_at,'syncStatus','synced','publicationCount',v_publication_count,
    'publicationSummary',jsonb_build_object('received',jsonb_array_length(p_publications),'matched',v_matched,
      'importedAsDraft',v_imported,'requiringReview',v_review),'publications',v_publications,'reviewMatches',v_reviews);
end; $$;

revoke all on function public.consume_scopus_scholarsync_session(uuid,uuid,text,text,bigint,integer,integer,timestamptz,jsonb)
  from public,anon,authenticated;
grant execute on function public.consume_scopus_scholarsync_session(uuid,uuid,text,text,bigint,integer,integer,timestamptz,jsonb)
  to service_role;

notify pgrst,'reload schema';
