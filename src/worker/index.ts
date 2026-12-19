import { app } from "./app";
import type { Bindings } from "./env";

export { ScoreEvents } from "./scoreboard/events";
export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledController, env: Bindings) {
    await env.DB.prepare("DELETE FROM score_rooms WHERE expires_at <= unixepoch()").run();
  },
};
