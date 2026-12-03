-- =====================================================================
-- CLEANUP: remove ONLY the database objects this project added to ppm,
-- so the ppm schema is exactly the original consolidated ERD again.
--
-- Run once in Supabase → SQL Editor, AFTER the /api version of the app is
-- live (it no longer uses any of these objects).
--
-- What it does NOT touch: no table, column, key, constraint, index or data
-- row. There is no DROP TABLE, no TRUNCATE, no DELETE, and no CASCADE —
-- if anything unexpected depended on these objects, the script would stop
-- with an error instead of removing it.
-- =====================================================================

begin;

-- 1. The two business-rule functions (the app now runs these rules on the server)
drop function if exists ppm.record_final_inspection(text, integer, text, text[], integer);
drop function if exists ppm.pack_unit(text, integer, integer);

-- 2. The three read-only views (their queries now live in the server code).
--    Order matters: each view is dropped before the views it is built on.
drop view if exists ppm.v_order_summary;
drop view if exists ppm.v_unit_status;
drop view if exists ppm.v_routing_key_steps;

-- 3. The permissions given to Supabase's public API roles
revoke all privileges on all tables in schema ppm from anon, authenticated;
revoke usage on schema ppm from anon, authenticated;

-- 4. The Data API schema setting added by the old fallback script.
--    Before this project the authenticator role had no pgrst.db_schemas
--    setting, so "reset" restores it exactly.
alter role authenticator reset pgrst.db_schemas;

commit;

-- 5. Tell Supabase's Data API to reload its settings and schema list
notify pgrst, 'reload config';
notify pgrst, 'reload schema';
