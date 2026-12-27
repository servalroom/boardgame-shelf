-- Migration number: 0006 	 2026-12-27T15:01:12.312Z
CREATE TABLE game_play_experiences (
  game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (game_id, user_id)
);
CREATE INDEX idx_game_play_experiences_user ON game_play_experiences(user_id, game_id);
