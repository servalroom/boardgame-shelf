export type Bindings = {
  ASSETS: Fetcher;
  DB: D1Database;
  SCORE_EVENTS: DurableObjectNamespace;
  BUCKET: R2Bucket;
  DISCORD_CLIENT_ID: string;
  DISCORD_ALLOWED_GUILD_ID: string;
  DISCORD_ADMIN_IDS: string;
  DISCORD_CLIENT_SECRET: string;
  DISCORD_PUBLIC_KEY: string;
};
