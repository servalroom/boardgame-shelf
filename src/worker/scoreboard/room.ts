import type { Match } from "../../shared/scoreboard";
import type { Bindings } from "../env";

export async function readRoom(db: D1Database, id: string) {
  const row = await db
    .prepare("SELECT state, version, expires_at FROM score_rooms WHERE id=? AND expires_at>unixepoch()")
    .bind(id)
    .first<{ state: string; version: number; expires_at: number }>();
  return row ? { ...(JSON.parse(row.state) as Match), version: row.version, expiresAt: row.expires_at } : null;
}

export function events(env: Bindings, id: string) {
  return env.SCORE_EVENTS.get(env.SCORE_EVENTS.idFromName(id));
}

export const gone = { error: "卓が削除されたか、有効期限が切れました" };
export const ended = { error: "観戦対象の対戦は終了しました" };

export async function currentMatch(db: D1Database, roomId: string, matchId: string) {
  const room = await readRoom(db, roomId);
  return room?.matchId === matchId && room.endedAt === null ? room : null;
}

// 卓ごとの通知とは別に、会場の操作画面だけを束ねる。
export function venueEvents(env: Bindings) {
  return events(env, "venue-watch");
}
