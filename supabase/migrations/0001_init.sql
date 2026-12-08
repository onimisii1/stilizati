-- Stilizati: initial schema.
-- Privacy is enforced here, in Postgres row-level security and Storage policies,
-- not in the app. The app adds the same filters for clarity, but a bug there
-- cannot leak a private entry.

create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function public.is_reserved_username(u text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select u = any (array[
    'about','account','admin','api','app','auth','blog','collections','entries',
    'explore','help','home','login','logout','new','privacy','profile','public',
    'search','settings','signin','signout','signup','static','support','tags',
    'terms','u','user','users','vault','www','_next'
  ]);
$$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Profiles: one per auth user. Public only when is_public is on.
-- ---------------------------------------------------------------------------

create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  username     text not null unique,
  display_name text check (char_length(display_name) <= 80),
  bio          text check (char_length(bio) <= 600),
  website      text check (char_length(website) <= 300),
  is_public    boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint username_format check (username ~ '^[a-z0-9_]{3,30}$'),
  constraint username_not_reserved check (not public.is_reserved_username(username))
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Create a profile for every new auth user (email sign-up or Google).
-- The requested username comes from sign-up metadata; otherwise it is derived
-- from the email. A clash gets a short random suffix; users can change it later.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  base      text;
  candidate text;
begin
  base := lower(regexp_replace(
    coalesce(nullif(new.raw_user_meta_data ->> 'username', ''), split_part(new.email, '@', 1), 'user'),
    '[^a-zA-Z0-9_]', '', 'g'));
  if char_length(base) < 3 then
    base := base || 'user';
  end if;
  base := left(base, 24);
  candidate := base;
  while public.is_reserved_username(candidate)
        or exists (select 1 from public.profiles where username = candidate) loop
    candidate := base || '_' || substr(md5(random()::text), 1, 4);
  end loop;

  insert into public.profiles (id, username, display_name)
  values (
    new.id,
    candidate,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'), 80)
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Lets the sign-up and settings forms check a username without exposing
-- private profiles.
create or replace function public.username_available(candidate text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select candidate ~ '^[a-z0-9_]{3,30}$'
     and not public.is_reserved_username(candidate)
     and not exists (
       select 1 from public.profiles
       where username = candidate and id is distinct from auth.uid()
     );
$$;

-- ---------------------------------------------------------------------------
-- Entries: images, text notes, links, sketches. Private by default.
-- ---------------------------------------------------------------------------

create type public.entry_kind as enum ('image', 'text', 'link', 'sketch');
create type public.image_status as enum ('none', 'pending', 'ready', 'failed');

create table public.entries (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind          public.entry_kind not null,
  title         text check (char_length(title) <= 200),
  body          text check (char_length(body) <= 20000),
  url           text check (char_length(url) <= 2000),
  made_on       date,
  medium        text check (char_length(medium) <= 200),
  process_notes text check (char_length(process_notes) <= 20000),
  tags          text[] not null default '{}',
  is_public     boolean not null default false,
  -- Storage paths, always under "<user_id>/<entry_id>/".
  image_path    text,
  display_path  text,
  thumb_path    text,
  width         int,
  height        int,
  image_status  public.image_status not null default 'none',
  search_text   text not null default '',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint link_needs_url check (kind <> 'link' or url is not null),
  constraint image_paths_in_own_folder check (
        (image_path   is null or image_path   like user_id::text || '/' || id::text || '/%')
    and (display_path is null or display_path like user_id::text || '/' || id::text || '/%')
    and (thumb_path   is null or thumb_path   like user_id::text || '/' || id::text || '/%')
  ),
  constraint max_tags check (cardinality(tags) <= 30)
);

create index entries_user_created_idx on public.entries (user_id, created_at desc);
create index entries_public_idx on public.entries (user_id, created_at desc) where is_public;
create index entries_tags_idx on public.entries using gin (tags);
create index entries_search_idx on public.entries using gin (search_text extensions.gin_trgm_ops);

-- Normalise tags (trimmed, lower case, unique, sorted) and keep the search
-- column in step with the text fields.
create or replace function public.entries_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  select coalesce(array_agg(t order by t), '{}')
    into new.tags
    from (
      select distinct left(lower(btrim(x)), 40) as t
      from unnest(new.tags) as x
    ) s
   where t <> '';

  new.search_text := lower(concat_ws(' ',
    new.title, new.body, new.url, new.medium, new.process_notes,
    array_to_string(new.tags, ' ')));
  return new;
end;
$$;

create trigger entries_before_write before insert or update on public.entries
  for each row execute function public.entries_before_write();

create trigger entries_updated_at before update on public.entries
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Collections (boards) and their membership.
-- ---------------------------------------------------------------------------

create table public.collections (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title       text not null check (char_length(btrim(title)) between 1 and 120),
  description text check (char_length(description) <= 2000),
  is_public   boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index collections_user_idx on public.collections (user_id, created_at desc);

create trigger collections_updated_at before update on public.collections
  for each row execute function public.set_updated_at();

create table public.collection_entries (
  collection_id uuid not null references public.collections (id) on delete cascade,
  entry_id      uuid not null references public.entries (id) on delete cascade,
  added_at      timestamptz not null default now(),
  primary key (collection_id, entry_id)
);

create index collection_entries_entry_idx on public.collection_entries (entry_id);

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------

alter table public.profiles           enable row level security;
alter table public.entries            enable row level security;
alter table public.collections        enable row level security;
alter table public.collection_entries enable row level security;

-- Profiles
create policy "profiles: read own or public" on public.profiles
  for select using (id = (select auth.uid()) or is_public);
create policy "profiles: update own" on public.profiles
  for update using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Entries: visible to others only when the entry AND its owner's profile are public.
create policy "entries: read own or public" on public.entries
  for select using (
    user_id = (select auth.uid())
    or (is_public and exists (
      select 1 from public.profiles p where p.id = entries.user_id and p.is_public))
  );
create policy "entries: insert own" on public.entries
  for insert with check (user_id = (select auth.uid()));
create policy "entries: update own" on public.entries
  for update using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "entries: delete own" on public.entries
  for delete using (user_id = (select auth.uid()));

-- Collections: same rule as entries.
create policy "collections: read own or public" on public.collections
  for select using (
    user_id = (select auth.uid())
    or (is_public and exists (
      select 1 from public.profiles p where p.id = collections.user_id and p.is_public))
  );
create policy "collections: insert own" on public.collections
  for insert with check (user_id = (select auth.uid()));
create policy "collections: update own" on public.collections
  for update using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "collections: delete own" on public.collections
  for delete using (user_id = (select auth.uid()));

-- Membership: readable when both sides are readable (RLS on the subqueries
-- applies, so a public collection never reveals a private entry).
create policy "collection_entries: read when both visible" on public.collection_entries
  for select using (
    exists (select 1 from public.collections c where c.id = collection_id)
    and exists (select 1 from public.entries e where e.id = entry_id)
  );
-- Writes: only by someone who owns both the collection and the entry.
create policy "collection_entries: insert own" on public.collection_entries
  for insert with check (
    exists (select 1 from public.collections c where c.id = collection_id and c.user_id = (select auth.uid()))
    and exists (select 1 from public.entries e where e.id = entry_id and e.user_id = (select auth.uid()))
  );
create policy "collection_entries: delete own" on public.collection_entries
  for delete using (
    exists (select 1 from public.collections c where c.id = collection_id and c.user_id = (select auth.uid()))
  );

grant usage on schema public to anon, authenticated;
grant select on public.profiles, public.entries, public.collections, public.collection_entries to anon, authenticated;
grant update on public.profiles to authenticated;
grant insert, update, delete on public.entries, public.collections to authenticated;
grant insert, delete on public.collection_entries to authenticated;
grant execute on function public.username_available(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Storage: one private bucket. Files live at "<user_id>/<entry_id>/<file>".
-- Owners can do anything in their own folder; anyone can read the files of an
-- entry that is public on a public profile (the app hands out signed URLs).
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'entries', 'entries', false, 31457280,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/tiff']
)
on conflict (id) do nothing;

create policy "entries bucket: owner insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'entries' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "entries bucket: owner update" on storage.objects
  for update to authenticated
  using (bucket_id = 'entries' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'entries' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "entries bucket: owner delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'entries' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "entries bucket: read own or public" on storage.objects
  for select
  using (
    bucket_id = 'entries'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or exists (
        select 1
        from public.entries e
        join public.profiles p on p.id = e.user_id
        where e.id::text = (storage.foldername(name))[2]
          and e.user_id::text = (storage.foldername(name))[1]
          and e.is_public
          and p.is_public
      )
    )
  );
