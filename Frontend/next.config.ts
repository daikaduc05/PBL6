import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Next.js already type-checks on build (frontend.md §9: the compile step
  // is the primary CI gate).

  // Emails already sent link to /lessons, which has no page of its own.
  async redirects() {
    return [{ source: "/lessons", destination: "/categories", permanent: false }];
  },
};

export default nextConfig;
