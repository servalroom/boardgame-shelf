import type { User } from "./types";

export type Profile = Pick<User, "id" | "displayName" | "avatarUrl">;
export type Player = Profile & { ready: boolean; points: number | null };
export type Match = {
  roomId: string;
  matchId: string;
  round: number;
  title: string;
  gameId: string | null;
  owner: Profile;
  low: boolean;
  live: boolean;
  players: Player[];
  endedAt: number | null;
};
export type Room = Match & { version: number; expiresAt: number };
export type Summary = Pick<Match, "roomId" | "matchId" | "round" | "title" | "owner" | "endedAt"> & {
  count: number;
  myPoints: number | null;
};
export type Action =
  | { type: "join" | "leave" | "edit" | "publish" | "rematch" | "delete" }
  | { type: "remove"; id: string }
  | { type: "score"; value: string };

export function canManage(room: Match, user: User) {
  return user.role === "admin" || room.owner.id === user.id;
}

// 小数を浮動小数点の乗算で丸めず、100倍した整数で保存する。
export function parsePoints(input: unknown) {
  if (typeof input !== "string" || !/^-?\d{1,12}(\.\d{1,2})?$/.test(input)) return null;
  const [whole, decimal = ""] = input.split(".");
  return Number(whole + decimal.padEnd(2, "0"));
}
export function winners(match: Match) {
  if (!match.endedAt) return [];
  const scores = match.players.flatMap((p) => (p.points === null ? [] : [p.points]));
  const best = match.low ? Math.min(...scores) : Math.max(...scores);
  return match.players.filter((p) => p.points === best);
}
