// Regenerate the app icons (favicon, home-screen and install icons) from one
// SVG: the serif "S." wordmark on paper. Usage: node scripts/make-icons.mjs
import { mkdir, writeFile } from "node:fs/promises";
import sharp from "sharp";

const PAPER = "#f7f6f2";
const INK = "#1b1b19";
const FAINT = "#a9a59c";

/** `inset` shrinks the mark so maskable icons survive circular/rounded crops. */
function svg(size, inset = 0) {
  const s = size;
  const font = Math.round(s * (0.78 - inset));
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">
  <rect width="${s}" height="${s}" fill="${PAPER}"/>
  <text x="50%" y="${Math.round(s * 0.74 - inset * s * 0.12)}" text-anchor="middle"
        font-family="'Instrument Serif', Georgia, 'Times New Roman', serif" font-size="${font}" fill="${INK}">S<tspan fill="${FAINT}">.</tspan></text>
</svg>`);
}

const png = (size, inset) => sharp(svg(size, inset)).png().toBuffer();

await mkdir("public/icons", { recursive: true });
await writeFile("public/icons/icon-192.png", await png(192));
await writeFile("public/icons/icon-512.png", await png(512));
await writeFile("public/icons/maskable-512.png", await png(512, 0.22));
// Next.js file conventions: picked up automatically as <link rel="icon"> / apple-touch-icon.
await writeFile("src/app/icon.png", await png(64));
await writeFile("src/app/apple-icon.png", await png(180));
console.log("icons written");
