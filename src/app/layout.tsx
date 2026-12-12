import type { Metadata, Viewport } from "next";
import { Big_Shoulders_Stencil, JetBrains_Mono } from "next/font/google";
import "./globals.css";

// Stencilled sign lettering for headings and the wordmark.
const display = Big_Shoulders_Stencil({ variable: "--font-display-face", subsets: ["latin"], weight: ["700", "800", "900"], adjustFontFallback: false });
// Everything else is monospace, like painted bay numbers and parking tickets.
const mono = JetBrains_Mono({ variable: "--font-mono-face", subsets: ["latin"], weight: ["400", "700"] });

// Absolute base for share-preview URLs (og:image must be absolute).
const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: "Stilizati", template: "%s — Stilizati" },
  description: "A place to keep and show your creative work.",
  // Full-screen and titled when added to an iPhone home screen.
  appleWebApp: { capable: true, title: "Stilizati", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = { themeColor: "#121314", colorScheme: "dark" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${mono.variable} antialiased`}>
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
