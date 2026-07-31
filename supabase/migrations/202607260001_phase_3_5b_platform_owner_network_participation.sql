-- Phase 3.5B follow-up: preserve scholar participation for linked owner/admin accounts.
--
-- The Network directory and owner settings are scholar-owned capabilities. Account role
-- grants additional platform administration capabilities; it must not remove the capabilities
-- of the linked scholar profile.

drop policy if exists network_settings_owner_all
  on public.scholar_network_settings;
drop policy if exists network_settings_owner_select
  on public.scholar_network_settings;
drop policy if exists network_settings_owner_insert
  on public.scholar_network_settings;
drop policy if exists network_settings_owner_update
  on public.scholar_network_settings;

create policy network_settings_owner_select
on public.scholar_network_settings
for select
to authenticated
using (
  exists (
    select 1
    from public.profiles owner_profile
    where owner_profile.id = scholar_network_settings.scholar_id
      and owner_profile.auth_user_id = (select auth.uid())
  )
);

create policy network_settings_owner_insert
on public.scholar_network_settings
for insert
to authenticated
with check (
  exists (
    select 1
    from public.profiles owner_profile
    where owner_profile.id = scholar_network_settings.scholar_id
      and owner_profile.auth_user_id = (select auth.uid())
  )
);

create policy network_settings_owner_update
on public.scholar_network_settings
for update
to authenticated
using (
  exists (
    select 1
    from public.profiles owner_profile
    where owner_profile.id = scholar_network_settings.scholar_id
      and owner_profile.auth_user_id = (select auth.uid())
  )
)
with check (
  exists (
    select 1
    from public.profiles owner_profile
    where owner_profile.id = scholar_network_settings.scholar_id
      and owner_profile.auth_user_id = (select auth.uid())
  )
);

grant select, insert, update on public.scholar_network_settings to authenticated;

comment on policy network_settings_owner_select on public.scholar_network_settings is
  'A linked scholar can read their Network settings regardless of scholar, platform_owner, or platform_admin account role.';
comment on policy network_settings_owner_insert on public.scholar_network_settings is
  'A linked scholar can create their own Network settings row; ownership is resolved through profiles.auth_user_id.';
comment on policy network_settings_owner_update on public.scholar_network_settings is
  'A linked scholar can update only their own Network settings row; USING and WITH CHECK enforce the same ownership mapping.';
