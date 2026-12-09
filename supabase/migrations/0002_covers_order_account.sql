-- Collection covers and manual ordering; self-service account deletion.

-- ---------------------------------------------------------------------------
-- Collection cover: one of the owner's own entries. Visitors only ever see it
-- if RLS lets them see that entry, so a private cover stays private.
-- ---------------------------------------------------------------------------

alter table public.collections
  add column cover_entry_id uuid references public.entries (id) on delete set null;

drop policy "collections: insert own" on public.collections;
drop policy "collections: update own" on public.collections;

create policy "collections: insert own" on public.collections
  for insert with check (
    user_id = (select auth.uid())
    and (cover_entry_id is null or exists (
      select 1 from public.entries e where e.id = cover_entry_id and e.user_id = (select auth.uid())))
  );
create policy "collections: update own" on public.collections
  for update using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (cover_entry_id is null or exists (
      select 1 from public.entries e where e.id = cover_entry_id and e.user_id = (select auth.uid())))
  );

-- ---------------------------------------------------------------------------
-- Manual order inside a collection. Null positions sort last, newest first.
-- ---------------------------------------------------------------------------

alter table public.collection_entries add column position int;

create index collection_entries_order_idx on public.collection_entries (collection_id, position);

create policy "collection_entries: update own" on public.collection_entries
  for update using (
    exists (select 1 from public.collections c where c.id = collection_id and c.user_id = (select auth.uid()))
  )
  with check (
    exists (select 1 from public.collections c where c.id = collection_id and c.user_id = (select auth.uid()))
  );

grant update (position) on public.collection_entries to authenticated;

-- ---------------------------------------------------------------------------
-- Delete my account. Removes the auth user; profiles, entries, collections
-- and memberships cascade. The app deletes the user's Storage files first,
-- through the Storage API, because rows in storage.objects don't cascade.
-- ---------------------------------------------------------------------------

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
