import type { NextConfig } from "next";
import path from "node:path";

const repoRoot = path.resolve(__dirname, "..");

const nextConfig: NextConfig = {
  // Self-contained server bundle for the Docker image (see ../Dockerfile).
  output: "standalone",
  outputFileTracingRoot: repoRoot,
  // Shared package ships TypeScript source.
  transpilePackages: ["@zuari/shared"],
  // The package lives in ../packages/shared, outside this app, so Turbopack's root must be the repo root.
  turbopack: { root: repoRoot },
  // Photos (several per submission) and documents are posted through server actions.
  experimental: { serverActions: { bodySizeLimit: "40mb" } },
};

export default nextConfig;
