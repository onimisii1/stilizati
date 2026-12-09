import { ImageResponse } from "next/og";
import sharp from "sharp";
import { BUCKET, entryLabel, hostOf, isUuid } from "@/lib/entries";
import { createClient } from "@/lib/supabase/server";

/**
 * Share-preview image for one public entry (Open Graph / Twitter card).
 * Image entries: the artwork as a 1200px JPEG (the format every chat app
 * accepts). Notes and links: a typographic card. Runs as the requester (a
 * crawler is anonymous), so RLS only ever serves public work.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return new Response("Not found", { status: 404 });

  const supabase = await createClient();
  const { data: entry } = await supabase
    .from("entries")
    .select("id, kind, title, body, url, display_path, is_public, profiles(username, display_name)")
    .eq("id", id)
    .eq("is_public", true)
    .maybeSingle();
  if (!entry) return new Response("Not found", { status: 404 });

  // Short shared cache: if the owner makes it private again, previews stop within the hour.
  const headers = { "Cache-Control": "public, max-age=600, s-maxage=3600" };

  if (entry.display_path) {
    const { data: blob } = await supabase.storage.from(BUCKET).download(entry.display_path);
    if (blob) {
      const jpeg = await sharp(Buffer.from(await blob.arrayBuffer()))
        .resize({ width: 1200, height: 1200, fit: "inside", withoutEnlargement: true })
        .flatten({ background: "#0e0d0c" })
        .jpeg({ quality: 82, mozjpeg: true })
        .toBuffer();
      return new Response(new Uint8Array(jpeg), { headers: { ...headers, "Content-Type": "image/jpeg" } });
    }
  }

  const owner = (Array.isArray(entry.profiles) ? entry.profiles[0] : entry.profiles) as { username: string; display_name: string | null } | null;
  const title = entryLabel(entry);
  const sub = entry.kind === "link" ? hostOf(entry.url) : entry.kind === "text" && entry.title ? entry.body?.slice(0, 160) : undefined;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#0e0d0c",
          color: "#e8e2d4",
          padding: "72px 80px",
          fontFamily: "serif",
        }}
      >
        <div style={{ fontSize: 22, letterSpacing: 3, textTransform: "uppercase", color: "#9a9183" }}>
          {entry.kind === "link" ? "Link" : "Note"}
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: title.length > 60 ? 56 : 76, lineHeight: 1.05 }}>{title.slice(0, 140)}</div>
          {sub && <div style={{ marginTop: 24, fontSize: 30, color: "#9a9183", lineHeight: 1.3 }}>{sub}</div>}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 26, color: "#9a9183" }}>
          <span>{owner ? (owner.display_name ?? `@${owner.username}`) : ""}</span>
          <span style={{ color: "#e8e2d4" }}>
            Stilizati<span style={{ color: "#b23a3a" }}>.</span>
          </span>
        </div>
      </div>
    ),
    { width: 1200, height: 630, headers },
  );
}
