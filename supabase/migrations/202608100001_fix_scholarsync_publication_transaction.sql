-- Forward-only ScholarSync repair: publication persistence, durable review queue,
-- and aggregate success/cooldown committed in one database transaction.

alter table public.scholar_metric_summaries
  add column if not exists google_scholar_next_sync_at timestamptz;

update public.scholar_metric_summaries
set google_scholar_next_sync_at = google_scholar_last_synced_at + interval '3 days'
where google_scholar_last_synced_at is not null
  and google_scholar_next_sync_at is null;

create table if not exists public.scholarsync_publication_reviews (
  id uuid primary key default gen_random_uuid(),
  scholar_id uuid not null references public.profiles(id) on delete cascade,
  session_id uuid not null references public.scholarsync_sessions(id) on delete cascade,
  publication_record_id uuid references public.scholar_content_records(id) on delete cascade,
  matched_publication_record_id uuid references public.scholar_content_records(id) on delete cascade,
  google_scholar_user_id text not null,
  source_key text not null,
  incoming_payload jsonb not null,
  review_reason text not null check (review_reason in ('new_publication','possible_match','ambiguous_match')),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  reviewed_at timestamptz,
  unique (scholar_id, google_scholar_user_id, source_key),
  constraint scholarsync_review_payload_object check (jsonb_typeof(incoming_payload) = 'object')
);

create index if not exists scholarsync_reviews_owner_status_idx
  on public.scholarsync_publication_reviews(scholar_id, status, updated_at desc);

alter table public.scholarsync_publication_reviews enable row level security;
revoke all on public.scholarsync_publication_reviews from public, anon, authenticated;
grant select on public.scholarsync_publication_reviews to authenticated;
grant update (status, reviewed_at, updated_at) on public.scholarsync_publication_reviews to authenticated;

do $$ begin
  create policy scholarsync_reviews_owner_select on public.scholarsync_publication_reviews
    for select to authenticated using (scholar_id = private.current_scholar_id());
exception when duplicate_object then null; end $$;

do $$ begin
  create policy scholarsync_reviews_owner_update on public.scholarsync_publication_reviews
    for update to authenticated using (scholar_id = private.current_scholar_id())
    with check (scholar_id = private.current_scholar_id());
exception when duplicate_object then null; end $$;

create or replace function private.scholarsync_normalize_title(p_value text)
returns text
language sql
immutable
set search_path = ''
as $$
  select trim(regexp_replace(lower(coalesce(p_value, '')), '[^a-z0-9]+', ' ', 'g'));
$$;
revoke all on function private.scholarsync_normalize_title(text) from public, anon, authenticated;

create or replace function private.scholarsync_normalize_doi(p_value text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(
    regexp_replace(lower(trim(coalesce(p_value, ''))), '^https?://(dx\.)?doi\.org/', ''),
    '^doi:\s*|[\s.]+$', '', 'g'
  );
$$;
revoke all on function private.scholarsync_normalize_doi(text) from public, anon, authenticated;

create or replace function public.consume_scholarsync_publication_session(
  p_session_id uuid,
  p_scholar_id uuid,
  p_challenge_hash text,
  p_google_scholar_user_id text,
  p_citation_count bigint,
  p_h_index integer,
  p_i10_index integer,
  p_synced_at timestamptz,
  p_publications jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.scholarsync_sessions%rowtype;
  v_identity public.scholar_research_identities%rowtype;
  v_item jsonb;
  v_title text;
  v_normalized_title text;
  v_source_key text;
  v_source_record_id text;
  v_doi text;
  v_year integer;
  v_citations bigint;
  v_record_id uuid;
  v_record_payload jsonb;
  v_candidate_ids uuid[];
  v_candidate_count integer;
  v_candidate_id uuid;
  v_now timestamptz := coalesce(p_synced_at, now());
  v_snapshot_date text;
  v_snapshots jsonb;
  v_sources jsonb;
  v_imported integer := 0;
  v_matched integer := 0;
  v_review integer := 0;
  v_publications jsonb;
  v_reviews jsonb;
  v_saved_citations bigint;
  v_saved_h_index integer;
  v_saved_i10_index integer;
  v_publication_count integer;
  v_cooldown_enabled boolean := true;
  v_cooldown_hours integer := 72;
  v_next_sync_at timestamptz;
begin
  if p_citation_count < 0 or p_h_index < 0 or p_i10_index < 0
    or jsonb_typeof(p_publications) <> 'array'
    or jsonb_array_length(p_publications) < 1 or jsonb_array_length(p_publications) > 500
  then raise exception 'invalid_scholarsync_payload'; end if;

  perform pg_advisory_xact_lock(hashtext(p_scholar_id::text));
  select * into v_session from public.scholarsync_sessions
  where id = p_session_id for update;
  if not found or v_session.scholar_id <> p_scholar_id or v_session.status <> 'pending'
    or v_session.expires_at <= now() or v_session.challenge_hash <> p_challenge_hash
  then raise exception 'invalid_or_expired_scholarsync_session'; end if;

  select * into v_identity from public.scholar_research_identities
  where scholar_id = p_scholar_id and provider = 'google_scholar' and connected = true;
  if not found or v_identity.external_id <> p_google_scholar_user_id
    or v_session.google_scholar_user_id <> p_google_scholar_user_id
  then raise exception 'scholarsync_identity_mismatch'; end if;

  v_snapshot_date := to_char(v_now at time zone 'UTC', 'YYYY-MM-DD');
  for v_item in select value from jsonb_array_elements(p_publications)
  loop
    v_title := nullif(trim(v_item->>'title'), '');
    v_normalized_title := private.scholarsync_normalize_title(v_title);
    v_source_key := nullif(trim(v_item->>'sourceKey'), '');
    v_doi := nullif(private.scholarsync_normalize_doi(v_item->>'doi'), '');
    v_year := case when coalesce(v_item->>'year', '') ~ '^\d{4}$' then (v_item->>'year')::integer end;
    v_citations := case when coalesce(v_item->>'citations', '') ~ '^\d+$' then (v_item->>'citations')::bigint end;
    if v_title is null or v_normalized_title is null or v_source_key is null or v_citations is null
    then raise exception 'invalid_scholarsync_publication'; end if;
    v_source_record_id := 'google-scholar:' || p_google_scholar_user_id || ':' || md5(v_source_key);
    v_record_id := null; v_record_payload := null; v_candidate_ids := null;

    select c.id, c.payload into v_record_id, v_record_payload
    from public.scholar_content_records c
    where c.scholar_id = p_scholar_id and c.content_type = 'publication'
      and c.source_record_id = v_source_record_id
    limit 1;

    if v_record_id is null then
      select array_agg(c.id order by c.created_at), count(*)
      into v_candidate_ids, v_candidate_count
      from public.scholar_content_records c
      where c.scholar_id = p_scholar_id and c.content_type = 'publication'
        and v_doi is not null
        and private.scholarsync_normalize_doi(c.payload->>'doi') = v_doi;
      if v_candidate_count = 1 then
        v_record_id := v_candidate_ids[1];
        select payload into v_record_payload from public.scholar_content_records where id = v_record_id;
      elsif v_candidate_count > 1 then
        insert into public.scholarsync_publication_reviews(
          scholar_id, session_id, matched_publication_record_id, google_scholar_user_id,
          source_key, incoming_payload, review_reason, status, updated_at
        ) values (
          p_scholar_id, p_session_id, null, p_google_scholar_user_id,
          v_source_key, v_item, 'ambiguous_match', 'pending', now()
        ) on conflict (scholar_id, google_scholar_user_id, source_key) do update set
          session_id = excluded.session_id, incoming_payload = excluded.incoming_payload,
          review_reason = excluded.review_reason, status = 'pending', updated_at = now();
        v_review := v_review + 1;
        continue;
      end if;
    end if;

    if v_record_id is null then
      select array_agg(c.id order by c.created_at), count(*)
      into v_candidate_ids, v_candidate_count
      from public.scholar_content_records c
      where c.scholar_id = p_scholar_id and c.content_type = 'publication'
        and private.scholarsync_normalize_title(c.payload->>'title') = v_normalized_title
        and v_year is not null
        and case when coalesce(c.payload->>'year', '') ~ '^\d{4}$' then (c.payload->>'year')::integer end = v_year;
      if v_candidate_count = 1 then
        v_record_id := v_candidate_ids[1];
        select payload into v_record_payload from public.scholar_content_records where id = v_record_id;
      elsif v_candidate_count > 1 then
        insert into public.scholarsync_publication_reviews(
          scholar_id, session_id, matched_publication_record_id, google_scholar_user_id,
          source_key, incoming_payload, review_reason, status, updated_at
        ) values (
          p_scholar_id, p_session_id, null, p_google_scholar_user_id,
          v_source_key, v_item, 'ambiguous_match', 'pending', now()
        ) on conflict (scholar_id, google_scholar_user_id, source_key) do update set
          session_id = excluded.session_id, incoming_payload = excluded.incoming_payload,
          review_reason = excluded.review_reason, status = 'pending', updated_at = now();
        v_review := v_review + 1;
        continue;
      end if;
    end if;

    if v_record_id is null then
      select array_agg(c.id order by c.created_at), count(*)
      into v_candidate_ids, v_candidate_count
      from public.scholar_content_records c
      where c.scholar_id = p_scholar_id and c.content_type = 'publication'
        and private.scholarsync_normalize_title(c.payload->>'title') = v_normalized_title;
      if v_candidate_count > 0 then
        v_candidate_id := case when v_candidate_count = 1 then v_candidate_ids[1] end;
        insert into public.scholarsync_publication_reviews(
          scholar_id, session_id, matched_publication_record_id, google_scholar_user_id,
          source_key, incoming_payload, review_reason, status, updated_at
        ) values (
          p_scholar_id, p_session_id, v_candidate_id, p_google_scholar_user_id,
          v_source_key, v_item, case when v_candidate_count = 1 then 'possible_match' else 'ambiguous_match' end,
          'pending', now()
        ) on conflict (scholar_id, google_scholar_user_id, source_key) do update set
          session_id = excluded.session_id, matched_publication_record_id = excluded.matched_publication_record_id,
          incoming_payload = excluded.incoming_payload, review_reason = excluded.review_reason,
          status = 'pending', updated_at = now();
        v_review := v_review + 1;
        continue;
      end if;
    end if;

    if v_record_id is null then
      insert into public.scholar_content_records(
        scholar_id, content_type, source_record_id, visibility, publication_status, payload
      ) values (
        p_scholar_id, 'publication', v_source_record_id, 'private', 'draft',
        jsonb_build_object(
          'id', gen_random_uuid()::text, 'title', v_title,
          'authors', coalesce(v_item->>'authors', ''),
          'journal', coalesce(v_item->>'sourceTitle', ''),
          'sourceTitle', coalesce(v_item->>'sourceTitle', ''),
          'year', v_year, 'doi', coalesce(v_doi, ''),
          'citations', v_citations, 'googleScholarCitations', v_citations,
          'googleScholarUrl', coalesce(v_item->>'googleScholarUrl', ''),
          'citationSource', 'Google Scholar', 'source', 'Google Scholar',
          'sourceDatabase', 'Google Scholar', 'sourceImportedFrom', 'Scholarivo SyncLens',
          'syncLensAdded', true, 'status', 'Draft', 'visibility', 'private',
          'requiresResearcherReview', true, 'lastGoogleScholarSyncAt', v_now,
          'googleScholarLastUpdatedAt', v_now,
          'citationSnapshots', jsonb_build_array(jsonb_build_object(
            'source', 'Google Scholar', 'citationCount', v_citations,
            'snapshotDate', v_snapshot_date, 'syncMethod', 'Scholarivo SyncLens')),
          'googleScholarSources', jsonb_build_array(jsonb_build_object(
            'googleScholarUserId', p_google_scholar_user_id, 'sourceKey', v_source_key,
            'profileUrl', v_identity.profile_url, 'firstSeenAt', v_now, 'lastSeenAt', v_now))
        )
      ) returning id, payload into v_record_id, v_record_payload;
      v_imported := v_imported + 1;
      insert into public.scholarsync_publication_reviews(
        scholar_id, session_id, publication_record_id, google_scholar_user_id,
        source_key, incoming_payload, review_reason, status, updated_at
      ) values (
        p_scholar_id, p_session_id, v_record_id, p_google_scholar_user_id,
        v_source_key, v_item, 'new_publication', 'pending', now()
      ) on conflict (scholar_id, google_scholar_user_id, source_key) do update set
        session_id = excluded.session_id, publication_record_id = excluded.publication_record_id,
        incoming_payload = excluded.incoming_payload, status = 'pending', updated_at = now();
      v_review := v_review + 1;
    else
      select coalesce(jsonb_agg(s.value), '[]'::jsonb) into v_snapshots
      from jsonb_array_elements(case when jsonb_typeof(v_record_payload->'citationSnapshots') = 'array'
        then v_record_payload->'citationSnapshots' else '[]'::jsonb end) s(value)
      where not (s.value->>'source' = 'Google Scholar' and s.value->>'snapshotDate' = v_snapshot_date);
      select coalesce(jsonb_agg(s.value), '[]'::jsonb) into v_sources
      from jsonb_array_elements(case when jsonb_typeof(v_record_payload->'googleScholarSources') = 'array'
        then v_record_payload->'googleScholarSources' else '[]'::jsonb end) s(value)
      where not (s.value->>'googleScholarUserId' = p_google_scholar_user_id and s.value->>'sourceKey' = v_source_key);
      update public.scholar_content_records c set payload = v_record_payload || jsonb_build_object(
        'authors', coalesce(nullif(v_record_payload->>'authors', ''), nullif(v_item->>'authors', ''), ''),
        'sourceTitle', coalesce(nullif(v_record_payload->>'sourceTitle', ''), nullif(v_item->>'sourceTitle', ''), ''),
        'journal', coalesce(nullif(v_record_payload->>'journal', ''), nullif(v_item->>'sourceTitle', ''), ''),
        'year', case when nullif(v_record_payload->>'year', '') is null and v_year is not null
          then to_jsonb(v_year) else coalesce(v_record_payload->'year', 'null'::jsonb) end,
        'doi', coalesce(nullif(v_record_payload->>'doi', ''), v_doi, ''),
        'googleScholarCitations', v_citations,
        'googleScholarUrl', coalesce(nullif(v_item->>'googleScholarUrl', ''), v_record_payload->>'googleScholarUrl', ''),
        'googleScholarLastUpdatedAt', v_now, 'lastGoogleScholarSyncAt', v_now,
        'citationSnapshots', v_snapshots || jsonb_build_array(jsonb_build_object(
          'source', 'Google Scholar', 'citationCount', v_citations,
          'snapshotDate', v_snapshot_date, 'syncMethod', 'Scholarivo SyncLens')),
        'googleScholarSources', v_sources || jsonb_build_array(jsonb_build_object(
          'googleScholarUserId', p_google_scholar_user_id, 'sourceKey', v_source_key,
          'profileUrl', v_identity.profile_url, 'firstSeenAt', v_now, 'lastSeenAt', v_now))
      ), updated_at = now()
      where c.id = v_record_id and c.scholar_id = p_scholar_id;
      update public.scholarsync_publication_reviews r set
        session_id = p_session_id, incoming_payload = v_item, updated_at = now()
      where r.scholar_id = p_scholar_id
        and r.google_scholar_user_id = p_google_scholar_user_id
        and r.source_key = v_source_key and r.status = 'pending';
      v_matched := v_matched + 1;
    end if;
  end loop;

  select count(*) into v_publication_count
  from public.scholar_content_records c
  where c.scholar_id = p_scholar_id and c.content_type = 'publication'
    and c.publication_status = 'published';

  select
    coalesce((ps.value_json->>'cooldownEnabled')::boolean, true),
    greatest(0, least(8760, coalesce((ps.value_json->>'cooldownHours')::integer, 72)))
  into v_cooldown_enabled, v_cooldown_hours
  from public.platform_settings ps where ps.key = 'scholarsync';
  v_cooldown_enabled := coalesce(v_cooldown_enabled, true);
  v_cooldown_hours := coalesce(v_cooldown_hours, 72);
  v_next_sync_at := case when v_cooldown_enabled and v_cooldown_hours > 0
    then v_now + make_interval(hours => v_cooldown_hours) else null end;

  insert into public.scholar_metric_summaries(
    scholar_id, citation_count, h_index, i10_index, publication_count,
    google_scholar_last_synced_at, google_scholar_next_sync_at,
    google_scholar_sync_status, google_scholar_sync_source,
    google_scholar_sync_error, updated_at
  ) values (
    p_scholar_id, p_citation_count, p_h_index, p_i10_index, v_publication_count,
    v_now, v_next_sync_at, 'synced', 'Scholarivo SyncLens', null, now()
  ) on conflict (scholar_id) do update set
    citation_count = greatest(coalesce(public.scholar_metric_summaries.citation_count, 0), excluded.citation_count),
    h_index = greatest(coalesce(public.scholar_metric_summaries.h_index, 0), excluded.h_index),
    i10_index = greatest(coalesce(public.scholar_metric_summaries.i10_index, 0), excluded.i10_index),
    publication_count = excluded.publication_count,
    google_scholar_last_synced_at = excluded.google_scholar_last_synced_at,
    google_scholar_next_sync_at = excluded.google_scholar_next_sync_at,
    google_scholar_sync_status = 'synced', google_scholar_sync_source = 'Scholarivo SyncLens',
    google_scholar_sync_error = null, updated_at = now();

  update public.scholarsync_sessions set status = 'consumed', consumed_at = now()
  where id = p_session_id;

  select m.citation_count, m.h_index, m.i10_index
  into v_saved_citations, v_saved_h_index, v_saved_i10_index
  from public.scholar_metric_summaries m where m.scholar_id = p_scholar_id;

  select coalesce(jsonb_agg(c.payload order by c.created_at), '[]'::jsonb) into v_publications
  from public.scholar_content_records c
  where c.scholar_id = p_scholar_id and c.content_type = 'publication';
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id, 'title', r.incoming_payload->>'title',
    'authors', r.incoming_payload->>'authors', 'source', r.incoming_payload->>'sourceTitle',
    'year', r.incoming_payload->'year', 'citations', r.incoming_payload->'citations',
    'googleScholarUrl', r.incoming_payload->>'googleScholarUrl',
    'matchedPubId', case when r.review_reason = 'possible_match' then c.payload->>'id' end,
    'confidence', case r.review_reason when 'possible_match' then 'Possible Match' else 'Unmatched' end,
    'status', case r.review_reason when 'new_publication' then 'New publication' else 'Needs Review' end,
    'reviewReason', r.review_reason, 'persistedDraft', r.review_reason = 'new_publication',
    'serverReview', true
  ) order by r.created_at), '[]'::jsonb) into v_reviews
  from public.scholarsync_publication_reviews r
  left join public.scholar_content_records c
    on c.id = coalesce(r.matched_publication_record_id, r.publication_record_id)
  where r.scholar_id = p_scholar_id and r.status = 'pending';

  select count(*) into v_review from public.scholarsync_publication_reviews r
  where r.scholar_id = p_scholar_id and r.status = 'pending';

  return jsonb_build_object(
    'citationCount', v_saved_citations, 'hIndex', v_saved_h_index,
    'i10Index', v_saved_i10_index, 'lastSyncedAt', v_now,
    'nextSyncAt', v_next_sync_at, 'syncStatus', 'synced',
    'publicationSummary', jsonb_build_object('received', jsonb_array_length(p_publications),
      'matched', v_matched, 'importedAsDraft', v_imported, 'requiringReview', v_review),
    'publications', v_publications, 'reviewMatches', v_reviews
  );
end;
$$;

revoke all on function public.consume_scholarsync_publication_session(uuid,uuid,text,text,bigint,integer,integer,timestamptz,jsonb)
  from public, anon, authenticated;
grant execute on function public.consume_scholarsync_publication_session(uuid,uuid,text,text,bigint,integer,integer,timestamptz,jsonb)
  to service_role;

create or replace function public.publish_own_scholarsync_drafts(p_review_ids uuid[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_scholar_id uuid := private.current_scholar_id();
  v_requested integer := coalesce(array_length(p_review_ids, 1), 0);
  v_published integer := 0;
  v_publication_count integer := 0;
  v_publications jsonb;
begin
  if v_scholar_id is null or v_requested < 1 or v_requested > 500 then
    raise exception 'invalid_scholarsync_review_selection';
  end if;

  perform pg_advisory_xact_lock(hashtext(v_scholar_id::text));
  with eligible as (
    select distinct r.id, r.publication_record_id
    from public.scholarsync_publication_reviews r
    join public.scholar_content_records c
      on c.id = r.publication_record_id and c.scholar_id = r.scholar_id
    where r.id = any(p_review_ids)
      and r.scholar_id = v_scholar_id
      and r.status = 'pending'
      and r.review_reason = 'new_publication'
      and c.content_type = 'publication'
      and c.publication_status = 'draft'
  ), published as (
    update public.scholar_content_records c set
      visibility = 'public', publication_status = 'published',
      payload = c.payload || jsonb_build_object(
        'status', 'Published', 'visibility', 'public',
        'requiresResearcherReview', false,
        'researcherApproved', true, 'researcherApprovedAt', now()
      ), updated_at = now()
    from eligible e where c.id = e.publication_record_id
    returning c.id
  ), approved as (
    update public.scholarsync_publication_reviews r set
      status = 'approved', reviewed_at = now(), updated_at = now()
    from eligible e where r.id = e.id
    returning r.id
  )
  select count(*) into v_published from published;

  select count(*) into v_publication_count
  from public.scholar_content_records c
  where c.scholar_id = v_scholar_id and c.content_type = 'publication'
    and c.publication_status = 'published';

  insert into public.scholar_metric_summaries(scholar_id, publication_count, updated_at)
  values (v_scholar_id, v_publication_count, now())
  on conflict (scholar_id) do update set
    publication_count = excluded.publication_count, updated_at = now();

  select coalesce(jsonb_agg(c.payload order by c.created_at), '[]'::jsonb)
  into v_publications
  from public.scholar_content_records c
  where c.scholar_id = v_scholar_id and c.content_type = 'publication';

  return jsonb_build_object(
    'requested', v_requested, 'published', v_published,
    'publicationCount', v_publication_count, 'publications', v_publications
  );
end;
$$;
revoke all on function public.publish_own_scholarsync_drafts(uuid[]) from public, anon;
grant execute on function public.publish_own_scholarsync_drafts(uuid[]) to authenticated;

notify pgrst, 'reload schema';
