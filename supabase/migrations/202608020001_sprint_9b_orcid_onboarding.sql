-- Scholarivo Sprint 9B-A: additive ORCID OAuth state and reviewed-profile foundation.

alter table public.profiles
  add column if not exists orcid_review_snapshot jsonb,
  add column if not exists imported_profile_confirmed_at timestamptz,
  add column if not exists onboarding_affiliation text,
  add column if not exists onboarding_country text,
  add column if not exists onboarding_research_areas text[] not null default '{}',
  add column if not exists scopus_profile text;

create unique index if not exists profiles_unique_connected_orcid
  on public.profiles (orcid_id) where orcid_id is not null;

create table if not exists private.orcid_oauth_states (
  id uuid primary key default gen_random_uuid(),
  state_hash text not null unique,
  scholar_id uuid not null references public.profiles(id) on delete cascade,
  auth_user_id uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now(),
  constraint orcid_oauth_state_expiry_after_creation check (expires_at > created_at)
);

alter table private.orcid_oauth_states enable row level security;
revoke all on private.orcid_oauth_states from public, anon, authenticated;

revoke update (orcid_id, orcid_connected_at, orcid_review_snapshot, imported_profile_confirmed_at, onboarding_completed_at)
  on public.profiles from authenticated;

create or replace function public.get_own_orcid_onboarding_review()
returns jsonb
language sql
security definer
set search_path = ''
stable
as $$
  select case when p.orcid_id is null then null else
    coalesce(p.orcid_review_snapshot, '{}'::jsonb) || jsonb_build_object(
      'orcidId', p.orcid_id,
      'connectedAt', p.orcid_connected_at,
      'confirmedAt', p.imported_profile_confirmed_at,
      'fullName', coalesce(p.orcid_review_snapshot->>'fullName', p.display_name, ''),
      'affiliation', coalesce(p.onboarding_affiliation, p.orcid_review_snapshot->>'affiliation', ''),
      'country', coalesce(p.onboarding_country, p.orcid_review_snapshot->>'country', ''),
      'researchAreas', to_jsonb(p.onboarding_research_areas)
    ) end
  from public.profiles p
  where p.id = private.current_scholar_id() and p.auth_user_id = (select auth.uid())
$$;

revoke all on function public.get_own_orcid_onboarding_review() from public, anon;
grant execute on function public.get_own_orcid_onboarding_review() to authenticated;

create or replace function public.confirm_own_orcid_onboarding_review(p_review jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_scholar uuid := private.current_scholar_id();
  v_name text := nullif(trim(p_review->>'fullName'), '');
begin
  if v_scholar is null then raise exception 'scholar_profile_required'; end if;
  if v_name is null then raise exception 'confirmed_full_name_required'; end if;

  update public.profiles p
  set display_name = v_name,
      onboarding_affiliation = nullif(trim(p_review->>'affiliation'), ''),
      onboarding_country = nullif(trim(p_review->>'country'), ''),
      onboarding_research_areas = coalesce(array(select jsonb_array_elements_text(coalesce(p_review->'researchAreas', '[]'::jsonb)) limit 20), '{}'),
      orcid_review_snapshot = jsonb_build_object(
        'orcidId', p.orcid_id,
        'fullName', v_name,
        'affiliation', coalesce(p_review->>'affiliation', ''),
        'affiliationChoices', coalesce(p.orcid_review_snapshot->'affiliationChoices', '[]'::jsonb),
        'country', coalesce(p_review->>'country', ''),
        'researchAreas', coalesce(p_review->'researchAreas', '[]'::jsonb),
        'works', coalesce(p_review->'works', '[]'::jsonb),
        'connectedAt', p.orcid_connected_at
      ),
      imported_profile_confirmed_at = now(),
      onboarding_status = 'profile_review_pending',
      onboarding_step = 3,
      updated_at = now()
  where p.id = v_scholar and p.auth_user_id = (select auth.uid())
    and p.orcid_id is not null and p.orcid_connected_at is not null
    and p.onboarding_status <> 'completed';
  if not found then raise exception 'verified_orcid_required'; end if;
end;
$$;

revoke all on function public.confirm_own_orcid_onboarding_review(jsonb) from public, anon;
grant execute on function public.confirm_own_orcid_onboarding_review(jsonb) to authenticated;

create or replace function public.save_own_optional_research_profiles(
  p_google_scholar_profile_url text, p_google_scholar_user_id text, p_scopus_profile text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (nullif(trim(p_google_scholar_profile_url), '') is null) <> (nullif(trim(p_google_scholar_user_id), '') is null) then
    raise exception 'google_scholar_identity_pair_required';
  end if;
  if nullif(trim(p_google_scholar_user_id), '') is not null and (
    trim(p_google_scholar_user_id) !~ '^[A-Za-z0-9_-]{6,64}$'
    or trim(p_google_scholar_profile_url) !~ ('^https://scholar\.google\.com/citations\?user=' || trim(p_google_scholar_user_id) || '(&|$)')
  ) then raise exception 'invalid_google_scholar_profile'; end if;
  if nullif(trim(p_scopus_profile), '') is not null
    and trim(p_scopus_profile) !~ '^(\d{8,12}|https://([A-Za-z0-9-]+\.)*scopus\.com/.+(authorId|authorID)=\d{8,12}.*)$'
  then raise exception 'invalid_scopus_profile'; end if;

  update public.profiles
  set google_scholar_profile_url = nullif(trim(p_google_scholar_profile_url), ''),
      google_scholar_user_id = nullif(trim(p_google_scholar_user_id), ''),
      scopus_profile = nullif(trim(p_scopus_profile), ''), updated_at = now()
  where id = private.current_scholar_id() and auth_user_id = (select auth.uid()) and onboarding_status <> 'completed';
  if not found then raise exception 'onboarding_profile_not_owned'; end if;
end;
$$;

revoke all on function public.save_own_optional_research_profiles(text, text, text) from public, anon;
grant execute on function public.save_own_optional_research_profiles(text, text, text) to authenticated;

create or replace function public.complete_own_onboarding_after_verified_identity()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_scholar uuid := private.current_scholar_id();
begin
  if v_scholar is null then raise exception 'scholar_profile_required'; end if;
  update public.profiles set onboarding_status = 'completed', onboarding_step = 3,
    onboarding_completed_at = now(), updated_at = now()
  where id = v_scholar and auth_user_id = (select auth.uid())
    and orcid_id is not null and orcid_connected_at is not null
    and imported_profile_confirmed_at is not null and nullif(trim(display_name), '') is not null;
  if not found then raise exception 'verified_orcid_and_confirmed_profile_required'; end if;
end;
$$;

revoke all on function public.complete_own_onboarding_after_verified_identity() from public, anon;
grant execute on function public.complete_own_onboarding_after_verified_identity() to authenticated;
