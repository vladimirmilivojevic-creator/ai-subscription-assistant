import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Standalone output only for the Docker image; Vercel and `next start` use the default.
  output: process.env.NEXT_STANDALONE === "1" ? "standalone" : undefined,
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
