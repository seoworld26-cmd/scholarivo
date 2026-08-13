-- Forward-only repair for completed scholar accounts left in pending status.
-- Public profile publication remains controlled independently by
-- scholar_public_identity.public_enabled.

create or replace function public.complete_own_onboarding_after_verified_identity()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_scholar uuid := private.current_scholar_id();
begin
  if v_scholar is null then
    raise exception 'scholar_profile_required';
  end if;

  if not exists (
    select 1
    from public.profiles p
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
  set onboarding_status = 'completed',
      onboarding_step = 3,
      onboarding_completed_at = coalesce(onboarding_completed_at, now()),
      status = case when status = 'pending' then 'active' else status end,
      updated_at = now()
  where id = v_scholar
    and auth_user_id = (select auth.uid())
    and onboarding_status <> 'completed';

  if not found then
    raise exception 'onboarding_profile_not_owned';
  end if;
end;
$$;

revoke all on function public.complete_own_onboarding_after_verified_identity() from public, anon;
grant execute on function public.complete_own_onboarding_after_verified_identity() to authenticated;

-- Idempotently repair affected records without naming or special-casing an
-- account. Never reactivate suspended, deactivated, or deleted scholars.
update public.profiles
set status = 'active',
    updated_at = now()
where status = 'pending'
  and onboarding_status = 'completed'
  and onboarding_completed_at is not null;

notify pgrst, 'reload schema';
