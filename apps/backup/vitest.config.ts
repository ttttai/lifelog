import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: "./wrangler.jsonc" },
      miniflare: {
        bindings: {
          ACCOUNT_ID: "test-account",
          DATABASE_ID: "test-database",
          D1_EXPORT_TOKEN: "secret-token",
        },
      },
    }),
  ],
});
