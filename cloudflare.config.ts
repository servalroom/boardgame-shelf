import { bindings, defineConfig, exports, triggers } from "cf/config";

export default defineConfig({
  worker: {
    name: "boardgame-shelf",
    compatibilityDate: "2026-08-08",
    entrypoint: "src/worker/index.ts",
    observability: {
      enabled: true,
    },
    assets: {
      notFoundHandling: "single-page-application",
      runWorkerFirst: ["/api/*", "/auth/*", "/img/*", "/discord/*"],
    },
    domains: ["game.servalroom.com"],
    triggers: [
      triggers.scheduled({
        schedule: "17 * * * *",
      }),
    ],
    env: {
      DISCORD_CLIENT_ID: bindings.text("1536356205101060207"),
      DISCORD_PUBLIC_KEY: bindings.text("635f233a6abc2105a3aeac1ef1e0d6102c46134ec4ca736b702cc56d2cfdf360"),
      DISCORD_CLIENT_SECRET: bindings.secret(),
      DISCORD_ALLOWED_GUILD_ID: bindings.secret(),
      DISCORD_ADMIN_IDS: bindings.secret(),
      DB: bindings.d1({
        name: "boardgame-shelf",
        id: "e68d13e5-22dc-4396-bacd-c17242485d0a",
      }),
      BUCKET: bindings.r2({
        name: "boardgame-shelf-photos",
      }),
      SCORE_EVENTS: bindings.durableObject({
        worker: "boardgame-shelf",
        exportName: "ScoreEvents",
      }),
      ASSETS: bindings.assets(),
    },
    exports: {
      ScoreEvents: exports.durableObject({
        storage: "sqlite",
      }),
    },
  },
});
