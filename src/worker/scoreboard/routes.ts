import { Hono } from "hono";
import {
  canAdvance,
  canManage,
  type DisplayRoom,
  type Match,
  type Profile,
  parseBreakdown,
  parseCategories,
  parsePoints,
  type Room,
  type Summary,
} from "../../shared/scoreboard";
import type { User } from "../../shared/types";
import { requireAuth, requireSameOrigin, type Variables } from "../auth/middleware";
import { getGameById } from "../db";
import type { Bindings } from "../env";

import { ended, events, gone, readRoom, venueEvents } from "./room";
import { insertTable } from "./table-names";

export const scoreboard = new Hono<{ Bindings: Bindings; Variables: Variables }>();
scoreboard.use(
  "*",
  requireAuth,
  async (c, next) => requireSameOrigin(c, next),
  async (c, next) => {
    c.header("Cache-Control", "private, no-store");
    await next();
  },
);

function profile({ id, displayName, avatarUrl }: Profile): Profile {
  return { id, displayName, avatarUrl };
}
function view(room: Room, user: User): Room {
  if (room.live || room.endedAt) return room;
  return {
    ...room,
    players: room.players.map((p) => (p.id === user.id ? p : { ...profile(p), ready: p.ready, points: null })),
  };
}

const stale = { error: "卓が更新されました。内容を確認してもう一度操作してください" };
const forbidden = { error: "オーナーまたは管理者のみ操作できます" };
const summary = `json_extract(state,'$.roomId') AS roomId,json_extract(state,'$.matchId') AS matchId,
 json_extract(state,'$.roomName') AS roomName,json_extract(state,'$.gameRound') AS gameRound,
 json_extract(state,'$.round') AS round,json_extract(state,'$.title') AS title,
 json_extract(state,'$.owner') AS owner,json_extract(state,'$.endedAt') AS endedAt,
 json_array_length(state,'$.players') AS count,
 (SELECT json_extract(value,'$.points') FROM json_each(state,'$.players') WHERE json_extract(value,'$.id')=?) AS myPoints`;
type SummaryRow = Omit<Summary, "owner"> & { owner: string };
function toSummary(row: SummaryRow): Summary {
  return { ...row, owner: JSON.parse(row.owner) };
}

scoreboard.get("/rooms", async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT ${summary},version,json_extract(state,'$.gameId') AS gameId,
      (SELECT json_group_array(json_remove(value,'$.points','$.breakdown')) FROM json_each(state,'$.players')) AS players,
      (SELECT json_group_array(json_object('matchId',id,'title',json_extract(state,'$.title'),
          'round',round,'gameRound',json_extract(state,'$.gameRound')))
       FROM (SELECT id,state,round FROM score_matches
             WHERE room_id=score_rooms.id AND round<json_extract(score_rooms.state,'$.round')
             ORDER BY round DESC LIMIT 2)) AS recent
     FROM score_rooms WHERE expires_at>unixepoch() ORDER BY expires_at DESC`,
  )
    .bind(c.get("user").id)
    .all<SummaryRow & { recent: string; players: string; version: number; gameId: string | null }>();
  return c.json(
    results.map(({ recent, players, ...row }) => ({
      ...toSummary(row),
      players: JSON.parse(players),
      recent: JSON.parse(recent),
    })),
  );
});
scoreboard.get("/categories", async (c) => {
  const game = c.req.query("game");
  if (!game) return c.json({ error: "ゲームを指定してください" }, 400);
  const categories = await c.env.DB.prepare(
    `SELECT json_extract(state,'$.categories') AS categories FROM score_matches
     WHERE game_id=? AND json_array_length(state,'$.categories')>0
     ORDER BY ended_at DESC,rowid DESC LIMIT 1`,
  )
    .bind(game)
    .first<string>("categories");
  return c.json(categories ? JSON.parse(categories) : []);
});

scoreboard.get("/results", async (c) => {
  const { game, room, q = "", page = "0" } = c.req.query();
  const where: string[] = [];
  const args: string[] = [c.get("user").id];
  if (game) {
    where.push("game_id=?");
    args.push(game);
  }
  if (room) {
    where.push("room_id=?");
    args.push(room);
  }
  if (q) {
    where.push("instr(lower(json_extract(state,'$.title')),lower(?))>0");
    args.push(q);
  }
  if (!/^\d{1,7}$/.test(page)) return c.json({ error: "ページが不正です" }, 400);
  const { results } = await c.env.DB.prepare(
    `SELECT ${summary} FROM score_matches ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY ended_at DESC,rowid DESC LIMIT 21 OFFSET ?`,
  )
    .bind(...args, Number(page) * 20)
    .all<SummaryRow>();
  return c.json({ items: results.slice(0, 20).map(toSummary), more: results.length > 20 });
});
scoreboard.get("/results/:id", async (c) => {
  const state = await c.env.DB.prepare("SELECT state FROM score_matches WHERE id=?")
    .bind(c.req.param("id"))
    .first<string>("state");
  return state ? c.json(JSON.parse(state) as Match) : c.json({ error: "結果が見つかりません" }, 404);
});
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function gameSettings(db: D1Database, body: Record<string, unknown>) {
  const { gameId = null, low = false, live = false } = body;
  if (typeof low !== "boolean" || typeof live !== "boolean") return { error: "勝利条件と公開方式を確認してください" };
  const categories = body.categories === undefined ? undefined : parseCategories(body.categories);
  if (categories === null || (live && categories)) {
    return { error: "得点項目は「最後に公開」で、重複のない1〜24文字の名前を2〜8件指定してください" };
  }
  if (gameId !== null) {
    const game = typeof gameId === "string" ? await getGameById(db, gameId) : null;
    if (game?.status !== "available") return { error: "ゲーム一覧に対象のゲームが見つかりません" };
    return { title: game.title, gameId: game.id, low, live, categories };
  }
  const title = typeof body.title === "string" ? body.title.trim() : "";
  if (!title || title.length > 100) return { error: "ゲーム名は1〜100文字で入力してください" };
  return { title, gameId: null, low, live, categories };
}

const invalidName = { error: "卓名は1〜100文字で入力してください" };
const taken = { error: "この卓名は使用中です。別の名前を選んでください" };
function tableName(value: unknown) {
  const name = typeof value === "string" ? value.trim() : "";
  return name.length <= 100 ? name : "";
}

scoreboard.post("/rooms", async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!isObject(body)) return c.json({ error: "入力が不正です" }, 400);
  const roomName = body.roomName === undefined ? undefined : tableName(body.roomName);
  if (roomName === "") return c.json(invalidName, 400);
  const settings = await gameSettings(c.env.DB, body);
  if ("error" in settings) return c.json(settings, 400);
  const match: Match = {
    ...settings,
    roomName,
    gameRound: 1,
    roomId: crypto.randomUUID(),
    matchId: crypto.randomUUID(),
    round: 1,
    owner: profile(c.get("user")),
    players: [],
    endedAt: null,
  };
  if (!(await insertTable(c.env.DB, match))) return c.json(taken, 409);
  return c.json({ roomId: match.roomId }, 201);
});
scoreboard.get("/rooms/:id", async (c) => {
  const room = await readRoom(c.env.DB, c.req.param("id"));
  return room ? c.json(view(room, c.get("user"))) : c.json(gone, 404);
});
scoreboard.get("/rooms/:id/display", async (c) => {
  const room = await readRoom(c.env.DB, c.req.param("id"));
  if (!room) return c.json(gone, 404);
  // 共有画面ではログイン本人の得点も発表前に返さない。
  const { matchId, title, low, live, endedAt, version } = room;
  return c.json({
    matchId,
    title,
    low,
    live,
    endedAt,
    version,
    roomName: room.roomName ?? "スコアボード",
    gameRound: room.gameRound ?? room.round,
    players: room.players.map(({ displayName, avatarUrl, ready, points }) => ({
      displayName,
      avatarUrl,
      ready,
      points: live || endedAt ? points : null,
    })),
  } satisfies DisplayRoom);
});

scoreboard.get("/rooms/:id/events", async (c) => {
  if (c.req.header("Origin") !== new URL(c.req.url).origin || c.req.header("Upgrade")?.toLowerCase() !== "websocket")
    return c.json({ error: "接続できません" }, 403);
  const id = c.req.param("id");
  if (!(await readRoom(c.env.DB, id))) return c.json(gone, 404);
  return events(c.env, id).fetch("https://events/", { headers: c.req.raw.headers });
});

scoreboard.post("/rooms/:id/matches/:matchId/venue", async (c) => {
  const { id, matchId } = c.req.param();
  const room = await readRoom(c.env.DB, id);
  if (!room) return c.json(gone, 404);
  if (room.owner.id !== c.get("user").id) return c.json({ error: "卓のオーナーだけが会場に映せます" }, 403);
  if (room.matchId !== matchId || room.endedAt !== null) return c.json(ended, 409);
  const params = new URLSearchParams({ roomId: id, matchId });
  return venueEvents(c.env).fetch(`https://events/venue?${params}`, { method: "POST" });
});

scoreboard.post("/rooms/:id", async (c) => {
  const user = c.get("user");
  const body = await c.req.json().catch(() => null);
  if (!isObject(body) || typeof body.type !== "string") return c.json({ error: "操作が不正です" }, 400);
  const id = c.req.param("id");
  const db = c.env.DB;
  // 別の参加者による同時入力は再適用する。公開・削除等は表示した版と一致する時だけ許可。
  for (let attempt = 0; attempt < 5; attempt++) {
    const room = await readRoom(db, id);
    if (!room) return c.json(gone, 404);
    const { version, expiresAt: _, ...match } = room;
    const management = ["delete", "remove"].includes(body.type);
    const advance = ["publish", "rematch", "changeGame"].includes(body.type);
    if (management && !canManage(room, user)) return c.json(forbidden, 403);
    if (advance && !canAdvance(room, user)) return c.json({ error: "参加者、オーナー、管理者のみ操作できます" }, 403);
    const rename = body.type === "rename";
    if (rename && room.owner.id !== user.id) return c.json({ error: "オーナーのみ卓名を変更できます" }, 403);
    if ((management || advance || rename) && body.version !== version) return c.json(stale, 409);
    if (body.matchId !== match.matchId) return c.json(stale, 409);
    const player = match.players.find((p) => p.id === user.id);
    if (match.endedAt && !["rematch", "changeGame", "delete", "rename"].includes(body.type)) return c.json(stale, 409);
    switch (body.type) {
      case "rename":
        match.roomName = tableName(body.roomName);
        if (!match.roomName) return c.json(invalidName, 400);
        if (match.roomName === room.roomName) return c.json(view(room, user));
        break;
      case "join":
        if (!player) match.players.push({ ...profile(user), points: null, ready: false });
        else return c.json(view(room, user));
        break;
      case "leave":
        if (!player) return c.json(stale, 409);
        match.players = match.players.filter((p) => p.id !== user.id);
        break;
      case "remove":
        if (!match.players.some((p) => p.id === body.id && !p.ready)) return c.json(stale, 409);
        match.players = match.players.filter((p) => p.id !== body.id);
        break;
      case "edit":
        if (!player || match.live || !player.ready) return c.json(stale, 409);
        player.ready = false;
        player.points = null;
        player.breakdown = undefined;
        break;
      case "score": {
        if (!player) return c.json({ error: "先に参加してください" }, 403);
        if (player.ready && !match.live) return c.json(stale, 409);
        if (match.categories) {
          const score = parseBreakdown(body.breakdown, match.categories.length);
          if (!score || body.value !== undefined) {
            return c.json({ error: "各得点項目を入力し、合計も整数12桁、小数2桁以内に収めてください" }, 400);
          }
          player.points = score.points;
          player.breakdown = score.breakdown;
        } else {
          if (body.breakdown !== undefined) return c.json({ error: "合計点だけを入力してください" }, 400);
          const points = parsePoints(body.value);
          if (points === null) return c.json({ error: "整数12桁、小数2桁以内で入力してください" }, 400);
          player.points = points;
        }
        player.ready = true;
        break;
      }
      case "publish":
        if (!match.players.length || match.players.some((p) => !p.ready))
          return c.json({ error: "全員の入力を待っています" }, 409);
        match.endedAt = Math.floor(Date.now() / 1000);
        break;
      case "changeGame":
      case "rematch":
        if (!match.endedAt) return c.json(stale, 409);
        if (body.type === "changeGame") {
          const settings = await gameSettings(db, body);
          if ("error" in settings) return c.json(settings, 400);
          Object.assign(match, settings);
          const played = settings.gameId
            ? await db
                .prepare("SELECT COUNT(*) AS n FROM score_matches WHERE room_id=? AND game_id=?")
                .bind(id, settings.gameId)
                .first<number>("n")
            : 0;
          match.gameRound = (played ?? 0) + 1;
        } else match.gameRound = (match.gameRound ?? match.round) + 1;
        match.round++;
        match.matchId = crypto.randomUUID();
        match.endedAt = null;
        match.players = match.players.map((p) => ({ ...profile(p), points: null, ready: false }));
        break;
      case "delete":
        break;
      default:
        return c.json({ error: "操作が不正です" }, 400);
    }
    const constraint = "WHERE id=? AND version=? AND expires_at>unixepoch()";
    const available = rename
      ? " AND NOT EXISTS (SELECT 1 FROM score_rooms WHERE id<>? AND expires_at>unixepoch() AND json_extract(state,'$.roomName')=?)"
      : "";
    const deleting = body.type === "delete";
    const result = await (deleting
      ? db.prepare(`DELETE FROM score_rooms ${constraint}`).bind(id, version)
      : db
          .prepare(
            `UPDATE score_rooms SET version=version+1,expires_at=unixepoch()+86400,state=? ${constraint}${available}`,
          )
          .bind(JSON.stringify(match), id, version, ...(rename ? [id, match.roomName] : []))
    ).run();
    if (!result.meta.changes) {
      if (rename && (await readRoom(db, id))?.version === version) return c.json(taken, 409);
      continue;
    }
    const params = new URLSearchParams({ matchId: match.matchId });
    if (deleting || match.endedAt !== null) params.set("end", "1");
    c.executionCtx.waitUntil(events(c.env, id).fetch(`https://events/?${params}`, { method: "POST" }));
    if (deleting) return c.body(null, 204);
    return c.json(view({ ...match, version: version + 1, expiresAt: Math.floor(Date.now() / 1000) + 86400 }, user));
  }
  return c.json(stale, 409);
});
