# Stilizati

A quiet, editorial archive for creative work. Every user gets a private **vault**
for images, sketches, notes and links, organised into **collections** and
**tags**, with search and filters. Anything can be flipped to **public**, and
public work appears on the user's profile at `/username`.

## Stack, and why

| Piece | Choice | Why |
| --- | --- | --- |
| App | **Next.js 16** (App Router, Server Actions, TypeScript) | One codebase for UI and server logic; server-rendered pages make the public profiles fast and indexable; server actions keep form handling simple. |
| Data + auth | **Supabase** (Postgres, Auth, Storage) | Email/password and Google sign-in out of the box, and **row-level security**, so privacy is enforced by the database itself, not by app code that could have a bug. |
| Images | **Supabase Storage** + **sharp** | The browser uploads the original straight to Storage (big files never pass through the server); the server then makes a 640 px WebP thumbnail and a 2000 px WebP display copy. Works on Supabase's free plan, which has no on-the-fly image transforms. |
| Styling | **Tailwind CSS 4** | Small design system in `src/app/globals.css`: neutral paper/ink palette, hairline borders, Instrument Serif headings with Inter Tight text. |

Laravel + React would also work, but it would mean building auth, storage
policies and privacy checks by hand, which Supabase already gives us.

## How privacy works

- Entries, collections and profiles are **private by default**.
- Others can see an entry only if **the entry is public and its owner's profile
  is public**. The same rule applies to collections. A public collection shows
  only its public entries.
- These rules are Postgres RLS policies in
  [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql).
  The Storage bucket is private and has matching policies, and the app hands
  out short-lived signed URLs, so a private image's file can't be fetched even
  if someone guesses its path.
- When owners open their own public profile, they see exactly what visitors see,
  plus a banner if the profile is still private.

## Set up

You need Node 20+ and a Supabase project (the free tier is fine).

1. **Create a Supabase project** at [supabase.com](https://supabase.com).
2. **Configure env vars:**
   ```bash
   cp .env.example .env.local
   ```
   Fill in `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   (Project Settings → API). Fill in `DATABASE_URL` too: Connect → *Session
   pooler* connection string, with your database password.
3. **Install and create the schema:**
   ```bash
   npm install
   npm run db:migrate
   ```
   This applies everything in `supabase/migrations/` once, in order. You can
   also paste the SQL file into the Supabase SQL editor instead.
4. **Auth settings** (Supabase → Authentication → URL Configuration):
   - Site URL: `http://localhost:3000` (your real domain in production)
   - Redirect URLs: add `http://localhost:3000/auth/callback` (and the
     production equivalent)
   - Supabase's built-in email sender only allows a few emails an hour and
     rejects test domains like `example.com`. Before real users sign up, add
     your own SMTP under Authentication → Emails → SMTP Settings (e.g. Resend).
   - Email confirmation is on by default. New users get a link that lands on
     `/auth/callback`. Turn it off under Authentication → Sign In / Providers →
     Email if you want instant sign-up while developing.
5. **Run it:**
   ```bash
   npm run dev
   ```
   Open http://localhost:3000.
6. **Check privacy rules** (optional, but do it after any schema change):
   ```bash
   npm run test:privacy
   ```
   This creates two throwaway users, checks 28 rules as owner, other user
   and logged-out visitor, then deletes the users and their files.

> **Windows:** run commands from a path whose letter case matches the folder
> on disk (e.g. `D:\Onota\Stilizati`). A case mismatch makes the bundler load
> React twice, and the build fails with "Cannot read properties of null
> (reading 'useContext')".

### Google sign-in (optional)

1. In Google Cloud Console, create an OAuth client (type *Web application*).
   Add the redirect URI Supabase shows under Authentication → Providers →
   Google (`https://<ref>.supabase.co/auth/v1/callback`).
2. Paste the client ID and secret into that Supabase provider page and enable it.
3. Set `NEXT_PUBLIC_ENABLE_GOOGLE_AUTH=true` in `.env.local`.

Google users get a username derived from their email. They can change it in
Settings.

## Project layout

```
src/
  proxy.ts                  session refresh + /vault gate (Next 16's "middleware")
  app/
    page.tsx                landing
    login/ signup/          auth forms; auth/callback/ finishes OAuth + email links
    vault/                  private dashboard: grid, new, entries/[id], collections, settings
    [username]/             public profile, entries/[id], collections/[id]
    actions/                server actions (auth, entries, collections, profile)
  components/               EntryForm, SketchPad, FilterBar, EntryCard (masonry), …
  lib/                      supabase clients, queries, image processing (sharp)
supabase/migrations/        schema, RLS, storage bucket + policies
scripts/migrate.mjs         applies migrations via DATABASE_URL
scripts/test-privacy.mjs    end-to-end RLS/Storage checks against your project
```

## Notes and limits (MVP)

- Grids show up to 300 entries per view. Pagination is a next step.
- The search box matches substrings in title, note, link, medium, process notes
  and tags (trigram-indexed).
- You can't replace an entry's image. Delete the entry and add it again.
- HEIC photos aren't accepted. Export them as JPEG first.
- Derivatives drop EXIF metadata (GPS etc.). The original file is kept
  unchanged and shown through "View original".
