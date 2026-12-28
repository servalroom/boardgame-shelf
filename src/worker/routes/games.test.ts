import { env, SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { Game } from "../../shared/types";
import { hashSessionId } from "../auth/session";
import type { Bindings } from "../env";
import { authedFetch, createUser, ORIGIN } from "../test-helpers";

const validGame = {
  title: "カタン",
  minPlayers: 3,
  maxPlayers: 4,
};

async function createGameViaApi(cookie: string, body: Record<string, unknown> = validGame): Promise<Game> {
  const res = await authedFetch("/api/games", cookie, { method: "POST", body: JSON.stringify(body) });
  return (await res.json()) as Game;
}

describe("POST /api/games", () => {
  it("creates a game owned by the current user", async () => {
    const { cookie } = await createUser("owner-1");

    const res = await authedFetch("/api/games", cookie, {
      method: "POST",
      body: JSON.stringify(validGame),
    });

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body).toMatchObject({
      ownerId: "owner-1",
      title: "カタン",
      minPlayers: 3,
      maxPlayers: 4,
      status: "available",
    });
  });

  it("returns 400 when title is missing", async () => {
    const { cookie } = await createUser("owner-2");

    const res = await authedFetch("/api/games", cookie, {
      method: "POST",
      body: JSON.stringify({ minPlayers: 2, maxPlayers: 4 }),
    });

    expect(res.status).toBe(400);
  });

  it("returns 400 when minPlayers is missing", async () => {
    const { cookie } = await createUser("owner-2b");

    const res = await authedFetch("/api/games", cookie, {
      method: "POST",
      body: JSON.stringify({ title: "人数なしゲーム" }),
    });

    expect(res.status).toBe(400);
  });

  it("creates a game without maxPlayers (no upper limit)", async () => {
    const { cookie } = await createUser("owner-2c");

    const res = await authedFetch("/api/games", cookie, {
      method: "POST",
      body: JSON.stringify({ title: "上限なしゲーム", minPlayers: 2 }),
    });

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body).toMatchObject({ minPlayers: 2, maxPlayers: null });
  });

  it("returns 400 when minPlayers is greater than maxPlayers", async () => {
    const { cookie } = await createUser("owner-3");

    const res = await authedFetch("/api/games", cookie, {
      method: "POST",
      body: JSON.stringify({ title: "変なゲーム", minPlayers: 5, maxPlayers: 2 }),
    });

    expect(res.status).toBe(400);
  });

  it("returns 400 when title exceeds 100 characters", async () => {
    const { cookie } = await createUser("owner-3b");

    const res = await authedFetch("/api/games", cookie, {
      method: "POST",
      body: JSON.stringify({ title: "あ".repeat(101), minPlayers: 2 }),
    });

    expect(res.status).toBe(400);
  });

  it("returns 400 when note exceeds 2000 characters", async () => {
    const { cookie } = await createUser("owner-3c");

    const res = await authedFetch("/api/games", cookie, {
      method: "POST",
      body: JSON.stringify({ title: "備考長すぎゲーム", minPlayers: 2, note: "あ".repeat(2001) }),
    });

    expect(res.status).toBe(400);
  });

  it("creates a game with a valid BGA slug", async () => {
    const { cookie } = await createUser("owner-bga-1");

    const res = await authedFetch("/api/games", cookie, {
      method: "POST",
      body: JSON.stringify({ ...validGame, bgaSlug: "raceforthegalaxy" }),
    });

    expect(res.status).toBe(201);
    const body = (await res.json()) as Game;
    expect(body.bgaSlug).toBe("raceforthegalaxy");
  });

  it("returns 400 when bgaSlug contains characters outside the allowed slug format", async () => {
    const { cookie } = await createUser("owner-bga-2");

    const res = await authedFetch("/api/games", cookie, {
      method: "POST",
      body: JSON.stringify({ ...validGame, bgaSlug: "https://boardgamearena.com/gamepanel?game=x" }),
    });

    expect(res.status).toBe(400);
  });

  it("returns 403 when Origin does not match", async () => {
    const { cookie } = await createUser("owner-4");

    const res = await SELF.fetch(`${ORIGIN}/api/games`, {
      method: "POST",
      headers: { Cookie: cookie, Origin: "https://evil.example.com", "Content-Type": "application/json" },
      body: JSON.stringify(validGame),
    });

    expect(res.status).toBe(403);
  });
});

describe("GET /api/games", () => {
  it("lists active games, newest first, and excludes soft-deleted games", async () => {
    const { cookie } = await createUser("owner-5");

    const firstBody = await createGameViaApi(cookie, { title: "古いゲーム", minPlayers: 2, maxPlayers: 4 });
    const secondBody = await createGameViaApi(cookie, { title: "新しいゲーム", minPlayers: 2, maxPlayers: 4 });

    await authedFetch(`/api/games/${firstBody.id}`, cookie, { method: "DELETE" });

    const listRes = await authedFetch("/api/games", cookie);
    const list: Array<{ id: string; createdAt: number }> = await listRes.json();
    const ids = list.map((g) => g.id);

    expect(ids).not.toContain(firstBody.id);
    expect(ids).toContain(secondBody.id);
    const createdAts = list.map((g) => g.createdAt);
    expect(createdAts).toEqual([...createdAts].sort((a, b) => b - a));
  });
});

describe("GET /api/games/:id", () => {
  it("returns 404 for a nonexistent game", async () => {
    const { cookie } = await createUser("owner-6");

    const res = await authedFetch("/api/games/nonexistent", cookie);

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "not found" });
  });
});

describe("PATCH /api/games/:id", () => {
  it("allows the owner to update their own game", async () => {
    const { cookie } = await createUser("owner-7");
    const game = await createGameViaApi(cookie);

    const patchRes = await authedFetch(`/api/games/${game.id}`, cookie, {
      method: "PATCH",
      body: JSON.stringify({ note: "拡張入り" }),
    });

    expect(patchRes.status).toBe(200);
    expect(((await patchRes.json()) as Game).note).toBe("拡張入り");
  });

  it("allows updating bgaSlug to a valid slug", async () => {
    const { cookie } = await createUser("owner-bga-3");
    const game = await createGameViaApi(cookie);

    const patchRes = await authedFetch(`/api/games/${game.id}`, cookie, {
      method: "PATCH",
      body: JSON.stringify({ bgaSlug: "reefgardens" }),
    });

    expect(patchRes.status).toBe(200);
    expect(((await patchRes.json()) as Game).bgaSlug).toBe("reefgardens");
  });

  it("returns 400 when updating bgaSlug to a value outside the allowed slug format", async () => {
    const { cookie } = await createUser("owner-bga-4");
    const game = await createGameViaApi(cookie);

    const patchRes = await authedFetch(`/api/games/${game.id}`, cookie, {
      method: "PATCH",
      body: JSON.stringify({ bgaSlug: "https://boardgamearena.com/gamepanel?game=x" }),
    });

    expect(patchRes.status).toBe(400);
  });

  it("returns 400 when updating only maxPlayers creates minPlayers > maxPlayers against the existing value", async () => {
    const { cookie } = await createUser("owner-7b");
    const game = await createGameViaApi(cookie, { title: "人数チェック用", minPlayers: 3, maxPlayers: 5 });

    const patchRes = await authedFetch(`/api/games/${game.id}`, cookie, {
      method: "PATCH",
      body: JSON.stringify({ maxPlayers: 2 }),
    });

    expect(patchRes.status).toBe(400);
  });

  it("returns 400 when updating only minPlayers creates minPlayers > maxPlayers against the existing value", async () => {
    const { cookie } = await createUser("owner-7c");
    const game = await createGameViaApi(cookie, { title: "人数チェック用2", minPlayers: 2, maxPlayers: 4 });

    const patchRes = await authedFetch(`/api/games/${game.id}`, cookie, {
      method: "PATCH",
      body: JSON.stringify({ minPlayers: 10 }),
    });

    expect(patchRes.status).toBe(400);
  });

  it("forbids a different member from updating someone else's game", async () => {
    const { cookie: ownerCookie } = await createUser("owner-8");
    const game = await createGameViaApi(ownerCookie);

    const { cookie: otherCookie } = await createUser("other-1");
    const patchRes = await authedFetch(`/api/games/${game.id}`, otherCookie, {
      method: "PATCH",
      body: JSON.stringify({ note: "勝手に変更" }),
    });

    expect(patchRes.status).toBe(403);
  });

  it("allows an admin to update someone else's game", async () => {
    const { cookie: ownerCookie } = await createUser("owner-9");
    const game = await createGameViaApi(ownerCookie);

    const { cookie: adminCookie } = await createUser("admin-1", "admin");
    const patchRes = await authedFetch(`/api/games/${game.id}`, adminCookie, {
      method: "PATCH",
      body: JSON.stringify({ status: "retired" }),
    });

    expect(patchRes.status).toBe(200);
    expect(((await patchRes.json()) as Game).status).toBe("retired");
  });

  it("returns 400 for an invalid status value", async () => {
    const { cookie } = await createUser("owner-status-1");
    const game = await createGameViaApi(cookie);

    const patchRes = await authedFetch(`/api/games/${game.id}`, cookie, {
      method: "PATCH",
      body: JSON.stringify({ status: "archived" }),
    });

    expect(patchRes.status).toBe(400);
  });

  it("clears note when explicitly set to null", async () => {
    const { cookie } = await createUser("owner-note-1");
    const game = await createGameViaApi(cookie, { ...validGame, note: "既存のコメント" });
    expect(game.note).toBe("既存のコメント");

    const patchRes = await authedFetch(`/api/games/${game.id}`, cookie, {
      method: "PATCH",
      body: JSON.stringify({ note: null }),
    });

    expect(patchRes.status).toBe(200);
    expect(((await patchRes.json()) as Game).note).toBeNull();
  });

  it("returns 200 unchanged for an empty JSON object body ({})", async () => {
    const { cookie } = await createUser("owner-empty-patch-1");
    const game = await createGameViaApi(cookie);

    const patchRes = await authedFetch(`/api/games/${game.id}`, cookie, {
      method: "PATCH",
      body: JSON.stringify({}),
    });

    expect(patchRes.status).toBe(200);
    const updated = (await patchRes.json()) as Game;
    expect(updated.title).toBe(game.title);
    expect(updated.minPlayers).toBe(game.minPlayers);
  });

  it("returns 400 when the request body is omitted entirely", async () => {
    const { cookie } = await createUser("owner-omitted-patch-1");
    const game = await createGameViaApi(cookie);

    const patchRes = await authedFetch(`/api/games/${game.id}`, cookie, { method: "PATCH" });

    expect(patchRes.status).toBe(400);
  });
});

describe("DELETE /api/games/:id", () => {
  it("forbids a different member from deleting someone else's game", async () => {
    const { cookie: ownerCookie } = await createUser("owner-10");
    const game = await createGameViaApi(ownerCookie);

    const { cookie: otherCookie } = await createUser("other-2");
    const deleteRes = await authedFetch(`/api/games/${game.id}`, otherCookie, { method: "DELETE" });

    expect(deleteRes.status).toBe(403);
  });

  it("soft-deletes the game so it 404s afterwards", async () => {
    const { cookie } = await createUser("owner-11");
    const game = await createGameViaApi(cookie);

    const deleteRes = await authedFetch(`/api/games/${game.id}`, cookie, { method: "DELETE" });
    expect(deleteRes.status).toBe(204);

    const getRes = await authedFetch(`/api/games/${game.id}`, cookie);
    expect(getRes.status).toBe(404);
  });
});

describe("所有者と登録者の分離", () => {
  it("defaults the owner to the registering user and records them as the registrant", async () => {
    const { cookie } = await createUser("reg-1");
    const game = await createGameViaApi(cookie);

    expect(game.ownerId).toBe("reg-1");
    expect(game.registeredById).toBe("reg-1");
  });

  it("registers a game on behalf of another member", async () => {
    await createUser("reg-owner-2");
    const avatar = "https://example.com/owner.png";
    await (env as unknown as Bindings).DB.prepare("UPDATE users SET avatar_url=? WHERE id=?")
      .bind(avatar, "reg-owner-2")
      .run();
    const { cookie } = await createUser("reg-2");

    const game = await createGameViaApi(cookie, { ...validGame, ownerId: "reg-owner-2" });

    expect(game.ownerId).toBe("reg-owner-2");
    expect(game.ownerName).toBe("reg-owner-2");
    const games = await (await authedFetch("/api/games", cookie)).json<Game[]>();
    expect(games.find((item) => item.id === game.id)?.ownerAvatarUrl).toBe(avatar);
    expect(game.registeredById).toBe("reg-2");
    expect(game.registeredByName).toBe("reg-2");
  });

  it("returns 400 when the specified owner does not exist", async () => {
    const { cookie } = await createUser("reg-3");

    const res = await authedFetch("/api/games", cookie, {
      method: "POST",
      body: JSON.stringify({ ...validGame, ownerId: "nonexistent-user" }),
    });

    expect(res.status).toBe(400);
  });

  it("lets the registrant edit a game they registered for someone else", async () => {
    await createUser("reg-owner-4");
    const { cookie } = await createUser("reg-4");
    const game = await createGameViaApi(cookie, { ...validGame, ownerId: "reg-owner-4" });

    const patchRes = await authedFetch(`/api/games/${game.id}`, cookie, {
      method: "PATCH",
      body: JSON.stringify({ note: "登録者による修正" }),
    });

    expect(patchRes.status).toBe(200);
    expect(((await patchRes.json()) as Game).note).toBe("登録者による修正");
  });

  it("lets the owner edit a game registered on their behalf", async () => {
    const { cookie: ownerCookie } = await createUser("reg-owner-5");
    const { cookie: registrantCookie } = await createUser("reg-5");
    const game = await createGameViaApi(registrantCookie, { ...validGame, ownerId: "reg-owner-5" });

    const patchRes = await authedFetch(`/api/games/${game.id}`, ownerCookie, {
      method: "PATCH",
      body: JSON.stringify({ note: "所有者による修正" }),
    });

    expect(patchRes.status).toBe(200);
  });

  it("lets the registrant delete a game they registered for someone else", async () => {
    await createUser("reg-owner-6");
    const { cookie } = await createUser("reg-6");
    const game = await createGameViaApi(cookie, { ...validGame, ownerId: "reg-owner-6" });

    const deleteRes = await authedFetch(`/api/games/${game.id}`, cookie, { method: "DELETE" });
    expect(deleteRes.status).toBe(204);
  });

  it("still forbids an unrelated member from editing", async () => {
    await createUser("reg-owner-7");
    const { cookie: registrantCookie } = await createUser("reg-7");
    const game = await createGameViaApi(registrantCookie, { ...validGame, ownerId: "reg-owner-7" });

    const { cookie: strangerCookie } = await createUser("reg-stranger-7");
    const patchRes = await authedFetch(`/api/games/${game.id}`, strangerCookie, {
      method: "PATCH",
      body: JSON.stringify({ note: "無関係な人" }),
    });

    expect(patchRes.status).toBe(403);
  });

  it("transfers ownership via PATCH", async () => {
    const { cookie } = await createUser("reg-8");
    await createUser("reg-owner-8");
    const game = await createGameViaApi(cookie);

    const patchRes = await authedFetch(`/api/games/${game.id}`, cookie, {
      method: "PATCH",
      body: JSON.stringify({ ownerId: "reg-owner-8" }),
    });

    expect(patchRes.status).toBe(200);
    const updated = (await patchRes.json()) as Game;
    expect(updated.ownerId).toBe("reg-owner-8");
    // 譲渡しても登録者は変わらないので、引き続き編集できる
    expect(updated.registeredById).toBe("reg-8");
  });

  it("returns 400 when transferring ownership to a nonexistent user", async () => {
    const { cookie } = await createUser("reg-9");
    const game = await createGameViaApi(cookie);

    const patchRes = await authedFetch(`/api/games/${game.id}`, cookie, {
      method: "PATCH",
      body: JSON.stringify({ ownerId: "nonexistent-user" }),
    });

    expect(patchRes.status).toBe(400);
  });
});

describe("GET /api/users", () => {
  it("requires authentication", async () => {
    const res = await SELF.fetch(`${ORIGIN}/api/users`);
    expect(res.status).toBe(401);
  });

  it("lists members with id and displayName", async () => {
    const { cookie } = await createUser("member-list-1");

    const res = await authedFetch("/api/users", cookie);
    expect(res.status).toBe(200);

    const members = (await res.json()) as Array<{ id: string; displayName: string }>;
    const found = members.find((m) => m.id === "member-list-1");
    expect(found?.displayName).toBe("member-list-1");
  });
});

describe("retired game tags", () => {
  it("keeps empty arrays for clients loaded before the update", async () => {
    const { cookie } = await createUser("legacy-owner");
    const { id } = await createGameViaApi(cookie);
    const list = await authedFetch("/api/games", cookie);
    expect(await list.json()).toContainEqual(expect.objectContaining({ id, ownerName: "legacy-owner", tagNames: [] }));
    const detail = await authedFetch(`/api/games/${id}`, cookie);
    expect(await detail.json()).toMatchObject({ id, tags: [], tagNames: [] });
  });

  it("no longer exposes tag endpoints", async () => {
    const { cookie } = await createUser("no-tags");
    const { id } = await createGameViaApi(cookie);
    const path = `/api/games/${id}/tags`;
    expect((await authedFetch("/api/tags", cookie)).status).toBe(404);
    expect((await authedFetch(path, cookie, { method: "POST", body: JSON.stringify({ name: "test" }) })).status).toBe(
      404,
    );
    expect((await authedFetch(`${path}/1`, cookie, { method: "DELETE" })).status).toBe(404);
  });
});

describe("/api/games/:id/played", () => {
  it("keeps manual experience per game and per member across sessions", async () => {
    const owner = await createUser("owner-play", "admin");
    const player = await createUser("player");
    const game = await createGameViaApi(owner.cookie);
    const other = await createGameViaApi(owner.cookie);
    const path = `/api/games/${game.id}`;
    const played = `${path}/played`;
    const member = { id: "player", displayName: "player", avatarUrl: null };
    expect(await (await authedFetch(path, player.cookie)).json()).toMatchObject({
      playedByMe: false,
      playedMembers: [],
    });
    for (let i = 0; i < 2; i++) {
      const res = await authedFetch(played, player.cookie, { method: "PUT" });
      expect(await res.json()).toEqual({ hasPlayHistory: false, playedByMe: true, playedMembers: [member] });
    }
    const db = (env as unknown as Bindings).DB;
    const nextSession = await hashSessionId("new-player-session");
    await db.prepare("UPDATE sessions SET id_hash = ? WHERE user_id = ?").bind(nextSession, "player").run();
    const cookie = "__Host-session=new-player-session";
    const games = await (await authedFetch("/api/games", cookie)).json();
    expect(games).toContainEqual(expect.objectContaining({ id: game.id, playedByMe: true }));
    expect(games).toContainEqual(expect.objectContaining({ id: other.id, playedByMe: false }));
    expect(await (await authedFetch(path, owner.cookie)).json()).toMatchObject({
      playedByMe: false,
      playedMembers: [member],
    });
    const both = await authedFetch(played, owner.cookie, { method: "PUT", body: JSON.stringify({ userId: "player" }) });
    expect(await both.json()).toMatchObject({ playedByMe: true, playedMembers: [{ id: "owner-play" }, member] });
    const removed = await authedFetch(played, owner.cookie, {
      method: "DELETE",
      body: JSON.stringify({ userId: "player" }),
    });
    expect(await removed.json()).toEqual({ hasPlayHistory: false, playedByMe: false, playedMembers: [member] });
    for (let i = 0; i < 2; i++) {
      const res = await authedFetch(played, cookie, { method: "DELETE" });
      expect(await res.json()).toEqual({ hasPlayHistory: false, playedByMe: false, playedMembers: [] });
    }
    expect(await (await authedFetch("/api/games", cookie)).json()).toContainEqual(
      expect.objectContaining({ id: game.id, playedByMe: false }),
    );
  });

  it.each(["PUT", "DELETE"])("protects %s and excludes deleted games", async (method) => {
    const { cookie } = await createUser(`play-${method}`);
    const game = await createGameViaApi(cookie);
    const path = `/api/games/${game.id}/played`;
    expect((await SELF.fetch(ORIGIN + path, { method, headers: { Origin: ORIGIN } })).status).toBe(401);
    expect(
      (await SELF.fetch(ORIGIN + path, { method, headers: { Cookie: cookie, Origin: "https://other.example" } }))
        .status,
    ).toBe(403);
    await authedFetch(`/api/games/${game.id}`, cookie, { method: "DELETE" });
    expect((await authedFetch(path, cookie, { method })).status).toBe(404);
  });
});

it("derives experience from current match IDs, retaining independent manual entries", async () => {
  const { cookie } = await createUser("history-player");
  const other = await createUser("history-other");
  const a = await createGameViaApi(cookie);
  const b = await createGameViaApi(cookie);
  const db = (env as unknown as Bindings).DB;
  const path = `/api/games/${a.id}`;
  const change = async (method: string) => authedFetch(`${path}/played`, cookie, { method });
  const detail = async (game: Game) => (await authedFetch(`/api/games/${game.id}`, cookie)).json();
  const list = async () => (await authedFetch("/api/games", cookie)).json();
  const save = async (id: string, gameId: string | null, playerId: string | null) => {
    const state = { title: a.title, players: [{ id: playerId, displayName: "history-player", points: null }] };
    await db
      .prepare(`INSERT INTO score_matches (id,room_id,round,game_id,ended_at,state)
      VALUES (?, ?, 1, ?, 1, ?) ON CONFLICT(id) DO UPDATE SET game_id=excluded.game_id,state=excluded.state`)
      .bind(id, id, gameId, JSON.stringify(state))
      .run();
  };
  await save("free", null, "history-player");
  await save("guest", a.id, null);
  await save("unknown", a.id, "guest-id");
  expect(await detail(a)).toMatchObject({ playedByMe: false, hasPlayHistory: false, playedMembers: [] });
  await save("first", a.id, "history-player");
  await save("second", a.id, "history-player");
  expect(await list()).toContainEqual(expect.objectContaining({ id: a.id, playedByMe: true }));
  expect(await list()).toContainEqual(expect.objectContaining({ id: b.id, playedByMe: false }));
  expect(await (await change("PUT")).json()).toMatchObject({
    playedByMe: true,
    hasPlayHistory: true,
    playedMembers: [{ id: "history-player" }],
  });
  expect((await change("DELETE")).status).toBe(409);
  await save("first", b.id, "history-player");
  expect(await detail(a)).toMatchObject({ hasPlayHistory: true });
  expect(await detail(b)).toMatchObject({ hasPlayHistory: true });
  await save("second", a.id, "history-other");
  expect(await detail(a)).toMatchObject({
    playedByMe: false,
    hasPlayHistory: false,
    playedMembers: [{ id: "history-other" }],
  });
  expect(await (await authedFetch(path, other.cookie)).json()).toMatchObject({ hasPlayHistory: true });
  await change("PUT");
  await save("second", a.id, "history-player");
  expect((await change("DELETE")).status).toBe(409);
  expect(await detail(a)).toMatchObject({
    playedByMe: true,
    hasPlayHistory: true,
    playedMembers: [{ id: "history-player" }],
  });
  await db.prepare("DELETE FROM score_matches WHERE id IN ('first','second')").run();
  expect(await detail(a)).toMatchObject({ playedByMe: true, hasPlayHistory: false });
  expect(await detail(b)).toMatchObject({ playedByMe: false, hasPlayHistory: false });
  expect((await change("DELETE")).status).toBe(200);
});
