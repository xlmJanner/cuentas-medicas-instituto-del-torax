CREATE TABLE portal_group_members(user_id TEXT PRIMARY KEY, since_id INTEGER NOT NULL, through_id INTEGER NOT NULL DEFAULT 0, muted INTEGER NOT NULL DEFAULT 0);
--> statement-breakpoint
CREATE INDEX messages_group ON portal_messages(recipient,id);
--> statement-breakpoint
CREATE TABLE portal_presence(session TEXT PRIMARY KEY, user_id TEXT NOT NULL, ping INTEGER NOT NULL, activity INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX presence_user ON portal_presence(user_id,ping);
--> statement-breakpoint
CREATE TABLE portal_push_keys(id INTEGER PRIMARY KEY,pub TEXT NOT NULL,iv TEXT NOT NULL,cipher TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE portal_chat_push(endpoint TEXT PRIMARY KEY, owner TEXT NOT NULL, session TEXT NOT NULL);
