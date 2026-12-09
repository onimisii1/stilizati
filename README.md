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
   This creates two throwaway users, checks 42 rules as owner, other user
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

Notes from setting it up:

- No custom domain is needed. Google sends people back to Supabase
  (`https://<ref>.supabase.co/auth/v1/callback`), and Supabase then sends them
  to the app. In Supabase → Authentication → URL Configuration, the redirect
  list must allow the app's pages (for local work: `http://localhost:3000/**`;
  add the production URL the same way).
- A new Google app is in **Testing**: only the test users listed under Google
  Auth Platform → Audience can sign in (up to 100). Publishing it for everyone
  needs a public home page and privacy-policy link on the Branding page, so it
  has to wait until the site is deployed. Asking only for name and email
  means Google doesn't need to verify the app.
- The current project lives under the Google account stilizatihq@gmail.com
  (project ID `stilizati`, OAuth client "Stilizati web").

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
CLAUDE.md                   notes for AI coding sessions working on this repo
```

## Features at a glance

- **Accounts:** email + password, optional Google, password reset by email,
  self-service account deletion (removes every file too).
- **Entries:** images (drop up to 30 at once; iPhone HEIC converted in the
  browser), notes, links (title, description and preview image fetched from
  the page), and sketches drawn in the app. Images can be replaced later.
- **Organising:** collections with a chosen cover and drag-to-arrange order,
  tags, search, and filters.
- **Grids:** masonry, 48 entries at a time with more loading as you scroll.
  Click a tile to open it in a lightbox (← → to browse, Esc to close).
- **Fast capture:** paste (Ctrl/Cmd+V) or drop anywhere in the vault: images become
  image entries, a URL becomes a link, other text a note, all private. On a
  collection page they go into that collection.
- **Bulk edits:** shift-click a tile (or tick its corner) to start selecting,
  then make public/private, tag, add to a collection or delete in one go.
- **Instant feedback:** visibility changes, bulk edits and pasted entries show
  immediately and roll back if the save fails.
- **Undo, not "are you sure?":** deleting moves entries to the trash with an
  Undo in the toast; anything still there after 10 minutes is purged (files
  too) the next time the owner opens their vault.
- **Keyboard:** N new entry, / search, E edit, ← → and Esc in the lightbox,
  ? for the full list.
- **Tag suggestions** from your existing tags as you type.
- **Quick edits:** hover a tile to flip it public/private; on an entry page,
  click the title to rename it or "Edit tags" to change tags, with no form.
- **Installable:** a web app manifest and icons let people add Stilizati to a
  phone home screen or install it on desktop. Once installed on Android or
  desktop Chrome, it shows up in the Share sheet: shared photos, links and
  text arrive in the vault as private entries (`src/app/share/route.ts`).
  Shared files pass through the server, so host limits apply (4.5 MB per
  request on Vercel). Regenerate icons with `node scripts/make-icons.mjs`.
- **Blur placeholders:** tiles show a blurred preview until the thumbnail loads.
- **Share previews:** public profiles, collections and entries have Open Graph
  and Twitter card tags; `/og/<entryId>` serves the artwork (or a typographic
  card for notes and links). Set `NEXT_PUBLIC_SITE_URL` in production so the
  preview links are absolute and correct.

## Running it for real

- **Email:** Supabase's built-in sender is for testing only (a few emails an
  hour, no test domains). Set up custom SMTP (e.g. Resend) before launch, or
  sign-up confirmations and password resets won't arrive reliably.
- **Supabase free plan:** a project that sees no activity for 7 days is paused.
  Open the dashboard to restore it, or move to a paid plan once people rely on
  the site.
- **Leaked-password protection** (Authentication → Policies) blocks passwords
  known from data breaches. Supabase offers it on the Pro plan; turn it on when
  you upgrade.

## Notes and limits

- Search matches substrings in title, note, link, medium, process notes and
  tags (trigram-indexed).
- Link previews are fetched after the entry saves, so the image appears a few
  seconds later. The fetcher only reaches public http(s) addresses.
- Thumbnails and display copies drop EXIF metadata (GPS etc.). The original
  file is kept unchanged and shown through "View original".
- Animated GIFs are stored as uploaded; their thumbnails are still frames.
