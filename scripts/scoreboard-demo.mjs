// ローカル専用。実際の Discord セッションや権限は作成・変更しない。
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

function local(sql) {
  const dir = mkdtempSync(join(tmpdir(), "score-demo-"));
  try {
    const file = join(dir, "seed.sql");
    writeFileSync(file, sql, { mode: 0o600 });
    const output = execFileSync("wrangler", ["d1", "execute", "DB", "--local", "--json", "--file", file], {
      encoding: "utf8",
    });
    return JSON.parse(output)[0].results;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const clear = `
 DELETE FROM score_matches WHERE room_id GLOB 'demo-score-*';
 DELETE FROM score_rooms WHERE id GLOB 'demo-score-*';
 DELETE FROM games WHERE id IN ('demo-score-catan','demo-score-nimmt') AND owner_id='demo-score-host';
 DELETE FROM users WHERE id='demo-score-host' AND NOT EXISTS (SELECT 1 FROM games WHERE owner_id='demo-score-host' OR registered_by_id='demo-score-host');
`;
if (process.argv[2] === "clear") {
  local(clear);
  console.log("ローカル D1 からスコア確認用データを削除しました");
  process.exit(0);
}

const [me] = local(
  "SELECT id,display_name AS displayName,avatar_url AS avatarUrl FROM users WHERE id!='demo-score-host' ORDER BY last_login_at DESC,updated_at DESC LIMIT 1;",
);
const guests = ["アオイ", "ミドリ", "リン"].map((displayName, i) => ({
  id: `demo-score-player-${i}`,
  displayName,
  avatarUrl: null,
}));
const owner = me ?? guests[0];
const catan = { gameId: "demo-score-catan", title: "カタン", low: false, live: false };
const nimmt = { gameId: "demo-score-nimmt", title: "ニムト", low: true, live: true };
const manual = { gameId: null, title: "フリースタイル対戦", low: false, live: false };
const now = Math.floor(Date.now() / 1000);
const sql = [
  clear,
  `
 INSERT INTO users(id,username,display_name,created_at,updated_at) VALUES ('demo-score-host','demo','デモ用オーナー',unixepoch(),unixepoch());
 INSERT INTO games(id,owner_id,title,min_players,max_players,created_at,updated_at) VALUES
 ('demo-score-catan','demo-score-host','カタン',3,4,unixepoch(),unixepoch()),
 ('demo-score-nimmt','demo-score-host','ニムト',2,10,unixepoch(),unixepoch());
`,
];
const quote = (value) => `'${value.replaceAll("'", "''")}'`;
function table(key, name, settings, minutesAgo, scores, active = false) {
  const roomId = `demo-score-${key}`;
  const counts = new Map();
  settings.forEach((game, index) => {
    const round = index + 1;
    const matchId = `${roomId}-${round}`;
    const gameRound = (counts.get(game.gameId) ?? 0) + 1;
    counts.set(game.gameId, gameRound);
    const current = round === settings.length;
    const endedAt = current && active ? null : now - (minutesAgo + (settings.length - round) * 45) * 60;
    const points = current ? scores : [1000, 600 + (index % 4) * 100, 700, 800];
    const players = (me ? [me, ...guests] : guests).map((person, i) => ({
      ...person,
      points: points[i],
      ready: points[i] !== null,
    }));
    const state = quote(
      JSON.stringify({
        roomId,
        roomName: `【デモ】${name}`,
        matchId,
        round,
        gameRound,
        ...game,
        owner,
        endedAt,
        players,
      }),
    );
    if (endedAt)
      sql.push(
        `INSERT INTO score_matches(id,room_id,round,game_id,ended_at,state) VALUES ('${matchId}','${roomId}',${round},${game.gameId ? quote(game.gameId) : "NULL"},${endedAt},${state});`,
      );
    if (current && minutesAgo < 1440)
      sql.push(
        `INSERT INTO score_rooms(id,version,expires_at,state) VALUES ('${roomId}',1,unixepoch()+86400,${state});`,
      );
  });
}
for (let i = 1; i <= 5; i++)
  table(`past-${i}`, `第${i}回 週末会`, [catan, catan, catan, catan, manual], (6 - i) * 10080, [-125, 1250, 1250, 0]);
table("ready", "発表待ちの卓", [catan, catan, nimmt, catan], 5, [1000, 900, 800, 700], true);
table("live", "入力中の卓", [nimmt], 10, me ? [null, 400, 900, 1200] : [400, 900, 1200], true);
table("done", "発表済みの卓", [catan, nimmt, manual], 20, [1250, 1250, -125, 0]);
local(sql.join("\n"));
console.log("ローカル D1 にデモ用の3ルーム、31件の履歴、登録ゲーム2件を用意しました。");
