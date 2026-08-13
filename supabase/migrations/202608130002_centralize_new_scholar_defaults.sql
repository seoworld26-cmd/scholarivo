-- Centralized, server-authoritative defaults for scholars who complete onboarding.
-- Forward-only: no existing preference, identity, metric, publication, or sync history is reset.

insert into public.platform_settings(key, value_json, public_readable)
values ('new_scholar_defaults', jsonb_build_object(
  'publicProfileEnabled', true,
  'networkVisible', true,
  'allowPublicSearch', true,
  'allowSearchEngineIndexing', false,
  'visibilitySettings', '{
    "fieldAudience":{
      "profilePhoto":"public","designation":"public","biography":"public",
      "institution":"public","country":"public","researchInterests":"public",
      "hIndex":"public","i10Index":"public","citations":"public",
      "scopus":"public","orcid":"public","googleScholar":"public",
      "email":"network","whatsapp":"private","cvDownload":"network"
    },
    "pageAudience":{
      "home":"public","profile":"public","metrics":"public","publications":"public",
      "projects":"public","awards":"public","experience":"public","teaching":"public",
      "gallery":"public","blog":"public","timeline":"public","network":"network","contact":"network"
    }
  }'::jsonb
), false)
on conflict (key) do nothing;

create table if not exists public.scholar_provisioning_state (
  scholar_id uuid primary key references public.profiles(id) on delete cascade,
  policy_key text not null default 'new_scholar_defaults',
  policy_snapshot jsonb not null check (jsonb_typeof(policy_snapshot) = 'object'),
  activation_applied_at timestamptz,
  last_reconciled_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.scholar_provisioning_state enable row level security;
revoke all on public.scholar_provisioning_state from public, anon, authenticated;

create policy scholar_provisioning_state_owner_read on public.scholar_provisioning_state
  for select to authenticated using (
    scholar_id = private.current_scholar_id() or private.is_platform_owner_role()
  );
grant select on public.scholar_provisioning_state to authenticated;

create or replace function private.new_scholar_default_policy()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'publicProfileEnabled', coalesce((ps.value_json->>'publicProfileEnabled')::boolean, true),
    'networkVisible', coalesce((ps.value_json->>'networkVisible')::boolean, true),
    'allowPublicSearch', coalesce((ps.value_json->>'allowPublicSearch')::boolean, true),
    'allowSearchEngineIndexing', coalesce((ps.value_json->>'allowSearchEngineIndexing')::boolean, false),
    'visibilitySettings', coalesce(ps.value_json->'visibilitySettings', '{}'::jsonb)
  ) from public.platform_settings ps where ps.key = 'new_scholar_defaults'
$$;
revoke all on function private.new_scholar_default_policy() from public, anon, authenticated;

create or replace function private.initialize_scholar_defaults(
  p_scholar_id uuid,
  p_activate boolean default false,
  p_override boolean default false
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_profile public.profiles%rowtype;
  v_policy jsonb := private.new_scholar_default_policy();
  v_visibility jsonb;
  v_previously_activated boolean := false;
begin
  select * into v_profile from public.profiles where id = p_scholar_id for update;
  if not found then raise exception 'scholar_not_found'; end if;
  v_visibility := coalesce(v_policy->'visibilitySettings', '{}'::jsonb);
  select activation_applied_at is not null into v_previously_activated
  from public.scholar_provisioning_state where scholar_id = p_scholar_id;

  insert into public.scholar_public_identity(
    scholar_id, public_slug, public_enabled, network_visible,
    allow_public_search, allow_search_engine_indexing, updated_at
  ) values (
    p_scholar_id, private.suggest_initial_scholar_slug(v_profile.display_name, p_scholar_id),
    case when p_activate then (v_policy->>'publicProfileEnabled')::boolean else false end,
    case when p_activate then (v_policy->>'networkVisible')::boolean and (v_policy->>'publicProfileEnabled')::boolean else false end,
    case when p_activate then (v_policy->>'allowPublicSearch')::boolean and (v_policy->>'publicProfileEnabled')::boolean else false end,
    case when p_activate then (v_policy->>'allowSearchEngineIndexing')::boolean and (v_policy->>'publicProfileEnabled')::boolean else false end, now()
  ) on conflict (scholar_id) do update set
    public_enabled = case when p_activate and (p_override or not coalesce(v_previously_activated,false))
      then (v_policy->>'publicProfileEnabled')::boolean else public.scholar_public_identity.public_enabled end,
    network_visible = case when p_activate and (p_override or not coalesce(v_previously_activated,false))
      then (v_policy->>'networkVisible')::boolean and (v_policy->>'publicProfileEnabled')::boolean else public.scholar_public_identity.network_visible end,
    allow_public_search = case when p_activate and (p_override or not coalesce(v_previously_activated,false))
      then (v_policy->>'allowPublicSearch')::boolean and (v_policy->>'publicProfileEnabled')::boolean else public.scholar_public_identity.allow_public_search end,
    allow_search_engine_indexing = case when p_activate and (p_override or not coalesce(v_previously_activated,false))
      then (v_policy->>'allowSearchEngineIndexing')::boolean and (v_policy->>'publicProfileEnabled')::boolean else public.scholar_public_identity.allow_search_engine_indexing end,
    updated_at = case when p_activate and (p_override or not coalesce(v_previously_activated,false))
      then now() else public.scholar_public_identity.updated_at end;

  insert into public.scholar_visibility_settings(scholar_id, settings_json, updated_at)
  values (p_scholar_id, v_visibility, now())
  on conflict (scholar_id) do update set
    settings_json = case
      when p_override then excluded.settings_json
      when p_activate and not coalesce(v_previously_activated,false) then excluded.settings_json || jsonb_build_object(
        'profileResearchInterests', coalesce(public.scholar_visibility_settings.settings_json->'profileResearchInterests','[]'::jsonb))
      else excluded.settings_json || public.scholar_visibility_settings.settings_json end,
    updated_at = now();

  insert into public.scholar_network_settings(scholar_id) values (p_scholar_id)
  on conflict (scholar_id) do nothing;
  insert into public.scholar_metric_summaries(scholar_id, updated_at) values (p_scholar_id, now())
  on conflict (scholar_id) do nothing;

  insert into public.scholar_provisioning_state(
    scholar_id, policy_key, policy_snapshot, activation_applied_at, last_reconciled_at
  ) values (
    p_scholar_id, 'new_scholar_defaults', v_policy, case when p_activate then now() end, now()
  ) on conflict (scholar_id) do update set
    policy_snapshot = case when p_activate and (p_override or public.scholar_provisioning_state.activation_applied_at is null)
      then excluded.policy_snapshot else public.scholar_provisioning_state.policy_snapshot end,
    activation_applied_at = case when p_activate
      then coalesce(public.scholar_provisioning_state.activation_applied_at, now())
      else public.scholar_provisioning_state.activation_applied_at end,
    last_reconciled_at = now();

  return jsonb_build_object('scholarId', p_scholar_id, 'activated', p_activate,
    'policy', v_policy, 'reconciledAt', now());
end; $$;
revoke all on function private.initialize_scholar_defaults(uuid,boolean,boolean) from public, anon, authenticated;

-- Auth creation only reserves the profile/slug and missing child rows. It never exposes an incomplete scholar.
create or replace function public.handle_new_auth_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_profile_id uuid; v_requested_name text := nullif(trim(coalesce(
  new.raw_user_meta_data->>'display_name', new.raw_user_meta_data->>'full_name')), '');
begin
  insert into public.profiles(auth_user_id,display_name,status,onboarding_status,email_verified_at)
  values(new.id,coalesce(v_requested_name,'Scholar'),'pending','not_started',new.email_confirmed_at)
  on conflict(auth_user_id) do update set
    display_name=case when v_requested_name is not null and public.profiles.display_name in ('','Scholar')
      then v_requested_name else public.profiles.display_name end,
    email_verified_at=excluded.email_verified_at,updated_at=now()
  returning id into v_profile_id;
  perform private.initialize_scholar_defaults(v_profile_id,false,false);
  return new;
end; $$;
revoke execute on function public.handle_new_auth_user() from public, anon, authenticated;

-- Onboarding is the single activation boundary for invited, signed-up, and returning Auth users.
create or replace function public.complete_own_onboarding_after_verified_identity()
returns void language plpgsql security definer set search_path = '' as $$
declare v_scholar uuid := private.current_scholar_id();
begin
  if v_scholar is null then raise exception 'scholar_profile_required'; end if;
  if not exists(select 1 from public.profiles p where p.id=v_scholar
    and p.auth_user_id=(select auth.uid()) and p.onboarding_status <> 'completed'
    and nullif(trim(p.google_scholar_profile_url),'') is not null
    and nullif(trim(p.google_scholar_user_id),'') is not null)
  then raise exception 'google_scholar_profile_required'; end if;
  if not private.propagate_confirmed_onboarding_profile(v_scholar)
  then raise exception 'verified_orcid_and_confirmed_profile_required'; end if;
  perform private.initialize_scholar_defaults(v_scholar,true,false);
  update public.profiles set onboarding_status='completed',onboarding_step=3,
    onboarding_completed_at=coalesce(onboarding_completed_at,now()),
    status=case when status='pending' then 'active' else status end,updated_at=now()
  where id=v_scholar and auth_user_id=(select auth.uid()) and onboarding_status <> 'completed';
  if not found then raise exception 'onboarding_profile_not_owned'; end if;
end; $$;
revoke all on function public.complete_own_onboarding_after_verified_identity() from public, anon;
grant execute on function public.complete_own_onboarding_after_verified_identity() to authenticated;

create or replace function public.get_owner_new_scholar_defaults()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_policy jsonb; v_missing integer;
begin
  if not private.is_platform_owner_role() then raise exception 'owner_authorization_required'; end if;
  v_policy := private.new_scholar_default_policy();
  select count(*) into v_missing from public.profiles p where
    not exists(select 1 from public.scholar_public_identity i where i.scholar_id=p.id)
    or not exists(select 1 from public.scholar_visibility_settings v where v.scholar_id=p.id)
    or not exists(select 1 from public.scholar_network_settings n where n.scholar_id=p.id)
    or not exists(select 1 from public.scholar_metric_summaries m where m.scholar_id=p.id);
  return v_policy || jsonb_build_object('identityRequirements',jsonb_build_object(
    'orcid','required','googleScholar','required','scopus','optional'),
    'missingInitializationCount',v_missing);
end; $$;

create or replace function public.save_owner_new_scholar_defaults(
  p_public_profile boolean,p_network_visible boolean,p_public_search boolean,p_search_engine_indexing boolean
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := private.current_scholar_id(); v_existing jsonb; v_value jsonb;
begin
  if not private.is_platform_owner_role() or v_actor is null then raise exception 'owner_authorization_required'; end if;
  select value_json into v_existing from public.platform_settings where key='new_scholar_defaults';
  v_value := coalesce(v_existing,'{}'::jsonb) || jsonb_build_object(
    'publicProfileEnabled',coalesce(p_public_profile,true),'networkVisible',coalesce(p_network_visible,true),
    'allowPublicSearch',coalesce(p_public_search,true),'allowSearchEngineIndexing',coalesce(p_search_engine_indexing,false));
  insert into public.platform_settings(key,value_json,public_readable,updated_by,updated_at)
  values('new_scholar_defaults',v_value,false,v_actor,now()) on conflict(key) do update set
    value_json=excluded.value_json,public_readable=false,updated_by=excluded.updated_by,updated_at=excluded.updated_at;
  insert into public.scholar_audit_log(actor_user_id,actor_scholar_id,action,target_table,target_id,metadata)
  values((select auth.uid()),v_actor,'new_scholar_defaults_updated','platform_settings','new_scholar_defaults',v_value);
  return v_value;
end; $$;

create or replace function public.apply_owner_new_scholar_defaults_to_existing(p_override boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := private.current_scholar_id(); v_profile record; v_count integer:=0;
begin
  if not private.is_platform_owner_role() or v_actor is null then raise exception 'owner_authorization_required'; end if;
  if coalesce(p_override,false) then raise exception 'explicit_override_confirmation_required'; end if;
  for v_profile in select p.id from public.profiles p where
    not exists(select 1 from public.scholar_public_identity i where i.scholar_id=p.id)
    or not exists(select 1 from public.scholar_visibility_settings v where v.scholar_id=p.id)
    or not exists(select 1 from public.scholar_network_settings n where n.scholar_id=p.id)
    or not exists(select 1 from public.scholar_metric_summaries m where m.scholar_id=p.id)
  loop perform private.initialize_scholar_defaults(v_profile.id,false,false); v_count:=v_count+1; end loop;
  insert into public.scholar_audit_log(actor_user_id,actor_scholar_id,action,target_table,target_id,metadata)
  values((select auth.uid()),v_actor,'new_scholar_defaults_backfill','profiles','missing-initialization',
    jsonb_build_object('mode','fill_missing','scholarsAffected',v_count));
  return jsonb_build_object('mode','fill_missing','scholarsAffected',v_count,'completedAt',now());
end; $$;

revoke all on function public.get_owner_new_scholar_defaults() from public,anon;
revoke all on function public.save_owner_new_scholar_defaults(boolean,boolean,boolean,boolean) from public,anon;
revoke all on function public.apply_owner_new_scholar_defaults_to_existing(boolean) from public,anon;
grant execute on function public.get_owner_new_scholar_defaults() to authenticated;
grant execute on function public.save_owner_new_scholar_defaults(boolean,boolean,boolean,boolean) to authenticated;
grant execute on function public.apply_owner_new_scholar_defaults_to_existing(boolean) to authenticated;

-- Publication type is deterministic and shared by automatic enrichment and historic backfill.
create or replace function private.normalize_journal_quality_title(p_value text)
returns text language plpgsql immutable set search_path = '' as $$
declare v_value text:=replace(coalesce(p_value,''),'&',' and '); v_acronym text; v_base text; v_initials text;
begin
  v_acronym:=(regexp_match(v_value,'\(([[:alnum:]]{2,10})\)\s*$'))[1];
  if v_acronym is not null then
    v_base:=regexp_replace(v_value,'\s*\([[:alnum:]]{2,10}\)\s*$','','g');
    select string_agg(left(word,1),'') into v_initials from regexp_split_to_table(lower(v_base),'[^[:alnum:]]+') word
      where word<>'' and word not in ('a','an','and','for','in','of','on','the','to');
    if lower(coalesce(v_initials,''))=lower(v_acronym) then v_value:=v_base; end if;
  end if;
  return trim(regexp_replace(lower(v_value),'[^[:alnum:]]+',' ','g'));
end; $$;

create or replace function private.normalize_canonical_publication_type(p_value text)
returns text language sql immutable set search_path = '' as $$
  select case
    when lower(trim(coalesce(p_value,''))) ~ '(book chapter|chapter)' then 'Book Chapter'
    when lower(trim(coalesce(p_value,''))) ~ '(conference|proceedings)' then 'Conference Paper'
    when lower(trim(coalesce(p_value,''))) ~ '(article|journal|review)' then 'Journal Article'
    when lower(trim(coalesce(p_value,''))) like '%book%' then 'Book'
    when lower(trim(coalesce(p_value,''))) ~ '(thesis|dissertation)' then 'Thesis'
    when lower(trim(coalesce(p_value,''))) like '%patent%' then 'Patent'
    when lower(trim(coalesce(p_value,''))) like '%report%' then 'Report'
    when lower(trim(coalesce(p_value,''))) like '%preprint%' then 'Preprint'
    else 'Other' end;
$$;
revoke all on function private.normalize_canonical_publication_type(text) from public,anon,authenticated;

-- One canonical per-record quality resolver, reused automatically by every publication source.
create or replace function private.enrich_canonical_publication_quality(p_record_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_record record; v_source text; v_normalized text; v_year integer; v_ids text[];
  v_journal record; v_candidate_id text; v_candidates integer:=0; v_method text; v_sjr jsonb; v_fallback boolean:=false;
  v_quartile text; v_sjr_year integer; v_status text; v_reason text; v_type text; v_raw_type text;
begin
  select c.* into v_record from public.scholar_content_records c where c.id=p_record_id and c.content_type='publication';
  if not found then return; end if;
  v_source:=coalesce(nullif(v_record.payload->>'journal',''),v_record.payload->>'sourceTitle','');
  v_normalized:=private.normalize_journal_quality_title(v_source);
  v_raw_type:=coalesce(nullif(v_record.payload->>'publicationType',''),nullif(v_record.payload->>'documentType',''),nullif(v_record.payload->>'type',''));
  v_type:=private.normalize_canonical_publication_type(v_raw_type);
  if v_raw_type is not null and v_type not in ('Journal Article','Other') then
    delete from public.publication_journal_quality_matches where publication_record_id=p_record_id;
    update public.scholar_content_records set payload=(payload-'journalQuality'-'canonicalJournalId') || jsonb_build_object(
      'type',v_type,'publicationType',v_type,'documentType',v_type,'journalMatchStatus','not_applicable',
      'journalQuality',jsonb_build_object('status','NOT APPLICABLE','quartile',null,'currentFallback',false,
      'reason','Quartile enrichment applies only to journal articles.')) where id=p_record_id;
    return;
  end if;
  v_year:=case when coalesce(v_record.payload->>'year','') ~ '^\d{4}$' then (v_record.payload->>'year')::integer end;
  v_ids:=array_remove(array[private.normalize_journal_quality_identifier(v_record.payload->>'issn'),
    private.normalize_journal_quality_identifier(v_record.payload->>'eissn'),
    private.normalize_journal_quality_identifier(v_record.payload->>'printIssn'),
    private.normalize_journal_quality_identifier(v_record.payload->>'onlineIssn')],'');
  if coalesce(v_record.payload->>'canonicalJournalId','')<>'' then
    select * into v_journal from public.canonical_journal_quality_registry where id=v_record.payload->>'canonicalJournalId';
    if found then v_method:='canonical_identifier'; end if;
  end if;
  if v_method is null and cardinality(v_ids)>0 then
    select count(*),min(id) into v_candidates,v_candidate_id from public.canonical_journal_quality_registry where identifiers && v_ids;
    if v_candidates=1 then select * into v_journal from public.canonical_journal_quality_registry where id=v_candidate_id; v_method:='exact_issn'; end if;
  end if;
  if v_method is null and v_normalized<>'' then
    select count(*),min(id) into v_candidates,v_candidate_id from public.canonical_journal_quality_registry where normalized_title=v_normalized;
    if v_candidates=1 then select * into v_journal from public.canonical_journal_quality_registry where id=v_candidate_id; v_method:='normalized_exact_title'; end if;
  end if;
  if v_method is null and v_normalized<>'' then
    select count(*),min(id) into v_candidates,v_candidate_id from public.canonical_journal_quality_registry where v_normalized=any(normalized_aliases);
    if v_candidates=1 then select * into v_journal from public.canonical_journal_quality_registry where id=v_candidate_id; v_method:='approved_alias'; end if;
  end if;
  if v_method is null then
    delete from public.publication_journal_quality_matches where publication_record_id=p_record_id;
    update public.scholar_content_records set payload=(payload-'journalQuality'-'canonicalJournalId') || jsonb_build_object(
      'journalMatchStatus','unresolved','journalQuality',jsonb_build_object('status','NO REGISTRY MATCH',
      'quartile',null,'currentFallback',false,'reason','No verified server-canonical journal relationship exists.'))
    where id=p_record_id; return;
  end if;
  select value into v_sjr from jsonb_array_elements(v_journal.classifications) where value->>'sourceType'='sjr'
    and value->>'verificationStatus' in ('verified','owner_verified') and (value->>'editionYear')::integer=v_year limit 1;
  if v_sjr is null then select value into v_sjr from jsonb_array_elements(v_journal.classifications)
    where value->>'sourceType'='sjr' and value->>'verificationStatus' in ('verified','owner_verified')
    order by coalesce((value->>'isCurrentEdition')::boolean,false) desc,(value->>'editionYear')::integer desc limit 1;
    v_fallback:=v_sjr is not null; end if;
  v_quartile:=case when upper(v_sjr->>'quartile') in ('Q1','Q2','Q3','Q4') then upper(v_sjr->>'quartile') end;
  v_sjr_year:=case when coalesce(v_sjr->>'editionYear','') ~ '^\d{4}$' then (v_sjr->>'editionYear')::integer end;
  v_status:=case when v_quartile is null then 'MATCHED BUT YEAR NOT AVAILABLE' when v_fallback then 'MATCHED CURRENT FALLBACK' else 'ENRICHED' end;
  v_reason:=case when v_quartile is null then 'No verified SJR edition is available.' when v_fallback then 'Publication-year edition unavailable; approved Current fallback used.' else 'Verified publication-year SJR edition used.' end;
  insert into public.publication_journal_quality_matches(scholar_id,publication_record_id,journal_id,match_method,
    publication_year,sjr_year_used,quartile,current_fallback,scopus_indexed,status,reason,updated_at)
  values(v_record.scholar_id,p_record_id,v_journal.id,v_method,v_year,v_sjr_year,v_quartile,v_fallback,v_journal.scopus_indexed,v_status,v_reason,now())
  on conflict(publication_record_id) do update set journal_id=excluded.journal_id,match_method=excluded.match_method,
    publication_year=excluded.publication_year,sjr_year_used=excluded.sjr_year_used,quartile=excluded.quartile,
    current_fallback=excluded.current_fallback,scopus_indexed=excluded.scopus_indexed,status=excluded.status,reason=excluded.reason,updated_at=now();
  update public.scholar_content_records set payload=payload || jsonb_build_object('canonicalJournalId',v_journal.id,
    'type','Journal Article','publicationType','Journal Article','documentType','Journal Article',
    'journalMatchStatus','verified','journalQuality',jsonb_build_object('status',v_status,'matchMethod',v_method,
    'matchedJournal',v_journal.journal_title,'publicationYear',v_year,'sjrYearUsed',v_sjr_year,'quartile',v_quartile,
    'currentFallback',v_fallback,'scopusIndexed',v_journal.scopus_indexed,'reason',v_reason,'enrichedAt',now())) where id=p_record_id;
end; $$;
revoke all on function private.enrich_canonical_publication_quality(uuid) from public,anon,authenticated;

create or replace function private.queue_canonical_publication_quality()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if pg_trigger_depth() > 1 then return new; end if;
  perform private.enrich_canonical_publication_quality(new.id);
  return new;
end; $$;
revoke all on function private.queue_canonical_publication_quality() from public,anon,authenticated;
drop trigger if exists enrich_canonical_publication_quality on public.scholar_content_records;
create trigger enrich_canonical_publication_quality after insert or update of payload on public.scholar_content_records
for each row when (new.content_type='publication') execute function private.queue_canonical_publication_quality();

notify pgrst, 'reload schema';
