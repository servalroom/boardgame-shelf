import { describe, expect, it } from "vitest";
import type { GameListItem } from "../shared/types";
import { EMPTY_FILTER, filterGames, MAX_PLAYER_FILTER, parseCriteria } from "./game-filter";

function makeGame(overrides: Partial<GameListItem> = {}): GameListItem {
  return {
    id: "game-1",
    playedByMe: false,
    ownerId: "owner-1",
    ownerAvatarUrl: null,
    ownerName: "オーナー",
    registeredById: "owner-1",
    registeredByName: "オーナー",
    title: "カタン",
    minPlayers: 3,
    maxPlayers: 4,
    playTimeMin: null,
    playTimeMax: null,
    note: null,
    bggId: null,
    bgaSlug: null,
    status: "available",
    thumbnailUrl: null,
    createdAt: 0,
    updatedAt: 0,
    ...overrides,
  };
}

describe("filterGames", () => {
  it("returns all games when no criteria is set", () => {
    const games = [makeGame(), makeGame({ id: "game-2" })];
    expect(filterGames(games, EMPTY_FILTER)).toHaveLength(2);
  });

  it("filters by players using min/max bounds", () => {
    const games = [makeGame({ minPlayers: 3, maxPlayers: 4 })];
    expect(filterGames(games, { ...EMPTY_FILTER, players: 2 })).toHaveLength(0);
    expect(filterGames(games, { ...EMPTY_FILTER, players: 3 })).toHaveLength(1);
    expect(filterGames(games, { ...EMPTY_FILTER, players: 4 })).toHaveLength(1);
    expect(filterGames(games, { ...EMPTY_FILTER, players: 5 })).toHaveLength(0);
  });

  it("treats maxPlayers === null as no upper limit", () => {
    const games = [makeGame({ minPlayers: 2, maxPlayers: null })];
    expect(filterGames(games, { ...EMPTY_FILTER, players: 8 })).toHaveLength(1);
    expect(filterGames(games, { ...EMPTY_FILTER, players: 1 })).toHaveLength(0);
  });

  it("treats the max player option as 'N or more' rather than an exact match", () => {
    const games = [makeGame({ minPlayers: 9, maxPlayers: 12 })];
    expect(filterGames(games, { ...EMPTY_FILTER, players: MAX_PLAYER_FILTER })).toHaveLength(1);
    expect(filterGames(games, { ...EMPTY_FILTER, players: MAX_PLAYER_FILTER - 1 })).toHaveLength(0);
  });

  it("still excludes games whose maxPlayers is below the max player option", () => {
    const games = [makeGame({ minPlayers: 2, maxPlayers: 6 })];
    expect(filterGames(games, { ...EMPTY_FILTER, players: MAX_PLAYER_FILTER })).toHaveLength(0);
  });

  it("filters by keyword matching title or note, case-insensitively", () => {
    const games = [
      makeGame({ id: "a", title: "カタン", note: null }),
      makeGame({ id: "b", title: "宝石の煌き", note: "Splendor" }),
    ];
    expect(filterGames(games, { ...EMPTY_FILTER, keyword: "カタン" })).toHaveLength(1);
    expect(filterGames(games, { ...EMPTY_FILTER, keyword: "splendor" })).toHaveLength(1);
    expect(filterGames(games, { ...EMPTY_FILTER, keyword: "存在しない" })).toHaveLength(0);
  });

  it("filters by owner", () => {
    const games = [makeGame({ ownerId: "owner-1" }), makeGame({ id: "game-2", ownerId: "owner-2" })];
    expect(filterGames(games, { ...EMPTY_FILTER, ownerId: "owner-2" })).toHaveLength(1);
  });

  it("filters by my experience alongside other criteria", () => {
    const played = makeGame({ playedByMe: true });
    const unplayed = makeGame({ id: "other" });
    const games = [played, unplayed, makeGame({ id: "third", playedByMe: true, ownerId: "other" })];
    const criteria = { ...EMPTY_FILTER, ownerId: "owner-1", players: 4, keyword: "カタン" };
    expect(filterGames(games, { ...criteria, played: true })).toEqual([played]);
    expect(filterGames(games, { ...criteria, played: false })).toEqual([unplayed]);
    expect(filterGames(games, criteria)).toEqual([played, unplayed]);
  });

  it("combines multiple criteria", () => {
    const games = [
      makeGame({ id: "a", minPlayers: 2, maxPlayers: 4, ownerId: "owner-1", title: "カタン" }),
      makeGame({ id: "b", minPlayers: 2, maxPlayers: 4, ownerId: "owner-2", title: "カタン" }),
    ];
    const result = filterGames(games, { ...EMPTY_FILTER, players: 3, keyword: "カタン", ownerId: "owner-1" });
    expect(result.map((g) => g.id)).toEqual(["a"]);
  });
});

it("候補のリンクでは所要時間の上限が残り時間以内の作品だけを表示する", () => {
  const fits = makeGame({ playTimeMin: 30, playTimeMax: 45 });
  const games = [fits, makeGame({ playTimeMin: 30, playTimeMax: 60 }), makeGame({ playTimeMin: 10 })];
  const filtered = (query: string) => filterGames(games, parseCriteria(new URLSearchParams(query)));
  expect(filtered("maxMinutes=45")).toEqual([fits]);
  expect(filtered("maxMinutes=44")).toEqual([]);
  expect(filtered("maxMinutes=45&players=2")).toEqual([]);
  for (const invalid of ["", "0", "-1", "1.5", "Infinity", "1e2"])
    expect(filtered(`maxMinutes=${invalid}`)).toEqual(games);
});
