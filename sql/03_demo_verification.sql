-- =====================================================================
-- DBeaver verification queries for the demo (READ-ONLY: SELECT only)
-- Run each query by clicking inside it and pressing Ctrl+Enter.
--
-- Demo plan:  order 4203  ·  PPM-4203-001 = Pass then Pack
--                            PPM-4203-002 = blocked attempts (nothing saved)
-- Run Q1–Q3 BEFORE the transaction, then again AFTER, and compare.
-- =====================================================================


-- Q1. Units on order 4203: status, inspection and packing (derived view)
select barcode,
       unit_status,
       result,
       inspector_name,
       to_char(inspection_time at time zone 'America/Los_Angeles', 'Mon DD HH12:MI AM') as inspected_pacific,
       defect_codes,
       packer_name,
       to_char(packed_time at time zone 'America/Los_Angeles', 'Mon DD HH12:MI AM')     as packed_pacific
from ppm.v_unit_status
where production_order_id = 4203
order by barcode;


-- Q2. The raw rows the app wrote: newest operation_activity rows, with the
--     routing step (OP-90 test / OP-100 packaging) and any inspection result
select a.activity_id,
       pi.barcode,
       o.operation_name,
       o.description                    as routing_step,
       e.employee_name                  as performed_by,
       a.attempt_no,
       a.activity_status,
       to_char(a.start_time at time zone 'America/Los_Angeles', 'Mon DD HH12:MI:SS AM') as time_pacific,
       i.inspection_id,
       i.result
from ppm.operation_activity a
join ppm.production_item pi on pi.production_item_id = a.production_item_id
join ppm.routing_step rs    on rs.routing_step_id   = a.routing_step_id
join ppm.operation o        on o.operation_id       = rs.operation_id
join ppm.employee e         on e.employee_id        = a.employee_id
left join ppm.inspection i  on i.activity_id        = a.activity_id
order by a.activity_id desc
limit 10;


-- Q3. Row counts — run before and after; a BLOCKED attempt must not change them
select (select count(*) from ppm.operation_activity) as operation_activity_rows,
       (select count(*) from ppm.inspection)         as inspection_rows,
       (select count(*) from ppm.inspection_defect)  as inspection_defect_rows,
       (select order_status from ppm.production_order where production_order_id = 4203) as order_4203_status;


-- Q4. Defects recorded on failed inspections
select i.inspection_id,
       pi.barcode,
       d.defect_code,
       dc.description,
       dc.severity,
       emp.employee_name as inspector
from ppm.inspection_defect d
join ppm.inspection i        on i.inspection_id       = d.inspection_id
join ppm.operation_activity a on a.activity_id        = i.activity_id
join ppm.production_item pi  on pi.production_item_id = a.production_item_id
join ppm.defect_code dc      on dc.defect_code        = d.defect_code
join ppm.employee emp        on emp.employee_id       = i.inspector_id
order by i.inspection_id;


-- Q5. Order progress (same numbers the app shows on Screen 1)
select production_order_id, item_code, revision_no, customers, quantity_planned,
       units_passed, units_failed, units_packed, remaining_to_pack, order_status
from ppm.v_order_summary
order by production_order_id;
