import { env } from "node:process";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

const testSecrets = {
  DISCORD_CLIENT_SECRET: "test-only",
  DISCORD_ALLOWED_GUILD_ID: "test-guild",
  DISCORD_ADMIN_IDS: "test-admin",
};

// Wrangler は Miniflare の上書きより先に secrets.required を確認する。
Object.assign(env, testSecrets);

export default defineConfig({
  plugins: [
    cloudflareTest(async () => {
      const migrations = await readD1Migrations("migrations");
      return {
        wrangler: { configPath: "./wrangler.jsonc" },
        miniflare: { bindings: { TEST_MIGRATIONS: migrations, ...testSecrets } },
      };
    }),
  ],
  test: {
    setupFiles: ["./src/worker/test-setup.ts"],
  },
});
