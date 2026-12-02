ALTER TABLE portal_users ADD COLUMN credential TEXT;
--> statement-breakpoint
ALTER TABLE portal_users ADD COLUMN activation TEXT;
--> statement-breakpoint
ALTER TABLE portal_users ADD COLUMN activation_until INTEGER;
--> statement-breakpoint
ALTER TABLE portal_users ADD COLUMN alias TEXT COLLATE NOCASE;
--> statement-breakpoint
CREATE UNIQUE INDEX portal_alias_unique ON portal_users(alias);
--> statement-breakpoint
CREATE UNIQUE INDEX portal_activation_unique ON portal_users(activation);
--> statement-breakpoint
CREATE TABLE portal_sessions (digest TEXT PRIMARY KEY NOT NULL, user_id TEXT NOT NULL, expires INTEGER NOT NULL, credential TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE portal_limits (bucket TEXT PRIMARY KEY NOT NULL, hits INTEGER NOT NULL, expires INTEGER NOT NULL);
