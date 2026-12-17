CREATE TABLE sessions (hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, email TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE login_requests (state_hash TEXT PRIMARY KEY, nonce TEXT NOT NULL, verifier TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE spaces (id TEXT PRIMARY KEY, owner TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('family','news')), title TEXT NOT NULL, created TEXT NOT NULL);
CREATE INDEX spaces_owner ON spaces(owner);
CREATE TABLE revisions (space_id TEXT NOT NULL REFERENCES spaces(id), rev INTEGER NOT NULL, data TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, created TEXT NOT NULL, PRIMARY KEY (space_id, rev));
CREATE TABLE tokens (id TEXT PRIMARY KEY, hash TEXT NOT NULL UNIQUE, space_id TEXT NOT NULL REFERENCES spaces(id), label TEXT NOT NULL, permission TEXT NOT NULL CHECK(permission IN ('read','edit')), expires INTEGER NOT NULL, revoked INTEGER NOT NULL DEFAULT 0, created TEXT NOT NULL);
CREATE INDEX token_space ON tokens(space_id);
CREATE TABLE publication (space_id TEXT PRIMARY KEY REFERENCES spaces(id), rev INTEGER NOT NULL, title TEXT NOT NULL, data TEXT NOT NULL, published TEXT NOT NULL);
