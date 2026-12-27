import type { PlayExperience } from "../../shared/types";

export async function playedGameIds(db: D1Database, userId: string): Promise<Set<string>> {
  const { results } = await db
    .prepare("SELECT game_id FROM game_play_experiences WHERE user_id = ?")
    .bind(userId)
    .all<{ game_id: string }>();
  return new Set(results.map((row) => row.game_id));
}

export async function getPlayExperience(db: D1Database, gameId: string, userId: string): Promise<PlayExperience> {
  const { results: playedMembers } = await db
    .prepare(
      `SELECT u.id, u.display_name AS displayName, u.avatar_url AS avatarUrl
     FROM game_play_experiences e JOIN users u ON u.id = e.user_id
     WHERE e.game_id = ?`,
    )
    .bind(gameId)
    .all<PlayExperience["playedMembers"][number]>();
  playedMembers.sort((a, b) => a.displayName.localeCompare(b.displayName, "ja"));
  return { playedMembers, playedByMe: playedMembers.some((member) => member.id === userId) };
}

export async function setPlayed(db: D1Database, gameId: string, userId: string, played: boolean) {
  const sql = played
    ? `INSERT INTO game_play_experiences (game_id, user_id, created_at) VALUES (?, ?, unixepoch())
       ON CONFLICT(game_id, user_id) DO NOTHING`
    : "DELETE FROM game_play_experiences WHERE game_id = ? AND user_id = ?";
  await db.prepare(sql).bind(gameId, userId).run();
}
