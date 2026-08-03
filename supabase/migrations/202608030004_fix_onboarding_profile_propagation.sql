-- Forward-only canonical onboarding profile propagation and completed-account repair.

alter table public.profiles
  add column if not exists country_code text,
  add column if not exists onboarding_profile_propagated_at timestamptz;

do $$ begin
  alter table public.profiles add constraint profiles_country_code_format
    check (country_code is null or country_code ~ '^[A-Z]{2}$');
exception when duplicate_object then null; end $$;

create table if not exists public.scholar_professional_affiliations (
  id uuid primary key default gen_random_uuid(),
  scholar_id uuid not null references public.profiles(id) on delete cascade,
  institution text not null check (nullif(trim(institution), '') is not null),
  role text,
  department text,
  location text,
  start_date date,
  end_date date,
  currently_working boolean not null default true,
  show_on_header boolean not null default true,
  is_primary boolean not null default true,
  source text not null default 'manual' check (source in ('manual','onboarding_orcid')),
  source_key text not null,
  manually_edited_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (scholar_id, source_key)
);

create table if not exists public.scholar_research_identities (
  id uuid primary key default gen_random_uuid(),
  scholar_id uuid not null references public.profiles(id) on delete cascade,
  provider text not null check (provider in ('orcid','google_scholar','scopus')),
  external_id text,
  profile_url text not null check (profile_url ~ '^https://'),
  connected boolean not null default false,
  source text not null default 'manual' check (source in ('manual','onboarding')),
  manually_edited_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (scholar_id, provider)
);

alter table public.scholar_professional_affiliations enable row level security;
alter table public.scholar_research_identities enable row level security;
revoke all on public.scholar_professional_affiliations, public.scholar_research_identities from public, anon, authenticated;
grant select, insert, update, delete on public.scholar_professional_affiliations, public.scholar_research_identities to authenticated;

do $$ begin
  create policy scholar_affiliations_owner_all on public.scholar_professional_affiliations
  for all to authenticated
  using (scholar_id = private.current_scholar_id())
  with check (scholar_id = private.current_scholar_id());
exception when duplicate_object then null; end $$;

do $$ begin
  create policy scholar_research_identities_owner_all on public.scholar_research_identities
  for all to authenticated
  using (scholar_id = private.current_scholar_id())
  with check (scholar_id = private.current_scholar_id());
exception when duplicate_object then null; end $$;

create index if not exists scholar_affiliations_current_idx
  on public.scholar_professional_affiliations(scholar_id, currently_working, is_primary);

create or replace function private.propagate_confirmed_onboarding_profile(p_scholar_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles%rowtype;
  v_affiliation text;
  v_approved_name text;
  v_country text;
  v_country_code text;
  v_interests text[];
  v_scopus_id text;
  v_scopus_url text;
begin
  select * into v_profile from public.profiles p where p.id = p_scholar_id for update;
  if not found or v_profile.imported_profile_confirmed_at is null
    or v_profile.orcid_id is null or v_profile.orcid_connected_at is null then return false; end if;
  if v_profile.onboarding_profile_propagated_at is not null then return true; end if;

  v_affiliation := nullif(trim(v_profile.onboarding_affiliation), '');
  v_approved_name := nullif(trim(v_profile.orcid_review_snapshot->>'fullName'), '');
  v_country := nullif(trim(v_profile.onboarding_country), '');
  v_country_code := case when upper(coalesce(v_country, '')) ~ '^[A-Z]{2}$' then upper(v_country) end;
  v_scopus_id := case
    when trim(coalesce(v_profile.scopus_profile, '')) ~ '^\d{8,12}$' then trim(v_profile.scopus_profile)
    else substring(trim(coalesce(v_profile.scopus_profile, '')) from '(?i)(?:authorId|authorID)=([0-9]{8,12})')
  end;
  v_scopus_url := case when v_scopus_id is not null
    then 'https://www.scopus.com/authid/detail.uri?authorId=' || v_scopus_id end;

  update public.profiles p set
    display_name = coalesce(nullif(trim(p.display_name), ''), v_approved_name),
    affiliation = coalesce(nullif(trim(p.affiliation), ''), v_affiliation),
    country = coalesce(nullif(trim(p.country), ''), v_country),
    country_code = coalesce(p.country_code, v_country_code),
    updated_at = now()
  where p.id = p_scholar_id;

  if v_affiliation is not null and not exists (
    select 1 from public.scholar_professional_affiliations a where a.scholar_id = p_scholar_id
  ) then
    insert into public.scholar_professional_affiliations(
      scholar_id, institution, role, location, currently_working, show_on_header, is_primary, source, source_key
    ) values (
      p_scholar_id, v_affiliation, nullif(trim(v_profile.designation), ''), v_country,
      true, true, true, 'onboarding_orcid',
      'onboarding-orcid:' || md5(lower(regexp_replace(v_affiliation, '\s+', ' ', 'g')) || ':' || lower(coalesce(trim(v_profile.designation), '')))
    ) on conflict (scholar_id, source_key) do nothing;
  end if;

  insert into public.scholar_research_identities(scholar_id, provider, external_id, profile_url, connected, source)
  values (p_scholar_id, 'orcid', v_profile.orcid_id, 'https://orcid.org/' || v_profile.orcid_id, true, 'onboarding')
  on conflict (scholar_id, provider) do nothing;

  if v_profile.google_scholar_profile_url is not null and v_profile.google_scholar_user_id is not null then
    insert into public.scholar_research_identities(scholar_id, provider, external_id, profile_url, connected, source)
    values (p_scholar_id, 'google_scholar', v_profile.google_scholar_user_id, v_profile.google_scholar_profile_url, true, 'onboarding')
    on conflict (scholar_id, provider) do nothing;
  end if;

  if v_scopus_id is not null and v_scopus_url is not null then
    insert into public.scholar_research_identities(scholar_id, provider, external_id, profile_url, connected, source)
    values (p_scholar_id, 'scopus', v_scopus_id, v_scopus_url, true, 'onboarding')
    on conflict (scholar_id, provider) do nothing;
  end if;

  select coalesce(array_agg(value order by first_position), '{}') into v_interests
  from (
    select min(trim(value)) as value, min(position) as first_position
    from unnest(coalesce(v_profile.onboarding_research_areas, '{}')) with ordinality item(value, position)
    where nullif(trim(value), '') is not null
    group by lower(trim(value))
  ) deduplicated;

  insert into public.scholar_visibility_settings(scholar_id, settings_json, updated_at)
  values (p_scholar_id, jsonb_build_object('profileResearchInterests', to_jsonb(v_interests)), now())
  on conflict (scholar_id) do update set
    settings_json = public.scholar_visibility_settings.settings_json || jsonb_build_object(
      'profileResearchInterests', to_jsonb(array(
        select min(trim(value))
        from unnest(coalesce(array(
          select jsonb_array_elements_text(coalesce(public.scholar_visibility_settings.settings_json->'profileResearchInterests', '[]'::jsonb))
        ), '{}') || v_interests) value
        where nullif(trim(value), '') is not null
        group by lower(trim(value))
      ))
    ), updated_at = now();

  insert into public.scholar_metric_summaries(scholar_id, has_orcid_profile, has_scopus_profile, updated_at)
  values (p_scholar_id, true, v_scopus_id is not null, now())
  on conflict (scholar_id) do update set
    has_orcid_profile = public.scholar_metric_summaries.has_orcid_profile or excluded.has_orcid_profile,
    has_scopus_profile = public.scholar_metric_summaries.has_scopus_profile or excluded.has_scopus_profile,
    updated_at = now();

  update public.profiles set onboarding_profile_propagated_at = now(), updated_at = now()
  where id = p_scholar_id;
  return true;
end;
$$;

revoke all on function private.propagate_confirmed_onboarding_profile(uuid) from public, anon, authenticated;

create or replace function public.complete_own_onboarding_after_verified_identity()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_scholar uuid := private.current_scholar_id();
begin
  if v_scholar is null then raise exception 'scholar_profile_required'; end if;
  if not private.propagate_confirmed_onboarding_profile(v_scholar) then
    raise exception 'verified_orcid_and_confirmed_profile_required';
  end if;
  update public.profiles set onboarding_status = 'completed', onboarding_step = 3,
    onboarding_completed_at = coalesce(onboarding_completed_at, now()), updated_at = now()
  where id = v_scholar and auth_user_id = (select auth.uid());
  if not found then raise exception 'onboarding_profile_not_owned'; end if;
end;
$$;

revoke all on function public.complete_own_onboarding_after_verified_identity() from public, anon;
grant execute on function public.complete_own_onboarding_after_verified_identity() to authenticated;

create or replace function public.repair_own_completed_onboarding_profile()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare v_scholar uuid := private.current_scholar_id();
begin
  if v_scholar is null or not exists (
    select 1 from public.profiles p where p.id = v_scholar
      and p.auth_user_id = (select auth.uid()) and p.onboarding_status = 'completed'
  ) then raise exception 'completed_onboarding_profile_not_owned'; end if;
  return private.propagate_confirmed_onboarding_profile(v_scholar);
end;
$$;

revoke all on function public.repair_own_completed_onboarding_profile() from public, anon;
grant execute on function public.repair_own_completed_onboarding_profile() to authenticated;

create or replace function public.resolve_scholar_canonical_profile(p_slug text)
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
begin
  select p.id into v_target from public.profiles p
  join public.scholar_public_identity i on i.scholar_id = p.id
  where i.public_slug = lower(trim(p_slug))::extensions.citext and p.status = 'active'
    and (i.public_enabled or p.id = v_viewer) limit 1;
  if v_target is null then return null; end if;
  if v_viewer = v_target then v_audience := 'owner';
  elsif private.is_active_network_member() then v_audience := 'network'; end if;
  select coalesce(s.settings_json, '{}'::jsonb) into v_visibility
  from public.scholar_visibility_settings s where s.scholar_id = v_target;
  return jsonb_build_object(
    'researchAreas', case when v_audience = 'owner' or private.can_view_visibility(v_visibility#>>'{fieldAudience,researchInterests}', v_audience)
      then coalesce(v_visibility->'profileResearchInterests', '[]'::jsonb) else '[]'::jsonb end,
    'affiliations', case when v_audience = 'owner' or private.can_view_visibility(v_visibility#>>'{fieldAudience,institution}', v_audience)
      then coalesce((select jsonb_agg(jsonb_build_object(
        'id', a.id, 'company', a.institution, 'role', a.role, 'department', a.department,
        'location', a.location, 'start', a.start_date, 'end', a.end_date,
        'currentlyWorking', a.currently_working, 'showOnHeader', a.show_on_header, 'primary', a.is_primary
      ) order by a.is_primary desc, a.currently_working desc, a.created_at)
      from public.scholar_professional_affiliations a where a.scholar_id = v_target), '[]'::jsonb) else '[]'::jsonb end,
    'googleScholar', case when v_audience = 'owner' or private.can_view_visibility(v_visibility#>>'{fieldAudience,googleScholar}', v_audience)
      then coalesce((select r.profile_url from public.scholar_research_identities r where r.scholar_id = v_target and r.provider = 'google_scholar'), '') else '' end,
    'orcid', case when v_audience = 'owner' or private.can_view_visibility(v_visibility#>>'{fieldAudience,orcid}', v_audience)
      then coalesce((select r.profile_url from public.scholar_research_identities r where r.scholar_id = v_target and r.provider = 'orcid'), '') else '' end,
    'scopus', case when v_audience = 'owner' or private.can_view_visibility(v_visibility#>>'{fieldAudience,scopus}', v_audience)
      then coalesce((select r.profile_url from public.scholar_research_identities r where r.scholar_id = v_target and r.provider = 'scopus'), '') else '' end
  );
end;
$$;

revoke all on function public.resolve_scholar_canonical_profile(text) from public;
grant execute on function public.resolve_scholar_canonical_profile(text) to anon, authenticated;

do $$ declare v_profile record;
begin
  for v_profile in select p.id from public.profiles p
    where p.onboarding_status = 'completed' and p.imported_profile_confirmed_at is not null
      and p.onboarding_profile_propagated_at is null
  loop perform private.propagate_confirmed_onboarding_profile(v_profile.id); end loop;
end $$;

notify pgrst, 'reload schema';
