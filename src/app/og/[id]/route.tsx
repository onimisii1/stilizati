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
        .flatten({ background: "#121314" })
        .jpeg({ quality: 82, mozjpeg: true })
        .toBuffer();
      return new Response(new Uint8Array(jpeg), { headers: { ...headers, "Content-Type": "image/jpeg" } });
    }
  }

  const owner = (Array.isArray(entry.profiles) ? entry.profiles[0] : entry.profiles) as {
    username: string;
    display_name: string | null;
  } | null;
  const title = entryLabel(entry);
  const sub =
    entry.kind === "link" ? hostOf(entry.url) : entry.kind === "text" && entry.title ? entry.body?.slice(0, 160) : undefined;

  return new ImageResponse(
    <div
      style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#121314", color: "#e7e4db" }}
    >
      {/* Yellow-and-black warning tape across the top, as on the site. */}
      <div
        style={{
          height: 18,
          width: "100%",
          backgroundImage: "repeating-linear-gradient(-45deg, #f5c518 0 16px, #0d0d0d 16px 32px)",
        }}
      />
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 80px 64px",
          fontFamily: "monospace",
        }}
      >
        <div style={{ display: "flex" }}>
          <div
            style={{
              display: "flex",
              fontSize: 22,
              letterSpacing: 4,
              textTransform: "uppercase",
              background: "#f5c518",
              color: "#111",
              padding: "6px 14px",
              fontWeight: 700,
            }}
          >
            {entry.kind === "link" ? "Link" : "Note"}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: title.length > 60 ? 54 : 72, lineHeight: 1.05, textTransform: "uppercase", fontWeight: 700 }}>
            {title.slice(0, 140)}
          </div>
          {sub && <div style={{ marginTop: 24, fontSize: 28, color: "#9b9d9a", lineHeight: 1.35 }}>{sub}</div>}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 26, color: "#9b9d9a" }}>
          <span>{owner ? (owner.display_name ?? `@${owner.username}`) : ""}</span>
          <span
            style={{
              display: "flex",
              background: "#f5c518",
              color: "#111",
              padding: "6px 16px",
              fontWeight: 700,
              letterSpacing: 2,
              textTransform: "uppercase",
            }}
          >
            Stilizati
          </span>
        </div>
      </div>
    </div>,
    { width: 1200, height: 630, headers },
  );
}
