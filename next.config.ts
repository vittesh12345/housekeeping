import type { NextConfig } from "next";

const config: NextConfig = {
  // Both load native or WASM files at runtime, so they must not be bundled.
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
};

export default config;
