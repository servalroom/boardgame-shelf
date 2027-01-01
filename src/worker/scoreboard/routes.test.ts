import { env, SELF } from "cloudflare:test";
import { beforeAll, expect, it } from "vitest";
import type { Action, Room, RoomSummary, Summary } from "../../shared/scoreboard";
import { otherScores, parsePoints, winners } from "../../shared/scoreboard";
import type { Bindings } from "../env";
import { authedFetch, createUser, ORIGIN } from "../test-helpers";
import { events, venueEvents } from "./room";
import { friends } from "./table-names";

const api = "/api/score";
const path = `${api}/rooms`;
const db = (env as unknown as Bindings).DB;
const post = (url: string, cookie: string, body: unknown) =>
  authedFetch(url, cookie, { method: "POST", body: JSON.stringify(body) });
let owner: string, member: string, admin: string;
beforeAll(async () => {
  owner = (await createUser("owner")).cookie;
  member = (await createUser("member")).cookie;
  admin = (await createUser("admin", "admin")).cookie;
});
async function setup(options = {}) {
  const { roomId } = await (await post(path, owner, { title: "対戦", ...options })).json<{ roomId: string }>();
  const url = `${path}/${roomId}`;
  const read = async (cookie = owner) => (await authedFetch(url, cookie)).json<Room>();
  const act = async (cookie: string, action: Action, room?: Room, status = 200) => {
    const current = room ?? (await read(cookie));
    const res = await post(url, cookie, { ...action, version: current.version, matchId: current.matchId });
    expect(res.status).toBe(status);
    return res.status === 200 ? res.json<Room>() : current;
  };
  return { owner, member, admin, act, url, read };
}
it("requires Discord login and same origin", async () => {
  expect((await SELF.fetch(ORIGIN + path)).status).toBe(401);
  const { owner, url } = await setup();
  expect((await SELF.fetch(ORIGIN + url, { method: "POST", headers: { Cookie: owner } })).status).toBe(403);
  expect((await post(path, owner, {})).status).toBe(400);
});
it("hides scores, checks the owner and revision, preserves history for all members after deletion", async () => {
  const { owner, member, admin, act, read, url } = await setup({ low: true });
  await act(member, { type: "score", value: "1" }, undefined, 403);
  const start = await read();
  await Promise.all([act(owner, { type: "join" }, start), act(member, { type: "join" }, start)]);
  await act(member, { type: "score", value: "-5.25" });
  expect((await read(admin)).players.every((p) => p.points === null)).toBe(true);
  expect((await read()).players.every((p) => p.points === null)).toBe(true);
  expect((await read(member)).players.find((p) => p.id === "member")?.points).toBe(-525);
  await act(owner, { type: "publish" }, undefined, 409);
  const ready = await act(owner, { type: "score", value: "0" });
  await act(member, { type: "edit" });
  await act(owner, { type: "publish" }, ready, 409);
  await act(member, { type: "score", value: "-5.25" });
  const spectator = (await createUser("spectator")).cookie;
  await act(spectator, { type: "publish" }, undefined, 403);
  await act(member, { type: "delete" }, undefined, 403);
  const done = await act(admin, { type: "publish" });
  expect(winners(done).map((p) => p.id)).toEqual(["member"]);
  await act(owner, { type: "publish" }, done, 409);
  await act(spectator, { type: "rematch" }, done, 403);
  const next = await act(owner, { type: "rematch" });
  expect(next.round).toBe(2);
  expect(next.players.every((p) => !p.ready && p.points === null)).toBe(true);
  await act(member, { type: "score", value: "1" }, done, 409);
  await act(admin, { type: "delete" }, next, 204);
  expect((await authedFetch(url, owner)).status).toBe(404);
  const history = await (
    await authedFetch(`${api}/results?room=${done.roomId}&q=${encodeURIComponent("対戦")}`, spectator)
  ).json<{
    items: Summary[];
  }>();
  expect(history.items).toHaveLength(1);
  expect(history.items[0].myPoints).toBeNull();
  expect(await (await authedFetch(`${api}/results/${done.matchId}`, spectator)).json()).toMatchObject({
    players: done.players,
  });
});
it("allows live updates and tied winners, expires only the room", async () => {
  const { owner, member, read, act, url } = await setup({ live: true });
  await act(member, { type: "join" });
  await act(owner, { type: "join" });
  await act(member, { type: "score", value: "1.999" }, undefined, 400);
  await act(member, { type: "score", value: "1.11" });
  expect((await read()).players[0].points).toBe(111);
  await act(member, { type: "score", value: "2" });
  await act(owner, { type: "score", value: "2.00" });
  const result = await act(owner, { type: "publish" });
  expect(winners(result)).toHaveLength(2);
  await db.prepare("UPDATE score_rooms SET expires_at=unixepoch() WHERE id=?").bind(result.roomId).run();
  expect((await authedFetch(url, owner)).status).toBe(404);
  expect((await authedFetch(`${api}/results/${result.matchId}`, member)).status).toBe(200);
});
it("sends only change notifications", async () => {
  const { owner, admin, act, url } = await setup();
  const res = await authedFetch(`${url}/events`, admin, { headers: { Upgrade: "websocket", Origin: ORIGIN } });
  const socket = res.webSocket;
  if (!socket) throw Error(`No WebSocket: ${res.status}`);
  socket.accept();
  const notification = new Promise((resolve) =>
    socket.addEventListener("message", (event) => resolve(event.data), { once: true }),
  );
  await act(owner, { type: "join" });
  expect(await notification).toBe("changed");
  socket.close();
});
it("keeps exact hundredths", () => {
  expect(parsePoints("-0.01")).toBe(-1);
  expect(parsePoints("7.1")).toBe(710);
  expect(parsePoints("")).toBeNull();
  expect(parsePoints("1e5")).toBeNull();
});

it("keeps spectators out of the count and allows the creator and admin to remove a pending player", async () => {
  const { act, read, owner, admin, member } = await setup();
  await act(owner, { type: "publish" }, undefined, 409);
  await act(member, { type: "join" });
  await act(member, { type: "join" });
  expect((await read(admin)).players).toHaveLength(1);
  await act(member, { type: "remove", id: "member" }, undefined, 403);
  await act(admin, { type: "remove", id: "member" });
  await act(member, { type: "join" });
  await act(owner, { type: "remove", id: "member" });
  expect((await read()).players).toEqual([]);
  await act(owner, { type: "join" });
  await act(owner, { type: "leave" });
  expect((await read()).players).toEqual([]);
});

it("stores only one result for simultaneous publish attempts and keeps games linked by id", async () => {
  const game = await (await post("/api/games", owner, { title: "カタン", minPlayers: 3 })).json<{ id: string }>();
  expect(game.id).toBeTruthy();
  const { act, url } = await setup({ gameId: game.id });
  await act(owner, { type: "join" });
  await act(member, { type: "join" });
  await act(member, { type: "score", value: "-1" });
  const current = await act(owner, { type: "score", value: "0" });
  const body = { type: "publish", version: current.version, matchId: current.matchId };
  const responses = await Promise.all([post(url, owner, body), post(url, admin, body)]);
  expect(responses.map((r) => r.status).sort()).toEqual([200, 409]);
  const history = await (await authedFetch(`${api}/results?game=${game.id}`, member)).json<{ items: Summary[] }>();
  expect(history.items).toHaveLength(1);
  expect(history.items[0].myPoints).toBe(-100);
  expect(winners(await (await authedFetch(`${api}/results/${current.matchId}`, admin)).json<Room>())[0].id).toBe(
    "owner",
  );
});

it("rejects cross-origin sockets and unauthenticated history readers", async () => {
  const { url } = await setup();
  expect(
    (
      await authedFetch(`${url}/events`, member, {
        headers: { Origin: "https://elsewhere.example", Upgrade: "websocket" },
      })
    ).status,
  ).toBe(403);
  expect((await SELF.fetch(`${ORIGIN}${api}/results`)).status).toBe(401);
  expect((await SELF.fetch(`${ORIGIN}${api}/results/not-a-match`)).status).toBe(401);
});

it("keeps the table and counts each shelf game separately across participant-led rounds", async () => {
  const spectator = (await createUser("observer")).cookie;
  const game = await (await post("/api/games", owner, { title: "カタン", minPlayers: 3 })).json<{ id: string }>();
  const { act, read, url } = await setup({ roomName: "  日曜会 ", gameId: game.id, low: true });
  const change = { type: "changeGame", title: "カタン", gameId: null, low: false, live: true } as const;
  const start = await act(member, { type: "join" });
  expect(start).toMatchObject({ roomName: "日曜会", title: "カタン", gameRound: 1 });
  await act(member, change, start, 409);
  async function finish() {
    await act(member, { type: "score", value: "0" });
    return act(member, { type: "publish" });
  }
  const a = await finish();
  await act(spectator, change, a, 403);
  await act(member, { ...change, gameId: "invalid" }, a, 400);
  await act(member, { ...change, title: " " }, a, 400);
  const second = await act(member, { type: "rematch" });
  expect(second).toMatchObject({ gameRound: 2, round: 2, low: true, live: false, gameId: game.id });
  const b = await finish();
  const manual = await act(member, change, b);
  expect(manual).toMatchObject({
    roomId: a.roomId,
    gameRound: 1,
    round: 3,
    owner: a.owner,
    roomName: a.roomName,
    live: true,
    low: false,
    gameId: null,
    players: [{ id: "member", ready: false, points: null }],
  });
  await act(admin, { type: "rematch" }, b, 409);
  const c = await finish();
  const rooms = await (await authedFetch(path, spectator)).json<RoomSummary[]>();
  const group = rooms.find((room) => room.roomId === c.roomId);
  expect(group?.recent.map((item) => item.matchId)).toEqual([b.matchId, a.matchId]);
  expect(group?.recent[0]).not.toHaveProperty("players");
  const responses = await Promise.all(
    [admin, member].map((cookie) =>
      post(url, cookie, { ...change, gameId: game.id, version: c.version, matchId: c.matchId }),
    ),
  );
  expect(responses.map((r) => r.status).sort()).toEqual([200, 409]);
  expect(await read()).toMatchObject({ gameRound: 3, round: 4, gameId: game.id });
  const updated = await (await authedFetch(path, spectator)).json<RoomSummary[]>();
  expect(updated.find((room) => room.roomId === c.roomId)?.recent.map((item) => item.matchId)).toEqual([
    c.matchId,
    b.matchId,
  ]);
  const history = await (await authedFetch(`${api}/results?game=${game.id}&room=${a.roomId}`, spectator)).json<{
    items: Summary[];
  }>();
  expect(history.items.map((item) => item.matchId)).toEqual([b.matchId, a.matchId]);
  expect(history.items[0]).toMatchObject({ gameRound: 2, roomName: "日曜会" });
  expect(await (await authedFetch(`${api}/results/${a.matchId}`, member)).json()).toMatchObject({
    title: "カタン",
    round: 1,
    low: true,
  });
});

it("paginates matching history and preserves legacy results", async () => {
  const { read } = await setup();
  const { roomName: _, gameRound: __, ...legacy } = await read();
  const rows = Array.from({ length: 21 }, (_, i) =>
    db
      .prepare("INSERT INTO score_matches(id,room_id,round,ended_at,state) VALUES (?,?,?,?,?)")
      .bind(
        String(i),
        legacy.roomId,
        i + 1,
        i + 1,
        JSON.stringify({ ...legacy, matchId: String(i), round: i + 1, endedAt: i + 1, title: "Trial" }),
      ),
  );
  await db.batch(rows);
  const page = async (n: number) =>
    (await authedFetch(`${api}/results?room=${legacy.roomId}&q=trial&page=${n}`, member)).json<{
      items: Summary[];
      more: boolean;
    }>();
  expect((await page(0)).items).toHaveLength(20);
  expect(await page(0)).toMatchObject({ more: true });
  expect(await page(1)).toMatchObject({ items: [{ round: 1, title: "Trial" }], more: false });
});

it("validates room names and game rules", async () => {
  for (const options of [
    { roomName: " " },
    { roomName: "あ".repeat(101) },
    { live: "false" },
    { low: 1 },
    { gameId: 1 },
  ]) {
    expect((await post(path, owner, { title: "test", ...options })).status).toBe(400);
  }
});

it("orders scores by the win rule and keeps tied players in join order", async () => {
  const { read } = await setup();
  const room = await read();
  room.endedAt = 1;
  room.players = [-125, 0, 100, 0, -200].map((points, i) => ({ ...room.owner, id: String(i), points, ready: true }));
  const ids = () => otherScores(room, winners(room)).map((p) => p.id);
  expect(ids()).toEqual(["1", "3", "0", "4"]);
  room.low = true;
  expect(ids()).toEqual(["0", "1", "3", "2"]);
});

it("assigns unique Friends names concurrently, numbers overflow and reuses expired names", async () => {
  const list = async () => (await authedFetch(path, owner)).json<RoomSummary[]>();
  const initial = await list();
  const used = initial.filter((row) => friends.some((friend) => row.roomName === `${friend}卓`)).length;
  const tables = await Promise.all(
    Array.from({ length: friends.length - used + 1 }, () => post(path, owner, { title: "ゲーム" })),
  );
  expect(tables.every((r) => r.status === 201)).toBe(true);
  const rows = await list();
  const names = new Set(rows.map((row) => row.roomName));
  expect(names.size).toBe(initial.length + tables.length);
  for (const friend of friends) expect(names.has(`${friend}卓`)).toBe(true);
  expect(rows.filter((row) => row.roomName?.endsWith("卓 2"))).toHaveLength(1);
  const name = `${friends[0]}卓`;
  await db
    .prepare("UPDATE score_rooms SET expires_at=unixepoch() WHERE json_extract(state,'$.roomName')=?")
    .bind(name)
    .run();
  expect((await (await setup()).read()).roomName).toBe(name);
});

it("lets only the owner rename an active table and freezes the name for each result", async () => {
  const { act, read } = await setup({ roomName: "窓際" });
  await setup({ roomName: "奥" });
  const rename = { type: "rename", roomName: "入口" } as const;
  await act(admin, rename, undefined, 403);
  await act(member, rename, undefined, 403);
  await act(owner, { ...rename, roomName: " " }, undefined, 400);
  await act(owner, { ...rename, roomName: " 奥 " }, undefined, 409);
  const before = await read();
  await act(owner, { type: "join" });
  await act(owner, rename, before, 409);
  await act(owner, { type: "score", value: "5" });
  const list = await (await authedFetch(path, member)).json<RoomSummary[]>();
  const table = list.find((t) => t.roomId === before.roomId);
  expect(table?.players[0]).toMatchObject({ ready: true, id: "owner" });
  expect(table?.players[0]).not.toHaveProperty("points");
  const done = await act(owner, { type: "publish" });
  const changed = await act(owner, rename);
  expect(changed.roomName).toBe("入口");
  await act(owner, { type: "rematch" });
  await act(owner, { type: "score", value: "1" });
  const next = await act(owner, { type: "publish" });
  await act(owner, { type: "delete" }, next, 204);
  for (const result of [done, next]) {
    expect(await (await authedFetch(`${api}/results/${result.matchId}`, member)).json()).toMatchObject({
      roomName: result.roomName,
    });
  }
});

it("keeps the display read-only and hides even the viewer's own score until publication", async () => {
  const { url, read, act } = await setup();
  const display = `${url}/display`;
  expect((await SELF.fetch(ORIGIN + display)).status).toBe(401);
  expect((await post(display, owner, { type: "join" })).status).toBe(404);
  await act(owner, { type: "join" });
  await act(admin, { type: "join" });
  await act(owner, { type: "score", value: "12" });
  const before = await act(admin, { type: "score", value: "-2.5" });
  for (const cookie of [owner, admin, member]) {
    const res = await authedFetch(display, cookie);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    expect(await res.json()).toEqual({
      matchId: before.matchId,
      roomName: before.roomName,
      title: before.title,
      gameRound: 1,
      live: false,
      low: false,
      endedAt: null,
      version: before.version,
      players: ["owner", "admin"].map((displayName) => ({ displayName, avatarUrl: null, ready: true, points: null })),
    });
  }
  expect(await read(admin)).toEqual(before);
  await act(owner, { type: "publish" });
  expect(await (await authedFetch(display, member)).json()).toMatchObject({
    players: [{ points: 1200 }, { points: -250 }],
  });
  const next = await act(owner, { type: "rematch" });
  expect(await (await authedFetch(display, owner)).json()).toMatchObject({
    matchId: next.matchId,
    gameRound: 2,
    players: [
      { points: null, ready: false },
      { points: null, ready: false },
    ],
  });
  await act(admin, { type: "delete" }, next, 204);
  expect((await authedFetch(display, member)).status).toBe(404);
});

it("includes live zero and negative scores in participation order on the display", async () => {
  const { url, act } = await setup({ live: true });
  await act(member, { type: "join" });
  await act(owner, { type: "join" });
  await act(member, { type: "score", value: "-1.25" });
  await act(owner, { type: "score", value: "0" });
  expect(await (await authedFetch(`${url}/display`, admin)).json()).toMatchObject({
    players: [
      { displayName: "member", points: -125 },
      { displayName: "owner", points: 0 },
    ],
  });
});

it("reflects a published match only for players, including after the room closes", async () => {
  const game = await (await post("/api/games", owner, { title: "履歴テスト", minPlayers: 1 })).json<{ id: string }>();
  const { act } = await setup({ gameId: game.id });
  const detail = async (cookie: string) => (await authedFetch(`/api/games/${game.id}`, cookie)).json();
  await act(member, { type: "join" });
  await act(member, { type: "score", value: "0" });
  expect(await detail(member)).toMatchObject({ playedByMe: false, hasPlayHistory: false, playedMembers: [] });
  await act(owner, { type: "publish" });
  expect(await detail(member)).toMatchObject({
    playedByMe: true,
    hasPlayHistory: true,
    playedMembers: [{ id: "member" }],
  });
  expect(await detail(owner)).toMatchObject({
    playedByMe: false,
    hasPlayHistory: false,
    playedMembers: [{ id: "member" }],
  });
  expect(await detail(admin)).toMatchObject({ playedByMe: false, hasPlayHistory: false });
  await act(owner, { type: "delete" }, undefined, 204);
  expect(await detail(member)).toMatchObject({ playedByMe: true, hasPlayHistory: true });
});

it("returns 409 exactly when a concurrent publication prevents manual removal", async () => {
  const game = await (await post("/api/games", owner, { title: "同時発表", minPlayers: 1 })).json<{ id: string }>();
  const played = `/api/games/${game.id}/played`;
  expect((await authedFetch(played, member, { method: "PUT" })).status).toBe(200);
  const { act } = await setup({ gameId: game.id });
  await act(member, { type: "join" });
  const ready = await act(member, { type: "score", value: "1" });

  const [removal] = await Promise.all([
    authedFetch(played, member, { method: "DELETE" }),
    act(owner, { type: "publish" }, ready),
  ]);

  // どちらが先でも、解除の応答と手動登録の有無は一致する。
  const manual = await db
    .prepare("SELECT 1 FROM game_play_experiences WHERE game_id = ? AND user_id = ?")
    .bind(game.id, "member")
    .first();
  expect(removal.status).toBe(manual ? 409 : 200);
  if (!manual) {
    expect(await removal.json()).toMatchObject({ playedByMe: false, hasPlayHistory: false });
  }
});

const layouts = "/api/v1/layouts";
const origin = "https://cast.game.servalroom.com";
const getLayout = (route: string, cookie = owner) =>
  authedFetch(layouts + route, cookie, { headers: { Origin: origin } });

it("会場への配信はログインと指定オリジンの両方を必要とする", async () => {
  const res = await SELF.fetch(`${ORIGIN}${layouts}/games`, { headers: { Origin: origin } });
  expect(res.status).toBe(401);
  expect(res.headers.get("Access-Control-Allow-Origin")).toBe(origin);
  expect(res.headers.get("Access-Control-Allow-Credentials")).toBe("true");
  for (const other of [
    "null",
    "https://layouts.servalroom.com",
    `${origin}.example.com`,
    "http://cast.game.servalroom.com",
  ]) {
    const denied = await authedFetch(`${layouts}/games`, owner, { headers: { Origin: other } });
    expect(denied.status).toBe(403);
    expect(denied.headers.has("Access-Control-Allow-Origin")).toBe(false);
  }
  expect((await authedFetch(`${layouts}/games`, owner)).status).toBe(403);
  expect((await post(`${layouts}/rooms`, owner, {})).status).toBe(403);
  expect(
    (await authedFetch("/api/games", owner, { headers: { Origin: origin } })).headers.has(
      "Access-Control-Allow-Origin",
    ),
  ).toBe(false);
});

it("会場用の作品に所有者や個人の記録、メモを含めない", async () => {
  const { id, createdAt } = await (
    await post("/api/games", owner, { title: "潮風", minPlayers: 2, note: "非公開", playTimeMax: 45 })
  ).json<{ id: string; createdAt: number }>();
  const res = await getLayout("/games", member);
  expect(res.headers.get("Cache-Control")).toContain("no-store");
  expect(await res.json()).toContainEqual({
    id,
    title: "潮風",
    minPlayers: 2,
    maxPlayers: null,
    playTimeMin: null,
    playTimeMax: 45,
    thumbnailUrl: null,
    createdAt,
  });
  await authedFetch(`/api/games/${id}`, owner, { method: "DELETE" });
  expect(await (await getLayout("/games")).json()).not.toContainEqual(expect.objectContaining({ id }));
});

it("会場では参加順と入力状況だけを共有し、発表と再戦で前の対戦を取得できなくする", async () => {
  const { act } = await setup();
  await act(owner, { type: "join" });
  await act(member, { type: "join" });
  await act(owner, { type: "score", value: "-5" });
  const room = await act(member, { type: "score", value: "22" });
  const { roomId, matchId, title, roomName, version } = room;
  const route = `/rooms/${roomId}/matches/${matchId}`;
  expect(await (await getLayout("/rooms")).json()).toContainEqual({ roomId, matchId, title, roomName });
  expect(await (await getLayout(route)).json()).toEqual({
    roomId,
    matchId,
    version,
    title,
    roomName,
    gameRound: 1,
    low: false,
    live: false,
    players: [
      { displayName: "owner", ready: true },
      { displayName: "member", ready: true },
    ],
  });
  await act(owner, { type: "publish" });
  expect((await getLayout(route)).status).toBe(410);
  expect(await (await getLayout("/rooms")).json()).not.toContainEqual(expect.objectContaining({ roomId }));
  await act(owner, { type: "rematch" });
  expect((await getLayout(route)).status).toBe(410);
});

it("会場には変更通知だけを送り、公開中の0点と未入力を区別する", async () => {
  const { act, read } = await setup({ live: true });
  const { roomId, matchId } = await read();
  const route = `/rooms/${roomId}/matches/${matchId}`;
  const ws = (from: string) =>
    authedFetch(`${layouts}${route}/events`, member, { headers: { Origin: from, Upgrade: "websocket" } });
  expect((await ws(ORIGIN)).status).toBe(403);
  expect((await ws("https://layouts.servalroom.com")).status).toBe(403);
  const socket = (await ws(origin)).webSocket;
  if (!socket) throw Error("No WebSocket");
  socket.accept();
  const notification = new Promise((resolve) =>
    socket.addEventListener("message", (event) => resolve(event.data), { once: true }),
  );
  await act(owner, { type: "join" });
  expect(await notification).toBe("changed");
  socket.close();
  await act(member, { type: "join" });
  await act(owner, { type: "score", value: "0" });
  expect(await (await getLayout(route)).json()).toMatchObject({ players: [{ points: 0 }, { points: null }] });
});

it.each(["publish", "delete"] as const)("会場は %s の最後の通知で切断し、卓の購読は維持する", async (type) => {
  const { act, url } = await setup();
  await act(owner, { type: "join" });
  const room = await act(owner, { type: "score", value: "4" });
  const path = `${layouts}/rooms/${room.roomId}/matches/${room.matchId}/events`;
  const connect = () => authedFetch(path, member, { headers: { Origin: origin, Upgrade: "websocket" } });
  const cast = (await connect()).webSocket;
  const shelf = (await authedFetch(`${url}/events`, member, { headers: { Origin: ORIGIN, Upgrade: "websocket" } }))
    .webSocket;
  if (!cast || !shelf) throw Error("No WebSocket");
  cast.accept();
  shelf.accept();
  const messages: unknown[] = [];
  cast.addEventListener("message", (event) => {
    messages.push(event.data);
  });
  // 同じ卓の別対戦の通知が遅れて届いても、会場側には流さない。
  await events(env as unknown as Bindings, room.roomId).fetch("https://events/?matchId=previous", { method: "POST" });
  const closed = new Promise<number>((resolve) =>
    cast.addEventListener("close", (event) => resolve(event.code), { once: true }),
  );
  await act(owner, { type }, room, type === "delete" ? 204 : 200);
  expect(await closed).toBe(1000);
  expect(messages).toEqual(["changed"]);
  expect((await connect()).status).toBe(410);
  if (type === "publish") {
    const next = new Promise((resolve) =>
      shelf.addEventListener("message", (event) => resolve(event.data), { once: true }),
    );
    await act(owner, { type: "rematch" });
    expect(await next).toBe("changed");
    expect((await connect()).status).toBe(410);
  }
  shelf.close();
});

it("卓が期限切れなら会場の定期取得と再接続の両方を拒否する", async () => {
  const { read } = await setup();
  const { roomId, matchId } = await read();
  const path = `/rooms/${roomId}/matches/${matchId}`;
  await db.prepare("UPDATE score_rooms SET expires_at=unixepoch() WHERE id=?").bind(roomId).run();
  expect((await getLayout(path)).status).toBe(410);
  const res = await authedFetch(`${layouts}${path}/events`, member, {
    headers: { Origin: origin, Upgrade: "websocket" },
  });
  expect(res.status).toBe(410);
});

it("会場は発表後にだけ全得点を取得し、同じ作品の直後の再戦だけを追える", async () => {
  const { act } = await setup();
  await act(owner, { type: "join" });
  const room = await act(owner, { type: "score", value: "0" });
  const path = `/rooms/${room.roomId}/matches/${room.matchId}?follow=1`;
  expect(await (await getLayout(path)).json()).toMatchObject({ gameId: null, endedAt: null, nextMatchId: null });

  const before = await (await getLayout(path)).json<{ players: unknown[] }>();
  expect(before.players).toEqual([{ displayName: "owner", ready: true, avatarUrl: null }]);
  const published = await act(owner, { type: "publish" });
  await act(owner, { type: "rename", roomName: "新しい卓名" });
  expect(await (await getLayout(path, member)).json()).toMatchObject({
    roomName: room.roomName,
    endedAt: published.endedAt,
    players: [{ points: 0 }],
  });
  const next = await act(owner, { type: "rematch" });
  expect(await (await getLayout(path)).json()).toMatchObject({
    matchId: room.matchId,
    roomName: room.roomName,
    nextMatchId: next.matchId,
    players: [{ points: 0 }],
  });
  await act(owner, { type: "score", value: "3" });
  await act(owner, { type: "publish" });
  expect((await getLayout(path)).status).toBe(410);
  await act(owner, { type: "changeGame", title: "別作品", gameId: null, low: false, live: false });
  expect((await getLayout(path.replace(room.matchId, next.matchId))).status).toBe(410);
});

it("会場の作品照合には登録した作品のIDを使い、同名の手入力には追従しない", async () => {
  const { id } = await (await post("/api/games", owner, { title: "同名", minPlayers: 2 })).json<{ id: string }>();
  const { act } = await setup({ gameId: id });
  await act(owner, { type: "join" });
  const room = await act(owner, { type: "score", value: "-1.25" });
  const path = `/rooms/${room.roomId}/matches/${room.matchId}?follow=1`;
  expect(await (await getLayout(path)).json()).toMatchObject({ gameId: id });
  await act(owner, { type: "publish" });
  await act(owner, { type: "changeGame", title: room.title, gameId: null, low: false, live: false });
  expect((await getLayout(path)).status).toBe(410);
});

it("会場への送信は未発表の卓のオーナーだけに許可し、接続中の操作画面にIDだけを通知する", async () => {
  const { url, read, act } = await setup();
  const { roomId, matchId } = await read();
  const target = `${url}/matches/${matchId}/venue`;
  const send = (cookie: string) => post(target, cookie, {});
  expect((await send(member)).status).toBe(403);
  expect((await send(admin)).status).toBe(403);
  expect((await SELF.fetch(ORIGIN + target, { method: "POST", headers: { Cookie: owner } })).status).toBe(403);
  expect(await (await send(owner)).json()).toEqual({ sent: false });
  const ws = (from: string) =>
    authedFetch(`${layouts}/venue/events`, member, { headers: { Origin: from, Upgrade: "websocket" } });
  expect((await ws(ORIGIN)).status).toBe(403);
  const socket = (await ws(origin)).webSocket;
  if (!socket) throw Error("No WebSocket");
  socket.accept();
  const message = new Promise((resolve) =>
    socket.addEventListener("message", (e) => resolve(JSON.parse(String(e.data))), { once: true }),
  );
  await act(owner, { type: "join" });
  await act(owner, { type: "score", value: "3" });
  expect(await (await send(owner)).json()).toEqual({ sent: true });
  expect(await message).toEqual({ roomId, matchId });
  socket.close();
  await act(owner, { type: "publish" });
  expect((await send(owner)).status).toBe(409);
  await act(owner, { type: "rematch" });
  expect((await send(owner)).status).toBe(409);
  await act(owner, { type: "delete" }, undefined, 204);
  expect((await send(owner)).status).toBe(404);
});

it("会場への配信直前に発表・再戦・期限切れ・削除を再確認し、古い通知を送らない", async () => {
  const { read, act } = await setup();
  const { roomId, matchId } = await read();
  const venue = venueEvents(env as unknown as Bindings);
  const deliver = (id: string, match: string) =>
    venue.fetch(`https://events/venue?roomId=${id}&matchId=${match}`, { method: "POST" });
  const socket = (
    await authedFetch(`${layouts}/venue/events`, member, {
      headers: { Origin: origin, Upgrade: "websocket" },
    })
  ).webSocket;
  if (!socket) throw Error("No WebSocket");
  socket.accept();
  const first = new Promise((resolve) =>
    socket.addEventListener("message", (e) => resolve(JSON.parse(String(e.data))), { once: true }),
  );
  try {
    await act(owner, { type: "join" });
    await act(owner, { type: "score", value: "3" });
    await act(owner, { type: "publish" });
    expect((await deliver(roomId, matchId)).status).toBe(409);
    const next = await act(owner, { type: "rematch" });
    expect((await deliver(roomId, matchId)).status).toBe(409);
    await act(owner, { type: "delete" }, undefined, 204);
    expect((await deliver(roomId, next.matchId)).status).toBe(404);
    const expired = await (await setup()).read();
    await db.prepare("UPDATE score_rooms SET expires_at=unixepoch() WHERE id=?").bind(expired.roomId).run();
    expect((await deliver(expired.roomId, expired.matchId)).status).toBe(404);
    const active = await (await setup()).read();
    expect(await (await deliver(active.roomId, active.matchId)).json()).toEqual({ sent: true });
    expect(await first).toEqual({ roomId: active.roomId, matchId: active.matchId });
  } finally {
    socket.close();
  }
});

it("得点項目は最後に公開する対戦だけで、重複のない2〜8件を受け付ける", async () => {
  for (const categories of [
    null,
    {},
    [],
    ["a"],
    ["a", " a "],
    ["a", " "],
    ["a", 2],
    ["a", "x".repeat(25)],
    Array.from({ length: 9 }, (_, i) => String(i)),
  ]) {
    expect((await post(path, owner, { title: "対戦", categories })).status).toBe(400);
  }
  expect((await post(path, owner, { title: "対戦", live: true, categories: ["a", "b"] })).status).toBe(400);
  const { act } = await setup();
  await act(owner, { type: "join" });
  await act(owner, { type: "score", breakdown: ["1", "2"] }, undefined, 400);
  await act(owner, { type: "score", value: "3" });
  await act(owner, { type: "publish" });
  const categories = Array.from({ length: 8 }, (_, i) => String(i).repeat(24));
  const next = await act(owner, {
    type: "changeGame",
    title: "対戦",
    gameId: null,
    low: false,
    live: false,
    categories,
  });
  expect(next.categories).toEqual(categories);
});

it("得点項目ごとの値から合計を求め、桁超過や合計との二重指定を拒否する", async () => {
  const { act, url } = await setup({ categories: ["基本", "追加"] });
  const { matchId } = await act(owner, { type: "join" });
  await act(owner, { type: "score", value: "1" }, undefined, 400);
  expect((await post(url, owner, { type: "score", matchId, value: "9", breakdown: ["1", "2"] })).status).toBe(400);
  for (const breakdown of [
    ["1"],
    ["0", "1", "2"],
    ["1", ""],
    ["1", "2.345"],
    ["999999999999.99", "0.01"],
    ["-999999999999.99", "-0.01"],
  ]) {
    await act(owner, { type: "score", breakdown }, undefined, 400);
  }
  const max = await act(owner, { type: "score", breakdown: ["999999999999.98", "0.01"] });
  expect(max.players[0].points).toBe(99_999_999_999_999);
});

it("発表までは本人の入力画面だけに内訳を返し、発表後に保存した順序で会場に渡す", async () => {
  const { act, url, read } = await setup({ categories: [" 基本 ", "減点"], low: true });
  const { roomId, matchId } = await act(owner, { type: "join" });
  await act(member, { type: "join" });
  await act(owner, { type: "score", breakdown: ["3", "0"] });
  const own = await act(member, { type: "score", breakdown: ["2.01", "-2.02"] });
  expect(own.players[0]).not.toHaveProperty("breakdown");
  expect(own.players[1]).toMatchObject({ points: -1, breakdown: [201, -202] });
  const edited = await act(member, { type: "edit" });
  expect(edited.players[1]).not.toHaveProperty("breakdown");
  expect(edited.players[1].points).toBeNull();
  await act(member, { type: "score", breakdown: ["1.25", "-2.5"] });
  expect((await read(member)).players[1].breakdown).toEqual([125, -250]);
  const publicRoom = await read(admin);
  expect(publicRoom.players.every((p) => p.points === null && !("breakdown" in p))).toBe(true);
  const rooms = await (await authedFetch(path, admin)).json<RoomSummary[]>();
  const summary = rooms.find((r) => r.roomId === roomId);
  expect(summary?.myPoints).toBeNull();
  expect(summary?.players.every((p) => !("breakdown" in p) && !("points" in p))).toBe(true);
  const display = await (await authedFetch(`${url}/display`, owner)).json<Room>();
  expect(display.players.every((p) => !("breakdown" in p) && p.points === null)).toBe(true);
  const target = `/rooms/${roomId}/matches/${matchId}`;
  for (const suffix of ["", "?follow=1"]) {
    const before = await (await getLayout(target + suffix, member)).json<Room>();
    expect(before).not.toHaveProperty("categories");
    expect(before.players.map((p) => p.displayName)).toEqual(["owner", "member"]);
    expect(before.players.every((p) => !("breakdown" in p) && !("points" in p))).toBe(true);
  }
  const done = await act(owner, { type: "publish" });
  expect(winners(done).map((p) => p.id)).toEqual(["member"]);
  const expected = {
    categories: ["基本", "減点"],
    players: [
      { points: 300, breakdown: [300, 0] },
      { points: -125, breakdown: [125, -250] },
    ],
  };
  expect((await getLayout(target)).status).toBe(410);
  const follow = `${target}?follow=1`;
  expect(await (await getLayout(follow)).json()).toMatchObject(expected);
  const next = await act(owner, { type: "rematch" });
  expect(next.categories).toEqual(expected.categories);
  expect(next.players.every((p) => !("breakdown" in p) && p.points === null && !p.ready)).toBe(true);
  expect(await (await getLayout(follow)).json()).toMatchObject({ ...expected, nextMatchId: next.matchId });
  await act(member, { type: "leave" });
  await act(owner, { type: "score", breakdown: ["1", "2"] });
  await act(owner, { type: "publish" });
  const changed = await act(owner, { type: "changeGame", title: "別作品", gameId: null, live: true, low: false });
  expect(changed).not.toHaveProperty("categories");
  expect(changed.players[0]).not.toHaveProperty("breakdown");
  await act(owner, { type: "score", value: "1" });
  expect(await (await authedFetch(`${api}/results/${matchId}`, admin)).json()).toMatchObject(expected);
});

it("同じ登録ゲームの発表済み履歴から最後に使った得点項目だけを返す", async () => {
  const { id } = await (await post("/api/games", owner, { title: "航路", minPlayers: 1 })).json<{ id: string }>();
  const names = async (game = id) => (await authedFetch(`${api}/categories?game=${game}`, member)).json();
  expect((await authedFetch(`${api}/categories`, member)).status).toBe(400);
  for (const categories of [
    ["港", "船"],
    ["船", "減点"],
  ]) {
    const { act } = await setup({ gameId: id, categories });
    await act(owner, { type: "join" });
    await act(owner, { type: "score", breakdown: ["2", "-1"] });
    expect(await names()).not.toEqual(categories);
    await act(owner, { type: "publish" });
    expect(await names()).toEqual(categories);
  }
  const { act } = await setup({ gameId: id });
  await act(owner, { type: "join" });
  await act(owner, { type: "score", value: "5" });
  await act(owner, { type: "publish" });
  expect(await names()).toEqual(["船", "減点"]);
  expect(await names("other")).toEqual([]);
});
