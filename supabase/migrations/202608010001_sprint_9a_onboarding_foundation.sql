-- Scholarivo Sprint 9A: additive, owner-scoped scholar onboarding foundation.
-- Existing accounts are preserved as completed. Accounts provisioned after this migration retain not_started.

alter type public.scholar_onboarding_status add value if not exists 'identity_pending' after 'not_started';
alter type public.scholar_onboarding_status add value if not exists 'profile_review_pending' after 'identity_pending';

alter table public.profiles
  add column if not exists onboarding_step smallint not null default 1,
  add column if not exists onboarding_started_at timestamptz,
  add column if not exists onboarding_completed_at timestamptz,
  add column if not exists google_scholar_profile_url text,
  add column if not exists google_scholar_user_id text,
  add column if not exists orcid_id text,
  add column if not exists orcid_connected_at timestamptz;

do $$ begin
  alter table public.profiles
    add constraint profiles_onboarding_step_range check (onboarding_step between 1 and 3);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.profiles
    add constraint profiles_google_scholar_identity_pair check (
      (google_scholar_profile_url is null and google_scholar_user_id is null)
      or (google_scholar_profile_url is not null and google_scholar_user_id is not null)
    );
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.profiles
    add constraint profiles_google_scholar_user_id_format check (
      google_scholar_user_id is null or google_scholar_user_id ~ '^[A-Za-z0-9_-]{6,64}$'
    );
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.profiles
    add constraint profiles_orcid_format check (
      orcid_id is null or orcid_id ~ '^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$'
    );
exception when duplicate_object then null; end $$;

-- This migration boundary distinguishes existing accounts from newly provisioned accounts.
update public.profiles
set onboarding_status = 'completed',
    onboarding_step = 3,
    onboarding_completed_at = coalesce(onboarding_completed_at, now()),
    updated_at = now()
where onboarding_status <> 'completed'
   or onboarding_step <> 3
   or onboarding_completed_at is null;

-- Remove the historical browser privilege that could directly declare onboarding complete.
revoke update (onboarding_status) on public.profiles from authenticated;

create or replace function public.save_own_onboarding_identity(
  p_google_scholar_profile_url text,
  p_google_scholar_user_id text,
  p_skip_google_scholar boolean default false
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_scholar uuid := private.current_scholar_id();
  v_url text := nullif(trim(p_google_scholar_profile_url), '');
  v_user_id text := nullif(trim(p_google_scholar_user_id), '');
begin
  if v_scholar is null then raise exception 'scholar_profile_required'; end if;
  if coalesce(p_skip_google_scholar, false) = false then
    if v_url is null or v_user_id is null then raise exception 'google_scholar_profile_required'; end if;
    if v_user_id !~ '^[A-Za-z0-9_-]{6,64}$' then raise exception 'invalid_google_scholar_user_id'; end if;
    if v_url !~ ('^https://scholar\.google\.com/citations\?user=' || v_user_id || '(&|$)') then
      raise exception 'invalid_google_scholar_profile_url';
    end if;
  else
    v_url := null;
    v_user_id := null;
  end if;

  update public.profiles
  set google_scholar_profile_url = v_url,
      google_scholar_user_id = v_user_id,
      onboarding_status = case when onboarding_status = 'completed' then onboarding_status else 'identity_pending' end,
      onboarding_step = case when onboarding_status = 'completed' then onboarding_step else 1 end,
      onboarding_started_at = coalesce(onboarding_started_at, now()),
      updated_at = now()
  where id = v_scholar and auth_user_id = (select auth.uid());

  if not found then raise exception 'onboarding_profile_not_owned'; end if;
end;
$$;

revoke all on function public.save_own_onboarding_identity(text, text, boolean) from public, anon;
grant execute on function public.save_own_onboarding_identity(text, text, boolean) to authenticated;

-- Sprint 9B may call this controlled transition only after a verified ORCID has been stored by trusted integration code.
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

  update public.profiles
  set onboarding_status = 'completed',
      onboarding_step = 3,
      onboarding_completed_at = now(),
      updated_at = now()
  where id = v_scholar
    and auth_user_id = (select auth.uid())
    and orcid_id is not null
    and orcid_connected_at is not null;

  if not found then raise exception 'verified_orcid_required'; end if;
end;
$$;

revoke all on function public.complete_own_onboarding_after_verified_identity() from public, anon;
grant execute on function public.complete_own_onboarding_after_verified_identity() to authenticated;
