-- =====================================================================
-- DBeaver verification queries for the demo (READ-ONLY: SELECT only)
-- Uses only the original ppm tables (no views needed).
-- Run each query by clicking inside it and pressing Ctrl+Enter.
--
-- Demo plan:  order 4203  ·  PPM-4203-001 = Pass then Pack
--                            PPM-4203-002 = blocked attempts (nothing saved)
-- Run Q1–Q3 BEFORE the transaction, then again AFTER, and compare.
-- =====================================================================


-- Q1. Units on order 4203: final inspection (OP-90) and packing (OP-100) per unit
select pi.barcode,
       case when pk.activity_id is not null then 'Packed'
            when fi.result = 'Pass' then 'Passed'
            when fi.result = 'Fail' then 'Failed'
            else 'Not inspected' end                                                 as unit_status,
       fi.result,
       fi.inspector,
       to_char(fi.inspection_time at time zone 'America/Los_Angeles', 'Mon DD HH12:MI AM') as inspected_pacific,
       pk.packer,
       to_char(pk.end_time at time zone 'America/Los_Angeles', 'Mon DD HH12:MI AM')        as packed_pacific
from ppm.production_item pi
left join lateral (
       select i.result, i.inspection_time, e.employee_name as inspector
         from ppm.operation_activity a
         join ppm.routing_step rs on rs.routing_step_id = a.routing_step_id
         join ppm.inspection i    on i.activity_id = a.activity_id
         join ppm.employee e      on e.employee_id = i.inspector_id
        where a.production_item_id = pi.production_item_id and rs.operation_id = 90
        order by i.inspection_time desc limit 1) fi on true
left join lateral (
       select a.activity_id, a.end_time, e.employee_name as packer
         from ppm.operation_activity a
         join ppm.routing_step rs on rs.routing_step_id = a.routing_step_id
         join ppm.employee e      on e.employee_id = a.employee_id
        where a.production_item_id = pi.production_item_id and rs.operation_id = 100
        order by a.activity_id desc limit 1) pk on true
where pi.production_order_id = 4203
order by pi.barcode;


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
join ppm.inspection i         on i.inspection_id       = d.inspection_id
join ppm.operation_activity a on a.activity_id         = i.activity_id
join ppm.production_item pi   on pi.production_item_id = a.production_item_id
join ppm.defect_code dc       on dc.defect_code        = d.defect_code
join ppm.employee emp         on emp.employee_id       = i.inspector_id
order by i.inspection_id;


-- Q5. Order progress (same numbers the app shows on Screen 1)
select po.production_order_id,
       it.item_code,
       r.revision_no,
       po.quantity_planned,
       count(distinct a90.production_item_id) filter (where i.result = 'Pass') as units_passed,
       count(distinct a90.production_item_id) filter (where i.result = 'Fail') as units_failed,
       count(distinct a100.production_item_id)                                 as units_packed,
       po.quantity_planned - count(distinct a100.production_item_id)           as remaining_to_pack,
       po.order_status
from ppm.production_order po
join ppm.routing r  on r.routing_id = po.routing_id
join ppm.item it    on it.item_id   = r.item_id
left join ppm.production_item pi on pi.production_order_id = po.production_order_id
left join (ppm.operation_activity a90
           join ppm.routing_step rs90 on rs90.routing_step_id = a90.routing_step_id and rs90.operation_id = 90
           join ppm.inspection i      on i.activity_id = a90.activity_id)
       on a90.production_item_id = pi.production_item_id
left join (ppm.operation_activity a100
           join ppm.routing_step rs100 on rs100.routing_step_id = a100.routing_step_id and rs100.operation_id = 100)
       on a100.production_item_id = pi.production_item_id
group by po.production_order_id, it.item_code, r.revision_no, po.quantity_planned, po.order_status
order by po.production_order_id;
