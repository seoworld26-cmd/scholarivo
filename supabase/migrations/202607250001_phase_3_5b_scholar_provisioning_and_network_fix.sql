-- Scholarivo Phase 3.5B: additive scholar provisioning, public identity, and Network repair.
-- The Phase 3.5 foundation is already applied. This migration preserves all stable scholar IDs,
-- content, visibility meanings, RLS policies, slug history, and owner-role protections.

create or replace function private.suggest_initial_scholar_slug(
  p_display_name text,
  p_scholar_id uuid
)
returns extensions.citext
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_base text;
  v_candidate text;
  v_suffix integer := 1;
begin
  v_name := regexp_replace(
    lower(trim(coalesce(p_display_name, 'scholar'))),
    '^(dr|doctor|prof|professor|mr|mrs|ms)[.]?[[:space:]]+',
    '',
    'i'
  );
  v_base := trim(both '-' from regexp_replace(v_name, '[^a-z0-9]+', '-', 'g'));
  v_base := left(v_base, 50);
  if length(v_base) < 3 or v_base in (
    'admin','api','auth','awards','blog','contact','dataset','datasets','diagnostics',
    'experience','gallery','login','metrics','network','owner','pricing','profile',
    'projects','publications','research','research-intelligence','settings','signin',
    'signup','sris','teaching','timeline'
  ) then
    v_base := 'scholar-' || left(replace(p_scholar_id::text, '-', ''), 10);
  end if;
  v_candidate := v_base;
  loop
    exit when not exists (
      select 1 from public.scholar_public_identity i
      where i.public_slug = v_candidate::extensions.citext
        and i.scholar_id <> p_scholar_id
    ) and not exists (
      select 1 from public.scholar_slug_history h
      where h.old_slug = v_candidate::extensions.citext
    );
    v_suffix := v_suffix + 1;
    v_candidate := left(v_base, 70 - length(v_suffix::text)) || '-' || v_suffix::text;
  end loop;
  return v_candidate::extensions.citext;
end;
$$;
revoke all on function private.suggest_initial_scholar_slug(text,uuid) from public, anon, authenticated;

alter table public.scholar_public_identity
  drop constraint if exists scholar_public_slug_format;
alter table public.scholar_public_identity
  add constraint scholar_public_slug_format check (
    public_slug::text ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'
    and length(public_slug::text) between 3 and 80
    and lower(public_slug::text) not in (
      'admin','api','auth','awards','blog','contact','dataset','datasets','diagnostics',
      'experience','gallery','login','metrics','network','owner','pricing','profile',
      'projects','publications','research','research-intelligence','settings','signin',
      'signup','sris','teaching','timeline'
    )
  );

create or replace function public.is_public_slug_available(p_slug text, p_for_scholar uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    p_for_scholar = private.current_scholar_id()
    and lower(trim(p_slug)) ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'
    and length(lower(trim(p_slug))) between 3 and 80
    and lower(trim(p_slug)) not in (
      'admin','api','auth','awards','blog','contact','dataset','datasets','diagnostics',
      'experience','gallery','login','metrics','network','owner','pricing','profile',
      'projects','publications','research','research-intelligence','settings','signin',
      'signup','sris','teaching','timeline'
    )
    and not exists (
      select 1 from public.scholar_public_identity i
      where i.public_slug = lower(trim(p_slug))::extensions.citext
        and i.scholar_id <> p_for_scholar
    )
    and not exists (
      select 1 from public.scholar_slug_history h
      where h.old_slug = lower(trim(p_slug))::extensions.citext
    )
$$;
revoke all on function public.is_public_slug_available(text,uuid) from public, anon;
grant execute on function public.is_public_slug_available(text,uuid) to authenticated;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile_id uuid;
  v_requested_name text := nullif(trim(coalesce(
    new.raw_user_meta_data->>'display_name',
    new.raw_user_meta_data->>'full_name'
  )), '');
  v_email_local text := split_part(coalesce(new.email, ''), '@', 1);
begin
  insert into public.profiles(
    auth_user_id, display_name, status, onboarding_status, email_verified_at
  ) values (
    new.id,
    coalesce(v_requested_name, 'Scholar'),
    'pending',
    'not_started',
    new.email_confirmed_at
  )
  on conflict (auth_user_id) do update
    set display_name = case
          when v_requested_name is not null
            and (
              trim(public.profiles.display_name) = ''
              or public.profiles.display_name = 'Scholar'
              or lower(public.profiles.display_name) = lower(v_email_local)
            )
          then v_requested_name
          else public.profiles.display_name
        end,
        email_verified_at = excluded.email_verified_at,
        updated_at = now()
  returning id into v_profile_id;

  insert into public.scholar_public_identity(
    scholar_id, public_slug, public_enabled, network_visible,
    allow_public_search, allow_search_engine_indexing
  ) values (
    v_profile_id,
    private.suggest_initial_scholar_slug(coalesce(v_requested_name, 'Scholar'), v_profile_id),
    false, false, false, false
  )
  on conflict (scholar_id) do nothing;

  insert into public.scholar_visibility_settings(scholar_id, settings_json)
  values (
    v_profile_id,
    '{
      "fieldAudience":{
        "profilePhoto":"public","designation":"public","biography":"public",
        "institution":"public","country":"public","researchInterests":"public",
        "hIndex":"public","i10Index":"public","citations":"public",
        "scopus":"public","orcid":"public"
      },
      "pageAudience":{"publications":"public"}
    }'::jsonb
  )
  on conflict (scholar_id) do nothing;

  insert into public.scholar_network_settings(
    scholar_id, allow_research_discovery, allow_institution_discovery,
    allow_collaboration_discovery, allow_recommendation_matching
  ) values (v_profile_id, false, false, false, false)
  on conflict (scholar_id) do nothing;
  return new;
end;
$$;
revoke execute on function public.handle_new_auth_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert or update of email_confirmed_at, raw_user_meta_data on auth.users
  for each row execute procedure public.handle_new_auth_user();

-- Idempotently repair missing child rows for Auth users provisioned before this correction.
update public.profiles p
set email_verified_at = u.email_confirmed_at,
    updated_at = case
      when p.email_verified_at is distinct from u.email_confirmed_at then now()
      else p.updated_at
    end
from auth.users u
where p.auth_user_id = u.id
  and p.email_verified_at is distinct from u.email_confirmed_at;

insert into public.scholar_public_identity(
  scholar_id, public_slug, public_enabled, network_visible,
  allow_public_search, allow_search_engine_indexing
)
select
  p.id,
  private.suggest_initial_scholar_slug(p.display_name, p.id),
  false, false, false, false
from public.profiles p
where not exists (
  select 1 from public.scholar_public_identity i where i.scholar_id = p.id
)
on conflict (scholar_id) do nothing;

insert into public.scholar_visibility_settings(scholar_id, settings_json)
select p.id, '{
  "fieldAudience":{
    "profilePhoto":"public","designation":"public","biography":"public",
    "institution":"public","country":"public","researchInterests":"public",
    "hIndex":"public","i10Index":"public","citations":"public",
    "scopus":"public","orcid":"public"
  },
  "pageAudience":{"publications":"public"}
}'::jsonb
from public.profiles p
where not exists (
  select 1 from public.scholar_visibility_settings v where v.scholar_id = p.id
)
on conflict (scholar_id) do nothing;

insert into public.scholar_network_settings(
  scholar_id, allow_research_discovery, allow_institution_discovery,
  allow_collaboration_discovery, allow_recommendation_matching
)
select p.id, false, false, false, false
from public.profiles p
where not exists (
  select 1 from public.scholar_network_settings n where n.scholar_id = p.id
)
on conflict (scholar_id) do nothing;

-- Staging-only repair for the one existing Sarah Hassan Auth account. The lookup must resolve
-- to zero or one stable profile; ambiguity aborts the migration rather than guessing.
do $$
declare
  v_sarah_id uuid;
  v_matches integer;
begin
  select count(*), (array_agg(p.id order by p.created_at))[1]
  into v_matches, v_sarah_id
  from public.profiles p
  join auth.users u on u.id = p.auth_user_id
  where lower(trim(p.display_name)) = 'sarah hassan'
     or lower(trim(coalesce(
       u.raw_user_meta_data->>'display_name',
       u.raw_user_meta_data->>'full_name',
       ''
     ))) = 'sarah hassan'
     or lower(split_part(coalesce(u.email, ''), '@', 1)) = 'seoworld26';

  if v_matches > 1 then
    raise exception 'phase_3_5b_sarah_identity_ambiguous';
  end if;
  if v_matches = 1 then
    if exists (
      select 1 from public.scholar_public_identity i
      where i.public_slug = 'sarah-hassan'::extensions.citext
        and i.scholar_id <> v_sarah_id
    ) or exists (
      select 1 from public.scholar_slug_history h
      where h.old_slug = 'sarah-hassan'::extensions.citext
        and h.scholar_id <> v_sarah_id
    ) then
      raise exception 'phase_3_5b_sarah_slug_owned_by_another_scholar';
    end if;

    update public.profiles
    set display_name = 'Sarah Hassan',
        status = 'active',
        onboarding_status = 'completed',
        updated_at = now()
    where id = v_sarah_id;

    insert into public.scholar_public_identity(
      scholar_id, public_slug, public_enabled, network_visible,
      allow_public_search, allow_search_engine_indexing
    ) values (
      v_sarah_id, 'sarah-hassan', false, false, false, false
    )
    on conflict (scholar_id) do update
      set public_slug = excluded.public_slug,
          updated_at = now();

    insert into public.scholar_visibility_settings(scholar_id, settings_json)
    values (v_sarah_id, '{}'::jsonb)
    on conflict (scholar_id) do nothing;

    insert into public.scholar_network_settings(
      scholar_id, allow_research_discovery, allow_institution_discovery,
      allow_collaboration_discovery, allow_recommendation_matching
    ) values (v_sarah_id, false, false, false, false)
    on conflict (scholar_id) do nothing;
  end if;
end;
$$;

create or replace function private.is_active_network_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.auth_user_id = (select auth.uid())
      and p.status = 'active'
      and p.onboarding_status = 'completed'
  ) and coalesce((
    select case lower(coalesce(ps.value_json->>'networkEnabled', 'false'))
      when 'true' then true
      when '1' then true
      else false
    end
    from public.platform_settings ps
    where ps.key = 'scholar_network'
  ), false)
$$;
revoke all on function private.is_active_network_member() from public, anon;
grant execute on function private.is_active_network_member() to authenticated;

create or replace function public.save_own_scholar_public_settings(
  p_slug text,
  p_public_enabled boolean,
  p_network_visible boolean,
  p_allow_public_search boolean,
  p_allow_search_engine_indexing boolean,
  p_visibility jsonb,
  p_network jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_scholar_id uuid := private.current_scholar_id();
  v_slug text := lower(trim(coalesce(p_slug, '')));
begin
  if v_scholar_id is null then
    raise exception 'authenticated_scholar_required' using errcode = '42501';
  end if;
  if not public.is_public_slug_available(v_slug, v_scholar_id) then
    raise exception 'public_slug_unavailable' using errcode = '23505';
  end if;

  insert into public.scholar_public_identity(
    scholar_id, public_slug, public_enabled, network_visible,
    allow_public_search, allow_search_engine_indexing, updated_at
  ) values (
    v_scholar_id, v_slug, coalesce(p_public_enabled, false),
    coalesce(p_network_visible, false) and coalesce(p_public_enabled, false),
    coalesce(p_allow_public_search, false) and coalesce(p_public_enabled, false),
    coalesce(p_allow_search_engine_indexing, false) and coalesce(p_public_enabled, false),
    now()
  )
  on conflict (scholar_id) do update set
    public_slug = excluded.public_slug,
    public_enabled = excluded.public_enabled,
    network_visible = excluded.network_visible,
    allow_public_search = excluded.allow_public_search,
    allow_search_engine_indexing = excluded.allow_search_engine_indexing,
    updated_at = now();

  insert into public.scholar_visibility_settings(
    scholar_id, settings_json, updated_at
  ) values (
    v_scholar_id,
    case when jsonb_typeof(coalesce(p_visibility, '{}'::jsonb)) = 'object'
      then coalesce(p_visibility, '{}'::jsonb) else '{}'::jsonb end,
    now()
  )
  on conflict (scholar_id) do update set
    settings_json = excluded.settings_json,
    version = public.scholar_visibility_settings.version + 1,
    updated_at = now();

  insert into public.scholar_network_settings(
    scholar_id, allow_research_discovery, allow_institution_discovery,
    allow_collaboration_discovery, allow_recommendation_matching,
    primary_research_field, secondary_research_fields, research_interests,
    methods, industries, collaboration_enabled, collaboration_interests,
    collaboration_summary, collaboration_visibility, card_configuration, updated_at
  ) values (
    v_scholar_id,
    coalesce((p_network->>'allowResearchInterestDiscovery')::boolean, false),
    coalesce((p_network->>'allowInstitutionDiscovery')::boolean, false),
    coalesce((p_network->>'allowCollaborationDiscovery')::boolean, false),
    coalesce((p_network->>'allowRecommendationMatching')::boolean, false),
    nullif(trim(p_network->>'primaryResearchField'), ''),
    array(select jsonb_array_elements_text(coalesce(p_network->'secondaryResearchFields', '[]'::jsonb))),
    array(select jsonb_array_elements_text(coalesce(p_network->'highlightedInterests', '[]'::jsonb))),
    array(select jsonb_array_elements_text(coalesce(p_network->'methodologicalExpertise', '[]'::jsonb))),
    array(select jsonb_array_elements_text(coalesce(p_network->'industryExpertise', '[]'::jsonb))),
    coalesce((p_network#>>'{collaboration,available}')::boolean, false),
    array(select jsonb_array_elements_text(coalesce(p_network#>'{collaboration,interests}', '[]'::jsonb))),
    nullif(trim(p_network#>>'{collaboration,summary}'), ''),
    case p_network#>>'{collaboration,visibility}'
      when 'public' then 'public'::public.scholar_visibility
      when 'private' then 'private'::public.scholar_visibility
      else 'network'::public.scholar_visibility
    end,
    case when jsonb_typeof(coalesce(p_network->'card', '{}'::jsonb)) = 'object'
      then coalesce(p_network->'card', '{}'::jsonb) else '{}'::jsonb end,
    now()
  )
  on conflict (scholar_id) do update set
    allow_research_discovery = excluded.allow_research_discovery,
    allow_institution_discovery = excluded.allow_institution_discovery,
    allow_collaboration_discovery = excluded.allow_collaboration_discovery,
    allow_recommendation_matching = excluded.allow_recommendation_matching,
    primary_research_field = excluded.primary_research_field,
    secondary_research_fields = excluded.secondary_research_fields,
    research_interests = excluded.research_interests,
    methods = excluded.methods,
    industries = excluded.industries,
    collaboration_enabled = excluded.collaboration_enabled,
    collaboration_interests = excluded.collaboration_interests,
    collaboration_summary = excluded.collaboration_summary,
    collaboration_visibility = excluded.collaboration_visibility,
    card_configuration = excluded.card_configuration,
    updated_at = now();

  return jsonb_build_object(
    'scholarId', v_scholar_id,
    'publicSlug', v_slug,
    'publicEnabled', coalesce(p_public_enabled, false),
    'networkVisible', coalesce(p_network_visible, false) and coalesce(p_public_enabled, false)
  );
end;
$$;
revoke all on function public.save_own_scholar_public_settings(text,boolean,boolean,boolean,boolean,jsonb,jsonb) from public, anon;
grant execute on function public.save_own_scholar_public_settings(text,boolean,boolean,boolean,boolean,jsonb,jsonb) to authenticated;

create or replace function public.resolve_scholar_bundle(p_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_target uuid;
  v_viewer uuid := private.current_scholar_id();
  v_audience text := 'public';
  v_visibility jsonb := '{}'::jsonb;
  v_result jsonb;
begin
  select p.id into v_target
  from public.profiles p
  join public.scholar_public_identity i on i.scholar_id = p.id
  where i.public_slug = lower(trim(p_slug))::extensions.citext
    and p.status = 'active'
    and (i.public_enabled or p.id = v_viewer)
  limit 1;
  if v_target is null then return null; end if;
  if v_viewer = v_target then
    v_audience := 'owner';
  elsif private.is_active_network_member() then
    v_audience := 'network';
  end if;
  select coalesce(v.settings_json, '{}'::jsonb) into v_visibility
  from public.scholar_visibility_settings v where v.scholar_id = v_target;
  select jsonb_build_object(
    'audience', v_audience,
    'identity', jsonb_build_object(
      'id', p.id, 'publicSlug', i.public_slug, 'displayName', p.display_name,
      'status', p.status, 'publicEnabled', i.public_enabled,
      'networkVisible', i.network_visible, 'allowPublicSearch', i.allow_public_search,
      'allowSearchEngineIndexing', i.allow_search_engine_indexing,
      'createdAt', i.created_at, 'updatedAt', greatest(p.updated_at, i.updated_at)
    ),
    'visibility', case when v_audience = 'owner' then v_visibility else '{}'::jsonb end,
    'profile', jsonb_strip_nulls(jsonb_build_object(
      'fullName', p.display_name,
      'profilePhotoUrl', case when v_audience = 'owner' or private.can_view_visibility(v_visibility#>>'{fieldAudience,profilePhoto}', v_audience) then p.profile_photo_url end,
      'designation', case when v_audience = 'owner' or private.can_view_visibility(v_visibility#>>'{fieldAudience,designation}', v_audience) then p.designation end,
      'affiliation', case when v_audience = 'owner' or private.can_view_visibility(v_visibility#>>'{fieldAudience,institution}', v_audience) then p.affiliation end,
      'country', case when v_audience = 'owner' or private.can_view_visibility(v_visibility#>>'{fieldAudience,country}', v_audience) then p.country end,
      'longBio', case when v_audience = 'owner' or private.can_view_visibility(v_visibility#>>'{fieldAudience,biography}', v_audience) then p.biography end
    )),
    'networkProfile', case when v_audience in ('network','owner') then jsonb_build_object(
      'primaryResearchField', ns.primary_research_field,
      'secondaryResearchFields', case when v_audience = 'owner' or ns.allow_research_discovery then ns.secondary_research_fields else '{}'::text[] end,
      'highlightedInterests', case when v_audience = 'owner' or ns.allow_research_discovery then ns.research_interests else '{}'::text[] end,
      'methodologicalExpertise', case when v_audience = 'owner' or ns.allow_research_discovery then ns.methods else '{}'::text[] end,
      'industryExpertise', case when v_audience = 'owner' or ns.allow_research_discovery then ns.industries else '{}'::text[] end,
      'collaboration', case when v_audience = 'owner' or (
        ns.allow_collaboration_discovery
        and private.can_view_visibility(ns.collaboration_visibility::text, v_audience)
      ) then jsonb_build_object(
        'available', ns.collaboration_enabled, 'interests', ns.collaboration_interests,
        'summary', ns.collaboration_summary, 'visibility', ns.collaboration_visibility
      ) else '{}'::jsonb end
    ) else '{}'::jsonb end,
    'metrics', coalesce((
      select to_jsonb(ms) - 'scholar_id'
      from public.scholar_metric_summaries ms
      where ms.scholar_id = v_target
        and (v_audience = 'owner'
          or ms.metric_visibility = 'public'
          or ms.metric_visibility = 'network' and v_audience = 'network')
    ), '{}'::jsonb),
    'content', coalesce((
      select jsonb_object_agg(grouped.content_type, grouped.rows)
      from (
        select c.content_type, jsonb_agg(c.payload order by c.created_at, c.id) as rows
        from public.scholar_content_records c
        where c.scholar_id = v_target
          and (v_audience = 'owner' or c.publication_status = 'published')
          and (
            v_audience = 'owner'
            or c.visibility = 'public'
            or c.visibility = 'network' and v_audience = 'network'
          )
        group by c.content_type
      ) grouped
    ), '{}'::jsonb)
  ) into v_result
  from public.profiles p
  join public.scholar_public_identity i on i.scholar_id = p.id
  left join public.scholar_network_settings ns on ns.scholar_id = p.id
  where p.id = v_target;
  return v_result;
end;
$$;
revoke all on function public.resolve_scholar_bundle(text) from public;
grant execute on function public.resolve_scholar_bundle(text) to anon, authenticated;

create or replace function public.search_scholar_network(
  p_query text default '',
  p_filters jsonb default '{}'::jsonb,
  p_sort text default 'recommended',
  p_limit integer default 12,
  p_offset integer default 0
)
returns table (
  scholar_id uuid,
  public_slug text,
  display_name text,
  profile_photo_url text,
  designation text,
  affiliation text,
  country text,
  research_fields text[],
  research_interests text[],
  methods text[],
  industries text[],
  collaboration_interests text[],
  collaboration_available boolean,
  h_index integer,
  i10_index integer,
  citation_count bigint,
  publication_count integer,
  has_scopus_profile boolean,
  has_orcid_profile boolean,
  recommendation_score integer,
  recommendation_reasons text[],
  updated_at timestamptz,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_viewer uuid := private.current_scholar_id();
  v_query text := left(
    regexp_replace(lower(trim(coalesce(p_query, ''))), '[[:space:][:punct:]]+', ' ', 'g'),
    100
  );
  v_limit integer := greatest(1, least(coalesce(p_limit, 12), 24));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
begin
  if not private.is_active_network_member() then
    raise exception 'network_access_required' using errcode = '42501';
  end if;
  return query
  with viewer as (
    select
      coalesce(ns.allow_recommendation_matching, false) as allow_recommendation_matching,
      coalesce(array_remove(array_prepend(ns.primary_research_field, ns.secondary_research_fields), null), '{}'::text[]) as research_fields,
      coalesce(ns.research_interests, '{}'::text[]) as research_interests,
      coalesce(ns.methods, '{}'::text[]) as methods
    from public.profiles viewer_profile
    left join public.scholar_network_settings ns on ns.scholar_id = viewer_profile.id
    where viewer_profile.id = v_viewer
  ), eligible as (
    select
      p.id as scholar_id,
      i.public_slug::text as public_slug,
      p.display_name as display_name,
      case when private.can_view_visibility(vs.settings_json#>>'{fieldAudience,profilePhoto}', 'network') then p.profile_photo_url end as profile_photo_url,
      case when ns.allow_institution_discovery and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,designation}', 'network') then p.designation end as designation,
      case when ns.allow_institution_discovery and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,institution}', 'network') then p.affiliation end as affiliation,
      case when ns.allow_institution_discovery and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,country}', 'network') then p.country end as country,
      case when ns.allow_research_discovery and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,researchInterests}', 'network')
        then array_remove(array_prepend(ns.primary_research_field, ns.secondary_research_fields), null)
        else '{}'::text[] end as research_fields,
      case when ns.allow_research_discovery and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,researchInterests}', 'network')
        then ns.research_interests else '{}'::text[] end as research_interests,
      case when ns.allow_research_discovery and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,researchInterests}', 'network')
        then ns.methods else '{}'::text[] end as methods,
      case when ns.allow_research_discovery and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,researchInterests}', 'network')
        then ns.industries else '{}'::text[] end as industries,
      case when ns.allow_collaboration_discovery and ns.collaboration_visibility in ('public','network')
        then ns.collaboration_interests else '{}'::text[] end as collaboration_interests,
      ns.allow_collaboration_discovery and ns.collaboration_enabled
        and ns.collaboration_visibility in ('public','network') as collaboration_available,
      case when ms.metric_visibility in ('public','network') and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,hIndex}', 'network') then ms.h_index end as h_index,
      case when ms.metric_visibility in ('public','network') and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,i10Index}', 'network') then ms.i10_index end as i10_index,
      case when ms.metric_visibility in ('public','network') and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,citations}', 'network') then ms.citation_count end as citation_count,
      case when ms.metric_visibility in ('public','network') and private.can_view_visibility(vs.settings_json#>>'{pageAudience,publications}', 'network') then ms.publication_count end as publication_count,
      coalesce(ms.has_scopus_profile, false) and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,scopus}', 'network') as has_scopus_profile,
      coalesce(ms.has_orcid_profile, false) and private.can_view_visibility(vs.settings_json#>>'{fieldAudience,orcid}', 'network') as has_orcid_profile,
      case when ns.allow_recommendation_matching and v.allow_recommendation_matching then
        cardinality(array(select lower(x) from unnest(ns.research_interests) x intersect select lower(x) from unnest(v.research_interests) x)) * 8
        + cardinality(array(select lower(x) from unnest(array_remove(array_prepend(ns.primary_research_field, ns.secondary_research_fields), null)) x intersect select lower(x) from unnest(v.research_fields) x)) * 7
        + cardinality(array(select lower(x) from unnest(ns.methods) x intersect select lower(x) from unnest(v.methods) x)) * 4
        + case when ns.collaboration_enabled and ns.allow_collaboration_discovery then 3 else 0 end
      else 0 end as recommendation_score,
      case when ns.allow_recommendation_matching and v.allow_recommendation_matching then array_remove(array[
        case when cardinality(array(select lower(x) from unnest(ns.research_interests) x intersect select lower(x) from unnest(v.research_interests) x)) > 0 then 'Shared research interests' end,
        case when cardinality(array(select lower(x) from unnest(array_remove(array_prepend(ns.primary_research_field, ns.secondary_research_fields), null)) x intersect select lower(x) from unnest(v.research_fields) x)) > 0 then 'Related research field' end,
        case when ns.collaboration_enabled and ns.allow_collaboration_discovery then 'Open to academic collaboration' end
      ], null) else '{}'::text[] end as recommendation_reasons,
      greatest(p.updated_at, i.updated_at, ns.updated_at, coalesce(ms.updated_at, p.updated_at)) as updated_at
    from public.profiles p
    join public.scholar_public_identity i on i.scholar_id = p.id
    join public.scholar_network_settings ns on ns.scholar_id = p.id
    left join public.scholar_visibility_settings vs on vs.scholar_id = p.id
    cross join viewer v
    left join public.scholar_metric_summaries ms on ms.scholar_id = p.id
    where p.status = 'active'
      and p.onboarding_status = 'completed'
      and i.public_enabled
      and i.network_visible
      and length(trim(p.display_name)) > 0
      and (nullif(trim(p.designation), '') is not null or nullif(trim(p.affiliation), '') is not null)
      and cardinality(ns.research_interests) > 0
      and p.id <> v_viewer
      and not p.is_test_account
  ), filtered as (
    select e.*
    from eligible e
    where (
      v_query = ''
      or regexp_replace(lower(concat_ws(' ', e.display_name, e.designation, e.affiliation, e.country,
          array_to_string(e.research_fields, ' '), array_to_string(e.research_interests, ' '),
          array_to_string(e.methods, ' '), array_to_string(e.industries, ' '),
          array_to_string(e.collaboration_interests, ' '))),
        '[[:space:][:punct:]]+', ' ', 'g') like '%' || v_query || '%'
    )
    and (nullif(p_filters->>'country','') is null or lower(e.country) = lower(p_filters->>'country'))
    and (nullif(p_filters->>'institution','') is null or lower(e.affiliation) = lower(p_filters->>'institution'))
    and (nullif(p_filters->>'designation','') is null or lower(e.designation) = lower(p_filters->>'designation'))
    and (nullif(p_filters->>'field','') is null or lower(p_filters->>'field') = any(select lower(x) from unnest(e.research_fields) x))
    and (nullif(p_filters->>'interest','') is null or lower(p_filters->>'interest') = any(select lower(x) from unnest(e.research_interests) x))
    and (nullif(p_filters->>'method','') is null or lower(p_filters->>'method') = any(select lower(x) from unnest(e.methods) x))
    and (nullif(p_filters->>'industry','') is null or lower(p_filters->>'industry') = any(select lower(x) from unnest(e.industries) x))
    and (coalesce(private.safe_filter_boolean(p_filters->>'collaboration'), false) = false or e.collaboration_available)
    and (coalesce(private.safe_filter_boolean(p_filters->>'scopus'), false) = false or e.has_scopus_profile)
    and (coalesce(private.safe_filter_boolean(p_filters->>'orcid'), false) = false or e.has_orcid_profile)
    and (private.safe_filter_integer(p_filters->>'minHIndex') is null
      or e.h_index >= private.safe_filter_integer(p_filters->>'minHIndex'))
    and (private.safe_filter_integer(p_filters->>'minPublications') is null
      or e.publication_count >= private.safe_filter_integer(p_filters->>'minPublications'))
  )
  select
    f.scholar_id, f.public_slug, f.display_name, f.profile_photo_url,
    f.designation, f.affiliation, f.country, f.research_fields,
    f.research_interests, f.methods, f.industries, f.collaboration_interests,
    f.collaboration_available, f.h_index, f.i10_index, f.citation_count,
    f.publication_count, f.has_scopus_profile, f.has_orcid_profile,
    f.recommendation_score, f.recommendation_reasons, f.updated_at,
    count(*) over()
  from filtered f
  order by
    case when p_sort = 'name-asc' then lower(f.display_name) end asc,
    case when p_sort = 'name-desc' then lower(f.display_name) end desc,
    case when p_sort = 'updated' then f.updated_at end desc nulls last,
    case when p_sort = 'h-index' then f.h_index end desc nulls last,
    case when p_sort = 'publications' then f.publication_count end desc nulls last,
    case when p_sort = 'citations' then f.citation_count end desc nulls last,
    case when p_sort in ('recommended','relevance') then f.recommendation_score end desc nulls last,
    lower(f.display_name) asc,
    f.scholar_id asc
  limit v_limit offset v_offset;
end;
$$;
revoke all on function public.search_scholar_network(text,jsonb,text,integer,integer) from public, anon;
grant execute on function public.search_scholar_network(text,jsonb,text,integer,integer) to authenticated;

comment on function public.search_scholar_network is
'Phase 3.5B bounded Network projection. Active membership is independent of listing visibility; eligible rows require an enabled public profile, Network visibility, useful identity data, and are self-excluding.';
