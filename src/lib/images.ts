import "server-only";
import sharp from "sharp";

/** Grid thumbnail: small, fast, good enough for a 2–5 column masonry grid on retina. */
export const THUMB_WIDTH = 640;
/** Detail view: large but compressed. The original stays untouched for "view original". */
export const DISPLAY_WIDTH = 2000;

export type Derivatives = {
  thumb: Buffer;
  display: Buffer;
  /** Tiny WebP as a data: URL, painted under the thumbnail while it loads. */
  blur: string;
  width: number;
  height: number;
};

/**
 * Make WebP derivatives of an uploaded image. Applies EXIF orientation, and
 * the derivatives carry no metadata (so no camera GPS in what visitors see).
 */
export async function makeDerivatives(input: Buffer): Promise<Derivatives> {
  const base = sharp(input, { failOn: "error", limitInputPixels: 120_000_000, animated: false }).rotate();
  const meta = await base.metadata();
  const oriented = meta.orientation && meta.orientation >= 5;
  const width = (oriented ? meta.height : meta.width) ?? 0;
  const height = (oriented ? meta.width : meta.height) ?? 0;

  const [thumb, display, tiny] = await Promise.all([
    base.clone().resize({ width: THUMB_WIDTH, withoutEnlargement: true }).webp({ quality: 74 }).toBuffer(),
    base.clone().resize({ width: DISPLAY_WIDTH, withoutEnlargement: true }).webp({ quality: 84 }).toBuffer(),
    base.clone().resize({ width: 16 }).webp({ quality: 40 }).toBuffer(),
  ]);
  return { thumb, display, width, height, blur: `data:image/webp;base64,${tiny.toString("base64")}` };
}

export const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
  "image/tiff": "tiff",
};
