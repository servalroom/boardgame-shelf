import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

const testSecrets = {
  DISCORD_CLIENT_SECRET: "test-only",
  DISCORD_ALLOWED_GUILD_ID: "test-guild",
  DISCORD_ADMIN_IDS: "test-admin",
};

export default defineConfig({
  plugins: [
    cloudflareTest(async () => {
      const migrations = await readD1Migrations("migrations");
      return {
        config: "./cloudflare.config.ts",
        miniflare: { bindings: { TEST_MIGRATIONS: migrations, ...testSecrets } },
      };
    }),
  ],
  test: {
    setupFiles: ["./src/worker/test-setup.ts"],
  },
});
