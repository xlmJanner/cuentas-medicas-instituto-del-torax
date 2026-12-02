CREATE TABLE portal_users (
  id text PRIMARY KEY NOT NULL,
  username text COLLATE NOCASE NOT NULL UNIQUE,
  email text COLLATE NOCASE NOT NULL UNIQUE,
  subject text UNIQUE,
  name text NOT NULL,
  level integer NOT NULL CHECK (level BETWEEN 1 AND 5),
  active integer NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  version integer NOT NULL DEFAULT 1,
  CHECK (id <> 'admin' OR (username = 'admin' AND level = 1 AND active = 1))
);
