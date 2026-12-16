CREATE TABLE portal_messages (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 sender TEXT NOT NULL,
 recipient TEXT NOT NULL,
 nonce TEXT NOT NULL,
 content TEXT NOT NULL,
 object_key TEXT,
 filename TEXT,
 mime TEXT,
 bytes INTEGER NOT NULL,
 created INTEGER NOT NULL,
 seen INTEGER NOT NULL DEFAULT 0,
 UNIQUE(sender,nonce),
 CHECK(sender <> recipient)
);
--> statement-breakpoint
CREATE INDEX messages_pair ON portal_messages(sender,recipient,id);
--> statement-breakpoint
CREATE INDEX messages_unread ON portal_messages(recipient,seen,sender);
