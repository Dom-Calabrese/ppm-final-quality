-- =====================================================================
-- PPM Final Inspection & Packing MVP â€” database setup
-- Paste into Supabase â†’ SQL Editor â†’ Run.   Safe to run more than once.
--
-- This script does NOT create, alter or drop any ppm table, and contains
-- no DELETE / TRUNCATE / DROP. It only:
--   PART 1  inserts approved test data (employees, defect codes, units)
--   PART 2  creates 3 read-only views (derived status / progress)
--   PART 3  creates 2 functions that enforce the business rules and save
--   PART 4  grants the app's public key READ access + permission to call
--           the 2 functions (no direct insert/update/delete on tables)
-- =====================================================================


-- ---------------------------------------------------------------------
-- PART 1 â€” Test data (approved in Step 2)
-- "on conflict do nothing" = skip any row that already exists.
-- ---------------------------------------------------------------------
insert into ppm.employee (employee_id, employee_name, role) values
  (4401, 'Maria Lopez', 'Inspector'),
  (4402, 'James Chen',  'Inspector'),
  (4403, 'Priya Patel', 'Packer'),
  (4404, 'Robert Kim',  'Supervisor')
on conflict (employee_id) do nothing;

insert into ppm.defect_code (defect_code, description, category, severity) values
  ('LOAD-FAIL', 'Failed clamp load/stability test',     'Functional',  'Critical'),
  ('DIM-OOT',   'Dimension out of tolerance',           'Dimensional', 'Major'),
  ('TORQ-LOW',  'Nut torque below specification',       'Assembly',    'Major'),
  ('INS-MISS',  'Rubber insert missing or misaligned',  'Assembly',    'Major'),
  ('SURF-SCR',  'Surface scratch or finish defect',     'Cosmetic',    'Minor')
on conflict (defect_code) do nothing;

-- One barcode per planned unit: PPM-<order>-001 ... (28 units in total)
insert into ppm.production_item (production_order_id, barcode)
select po.production_order_id,
       'PPM-' || po.production_order_id || '-' || lpad(g::text, 3, '0')
from ppm.production_order po
cross join lateral generate_series(1, po.quantity_planned) as g
on conflict (barcode) do nothing;


-- ---------------------------------------------------------------------
-- PART 2 â€” Read-only views (they calculate; they store nothing)
-- security_invoker = the view runs with the reader's own permissions.
-- ---------------------------------------------------------------------

-- Which routing step is the FINAL INSPECTION (last step that requires
-- inspection = OP-90) and which is PACKING (OP-100) for each routing.
create or replace view ppm.v_routing_key_steps with (security_invoker = true) as
select r.routing_id,
       (select rs.routing_step_id from ppm.routing_step rs
         where rs.routing_id = r.routing_id and rs.requires_inspection
         order by rs.sequence_no desc limit 1)                 as final_inspection_step_id,
       (select rs.routing_step_id from ppm.routing_step rs
         where rs.routing_id = r.routing_id and rs.operation_id = 100
         order by rs.sequence_no desc limit 1)                 as pack_step_id
from ppm.routing r;

-- Status of every production unit (derived from inspection + packing activity)
create or replace view ppm.v_unit_status with (security_invoker = true) as
select pi.production_item_id,
       pi.barcode,
       pi.production_order_id,
       fi.inspection_id,
       fi.result,
       fi.inspection_time,
       fi.inspector_id,
       fe.employee_name                                         as inspector_name,
       (select string_agg(d.defect_code, ', ' order by d.defect_code)
          from ppm.inspection_defect d
         where d.inspection_id = fi.inspection_id)              as defect_codes,
       pk.activity_id                                           as pack_activity_id,
       pk.end_time                                              as packed_time,
       pe.employee_name                                         as packer_name,
       case when pk.activity_id is not null then 'Packed'
            when fi.result = 'Pass'         then 'Passed'
            when fi.result = 'Fail'         then 'Failed'
            else 'Not inspected' end                            as unit_status
from ppm.production_item pi
join ppm.production_order po      on po.production_order_id = pi.production_order_id
join ppm.v_routing_key_steps ks   on ks.routing_id = po.routing_id
left join lateral (
       select i.*
         from ppm.operation_activity a
         join ppm.inspection i on i.activity_id = a.activity_id
        where a.production_item_id = pi.production_item_id
          and a.routing_step_id   = ks.final_inspection_step_id
        order by i.inspection_time desc, i.inspection_id desc
        limit 1) fi on true
left join ppm.employee fe on fe.employee_id = fi.inspector_id
left join lateral (
       select a.*
         from ppm.operation_activity a
        where a.production_item_id = pi.production_item_id
          and a.routing_step_id   = ks.pack_step_id
          and a.activity_status   = 'Completed'
        order by a.activity_id desc
        limit 1) pk on true
left join ppm.employee pe on pe.employee_id = pk.employee_id;

-- One row per production order with item, customer and progress counts
create or replace view ppm.v_order_summary with (security_invoker = true) as
select po.production_order_id,
       po.routing_id,
       po.quantity_planned,
       po.release_date,
       po.order_status,
       r.revision_no,
       r.routing_status,
       it.item_code,
       it.item_name,
       ks.final_inspection_step_id,
       fop.operation_name                                   as final_inspection_op,
       fop.description                                      as final_inspection_desc,
       ks.pack_step_id,
       so.sales_orders,
       so.customers,
       coalesce(u.units_registered, 0)::int                 as units_registered,
       coalesce(u.units_not_inspected, 0)::int              as units_not_inspected,
       coalesce(u.units_passed, 0)::int                     as units_passed,
       coalesce(u.units_failed, 0)::int                     as units_failed,
       coalesce(u.units_packed, 0)::int                     as units_packed,
       (po.quantity_planned - coalesce(u.units_packed, 0))::int as remaining_to_pack
from ppm.production_order po
join ppm.routing r              on r.routing_id = po.routing_id
join ppm.item it                on it.item_id = r.item_id
left join ppm.v_routing_key_steps ks on ks.routing_id = po.routing_id
left join ppm.routing_step frs  on frs.routing_step_id = ks.final_inspection_step_id
left join ppm.operation fop     on fop.operation_id = frs.operation_id
left join lateral (
       select string_agg(distinct s.sales_order_id::text, ', ') as sales_orders,
              string_agg(distinct s.customer_name, ', ')         as customers
         from ppm.production_allocation pa
         join ppm.sales_order_line sl on sl.sales_order_line_id = pa.sales_order_line_id
         join ppm.sales_order s       on s.sales_order_id = sl.sales_order_id
        where pa.production_order_id = po.production_order_id) so on true
left join lateral (
       select count(*)                                                as units_registered,
              count(*) filter (where vs.unit_status = 'Not inspected')  as units_not_inspected,
              count(*) filter (where vs.unit_status in ('Passed','Packed')) as units_passed,
              count(*) filter (where vs.unit_status = 'Failed')         as units_failed,
              count(*) filter (where vs.unit_status = 'Packed')         as units_packed
         from ppm.v_unit_status vs
        where vs.production_order_id = po.production_order_id) u on true;


-- ---------------------------------------------------------------------
-- PART 3 â€” Business-rule functions (the ONLY way the app can write)
-- Each one checks every rule, then saves everything in one transaction.
-- If any rule fails, nothing is saved and a plain-English message is
-- returned to the app.
-- ---------------------------------------------------------------------

create or replace function ppm.record_final_inspection(
    p_barcode             text,
    p_inspector_id        integer,
    p_result              text,
    p_defect_codes        text[]  default '{}',
    p_production_order_id integer default null)
returns json
language plpgsql
security definer
set search_path = ppm, pg_temp
as $$
declare
  v_barcode       text := upper(btrim(coalesce(p_barcode, '')));
  v_result        text := initcap(btrim(coalesce(p_result, '')));
  v_codes         text[];
  v_unknown       text;
  v_item          ppm.production_item%rowtype;
  v_po            ppm.production_order%rowtype;
  v_rt            ppm.routing%rowtype;
  v_emp           ppm.employee%rowtype;
  v_step          integer;
  v_prev          record;
  v_activity_id   integer;
  v_inspection_id integer;
  v_now           timestamptz := now();
begin
  -- Input validation
  if v_barcode = '' then
    raise exception 'Unit barcode is required.';
  end if;
  if v_result not in ('Pass', 'Fail') then                      -- BR4
    raise exception 'Result must be Pass or Fail.';
  end if;

  select coalesce(array_agg(distinct upper(btrim(c))), '{}')
    into v_codes
    from unnest(coalesce(p_defect_codes, '{}'::text[])) as c
   where btrim(c) <> '';

  if v_result = 'Fail' and cardinality(v_codes) = 0 then        -- BR5
    raise exception 'A failed inspection must list at least one defect code.';
  end if;
  if v_result = 'Pass' and cardinality(v_codes) > 0 then        -- BR5
    raise exception 'A passed inspection cannot have defect codes. Clear the defects or choose Fail.';
  end if;
  select string_agg(c, ', ') into v_unknown
    from unnest(v_codes) as c
   where not exists (select 1 from defect_code d where d.defect_code = c);
  if v_unknown is not null then
    raise exception 'Unknown defect code(s): %.', v_unknown;
  end if;

  -- The unit (locked so two people cannot save it at the same moment)
  select * into v_item from production_item where upper(barcode) = v_barcode for update;
  if not found then
    raise exception 'No production unit found with barcode %.', v_barcode;
  end if;
  if p_production_order_id is not null and v_item.production_order_id <> p_production_order_id then
    raise exception 'Unit % belongs to production order %, not order %.',
      v_item.barcode, v_item.production_order_id, p_production_order_id;
  end if;

  select * into v_po from production_order where production_order_id = v_item.production_order_id;
  select * into v_rt from routing where routing_id = v_po.routing_id;
  if v_rt.routing_status <> 'Released'                           -- BR1
     or (v_rt.obsolete_date is not null and v_rt.obsolete_date <= current_date) then
    raise exception 'Routing rev % for order % is not released (status: %). Its units cannot be inspected.',
      v_rt.revision_no, v_po.production_order_id, v_rt.routing_status;
  end if;

  select final_inspection_step_id into v_step                   -- BR2
    from v_routing_key_steps where routing_id = v_rt.routing_id;
  if v_step is null then
    raise exception 'Routing rev % has no inspection step, so final inspection cannot be recorded.', v_rt.revision_no;
  end if;

  select * into v_emp from employee where employee_id = p_inspector_id;
  if not found then
    raise exception 'Select an inspector from the list.';
  end if;
  if v_emp.role <> 'Inspector' then                              -- BR3
    raise exception '% (role: %) is not an Inspector. Only inspectors can record a final inspection.',
      v_emp.employee_name, v_emp.role;
  end if;

  -- BR6: only one final inspection per unit; a Fail puts the unit on hold
  select i.result, i.inspection_time into v_prev
    from operation_activity a
    join inspection i on i.activity_id = a.activity_id
   where a.production_item_id = v_item.production_item_id
     and a.routing_step_id   = v_step
   order by i.inspection_time desc
   limit 1;
  if found then
    if v_prev.result = 'Pass' then
      raise exception 'Unit % already passed final inspection on %. It cannot be inspected again.',
        v_item.barcode, to_char(v_prev.inspection_time at time zone 'America/Los_Angeles', 'Mon DD, YYYY HH12:MI AM');
    else
      raise exception 'Unit % failed final inspection on % and is on hold. Re-inspection needs a supervisor''s rework authorization.',
        v_item.barcode, to_char(v_prev.inspection_time at time zone 'America/Los_Angeles', 'Mon DD, YYYY HH12:MI AM');
    end if;
  end if;
  if exists (select 1 from operation_activity
              where production_item_id = v_item.production_item_id and routing_step_id = v_step) then
    raise exception 'Unit % already has activity recorded at the final inspection step.', v_item.barcode;
  end if;

  -- Save: activity (OP-90 performed) -> inspection -> defects       BR9: server time
  insert into operation_activity
         (production_item_id, routing_step_id, employee_id, attempt_no, start_time, end_time, activity_status)
  values (v_item.production_item_id, v_step, v_emp.employee_id, 1, v_now, v_now, 'Completed')
  returning activity_id into v_activity_id;

  insert into inspection (activity_id, inspector_id, inspection_time, result)
  values (v_activity_id, v_emp.employee_id, v_now, v_result)
  returning inspection_id into v_inspection_id;

  insert into inspection_defect (inspection_id, defect_code)
  select v_inspection_id, c from unnest(v_codes) as c;

  return json_build_object(
    'inspection_id',       v_inspection_id,
    'activity_id',         v_activity_id,
    'barcode',             v_item.barcode,
    'production_order_id', v_item.production_order_id,
    'result',              v_result,
    'defect_codes',        v_codes,
    'inspector_name',      v_emp.employee_name,
    'inspection_time',     v_now);
end;
$$;


create or replace function ppm.pack_unit(
    p_barcode             text,
    p_packer_id           integer,
    p_production_order_id integer default null)
returns json
language plpgsql
security definer
set search_path = ppm, pg_temp
as $$
declare
  v_barcode     text := upper(btrim(coalesce(p_barcode, '')));
  v_item        ppm.production_item%rowtype;
  v_po          ppm.production_order%rowtype;
  v_rt          ppm.routing%rowtype;
  v_emp         ppm.employee%rowtype;
  v_fi_step     integer;
  v_pack_step   integer;
  v_last        text;
  v_activity_id integer;
  v_packed      integer;
  v_completed   boolean := false;
  v_now         timestamptz := now();
begin
  if v_barcode = '' then
    raise exception 'Unit barcode is required.';
  end if;

  select * into v_item from production_item where upper(barcode) = v_barcode for update;
  if not found then
    raise exception 'No production unit found with barcode %.', v_barcode;
  end if;
  if p_production_order_id is not null and v_item.production_order_id <> p_production_order_id then
    raise exception 'Unit % belongs to production order %, not order %.',
      v_item.barcode, v_item.production_order_id, p_production_order_id;
  end if;

  select * into v_po from production_order where production_order_id = v_item.production_order_id for update;
  select * into v_rt from routing where routing_id = v_po.routing_id;
  if v_rt.routing_status <> 'Released'                           -- BR1
     or (v_rt.obsolete_date is not null and v_rt.obsolete_date <= current_date) then
    raise exception 'Routing rev % for order % is not released (status: %). Its units cannot be packed.',
      v_rt.revision_no, v_po.production_order_id, v_rt.routing_status;
  end if;

  select final_inspection_step_id, pack_step_id into v_fi_step, v_pack_step
    from v_routing_key_steps where routing_id = v_rt.routing_id;
  if v_pack_step is null then
    raise exception 'Routing rev % has no packaging step (OP-100), so units cannot be packed.', v_rt.revision_no;
  end if;

  select * into v_emp from employee where employee_id = p_packer_id;
  if not found then
    raise exception 'Select a packer from the list.';
  end if;
  if v_emp.role <> 'Packer' then                                 -- BR3
    raise exception '% (role: %) is not a Packer. Only packers can pack units.', v_emp.employee_name, v_emp.role;
  end if;

  -- BR7: must have PASSED final inspection, and not already be packed
  select i.result into v_last
    from operation_activity a
    join inspection i on i.activity_id = a.activity_id
   where a.production_item_id = v_item.production_item_id
     and a.routing_step_id   = v_fi_step
   order by i.inspection_time desc, i.inspection_id desc
   limit 1;
  if v_last is null then
    raise exception 'Unit % has not had a final inspection yet. Only units that passed final inspection can be packed.', v_item.barcode;
  elsif v_last <> 'Pass' then
    raise exception 'Unit % failed final inspection and cannot be packed.', v_item.barcode;
  end if;
  if exists (select 1 from operation_activity
              where production_item_id = v_item.production_item_id and routing_step_id = v_pack_step) then
    raise exception 'Unit % is already packed.', v_item.barcode;
  end if;

  insert into operation_activity
         (production_item_id, routing_step_id, employee_id, attempt_no, start_time, end_time, activity_status)
  values (v_item.production_item_id, v_pack_step, v_emp.employee_id, 1, v_now, v_now, 'Completed')
  returning activity_id into v_activity_id;

  -- BR8: all planned units packed -> order Completed
  select count(*) into v_packed
    from operation_activity a
    join production_item pi on pi.production_item_id = a.production_item_id
   where pi.production_order_id = v_po.production_order_id
     and a.routing_step_id = v_pack_step
     and a.activity_status = 'Completed';
  if v_packed >= v_po.quantity_planned and v_po.order_status <> 'Completed' then
    update production_order set order_status = 'Completed'
     where production_order_id = v_po.production_order_id;
    v_completed := true;
  end if;

  return json_build_object(
    'activity_id',         v_activity_id,
    'barcode',             v_item.barcode,
    'production_order_id', v_po.production_order_id,
    'packer_name',         v_emp.employee_name,
    'packed_time',         v_now,
    'units_packed',        v_packed,
    'quantity_planned',    v_po.quantity_planned,
    'order_completed',     v_completed);
end;
$$;


-- ---------------------------------------------------------------------
-- PART 4 â€” Permissions for the app's public (anon) key
-- READ the ppm tables/views, and CALL the 2 functions. Nothing else:
-- no insert, update or delete on any table from the browser.
-- ---------------------------------------------------------------------
grant usage on schema ppm to anon, authenticated;
grant select on all tables in schema ppm to anon, authenticated;   -- includes the views

revoke all on function ppm.record_final_inspection(text, integer, text, text[], integer) from public;
revoke all on function ppm.pack_unit(text, integer, integer) from public;
grant execute on function ppm.record_final_inspection(text, integer, text, text[], integer) to anon, authenticated;
grant execute on function ppm.pack_unit(text, integer, integer) to anon, authenticated;

-- Your read-only DBeaver/instructor login can read the new views too
grant select on ppm.v_routing_key_steps, ppm.v_unit_status, ppm.v_order_summary to ppm_instructor;

-- Tell Supabase's Data API to pick up the new views and functions
notify pgrst, 'reload schema';

-- Quick check (should show 4, 5, 28)
select (select count(*) from ppm.employee)        as employees,
       (select count(*) from ppm.defect_code)     as defect_codes,
       (select count(*) from ppm.production_item) as production_units;

