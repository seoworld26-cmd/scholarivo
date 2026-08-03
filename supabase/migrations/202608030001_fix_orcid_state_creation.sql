-- Forward-only fix: keep OAuth state in the private schema while exposing only
-- two narrowly scoped operations to the Edge Functions' service-role client.

create or replace function public.create_orcid_oauth_state(
  p_state_hash text,
  p_scholar_id uuid,
  p_auth_user_id uuid,
  p_expires_at timestamptz
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_state_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'invalid_orcid_state_hash';
  end if;
  if p_expires_at <= now() or p_expires_at > now() + interval '15 minutes' then
    raise exception 'invalid_orcid_state_expiry';
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = p_scholar_id
      and p.auth_user_id = p_auth_user_id
      and p.onboarding_status <> 'completed'
  ) then
    raise exception 'incomplete_scholar_required';
  end if;

  insert into private.orcid_oauth_states (state_hash, scholar_id, auth_user_id, expires_at)
  values (p_state_hash, p_scholar_id, p_auth_user_id, p_expires_at);
end;
$$;

revoke all on function public.create_orcid_oauth_state(text, uuid, uuid, timestamptz)
  from public, anon, authenticated;
grant execute on function public.create_orcid_oauth_state(text, uuid, uuid, timestamptz)
  to service_role;

create or replace function public.consume_orcid_oauth_state(p_state_hash text)
returns table (scholar_id uuid, auth_user_id uuid)
language sql
security definer
set search_path = ''
as $$
  update private.orcid_oauth_states state
  set used_at = now()
  where state.state_hash = p_state_hash
    and state.used_at is null
    and state.expires_at > now()
  returning state.scholar_id, state.auth_user_id
$$;

revoke all on function public.consume_orcid_oauth_state(text)
  from public, anon, authenticated;
grant execute on function public.consume_orcid_oauth_state(text)
  to service_role;

notify pgrst, 'reload schema';
