-- /share is now the app's share-target endpoint, so nobody can take "share"
-- as a username (it would hide their profile page).
create or replace function public.is_reserved_username(u text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select u = any (array[
    'about','account','admin','api','app','auth','blog','collections','entries',
    'explore','help','home','login','logout','new','privacy','profile','public',
    'search','settings','share','signin','signout','signup','static','support','tags',
    'terms','u','user','users','vault','www','_next'
  ]);
$$;
