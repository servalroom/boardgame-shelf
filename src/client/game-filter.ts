import type { GameListItem } from "../shared/types";

export type GameFilterCriteria = {
  maxMinutes: number | null;
  players: number | null;
  keyword: string;
  played: boolean | null;
  ownerId: string | null;
};

export const EMPTY_FILTER: GameFilterCriteria = {
  maxMinutes: null,
  players: null,
  keyword: "",
  played: null,
  ownerId: null,
};

// この人数以上を選ぶと「N+」(N人以上で遊べるか)の判定になる。それ未満は「ちょうどN人で遊べるか」の判定
export const MAX_PLAYER_FILTER = 8;

export function parseCriteria(params: URLSearchParams): GameFilterCriteria {
  const played = params.get("played");
  const playersRaw = params.get("players");
  const players = playersRaw ? Number(playersRaw) : Number.NaN;
  const minutes = params.get("maxMinutes");
  return {
    maxMinutes: minutes && /^[1-9]\d*$/.test(minutes) && Number.isSafeInteger(Number(minutes)) ? Number(minutes) : null,
    players: Number.isInteger(players) && players > 0 ? players : null,
    played: played === "true" || played === "false" ? played === "true" : null,
    keyword: params.get("q") ?? "",
    ownerId: params.get("owner"),
  };
}

export function filterGames(games: GameListItem[], criteria: GameFilterCriteria): GameListItem[] {
  const keyword = criteria.keyword.trim().toLowerCase();

  return games.filter((game) => {
    if (criteria.maxMinutes !== null && (game.playTimeMax === null || game.playTimeMax > criteria.maxMinutes))
      return false;
    if (criteria.players !== null) {
      if (criteria.players < MAX_PLAYER_FILTER && game.minPlayers > criteria.players) {
        return false;
      }
      if (game.maxPlayers !== null && game.maxPlayers < criteria.players) {
        return false;
      }
    }

    if (criteria.ownerId !== null && game.ownerId !== criteria.ownerId) {
      return false;
    }

    if (criteria.played !== null && game.playedByMe !== criteria.played) return false;

    if (keyword) {
      const haystack = `${game.title}\n${game.note ?? ""}`.toLowerCase();
      if (!haystack.includes(keyword)) {
        return false;
      }
    }

    return true;
  });
}
