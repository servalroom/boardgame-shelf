import { env, SELF } from "cloudflare:test";
import { beforeAll, expect, it } from "vitest";
import type { Action, Room, Summary } from "../../shared/scoreboard";
import { parsePoints, winners } from "../../shared/scoreboard";
import type { Bindings } from "../env";
import { authedFetch, createUser, ORIGIN } from "../test-helpers";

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
  await act(member, { type: "publish" }, undefined, 403);
  await act(member, { type: "delete" }, undefined, 403);
  const done = await act(admin, { type: "publish" });
  expect(winners(done).map((p) => p.id)).toEqual(["member"]);
  await act(owner, { type: "publish" }, done, 409);
  await act(admin, { type: "rematch" }, done, 403);
  const next = await act(owner, { type: "rematch" });
  expect(next.round).toBe(2);
  expect(next.players.every((p) => !p.ready && p.points === null)).toBe(true);
  await act(member, { type: "score", value: "1" }, done, 409);
  await act(admin, { type: "delete" }, next, 204);
  expect((await authedFetch(url, owner)).status).toBe(404);
  const spectator = (await createUser("spectator")).cookie;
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

it("keeps spectators out of the count and allows only the creator to remove a pending player", async () => {
  const { act, read, owner, admin, member } = await setup();
  await act(owner, { type: "publish" }, undefined, 409);
  await act(member, { type: "join" });
  await act(member, { type: "join" });
  expect((await read(admin)).players).toHaveLength(1);
  await act(admin, { type: "remove", id: "member" }, undefined, 403);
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
