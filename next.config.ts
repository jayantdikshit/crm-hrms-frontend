/** @type {import('next').NextConfig} */
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  experimental: {
    optimizePackageImports: ["lucide-react", "recharts"],
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**",
      },
    ],
  },
  // ─── API Proxy ───────────────────────────────────────────────────────────
  // Handled by src/app/api/[[...path]]/route.ts so /api/* forwards cleanly
  // to backend (http://127.0.0.1:3000) without Next's legacy http-proxy
  // DEP0060 warning or unhandledRejection crash when backend is booting.
};

export default nextConfig;
