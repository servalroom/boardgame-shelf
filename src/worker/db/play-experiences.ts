import type { PlayExperience } from "../../shared/types";

// 発表済みの参加者だけを参照する。卓のオーナーや表示名からは推定しない。
const history = `
  SELECT m.game_id, json_extract(p.value, '$.id') AS user_id
  FROM score_matches m, json_each(m.state, '$.players') p
  WHERE m.game_id IS NOT NULL AND json_type(p.value, '$.id') = 'text'
`;

export async function playedGameIds(db: D1Database, userId: string): Promise<Set<string>> {
  const { results } = await db
    .prepare(`SELECT game_id FROM game_play_experiences WHERE user_id = ?
              UNION SELECT game_id FROM (${history}) WHERE user_id = ?`)
    .bind(userId, userId)
    .all<{ game_id: string }>();
  return new Set(results.map((row) => row.game_id));
}

type ExperienceRow = PlayExperience["playedMembers"][number] & { recorded: number };

function experienceQuery(db: D1Database, gameId: string) {
  return db
    .prepare(
      `WITH experiences AS (
         SELECT user_id, 0 AS recorded FROM game_play_experiences WHERE game_id = ?
         UNION ALL
         SELECT user_id, 1 FROM (${history}) WHERE game_id = ?
       )
       SELECT u.id, u.display_name AS displayName, u.avatar_url AS avatarUrl, MAX(e.recorded) AS recorded
       FROM experiences e JOIN users u ON u.id = e.user_id
       GROUP BY u.id`,
    )
    .bind(gameId, gameId);
}

function toExperience(results: ExperienceRow[], userId: string): PlayExperience {
  const me = results.find((row) => row.id === userId);
  const playedMembers = results.map(({ id, displayName, avatarUrl }) => ({ id, displayName, avatarUrl }));
  playedMembers.sort((a, b) => a.displayName.localeCompare(b.displayName, "ja"));
  return { playedMembers, playedByMe: !!me, hasPlayHistory: me?.recorded === 1 };
}

export async function getPlayExperience(db: D1Database, gameId: string, userId: string): Promise<PlayExperience> {
  const { results } = await experienceQuery(db, gameId).all<ExperienceRow>();
  return toExperience(results, userId);
}

export async function setPlayed(db: D1Database, gameId: string, userId: string, played: boolean) {
  // 発表と操作が重なっても、履歴の確認と書き込みは同じ文で行う。
  const noHistory = `NOT EXISTS (SELECT 1 FROM (${history}) WHERE game_id = ? AND user_id = ?)`;
  const sql = played
    ? `INSERT INTO game_play_experiences (game_id, user_id, created_at)
       SELECT ?, ?, unixepoch() WHERE ${noHistory}
       ON CONFLICT(game_id, user_id) DO NOTHING`
    : `DELETE FROM game_play_experiences WHERE game_id = ? AND user_id = ? AND ${noHistory}`;
  // 更新と応答用の取得の間に発表が入ると、解除成功後に409を返してしまう。
  const [, experience] = await db.batch<ExperienceRow>([
    db.prepare(sql).bind(gameId, userId, gameId, userId),
    experienceQuery(db, gameId),
  ]);
  return toExperience(experience.results, userId);
}
