CREATE TABLE IF NOT EXISTS product_feedback (
	id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
	listener_id int REFERENCES listeners (id) ON DELETE SET NULL,
	source text NOT NULL CHECK (source IN ('web', 'agent')),
	kind text NOT NULL CHECK (kind IN ('bug', 'idea', 'other')),
	message text NOT NULL CHECK (length(message) BETWEEN 1 AND 2000),
	page text CHECK (page IS NULL OR (page LIKE '/%' AND length(page) <= 200)),
	created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS product_feedback_created ON product_feedback (created_at DESC);
