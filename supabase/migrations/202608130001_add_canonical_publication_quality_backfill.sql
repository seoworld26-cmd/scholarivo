-- Forward-only canonical journal-quality registry and idempotent publication backfill.
-- Owner-validated browser datasets are published here before server-side matching.

create table if not exists public.canonical_journal_quality_registry (
  id text primary key,
  journal_title text not null,
  normalized_title text not null,
  aliases text[] not null default '{}',
  normalized_aliases text[] not null default '{}',
  identifiers text[] not null default '{}',
  scopus_indexed boolean not null default false,
  classifications jsonb not null default '[]'::jsonb check (jsonb_typeof(classifications) = 'array'),
  verification_status text not null default 'verified' check (verification_status in ('verified','owner_verified')),
  source_edition_ids text[] not null default '{}',
  published_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists public.publication_journal_quality_matches (
  id uuid primary key default gen_random_uuid(),
  scholar_id uuid not null references public.profiles(id) on delete cascade,
  publication_record_id uuid not null references public.scholar_content_records(id) on delete cascade,
  journal_id text not null references public.canonical_journal_quality_registry(id) on delete restrict,
  match_method text not null check (match_method in ('canonical_identifier','exact_issn','approved_alias','normalized_exact_title')),
  publication_year integer,
  sjr_year_used integer,
  quartile text check (quartile is null or quartile in ('Q1','Q2','Q3','Q4')),
  current_fallback boolean not null default false,
  scopus_indexed boolean not null default false,
  status text not null check (status in ('MATCHED','MATCHED BUT YEAR NOT AVAILABLE','MATCHED CURRENT FALLBACK','ENRICHED')),
  reason text not null default '',
  matched_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (publication_record_id)
);

alter table public.canonical_journal_quality_registry enable row level security;
alter table public.publication_journal_quality_matches enable row level security;

create policy canonical_journal_quality_owner_read on public.canonical_journal_quality_registry
  for select to authenticated using (exists (
    select 1 from public.profiles p where p.auth_user_id = auth.uid() and p.status = 'active' and p.account_role = 'platform_owner'
  ));
create policy publication_quality_owner_read on public.publication_journal_quality_matches
  for select to authenticated using (exists (
    select 1 from public.profiles p where p.auth_user_id = auth.uid() and p.status = 'active'
      and (p.account_role = 'platform_owner' or p.id = scholar_id)
  ));

create or replace function private.normalize_journal_quality_title(p_value text)
returns text language sql immutable set search_path = '' as $$
  select trim(regexp_replace(regexp_replace(lower(replace(coalesce(p_value,''), '&', ' and ')),
    '\s*\([[:alnum:]]{2,10}\)\s*$', '', 'g'), '[^[:alnum:]]+', ' ', 'g'));
$$;

create or replace function private.normalize_journal_quality_identifier(p_value text)
returns text language sql immutable set search_path = '' as $$
  select case when upper(regexp_replace(coalesce(p_value,''), '[^0-9X]', '', 'g')) ~ '^[0-9]{7}[0-9X]$'
    then upper(regexp_replace(coalesce(p_value,''), '[^0-9X]', '', 'g')) else '' end;
$$;

create or replace function public.import_owner_journal_quality_registry(p_rows jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_owner uuid; v_row jsonb; v_count integer := 0; v_aliases text[]; v_identifiers text[];
begin
  select p.id into v_owner from public.profiles p where p.auth_user_id = auth.uid()
    and p.status = 'active' and p.account_role = 'platform_owner';
  if v_owner is null then raise exception 'owner_authorization_required'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 500 then raise exception 'invalid_registry_batch'; end if;
  for v_row in select value from jsonb_array_elements(p_rows) loop
    if coalesce(v_row->>'verificationStatus','') not in ('verified','owner_verified') then continue; end if;
    select coalesce(array_agg(distinct value) filter (where value <> ''), '{}') into v_aliases
      from jsonb_array_elements_text(coalesce(v_row->'alternativeTitles','[]'::jsonb)) value;
    select coalesce(array_agg(distinct private.normalize_journal_quality_identifier(value))
      filter (where private.normalize_journal_quality_identifier(value) <> ''), '{}') into v_identifiers
      from jsonb_array_elements_text(coalesce(v_row->'issns', v_row->'additionalIdentifiers', '[]'::jsonb)) value;
    insert into public.canonical_journal_quality_registry(
      id,journal_title,normalized_title,aliases,normalized_aliases,identifiers,scopus_indexed,classifications,
      verification_status,source_edition_ids,published_by,updated_at
    ) values (
      left(v_row->>'id',300), left(coalesce(v_row->>'journalTitle',v_row->>'title'),500),
      private.normalize_journal_quality_title(coalesce(v_row->>'journalTitle',v_row->>'title')),
      v_aliases, array(select distinct private.normalize_journal_quality_title(x) from unnest(v_aliases) x), v_identifiers,
      coalesce((v_row->>'scopusIndexed')::boolean, exists(select 1 from jsonb_array_elements(coalesce(v_row->'classifications','[]'::jsonb)) c where c->>'sourceType'='scopus' and c->>'verificationStatus' in ('verified','owner_verified'))),
      coalesce(v_row->'classifications','[]'::jsonb), coalesce(v_row->>'verificationStatus','verified'),
      coalesce(array(select jsonb_array_elements_text(coalesce(v_row->'sourceEditionIds','[]'::jsonb))), '{}'), v_owner, now()
    ) on conflict (id) do update set journal_title=excluded.journal_title, normalized_title=excluded.normalized_title,
      aliases=excluded.aliases, normalized_aliases=excluded.normalized_aliases, identifiers=excluded.identifiers,
      scopus_indexed=excluded.scopus_indexed, classifications=excluded.classifications,
      verification_status=excluded.verification_status, source_edition_ids=excluded.source_edition_ids,
      published_by=excluded.published_by, updated_at=now();
    v_count := v_count + 1;
  end loop;
  return v_count;
end; $$;

create or replace function public.backfill_owner_scholar_publication_quality(p_scholar_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_owner uuid; v_record record; v_source text; v_normalized text; v_year integer; v_ids text[];
  v_journal record; v_candidates integer; v_method text; v_sjr jsonb; v_current jsonb; v_quartile text;
  v_sjr_year integer; v_fallback boolean; v_status text; v_matched integer := 0; v_unmatched integer := 0;
begin
  select p.id into v_owner from public.profiles p where p.auth_user_id = auth.uid()
    and p.status='active' and p.account_role='platform_owner';
  if v_owner is null then raise exception 'owner_authorization_required'; end if;
  if not exists(select 1 from public.profiles where id=p_scholar_id) then raise exception 'scholar_not_found'; end if;
  for v_record in select c.id,c.payload from public.scholar_content_records c
    where c.scholar_id=p_scholar_id and c.content_type='publication' loop
    v_sjr := null; v_current := null; v_quartile := null; v_sjr_year := null; v_fallback := false;
    v_source := coalesce(nullif(v_record.payload->>'journal',''),v_record.payload->>'sourceTitle','');
    v_normalized := private.normalize_journal_quality_title(v_source);
    v_year := case when coalesce(v_record.payload->>'year','') ~ '^\d{4}$' then (v_record.payload->>'year')::integer end;
    v_ids := array_remove(array[
      private.normalize_journal_quality_identifier(v_record.payload->>'issn'),
      private.normalize_journal_quality_identifier(v_record.payload->>'eissn'),
      private.normalize_journal_quality_identifier(v_record.payload->>'printIssn'),
      private.normalize_journal_quality_identifier(v_record.payload->>'onlineIssn')], '');
    v_method := null; v_candidates := 0;
    if coalesce(v_record.payload->>'canonicalJournalId','') <> '' then
      select *,1 into v_journal from public.canonical_journal_quality_registry where id=v_record.payload->>'canonicalJournalId';
      if found then v_method := 'canonical_identifier'; v_candidates := 1; end if;
    end if;
    if v_method is null and cardinality(v_ids)>0 then
      select count(*), min(id) into v_candidates, v_source from public.canonical_journal_quality_registry where identifiers && v_ids;
      if v_candidates=1 then select * into v_journal from public.canonical_journal_quality_registry where id=v_source; v_method:='exact_issn'; end if;
    end if;
    if v_method is null and v_normalized<>'' then
      select count(*), min(id) into v_candidates, v_source from public.canonical_journal_quality_registry where v_normalized=any(normalized_aliases);
      if v_candidates=1 then select * into v_journal from public.canonical_journal_quality_registry where id=v_source; v_method:='approved_alias'; end if;
    end if;
    if v_method is null and v_normalized<>'' then
      select count(*), min(id) into v_candidates, v_source from public.canonical_journal_quality_registry where normalized_title=v_normalized;
      if v_candidates=1 then select * into v_journal from public.canonical_journal_quality_registry where id=v_source; v_method:='normalized_exact_title'; end if;
    end if;
    if v_method is null then v_unmatched:=v_unmatched+1; continue; end if;
    select value into v_sjr from jsonb_array_elements(v_journal.classifications) where value->>'sourceType'='sjr'
      and value->>'verificationStatus' in ('verified','owner_verified') and (value->>'editionYear')::integer=v_year limit 1;
    if v_sjr is null then select value into v_current from jsonb_array_elements(v_journal.classifications)
      where value->>'sourceType'='sjr' and value->>'verificationStatus' in ('verified','owner_verified')
      order by coalesce((value->>'isCurrentEdition')::boolean,false) desc, (value->>'editionYear')::integer desc limit 1; end if;
    v_fallback:=v_sjr is null and v_current is not null; v_sjr:=coalesce(v_sjr,v_current);
    v_quartile:=case when upper(v_sjr->>'quartile') in ('Q1','Q2','Q3','Q4') then upper(v_sjr->>'quartile') end;
    v_sjr_year:=case when coalesce(v_sjr->>'editionYear','') ~ '^\d{4}$' then (v_sjr->>'editionYear')::integer end;
    v_status:=case when v_quartile is null then 'MATCHED BUT YEAR NOT AVAILABLE' when v_fallback then 'MATCHED CURRENT FALLBACK' else 'ENRICHED' end;
    insert into public.publication_journal_quality_matches(scholar_id,publication_record_id,journal_id,match_method,
      publication_year,sjr_year_used,quartile,current_fallback,scopus_indexed,status,reason,updated_at)
    values(p_scholar_id,v_record.id,v_journal.id,v_method,v_year,v_sjr_year,v_quartile,v_fallback,v_journal.scopus_indexed,v_status,
      case when v_quartile is null then 'No verified SJR edition is available.' when v_fallback then 'Publication-year edition unavailable; approved Current fallback used.' else 'Verified publication-year SJR edition used.' end,now())
    on conflict(publication_record_id) do update set journal_id=excluded.journal_id,match_method=excluded.match_method,
      publication_year=excluded.publication_year,sjr_year_used=excluded.sjr_year_used,quartile=excluded.quartile,
      current_fallback=excluded.current_fallback,scopus_indexed=excluded.scopus_indexed,status=excluded.status,reason=excluded.reason,updated_at=now();
    update public.scholar_content_records set payload=payload || jsonb_build_object(
      'canonicalJournalId',v_journal.id,'journalMatchStatus','verified','journalQuality',jsonb_build_object(
        'status',v_status,'matchMethod',v_method,'matchedJournal',v_journal.journal_title,'publicationYear',v_year,
        'sjrYearUsed',v_sjr_year,'quartile',v_quartile,'currentFallback',v_fallback,'scopusIndexed',v_journal.scopus_indexed,
        'reason',case when v_quartile is null then 'No verified SJR edition is available.' when v_fallback then 'Approved Current fallback.' else 'Verified publication-year SJR.' end,
        'enrichedAt',now())) where id=v_record.id;
    v_matched:=v_matched+1;
  end loop;
  return jsonb_build_object('scholarId',p_scholar_id,'matched',v_matched,'unmatched',v_unmatched,'completedAt',now());
end; $$;

create or replace function public.diagnose_owner_scholar_publication_quality(p_scholar_id uuid)
returns table(publication_record_id uuid,publication_title text,stored_source text,normalized_source text,matched_journal text,
  match_method text,publication_year integer,sjr_year_used integer,scopus_indexed boolean,quartile text,status text,reason text)
language sql security definer set search_path='' as $$
  select c.id,c.payload->>'title',coalesce(c.payload->>'journal',c.payload->>'sourceTitle'),
    private.normalize_journal_quality_title(coalesce(c.payload->>'journal',c.payload->>'sourceTitle')),
    r.journal_title,m.match_method,case when c.payload->>'year' ~ '^\d{4}$' then (c.payload->>'year')::integer end,
    m.sjr_year_used,m.scopus_indexed,m.quartile,
    coalesce(m.status,case when coalesce(c.payload->>'journal',c.payload->>'sourceTitle','')='' then 'NO JOURNAL SOURCE' else 'NO REGISTRY MATCH' end),
    coalesce(m.reason,'No verified server-canonical journal relationship exists.')
  from public.scholar_content_records c
  left join public.publication_journal_quality_matches m on m.publication_record_id=c.id
  left join public.canonical_journal_quality_registry r on r.id=m.journal_id
  where c.scholar_id=p_scholar_id and c.content_type='publication'
    and exists(select 1 from public.profiles p where p.auth_user_id=auth.uid() and p.status='active' and p.account_role='platform_owner')
  order by c.created_at,c.id;
$$;

revoke all on function public.import_owner_journal_quality_registry(jsonb) from public,anon;
revoke all on function public.backfill_owner_scholar_publication_quality(uuid) from public,anon;
revoke all on function public.diagnose_owner_scholar_publication_quality(uuid) from public,anon;
grant execute on function public.import_owner_journal_quality_registry(jsonb) to authenticated;
grant execute on function public.backfill_owner_scholar_publication_quality(uuid) to authenticated;
grant execute on function public.diagnose_owner_scholar_publication_quality(uuid) to authenticated;
