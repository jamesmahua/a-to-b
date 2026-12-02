import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Static HTML in out/, so Firebase Hosting can serve the marketing site at "/"
  // next to the four apps (see scripts/build-hosting.mjs).
  output: "export",
  // Shared design tokens are TypeScript source in the monorepo.
  transpilePackages: ["@repo/tokens"],
};

export default nextConfig;
