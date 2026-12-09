-- Blur placeholders for image tiles, and undoable deletes.

-- A ~20px WebP as a data: URL, shown under the thumbnail while it loads.
alter table public.entries add column blur_data text check (char_length(blur_data) <= 2000);

-- ---------------------------------------------------------------------------
-- Undoable delete. Deleting puts an entry in the trash (deleted_at); it then
-- disappears for everyone, owner included, so no query has to remember to
-- filter it. Undo restores it. Trashed entries older than 10 minutes are
-- purged (files first, through the Storage API, then the row) the next time
-- the owner opens their vault.
-- ---------------------------------------------------------------------------

alter table public.entries add column deleted_at timestamptz;
create index entries_trash_idx on public.entries (user_id, deleted_at) where deleted_at is not null;

drop policy "entries: read own or public" on public.entries;
create policy "entries: read own or public" on public.entries
  for select using (
    deleted_at is null
    and (
      user_id = (select auth.uid())
      or (is_public and exists (
        select 1 from public.profiles p where p.id = entries.user_id and p.is_public))
    )
  );

-- Trashed rows are invisible to normal queries, so moving in and out of the
-- trash goes through these functions, each limited to the caller's own rows.
create or replace function public.trash_entries(ids uuid[])
returns int
language sql
security definer
set search_path = ''
as $$
  with t as (
    update public.entries set deleted_at = now()
    where id = any(ids) and user_id = auth.uid() and deleted_at is null
    returning 1
  )
  select count(*)::int from t;
$$;

create or replace function public.restore_entries(ids uuid[])
returns int
language sql
security definer
set search_path = ''
as $$
  with t as (
    update public.entries set deleted_at = null
    where id = any(ids) and user_id = auth.uid() and deleted_at is not null
    returning 1
  )
  select count(*)::int from t;
$$;

create or replace function public.trashed_entries_due()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.entries
  where user_id = auth.uid() and deleted_at < now() - interval '10 minutes'
  limit 200;
$$;

create or replace function public.purge_entries(ids uuid[])
returns int
language sql
security definer
set search_path = ''
as $$
  with t as (
    delete from public.entries
    where id = any(ids) and user_id = auth.uid() and deleted_at is not null
    returning 1
  )
  select count(*)::int from t;
$$;

revoke execute on function public.trash_entries(uuid[]), public.restore_entries(uuid[]),
  public.trashed_entries_due(), public.purge_entries(uuid[]) from public, anon;
grant execute on function public.trash_entries(uuid[]), public.restore_entries(uuid[]),
  public.trashed_entries_due(), public.purge_entries(uuid[]) to authenticated;
