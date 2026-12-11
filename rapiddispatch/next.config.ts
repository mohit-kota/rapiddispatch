import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  output: process.env.DOCKER_BUILD === "1" ? "standalone" : undefined,
  turbopack: {
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
  poweredByHeader: false,
  async rewrites() {
    return [
      { source: "/bookings/:path*", destination: "/api/bookings/:path*" },
      { source: "/ambulances", destination: "/api/ambulances" },
    ];
  },
};
export default nextConfig;
