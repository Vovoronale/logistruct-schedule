-- Окремі облікові записи для редагування графіка (наприклад, виконавця).
-- Пароль зберігається лише як PBKDF2-хеш; задається командою
-- node scripts/site.mjs set-password <сайт> <логін>.
CREATE TABLE editors (
  login TEXT PRIMARY KEY COLLATE NOCASE CHECK (length(login) BETWEEN 1 AND 40),
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
