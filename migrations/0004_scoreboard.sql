-- 進行中の対戦はルーム単位で更新する。期限は最終操作から24時間。
CREATE TABLE score_rooms (
  id TEXT PRIMARY KEY,
  version INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  state TEXT NOT NULL
);
CREATE INDEX score_rooms_expiry ON score_rooms(expires_at);

-- ルーム削除や棚の変更に影響されない、終了時点のスナップショット。
CREATE TABLE score_matches (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL,
  round INTEGER NOT NULL,
  game_id TEXT,
  ended_at INTEGER NOT NULL,
  state TEXT NOT NULL,
  UNIQUE(room_id, round)
);
CREATE INDEX score_matches_date ON score_matches(ended_at DESC);
CREATE INDEX score_matches_game ON score_matches(game_id, ended_at DESC);

-- 公開と保存を同一の書き込みで行う。保存に失敗した場合、公開もロールバックする。
CREATE TRIGGER score_publish AFTER UPDATE ON score_rooms
WHEN json_extract(NEW.state, '$.endedAt') IS NOT NULL AND json_extract(OLD.state, '$.endedAt') IS NULL
BEGIN
  INSERT INTO score_matches(id, room_id, round, game_id, ended_at, state)
  VALUES(json_extract(NEW.state, '$.matchId'), NEW.id, json_extract(NEW.state, '$.round'),
         json_extract(NEW.state, '$.gameId'), json_extract(NEW.state, '$.endedAt'), NEW.state);
END;
