import type { Game } from "../shared/types";

type GameSort = "time-asc" | "time-desc" | null;

export function parseGameSort(value: string | null): GameSort {
  return value === "time-asc" || value === "time-desc" ? value : null;
}

export function sortGames<T extends Pick<Game, "playTimeMin" | "playTimeMax">>(games: T[], sort: GameSort): T[] {
  if (!sort) return games;
  const direction = sort === "time-asc" ? 1 : -1;

  return [...games].sort((a, b) => {
    const minA = a.playTimeMin ?? a.playTimeMax;
    const minB = b.playTimeMin ?? b.playTimeMax;
    // 未登録は昇順・降順ともに末尾に置く。
    if (minA === null) return minB === null ? 0 : 1;
    if (minB === null) return -1;
    return direction * (minA - minB || (a.playTimeMax ?? minA) - (b.playTimeMax ?? minB));
  });
}
