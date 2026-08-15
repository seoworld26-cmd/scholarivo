-- Idempotently bridge valid legacy profile identities into the canonical identity
-- table used by ScholarSync. Existing canonical identities are never overwritten.

create or replace function private.normalize_scopus_author_id(p_value text)
returns text language sql immutable set search_path='' as $$
  select case
    when trim(coalesce(p_value,'')) ~ '^\d{8,12}$' then trim(p_value)
    else substring(trim(coalesce(p_value,'')) from '(?i)(?:authorid)=([0-9]{8,12})')
  end
$$;
revoke all on function private.normalize_scopus_author_id(text) from public,anon,authenticated;

insert into public.scholar_research_identities(
  scholar_id,provider,external_id,profile_url,connected,source
)
select p.id,'google_scholar',trim(p.google_scholar_user_id),trim(p.google_scholar_profile_url),true,'onboarding'
from public.profiles p
where trim(coalesce(p.google_scholar_user_id,'')) ~ '^[A-Za-z0-9_-]{6,64}$'
  and trim(coalesce(p.google_scholar_profile_url,'')) ~
    ('^https://scholar\.google\.com/citations\?[^#]*user='||trim(p.google_scholar_user_id)||'(&|$)')
on conflict(scholar_id,provider) do nothing;

insert into public.scholar_research_identities(
  scholar_id,provider,external_id,profile_url,connected,source
)
select p.id,'scopus',private.normalize_scopus_author_id(p.scopus_profile),
  'https://www.scopus.com/authid/detail.uri?authorId='||private.normalize_scopus_author_id(p.scopus_profile),
  true,'onboarding'
from public.profiles p
where private.normalize_scopus_author_id(p.scopus_profile) is not null
on conflict(scholar_id,provider) do nothing;

update public.scholar_metric_summaries m set has_scopus_profile=true,updated_at=now()
where exists(select 1 from public.scholar_research_identities i where i.scholar_id=m.scholar_id
  and i.provider='scopus' and i.connected=true and i.external_id~'^\d{8,12}$');

create or replace function public.repair_own_legacy_research_identities()
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_scholar_id uuid:=private.current_scholar_id(); v_profile public.profiles%rowtype;
  v_scopus_id text; v_google_repaired boolean:=false; v_scopus_repaired boolean:=false;
begin
  if v_scholar_id is null then raise exception 'authentication_required'; end if;
  select * into v_profile from public.profiles where id=v_scholar_id and auth_user_id=(select auth.uid());
  if not found then raise exception 'profile_not_owned'; end if;
  if trim(coalesce(v_profile.google_scholar_user_id,''))~'^[A-Za-z0-9_-]{6,64}$'
    and trim(coalesce(v_profile.google_scholar_profile_url,''))~
      ('^https://scholar\.google\.com/citations\?[^#]*user='||trim(v_profile.google_scholar_user_id)||'(&|$)')
    and not exists(select 1 from public.scholar_research_identities where scholar_id=v_scholar_id and provider='google_scholar')
  then
    insert into public.scholar_research_identities(scholar_id,provider,external_id,profile_url,connected,source)
    values(v_scholar_id,'google_scholar',trim(v_profile.google_scholar_user_id),trim(v_profile.google_scholar_profile_url),true,'onboarding');
    v_google_repaired:=true;
  end if;
  v_scopus_id:=private.normalize_scopus_author_id(v_profile.scopus_profile);
  if v_scopus_id is not null
    and not exists(select 1 from public.scholar_research_identities where scholar_id=v_scholar_id and provider='scopus')
  then
    insert into public.scholar_research_identities(scholar_id,provider,external_id,profile_url,connected,source)
    values(v_scholar_id,'scopus',v_scopus_id,'https://www.scopus.com/authid/detail.uri?authorId='||v_scopus_id,true,'onboarding');
    insert into public.scholar_metric_summaries(scholar_id,has_scopus_profile,updated_at)
    values(v_scholar_id,true,now()) on conflict(scholar_id) do update set has_scopus_profile=true,updated_at=now();
    v_scopus_repaired:=true;
  end if;
  return jsonb_build_object('googleScholarRepaired',v_google_repaired,'scopusRepaired',v_scopus_repaired);
end; $$;

revoke all on function public.repair_own_legacy_research_identities() from public,anon;
grant execute on function public.repair_own_legacy_research_identities() to authenticated;

create or replace function public.save_own_research_identity_links(p_google_scholar_profile text,p_scopus_profile text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_scholar_id uuid:=private.current_scholar_id(); v_google_url text:=nullif(trim(p_google_scholar_profile),'');
  v_google_id text; v_scopus_id text:=private.normalize_scopus_author_id(p_scopus_profile);
begin
  if v_scholar_id is null then raise exception 'authentication_required'; end if;
  if v_google_url is not null then
    v_google_id:=substring(v_google_url from '(?i)[?&]user=([A-Za-z0-9_-]{6,64})(?:&|$)');
    if v_google_id is null or v_google_url!~*'^https://scholar\.google\.com/citations\?' then
      raise exception 'invalid_google_scholar_profile';
    end if;
    update public.profiles set google_scholar_profile_url='https://scholar.google.com/citations?user='||v_google_id||'&hl=en',
      google_scholar_user_id=v_google_id,updated_at=now()
    where id=v_scholar_id and auth_user_id=(select auth.uid());
    insert into public.scholar_research_identities(scholar_id,provider,external_id,profile_url,connected,source,manually_edited_at)
    values(v_scholar_id,'google_scholar',v_google_id,'https://scholar.google.com/citations?user='||v_google_id||'&hl=en',true,'manual',now())
    on conflict(scholar_id,provider) do update set external_id=excluded.external_id,profile_url=excluded.profile_url,
      connected=true,source='manual',manually_edited_at=now(),updated_at=now();
  end if;
  if nullif(trim(coalesce(p_scopus_profile,'')),'') is not null then
    if v_scopus_id is null then raise exception 'invalid_scopus_profile'; end if;
    update public.profiles set scopus_profile='https://www.scopus.com/authid/detail.uri?authorId='||v_scopus_id,updated_at=now()
    where id=v_scholar_id and auth_user_id=(select auth.uid());
    insert into public.scholar_research_identities(scholar_id,provider,external_id,profile_url,connected,source,manually_edited_at)
    values(v_scholar_id,'scopus',v_scopus_id,'https://www.scopus.com/authid/detail.uri?authorId='||v_scopus_id,true,'manual',now())
    on conflict(scholar_id,provider) do update set external_id=excluded.external_id,profile_url=excluded.profile_url,
      connected=true,source='manual',manually_edited_at=now(),updated_at=now();
    insert into public.scholar_metric_summaries(scholar_id,has_scopus_profile,updated_at)
    values(v_scholar_id,true,now()) on conflict(scholar_id) do update set has_scopus_profile=true,updated_at=now();
  end if;
  return jsonb_build_object('googleScholarUserId',v_google_id,'scopusAuthorId',v_scopus_id);
end; $$;

revoke all on function public.save_own_research_identity_links(text,text) from public,anon;
grant execute on function public.save_own_research_identity_links(text,text) to authenticated;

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
