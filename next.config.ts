import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  turbopack: {
    root: __dirname,
  },
  // Enable instrumentation.ts for DB startup wait
  experimental: {
    instrumentationHook: true,
  },
};

export default nextConfig;
