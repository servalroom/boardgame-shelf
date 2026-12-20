import type { Match } from "../../shared/scoreboard";

export const friends = [
  "サーバル",
  "フェネック",
  "アライグマ",
  "カラカル",
  "カバ",
  "ジャガー",
  "コツメカワウソ",
  "アルパカ・スリ",
  "ハシビロコウ",
  "ツチノコ",
  "ロイヤルペンギン",
  "コウテイペンギン",
  "ジェンツーペンギン",
  "イワトビペンギン",
  "フンボルトペンギン",
];

// 選択と書き込みを同じSQLで実行し、同時に作られた卓にも異なる名前を割り当てる。
// 有効な卓数を候補数で割った商 + 1 組あれば、必ず空きがある。
export async function insertTable(db: D1Database, match: Match) {
  const names = match.roomName ? [match.roomName] : friends.map((name) => `${name}卓`);
  const result = await db
    .prepare(`
 WITH RECURSIVE
 active AS (SELECT json_extract(state,'$.roomName') AS name FROM score_rooms WHERE expires_at>unixepoch()),
 batches(n) AS (
   SELECT 1 UNION ALL SELECT n+1 FROM batches WHERE ? AND n <= (SELECT count(*) FROM active) / ?
 ),
 candidates(name,n) AS (
   SELECT value || CASE WHEN n=1 THEN '' ELSE ' ' || n END,n FROM json_each(?) CROSS JOIN batches
 )
 INSERT INTO score_rooms(id,version,expires_at,state)
 SELECT ?,1,unixepoch()+86400,json_set(?,'$.roomName',name)
 FROM candidates WHERE NOT EXISTS (SELECT 1 FROM active WHERE active.name=candidates.name)
 ORDER BY n,random() LIMIT 1
 `)
    .bind(match.roomName ? 0 : 1, names.length, JSON.stringify(names), match.roomId, JSON.stringify(match))
    .run();
  return result.meta.changes > 0;
}
