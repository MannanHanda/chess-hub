-- Better Auth's own tables. The columns are the ones its version 1.7 asks for.
CREATE TABLE auth_users (
  "id" TEXT NOT NULL PRIMARY KEY, "name" TEXT NOT NULL, "email" TEXT NOT NULL UNIQUE, "emailVerified" INTEGER NOT NULL,
  "image" TEXT, "createdAt" DATE NOT NULL, "updatedAt" DATE NOT NULL
);
CREATE TABLE auth_sessions (
  "id" TEXT NOT NULL PRIMARY KEY, "expiresAt" DATE NOT NULL, "token" TEXT NOT NULL UNIQUE, "createdAt" DATE NOT NULL, "updatedAt" DATE NOT NULL,
  "ipAddress" TEXT, "userAgent" TEXT, "userId" TEXT NOT NULL REFERENCES auth_users ("id") ON DELETE CASCADE
);
CREATE INDEX auth_sessions_by_user ON auth_sessions ("userId");
CREATE TABLE auth_accounts (
  "id" TEXT NOT NULL PRIMARY KEY, "accountId" TEXT NOT NULL, "providerId" TEXT NOT NULL, "userId" TEXT NOT NULL REFERENCES auth_users ("id") ON DELETE CASCADE,
  "accessToken" TEXT, "refreshToken" TEXT, "idToken" TEXT, "accessTokenExpiresAt" DATE, "refreshTokenExpiresAt" DATE, "scope" TEXT, "password" TEXT,
  "createdAt" DATE NOT NULL, "updatedAt" DATE NOT NULL
);
CREATE INDEX auth_accounts_by_user ON auth_accounts ("userId");
CREATE TABLE auth_verifications (
  "id" TEXT NOT NULL PRIMARY KEY, "identifier" TEXT NOT NULL, "value" TEXT NOT NULL, "expiresAt" DATE NOT NULL, "createdAt" DATE NOT NULL, "updatedAt" DATE NOT NULL
);
CREATE INDEX auth_verifications_by_name ON auth_verifications ("identifier");

-- Joins one of our users to their sign-in. Empty for the local user until the owner signs in.
ALTER TABLE users ADD COLUMN auth_id TEXT;
CREATE UNIQUE INDEX users_by_auth_id ON users (auth_id);

-- SQLite gives a deleted user's number to the next new user, and anything still holding the
-- old number would then point at a stranger. AUTOINCREMENT remembers and never goes back.
CREATE TABLE user_numbers (id INTEGER PRIMARY KEY AUTOINCREMENT);
INSERT INTO user_numbers (id) SELECT MAX(id) FROM users HAVING MAX(id) IS NOT NULL;

-- One row per person per day they opened the app: enough to see who comes back, and no more.
CREATE TABLE visits (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day     TEXT NOT NULL,
  PRIMARY KEY (user_id, day)
) WITHOUT ROWID;

-- What people ask. Wiped after 90 days, and the privacy page says so.
ALTER TABLE ai_usage ADD COLUMN question TEXT;

CREATE TABLE errors (
  id         INTEGER PRIMARY KEY,
  place      TEXT NOT NULL,   -- such as "GET /api/games/:id". Never the full address or a person
  message    TEXT NOT NULL,
  stack      TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX errors_by_time ON errors (created_at);
