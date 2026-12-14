-- Designwithrahma owner CMS, schema version 1.
-- Run once with Supabase CLI or paste through the project's migration workflow.
-- Public visitors can read only the published projection. Drafts, revisions,
-- media metadata and audit events are owner-only through RLS/RPC authorization.

create extension if not exists pgcrypto;

create table if not exists public.portfolio_owners (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'owner' check (role = 'owner'),
  created_at timestamptz not null default now()
);

create or replace function public.is_portfolio_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.portfolio_owners as owner_row
    where owner_row.user_id = (select auth.uid())
      and owner_row.role = 'owner'
  );
$$;
revoke all on function public.is_portfolio_owner() from public, anon;
grant execute on function public.is_portfolio_owner() to authenticated;

create table if not exists public.portfolio_drafts (
  id text primary key default 'default' check (id = 'default'),
  schema_version integer not null default 1 check (schema_version = 1),
  document jsonb not null check (jsonb_typeof(document) = 'object'),
  version bigint not null default 1 check (version > 0),
  updated_at timestamptz not null default now(),
  updated_by uuid not null references auth.users(id)
);

create table if not exists public.published_portfolio (
  id text primary key default 'default' check (id = 'default'),
  schema_version integer not null default 1 check (schema_version = 1),
  document jsonb not null check (jsonb_typeof(document) = 'object'),
  version bigint not null default 1 check (version > 0),
  published_at timestamptz not null default now(),
  published_by uuid references auth.users(id)
);

create table if not exists public.content_revisions (
  id uuid primary key default gen_random_uuid(),
  channel text not null check (channel in ('draft', 'published')),
  version bigint not null,
  document jsonb not null check (jsonb_typeof(document) = 'object'),
  note text not null default '',
  actor_id uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index if not exists content_revisions_channel_created_idx
  on public.content_revisions (channel, created_at desc);

create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  storage_path text not null unique,
  thumbnail_path text not null unique,
  mime_type text not null default 'image/webp' check (mime_type = 'image/webp'),
  byte_size integer not null check (byte_size > 0 and byte_size <= 10485760),
  thumbnail_size integer not null check (thumbnail_size > 0 and thumbnail_size <= 1048576),
  width integer not null check (width > 0 and width <= 8192),
  height integer not null check (height > 0 and height <= 8192),
  title text not null default '',
  alt_text text not null default '',
  description text not null default '',
  focal_x numeric(5,4) not null default 0.5 check (focal_x between 0 and 1),
  focal_y numeric(5,4) not null default 0.5 check (focal_y between 0 and 1),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists media_assets_created_at_idx on public.media_assets (created_at desc);

create table if not exists public.audit_events (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id),
  action text not null,
  entity_id text not null default '',
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now()
);
create index if not exists audit_events_created_at_idx on public.audit_events (created_at desc);

create or replace function public.is_portfolio_media_referenced(p_media_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'draft', exists (
      select 1 from public.portfolio_drafts
      where document::text like ('%media://' || p_media_id::text || '%')
    ),
    'published', exists (
      select 1 from public.published_portfolio
      where document::text like ('%media://' || p_media_id::text || '%')
    ),
    'history', exists (
      select 1 from public.content_revisions
      where document::text like ('%media://' || p_media_id::text || '%')
    )
  );
$$;
revoke all on function public.is_portfolio_media_referenced(uuid) from public, anon, authenticated;
grant execute on function public.is_portfolio_media_referenced(uuid) to service_role;

alter table public.portfolio_owners enable row level security;
alter table public.portfolio_drafts enable row level security;
alter table public.published_portfolio enable row level security;
alter table public.content_revisions enable row level security;
alter table public.media_assets enable row level security;
alter table public.audit_events enable row level security;

-- The owner registry cannot be edited from the browser. Provision the owner via
-- the Supabase SQL editor after creating that user through the dashboard.
create policy "owner can read own registry row"
  on public.portfolio_owners for select to authenticated
  using (user_id = (select auth.uid()));
create policy "owner can read drafts"
  on public.portfolio_drafts for select to authenticated
  using (public.is_portfolio_owner());
create policy "published snapshot is public"
  on public.published_portfolio for select to anon, authenticated
  using (true);
create policy "owner can read revisions"
  on public.content_revisions for select to authenticated
  using (public.is_portfolio_owner());
create policy "owner can read media metadata"
  on public.media_assets for select to authenticated
  using (public.is_portfolio_owner());
create policy "owner can update media metadata"
  on public.media_assets for update to authenticated
  using (public.is_portfolio_owner())
  with check (public.is_portfolio_owner() and created_by = (select auth.uid()));
create policy "owner can read audit history"
  on public.audit_events for select to authenticated
  using (public.is_portfolio_owner());

revoke all on public.portfolio_owners, public.portfolio_drafts, public.published_portfolio,
  public.content_revisions, public.media_assets, public.audit_events from anon, authenticated;
grant select on public.portfolio_owners to authenticated;
grant select on public.portfolio_drafts to authenticated;
grant select on public.published_portfolio to anon, authenticated;
grant select on public.content_revisions to authenticated;
grant select, update on public.media_assets to authenticated;
grant select on public.audit_events to authenticated;

-- Sanitize all draft-only state at the database boundary. This function can be
-- called by owner-gated RPCs and the trusted publish Edge Function only.
create or replace function public.portfolio_public_projection(p_document jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if jsonb_typeof(p_document) <> 'object' or p_document ->> 'schemaVersion' <> '1' then
    raise exception using errcode = '22023', message = 'Unsupported portfolio content schema.';
  end if;

  v_result := p_document - 'reviewQueue' - 'internalNotes';

  v_result := jsonb_set(v_result, '{projects}', coalesce((
    select jsonb_agg(
      jsonb_set(
        item.value,
        '{details}',
        (coalesce(item.value -> 'details', '{}'::jsonb) - 'ownerNotes' - 'verificationNotes'),
        true
      ) || jsonb_build_object('visibility', 'published')
      order by coalesce((item.value ->> 'displayOrder')::integer, 0)
    )
    from jsonb_array_elements(coalesce(p_document -> 'projects', '[]'::jsonb)) as item(value)
    where item.value ->> 'visibility' = 'published'
  ), '[]'::jsonb), true);

  v_result := jsonb_set(v_result, '{services}', coalesce((
    select jsonb_agg(
      jsonb_set(category.value, '{services}', coalesce((
        select jsonb_agg(
          service.value || jsonb_build_object('visibility', 'published')
          order by coalesce((service.value ->> 'displayOrder')::integer, 0)
        )
        from jsonb_array_elements(coalesce(category.value -> 'services', '[]'::jsonb)) as service(value)
        where service.value ->> 'visibility' = 'published'
      ), '[]'::jsonb), true) || jsonb_build_object('visibility', 'published')
      order by coalesce((category.value ->> 'displayOrder')::integer, 0)
    )
    from jsonb_array_elements(coalesce(p_document -> 'services', '[]'::jsonb)) as category(value)
    where category.value ->> 'visibility' = 'published'
  ), '[]'::jsonb), true);

  v_result := jsonb_set(v_result, '{pages}', coalesce((
    select jsonb_agg(page.value || jsonb_build_object('visibility', 'published')
      order by coalesce((page.value ->> 'displayOrder')::integer, 0))
    from jsonb_array_elements(coalesce(p_document -> 'pages', '[]'::jsonb)) as page(value)
    where page.value ->> 'visibility' = 'published'
  ), '[]'::jsonb), true);

  v_result := jsonb_set(v_result, '{contact,socials}', coalesce((
    select jsonb_agg(social.value || jsonb_build_object('visibility', 'published'))
    from jsonb_array_elements(coalesce(p_document #> '{contact,socials}', '[]'::jsonb)) as social(value)
    where social.value ->> 'visibility' = 'published'
  ), '[]'::jsonb), true);

  v_result := jsonb_set(v_result, '{about,experience}', coalesce((
    select jsonb_agg((entry.value - 'verificationNote') || jsonb_build_object('visibility', 'published'))
    from jsonb_array_elements(coalesce(p_document #> '{about,experience}', '[]'::jsonb)) as entry(value)
    where entry.value ->> 'visibility' = 'published'
  ), '[]'::jsonb), true);
  v_result := jsonb_set(v_result, '{about,education}', coalesce((
    select jsonb_agg((entry.value - 'verificationNote') || jsonb_build_object('visibility', 'published'))
    from jsonb_array_elements(coalesce(p_document #> '{about,education}', '[]'::jsonb)) as entry(value)
    where entry.value ->> 'visibility' = 'published'
  ), '[]'::jsonb), true);

  return v_result;
end;
$$;
revoke all on function public.portfolio_public_projection(jsonb) from public, anon, authenticated;
grant execute on function public.portfolio_public_projection(jsonb) to service_role;

-- Schema-v1 is deliberately closed: accepting arbitrary JSON keys would allow
-- an unrecognized owner-only field to be copied into the public snapshot.
create or replace function public.portfolio_object_has_only_keys(p_value jsonb, p_allowed text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when p_value is null or jsonb_typeof(p_value) <> 'object' then false
    else not exists (
      select 1 from jsonb_object_keys(p_value) as keys(key)
      where not (keys.key = any(p_allowed))
    )
  end;
$$;
revoke all on function public.portfolio_object_has_only_keys(jsonb, text[]) from public, anon, authenticated;
grant execute on function public.portfolio_object_has_only_keys(jsonb, text[]) to service_role;

create or replace function public.validate_portfolio_document(p_document jsonb)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_document is null or jsonb_typeof(p_document) <> 'object'
    or jsonb_typeof(p_document -> 'schemaVersion') <> 'number'
    or coalesce(p_document ->> 'schemaVersion', '') <> '1' then
    raise exception using errcode = '22023', message = 'Unsupported portfolio content schema.';
  end if;
  if not public.portfolio_object_has_only_keys(p_document, array[
    'schemaVersion', 'site', 'about', 'projects', 'services', 'pages', 'contact', 'desktop'
  ]::text[]) then
    raise exception using errcode = '22023', message = 'The portfolio document contains unsupported fields.';
  end if;

  if coalesce(jsonb_typeof(p_document -> 'site'), '') <> 'object'
    or coalesce(jsonb_typeof(p_document -> 'projects'), '') <> 'array'
    or coalesce(jsonb_typeof(p_document -> 'services'), '') <> 'array'
    or coalesce(jsonb_typeof(p_document -> 'pages'), '') <> 'array'
    or coalesce(jsonb_typeof(p_document -> 'about'), '') <> 'object'
    or coalesce(jsonb_typeof(p_document -> 'contact'), '') <> 'object'
    or coalesce(jsonb_typeof(p_document -> 'desktop'), '') <> 'object'
    or coalesce(jsonb_typeof(p_document #> '{about,skills}'), '') <> 'object'
    or coalesce(jsonb_typeof(p_document #> '{about,skills,design}'), '') <> 'array'
    or coalesce(jsonb_typeof(p_document #> '{about,skills,development}'), '') <> 'array'
    or coalesce(jsonb_typeof(p_document #> '{about,skills,tools}'), '') <> 'array'
    or coalesce(jsonb_typeof(p_document #> '{about,experience}'), '') <> 'array'
    or coalesce(jsonb_typeof(p_document #> '{about,education}'), '') <> 'array'
    or coalesce(jsonb_typeof(p_document #> '{about,achievements}'), '') <> 'array'
    or coalesce(jsonb_typeof(p_document #> '{about,supportingBlocks}'), '') <> 'array'
    or coalesce(jsonb_typeof(p_document #> '{contact,socials}'), '') <> 'array'
    or coalesce(jsonb_typeof(p_document #> '{desktop,visibleApps}'), '') <> 'array'
    or coalesce(jsonb_typeof(p_document #> '{desktop,shortcuts}'), '') <> 'array'
    or coalesce(jsonb_typeof(p_document #> '{desktop,dockItems}'), '') <> 'array'
    or coalesce(jsonb_typeof(p_document #> '{desktop,featuredProjectIds}'), '') <> 'array'
    or not public.portfolio_object_has_only_keys(p_document -> 'site', array[
      'brandName', 'title', 'description', 'canonicalUrl', 'logo', 'favicon', 'socialImage', 'footer', 'theme', 'wallpaper'
    ]::text[])
    or not public.portfolio_object_has_only_keys(p_document -> 'about', array[
      'displayName', 'location', 'timezone', 'discipline', 'headline', 'introduction', 'biography', 'profilePhoto',
      'profilePhotoAlt', 'profileFocalX', 'profileFocalY', 'skills', 'experience', 'education', 'achievements', 'supportingBlocks'
    ]::text[])
    or not public.portfolio_object_has_only_keys(p_document #> '{about,skills}', array['design', 'development', 'tools']::text[])
    or not public.portfolio_object_has_only_keys(p_document -> 'contact', array[
      'email', 'description', 'availability', 'replyTime', 'resume', 'bookingLabel', 'bookingUrl', 'socials'
    ]::text[])
    or not public.portfolio_object_has_only_keys(p_document -> 'desktop', array[
      'visibleApps', 'shortcuts', 'dockItems', 'featuredProjectIds'
    ]::text[]) then
    raise exception using errcode = '22023', message = 'Required content collections are missing or malformed.';
  end if;

  -- Check nested containers before calling jsonb_array_elements on them. This
  -- keeps malformed snapshots from bypassing validation or crashing publish.
  if exists (
    select 1 from jsonb_array_elements(p_document -> 'projects') as p(value)
    where jsonb_typeof(p.value) <> 'object'
      or coalesce(jsonb_typeof(p.value -> 'links'), '') <> 'object'
      or coalesce(jsonb_typeof(p.value #> '{links,custom}'), '') <> 'array'
      or coalesce(jsonb_typeof(p.value -> 'details'), '') <> 'object'
      or coalesce(jsonb_typeof(p.value #> '{details,features}'), '') <> 'array'
      or coalesce(jsonb_typeof(p.value -> 'technologies'), '') <> 'array'
      or coalesce(jsonb_typeof(p.value -> 'services'), '') <> 'array'
      or coalesce(jsonb_typeof(p.value -> 'gallery'), '') <> 'array'
      or coalesce(jsonb_typeof(p.value -> 'mobileScreens'), '') <> 'array'
  ) then
    raise exception using errcode = '22023', message = 'Project content contains a malformed collection.';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_document -> 'services') as category(value)
    where jsonb_typeof(category.value) <> 'object'
      or coalesce(jsonb_typeof(category.value -> 'services'), '') <> 'array'
  ) then
    raise exception using errcode = '22023', message = 'Every service category needs a services list.';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_document -> 'pages') as page(value)
    where jsonb_typeof(page.value) <> 'object'
      or coalesce(jsonb_typeof(page.value -> 'blocks'), '') <> 'array'
  ) then
    raise exception using errcode = '22023', message = 'Every page needs a block list.';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_document -> 'projects') as p(value),
      jsonb_array_elements(p.value #> '{links,custom}') as item(value)
    where jsonb_typeof(item.value) <> 'object'
  ) or exists (
    select 1 from jsonb_array_elements(p_document -> 'services') as category(value),
      jsonb_array_elements(category.value -> 'services') as service(value)
    where jsonb_typeof(service.value) <> 'object'
  ) or exists (
    select 1 from jsonb_array_elements(p_document -> 'pages') as page(value),
      jsonb_array_elements(page.value -> 'blocks') as block(value)
    where jsonb_typeof(block.value) <> 'object'
  ) or exists (
    select 1 from jsonb_array_elements(p_document #> '{contact,socials}') as social(value)
    where jsonb_typeof(social.value) <> 'object'
  ) or exists (
    select 1 from jsonb_array_elements(p_document #> '{about,experience}') as entry(value)
    where jsonb_typeof(entry.value) <> 'object'
  ) or exists (
    select 1 from jsonb_array_elements(p_document #> '{about,education}') as entry(value)
    where jsonb_typeof(entry.value) <> 'object'
  ) then
    raise exception using errcode = '22023', message = 'A nested content item is malformed.';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_document -> 'pages') as page(value),
      jsonb_array_elements(page.value -> 'blocks') as block(value)
    where (block.value ? 'items' and coalesce(jsonb_typeof(block.value -> 'items'), '') <> 'array')
      or (block.value ? 'projectIds' and coalesce(jsonb_typeof(block.value -> 'projectIds'), '') <> 'array')
  ) then
    raise exception using errcode = '22023', message = 'Page block items must be lists.';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_document -> 'pages') as page(value),
      jsonb_array_elements(page.value -> 'blocks') as block(value),
      jsonb_array_elements(coalesce(block.value -> 'items', '[]'::jsonb)) as item(value)
    where jsonb_typeof(item.value) <> 'object'
  ) then
    raise exception using errcode = '22023', message = 'Page block content items are malformed.';
  end if;

  -- Reject unknown keys at each schema-v1 object boundary. This prevents a
  -- future/unrecognized owner-only field from being copied into public JSON.
  if exists (
    select 1 from jsonb_array_elements(p_document -> 'projects') as p(value)
    where not public.portfolio_object_has_only_keys(p.value, array[
      'id', 'title', 'shortTitle', 'slug', 'summary', 'description', 'category', 'kind', 'platform',
      'technologies', 'services', 'role', 'year', 'developmentStatus', 'releaseStatus', 'featured',
      'displayOrder', 'visibility', 'icon', 'cover', 'coverAlt', 'coverFocalX', 'coverFocalY',
      'gallery', 'mobileScreens', 'links', 'details'
    ]::text[])
      or not public.portfolio_object_has_only_keys(p.value -> 'links', array[
        'live', 'repository', 'android', 'documentation', 'caseStudy', 'custom'
      ]::text[])
      or not public.portfolio_object_has_only_keys(p.value -> 'details', array[
        'problem', 'solution', 'features', 'technicalApproach', 'challenges', 'outcome', 'ownerNotes', 'verificationNotes'
      ]::text[])
  ) then
    raise exception using errcode = '22023', message = 'A project contains unsupported fields.';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_document -> 'services') as category(value)
    where not public.portfolio_object_has_only_keys(category.value, array[
      'id', 'title', 'tagline', 'icon', 'displayOrder', 'visibility', 'services'
    ]::text[])
  ) or exists (
    select 1 from jsonb_array_elements(p_document -> 'services') as category(value),
      jsonb_array_elements(category.value -> 'services') as service(value)
    where not public.portfolio_object_has_only_keys(service.value, array[
      'id', 'title', 'shortDescription', 'description', 'categoryId', 'categoryTitle', 'categoryTagline',
      'categoryIcon', 'icon', 'deliverables', 'pricingNote', 'action', 'actionLabel', 'featured', 'displayOrder', 'visibility'
    ]::text[])
  ) then
    raise exception using errcode = '22023', message = 'A service contains unsupported fields.';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_document -> 'pages') as page(value)
    where not public.portfolio_object_has_only_keys(page.value, array[
      'id', 'title', 'slug', 'description', 'visibility', 'displayOrder', 'navigation', 'blocks'
    ]::text[])
  ) or exists (
    select 1 from jsonb_array_elements(p_document -> 'pages') as page(value),
      jsonb_array_elements(page.value -> 'blocks') as block(value)
    where not public.portfolio_object_has_only_keys(block.value, array[
      'id', 'type', 'heading', 'text', 'image', 'alt', 'href', 'label', 'embedUrl', 'projectIds', 'items', 'left', 'right'
    ]::text[])
  ) or exists (
    select 1 from jsonb_array_elements(p_document -> 'pages') as page(value),
      jsonb_array_elements(page.value -> 'blocks') as block(value),
      jsonb_array_elements(coalesce(block.value -> 'items', '[]'::jsonb)) as item(value)
    where not public.portfolio_object_has_only_keys(item.value, array['id', 'label', 'text', 'href', 'image', 'alt']::text[])
  ) or exists (
    select 1 from jsonb_array_elements(p_document #> '{contact,socials}') as social(value)
    where not public.portfolio_object_has_only_keys(social.value, array[
      'id', 'label', 'text', 'href', 'image', 'alt', 'handle', 'visibility'
    ]::text[])
  ) or exists (
    select 1 from jsonb_array_elements(p_document #> '{about,experience}') as entry(value)
    where not public.portfolio_object_has_only_keys(entry.value, array[
      'id', 'period', 'title', 'organization', 'location', 'description', 'visibility', 'verificationNote'
    ]::text[])
  ) or exists (
    select 1 from jsonb_array_elements(p_document #> '{about,education}') as entry(value)
    where not public.portfolio_object_has_only_keys(entry.value, array[
      'id', 'period', 'title', 'organization', 'location', 'description', 'visibility', 'verificationNote'
    ]::text[])
  ) then
    raise exception using errcode = '22023', message = 'A content object contains unsupported fields.';
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_document -> 'projects') as p(value),
      jsonb_array_elements(p.value #> '{links,custom}') as item(value)
    where not public.portfolio_object_has_only_keys(item.value, array['id', 'label', 'text', 'href', 'image', 'alt']::text[])
  ) or exists (
    select 1 from jsonb_array_elements(p_document -> 'projects') as p(value),
      jsonb_array_elements(p.value -> 'gallery') as image(value)
    where not public.portfolio_object_has_only_keys(image.value, array['src', 'alt', 'caption', 'focalX', 'focalY']::text[])
  ) or exists (
    select 1 from jsonb_array_elements(p_document -> 'projects') as p(value),
      jsonb_array_elements(p.value -> 'mobileScreens') as image(value)
    where not public.portfolio_object_has_only_keys(image.value, array['src', 'alt', 'caption', 'focalX', 'focalY']::text[])
  ) or exists (
    select 1 from jsonb_array_elements(p_document #> '{about,achievements}') as item(value)
    where not public.portfolio_object_has_only_keys(item.value, array['id', 'label', 'text', 'href', 'image', 'alt']::text[])
  ) or exists (
    select 1 from jsonb_array_elements(p_document #> '{desktop,shortcuts}') as item(value)
    where not public.portfolio_object_has_only_keys(item.value, array['id', 'label', 'text', 'href', 'image', 'alt']::text[])
  ) then
    raise exception using errcode = '22023', message = 'A media or link item contains unsupported fields.';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_document #> '{about,supportingBlocks}') as block(value)
    where jsonb_typeof(block.value) <> 'object'
      or (block.value ? 'items' and coalesce(jsonb_typeof(block.value -> 'items'), '') <> 'array')
      or (block.value ? 'projectIds' and coalesce(jsonb_typeof(block.value -> 'projectIds'), '') <> 'array')
  ) then
    raise exception using errcode = '22023', message = 'About content blocks are malformed.';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_document #> '{about,supportingBlocks}') as block(value)
    where not public.portfolio_object_has_only_keys(block.value, array[
      'id', 'type', 'heading', 'text', 'image', 'alt', 'href', 'label', 'embedUrl', 'projectIds', 'items', 'left', 'right'
    ]::text[])
  ) or exists (
    select 1 from jsonb_array_elements(p_document #> '{about,supportingBlocks}') as block(value),
      jsonb_array_elements(coalesce(block.value -> 'items', '[]'::jsonb)) as item(value)
    where not public.portfolio_object_has_only_keys(item.value, array['id', 'label', 'text', 'href', 'image', 'alt']::text[])
  ) then
    raise exception using errcode = '22023', message = 'About content blocks contain unsupported fields.';
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_document -> 'projects') as p(value)
    where nullif(trim(p.value ->> 'title'), '') is null
      or nullif(trim(p.value ->> 'id'), '') is null
      or coalesce(p.value ->> 'slug', '') !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
      or coalesce(p.value ->> 'visibility', '') not in ('published', 'draft', 'review', 'archived')
  ) then
    raise exception using errcode = '22023', message = 'Every project needs a title, stable ID, lowercase URL slug, and valid visibility.';
  end if;
  if exists (
    select p.value ->> 'slug' from jsonb_array_elements(p_document -> 'projects') as p(value)
    group by p.value ->> 'slug' having count(*) > 1
  ) or exists (
    select p.value ->> 'id' from jsonb_array_elements(p_document -> 'projects') as p(value)
    group by p.value ->> 'id' having count(*) > 1
  ) then
    raise exception using errcode = '23505', message = 'Project IDs and slugs must be unique.';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_document -> 'pages') as p(value)
    where nullif(trim(p.value ->> 'id'), '') is null
      or nullif(trim(p.value ->> 'title'), '') is null
      or coalesce(p.value ->> 'slug', '') !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
      or coalesce(p.value ->> 'visibility', '') not in ('published', 'draft', 'review', 'archived')
  ) then
    raise exception using errcode = '22023', message = 'Every page needs an ID, title, lowercase URL slug, and valid visibility.';
  end if;
  if exists (
    select p.value ->> 'slug' from jsonb_array_elements(p_document -> 'pages') as p(value)
    group by p.value ->> 'slug' having count(*) > 1
  ) then
    raise exception using errcode = '23505', message = 'Page slugs must be unique.';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_document -> 'services') as category(value)
    where nullif(trim(category.value ->> 'id'), '') is null
      or nullif(trim(category.value ->> 'title'), '') is null
      or coalesce(category.value ->> 'visibility', '') not in ('published', 'draft', 'review', 'archived')
  ) or exists (
    select 1 from jsonb_array_elements(p_document -> 'services') as category(value),
      jsonb_array_elements(category.value -> 'services') as service(value)
    where nullif(trim(service.value ->> 'id'), '') is null
      or nullif(trim(service.value ->> 'title'), '') is null
      or coalesce(service.value ->> 'visibility', '') not in ('published', 'draft', 'review', 'archived')
  ) then
    raise exception using errcode = '22023', message = 'Every service category and service needs an ID, title, and valid visibility.';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_document #> '{contact,socials}') as social(value)
    where nullif(trim(social.value ->> 'id'), '') is null
      or nullif(trim(social.value ->> 'label'), '') is null
      or coalesce(social.value ->> 'visibility', '') not in ('published', 'draft', 'review', 'archived')
  ) then
    raise exception using errcode = '22023', message = 'Every social link needs an ID, label, and valid visibility.';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_document #> '{about,experience}') as entry(value)
    where coalesce(entry.value ->> 'visibility', '') not in ('published', 'draft', 'review', 'archived')
  ) or exists (
    select 1 from jsonb_array_elements(p_document #> '{about,education}') as entry(value)
    where coalesce(entry.value ->> 'visibility', '') not in ('published', 'draft', 'review', 'archived')
  ) then
    raise exception using errcode = '22023', message = 'Experience and education entries need a valid visibility.';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_document -> 'pages') as page(value),
      jsonb_array_elements(page.value -> 'blocks') as block(value)
    where coalesce(block.value ->> 'type', '') not in (
      'heading', 'paragraph', 'rich-text', 'image', 'gallery', 'project-collection',
      'feature-grid', 'technology-stack', 'skills', 'timeline', 'testimonials', 'faq',
      'links', 'cta', 'video', 'downloads', 'statistics', 'announcement', 'divider', 'two-column'
    )
  ) then
    raise exception using errcode = '22023', message = 'A page contains an unsupported content block.';
  end if;

  if coalesce(p_document #>> '{site,canonicalUrl}', '') <> ''
    and p_document #>> '{site,canonicalUrl}' !~ '^https?://' then
    raise exception using errcode = '22023', message = 'Canonical URL must use HTTPS or HTTP.';
  end if;
  if coalesce(p_document #>> '{site,socialImage}', '') <> ''
    and p_document #>> '{site,socialImage}' !~ '^https?://' then
    raise exception using errcode = '22023', message = 'Social image URL must use HTTPS or HTTP.';
  end if;
  if coalesce(p_document #>> '{contact,resume}', '') <> ''
    and p_document #>> '{contact,resume}' !~ '^https?://' then
    raise exception using errcode = '22023', message = 'Resume URL must use HTTPS or HTTP.';
  end if;
  if coalesce(p_document #>> '{contact,bookingUrl}', '') <> ''
    and p_document #>> '{contact,bookingUrl}' !~ '^https?://' then
    raise exception using errcode = '22023', message = 'Booking URL must use HTTPS or HTTP.';
  end if;
  if coalesce(p_document #>> '{contact,email}', '') <> ''
    and p_document #>> '{contact,email}' !~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+[.][A-Za-z]{2,}$' then
    raise exception using errcode = '22023', message = 'Contact email must be valid.';
  end if;
  if exists (
    select 1
    from jsonb_array_elements(p_document -> 'projects') as p(value),
      lateral (values
        (p.value #>> '{links,live}'),
        (p.value #>> '{links,repository}'),
        (p.value #>> '{links,android}'),
        (p.value #>> '{links,documentation}'),
        (p.value #>> '{links,caseStudy}')
      ) as link(url)
    where coalesce(link.url, '') <> '' and link.url !~ '^(https?://|mailto:)'
  ) or exists (
    select 1
    from jsonb_array_elements(p_document -> 'projects') as p(value),
      jsonb_array_elements(p.value #> '{links,custom}') as custom_link(value)
    where coalesce(custom_link.value ->> 'href', '') <> ''
      and custom_link.value ->> 'href' !~ '^(https?://|mailto:)'
  ) then
    raise exception using errcode = '22023', message = 'Project links must use HTTP, HTTPS, or mailto.';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_document #> '{contact,socials}') as social(value)
    where coalesce(social.value ->> 'href', '') <> ''
      and social.value ->> 'href' !~ '^(https?://|mailto:)'
  ) then
    raise exception using errcode = '22023', message = 'Social links must use HTTP, HTTPS, or mailto.';
  end if;
  if exists (
    select 1
    from jsonb_array_elements(p_document -> 'pages') as page(value),
      jsonb_array_elements(page.value -> 'blocks') as block(value)
    where (coalesce(block.value ->> 'href', '') <> ''
        and (block.value ->> 'href' !~ '^(https?://|mailto:|/|#)' or block.value ->> 'href' ~ '^//'))
      or (coalesce(block.value ->> 'embedUrl', '') <> ''
        and block.value ->> 'embedUrl' !~ '^https://((www[.])?(youtube-nocookie[.]com|youtube[.]com)/embed/|player[.]vimeo[.]com/video/)')
  ) or exists (
    select 1
    from jsonb_array_elements(p_document -> 'pages') as page(value),
      jsonb_array_elements(page.value -> 'blocks') as block(value),
      jsonb_array_elements(coalesce(block.value -> 'items', '[]'::jsonb)) as item(value)
    where coalesce(item.value ->> 'href', '') <> ''
      and (item.value ->> 'href' !~ '^(https?://|mailto:|/|#)' or item.value ->> 'href' ~ '^//')
  ) then
    raise exception using errcode = '22023', message = 'Page links or video embeds use an unsupported URL.';
  end if;
end;
$$;
revoke all on function public.validate_portfolio_document(jsonb) from public, anon, authenticated;
grant execute on function public.validate_portfolio_document(jsonb) to service_role;

create or replace function public.save_portfolio_draft(p_document jsonb, p_expected_version bigint)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_current public.portfolio_drafts%rowtype;
  v_next bigint;
begin
  if not public.is_portfolio_owner() then
    raise exception using errcode = '42501', message = 'Owner access required.';
  end if;
  if p_expected_version is null or p_expected_version < 0 then
    raise exception using errcode = '22023', message = 'A valid expected draft version is required.';
  end if;
  perform public.validate_portfolio_document(p_document);
  select * into v_current from public.portfolio_drafts where id = 'default' for update;

  if not found then
    if coalesce(p_expected_version, 0) <> 0 then
      raise exception using errcode = '40001', message = 'Draft changed in another session. Reload before saving.';
    end if;
    v_next := 1;
    insert into public.portfolio_drafts(id, schema_version, document, version, updated_by)
      values ('default', 1, p_document, v_next, (select auth.uid()));
  else
    if v_current.version <> p_expected_version then
      raise exception using errcode = '40001', message = 'Draft changed in another session. Reload before saving.';
    end if;
    insert into public.content_revisions(channel, version, document, note, actor_id)
      values ('draft', v_current.version, v_current.document, 'Autosaved snapshot before draft update', (select auth.uid()));
    v_next := v_current.version + 1;
    update public.portfolio_drafts
      set document = p_document, schema_version = 1, version = v_next,
          updated_at = now(), updated_by = (select auth.uid())
      where id = 'default';
  end if;

  insert into public.content_revisions(channel, version, document, note, actor_id)
    values ('draft', v_next, p_document, 'Draft saved', (select auth.uid()));
  insert into public.audit_events(actor_id, action, entity_id, metadata)
    values ((select auth.uid()), 'save_draft', 'default', jsonb_build_object('version', v_next));
  return v_next;
end;
$$;
revoke all on function public.save_portfolio_draft(jsonb, bigint) from public, anon;
grant execute on function public.save_portfolio_draft(jsonb, bigint) to authenticated;

create or replace function public.publish_portfolio_draft(p_expected_version bigint, p_expected_published_version bigint)
returns table (version bigint, published_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_draft public.portfolio_drafts%rowtype;
  v_published public.published_portfolio%rowtype;
  v_projection jsonb;
  v_published_version bigint;
begin
  if not public.is_portfolio_owner() then
    raise exception using errcode = '42501', message = 'Owner access required.';
  end if;
  if p_expected_version is null or p_expected_version < 1 then
    raise exception using errcode = '22023', message = 'A valid draft version is required for publication.';
  end if;
  if p_expected_published_version is null or p_expected_published_version < 0 then
    raise exception using errcode = '22023', message = 'Reload the published version before publishing.';
  end if;
  select * into v_draft from public.portfolio_drafts where id = 'default' for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Save a draft before publishing.';
  end if;
  if v_draft.version <> p_expected_version then
    raise exception using errcode = '40001', message = 'Draft changed in another session. Reload before publishing.';
  end if;
  perform public.validate_portfolio_document(v_draft.document);
  v_projection := public.portfolio_public_projection(v_draft.document);
  select * into v_published from public.published_portfolio where id = 'default' for update;

  if found then
    if v_published.version <> p_expected_published_version then
      raise exception using errcode = '40001', message = 'Published content changed in another session. Reload before publishing.';
    end if;
    insert into public.content_revisions(channel, version, document, note, actor_id)
      values ('published', v_published.version, v_published.document, 'Published snapshot before update', (select auth.uid()));
    v_published_version := v_published.version + 1;
    update public.published_portfolio
      set document = v_projection, schema_version = 1, version = v_published_version,
          published_at = now(), published_by = (select auth.uid())
      where id = 'default';
  else
    if p_expected_published_version <> 0 then
      raise exception using errcode = '40001', message = 'Published content changed in another session. Reload before publishing.';
    end if;
    v_published_version := 1;
    insert into public.published_portfolio(id, schema_version, document, version, published_at, published_by)
      values ('default', 1, v_projection, v_published_version, now(), (select auth.uid()));
  end if;

  insert into public.content_revisions(channel, version, document, note, actor_id)
    values ('published', v_published_version, v_projection, 'Published', (select auth.uid()));
  insert into public.audit_events(actor_id, action, entity_id, metadata)
    values ((select auth.uid()), 'publish', 'default', jsonb_build_object('version', v_published_version, 'draftVersion', v_draft.version));
  return query select v_published_version, now();
end;
$$;
revoke all on function public.publish_portfolio_draft(bigint, bigint) from public, anon;
grant execute on function public.publish_portfolio_draft(bigint, bigint) to authenticated;

create or replace function public.restore_portfolio_revision(p_revision_id uuid, p_channel text, p_expected_version bigint)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_revision public.content_revisions%rowtype;
  v_draft public.portfolio_drafts%rowtype;
  v_published public.published_portfolio%rowtype;
  v_projection jsonb;
  v_next bigint;
begin
  if not public.is_portfolio_owner() then
    raise exception using errcode = '42501', message = 'Owner access required.';
  end if;
  if p_channel is null or p_channel not in ('draft', 'published') then
    raise exception using errcode = '22023', message = 'Choose either draft or published history.';
  end if;
  if p_expected_version is null or p_expected_version < 0 then
    raise exception using errcode = '22023', message = 'A valid expected version is required for restore.';
  end if;
  select * into v_revision from public.content_revisions where id = p_revision_id and channel = p_channel;
  if not found then raise exception using errcode = 'P0002', message = 'Revision not found.'; end if;

  -- Revisions are stored snapshots, not trusted input. Validate both restore
  -- channels, and always re-project a live restore to strip private fields.
  perform public.validate_portfolio_document(v_revision.document);
  if p_channel = 'published' then
    v_projection := public.portfolio_public_projection(v_revision.document);
  else
    v_projection := v_revision.document;
  end if;

  if p_channel = 'draft' then
    select * into v_draft from public.portfolio_drafts where id = 'default' for update;
    if found then
      if v_draft.version <> p_expected_version then
        raise exception using errcode = '40001', message = 'Draft changed in another session. Reload before restoring.';
      end if;
      v_next := v_draft.version + 1;
      insert into public.content_revisions(channel, version, document, note, actor_id)
        values ('draft', v_draft.version, v_draft.document, 'Draft before revision restore', (select auth.uid()));
      update public.portfolio_drafts set document = v_projection, schema_version = 1, version = v_next,
        updated_at = now(), updated_by = (select auth.uid()) where id = 'default';
    else
      if p_expected_version <> 0 then
        raise exception using errcode = '40001', message = 'Draft changed in another session. Reload before restoring.';
      end if;
      v_next := 1;
      insert into public.portfolio_drafts(id, schema_version, document, version, updated_by)
        values ('default', 1, v_projection, v_next, (select auth.uid()));
    end if;
    insert into public.content_revisions(channel, version, document, note, actor_id)
      values ('draft', v_next, v_projection, 'Restored draft revision', (select auth.uid()));
  else
    select * into v_published from public.published_portfolio where id = 'default' for update;
    if not found then raise exception using errcode = 'P0002', message = 'There is no published version to replace.'; end if;
    if v_published.version <> p_expected_version then
      raise exception using errcode = '40001', message = 'Published content changed in another session. Reload before restoring.';
    end if;
    insert into public.content_revisions(channel, version, document, note, actor_id)
      values ('published', v_published.version, v_published.document, 'Published snapshot before rollback', (select auth.uid()));
    v_next := v_published.version + 1;
    update public.published_portfolio set document = v_projection, schema_version = 1, version = v_next,
      published_at = now(), published_by = (select auth.uid()) where id = 'default';
    insert into public.content_revisions(channel, version, document, note, actor_id)
      values ('published', v_next, v_projection, 'Published rollback', (select auth.uid()));
  end if;

  insert into public.audit_events(actor_id, action, entity_id, metadata)
    values ((select auth.uid()), 'restore_' || p_channel, p_revision_id::text, jsonb_build_object('version', v_next));
  return v_next;
end;
$$;
revoke all on function public.restore_portfolio_revision(uuid, text, bigint) from public, anon;
grant execute on function public.restore_portfolio_revision(uuid, text, bigint) to authenticated;

-- Media objects are private drafts. Only the trusted upload Edge Function (using
-- the server-only service-role key) writes them. Public copies are created only
-- for media referenced by the public projection during publishing.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portfolio-media-drafts', 'portfolio-media-drafts', false, 10485760, array['image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portfolio-media-public', 'portfolio-media-public', true, 10485760, array['image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "owner can read private portfolio media"
  on storage.objects for select to authenticated
  using (bucket_id = 'portfolio-media-drafts' and public.is_portfolio_owner());

-- Browser roles have no private-bucket insert/update/delete policies. Upload,
-- promotion, and deletion are performed by the owner-checked Edge Functions with
-- the server-only service role so client calls cannot bypass validation/limits.
-- No policies permit direct writes into portfolio-media-public. Public bucket
-- reads are intentional; media IDs/paths are generated and only promoted from
-- a public content projection by the trusted publishing function.
