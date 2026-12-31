import { Hono } from "hono";
import type { Match } from "../../shared/scoreboard";
import { requireAuth, type Variables } from "../auth/middleware";
import { listActiveGames } from "../db";
import type { Bindings } from "../env";
import { events, readRoom } from "../scoreboard/room";

const origin = "https://cast.game.servalroom.com";
export const layouts = new Hono<{ Bindings: Bindings; Variables: Variables }>();

// Cookie は Shelf にのみ送る。通常の API や更新操作には CORS を適用しない。
layouts.use(
  "*",
  async (c, next) => {
    c.header("Vary", "Origin");
    c.header("Cache-Control", "private, no-store");
    if (c.req.method !== "GET" || c.req.header("Origin") !== origin) return c.json({ error: "forbidden" }, 403);
    c.header("Access-Control-Allow-Origin", origin);
    c.header("Access-Control-Allow-Credentials", "true");
    await next();
  },
  requireAuth,
);

layouts.get("/games", async (c) => {
  const games = await listActiveGames(c.env.DB);
  return c.json(
    games.map(({ id, title, minPlayers, maxPlayers, playTimeMin, playTimeMax, thumbnailUrl }) => ({
      id,
      title,
      minPlayers,
      maxPlayers,
      playTimeMin,
      playTimeMax,
      thumbnailUrl,
    })),
  );
});

layouts.get("/rooms", async (c) => {
  const { results } = await c.env.DB.prepare(`SELECT id AS roomId,
    json_extract(state,'$.matchId') AS matchId,
    COALESCE(json_extract(state,'$.roomName'),'スコアボード') AS roomName,
    json_extract(state,'$.title') AS title
    FROM score_rooms WHERE expires_at>unixepoch() AND json_extract(state,'$.endedAt') IS NULL
    ORDER BY expires_at DESC`).all<Pick<Match, "roomId" | "matchId" | "roomName" | "title">>();
  return c.json(results);
});

const matchPath = "/rooms/:roomId/matches/:matchId";
const ended = { error: "観戦対象の対戦は終了しました" };

async function currentMatch(db: D1Database, roomId: string, matchId: string) {
  const room = await readRoom(db, roomId);
  return room?.matchId === matchId && room.endedAt === null ? room : null;
}

layouts.get(matchPath, async (c) => {
  const { roomId, matchId } = c.req.param();
  const room = await currentMatch(c.env.DB, roomId, matchId);
  if (!room) return c.json(ended, 410);
  const { version, title, low, live } = room;
  return c.json({
    roomId,
    matchId,
    version,
    title,
    low,
    live,
    roomName: room.roomName ?? "スコアボード",
    gameRound: room.gameRound ?? room.round,
    // 参加順のまま返す。「最後に公開」では本人の点数も送らない。
    players: room.players.map(({ displayName, ready, points }) =>
      live ? { displayName, ready, points } : { displayName, ready },
    ),
  });
});

layouts.get(`${matchPath}/events`, async (c) => {
  if (c.req.header("Upgrade")?.toLowerCase() !== "websocket") return c.json({ error: "接続できません" }, 400);
  const { roomId, matchId } = c.req.param();
  if (!(await currentMatch(c.env.DB, roomId, matchId))) return c.json(ended, 410);
  return events(c.env, roomId).fetch(c.req.raw);
});
