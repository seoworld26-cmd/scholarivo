-- Forward-only repair for canonical onboarding propagation and mandatory Google Scholar
-- on new/incomplete onboarding flows. Existing completed accounts are not blocked.

create or replace function public.save_own_optional_research_profiles(
  p_google_scholar_profile_url text, p_google_scholar_user_id text, p_scopus_profile text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text := nullif(trim(p_google_scholar_profile_url), '');
  v_user_id text := nullif(trim(p_google_scholar_user_id), '');
begin
  if v_url is null or v_user_id is null then
    raise exception 'google_scholar_profile_required';
  end if;
  if v_user_id !~ '^[A-Za-z0-9_-]{6,64}$'
    or v_url !~ ('^https://scholar\.google\.com/citations\?user=' || v_user_id || '(&|$)')
  then
    raise exception 'invalid_google_scholar_profile';
  end if;
  if nullif(trim(p_scopus_profile), '') is not null
    and trim(p_scopus_profile) !~ '^(\d{8,12}|https://([A-Za-z0-9-]+\.)*scopus\.com/.+(authorId|authorID)=\d{8,12}.*)$'
  then
    raise exception 'invalid_scopus_profile';
  end if;

  update public.profiles
  set google_scholar_profile_url = v_url,
      google_scholar_user_id = v_user_id,
      scopus_profile = nullif(trim(p_scopus_profile), ''),
      updated_at = now()
  where id = private.current_scholar_id()
    and auth_user_id = (select auth.uid())
    and onboarding_status <> 'completed';
  if not found then raise exception 'onboarding_profile_not_owned'; end if;
end;
$$;

revoke all on function public.save_own_optional_research_profiles(text, text, text) from public, anon;
grant execute on function public.save_own_optional_research_profiles(text, text, text) to authenticated;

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
  v_affiliation_key text;
begin
  select * into v_profile
  from public.profiles p
  where p.id = p_scholar_id
  for update;

  if not found or v_profile.imported_profile_confirmed_at is null
    or v_profile.orcid_id is null or v_profile.orcid_connected_at is null
  then
    return false;
  end if;

  -- A prior timestamp is not proof that every canonical row exists. Reconcile on
  -- every completion/repair call so a partial result can safely repair itself.
  v_affiliation := nullif(trim(v_profile.onboarding_affiliation), '');
  v_approved_name := nullif(trim(v_profile.orcid_review_snapshot->>'fullName'), '');
  v_country := nullif(trim(v_profile.onboarding_country), '');
  v_country_code := case when upper(coalesce(v_country, '')) ~ '^[A-Z]{2}$' then upper(v_country) end;
  v_affiliation_key := case when v_affiliation is not null
    then lower(regexp_replace(v_affiliation, '\s+', ' ', 'g')) end;
  v_scopus_id := case
    when trim(coalesce(v_profile.scopus_profile, '')) ~ '^\d{8,12}$' then trim(v_profile.scopus_profile)
    else substring(trim(coalesce(v_profile.scopus_profile, '')) from '(?i)(?:authorId|authorID)=([0-9]{8,12})')
  end;
  v_scopus_url := case when v_scopus_id is not null
    then 'https://www.scopus.com/authid/detail.uri?authorId=' || v_scopus_id end;

  update public.profiles p
  set display_name = coalesce(nullif(trim(p.display_name), ''), v_approved_name),
      affiliation = coalesce(nullif(trim(p.affiliation), ''), v_affiliation),
      country = coalesce(nullif(trim(p.country), ''), v_country),
      country_code = coalesce(p.country_code, v_country_code),
      updated_at = now()
  where p.id = p_scholar_id;

  if v_affiliation is not null and not exists (
    select 1
    from public.scholar_professional_affiliations a
    where a.scholar_id = p_scholar_id
      and lower(regexp_replace(trim(a.institution), '\s+', ' ', 'g')) = v_affiliation_key
  ) then
    insert into public.scholar_professional_affiliations(
      scholar_id, institution, role, location, currently_working,
      show_on_header, is_primary, source, source_key
    ) values (
      p_scholar_id, v_affiliation, nullif(trim(v_profile.designation), ''), v_country,
      true, true, true, 'onboarding_orcid',
      'onboarding-orcid:' || md5(v_affiliation_key || ':' || lower(coalesce(trim(v_profile.designation), '')))
    )
    on conflict (scholar_id, source_key) do nothing;
  end if;

  insert into public.scholar_research_identities(
    scholar_id, provider, external_id, profile_url, connected, source
  ) values (
    p_scholar_id, 'orcid', v_profile.orcid_id,
    'https://orcid.org/' || v_profile.orcid_id, true, 'onboarding'
  )
  on conflict (scholar_id, provider) do update
  set external_id = excluded.external_id,
      profile_url = excluded.profile_url,
      connected = true,
      updated_at = now()
  where public.scholar_research_identities.source = 'onboarding'
    and public.scholar_research_identities.manually_edited_at is null;

  if v_profile.google_scholar_profile_url is not null and v_profile.google_scholar_user_id is not null then
    insert into public.scholar_research_identities(
      scholar_id, provider, external_id, profile_url, connected, source
    ) values (
      p_scholar_id, 'google_scholar', v_profile.google_scholar_user_id,
      v_profile.google_scholar_profile_url, true, 'onboarding'
    )
    on conflict (scholar_id, provider) do update
    set external_id = excluded.external_id,
        profile_url = excluded.profile_url,
        connected = true,
        updated_at = now()
    where public.scholar_research_identities.source = 'onboarding'
      and public.scholar_research_identities.manually_edited_at is null;
  end if;

  if v_scopus_id is not null and v_scopus_url is not null then
    insert into public.scholar_research_identities(
      scholar_id, provider, external_id, profile_url, connected, source
    ) values (
      p_scholar_id, 'scopus', v_scopus_id, v_scopus_url, true, 'onboarding'
    )
    on conflict (scholar_id, provider) do update
    set external_id = excluded.external_id,
        profile_url = excluded.profile_url,
        connected = true,
        updated_at = now()
    where public.scholar_research_identities.source = 'onboarding'
      and public.scholar_research_identities.manually_edited_at is null;
  end if;

  select coalesce(array_agg(value order by first_position), '{}') into v_interests
  from (
    select min(trim(value)) as value, min(position) as first_position
    from unnest(coalesce(v_profile.onboarding_research_areas, '{}'))
      with ordinality item(value, position)
    where nullif(trim(value), '') is not null
    group by lower(trim(value))
  ) deduplicated;

  insert into public.scholar_visibility_settings(scholar_id, settings_json, updated_at)
  values (p_scholar_id, jsonb_build_object('profileResearchInterests', to_jsonb(v_interests)), now())
  on conflict (scholar_id) do update
  set settings_json = public.scholar_visibility_settings.settings_json || jsonb_build_object(
        'profileResearchInterests', to_jsonb(array(
          select min(trim(value))
          from unnest(coalesce(array(
            select jsonb_array_elements_text(coalesce(
              public.scholar_visibility_settings.settings_json->'profileResearchInterests', '[]'::jsonb
            ))
          ), '{}') || v_interests) value
          where nullif(trim(value), '') is not null
          group by lower(trim(value))
        ))
      ),
      updated_at = now();

  insert into public.scholar_metric_summaries(
    scholar_id, has_orcid_profile, has_scopus_profile, updated_at
  ) values (p_scholar_id, true, v_scopus_id is not null, now())
  on conflict (scholar_id) do update
  set has_orcid_profile = public.scholar_metric_summaries.has_orcid_profile or excluded.has_orcid_profile,
      has_scopus_profile = public.scholar_metric_summaries.has_scopus_profile or excluded.has_scopus_profile,
      updated_at = now();

  update public.profiles
  set onboarding_profile_propagated_at = now(), updated_at = now()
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
declare
  v_scholar uuid := private.current_scholar_id();
begin
  if v_scholar is null then raise exception 'scholar_profile_required'; end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = v_scholar
      and p.auth_user_id = (select auth.uid())
      and p.onboarding_status <> 'completed'
      and nullif(trim(p.google_scholar_profile_url), '') is not null
      and nullif(trim(p.google_scholar_user_id), '') is not null
  ) then
    raise exception 'google_scholar_profile_required';
  end if;
  if not private.propagate_confirmed_onboarding_profile(v_scholar) then
    raise exception 'verified_orcid_and_confirmed_profile_required';
  end if;
  update public.profiles
  set onboarding_status = 'completed', onboarding_step = 3,
      onboarding_completed_at = coalesce(onboarding_completed_at, now()), updated_at = now()
  where id = v_scholar and auth_user_id = (select auth.uid())
    and onboarding_status <> 'completed';
  if not found then raise exception 'onboarding_profile_not_owned'; end if;
end;
$$;

revoke all on function public.complete_own_onboarding_after_verified_identity() from public, anon;
grant execute on function public.complete_own_onboarding_after_verified_identity() to authenticated;

-- Repair already-completed, confirmed profiles without imposing the new Google
-- Scholar rule retroactively. The reconciliation is additive and idempotent.
do $$
declare v_profile record;
begin
  for v_profile in
    select p.id from public.profiles p
    where p.onboarding_status = 'completed'
      and p.imported_profile_confirmed_at is not null
      and p.orcid_id is not null
      and p.orcid_connected_at is not null
  loop
    perform private.propagate_confirmed_onboarding_profile(v_profile.id);
  end loop;
end $$;

notify pgrst, 'reload schema';
