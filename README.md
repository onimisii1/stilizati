# Stilizati

**A raw, industrial archive for creative work, styled like an underground car park.** Every user gets a private **vault** for
images, sketches, notes and links, sorted into **collections** and **tags**,
searchable and filterable. Flip anything to **public** and it appears on your
profile at `/username`. Everything else stays yours.

![The vault: numbered parking bays of work with search and filters](docs/screenshots/04-vault-grid.jpg)

- [What it does](#what-it-does)
- [How it works](#how-it-works)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Google sign-in](#google-sign-in)
- [Going live](#going-live)
- [Scripts](#scripts)
- [Project layout](#project-layout)
- [Database and migrations](#database-and-migrations)
- [Limits and troubleshooting](#limits-and-troubleshooting)

---

## What it does

### Capture

- **Images:** drop up to 30 at once. iPhone HEIC photos are converted to JPEG in
  the browser. Each image can be replaced later.
- **Notes, links and sketches:** links fill in their title, description and
  preview image from the page. Sketches are drawn in the app.
- **Paste or drop anywhere** in the vault (Ctrl/⌘+V or drag): an image becomes
  an image entry, a URL becomes a link, other text becomes a note, all private.
  On a collection page, the new entry goes into that collection.
- **Share from a phone:** once installed, Stilizati appears in the Android and
  desktop Chrome Share menu.
- Optional details on every piece: title, date, medium/tools, process notes and
  tags (with suggestions from tags you've used).

| Add page | Sketch pad |
| --- | --- |
| ![The add page: drop up to 30 images at once](docs/screenshots/02-bulk-upload.jpg) | ![Drawing in the app](docs/screenshots/10-sketch.jpg) |

### Organise and browse

- **Collections** (boards) with a chosen cover and drag-to-arrange order.
- **Search and filters** by type, tag, collection and public/private.
- **Masonry grid** that loads 48 entries at a time and fetches more as you
  scroll. Tiles show a blurred preview until the thumbnail arrives.
- **Lightbox:** click a tile to view it large; ← → or swipe to browse, Esc to
  close, E to edit.

| Lightbox | Collections |
| --- | --- |
| ![Lightbox](docs/screenshots/05-lightbox.jpg) | ![Collections as lettered zones with covers](docs/screenshots/08-collections.jpg) |

### Edit quickly

- **Select many:** shift-click tiles (or tick a tile's corner), then make them
  public or private, tag them, add them to a collection, or delete them.
- **Undo, not "are you sure?":** deleting moves entries to a trash with an Undo.
  Anything still there after 10 minutes is removed for good, files included.
- **In place:** hover a tile to flip it public/private; on an entry page, click
  the title to rename it or "Edit tags" to retag it.
- **Keyboard:** N new entry, / search, E edit, ? for the full list.
- Changes show instantly and roll back with a message if a save fails.

| Bulk edit | Entry page |
| --- | --- |
| ![Three tiles selected with the action bar](docs/screenshots/06-bulk-select.jpg) | ![Entry details beside the work](docs/screenshots/07-entry.jpg) |

### Share

- **Public profile** at `/username` with the user's public work and public
  collections. Private pieces never appear.
- **Share previews:** a profile, collection or entry link pasted into a chat
  app shows the artwork (or a title card for notes and links).
- **Installable:** add it to a phone's home screen or install it on desktop.

| Public profile | On a phone |
| --- | --- |
| ![Public profile of a demo account](docs/screenshots/13-public-profile.jpg) | ![Phone layout](docs/screenshots/15-mobile.jpg) |

### Accounts

Email and password, Google sign-in, password reset by email, and self-service
account deletion (removes every file too).

---

## How it works

### The three parts

```mermaid
flowchart LR
  subgraph Browser["Browser or phone"]
    P[Pages you see]
    A[Paste, drop, sketch]
    U[Direct upload]
  end
  subgraph Next["Next.js app server"]
    NP[Server-rendered pages]
    SA[Server actions]
    SH[sharp image processing]
    PV[Link + share previews]
  end
  subgraph Supa["Supabase"]
    AU[Auth: email, Google]
    DB[(Postgres + row-level security)]
    ST[(Storage: private bucket)]
  end
  P <--> NP
  A --> SA
  NP --> AU
  SA <--> DB
  SH <--> ST
  U -. originals go straight to storage .-> ST
```

### Who can see an entry

Privacy is enforced **in the database**, by Postgres row-level security and
matching Storage policies, so a bug in a page can't leak private work. The app
hands out image links that expire after an hour.

```mermaid
flowchart TD
  Q[Someone asks for an entry or its image] --> O{Is it their own?}
  O -- yes --> S1[Shown to the owner]
  O -- no --> E{Is the entry public?}
  E -- no --> H1[Hidden: 404]
  E -- yes --> F{Is the profile public?}
  F -- no --> H2[Hidden: 404]
  F -- yes --> S2[Shown to everyone]
```

Entries in the trash are hidden from everyone, the owner included, until
they're restored. A public collection shows only its public entries.

### Adding an image

```mermaid
sequenceDiagram
  participant B as Browser
  participant N as App server
  participant D as Supabase Postgres
  participant S as Supabase Storage
  B->>B: Convert HEIC to JPEG (if needed)
  B->>N: Create entry (title, tags, ...)
  N->>D: Insert private row, status "pending"
  N-->>B: Upload path
  B->>S: Upload original (never through the server)
  B->>N: Process image
  N->>S: Download original
  N->>N: sharp: 640px thumb, 2000px display, 16px blur
  N->>S: Save copies (versioned names)
  N->>D: Status "ready"
  N-->>B: Tile appears in the grid
```

The copies drop EXIF metadata (GPS and so on). The original stays untouched
and is shown through "View original".

---

## Tech stack

| Piece | Used for | Why |
| --- | --- | --- |
| **Next.js 16** (App Router, server actions, TypeScript) | Pages, server logic, image processing, share images | One codebase for UI and server; server-rendered public pages are fast and shareable |
| **Supabase Auth** | Email/password, Google, password reset | Ready-made, secure auth |
| **Supabase Postgres** | Profiles, entries, collections, tags, privacy rules | Row-level security makes the database refuse private data |
| **Supabase Storage** | Image files in a private bucket | Same privacy rules; signed, short-lived URLs |
| **sharp** | Thumbnail, display copy and blur for every image | Fast; works on Supabase's free plan (no image transforms) |
| **Tailwind CSS 4** | Design system in `src/app/globals.css` | Underground car park: asphalt and concrete greys with a concrete grain, safety-yellow highlights and hazard tape, Big Shoulders Stencil headings and wordmark, JetBrains Mono for everything else. Navigation is level signs (P1 Vault, P2 Collections…), grid tiles are numbered parking bays (with wheel stops, and a green or red bay light for public or private) with concrete pillars between the columns, and collections are lettered zones. A "max headroom" plate hangs on the hazard tape, and each level's code is painted large on the floor behind its title |
| **heic-to** | iPhone HEIC → JPEG in the browser | Loaded only when a HEIC file is picked |

Laravel + React was the alternative. It would have meant building auth, file
storage and privacy checks by hand, all of which Supabase provides.

---

## Getting started

You need **Node 20+** and a **Supabase project** (the free tier is fine).

1. **Clone and install**
   ```bash
   git clone https://github.com/onimisii1/stilizati.git
   cd stilizati
   npm install
   ```
2. **Environment:** `cp .env.example .env.local`, then fill in:
   | Variable | Where to find it |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Same page (anon or publishable key) |
   | `DATABASE_URL` | Supabase → Connect → *Session pooler*, with the DB password. Used only by the scripts |
   | `NEXT_PUBLIC_SITE_URL` | Optional locally; set it in production (share links, email links) |
   | `NEXT_PUBLIC_ENABLE_GOOGLE_AUTH` | `true` once Google is set up (see below) |
3. **Create the schema**
   ```bash
   npm run db:migrate
   ```
   Applies `supabase/migrations/*.sql` once each, in order.
4. **Supabase auth settings** (Authentication → URL Configuration):
   - Site URL: `http://localhost:3000`
   - Redirect URLs: `http://localhost:3000/**`
5. **Run it**
   ```bash
   npm run dev
   ```
   Open http://localhost:3000.
6. **Check the privacy rules** (do this after any schema change)
   ```bash
   npm run test:privacy
   ```
   It creates two throwaway users, runs 42 checks as owner, other user and
   logged-out visitor, then deletes everything it made.

---

## Google sign-in

No custom domain is needed: Google sends people back to Supabase
(`https://<ref>.supabase.co/auth/v1/callback`), and Supabase sends them on to
the app.

1. In Google Cloud → Google Auth Platform, set up the consent screen (External,
   name and email only), then create an OAuth client of type *Web
   application*:
   - Authorized JavaScript origins: `http://localhost:3000` (+ the live URL)
   - Authorized redirect URI: `https://<ref>.supabase.co/auth/v1/callback`
2. In Supabase → Authentication → Sign In / Providers → Google, paste the
   client ID and secret and enable it.
3. Set `NEXT_PUBLIC_ENABLE_GOOGLE_AUTH=true`.

A new Google app is in **Testing**: only listed test users (up to 100) can sign
in. Publishing it for everyone needs a public home page and privacy-policy link
on the Branding page. The current setup lives under **stilizatihq@gmail.com**
(project `stilizati`, client "Stilizati web"). New Google users get a username
made from their email and can change it in Settings.

---

## Going live

1. **Deploy** (e.g. Vercel): import the GitHub repo, add the environment
   variables from `.env.local`, and set `NEXT_PUBLIC_SITE_URL` to the live
   address.
2. **Supabase:** set the Site URL to the live address and add
   `https://<live-address>/**` to Redirect URLs.
3. **Google:** add the live address to the OAuth client's JavaScript origins.
   Once the site has a privacy page, publish the app.
4. **Email:** Supabase's built-in sender allows only a few emails an hour and
   rejects test domains. Add your own SMTP (e.g. Resend with a verified
   domain) under Authentication → Emails → SMTP Settings, or sign-up
   confirmations and password resets won't arrive reliably.
5. **Plan limits:** the free Supabase plan pauses a project after 7 days with
   no activity. Leaked-password protection (Authentication → Policies) needs
   the Pro plan.

---

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Local dev server with live reload |
| `npm run build` / `npm start` | Production build / serve it |
| `npm run lint` · `npm run typecheck` | ESLint · TypeScript |
| `npm run db:migrate` | Apply new files in `supabase/migrations/` |
| `npm run test:privacy` | 42 end-to-end privacy checks against the real database |

---

## Project layout

```
src/
  proxy.ts                 session refresh + /vault gate (Next 16's "middleware")
  app/
    page.tsx               landing
    login/ signup/         auth forms
    forgot-password/ reset-password/
    auth/callback/         finishes Google sign-in and email links
    vault/                 private dashboard: grid, new, entries/[id], collections, settings
    [username]/            public profile, entries/[id], collections/[id]
    og/[id]/               share-preview images
    share/                 Web Share Target (phone Share menu)
    manifest.ts            install manifest; icon.png, apple-icon.png
    actions/               server actions: auth, entries, collections, profile, bulk, browse
  components/              EntryForm, SketchPad, InfiniteGrid, Lightbox, Dropdown,
                           TagInput, InlineEdit, PasteToAdd, Shortcuts, Toaster, …
  lib/                     Supabase clients, queries, sharp pipeline, link previews,
                           trash purge, share metadata
supabase/migrations/       schema, RLS, storage bucket + policies
scripts/                   migrate, test-privacy
docs/screenshots/          the screenshots in this README
CLAUDE.md                  rules for AI coding sessions on this repo
```

## Database and migrations

| File | Adds |
| --- | --- |
| `0001_init.sql` | Profiles, entries, collections, memberships; RLS; private Storage bucket and policies; username rules |
| `0002_covers_order_account.sql` | Collection covers, manual ordering, `delete_my_account()` |
| `0003_blur_and_trash.sql` | Blur placeholders; trash with `trash_entries`, `restore_entries`, purge |
| `0004_reserve_share.sql` | Reserves the `share` username |

Never edit an applied migration; add a new file. Files in Storage live at
`<user_id>/<entry_id>/<file>`, and both a check constraint and the storage
policies rely on that layout.

---

## Limits and troubleshooting

- Search matches substrings in title, note, link, medium, process notes and
  tags.
- Link previews arrive a few seconds after saving. The fetcher only reaches
  public http(s) addresses.
- Photos shared from a phone pass through the server, so host limits apply
  (about 4.5 MB per share on Vercel's free plan).
- Animated GIFs are stored as uploaded; their thumbnails are still frames.
- **Windows:** run commands from a path whose letter case matches the folder
  (`D:\Onota\Stilizati`). A mismatch loads React twice and the build fails with
  "Cannot read properties of null (reading 'useContext')".
- **Dev server errors after running for hours** ("static paths worker exited
  with code 3221225794"): stop and restart `npm run dev`.

Commits are authored as Elie Anakwe. See `CLAUDE.md` for the rules AI helpers
follow in this repo.
