import { Hono } from "hono";
import type { Match } from "../../shared/scoreboard";
import { requireAuth, type Variables } from "../auth/middleware";
import { listActiveGames } from "../db";
import type { Bindings } from "../env";
import { ended, events, readRoom, venueEvents } from "../scoreboard/room";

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
    games.map(({ id, title, minPlayers, maxPlayers, playTimeMin, playTimeMax, thumbnailUrl, createdAt }) => ({
      id,
      title,
      minPlayers,
      maxPlayers,
      playTimeMin,
      playTimeMax,
      thumbnailUrl,
      createdAt,
    })),
  );
});

layouts.get("/venue/events", (c) => {
  if (c.req.header("Upgrade")?.toLowerCase() !== "websocket") return c.json({ error: "接続できません" }, 400);
  return venueEvents(c.env).fetch("https://events/venue", { headers: c.req.raw.headers });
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
layouts.get(matchPath, async (c) => {
  const { roomId, matchId } = c.req.param();
  const follow = c.req.query("follow") === "1";
  const room = await readRoom(c.env.DB, roomId);
  if (!room) return c.json(ended, 410);
  let selected: Match = room;
  let nextMatchId: string | null = null;
  const previous = room.matchId !== matchId;
  if (previous || room.endedAt !== null) {
    // 発表直後に再戦が始まった場合も、同じ卓の直前の対戦だけを対象とする。
    if (!follow || (previous && room.endedAt !== null)) return c.json(ended, 410);
    const state = await c.env.DB.prepare("SELECT state FROM score_matches WHERE id=? AND room_id=? AND round=?")
      .bind(matchId, roomId, previous ? room.round - 1 : room.round)
      .first<string>("state");
    if (!state) return c.json(ended, 410);
    selected = JSON.parse(state) as Match;
    const sameGame =
      selected.gameId === null
        ? room.gameId === null && selected.title === room.title
        : selected.gameId === room.gameId;
    if (!sameGame || selected.endedAt === null) return c.json(ended, 410);
    if (previous) nextMatchId = room.matchId;
  }
  const { title, low, live, endedAt, gameId } = selected;
  const categories = follow && !live && endedAt !== null ? selected.categories : undefined;

  return c.json({
    roomId,
    matchId,
    version: room.version,
    title,
    low,
    live,
    roomName: selected.roomName ?? "スコアボード",
    gameRound: selected.gameRound ?? selected.round,
    ...(follow ? { gameId, endedAt, nextMatchId } : {}),
    ...(categories ? { categories } : {}),
    players: selected.players.map(({ displayName, ready, points, avatarUrl, breakdown }) => ({
      displayName,
      ready,
      ...(follow ? { avatarUrl } : {}),
      ...(live || endedAt !== null ? { points } : {}),
      ...(categories ? { breakdown } : {}),
    })),
  });
});

layouts.get(`${matchPath}/events`, async (c) => {
  if (c.req.header("Upgrade")?.toLowerCase() !== "websocket") return c.json({ error: "接続できません" }, 400);
  const { roomId, matchId } = c.req.param();
  const params = new URLSearchParams({ roomId, matchId });
  return events(c.env, roomId).fetch(`https://events/?${params}`, { headers: c.req.raw.headers });
});
