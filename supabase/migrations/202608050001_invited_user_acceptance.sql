-- Dedicated, one-time Scholarivo invitation acceptance.
-- Forward-only and additive: existing signup, onboarding, profiles and RLS remain intact.

create table if not exists public.scholar_invitations (
  id uuid primary key default gen_random_uuid(),
  invited_auth_user_id uuid not null references auth.users(id) on delete cascade,
  invited_email extensions.citext not null,
  invited_by_scholar_id uuid not null references public.profiles(id) on delete restrict,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'expired', 'revoked')),
  expires_at timestamptz not null,
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint scholar_invitations_one_record_per_auth_user unique (invited_auth_user_id),
  constraint scholar_invitations_expiry_after_creation check (expires_at > created_at),
  constraint scholar_invitations_accepted_consistency check (
    (status = 'accepted' and accepted_at is not null)
    or (status <> 'accepted' and accepted_at is null)
  )
);

create index if not exists scholar_invitations_status_expiry_idx
  on public.scholar_invitations(status, expires_at);

alter table public.scholar_invitations enable row level security;
revoke all on public.scholar_invitations from public, anon, authenticated;
grant select on public.scholar_invitations to authenticated;

drop policy if exists scholar_invitations_owner_read on public.scholar_invitations;
create policy scholar_invitations_owner_read on public.scholar_invitations
  for select to authenticated
  using (private.is_platform_owner());

create or replace function public.register_scholar_invitation(
  p_invited_auth_user_id uuid,
  p_invited_by_scholar_id uuid,
  p_expires_at timestamptz
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
begin
  if p_expires_at <= now() then
    raise exception 'invalid_invitation_expiry';
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = p_invited_by_scholar_id
      and p.status = 'active'
      and p.account_role in ('platform_owner', 'platform_admin')
  ) then
    raise exception 'owner_authorization_required';
  end if;

  select lower(trim(coalesce(u.email, ''))) into v_email
  from auth.users u where u.id = p_invited_auth_user_id;
  if coalesce(v_email, '') = '' then
    raise exception 'invited_user_required';
  end if;

  insert into public.scholar_invitations(
    invited_auth_user_id, invited_email, invited_by_scholar_id,
    status, expires_at, accepted_at, updated_at
  ) values (
    p_invited_auth_user_id, v_email, p_invited_by_scholar_id,
    'pending', p_expires_at, null, now()
  )
  on conflict (invited_auth_user_id) do update set
    invited_email = excluded.invited_email,
    invited_by_scholar_id = excluded.invited_by_scholar_id,
    status = 'pending',
    expires_at = excluded.expires_at,
    accepted_at = null,
    updated_at = now();
end;
$$;
revoke all on function public.register_scholar_invitation(uuid,uuid,timestamptz) from public, anon, authenticated;
grant execute on function public.register_scholar_invitation(uuid,uuid,timestamptz) to service_role;

create or replace function public.get_own_invitation_acceptance()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_invitation public.scholar_invitations%rowtype;
  v_auth_email text;
begin
  if v_user_id is null then
    return jsonb_build_object('status', 'authentication_required');
  end if;
  select * into v_invitation
  from public.scholar_invitations i
  where i.invited_auth_user_id = v_user_id;
  if not found then
    return jsonb_build_object('status', 'invitation_required');
  end if;

  select lower(trim(coalesce(u.email, ''))) into v_auth_email
  from auth.users u where u.id = v_user_id;
  if v_auth_email = '' or v_auth_email <> lower(v_invitation.invited_email::text) then
    return jsonb_build_object('status', 'invitation_mismatch');
  end if;
  if v_invitation.status = 'accepted' then
    return jsonb_build_object('status', 'invitation_reused');
  end if;
  if v_invitation.status <> 'pending' then
    return jsonb_build_object('status', 'invitation_' || v_invitation.status);
  end if;
  if v_invitation.expires_at <= now() then
    return jsonb_build_object('status', 'invitation_expired');
  end if;
  if not exists (
    select 1 from public.profiles p where p.auth_user_id = v_user_id
  ) then
    return jsonb_build_object('status', 'profile_required');
  end if;
  return jsonb_build_object('status', 'pending');
end;
$$;
revoke all on function public.get_own_invitation_acceptance() from public, anon;
grant execute on function public.get_own_invitation_acceptance() to authenticated;

create or replace function public.accept_own_invitation()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_invitation public.scholar_invitations%rowtype;
  v_auth_email text;
begin
  if v_user_id is null then
    return jsonb_build_object('status', 'authentication_required');
  end if;
  select * into v_invitation
  from public.scholar_invitations i
  where i.invited_auth_user_id = v_user_id
  for update;
  if not found then
    return jsonb_build_object('status', 'invitation_required');
  end if;

  select lower(trim(coalesce(u.email, ''))) into v_auth_email
  from auth.users u where u.id = v_user_id;
  if v_auth_email = '' or v_auth_email <> lower(v_invitation.invited_email::text) then
    return jsonb_build_object('status', 'invitation_mismatch');
  end if;
  if v_invitation.status = 'accepted' then
    return jsonb_build_object('status', 'invitation_reused');
  end if;
  if v_invitation.status <> 'pending' then
    return jsonb_build_object('status', 'invitation_' || v_invitation.status);
  end if;
  if v_invitation.expires_at <= now() then
    update public.scholar_invitations
      set status = 'expired', updated_at = now()
      where id = v_invitation.id;
    return jsonb_build_object('status', 'invitation_expired');
  end if;
  if not exists (
    select 1 from public.profiles p where p.auth_user_id = v_user_id
  ) then
    return jsonb_build_object('status', 'profile_required');
  end if;

  update public.scholar_invitations
    set status = 'accepted', accepted_at = now(), updated_at = now()
    where id = v_invitation.id and status = 'pending';
  return jsonb_build_object('status', 'accepted');
end;
$$;
revoke all on function public.accept_own_invitation() from public, anon;
grant execute on function public.accept_own_invitation() to authenticated;
