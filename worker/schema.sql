-- Referência do banco. O Worker cria estas tabelas sozinho no primeiro uso.
CREATE TABLE IF NOT EXISTS users (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  google_sub  TEXT NOT NULL UNIQUE,   -- identificador estável da conta Google
  email       TEXT,
  name        TEXT,
  picture     TEXT,
  created_at  INTEGER NOT NULL,
  last_login  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS progress (
  user_id         INTEGER NOT NULL,
  profile         TEXT NOT NULL,      -- p1, p2... (perfis dentro da mesma conta)
  data            TEXT NOT NULL,      -- JSON do progresso
  client_updated  INTEGER NOT NULL DEFAULT 0,
  updated_at      INTEGER NOT NULL,
  PRIMARY KEY (user_id, profile),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
