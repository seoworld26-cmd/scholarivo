-- Scholar-local publication numbering and type-safe canonical quality enrichment.
-- Forward-only: canonical record UUIDs, visibility, status, citations and sync history are preserved.

create or replace function private.assign_scholar_publication_sequence()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_next integer;
begin
  if new.content_type <> 'publication' then return new; end if;
  perform pg_advisory_xact_lock(hashtext('publication-sequence:' || new.scholar_id::text));
  select coalesce(max((c.payload->>'publicationSequenceNumber')::integer),0)+1 into v_next
  from public.scholar_content_records c
  where c.scholar_id=new.scholar_id and c.content_type='publication'
    and coalesce(c.payload->>'publicationSequenceNumber','') ~ '^[1-9][0-9]*$';
  new.payload:=new.payload || jsonb_build_object('publicationSequenceNumber',v_next);
  return new;
end; $$;
revoke all on function private.assign_scholar_publication_sequence() from public,anon,authenticated;

drop trigger if exists assign_scholar_publication_sequence on public.scholar_content_records;
create trigger assign_scholar_publication_sequence before insert on public.scholar_content_records
for each row execute function private.assign_scholar_publication_sequence();

-- Preserve the publication type already extracted by SyncLens through its normalization boundary.
do $migration$
declare v_definition text;
begin
  select pg_get_functiondef('public.consume_scholarsync_publication_session(uuid,uuid,text,text,bigint,integer,integer,timestamptz,jsonb)'::regprocedure)
  into v_definition;
  if position('v_publication_type text;' in v_definition)>0 then return; end if;
  if position('v_citations bigint;' in v_definition)=0
    or position($needle$v_citations := case when coalesce(v_item->>'citations', '') ~ '^\d+$' then (v_item->>'citations')::bigint end;$needle$ in v_definition)=0
  then raise exception 'unexpected_consume_scholarsync_definition'; end if;

  v_definition:=replace(v_definition,'v_citations bigint;',E'v_citations bigint;\n  v_publication_type text;');
  v_definition:=replace(v_definition,
    $needle$v_citations := case when coalesce(v_item->>'citations', '') ~ '^\d+$' then (v_item->>'citations')::bigint end;$needle$,
    $replacement$v_citations := case when coalesce(v_item->>'citations', '') ~ '^\d+$' then (v_item->>'citations')::bigint end;
    v_publication_type := private.normalize_canonical_publication_type(coalesce(v_item->>'publicationType',v_item->>'documentType',v_item->>'type'));$replacement$
  );
  v_definition:=replace(v_definition,
    $needle$'year', v_year, 'doi', coalesce(v_doi, ''),$needle$,
    $replacement$'year', v_year, 'doi', coalesce(v_doi, ''),
          'type', v_publication_type, 'publicationType', v_publication_type, 'documentType', v_publication_type,$replacement$
  );
  v_definition:=replace(v_definition,
    $needle$'doi', coalesce(nullif(v_record_payload->>'doi', ''), v_doi, ''),$needle$,
    $replacement$'doi', coalesce(nullif(v_record_payload->>'doi', ''), v_doi, ''),
        'type', case when private.normalize_canonical_publication_type(coalesce(v_record_payload->>'publicationType',v_record_payload->>'documentType',v_record_payload->>'type'))='Other' and v_publication_type<>'Other' then v_publication_type else coalesce(nullif(v_record_payload->>'type',''),v_publication_type) end,
        'publicationType', case when private.normalize_canonical_publication_type(coalesce(v_record_payload->>'publicationType',v_record_payload->>'documentType',v_record_payload->>'type'))='Other' and v_publication_type<>'Other' then v_publication_type else coalesce(nullif(v_record_payload->>'publicationType',''),v_publication_type) end,
        'documentType', case when private.normalize_canonical_publication_type(coalesce(v_record_payload->>'publicationType',v_record_payload->>'documentType',v_record_payload->>'type'))='Other' and v_publication_type<>'Other' then v_publication_type else coalesce(nullif(v_record_payload->>'documentType',''),v_publication_type) end,$replacement$
  );
  execute v_definition;
end $migration$;

-- The existing owner-only historic repair becomes the one intentional, scholar-scoped repair path.
create or replace function public.backfill_owner_scholar_publication_quality(p_scholar_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_owner uuid; v_row record; v_payload jsonb; v_matched integer:=0; v_unmatched integer:=0; v_numbered integer:=0;
begin
  select p.id into v_owner from public.profiles p where p.auth_user_id=auth.uid()
    and p.status='active' and p.account_role='platform_owner';
  if v_owner is null then raise exception 'owner_authorization_required'; end if;
  if not exists(select 1 from public.profiles where id=p_scholar_id) then raise exception 'scholar_not_found'; end if;
  perform pg_advisory_xact_lock(hashtext('publication-sequence:' || p_scholar_id::text));
  for v_row in select c.id,row_number() over(order by c.created_at,c.id)::integer as sequence_number
    from public.scholar_content_records c where c.scholar_id=p_scholar_id and c.content_type='publication'
  loop
    update public.scholar_content_records set payload=payload || jsonb_build_object(
      'publicationSequenceNumber',v_row.sequence_number),updated_at=now() where id=v_row.id;
    select payload into v_payload from public.scholar_content_records where id=v_row.id;
    if v_payload->>'journalMatchStatus'='verified' then v_matched:=v_matched+1; else v_unmatched:=v_unmatched+1; end if;
    v_numbered:=v_numbered+1;
  end loop;
  return jsonb_build_object('scholarId',p_scholar_id,'numbered',v_numbered,'matched',v_matched,
    'unmatched',v_unmatched,'completedAt',now());
end; $$;

create or replace function public.diagnose_owner_scholar_publication_quality(p_scholar_id uuid)
returns table(publication_record_id uuid,publication_title text,stored_source text,normalized_source text,matched_journal text,
  match_method text,publication_year integer,sjr_year_used integer,scopus_indexed boolean,quartile text,status text,reason text)
language sql security definer set search_path='' as $$
  select c.id,c.payload->>'title',coalesce(c.payload->>'journal',c.payload->>'sourceTitle'),
    private.normalize_journal_quality_title(coalesce(c.payload->>'journal',c.payload->>'sourceTitle')),
    r.journal_title,m.match_method,case when c.payload->>'year' ~ '^\d{4}$' then (c.payload->>'year')::integer end,
    m.sjr_year_used,m.scopus_indexed,m.quartile,
    coalesce(m.status,c.payload->'journalQuality'->>'status',case when coalesce(c.payload->>'journal',c.payload->>'sourceTitle','')='' then 'NO JOURNAL SOURCE' else 'NO REGISTRY MATCH' end),
    coalesce(m.reason,c.payload->'journalQuality'->>'reason','No verified server-canonical journal relationship exists.')
  from public.scholar_content_records c
  left join public.publication_journal_quality_matches m on m.publication_record_id=c.id
  left join public.canonical_journal_quality_registry r on r.id=m.journal_id
  where c.scholar_id=p_scholar_id and c.content_type='publication'
    and exists(select 1 from public.profiles p where p.auth_user_id=auth.uid() and p.status='active' and p.account_role='platform_owner')
  order by c.created_at,c.id;
$$;

-- Durable owner queue: deterministic misses appear without requiring a scholar ID to be known first.
create or replace function public.list_owner_unresolved_publication_quality()
returns table(scholar_id uuid,scholar_name text,publication_record_id uuid,publication_title text,
  stored_source text,publication_type text,status text,reason text)
language sql stable security definer set search_path='' as $$
  select c.scholar_id,p.display_name,c.id,c.payload->>'title',
    coalesce(c.payload->>'journal',c.payload->>'sourceTitle'),
    coalesce(c.payload->>'publicationType',c.payload->>'documentType',c.payload->>'type','Other'),
    coalesce(c.payload->'journalQuality'->>'status','UNRESOLVED'),
    coalesce(c.payload->'journalQuality'->>'reason','No verified server-canonical journal relationship exists.')
  from public.scholar_content_records c join public.profiles p on p.id=c.scholar_id
  where c.content_type='publication' and c.payload->>'journalMatchStatus'='unresolved'
    and exists(select 1 from public.profiles actor where actor.auth_user_id=auth.uid()
      and actor.status='active' and actor.account_role='platform_owner')
  order by p.display_name,c.created_at,c.id limit 2000;
$$;

revoke all on function public.list_owner_unresolved_publication_quality() from public,anon;
grant execute on function public.list_owner_unresolved_publication_quality() to authenticated;

notify pgrst, 'reload schema';
