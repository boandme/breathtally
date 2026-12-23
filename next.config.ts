import type { NextConfig } from "next";

// NEXT_PUBLIC_STATIC=1 builds the static site for GitHub Pages; API handlers (route.api.ts) then run in the browser.
const isStatic = process.env.NEXT_PUBLIC_STATIC === "1";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  pageExtensions: isStatic ? ["tsx", "ts"] : ["tsx", "ts", "api.ts"],
  ...(isStatic
    ? { output: "export" as const, basePath: process.env.NEXT_PUBLIC_BASE_PATH || undefined, trailingSlash: true, images: { unoptimized: true } }
    : {}),
};

export default nextConfig;
