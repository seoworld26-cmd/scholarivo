-- Scholarivo Phase 3.5: additive multi-user, Network, migration, and storage foundation.
-- Apply through the Supabase migration workflow. No production data is deleted.

create extension if not exists pgcrypto;
create extension if not exists citext with schema extensions;
create schema if not exists private;

do $$ begin
  create type public.scholar_account_role as enum ('scholar', 'platform_owner', 'platform_admin');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.scholar_status as enum ('pending', 'active', 'suspended', 'deactivated', 'deleted');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.scholar_onboarding_status as enum ('not_started', 'in_progress', 'completed');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.scholar_visibility as enum ('public', 'network', 'private');
exception when duplicate_object then null; end $$;

create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null unique references auth.users(id) on delete cascade,
  account_role public.scholar_account_role not null default 'scholar',
  display_name text not null check (char_length(trim(display_name)) between 1 and 120),
  first_name text,
  last_name text,
  profile_photo_url text,
  designation text,
  affiliation text,
  country text,
  biography text,
  status public.scholar_status not null default 'pending',
  onboarding_status public.scholar_onboarding_status not null default 'not_started',
  email_verified_at timestamptz,
  is_test_account boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.scholar_public_identity (
  scholar_id uuid primary key references public.profiles(id) on delete cascade,
  public_slug extensions.citext not null unique,
  public_enabled boolean not null default false,
  network_visible boolean not null default false,
  allow_public_search boolean not null default false,
  allow_search_engine_indexing boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint scholar_public_slug_format check (
    public_slug::text ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'
    and length(public_slug::text) between 3 and 80
    and lower(public_slug::text) not in (
      'admin','api','auth','awards','blog','contact','dataset','datasets','diagnostics',
      'experience','gallery','login','metrics','network','owner','pricing','profile',
      'projects','publications','research','research-intelligence','settings','signup',
      'sris','teaching','timeline'
    )
  )
);

create table if not exists public.scholar_slug_history (
  id uuid primary key default gen_random_uuid(),
  scholar_id uuid not null references public.profiles(id) on delete cascade,
  old_slug extensions.citext not null unique,
  replaced_at timestamptz not null default now()
);

create table if not exists public.scholar_visibility_settings (
  scholar_id uuid primary key references public.profiles(id) on delete cascade,
  settings_json jsonb not null default '{}'::jsonb,
  version integer not null default 1 check (version > 0),
  updated_at timestamptz not null default now(),
  constraint visibility_settings_object check (jsonb_typeof(settings_json) = 'object')
);

create table if not exists public.scholar_network_settings (
  scholar_id uuid primary key references public.profiles(id) on delete cascade,
  allow_research_discovery boolean not null default true,
  allow_institution_discovery boolean not null default true,
  allow_collaboration_discovery boolean not null default false,
  allow_recommendation_matching boolean not null default true,
  primary_research_field text,
  secondary_research_fields text[] not null default '{}',
  research_interests text[] not null default '{}',
  methods text[] not null default '{}',
  industries text[] not null default '{}',
  collaboration_enabled boolean not null default false,
  collaboration_interests text[] not null default '{}',
  collaboration_summary text,
  collaboration_visibility public.scholar_visibility not null default 'network',
  card_configuration jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint network_card_configuration_object check (jsonb_typeof(card_configuration) = 'object')
);

create table if not exists public.scholar_metric_summaries (
  scholar_id uuid primary key references public.profiles(id) on delete cascade,
  h_index integer check (h_index is null or h_index >= 0),
  i10_index integer check (i10_index is null or i10_index >= 0),
  citation_count bigint check (citation_count is null or citation_count >= 0),
  publication_count integer check (publication_count is null or publication_count >= 0),
  has_scopus_profile boolean not null default false,
  has_orcid_profile boolean not null default false,
  metric_visibility public.scholar_visibility not null default 'public',
  updated_at timestamptz not null default now()
);

create table if not exists public.scholar_content_records (
  id uuid primary key default gen_random_uuid(),
  scholar_id uuid not null references public.profiles(id) on delete cascade,
  content_type text not null check (content_type in ('publication','project','metric','profile_asset_reference')),
  source_record_id text not null,
  visibility public.scholar_visibility not null default 'private',
  publication_status text not null default 'draft' check (publication_status in ('draft','published','archived')),
  payload jsonb not null,
  source_checksum text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (scholar_id, content_type, source_record_id),
  constraint scholar_content_payload_object check (jsonb_typeof(payload) = 'object')
);

create table if not exists public.saved_scholars (
  id uuid primary key default gen_random_uuid(),
  owner_scholar_id uuid not null references public.profiles(id) on delete cascade,
  target_scholar_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (owner_scholar_id, target_scholar_id),
  constraint saved_scholar_not_self check (owner_scholar_id <> target_scholar_id)
);

create table if not exists public.recently_viewed_scholars (
  id uuid primary key default gen_random_uuid(),
  owner_scholar_id uuid not null references public.profiles(id) on delete cascade,
  target_scholar_id uuid not null references public.profiles(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  unique (owner_scholar_id, target_scholar_id),
  constraint recently_viewed_not_self check (owner_scholar_id <> target_scholar_id)
);

create table if not exists public.platform_settings (
  key text primary key,
  value_json jsonb not null,
  public_readable boolean not null default false,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists public.browser_migration_runs (
  id uuid primary key default gen_random_uuid(),
  scholar_id uuid not null references public.profiles(id) on delete cascade,
  migration_version integer not null,
  source_checksum text not null,
  status text not null check (status in ('started','completed','failed')),
  inventory_json jsonb not null default '[]'::jsonb,
  conflict_json jsonb not null default '[]'::jsonb,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (scholar_id, migration_version, source_checksum)
);

create table if not exists public.scholar_audit_log (
  id bigint generated always as identity primary key,
  actor_user_id uuid,
  actor_scholar_id uuid references public.profiles(id) on delete set null,
  action text not null,
  target_table text not null,
  target_id text,
  metadata jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now()
);

insert into public.platform_settings(key, value_json, public_readable)
values (
  'scholar_network',
  '{"networkEnabled":true,"publicScholarSearchEnabled":true,"savedScholarsEnabled":true,"followingEnabled":false,"recommendationsEnabled":true,"collaborationDiscoveryEnabled":true,"profileReportingEnabled":false,"resultsPerPage":12}'::jsonb,
  true
)
on conflict (key) do nothing;

create or replace function private.current_scholar_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.id from public.profiles p where p.auth_user_id = (select auth.uid()) limit 1
$$;

create or replace function private.is_platform_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.auth_user_id = (select auth.uid())
      and p.status = 'active'
      and p.account_role in ('platform_owner','platform_admin')
  )
$$;

create or replace function private.is_active_network_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.auth_user_id = (select auth.uid())
      and p.status = 'active'
      and p.onboarding_status = 'completed'
      and p.email_verified_at is not null
  ) and coalesce((
    select (ps.value_json->>'networkEnabled')::boolean
    from public.platform_settings ps where ps.key = 'scholar_network'
  ), false)
$$;

revoke all on function private.current_scholar_id() from public, anon;
revoke all on function private.is_platform_owner() from public, anon;
revoke all on function private.is_active_network_member() from public, anon;
grant execute on function private.current_scholar_id() to authenticated;
grant execute on function private.is_platform_owner() to authenticated;
grant execute on function private.is_active_network_member() to authenticated;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile_id uuid;
begin
  insert into public.profiles(
    auth_user_id, display_name, status, onboarding_status, email_verified_at
  ) values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data->>'display_name'), ''), split_part(new.email, '@', 1)),
    'pending',
    'not_started',
    new.email_confirmed_at
  ) on conflict (auth_user_id) do update
    set email_verified_at = excluded.email_verified_at,
        updated_at = now()
  returning id into v_profile_id;
  insert into public.scholar_visibility_settings(scholar_id, settings_json)
  values (
    v_profile_id,
    '{
      "fieldAudience":{
        "profilePhoto":"public","designation":"public","biography":"public",
        "institution":"public","country":"public","researchInterests":"public",
        "hIndex":"public","i10Index":"public","citations":"public",
        "scopus":"public","orcid":"public"
      },
      "pageAudience":{"publications":"public"}
    }'::jsonb
  ) on conflict (scholar_id) do nothing;
  insert into public.scholar_network_settings(scholar_id)
  values (v_profile_id)
  on conflict (scholar_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert or update of email_confirmed_at on auth.users
  for each row execute procedure public.handle_new_auth_user();
revoke execute on function public.handle_new_auth_user() from public, anon, authenticated;

create or replace function public.preserve_scholar_slug_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.public_slug is distinct from new.public_slug then
    insert into public.scholar_slug_history(scholar_id, old_slug)
    values (old.scholar_id, old.public_slug)
    on conflict (old_slug) do nothing;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists preserve_scholar_slug_history on public.scholar_public_identity;
create trigger preserve_scholar_slug_history
  before update of public_slug on public.scholar_public_identity
  for each row execute procedure public.preserve_scholar_slug_history();
revoke execute on function public.preserve_scholar_slug_history() from public, anon, authenticated;

create or replace function public.prevent_scholar_slug_reuse()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.scholar_slug_history h
    where h.old_slug = new.public_slug
  ) then
    raise exception 'public_slug_reserved_by_history' using errcode = '23505';
  end if;
  return new;
end;
$$;

drop trigger if exists prevent_scholar_slug_reuse on public.scholar_public_identity;
create trigger prevent_scholar_slug_reuse
  before insert or update of public_slug on public.scholar_public_identity
  for each row execute procedure public.prevent_scholar_slug_reuse();
revoke execute on function public.prevent_scholar_slug_reuse() from public, anon, authenticated;

create or replace function public.get_public_platform_settings()
returns table(key text, value_json jsonb, updated_at timestamptz)
language sql
stable
security invoker
set search_path = ''
as $$
  select ps.key, ps.value_json, ps.updated_at
  from public.platform_settings ps
  where ps.public_readable
$$;
grant execute on function public.get_public_platform_settings() to anon, authenticated;

create or replace function public.is_public_slug_available(p_slug text, p_for_scholar uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    p_for_scholar = private.current_scholar_id()
    and lower(trim(p_slug)) ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'
    and length(lower(trim(p_slug))) between 3 and 80
    and lower(trim(p_slug)) not in (
      'admin','api','auth','awards','blog','contact','dataset','datasets','diagnostics',
      'experience','gallery','login','metrics','network','owner','pricing','profile',
      'projects','publications','research','research-intelligence','settings','signup',
      'sris','teaching','timeline'
    )
    and not exists (
      select 1 from public.scholar_public_identity i
      where i.public_slug = lower(trim(p_slug))::extensions.citext
        and i.scholar_id <> p_for_scholar
    )
    and not exists (
      select 1 from public.scholar_slug_history h
      where h.old_slug = lower(trim(p_slug))::extensions.citext
    )
$$;
revoke all on function public.is_public_slug_available(text,uuid) from public, anon;
grant execute on function public.is_public_slug_available(text,uuid) to authenticated;

create or replace function public.resolve_public_scholar(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'scholarId', p.id,
    'publicSlug', i.public_slug,
    'displayName', p.display_name,
    'updatedAt', greatest(p.updated_at, i.updated_at)
  )
  from public.profiles p
  join public.scholar_public_identity i on i.scholar_id = p.id
  where i.public_slug = lower(trim(p_slug))::extensions.citext
    and p.status = 'active'
    and i.public_enabled
  limit 1
$$;
revoke all on function public.resolve_public_scholar(text) from public;
grant execute on function public.resolve_public_scholar(text) to anon, authenticated;

create or replace function private.can_view_visibility(p_visibility text, p_audience text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case lower(coalesce(p_visibility, 'private'))
    when 'public' then true
    when 'network' then p_audience in ('network','owner')
    when 'private' then p_audience = 'owner'
    else false
  end
$$;
revoke all on function private.can_view_visibility(text,text) from public, anon;
grant execute on function private.can_view_visibility(text,text) to authenticated;

create or replace function private.safe_filter_boolean(p_value text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case lower(trim(coalesce(p_value, '')))
    when 'true' then true
    when 'false' then false
    when '1' then true
    when '0' then false
    else null
  end
$$;

create or replace function private.safe_filter_integer(p_value text)
returns integer
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_value is null or trim(p_value) = '' then return null; end if;
  if trim(p_value) !~ '^[0-9]{1,9}$' then return null; end if;
  return trim(p_value)::integer;
exception
  when numeric_value_out_of_range then return null;
end;
$$;

revoke all on function private.safe_filter_boolean(text) from public, anon, authenticated;
revoke all on function private.safe_filter_integer(text) from public, anon, authenticated;

create or replace function public.resolve_scholar_bundle(p_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_target uuid;
  v_viewer uuid := private.current_scholar_id();
  v_audience text := 'public';
  v_visibility jsonb := '{}'::jsonb;
  v_result jsonb;
begin
  select p.id into v_target
  from public.profiles p
  join public.scholar_public_identity i on i.scholar_id = p.id
  where i.public_slug = lower(trim(p_slug))::extensions.citext
    and p.status = 'active' and i.public_enabled
  limit 1;
  if v_target is null then return null; end if;
  if v_viewer = v_target then v_audience := 'owner';
  elsif private.is_active_network_member() then v_audience := 'network'; end if;
  select coalesce(v.settings_json, '{}'::jsonb) into v_visibility
  from public.scholar_visibility_settings v where v.scholar_id = v_target;
  select jsonb_build_object(
    'audience', v_audience,
    'identity', jsonb_build_object(
      'id', p.id, 'publicSlug', i.public_slug, 'displayName', p.display_name,
      'status', p.status, 'publicEnabled', i.public_enabled,
      'networkVisible', i.network_visible, 'allowPublicSearch', i.allow_public_search,
      'allowSearchEngineIndexing', i.allow_search_engine_indexing,
      'createdAt', i.created_at, 'updatedAt', greatest(p.updated_at, i.updated_at)
    ),
    -- Raw owner settings are never returned to Public or Network audiences.
    'visibility', case when v_audience = 'owner' then v_visibility else '{}'::jsonb end,
    'profile', jsonb_strip_nulls(jsonb_build_object(
      'fullName', p.display_name,
      'profilePhotoUrl', case when private.can_view_visibility(v_visibility#>>'{fieldAudience,profilePhoto}', v_audience) then p.profile_photo_url end,
      'designation', case when private.can_view_visibility(v_visibility#>>'{fieldAudience,designation}', v_audience) then p.designation end,
      'affiliation', case when private.can_view_visibility(v_visibility#>>'{fieldAudience,institution}', v_audience) then p.affiliation end,
      'country', case when private.can_view_visibility(v_visibility#>>'{fieldAudience,country}', v_audience) then p.country end,
      'longBio', case when private.can_view_visibility(v_visibility#>>'{fieldAudience,biography}', v_audience) then p.biography end
    )),
    'networkProfile', case when v_audience in ('network','owner') then jsonb_build_object(
      'primaryResearchField', ns.primary_research_field,
      'secondaryResearchFields', case when ns.allow_research_discovery then ns.secondary_research_fields else '{}'::text[] end,
      'highlightedInterests', case when ns.allow_research_discovery then ns.research_interests else '{}'::text[] end,
      'methodologicalExpertise', case when ns.allow_research_discovery then ns.methods else '{}'::text[] end,
      'industryExpertise', case when ns.allow_research_discovery then ns.industries else '{}'::text[] end,
      'collaboration', case when ns.allow_collaboration_discovery
        and private.can_view_visibility(ns.collaboration_visibility::text, v_audience)
      then jsonb_build_object(
        'available', ns.collaboration_enabled, 'interests', ns.collaboration_interests,
        'summary', ns.collaboration_summary, 'visibility', ns.collaboration_visibility
      ) else '{}'::jsonb end
    ) else '{}'::jsonb end,
    'metrics', coalesce((
      select to_jsonb(ms) - 'scholar_id'
      from public.scholar_metric_summaries ms
      where ms.scholar_id = v_target
        and (ms.metric_visibility = 'public'
          or ms.metric_visibility = 'network' and v_audience in ('network','owner')
          or v_audience = 'owner')
    ), '{}'::jsonb),
    'content', coalesce((
      select jsonb_object_agg(grouped.content_type, grouped.rows)
      from (
        select c.content_type, jsonb_agg(c.payload order by c.created_at, c.id) as rows
        from public.scholar_content_records c
        where c.scholar_id = v_target
          and (v_audience = 'owner' or c.publication_status = 'published')
          and (
            c.visibility = 'public'
            or c.visibility = 'network' and v_audience in ('network','owner')
            or v_audience = 'owner'
          )
        group by c.content_type
      ) grouped
    ), '{}'::jsonb)
  ) into v_result
  from public.profiles p
  join public.scholar_public_identity i on i.scholar_id = p.id
  left join public.scholar_network_settings ns on ns.scholar_id = p.id
  where p.id = v_target;
  return v_result;
end;
$$;
revoke all on function public.resolve_scholar_bundle(text) from public;
grant execute on function public.resolve_scholar_bundle(text) to anon, authenticated;

create or replace function public.search_scholar_network(
  p_query text default '',
  p_filters jsonb default '{}'::jsonb,
  p_sort text default 'recommended',
  p_limit integer default 12,
  p_offset integer default 0
)
returns table (
  scholar_id uuid,
  public_slug text,
  display_name text,
  profile_photo_url text,
  designation text,
  affiliation text,
  country text,
  research_fields text[],
  research_interests text[],
  methods text[],
  industries text[],
  collaboration_interests text[],
  collaboration_available boolean,
  h_index integer,
  i10_index integer,
  citation_count bigint,
  publication_count integer,
  has_scopus_profile boolean,
  has_orcid_profile boolean,
  recommendation_score integer,
  recommendation_reasons text[],
  updated_at timestamptz,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_viewer uuid := private.current_scholar_id();
  v_query text := left(
    regexp_replace(lower(trim(coalesce(p_query, ''))), '[[:space:][:punct:]]+', ' ', 'g'),
    100
  );
  v_limit integer := greatest(1, least(coalesce(p_limit, 12), 24));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
begin
  if not private.is_active_network_member() then
    raise exception 'network_access_required' using errcode = '42501';
  end if;
  return query
  with viewer as (
    select
      ns.allow_recommendation_matching,
      array_remove(array_prepend(ns.primary_research_field, ns.secondary_research_fields), null) as research_fields,
      ns.research_interests,
      ns.methods
    from public.scholar_network_settings ns
    where ns.scholar_id = v_viewer
  ), eligible as (
    select
      p.id,
      i.public_slug::text as slug,
      p.display_name,
      case when private.can_view_visibility(vs.settings_json#>>'{fieldAudience,profilePhoto}', 'network') then p.profile_photo_url end,
      case when ns.allow_institution_discovery and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,designation}', 'network') then p.designation end as designation,
      case when ns.allow_institution_discovery and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,institution}', 'network') then p.affiliation end as affiliation,
      case when ns.allow_institution_discovery and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,country}', 'network') then p.country end as country,
      case when ns.allow_research_discovery and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,researchInterests}', 'network') then
        array_remove(array_prepend(ns.primary_research_field, ns.secondary_research_fields), null)
      else '{}'::text[] end as research_fields,
      case when ns.allow_research_discovery and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,researchInterests}', 'network') then ns.research_interests else '{}'::text[] end as interests,
      case when ns.allow_research_discovery and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,researchInterests}', 'network') then ns.methods else '{}'::text[] end as methods,
      case when ns.allow_research_discovery and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,researchInterests}', 'network') then ns.industries else '{}'::text[] end as industries,
      case when ns.allow_collaboration_discovery and ns.collaboration_visibility in ('public','network')
        then ns.collaboration_interests else '{}'::text[] end as collaboration_interests,
      ns.allow_collaboration_discovery and ns.collaboration_enabled
        and ns.collaboration_visibility in ('public','network') as collaboration_available,
      case when ms.metric_visibility in ('public','network') and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,hIndex}', 'network') then ms.h_index end as h_index,
      case when ms.metric_visibility in ('public','network') and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,i10Index}', 'network') then ms.i10_index end as i10_index,
      case when ms.metric_visibility in ('public','network') and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,citations}', 'network') then ms.citation_count end as citation_count,
      case when ms.metric_visibility in ('public','network') and private.can_view_visibility(vs.settings_json#>>'{pageAudience,publications}', 'network') then ms.publication_count end as publication_count,
      coalesce(ms.has_scopus_profile, false) and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,scopus}', 'network') as has_scopus_profile,
      coalesce(ms.has_orcid_profile, false) and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,orcid}', 'network') as has_orcid_profile,
      case when ns.allow_recommendation_matching and v.allow_recommendation_matching then
        cardinality(array(select lower(x) from unnest(ns.research_interests) x intersect select lower(x) from unnest(v.research_interests) x)) * 8
        + cardinality(array(select lower(x) from unnest(array_remove(array_prepend(ns.primary_research_field, ns.secondary_research_fields), null)) x intersect select lower(x) from unnest(v.research_fields) x)) * 7
        + cardinality(array(select lower(x) from unnest(ns.methods) x intersect select lower(x) from unnest(v.methods) x)) * 4
        + case when ns.collaboration_enabled and ns.allow_collaboration_discovery then 3 else 0 end
      else 0 end as recommendation_score,
      case when ns.allow_recommendation_matching and v.allow_recommendation_matching then array_remove(array[
        case when cardinality(array(select lower(x) from unnest(ns.research_interests) x intersect select lower(x) from unnest(v.research_interests) x)) > 0 then 'Shared research interests' end,
        case when cardinality(array(select lower(x) from unnest(array_remove(array_prepend(ns.primary_research_field, ns.secondary_research_fields), null)) x intersect select lower(x) from unnest(v.research_fields) x)) > 0 then 'Related research field' end,
        case when ns.collaboration_enabled and ns.allow_collaboration_discovery then 'Open to academic collaboration' end
      ], null) else '{}'::text[] end as recommendation_reasons,
      greatest(p.updated_at, i.updated_at, ns.updated_at, coalesce(ms.updated_at, p.updated_at)) as updated_at
    from public.profiles p
    join public.scholar_public_identity i on i.scholar_id = p.id
    join public.scholar_network_settings ns on ns.scholar_id = p.id
    left join public.scholar_visibility_settings vs on vs.scholar_id = p.id
    cross join viewer v
    left join public.scholar_metric_summaries ms on ms.scholar_id = p.id
    where p.status = 'active'
      and p.onboarding_status = 'completed'
      and p.email_verified_at is not null
      and i.public_enabled
      and i.network_visible
      and i.public_slug is not null
      and p.display_name <> ''
      and p.id <> v_viewer
      and not p.is_test_account
  ), filtered as (
    select e.*
    from eligible e
    where (
      v_query = ''
      or regexp_replace(lower(concat_ws(' ', e.display_name, e.designation, e.affiliation, e.country,
          array_to_string(e.research_fields, ' '), array_to_string(e.interests, ' '),
          array_to_string(e.methods, ' '), array_to_string(e.industries, ' '),
          array_to_string(e.collaboration_interests, ' '))),
        '[[:space:][:punct:]]+', ' ', 'g') like '%' || v_query || '%'
    )
    and (nullif(p_filters->>'country','') is null or lower(e.country) = lower(p_filters->>'country'))
    and (nullif(p_filters->>'institution','') is null or lower(e.affiliation) = lower(p_filters->>'institution'))
    and (nullif(p_filters->>'designation','') is null or lower(e.designation) = lower(p_filters->>'designation'))
    and (nullif(p_filters->>'field','') is null or lower(p_filters->>'field') = any(select lower(x) from unnest(e.research_fields) x))
    and (nullif(p_filters->>'interest','') is null or lower(p_filters->>'interest') = any(select lower(x) from unnest(e.interests) x))
    and (nullif(p_filters->>'method','') is null or lower(p_filters->>'method') = any(select lower(x) from unnest(e.methods) x))
    and (nullif(p_filters->>'industry','') is null or lower(p_filters->>'industry') = any(select lower(x) from unnest(e.industries) x))
    and (coalesce(private.safe_filter_boolean(p_filters->>'collaboration'), false) = false or e.collaboration_available)
    and (coalesce(private.safe_filter_boolean(p_filters->>'scopus'), false) = false or e.has_scopus_profile)
    and (coalesce(private.safe_filter_boolean(p_filters->>'orcid'), false) = false or e.has_orcid_profile)
    and (private.safe_filter_integer(p_filters->>'minHIndex') is null
      or e.h_index >= private.safe_filter_integer(p_filters->>'minHIndex'))
    and (private.safe_filter_integer(p_filters->>'minPublications') is null
      or e.publication_count >= private.safe_filter_integer(p_filters->>'minPublications'))
  )
  select
    f.id, f.slug, f.display_name, f.profile_photo_url, f.designation, f.affiliation, f.country,
    f.research_fields, f.interests, f.methods, f.industries, f.collaboration_interests,
    f.collaboration_available, f.h_index, f.i10_index, f.citation_count, f.publication_count,
    f.has_scopus_profile, f.has_orcid_profile, f.recommendation_score, f.recommendation_reasons,
    f.updated_at, count(*) over()
  from filtered f
  order by
    case when p_sort = 'name-asc' then lower(f.display_name) end asc,
    case when p_sort = 'name-desc' then lower(f.display_name) end desc,
    case when p_sort = 'updated' then f.updated_at end desc nulls last,
    case when p_sort = 'h-index' then f.h_index end desc nulls last,
    case when p_sort = 'publications' then f.publication_count end desc nulls last,
    case when p_sort = 'citations' then f.citation_count end desc nulls last,
    case when p_sort in ('recommended','relevance') then f.recommendation_score end desc nulls last,
    lower(f.display_name) asc,
    f.id asc
  limit v_limit offset v_offset;
end;
$$;
revoke all on function public.search_scholar_network(text,jsonb,text,integer,integer) from public, anon;
grant execute on function public.search_scholar_network(text,jsonb,text,integer,integer) to authenticated;

create or replace function public.set_saved_scholar(p_target uuid, p_saved boolean)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare v_owner uuid := private.current_scholar_id();
begin
  if v_owner is null or not private.is_active_network_member() or v_owner = p_target then
    raise exception 'invalid_saved_scholar' using errcode = '42501';
  end if;
  if p_saved and not exists (
    select 1
    from public.profiles p
    join public.scholar_public_identity i on i.scholar_id = p.id
    where p.id = p_target
      and p.status = 'active'
      and p.onboarding_status = 'completed'
      and p.email_verified_at is not null
      and not p.is_test_account
      and i.public_enabled
      and i.network_visible
  ) then
    raise exception 'target_not_network_eligible' using errcode = '42501';
  end if;
  if p_saved then
    insert into public.saved_scholars(owner_scholar_id, target_scholar_id)
    values (v_owner, p_target) on conflict do nothing;
  else
    delete from public.saved_scholars
    where owner_scholar_id = v_owner and target_scholar_id = p_target;
  end if;
  return p_saved;
end;
$$;
revoke all on function public.set_saved_scholar(uuid,boolean) from public, anon;
grant execute on function public.set_saved_scholar(uuid,boolean) to authenticated;

create or replace function public.list_saved_network_scholars()
returns table (
  scholar_id uuid, public_slug text, display_name text, profile_photo_url text,
  designation text, affiliation text, country text, research_fields text[],
  research_interests text[], methods text[], industries text[],
  collaboration_interests text[], collaboration_available boolean,
  h_index integer, i10_index integer, citation_count bigint, publication_count integer,
  has_scopus_profile boolean, has_orcid_profile boolean, saved_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare v_owner uuid := private.current_scholar_id();
begin
  if not private.is_active_network_member() then
    raise exception 'network_access_required' using errcode = '42501';
  end if;
  return query
  select
    p.id, i.public_slug::text, p.display_name,
    case when private.can_view_visibility(vs.settings_json#>>'{fieldAudience,profilePhoto}', 'network') then p.profile_photo_url end,
    case when ns.allow_institution_discovery and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,designation}', 'network') then p.designation end,
    case when ns.allow_institution_discovery and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,institution}', 'network') then p.affiliation end,
    case when ns.allow_institution_discovery and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,country}', 'network') then p.country end,
    case when ns.allow_research_discovery and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,researchInterests}', 'network') then array_remove(array_prepend(ns.primary_research_field, ns.secondary_research_fields), null) else '{}'::text[] end,
    case when ns.allow_research_discovery and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,researchInterests}', 'network') then ns.research_interests else '{}'::text[] end,
    case when ns.allow_research_discovery and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,researchInterests}', 'network') then ns.methods else '{}'::text[] end,
    case when ns.allow_research_discovery and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,researchInterests}', 'network') then ns.industries else '{}'::text[] end,
    case when ns.allow_collaboration_discovery then ns.collaboration_interests else '{}'::text[] end,
    ns.allow_collaboration_discovery and ns.collaboration_enabled,
    case when ms.metric_visibility in ('public','network') and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,hIndex}', 'network') then ms.h_index end,
    case when ms.metric_visibility in ('public','network') and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,i10Index}', 'network') then ms.i10_index end,
    case when ms.metric_visibility in ('public','network') and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,citations}', 'network') then ms.citation_count end,
    case when ms.metric_visibility in ('public','network') and private.can_view_visibility(vs.settings_json#>>'{pageAudience,publications}', 'network') then ms.publication_count end,
    coalesce(ms.has_scopus_profile, false) and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,scopus}', 'network'),
    coalesce(ms.has_orcid_profile, false) and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,orcid}', 'network'), s.created_at
  from public.saved_scholars s
  join public.profiles p on p.id = s.target_scholar_id
  join public.scholar_public_identity i on i.scholar_id = p.id
  join public.scholar_network_settings ns on ns.scholar_id = p.id
  left join public.scholar_visibility_settings vs on vs.scholar_id = p.id
  left join public.scholar_metric_summaries ms on ms.scholar_id = p.id
  where s.owner_scholar_id = v_owner
    and p.status = 'active' and p.onboarding_status = 'completed'
    and i.public_enabled and i.network_visible and not p.is_test_account
  order by s.created_at desc
  limit 100;
end;
$$;
revoke all on function public.list_saved_network_scholars() from public, anon;
grant execute on function public.list_saved_network_scholars() to authenticated;

create or replace function public.resolve_network_scholars(p_targets uuid[])
returns table (
  scholar_id uuid, public_slug text, display_name text, profile_photo_url text,
  designation text, affiliation text, country text, research_fields text[],
  research_interests text[], methods text[], industries text[],
  collaboration_interests text[], collaboration_available boolean,
  h_index integer, i10_index integer, citation_count bigint, publication_count integer,
  has_scopus_profile boolean, has_orcid_profile boolean, updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_active_network_member() then
    raise exception 'network_access_required' using errcode = '42501';
  end if;
  return query
  select
    p.id, i.public_slug::text, p.display_name,
    case when private.can_view_visibility(vs.settings_json#>>'{fieldAudience,profilePhoto}', 'network') then p.profile_photo_url end,
    case when ns.allow_institution_discovery and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,designation}', 'network') then p.designation end,
    case when ns.allow_institution_discovery and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,institution}', 'network') then p.affiliation end,
    case when ns.allow_institution_discovery and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,country}', 'network') then p.country end,
    case when ns.allow_research_discovery and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,researchInterests}', 'network') then array_remove(array_prepend(ns.primary_research_field, ns.secondary_research_fields), null) else '{}'::text[] end,
    case when ns.allow_research_discovery and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,researchInterests}', 'network') then ns.research_interests else '{}'::text[] end,
    case when ns.allow_research_discovery and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,researchInterests}', 'network') then ns.methods else '{}'::text[] end,
    case when ns.allow_research_discovery and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,researchInterests}', 'network') then ns.industries else '{}'::text[] end,
    case when ns.allow_collaboration_discovery then ns.collaboration_interests else '{}'::text[] end,
    ns.allow_collaboration_discovery and ns.collaboration_enabled,
    case when ms.metric_visibility in ('public','network') and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,hIndex}', 'network') then ms.h_index end,
    case when ms.metric_visibility in ('public','network') and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,i10Index}', 'network') then ms.i10_index end,
    case when ms.metric_visibility in ('public','network') and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,citations}', 'network') then ms.citation_count end,
    case when ms.metric_visibility in ('public','network') and private.can_view_visibility(vs.settings_json#>>'{pageAudience,publications}', 'network') then ms.publication_count end,
    coalesce(ms.has_scopus_profile, false) and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,scopus}', 'network'),
    coalesce(ms.has_orcid_profile, false) and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,orcid}', 'network'),
    greatest(p.updated_at, i.updated_at, ns.updated_at, coalesce(ms.updated_at, p.updated_at))
  from unnest(coalesce(p_targets[1:20], '{}'::uuid[])) with ordinality target(scholar_id, ordinal)
  join public.profiles p on p.id = target.scholar_id
  join public.scholar_public_identity i on i.scholar_id = p.id
  join public.scholar_network_settings ns on ns.scholar_id = p.id
  left join public.scholar_visibility_settings vs on vs.scholar_id = p.id
  left join public.scholar_metric_summaries ms on ms.scholar_id = p.id
  where p.status = 'active'
    and p.onboarding_status = 'completed'
    and p.email_verified_at is not null
    and not p.is_test_account
    and i.public_enabled
    and i.network_visible
    and p.id <> private.current_scholar_id()
  order by target.ordinal;
end;
$$;
revoke all on function public.resolve_network_scholars(uuid[]) from public, anon;
grant execute on function public.resolve_network_scholars(uuid[]) to authenticated;

create or replace function public.record_recent_scholar(p_target uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare v_owner uuid := private.current_scholar_id();
begin
  if v_owner is null or v_owner = p_target or not private.is_active_network_member() then return; end if;
  insert into public.recently_viewed_scholars(owner_scholar_id, target_scholar_id, viewed_at)
  values (v_owner, p_target, now())
  on conflict (owner_scholar_id, target_scholar_id) do update set viewed_at = excluded.viewed_at;
  delete from public.recently_viewed_scholars r
  where r.owner_scholar_id = v_owner and r.id in (
    select id from public.recently_viewed_scholars
    where owner_scholar_id = v_owner order by viewed_at desc offset 20
  );
end;
$$;
revoke all on function public.record_recent_scholar(uuid) from public, anon;
grant execute on function public.record_recent_scholar(uuid) to authenticated;

alter table public.profiles enable row level security;
alter table public.scholar_public_identity enable row level security;
alter table public.scholar_slug_history enable row level security;
alter table public.scholar_visibility_settings enable row level security;
alter table public.scholar_network_settings enable row level security;
alter table public.scholar_metric_summaries enable row level security;
alter table public.scholar_content_records enable row level security;
alter table public.saved_scholars enable row level security;
alter table public.recently_viewed_scholars enable row level security;
alter table public.platform_settings enable row level security;
alter table public.browser_migration_runs enable row level security;
alter table public.scholar_audit_log enable row level security;

revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name, first_name, last_name, profile_photo_url, designation, affiliation, country, biography, onboarding_status, updated_at) on public.profiles to authenticated;
revoke all on public.scholar_public_identity, public.scholar_slug_history,
  public.scholar_visibility_settings, public.scholar_network_settings,
  public.scholar_metric_summaries, public.scholar_content_records,
  public.saved_scholars, public.recently_viewed_scholars,
  public.platform_settings, public.browser_migration_runs, public.scholar_audit_log
from anon, authenticated;
grant select, insert, update on public.scholar_public_identity to authenticated;
grant select on public.scholar_slug_history to authenticated;
grant select, insert, update, delete on public.scholar_visibility_settings,
  public.scholar_network_settings, public.scholar_metric_summaries,
  public.scholar_content_records, public.saved_scholars,
  public.recently_viewed_scholars, public.browser_migration_runs to authenticated;
grant select, insert, update on public.platform_settings to authenticated;
grant select on public.platform_settings to anon;
grant select, insert on public.scholar_audit_log to authenticated;
grant usage, select on sequence public.scholar_audit_log_id_seq to authenticated;

create policy profiles_owner_select on public.profiles for select to authenticated
using (auth_user_id = (select auth.uid()));
create policy profiles_owner_update on public.profiles for update to authenticated
using (auth_user_id = (select auth.uid()))
with check (auth_user_id = (select auth.uid()));

create policy public_identity_owner_all on public.scholar_public_identity for all to authenticated
using (scholar_id = private.current_scholar_id())
with check (scholar_id = private.current_scholar_id());
create policy slug_history_owner_select on public.scholar_slug_history for select to authenticated
using (scholar_id = private.current_scholar_id());
create policy visibility_owner_all on public.scholar_visibility_settings for all to authenticated
using (scholar_id = private.current_scholar_id())
with check (scholar_id = private.current_scholar_id());
create policy network_settings_owner_all on public.scholar_network_settings for all to authenticated
using (scholar_id = private.current_scholar_id())
with check (scholar_id = private.current_scholar_id());
create policy metric_summary_owner_all on public.scholar_metric_summaries for all to authenticated
using (scholar_id = private.current_scholar_id())
with check (scholar_id = private.current_scholar_id());
create policy content_owner_all on public.scholar_content_records for all to authenticated
using (scholar_id = private.current_scholar_id())
with check (scholar_id = private.current_scholar_id());
create policy saved_owner_all on public.saved_scholars for all to authenticated
using (owner_scholar_id = private.current_scholar_id())
with check (owner_scholar_id = private.current_scholar_id() and target_scholar_id <> owner_scholar_id);
create policy recent_owner_all on public.recently_viewed_scholars for all to authenticated
using (owner_scholar_id = private.current_scholar_id())
with check (owner_scholar_id = private.current_scholar_id() and target_scholar_id <> owner_scholar_id);
create policy platform_settings_public_safe on public.platform_settings for select to anon, authenticated
using (public_readable);
create policy platform_settings_owner_select on public.platform_settings for select to authenticated
using (private.is_platform_owner());
create policy platform_settings_owner_write on public.platform_settings for all to authenticated
using (private.is_platform_owner())
with check (private.is_platform_owner() and updated_by = private.current_scholar_id());
create policy migration_owner_all on public.browser_migration_runs for all to authenticated
using (scholar_id = private.current_scholar_id() and private.is_platform_owner())
with check (scholar_id = private.current_scholar_id() and private.is_platform_owner());
create policy audit_actor_insert on public.scholar_audit_log for insert to authenticated
with check (actor_user_id = (select auth.uid()) and actor_scholar_id = private.current_scholar_id());
create policy audit_actor_select on public.scholar_audit_log for select to authenticated
using (actor_scholar_id = private.current_scholar_id() or private.is_platform_owner());

create unique index if not exists profiles_auth_user_id_uidx on public.profiles(auth_user_id);
create unique index if not exists scholar_public_slug_lower_uidx on public.scholar_public_identity(lower(public_slug::text));
create index if not exists scholar_identity_eligibility_idx on public.scholar_public_identity(public_enabled, network_visible, updated_at desc);
create index if not exists profiles_network_eligibility_idx on public.profiles(status, onboarding_status, email_verified_at) where not is_test_account;
create index if not exists profiles_country_idx on public.profiles(lower(country)) where country is not null;
create index if not exists profiles_affiliation_idx on public.profiles(lower(affiliation)) where affiliation is not null;
create index if not exists network_primary_field_idx on public.scholar_network_settings(lower(primary_research_field)) where primary_research_field is not null;
create index if not exists network_interests_gin_idx on public.scholar_network_settings using gin(research_interests);
create index if not exists network_methods_gin_idx on public.scholar_network_settings using gin(methods);
create index if not exists network_industries_gin_idx on public.scholar_network_settings using gin(industries);
create index if not exists saved_owner_created_idx on public.saved_scholars(owner_scholar_id, created_at desc);
create index if not exists recent_owner_viewed_idx on public.recently_viewed_scholars(owner_scholar_id, viewed_at desc);
create index if not exists content_owner_visibility_idx on public.scholar_content_records(scholar_id, content_type, visibility, publication_status);
create index if not exists migration_owner_version_idx on public.browser_migration_runs(scholar_id, migration_version, started_at desc);
create index if not exists audit_actor_time_idx on public.scholar_audit_log(actor_scholar_id, occurred_at desc);

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('scholar-public-assets', 'scholar-public-assets', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('scholar-private-files', 'scholar-private-files', false, 20971520, array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy public_asset_owner_insert on storage.objects for insert to authenticated
with check (
  bucket_id = 'scholar-public-assets'
  and (storage.foldername(name))[1] = private.current_scholar_id()::text
);
create policy public_asset_owner_update on storage.objects for update to authenticated
using (
  bucket_id = 'scholar-public-assets'
  and owner_id = (select auth.uid())::text
  and (storage.foldername(name))[1] = private.current_scholar_id()::text
)
with check (
  bucket_id = 'scholar-public-assets'
  and owner_id = (select auth.uid())::text
  and (storage.foldername(name))[1] = private.current_scholar_id()::text
);
create policy public_asset_owner_delete on storage.objects for delete to authenticated
using (
  bucket_id = 'scholar-public-assets'
  and owner_id = (select auth.uid())::text
  and (storage.foldername(name))[1] = private.current_scholar_id()::text
);
create policy public_asset_owner_select on storage.objects for select to authenticated
using (
  bucket_id = 'scholar-public-assets'
  and owner_id = (select auth.uid())::text
  and (storage.foldername(name))[1] = private.current_scholar_id()::text
);
create policy public_asset_public_read on storage.objects for select to anon, authenticated
using (
  bucket_id = 'scholar-public-assets'
  and exists (
    select 1 from public.scholar_public_identity i
    join public.profiles p on p.id = i.scholar_id
    join public.scholar_visibility_settings vs on vs.scholar_id = i.scholar_id
    where i.scholar_id::text = (storage.foldername(name))[1]
      and i.public_enabled and p.status = 'active'
      and vs.settings_json#>>'{fieldAudience,profilePhoto}' = 'public'
      and p.profile_photo_url = name
  )
);
create policy public_asset_network_read on storage.objects for select to authenticated
using (
  bucket_id = 'scholar-public-assets'
  and private.is_active_network_member()
  and exists (
    select 1 from public.scholar_public_identity i
    join public.profiles p on p.id = i.scholar_id
    join public.scholar_visibility_settings vs on vs.scholar_id = i.scholar_id
    where i.scholar_id::text = (storage.foldername(name))[1]
      and i.public_enabled and p.status = 'active'
      and vs.settings_json#>>'{fieldAudience,profilePhoto}' in ('public','network')
      and p.profile_photo_url = name
  )
);
create policy private_file_owner_all on storage.objects for all to authenticated
using (bucket_id = 'scholar-private-files' and owner_id = (select auth.uid())::text)
with check (
  bucket_id = 'scholar-private-files'
  and owner_id = (select auth.uid())::text
  and (storage.foldername(name))[1] = private.current_scholar_id()::text
);

comment on function public.search_scholar_network is
'Bounded audience-safe Network projection. Validates active membership, excludes self/test/suspended profiles, filters before pagination, and never returns auth IDs or private settings.';
comment on table public.recently_viewed_scholars is
'Opt-in server history only. The application defaults to browser-local recently viewed until a scholar explicitly enables cross-device history.';
