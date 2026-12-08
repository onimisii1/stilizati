import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page here depends on who is signed in, so pages render per request
  // and Cache Components stays off.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  experimental: {
    // Entry forms post metadata only; images go straight from the browser to storage.
    serverActions: { bodySizeLimit: "1mb" },
  },
};

export default nextConfig;
