import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

// Runs against a local Supabase stack (`npx supabase start`). Reads .env.local.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  test: {
    include: ["tests/integration/**/*.test.ts"],
    environment: "node",
    testTimeout: 30_000,
    fileParallelism: false,
    setupFiles: ["tests/integration/setup.ts"],
  },
});
