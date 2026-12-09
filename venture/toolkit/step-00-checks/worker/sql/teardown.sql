-- Step 00 Toolkit Test 4: Teardown
-- Run in Neon SQL Editor (or delete the temporary Neon project/branch entirely).

DROP TABLE IF EXISTS readiness_check_items;
REVOKE USAGE ON SCHEMA public FROM step00_app;
DROP ROLE IF EXISTS step00_app;
