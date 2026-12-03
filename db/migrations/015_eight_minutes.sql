ALTER TABLE listeners
	ALTER COLUMN minutes SET DEFAULT 8;

UPDATE listeners SET minutes = 8 WHERE minutes = 10;
