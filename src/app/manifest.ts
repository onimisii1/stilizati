import type { MetadataRoute } from "next";

/**
 * Web app manifest: makes Stilizati installable (Add to Home Screen / Install
 * app) and, once installed on Android or desktop Chrome, a target in the
 * system Share sheet: shared photos, links and text go to /share.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Stilizati",
    short_name: "Stilizati",
    description: "A quiet place to keep and show your creative work.",
    id: "/vault",
    start_url: "/vault",
    scope: "/",
    display: "standalone",
    background_color: "#0e0d0c",
    theme_color: "#0e0d0c",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [{ name: "New entry", url: "/vault/new", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] }],
    // Not in Next's manifest type yet, but part of the Web Share Target spec.
    ...({
      share_target: {
        action: "/share",
        method: "POST",
        enctype: "multipart/form-data",
        params: {
          title: "title",
          text: "text",
          url: "url",
          files: [{ name: "files", accept: ["image/*"] }],
        },
      },
    } as object),
  };
}
