ALTER TABLE listeners
	ADD COLUMN IF NOT EXISTS ended_email_sent_at timestamptz;

CREATE TABLE IF NOT EXISTS rate_limits (
	key text PRIMARY KEY,
	count int NOT NULL,
	reset_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS rate_limits_reset ON rate_limits (reset_at);
