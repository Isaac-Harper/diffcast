ALTER TABLE login_tokens
	ADD COLUMN IF NOT EXISTS code_hash text,
	ADD COLUMN IF NOT EXISTS code_attempts smallint NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS login_tokens_listener_active
	ON login_tokens (listener_id, created_at DESC)
	WHERE used_at IS NULL;

CREATE TABLE IF NOT EXISTS passkeys (
	id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
	listener_id int NOT NULL REFERENCES listeners (id) ON DELETE CASCADE,
	credential_id text NOT NULL UNIQUE,
	public_key text NOT NULL,
	counter bigint NOT NULL DEFAULT 0,
	transports text[] NOT NULL DEFAULT '{}',
	device_type text NOT NULL DEFAULT 'singleDevice',
	backed_up boolean NOT NULL DEFAULT false,
	label text NOT NULL DEFAULT 'Passkey',
	created_at timestamptz NOT NULL DEFAULT now(),
	last_used_at timestamptz
);

CREATE INDEX IF NOT EXISTS passkeys_listener ON passkeys (listener_id);

CREATE TABLE IF NOT EXISTS passkey_challenges (
	id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
	challenge text NOT NULL UNIQUE,
	kind text NOT NULL CHECK (kind IN ('register', 'authenticate')),
	listener_id int REFERENCES listeners (id) ON DELETE CASCADE,
	expires_at timestamptz NOT NULL,
	used_at timestamptz
);

CREATE INDEX IF NOT EXISTS passkey_challenges_expires ON passkey_challenges (expires_at);
