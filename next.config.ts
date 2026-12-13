import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Statische site: Amplify serveert de map out/ zonder server.
  output: "export",
  // Een build naast de draaiende dev-server mag diens .next niet overschrijven.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  devIndicators: false,
  allowedDevOrigins: ["dionsnoeijen.polysynergy.home"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
