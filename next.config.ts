import type { NextConfig } from "next";

const config: NextConfig = {
  // PGlite ships WebAssembly files that must be loaded from node_modules, not bundled.
  serverExternalPackages: ["@electric-sql/pglite"],
  // Keep `next dev` from writing its own instruction files into the repository.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default config;
