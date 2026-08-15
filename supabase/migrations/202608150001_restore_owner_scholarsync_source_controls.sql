-- Restore the source-specific owner ScholarSync RPC contract in a new migration.
-- Migration 202608130005 was already recorded remotely before these functions
-- were added to its local file, so PostgREST cannot serve the frontend calls.

create or replace function public.list_owner_scholarsync_sources()
returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'scholarId',p.id,'displayName',p.display_name,'provider',i.provider,'externalId',i.external_id,
    'lastSyncedAt',case when i.provider='scopus' then m.scopus_last_synced_at else m.google_scholar_last_synced_at end,
    'nextSyncAt',case when i.provider='scopus' then m.scopus_next_sync_at else m.google_scholar_next_sync_at end
  ) order by p.display_name,i.provider),'[]'::jsonb)
  from public.profiles p join public.scholar_research_identities i on i.scholar_id=p.id and i.connected=true
  left join public.scholar_metric_summaries m on m.scholar_id=p.id
  where p.status='active' and i.provider in('google_scholar','scopus')
    and exists(select 1 from public.profiles actor where actor.auth_user_id=auth.uid()
      and actor.status='active' and actor.account_role='platform_owner')
$$;
revoke all on function public.list_owner_scholarsync_sources() from public,anon;
grant execute on function public.list_owner_scholarsync_sources() to authenticated;

create or replace function public.unlock_owner_scholar_scholarsync_source(p_scholar_id uuid,p_provider text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid; v_name text;
begin
  if p_provider not in('google_scholar','scopus') then raise exception 'invalid_scholarsync_provider'; end if;
  select p.id into v_actor from public.profiles p where p.auth_user_id=auth.uid()
    and p.status='active' and p.account_role='platform_owner';
  if v_actor is null then raise exception 'owner_authorization_required'; end if;
  select p.display_name into v_name from public.profiles p join public.scholar_research_identities i
    on i.scholar_id=p.id and i.provider=p_provider and i.connected=true
  where p.id=p_scholar_id and p.status='active';
  if v_name is null then raise exception 'connected_scholar_source_required'; end if;
  if p_provider='scopus' then
    update public.scholar_metric_summaries set scopus_next_sync_at=null,updated_at=now() where scholar_id=p_scholar_id;
  else
    update public.scholar_metric_summaries set google_scholar_next_sync_at=null,updated_at=now() where scholar_id=p_scholar_id;
  end if;
  insert into public.scholar_audit_log(actor_user_id,actor_scholar_id,action,target_table,target_id,metadata)
  values(auth.uid(),v_actor,'scholarsync_source_unlocked','scholar_metric_summaries',p_scholar_id::text,
    jsonb_build_object('scholarId',p_scholar_id,'provider',p_provider,'displayName',v_name));
  return jsonb_build_object('scholarId',p_scholar_id,'provider',p_provider,'nextSyncAt',null);
end; $$;
revoke all on function public.unlock_owner_scholar_scholarsync_source(uuid,text) from public,anon;
grant execute on function public.unlock_owner_scholar_scholarsync_source(uuid,text) to authenticated;

create or replace function public.restart_owner_scholar_scholarsync_source_cooldown(p_scholar_id uuid,p_provider text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid; v_name text; v_enabled boolean:=true; v_hours integer:=72; v_next timestamptz;
begin
  if p_provider not in('google_scholar','scopus') then raise exception 'invalid_scholarsync_provider'; end if;
  select p.id into v_actor from public.profiles p where p.auth_user_id=auth.uid()
    and p.status='active' and p.account_role='platform_owner';
  if v_actor is null then raise exception 'owner_authorization_required'; end if;
  select p.display_name into v_name from public.profiles p join public.scholar_research_identities i
    on i.scholar_id=p.id and i.provider=p_provider and i.connected=true
  where p.id=p_scholar_id and p.status='active';
  if v_name is null then raise exception 'connected_scholar_source_required'; end if;
  select coalesce((value_json->>'cooldownEnabled')::boolean,true),greatest(0,least(8760,
    coalesce((value_json->>'cooldownHours')::integer,72))) into v_enabled,v_hours
  from public.platform_settings where key='scholarsync';
  v_enabled:=coalesce(v_enabled,true); v_hours:=coalesce(v_hours,72);
  v_next:=case when v_enabled and v_hours>0 then now()+make_interval(hours=>v_hours) end;
  insert into public.scholar_metric_summaries(scholar_id,updated_at) values(p_scholar_id,now())
  on conflict(scholar_id) do nothing;
  if p_provider='scopus' then
    update public.scholar_metric_summaries set scopus_next_sync_at=v_next,updated_at=now() where scholar_id=p_scholar_id;
  else
    update public.scholar_metric_summaries set google_scholar_next_sync_at=v_next,updated_at=now() where scholar_id=p_scholar_id;
  end if;
  insert into public.scholar_audit_log(actor_user_id,actor_scholar_id,action,target_table,target_id,metadata)
  values(auth.uid(),v_actor,'scholarsync_source_cooldown_restarted','scholar_metric_summaries',p_scholar_id::text,
    jsonb_build_object('scholarId',p_scholar_id,'provider',p_provider,'displayName',v_name,'nextSyncAt',v_next));
  return jsonb_build_object('scholarId',p_scholar_id,'provider',p_provider,'nextSyncAt',v_next);
end; $$;
revoke all on function public.restart_owner_scholar_scholarsync_source_cooldown(uuid,text) from public,anon;
grant execute on function public.restart_owner_scholar_scholarsync_source_cooldown(uuid,text) to authenticated;

notify pgrst,'reload schema';
