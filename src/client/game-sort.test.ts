import { describe, expect, it } from "vitest";
import { parseGameSort, sortGames } from "./game-sort";

describe("parseGameSort", () => {
  it("accepts only supported URL values", () => {
    expect(parseGameSort("time-asc")).toBe("time-asc");
    expect(parseGameSort("time-desc")).toBe("time-desc");
    expect(parseGameSort("unknown")).toBeNull();
    expect(parseGameSort(null)).toBeNull();
  });
});

describe("sortGames", () => {
  const games = [
    { id: "missing1", playTimeMin: null, playTimeMax: null },
    { id: "range", playTimeMin: 30, playTimeMax: 60 },
    { id: "maxOnly", playTimeMin: null, playTimeMax: 30 },
    { id: "long", playTimeMin: 45, playTimeMax: 50 },
    { id: "missing2", playTimeMin: null, playTimeMax: null },
    { id: "minOnly", playTimeMin: 30, playTimeMax: null },
  ];

  it("sorts by minimum then maximum, preserving ties and keeping missing times last", () => {
    const original = [...games];
    expect(sortGames(games, "time-asc").map((g) => g.id)).toEqual([
      "maxOnly",
      "minOnly",
      "range",
      "long",
      "missing1",
      "missing2",
    ]);
    expect(sortGames(games, "time-desc").map((g) => g.id)).toEqual([
      "long",
      "range",
      "maxOnly",
      "minOnly",
      "missing1",
      "missing2",
    ]);
    expect(sortGames(games, null)).toEqual(original);
  });
});
