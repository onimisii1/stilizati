@AGENTS.md

# Stilizati: notes for AI coding sessions

A creative archive: a private vault per user plus an optional public profile at
`/username`. Next.js 16 (App Router, server actions) + Supabase (Auth,
Postgres, Storage) + sharp + Tailwind 4. The README covers setup.

## Rules that matter

1. **Privacy is enforced in the database.** Row-level security policies in
   `supabase/migrations/` decide who sees what. Others see an entry or
   collection only when it is public **and** its owner's profile is public. The
   Storage bucket `entries` is private and has matching policies; the app hands
   out signed URLs. Never "fix" a visibility bug by filtering in app code alone,
   and never use a service-role key in the app.
2. **Schema changes are new migration files** (`supabase/migrations/000N_*.sql`),
   applied with `npm run db:migrate`. Never edit an applied migration.
3. **After any change to policies, tables or storage, run `npm run test:privacy`**
   (needs `.env.local`). It creates two throwaway users, runs the owner, other
   user and visitor checks against the real project, and cleans up. Add a check
   for every new rule.
4. **Files live at `<user_id>/<entry_id>/<file>`.** A check constraint and the
   storage policies depend on that layout. Derivatives are versioned
   (`thumb-<v>.webp`, `display-<v>.webp`) so replaced images are never served
   stale. Deleting a user does not delete their files: delete through the
   Storage API first (see `deleteAccount`).
5. **Uploads go browser → Storage directly.** Server actions only receive
   metadata (1 MB body limit), then `processEntryImage` makes the WebPs with
   sharp. HEIC is converted to JPEG in the browser (`heic-to`, lazy-loaded),
   because sharp's prebuilt binaries can't decode it.
6. **Fetching user-supplied URLs goes through `src/lib/linkPreview.ts`**, which
   blocks private/loopback addresses and re-checks every redirect hop. Don't
   call `fetch` on a user URL anywhere else.
7. **Next.js 16 conventions:** `src/proxy.ts` is the middleware (session refresh
   and the `/vault` gate); `params`/`searchParams` are Promises. Cache
   Components is deliberately off, because every page depends on the session.

8. **Deleting an entry means trashing it** (`trash_entries`): RLS hides rows with
   `deleted_at` from everyone, so app queries need no extra filter. Undo calls
   `restore_entries`; `src/lib/trash.ts` purges after 10 minutes. Only account
   deletion removes rows directly.

## Gotchas

- **Windows:** run `next dev`/`next build` from a path whose letter case matches
  the folder on disk (`D:\Onota\Stilizati`). A mismatch loads React twice and
  fails with "Cannot read properties of null (reading 'useContext')".
- Component CSS classes (`.btn`, `.field`, …) live in `@layer components` in
  `globals.css`, so Tailwind utilities can override them. Keep new ones there.
- Adding entries from the client goes through `src/lib/addEntry.ts` (form and
  paste share it). Pasted entries reach the vault grid through the window
  events in `src/lib/pendingEntries.ts`. Toasts: `toast()` from `Toaster.tsx`.
- Grid tiles are `<a data-entry-id>`; `LightboxScope` intercepts plain clicks
  on them, so keep that attribute on any new tile component.
- Forms that show server errors use `useFormAction` (not a bare `<form action>`),
  so React doesn't clear what the user typed.
- `after()` callbacks in Server Components can't read cookies; pass in what
  they need (see the access token handed to `purgeTrash` in the vault layout).
- Supabase's built-in email sender rejects `example.com` and allows only a few
  emails an hour. Test auth emails with real SMTP configured.

## Commits

Commits are authored as Elie Anakwe, with no AI co-author trailers.
