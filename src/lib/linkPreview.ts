import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

/**
 * Fetch a link's title, description and preview image (Open Graph / Twitter
 * card tags). Users choose these URLs, so every request (and every redirect
 * hop) is checked to stop the server being used to reach private networks:
 * http(s) on standard ports only, and the host must resolve to public IPs.
 */

export type LinkPreview = { title?: string; description?: string; image?: string };

const UA = "Mozilla/5.0 (compatible; StilizatiLinkPreview/1.0)";
const MAX_HTML = 800_000;
const MAX_IMAGE = 15_000_000;
const TIMEOUT_MS = 6000;

function v4Private(ip: string) {
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) ||
    (a === 198 && (b === 18 || b === 19))
  );
}

function ipPrivate(ip: string) {
  if (isIP(ip) === 4) return v4Private(ip);
  const v6 = ip.toLowerCase();
  const mapped = v6.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return v4Private(mapped[1]);
  return v6 === "::" || v6 === "::1" || /^f[cd]/.test(v6) || /^fe[89ab]/.test(v6) || v6.startsWith("64:ff9b");
}

async function assertPublic(url: URL) {
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("scheme");
  if (url.port && url.port !== "80" && url.port !== "443") throw new Error("port");
  if (url.username || url.password) throw new Error("credentials");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (!addrs.length || addrs.some((a) => ipPrivate(a.address))) throw new Error("private address");
}

/** fetch() with redirects followed by hand, re-checking each hop. */
async function safeFetch(raw: string, accept: string): Promise<Response> {
  let url = new URL(raw);
  for (let hop = 0; hop < 4; hop++) {
    await assertPublic(url);
    const res = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "user-agent": UA, accept },
    });
    const loc = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && loc) {
      url = new URL(loc, url);
      continue;
    }
    return res;
  }
  throw new Error("too many redirects");
}

async function readCapped(res: Response, max: number): Promise<Buffer> {
  const declared = Number(res.headers.get("content-length") ?? 0);
  if (declared > max) throw new Error("too large");
  const reader = res.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      // For HTML the <head> is enough; for images it isn't.
      if (max === MAX_HTML) break;
      throw new Error("too large");
    }
    chunks.push(value);
    // The tags we want live in <head>; stop reading once it's closed.
    if (max === MAX_HTML && Buffer.from(value).includes("</head>")) {
      await reader.cancel();
      break;
    }
  }
  return Buffer.concat(chunks);
}

function decode(s: string) {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/\s+/g, " ")
    .trim();
}

function meta(html: string, keys: string[]) {
  for (const key of keys) {
    const re = new RegExp(
      `<meta[^>]+(?:property|name)=["']${key}["'][^>]*content=["']([^"']*)["']|<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${key}["']`,
      "i",
    );
    const m = html.match(re);
    const v = m?.[1] ?? m?.[2];
    if (v) return decode(v);
  }
  return undefined;
}

export async function fetchLinkPreview(url: string): Promise<LinkPreview> {
  try {
    const res = await safeFetch(url, "text/html,application/xhtml+xml");
    if (!res.ok || !(res.headers.get("content-type") ?? "").includes("html")) return {};
    const html = (await readCapped(res, MAX_HTML)).toString("utf8");
    const title = meta(html, ["og:title", "twitter:title"]) ?? decode(html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] ?? "");
    const description = meta(html, ["og:description", "twitter:description", "description"]);
    const img = meta(html, ["og:image:secure_url", "og:image", "twitter:image", "twitter:image:src"]);
    return {
      title: title?.slice(0, 200) || undefined,
      description: description?.slice(0, 500) || undefined,
      image: img ? new URL(img, res.url || url).toString() : undefined,
    };
  } catch {
    return {};
  }
}

export async function fetchPreviewImage(url: string): Promise<Buffer | null> {
  try {
    const res = await safeFetch(url, "image/*");
    if (!res.ok || !(res.headers.get("content-type") ?? "").startsWith("image/")) return null;
    return await readCapped(res, MAX_IMAGE);
  } catch {
    return null;
  }
}
