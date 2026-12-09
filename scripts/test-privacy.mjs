// End-to-end privacy checks against the Supabase project in .env.local.
// Creates two throwaway users (directly in auth.users, via DATABASE_URL),
// checks what the owner, another user and a logged-out visitor can read and
// write, then deletes the users and their files.
//
// Usage: npm run test:privacy
import { randomBytes, randomUUID } from "node:crypto";
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import pg from "pg";
import sharp from "sharp";

config({ path: ".env.local", quiet: true });
for (const k of ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "DATABASE_URL"]) {
  if (!process.env[k]) {
    console.error(`Set ${k} in .env.local first.`);
    process.exit(1);
  }
}

const tag = randomBytes(3).toString("hex");
const USERS = [
  [`privacy-test-a-${tag}@example.com`, `ptest_a_${tag}`],
  [`privacy-test-b-${tag}@example.com`, `ptest_b_${tag}`],
];
const PASSWORD = randomBytes(18).toString("base64url");
const crypto = { randomUUID };

const db = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await db.connect();
{
  const c = db;
  for (const [email, username] of USERS) {
    await c.query(
      `insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
         raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
         confirmation_token, recovery_token, email_change_token_new, email_change)
       select '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', $1::text,
         extensions.crypt($3::text, extensions.gen_salt('bf')), now(),
         '{"provider":"email","providers":["email"]}', jsonb_build_object('username', $2::text), now(), now(), '', '', '', ''
       where not exists (select 1 from auth.users where email = $1::text)`,
      [email, username, PASSWORD],
    );
    await c.query(
      `insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
       select gen_random_uuid(), u.id, u.id::text, jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true), 'email', now(), now(), now()
       from auth.users u where u.email = $1::text
       and not exists (select 1 from auth.identities i where i.user_id = u.id and i.provider = 'email')`,
      [email],
    );
  }
}

const sessions = [];

async function cleanup() {
  // Files first, through the Storage API (deleting a user doesn't remove them), then the users.
  for (const { c, id } of sessions) {
    const { data: dirs } = await c.storage.from("entries").list(id);
    for (const d of dirs ?? []) {
      const { data: files } = await c.storage.from("entries").list(`${id}/${d.name}`);
      if (files?.length) await c.storage.from("entries").remove(files.map((f) => `${id}/${d.name}/${f.name}`));
    }
  }
  await db.query("delete from auth.users where email like $1", [`privacy-test-%-${tag}@example.com`]);
  await db.end();
}

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const mk = () => createClient(URL_, KEY, { auth: { persistSession: false } });
let pass = 0, fail = 0;
const check = (name, ok, extra = "") => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  — " + extra : ""}`); };

async function login(email) {
  const c = mk();
  const { data, error } = await c.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw new Error(`${email}: ${error.message}`);
  const session = { c, id: data.user.id };
  sessions.push(session);
  return session;
}

try {
  const alice = await login(USERS[0][0]);
  const bob = await login(USERS[1][0]);
  const anon = mk();

  // Reset alice's data from earlier runs.
  await alice.c.from("entries").delete().eq("user_id", alice.id);
  await alice.c.from("collections").delete().eq("user_id", alice.id);
  await alice.c.from("profiles").update({ is_public: false }).eq("id", alice.id);

  const png = await sharp({ create: { width: 40, height: 30, channels: 3, background: "#c33" } }).png().toBuffer();
  const privId = crypto.randomUUID(), pubId = crypto.randomUUID();
  let r = await alice.c.from("entries").insert([
    { id: privId, user_id: alice.id, kind: "image", title: "Secret sketch", is_public: false, tags: [" WIP ", "wip", "Type"], image_path: `${alice.id}/${privId}/original.png` },
    { id: pubId, user_id: alice.id, kind: "image", title: "Final poster", is_public: true, image_path: `${alice.id}/${pubId}/original.png` },
  ]);
  check("alice inserts entries", !r.error, r.error?.message);
  const { data: tagRow } = await alice.c.from("entries").select("tags, search_text").eq("id", privId).single();
  check("tags normalised (trim, lower, dedupe)", JSON.stringify(tagRow?.tags) === '["type","wip"]', JSON.stringify(tagRow?.tags));
  check("search_text maintained", tagRow?.search_text.includes("secret sketch"));

  for (const id of [privId, pubId]) {
    r = await alice.c.storage.from("entries").upload(`${alice.id}/${id}/original.png`, png, { contentType: "image/png", upsert: true });
    check(`alice uploads to own folder (${id === pubId ? "public" : "private"})`, !r.error, r.error?.message);
  }

  const { data: col } = await alice.c.from("collections").insert({ user_id: alice.id, title: "Typography", is_public: true }).select("id").single();
  r = await alice.c.from("collection_entries").insert([{ collection_id: col.id, entry_id: privId }, { collection_id: col.id, entry_id: pubId }]);
  check("alice adds entries to her collection", !r.error, r.error?.message);

  // --- profile private: nothing visible to others
  let { data } = await anon.from("profiles").select("id").eq("id", alice.id);
  check("anon cannot see private profile", data?.length === 0);
  ({ data } = await anon.from("entries").select("id").eq("user_id", alice.id));
  check("anon sees no entries while profile private (even the public one)", data?.length === 0);
  r = await anon.storage.from("entries").createSignedUrl(`${alice.id}/${pubId}/original.png`, 60);
  check("anon cannot sign public entry's file while profile private", !!r.error);

  // --- profile public
  await alice.c.from("profiles").update({ is_public: true }).eq("id", alice.id);
  ({ data } = await anon.from("entries").select("id").eq("user_id", alice.id));
  check("anon sees exactly the public entry", data?.length === 1 && data[0].id === pubId, JSON.stringify(data));
  ({ data } = await bob.c.from("entries").select("id").eq("user_id", alice.id));
  check("bob sees exactly the public entry", data?.length === 1 && data[0].id === pubId);
  ({ data } = await anon.from("collection_entries").select("entry_id").eq("collection_id", col.id));
  check("public collection exposes only public entries", data?.length === 1 && data[0].entry_id === pubId, JSON.stringify(data));

  r = await anon.storage.from("entries").createSignedUrl(`${alice.id}/${pubId}/original.png`, 60);
  let ok = false;
  if (r.data?.signedUrl) ok = (await fetch(r.data.signedUrl)).status === 200;
  check("anon can fetch public entry's file", ok);
  r = await anon.storage.from("entries").createSignedUrl(`${alice.id}/${privId}/original.png`, 60);
  check("anon cannot sign private entry's file", !!r.error || !r.data?.signedUrl);
  r = await bob.c.storage.from("entries").download(`${alice.id}/${privId}/original.png`);
  check("bob cannot download private entry's file", !!r.error);

  // --- collection private hides it
  await alice.c.from("collections").update({ is_public: false }).eq("id", col.id);
  ({ data } = await anon.from("collections").select("id").eq("id", col.id));
  check("private collection hidden from anon", data?.length === 0);

  // --- writes by others
  r = await bob.c.from("entries").update({ title: "hacked" }).eq("id", pubId).select();
  check("bob cannot edit alice's entry", (r.data?.length ?? 0) === 0);
  r = await bob.c.from("entries").delete().eq("id", pubId).select();
  check("bob cannot delete alice's entry", (r.data?.length ?? 0) === 0);
  r = await bob.c.from("entries").insert({ user_id: alice.id, kind: "text", body: "x" });
  check("bob cannot insert as alice", !!r.error);
  r = await bob.c.storage.from("entries").upload(`${alice.id}/${pubId}/original.png`, png, { contentType: "image/png", upsert: true });
  check("bob cannot overwrite alice's file", !!r.error);
  const { data: bcol } = await bob.c.from("collections").insert({ user_id: bob.id, title: "Mine" }).select("id").single();
  r = await bob.c.from("collection_entries").insert({ collection_id: bcol.id, entry_id: pubId });
  check("bob cannot put alice's entry in his collection", !!r.error);
  await bob.c.from("collections").delete().eq("id", bcol.id);
  r = await bob.c.from("profiles").update({ bio: "hacked" }).eq("id", alice.id).select();
  check("bob cannot edit alice's profile", (r.data?.length ?? 0) === 0);
  r = await anon.from("entries").insert({ user_id: alice.id, kind: "text", body: "x" });
  check("anon cannot insert", !!r.error);
  r = await alice.c.from("entries").update({ image_path: `${bob.id}/${pubId}/x.png` }).eq("id", pubId);
  check("alice cannot point an entry at another user's folder", !!r.error);

  // --- usernames
  r = await anon.rpc("username_available", { candidate: USERS[0][1] });
  check("taken username reported unavailable", r.data === false);
  r = await anon.rpc("username_available", { candidate: "vault" });
  check("reserved username unavailable", r.data === false);
  r = await anon.rpc("username_available", { candidate: "fresh_name_123" });
  check("free username available", r.data === true);
  r = await alice.c.from("profiles").update({ username: "settings" }).eq("id", alice.id);
  check("reserved username rejected by DB", !!r.error);

  // --- covers, ordering, account deletion (migration 0002)
  const { data: bcol2 } = await bob.c.from("collections").insert({ user_id: bob.id, title: "Bob's" }).select("id").single();
  r = await bob.c.from("collections").update({ cover_entry_id: pubId }).eq("id", bcol2.id);
  check("bob cannot use alice's entry as his cover", !!r.error);
  await bob.c.from("collections").delete().eq("id", bcol2.id);
  r = await alice.c.from("collections").update({ cover_entry_id: pubId }).eq("id", col.id);
  check("alice can set her own cover", !r.error, r.error?.message);
  r = await bob.c.from("collection_entries").update({ position: 99 }).eq("collection_id", col.id).select();
  check("bob cannot reorder alice's collection", (r.data?.length ?? 0) === 0);
  r = await alice.c.from("collection_entries").update({ position: 1 }).eq("collection_id", col.id).eq("entry_id", pubId).select();
  check("alice can reorder her collection", r.data?.length === 1, r.error?.message);
  r = await anon.rpc("delete_my_account");
  check("anon cannot call delete_my_account", !!r.error);

  // --- trash (migration 0003): deleted entries vanish for everyone until restored
  await alice.c.from("collections").update({ is_public: true }).eq("id", col.id);
  r = await bob.c.rpc("trash_entries", { ids: [pubId] });
  check("bob cannot trash alice's entry", r.data === 0, JSON.stringify(r.data));
  r = await alice.c.rpc("trash_entries", { ids: [pubId] });
  check("alice can trash her entry", r.data === 1, r.error?.message);
  ({ data } = await anon.from("entries").select("id").eq("id", pubId));
  check("trashed entry hidden from visitors", data?.length === 0);
  ({ data } = await alice.c.from("entries").select("id").eq("id", pubId));
  check("trashed entry hidden from its owner's queries", data?.length === 0);
  r = await anon.storage.from("entries").createSignedUrl(`${alice.id}/${pubId}/original.png`, 60);
  check("trashed entry's file not readable by visitors", !!r.error || !r.data?.signedUrl);
  r = await bob.c.rpc("restore_entries", { ids: [pubId] });
  check("bob cannot restore alice's entry", r.data === 0, JSON.stringify(r.data));
  r = await alice.c.rpc("restore_entries", { ids: [pubId] });
  check("alice can restore (undo)", r.data === 1, r.error?.message);
  ({ data } = await anon.from("entries").select("id").eq("id", pubId));
  check("restored public entry visible again", data?.length === 1);
  r = await anon.rpc("trash_entries", { ids: [pubId] });
  check("anon cannot trash", !!r.error);

  console.log(`
  ${pass} passed, ${fail} failed`);
} finally {
  await cleanup();
}
process.exit(fail ? 1 : 0);
