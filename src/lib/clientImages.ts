// Browser-side image prep before upload.
import { MAX_UPLOAD_BYTES } from "@/lib/upload";

const ACCEPTED = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif", "image/tiff"]);

export function isHeicFile(f: File) {
  return /^image\/hei[cf]/i.test(f.type) || /\.(heic|heif)$/i.test(f.name);
}

/** Quick checks while picking files; returns an error message or null. */
export function checkImageFile(f: File): string | null {
  if (!isHeicFile(f) && !ACCEPTED.has(f.type)) return `${f.name}: use JPEG, PNG, WebP, GIF, AVIF, TIFF or HEIC.`;
  if (f.size > MAX_UPLOAD_BYTES) return `${f.name} is over 30 MB.`;
  return null;
}

/**
 * Make a file uploadable. iPhone HEIC photos become JPEG here, because the
 * server's image library can't read HEIC. The converter (a ~2 MB WebAssembly
 * build of libheif) is only downloaded when a HEIC file is actually picked.
 */
export async function toUploadable(f: File): Promise<File> {
  if (!isHeicFile(f)) return f;
  const { heicTo } = await import("heic-to");
  let jpeg: Blob;
  try {
    jpeg = await heicTo({ blob: f, type: "image/jpeg", quality: 0.92 });
  } catch {
    throw new Error("this HEIC photo couldn't be converted. Export it as JPEG and try again.");
  }
  const out = new File([jpeg], f.name.replace(/\.(heic|heif)$/i, "") + ".jpg", { type: "image/jpeg" });
  if (out.size > MAX_UPLOAD_BYTES) throw new Error(`${f.name} is over 30 MB once converted.`);
  return out;
}

/** "poster_final-v2.jpg" → "poster final v2"; the default title in bulk uploads. */
export function titleFromFilename(name: string) {
  return name.replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ").trim().slice(0, 200);
}
