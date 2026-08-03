-- Additive ORCID publication synchronization foundation.

alter table public.profiles
  add column if not exists orcid_last_sync_at timestamptz,
  add column if not exists orcid_last_sync_status text,
  add column if not exists orcid_last_sync_result jsonb,
  add column if not exists orcid_excluded_put_codes text[] not null default '{}';

create table if not exists public.orcid_publication_sources (
  id uuid primary key default gen_random_uuid(),
  scholar_id uuid not null references public.profiles(id) on delete cascade,
  publication_record_id uuid not null references public.scholar_content_records(id) on delete cascade,
  orcid_id text not null,
  orcid_put_code text not null,
  source_payload jsonb not null default '{}'::jsonb,
  available boolean not null default true,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  unavailable_at timestamptz,
  constraint orcid_publication_source_payload_object check (jsonb_typeof(source_payload) = 'object'),
  unique (scholar_id, orcid_id, orcid_put_code)
);

create table if not exists public.orcid_sync_runs (
  id uuid primary key default gen_random_uuid(),
  scholar_id uuid not null references public.profiles(id) on delete cascade,
  status text not null check (status in ('succeeded','failed')),
  works_found integer not null default 0 check (works_found >= 0),
  works_added integer not null default 0 check (works_added >= 0),
  works_matched integer not null default 0 check (works_matched >= 0),
  works_updated integer not null default 0 check (works_updated >= 0),
  works_requiring_review integer not null default 0 check (works_requiring_review >= 0),
  started_at timestamptz not null,
  completed_at timestamptz not null default now(),
  error_code text
);

alter table public.orcid_publication_sources enable row level security;
alter table public.orcid_sync_runs enable row level security;

revoke all on public.orcid_publication_sources, public.orcid_sync_runs from public, anon, authenticated;
grant select on public.orcid_publication_sources, public.orcid_sync_runs to authenticated;

do $$ begin
  create policy orcid_publication_sources_owner_select on public.orcid_publication_sources
  for select to authenticated using (scholar_id = private.current_scholar_id());
exception when duplicate_object then null; end $$;

do $$ begin
  create policy orcid_sync_runs_owner_select on public.orcid_sync_runs
  for select to authenticated using (scholar_id = private.current_scholar_id());
exception when duplicate_object then null; end $$;

create index if not exists orcid_publication_sources_record_idx
  on public.orcid_publication_sources(publication_record_id);
create index if not exists orcid_sync_runs_scholar_time_idx
  on public.orcid_sync_runs(scholar_id, completed_at desc);

revoke update (orcid_last_sync_at, orcid_last_sync_status, orcid_last_sync_result, orcid_excluded_put_codes)
  on public.profiles from authenticated;

-- Preserve the full reviewed work set and its import plan when the user confirms.
create or replace function public.confirm_own_orcid_onboarding_review(p_review jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_scholar uuid := private.current_scholar_id();
  v_name text := nullif(trim(p_review->>'fullName'), '');
begin
  if v_scholar is null then raise exception 'scholar_profile_required'; end if;
  if v_name is null then raise exception 'confirmed_full_name_required'; end if;
  update public.profiles p set
    display_name = v_name,
    onboarding_affiliation = nullif(trim(p_review->>'affiliation'), ''),
    onboarding_country = nullif(trim(p_review->>'country'), ''),
    onboarding_research_areas = coalesce(array(select jsonb_array_elements_text(coalesce(p_review->'researchAreas', '[]'::jsonb)) limit 20), '{}'),
    orcid_review_snapshot = coalesce(p.orcid_review_snapshot, '{}'::jsonb) || jsonb_build_object(
      'orcidId', p.orcid_id, 'fullName', v_name,
      'affiliation', coalesce(p_review->>'affiliation', ''), 'country', coalesce(p_review->>'country', ''),
      'researchAreas', coalesce(p_review->'researchAreas', '[]'::jsonb),
      'works', coalesce(p_review->'works', p.orcid_review_snapshot->'works', '[]'::jsonb),
      'connectedAt', p.orcid_connected_at
    ),
    orcid_excluded_put_codes = coalesce(array(
      select original.value->>'putCode'
      from jsonb_array_elements(coalesce(p.orcid_review_snapshot->'works', '[]'::jsonb)) original(value)
      where nullif(original.value->>'putCode', '') is not null
        and not exists (
          select 1 from jsonb_array_elements(coalesce(p_review->'works', '[]'::jsonb)) approved(value)
          where approved.value->>'putCode' = original.value->>'putCode'
        )
    ), '{}'),
    imported_profile_confirmed_at = now(), onboarding_status = 'profile_review_pending', onboarding_step = 3, updated_at = now()
  where p.id = v_scholar and p.auth_user_id = (select auth.uid())
    and p.orcid_id is not null and p.orcid_connected_at is not null and p.onboarding_status <> 'completed';
  if not found then raise exception 'verified_orcid_required'; end if;
end;
$$;

revoke all on function public.confirm_own_orcid_onboarding_review(jsonb) from public, anon;
grant execute on function public.confirm_own_orcid_onboarding_review(jsonb) to authenticated;

notify pgrst, 'reload schema';
