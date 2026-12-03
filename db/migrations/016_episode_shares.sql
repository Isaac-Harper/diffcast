CREATE TABLE episode_shares (
	id text PRIMARY KEY CHECK (id ~ '^[A-Za-z0-9_-]{22}$'),
	episode_id int NOT NULL REFERENCES episodes (id) ON DELETE CASCADE,
	created_at timestamptz NOT NULL DEFAULT now(),
	revoked_at timestamptz
);

CREATE UNIQUE INDEX episode_shares_live ON episode_shares (episode_id) WHERE revoked_at IS NULL;

ALTER TABLE signups
	ADD COLUMN signup_ref text CHECK (signup_ref ~ '^[a-z0-9-]{1,40}$');

ALTER TABLE listeners
	ADD COLUMN signup_ref text CHECK (signup_ref ~ '^[a-z0-9-]{1,40}$');
