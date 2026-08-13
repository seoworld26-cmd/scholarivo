-- Forward-only repair for canonical Network inclusion and authenticated SyncLens persistence.
-- No scholar/profile/content row is removed and all existing RLS remains enabled.

do $migration$
declare
  v_definition text;
begin
  select pg_get_functiondef('public.search_scholar_network(text,jsonb,text,integer,integer)'::regprocedure)
    into v_definition;
  if position('and p.id <> v_viewer' in v_definition) = 0 then
    raise exception 'unexpected search_scholar_network definition: viewer predicate not found';
  end if;
  v_definition := replace(v_definition, E'\n      and p.id <> v_viewer', '');
  v_definition := replace(v_definition, E'\n      and (nullif(trim(p.designation), '''') is not null or nullif(trim(p.affiliation), '''') is not null)', '');
  v_definition := replace(v_definition, E'\n      and cardinality(ns.research_interests) > 0', '');
  execute v_definition;
end
$migration$;

comment on function public.search_scholar_network(text,jsonb,text,integer,integer) is
'Canonical Network projection. Eligible active, completed scholars require public_enabled and network_visible only; the viewer, empty metrics, public search and indexing settings do not affect Network membership.';

alter table public.scholar_metric_summaries
  add column if not exists google_scholar_last_synced_at timestamptz,
  add column if not exists google_scholar_sync_status text,
  add column if not exists google_scholar_sync_source text,
  add column if not exists google_scholar_sync_error text;

do $migration$
begin
  if not exists (select 1 from pg_constraint where conname = 'metric_google_scholar_sync_status_check') then
    alter table public.scholar_metric_summaries add constraint metric_google_scholar_sync_status_check
      check (google_scholar_sync_status is null or google_scholar_sync_status in ('ready','synced','error'));
  end if;
end
$migration$;

create table if not exists public.scholarsync_sessions (
  id uuid primary key default gen_random_uuid(),
  scholar_id uuid not null references public.profiles(id) on delete cascade,
  challenge_hash text not null check (challenge_hash ~ '^[a-f0-9]{64}$'),
  google_scholar_user_id text not null check (google_scholar_user_id ~ '^[A-Za-z0-9_-]{6,64}$'),
  status text not null default 'pending' check (status in ('pending','consumed','expired')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  consumed_at timestamptz
);

create index if not exists scholarsync_sessions_scholar_pending_idx
  on public.scholarsync_sessions(scholar_id, status, expires_at);

alter table public.scholarsync_sessions enable row level security;
revoke all on public.scholarsync_sessions from public, anon, authenticated;

create or replace function private.mark_google_scholar_identity_ready()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.provider = 'google_scholar' and new.connected then
    insert into public.scholar_metric_summaries(scholar_id, google_scholar_sync_status, updated_at)
    values (new.scholar_id, 'ready', now())
    on conflict (scholar_id) do update set
      google_scholar_sync_status = case
        when public.scholar_metric_summaries.google_scholar_last_synced_at is null then 'ready'
        else public.scholar_metric_summaries.google_scholar_sync_status end,
      updated_at = now();
  end if;
  return new;
end;
$$;

revoke all on function private.mark_google_scholar_identity_ready() from public, anon, authenticated;

drop trigger if exists scholar_google_identity_sync_ready on public.scholar_research_identities;
create trigger scholar_google_identity_sync_ready
after insert or update of connected, external_id, profile_url on public.scholar_research_identities
for each row execute function private.mark_google_scholar_identity_ready();

insert into public.scholar_metric_summaries(scholar_id, google_scholar_sync_status, updated_at)
select i.scholar_id, 'ready', now()
from public.scholar_research_identities i
where i.provider = 'google_scholar' and i.connected
on conflict (scholar_id) do update set
  google_scholar_sync_status = case
    when public.scholar_metric_summaries.google_scholar_last_synced_at is null then 'ready'
    else public.scholar_metric_summaries.google_scholar_sync_status end;

create or replace function public.consume_scholarsync_session(
  p_session_id uuid,
  p_scholar_id uuid,
  p_challenge_hash text,
  p_google_scholar_user_id text,
  p_citation_count bigint,
  p_h_index integer,
  p_i10_index integer,
  p_synced_at timestamptz
)
returns table(citation_count bigint, h_index integer, i10_index integer, last_synced_at timestamptz, sync_status text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.scholarsync_sessions%rowtype;
  v_identity public.scholar_research_identities%rowtype;
begin
  if p_citation_count < 0 or p_h_index < 0 or p_i10_index < 0 then
    raise exception 'invalid_scholarsync_metrics';
  end if;

  select * into v_session from public.scholarsync_sessions
  where id = p_session_id for update;
  if not found or v_session.scholar_id <> p_scholar_id or v_session.status <> 'pending'
    or v_session.expires_at <= now() or v_session.challenge_hash <> p_challenge_hash
  then
    raise exception 'invalid_or_expired_scholarsync_session';
  end if;

  select * into v_identity from public.scholar_research_identities
  where scholar_id = p_scholar_id and provider = 'google_scholar' and connected = true;
  if not found or v_identity.external_id <> p_google_scholar_user_id
    or v_session.google_scholar_user_id <> p_google_scholar_user_id
  then
    raise exception 'scholarsync_identity_mismatch';
  end if;

  insert into public.scholar_metric_summaries(
    scholar_id, citation_count, h_index, i10_index,
    google_scholar_last_synced_at, google_scholar_sync_status,
    google_scholar_sync_source, google_scholar_sync_error, updated_at
  ) values (
    p_scholar_id, p_citation_count, p_h_index, p_i10_index,
    coalesce(p_synced_at, now()), 'synced', 'Scholarivo SyncLens', null, now()
  )
  on conflict (scholar_id) do update set
    citation_count = greatest(coalesce(public.scholar_metric_summaries.citation_count, 0), excluded.citation_count),
    h_index = greatest(coalesce(public.scholar_metric_summaries.h_index, 0), excluded.h_index),
    i10_index = greatest(coalesce(public.scholar_metric_summaries.i10_index, 0), excluded.i10_index),
    google_scholar_last_synced_at = excluded.google_scholar_last_synced_at,
    google_scholar_sync_status = 'synced',
    google_scholar_sync_source = 'Scholarivo SyncLens',
    google_scholar_sync_error = null,
    updated_at = now();

  update public.scholarsync_sessions set status = 'consumed', consumed_at = now()
  where id = p_session_id;

  return query select m.citation_count, m.h_index, m.i10_index,
    m.google_scholar_last_synced_at, m.google_scholar_sync_status
  from public.scholar_metric_summaries m where m.scholar_id = p_scholar_id;
end;
$$;

revoke all on function public.consume_scholarsync_session(uuid,uuid,text,text,bigint,integer,integer,timestamptz) from public, anon, authenticated;
grant execute on function public.consume_scholarsync_session(uuid,uuid,text,text,bigint,integer,integer,timestamptz) to service_role;

create or replace function public.save_own_google_scholar_identity(p_profile_url text, p_user_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_scholar_id uuid := private.current_scholar_id();
  v_url text := trim(coalesce(p_profile_url, ''));
  v_user_id text := trim(coalesce(p_user_id, ''));
begin
  if v_scholar_id is null or v_user_id !~ '^[A-Za-z0-9_-]{6,64}$'
    or v_url !~ ('^https://scholar\.google\.com/citations\?user=' || v_user_id || '(&|$)')
  then raise exception 'invalid_google_scholar_profile'; end if;

  update public.profiles set google_scholar_profile_url = v_url,
    google_scholar_user_id = v_user_id, updated_at = now()
  where id = v_scholar_id and auth_user_id = (select auth.uid());
  if not found then raise exception 'profile_not_owned'; end if;

  insert into public.scholar_research_identities(
    scholar_id, provider, external_id, profile_url, connected, source, manually_edited_at
  ) values (v_scholar_id, 'google_scholar', v_user_id, v_url, true, 'manual', now())
  on conflict (scholar_id, provider) do update set external_id = excluded.external_id,
    profile_url = excluded.profile_url, connected = true, source = 'manual',
    manually_edited_at = now(), updated_at = now();

  insert into public.scholar_metric_summaries(scholar_id, google_scholar_sync_status, updated_at)
  values (v_scholar_id, 'ready', now())
  on conflict (scholar_id) do update set
    google_scholar_sync_status = case
      when public.scholar_metric_summaries.google_scholar_last_synced_at is null then 'ready'
      else public.scholar_metric_summaries.google_scholar_sync_status end,
    updated_at = now();
end;
$$;

revoke all on function public.save_own_google_scholar_identity(text,text) from public, anon;
grant execute on function public.save_own_google_scholar_identity(text,text) to authenticated;
