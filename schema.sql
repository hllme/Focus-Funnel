-- Focus Funnel schema. Runs against the `focus_funnel` schema (search_path is set
-- by the server on connect). Idempotent: safe to run on every startup.

CREATE TABLE IF NOT EXISTS tasks (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  text       TEXT        NOT NULL CHECK (length(trim(text)) > 0),
  chosen     BOOLEAN     NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- At most one task can be the chosen "one thing" at any time. The funnel,
-- enforced by the database itself.
CREATE UNIQUE INDEX IF NOT EXISTS one_chosen_task
  ON tasks (chosen) WHERE chosen = true;

-- Simple key/value store for app-wide settings (e.g. timer duration).
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT  PRIMARY KEY,
  value JSONB NOT NULL
);

INSERT INTO settings (key, value)
VALUES ('durationMin', '25'::jsonb)
ON CONFLICT (key) DO NOTHING;
