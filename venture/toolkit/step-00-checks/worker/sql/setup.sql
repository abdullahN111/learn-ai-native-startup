-- Step 00 Toolkit Test 4: Neon Postgres setup (Forced RLS + NOBYPASSRLS app role)
-- Run as the Neon project owner in Neon SQL Editor, replacing REPLACE_WITH_STRONG_PASSWORD.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'step00_app') THEN
    CREATE ROLE step00_app LOGIN PASSWORD 'REPLACE_WITH_STRONG_PASSWORD' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS readiness_check_items (
  id SERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  label TEXT NOT NULL
);

ALTER TABLE readiness_check_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE readiness_check_items FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON readiness_check_items;
CREATE POLICY tenant_isolation ON readiness_check_items
  USING (tenant_id = current_setting('app.tenant_id', true));

GRANT USAGE ON SCHEMA public TO step00_app;
GRANT SELECT ON TABLE readiness_check_items TO step00_app;

TRUNCATE TABLE readiness_check_items RESTART IDENTITY;
INSERT INTO readiness_check_items (tenant_id, label) VALUES
  ('demo-shop', 'Synthetic Receipt #1'),
  ('demo-shop', 'Synthetic Receipt #2'),
  ('demo-shop', 'Synthetic Receipt #3'),
  ('other-shop', 'Other Tenant Row (must stay hidden by RLS)');

