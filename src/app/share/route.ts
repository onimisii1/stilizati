import { NextResponse, type NextRequest } from "next/server";
import { createEntry, processEntryImage } from "@/app/actions/entries";
import { BUCKET } from "@/lib/entries";
import { ALLOWED_IMAGE_TYPES } from "@/lib/images";
import { getUser } from "@/lib/supabase/server";
import { MAX_UPLOAD_BYTES } from "@/lib/upload";

const URL_ONLY = /^https?:\/\/\S+$/i;

/**
 * Web Share Target: the installed app receives photos, links or text from the
 * phone's Share sheet here. Everything arrives private, like paste and drop.
 * (Files pass through this server, so hosts with request-size limits, e.g.
 * 4.5 MB on Vercel, cap what can be shared this way.)
 */
export async function POST(request: NextRequest) {
  const back = (query: string) => NextResponse.redirect(new URL(`/vault?${query}`, request.url), 303);
  const { supabase, user } = await getUser();
  if (!user) return NextResponse.redirect(new URL("/login?next=/vault", request.url), 303);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return back("notice=share-failed");
  }

  const files = form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  const title = String(form.get("title") ?? "").trim();
  const text = String(form.get("text") ?? "").trim();
  // Android often puts the link in "text" rather than "url".
  const url = String(form.get("url") ?? "").trim() || (URL_ONLY.test(text) ? text : "");

  let added = 0;
  let skipped = 0;

  for (const file of files.slice(0, 30)) {
    if (!ALLOWED_IMAGE_TYPES[file.type] || file.size > MAX_UPLOAD_BYTES) {
      skipped++;
      continue;
    }
    const fd = new FormData();
    fd.set("kind", "image");
    fd.set("mime", file.type);
    if (title && files.length === 1) fd.set("title", title);
    const res = await createEntry(fd);
    if (!res.ok || !res.uploadPath) {
      skipped++;
      continue;
    }
    const up = await supabase.storage
      .from(BUCKET)
      .upload(res.uploadPath, file, { contentType: file.type, upsert: true, cacheControl: "31536000" });
    if (up.error || !(await processEntryImage(res.id)).ok) {
      skipped++;
      continue;
    }
    added++;
  }

  if (!files.length && (url || text)) {
    const fd = new FormData();
    if (url) {
      fd.set("kind", "link");
      fd.set("url", url);
      if (title) fd.set("title", title);
      if (text && text !== url) fd.set("body", text);
    } else {
      fd.set("kind", "text");
      if (title) fd.set("title", title);
      fd.set("body", text);
    }
    if ((await createEntry(fd)).ok) added++;
    else skipped++;
  }

  return back(`notice=shared&added=${added}&skipped=${skipped}`);
}
