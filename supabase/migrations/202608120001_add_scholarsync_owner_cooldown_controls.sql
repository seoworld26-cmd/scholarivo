-- Owner-controlled ScholarSync cooldown policy and narrow per-scholar unlock.
-- Non-public setting; defaults preserve the existing 72-hour cooldown.

insert into public.platform_settings(key, value_json, public_readable)
values ('scholarsync', '{"cooldownEnabled":true,"cooldownHours":72}'::jsonb, false)
on conflict (key) do nothing;

create or replace function private.is_platform_owner_role()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.auth_user_id = (select auth.uid())
      and p.status = 'active' and p.account_role = 'platform_owner'
  )
$$;
revoke all on function private.is_platform_owner_role() from public, anon;
grant execute on function private.is_platform_owner_role() to authenticated;

create or replace function public.get_owner_scholarsync_settings()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_setting jsonb;
  v_scholars jsonb;
begin
  if not private.is_platform_owner_role() then raise exception 'owner_authorization_required'; end if;
  select coalesce(ps.value_json, '{"cooldownEnabled":true,"cooldownHours":72}'::jsonb)
    into v_setting from public.platform_settings ps where ps.key = 'scholarsync';
  select coalesce(jsonb_agg(jsonb_build_object(
    'scholarId', p.id, 'displayName', p.display_name,
    'googleScholarUserId', i.external_id,
    'lastSyncedAt', m.google_scholar_last_synced_at,
    'nextSyncAt', m.google_scholar_next_sync_at
  ) order by p.display_name, p.id), '[]'::jsonb) into v_scholars
  from public.profiles p
  join public.scholar_research_identities i on i.scholar_id = p.id
    and i.provider = 'google_scholar' and i.connected = true
  left join public.scholar_metric_summaries m on m.scholar_id = p.id
  where p.status = 'active';
  return jsonb_build_object(
    'cooldownEnabled', coalesce((v_setting->>'cooldownEnabled')::boolean, true),
    'cooldownHours', coalesce((v_setting->>'cooldownHours')::integer, 72),
    'scholars', v_scholars
  );
end;
$$;
revoke all on function public.get_owner_scholarsync_settings() from public, anon;
grant execute on function public.get_owner_scholarsync_settings() to authenticated;

create or replace function public.save_owner_scholarsync_settings(
  p_cooldown_enabled boolean,
  p_cooldown_hours integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_actor uuid := private.current_scholar_id();
begin
  if not private.is_platform_owner_role() or v_actor is null then raise exception 'owner_authorization_required'; end if;
  if p_cooldown_enabled is null or p_cooldown_hours is null or p_cooldown_hours < 0 or p_cooldown_hours > 8760
  then raise exception 'invalid_scholarsync_cooldown'; end if;
  insert into public.platform_settings(key, value_json, public_readable, updated_by, updated_at)
  values ('scholarsync', jsonb_build_object('cooldownEnabled', p_cooldown_enabled, 'cooldownHours', p_cooldown_hours), false, v_actor, now())
  on conflict (key) do update set value_json = excluded.value_json, public_readable = false,
    updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  insert into public.scholar_audit_log(actor_user_id, actor_scholar_id, action, target_table, target_id, metadata)
  values ((select auth.uid()), v_actor, 'scholarsync_cooldown_settings_updated', 'platform_settings', 'scholarsync',
    jsonb_build_object('cooldownEnabled', p_cooldown_enabled, 'cooldownHours', p_cooldown_hours));
  return jsonb_build_object('cooldownEnabled', p_cooldown_enabled, 'cooldownHours', p_cooldown_hours);
end;
$$;
revoke all on function public.save_owner_scholarsync_settings(boolean,integer) from public, anon;
grant execute on function public.save_owner_scholarsync_settings(boolean,integer) to authenticated;

create or replace function public.unlock_owner_scholar_scholarsync(p_scholar_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.current_scholar_id();
  v_name text;
begin
  if not private.is_platform_owner_role() or v_actor is null then raise exception 'owner_authorization_required'; end if;
  select p.display_name into v_name
  from public.profiles p
  join public.scholar_research_identities i on i.scholar_id = p.id
    and i.provider = 'google_scholar' and i.connected = true
  where p.id = p_scholar_id and p.status = 'active';
  if not found then raise exception 'scholar_not_eligible_for_scholarsync'; end if;
  update public.scholar_metric_summaries
  set google_scholar_next_sync_at = null, updated_at = now()
  where scholar_id = p_scholar_id;
  insert into public.scholar_audit_log(actor_user_id, actor_scholar_id, action, target_table, target_id, metadata)
  values ((select auth.uid()), v_actor, 'scholarsync_scholar_unlocked', 'scholar_metric_summaries', p_scholar_id::text,
    jsonb_build_object('scholarId', p_scholar_id, 'displayName', v_name));
  return jsonb_build_object('scholarId', p_scholar_id, 'displayName', v_name, 'nextSyncAt', null);
end;
$$;
revoke all on function public.unlock_owner_scholar_scholarsync(uuid) from public, anon;
grant execute on function public.unlock_owner_scholar_scholarsync(uuid) to authenticated;

create or replace function public.restart_owner_scholar_scholarsync_cooldown(p_scholar_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.current_scholar_id();
  v_name text;
  v_setting jsonb;
  v_enabled boolean := true;
  v_hours integer := 72;
  v_next_sync_at timestamptz;
begin
  if not private.is_platform_owner_role() or v_actor is null then raise exception 'owner_authorization_required'; end if;
  select p.display_name into v_name
  from public.profiles p
  join public.scholar_research_identities i on i.scholar_id = p.id
    and i.provider = 'google_scholar' and i.connected = true
  where p.id = p_scholar_id and p.status = 'active';
  if not found then raise exception 'scholar_not_eligible_for_scholarsync'; end if;
  select coalesce(ps.value_json, '{"cooldownEnabled":true,"cooldownHours":72}'::jsonb)
    into v_setting from public.platform_settings ps where ps.key = 'scholarsync';
  v_enabled := coalesce((v_setting->>'cooldownEnabled')::boolean, true);
  v_hours := greatest(0, least(8760, coalesce((v_setting->>'cooldownHours')::integer, 72)));
  v_next_sync_at := case when v_enabled and v_hours > 0 then now() + make_interval(hours => v_hours) else null end;
  insert into public.scholar_metric_summaries(scholar_id, google_scholar_next_sync_at, updated_at)
  values (p_scholar_id, v_next_sync_at, now())
  on conflict (scholar_id) do update set google_scholar_next_sync_at = excluded.google_scholar_next_sync_at, updated_at = now();
  insert into public.scholar_audit_log(actor_user_id, actor_scholar_id, action, target_table, target_id, metadata)
  values ((select auth.uid()), v_actor, 'scholarsync_cooldown_restarted', 'scholar_metric_summaries', p_scholar_id::text,
    jsonb_build_object('scholarId', p_scholar_id, 'displayName', v_name, 'cooldownEnabled', v_enabled,
      'cooldownHours', v_hours, 'nextSyncAt', v_next_sync_at));
  return jsonb_build_object('scholarId', p_scholar_id, 'displayName', v_name, 'nextSyncAt', v_next_sync_at);
end;
$$;
revoke all on function public.restart_owner_scholar_scholarsync_cooldown(uuid) from public, anon;
grant execute on function public.restart_owner_scholar_scholarsync_cooldown(uuid) to authenticated;

notify pgrst, 'reload schema';
