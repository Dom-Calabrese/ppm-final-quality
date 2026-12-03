-- =====================================================================
-- VERIFY: ppm is back to the original consolidated ERD (read-only).
-- Every row should say OK. Works in Supabase SQL Editor or DBeaver.
-- Expected numbers come from the original 01_ppm_schema_ddl.sql:
-- 18 tables, 88 columns, 18 primary keys, 27 foreign keys,
-- 10 unique constraints, 12 check constraints, 48 indexes, 17 identity sequences.
-- =====================================================================
with ppm as (select 'ppm'::regnamespace as ns),
checks(sort, item, expected, actual) as (
  select 1, 'Tables', 18,
         (select count(*) from pg_class, ppm where relnamespace = ns and relkind = 'r')::int
  union all select 2, 'Views (incl. materialized)', 0,
         (select count(*) from pg_class, ppm where relnamespace = ns and relkind in ('v', 'm'))::int
  union all select 3, 'Functions / procedures', 0,
         (select count(*) from pg_proc, ppm where pronamespace = ns)::int
  union all select 4, 'Columns', 88,
         (select count(*) from pg_attribute a join pg_class c on c.oid = a.attrelid, ppm
           where c.relnamespace = ns and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped)::int
  union all select 5, 'Primary keys', 18,
         (select count(*) from pg_constraint, ppm where connamespace = ns and contype = 'p')::int
  union all select 6, 'Foreign keys', 27,
         (select count(*) from pg_constraint, ppm where connamespace = ns and contype = 'f')::int
  union all select 7, 'Unique constraints', 10,
         (select count(*) from pg_constraint, ppm where connamespace = ns and contype = 'u')::int
  union all select 8, 'Check constraints', 12,
         (select count(*) from pg_constraint, ppm where connamespace = ns and contype = 'c')::int
  union all select 9, 'Indexes', 48,
         (select count(*) from pg_class, ppm where relnamespace = ns and relkind = 'i')::int
  union all select 10, 'Sequences (identity columns)', 17,
         (select count(*) from pg_class, ppm where relnamespace = ns and relkind = 'S')::int
  union all select 11, 'anon/authenticated privileges on ppm tables', 0,
         (select count(*) from pg_class c cross join lateral aclexplode(c.relacl) x, ppm
           where c.relnamespace = ns and x.grantee in ('anon'::regrole, 'authenticated'::regrole))::int
  union all select 12, 'anon/authenticated USAGE on schema ppm', 0,
         (has_schema_privilege('anon', 'ppm', 'USAGE')::int
          + has_schema_privilege('authenticated', 'ppm', 'USAGE')::int)
  union all select 13, 'Data API schema setting on authenticator role', 0,
         (select count(*) from pg_roles r cross join lateral unnest(r.rolconfig) s
           where r.rolname = 'authenticator' and s like 'pgrst.db_schemas=%')::int
)
select item, expected, actual,
       case when expected = actual then 'OK' else 'CHECK' end as status
from checks
order by sort;

-- The 18 tables, for the record:
-- select table_name from information_schema.tables
--  where table_schema = 'ppm' order by table_name;
