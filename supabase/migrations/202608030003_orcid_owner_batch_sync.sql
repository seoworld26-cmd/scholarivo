-- Forward-only owner batch controls and future daily ORCID synchronization state.

alter table public.profiles
  add column if not exists orcid_last_success_at timestamptz,
  add column if not exists orcid_sync_error text,
  add column if not exists orcid_next_sync_at timestamptz,
  add column if not exists orcid_auto_sync_enabled boolean not null default false;

update public.profiles
set orcid_last_success_at = orcid_last_sync_at
where orcid_last_success_at is null
  and orcid_last_sync_status = 'succeeded'
  and orcid_last_sync_at is not null;

create table if not exists public.orcid_sync_batch_jobs (
  id uuid primary key default gen_random_uuid(),
  requested_by uuid references public.profiles(id) on delete set null,
  mode text not null check (mode in ('selected','all','due')),
  status text not null default 'running' check (status in ('running','succeeded','partial','failed')),
  accounts_selected integer not null default 0 check (accounts_selected >= 0),
  accounts_processed integer not null default 0 check (accounts_processed >= 0),
  accounts_updated integer not null default 0 check (accounts_updated >= 0),
  new_publications_added integer not null default 0 check (new_publications_added >= 0),
  existing_publications_matched integer not null default 0 check (existing_publications_matched >= 0),
  publications_requiring_review integer not null default 0 check (publications_requiring_review >= 0),
  failed_accounts integer not null default 0 check (failed_accounts >= 0),
  started_at timestamptz not null default now(),
  completed_at timestamptz
);

create unique index if not exists orcid_one_running_batch_idx
  on public.orcid_sync_batch_jobs ((status)) where status = 'running';

create table if not exists public.orcid_sync_batch_accounts (
  id uuid primary key default gen_random_uuid(),
  batch_job_id uuid not null references public.orcid_sync_batch_jobs(id) on delete cascade,
  scholar_id uuid not null references public.profiles(id) on delete cascade,
  status text not null check (status in ('pending','running','succeeded','failed','already_running')),
  result jsonb not null default '{}'::jsonb,
  error_code text,
  started_at timestamptz,
  completed_at timestamptz,
  unique (batch_job_id, scholar_id),
  constraint orcid_sync_batch_account_result_object check (jsonb_typeof(result) = 'object')
);

alter table public.orcid_sync_batch_jobs enable row level security;
alter table public.orcid_sync_batch_accounts enable row level security;

revoke all on public.orcid_sync_batch_jobs, public.orcid_sync_batch_accounts from public, anon, authenticated;
grant select on public.orcid_sync_batch_jobs, public.orcid_sync_batch_accounts to authenticated;

do $$ begin
  create policy orcid_sync_batch_jobs_owner_select on public.orcid_sync_batch_jobs
  for select to authenticated using (private.is_platform_owner());
exception when duplicate_object then null; end $$;

do $$ begin
  create policy orcid_sync_batch_accounts_owner_select on public.orcid_sync_batch_accounts
  for select to authenticated using (private.is_platform_owner());
exception when duplicate_object then null; end $$;

create index if not exists orcid_sync_batch_accounts_job_idx
  on public.orcid_sync_batch_accounts(batch_job_id, status);
create index if not exists profiles_orcid_due_idx
  on public.profiles(orcid_next_sync_at)
  where orcid_id is not null and orcid_connected_at is not null and orcid_auto_sync_enabled;

revoke update (orcid_last_success_at, orcid_sync_error, orcid_next_sync_at, orcid_auto_sync_enabled)
  on public.profiles from authenticated;

create or replace function public.claim_orcid_sync(p_scholar_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles p set
    orcid_last_sync_status = 'running',
    orcid_last_sync_at = now(),
    orcid_sync_error = null,
    updated_at = now()
  where p.id = p_scholar_id
    and p.orcid_id is not null
    and p.orcid_connected_at is not null
    and (
      coalesce(p.orcid_last_sync_status, '') <> 'running'
      or p.orcid_last_sync_at < now() - interval '20 minutes'
    );
  return found;
end;
$$;

revoke all on function public.claim_orcid_sync(uuid) from public, anon, authenticated;
grant execute on function public.claim_orcid_sync(uuid) to service_role;

create or replace function public.create_orcid_sync_batch(p_requested_by uuid, p_mode text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare v_id uuid;
begin
  if p_mode not in ('selected','all','due') then raise exception 'invalid_batch_mode'; end if;
  perform pg_advisory_xact_lock(hashtext('scholarivo_orcid_sync_batch'));
  update public.orcid_sync_batch_jobs
  set status = 'failed', completed_at = now()
  where status = 'running' and started_at < now() - interval '2 hours';
  if exists (select 1 from public.orcid_sync_batch_jobs where status = 'running') then
    return null;
  end if;
  insert into public.orcid_sync_batch_jobs(requested_by, mode)
  values (p_requested_by, p_mode) returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.create_orcid_sync_batch(uuid, text) from public, anon, authenticated;
grant execute on function public.create_orcid_sync_batch(uuid, text) to service_role;

notify pgrst, 'reload schema';
