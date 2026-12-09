import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Inter_Tight, JetBrains_Mono, UnifrakturMaguntia } from "next/font/google";
import "./globals.css";

const sans = Inter_Tight({ variable: "--font-sans-face", subsets: ["latin"] });
// Tall, sharp high-contrast serif for headings and notes.
const serif = Cormorant_Garamond({ variable: "--font-serif-face", subsets: ["latin"], weight: ["500", "600"], style: ["normal", "italic"] });
// Blackletter, used only for the wordmark.
const blackletter = UnifrakturMaguntia({ variable: "--font-blackletter-face", subsets: ["latin"], weight: "400" });
const mono = JetBrains_Mono({ variable: "--font-mono-face", subsets: ["latin"], weight: ["400"] });

// Absolute base for share-preview URLs (og:image must be absolute).
const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: "Stilizati", template: "%s — Stilizati" },
  description: "A quiet place to keep and show your creative work.",
  // Full-screen and titled when added to an iPhone home screen.
  appleWebApp: { capable: true, title: "Stilizati", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = { themeColor: "#0e0d0c", colorScheme: "dark" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${serif.variable} ${mono.variable} ${blackletter.variable} antialiased`}>
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
