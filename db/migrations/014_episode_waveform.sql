ALTER TABLE episodes
	ADD COLUMN IF NOT EXISTS waveform jsonb;
