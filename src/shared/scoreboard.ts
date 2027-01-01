import type { User } from "./types";

export type Profile = Pick<User, "id" | "displayName" | "avatarUrl">;
export type Player = Profile & { ready: boolean; points: number | null; breakdown?: number[] };
export type GameSettings = { title: string; gameId: string | null; low: boolean; live: boolean; categories?: string[] };
export type Match = GameSettings & {
  roomName?: string;
  gameRound?: number;
  roomId: string;
  matchId: string;
  round: number;
  owner: Profile;
  players: Player[];
  endedAt: number | null;
};
export type Room = Match & { version: number; expiresAt: number };
export type DisplayPlayer = Omit<Player, "id" | "breakdown">;
export type DisplayRoom = Pick<Room, "matchId" | "title" | "low" | "live" | "endedAt" | "version"> & {
  roomName: string;
  gameRound: number;
  players: DisplayPlayer[];
};
export type Summary = Pick<
  Match,
  "roomName" | "gameRound" | "roomId" | "matchId" | "round" | "title" | "owner" | "endedAt"
> & {
  count: number;
  myPoints: number | null;
};
export type RoomSummary = Summary &
  Pick<Match, "gameId"> & {
    players: Omit<Player, "points" | "breakdown">[];
    version: number;
    recent: Pick<Match, "title" | "matchId" | "gameRound" | "round">[];
  };
export type Action =
  | { type: "join" | "leave" | "edit" | "publish" | "rematch" | "delete" }
  | ({ type: "changeGame" } & GameSettings)
  | { type: "rename"; roomName: string }
  | { type: "remove"; id: string }
  | { type: "score"; value: string }
  | { type: "score"; breakdown: string[] };

export function canManage(room: Pick<Match, "owner">, user: User) {
  return user.role === "admin" || room.owner.id === user.id;
}

export function canAdvance(room: Match | RoomSummary, user: User) {
  return canManage(room, user) || room.players.some((p) => p.id === user.id);
}

export function defaultRoomName(date = new Date()) {
  return (
    new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric" }).format(date) +
    " ボドゲ会"
  );
}

// 小数を浮動小数点の乗算で丸めず、100倍した整数で保存する。
export function parsePoints(input: unknown) {
  if (typeof input !== "string" || !/^-?\d{1,12}(\.\d{1,2})?$/.test(input)) return null;
  const [whole, decimal = ""] = input.split(".");
  return Number(whole + decimal.padEnd(2, "0"));
}
export function parseCategories(input: unknown) {
  if (!Array.isArray(input) || input.length < 2 || input.length > 8) return null;
  const names = input.map((value) => (typeof value === "string" ? value.trim() : ""));
  if (names.some((name) => !name || name.length > 24) || new Set(names).size !== names.length) return null;
  return names;
}

export function parseBreakdown(input: unknown, count: number) {
  if (!Array.isArray(input) || input.length !== count || count < 2 || count > 8) return null;
  const breakdown: number[] = [];
  let points = 0;
  for (const entry of input) {
    const value = parsePoints(entry);
    if (value === null) return null;
    breakdown.push(value);
    points += value;
  }
  // 合計も直接入力と同じ整数12桁・小数2桁に収める。
  return Math.abs(points) < 100_000_000_000_000 ? { points, breakdown } : null;
}

type Scores<T> = Pick<Match, "endedAt" | "low"> & { players: T[] };
export function winners<T extends DisplayPlayer>(match: Scores<T>): T[] {
  if (!match.endedAt) return [];
  const scores = match.players.flatMap((p) => (p.points === null ? [] : [p.points]));
  const best = match.low ? Math.min(...scores) : Math.max(...scores);
  return match.players.filter((p) => p.points === best);
}

export function otherScores<T extends DisplayPlayer>(match: Scores<T>, first: T[]) {
  return match.players
    .filter((p) => !first.includes(p))
    .sort((a, b) => (match.low ? Number(a.points) - Number(b.points) : Number(b.points) - Number(a.points)));
}
