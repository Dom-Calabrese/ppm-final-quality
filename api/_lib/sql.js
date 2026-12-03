// SQL that used to live in the database views. Now it is plain SELECTs sent by the server.
// Everything is parameterized ($1, $2 …): user input is never pasted into SQL text.

/** Final-inspection step (last step that requires inspection = OP-90) and packing step (OP-100) per routing. */
export const KEY_STEPS_CTE = `
key_steps as (
  select r.routing_id,
         (select rs.routing_step_id from ppm.routing_step rs
           where rs.routing_id = r.routing_id and rs.requires_inspection
           order by rs.sequence_no desc limit 1)                as final_inspection_step_id,
         (select rs.routing_step_id from ppm.routing_step rs
           where rs.routing_id = r.routing_id and rs.operation_id = 100
           order by rs.sequence_no desc limit 1)                as pack_step_id
  from ppm.routing r
)`;

/** Derived status of every production unit (Not inspected / Passed / Failed / Packed). */
export const UNIT_STATUS_CTE = `
unit_status as (
  select pi.production_item_id,
         pi.barcode,
         pi.production_order_id,
         fi.inspection_id,
         fi.result,
         fi.inspection_time,
         fi.inspector_id,
         fe.employee_name                                        as inspector_name,
         (select string_agg(d.defect_code, ', ' order by d.defect_code)
            from ppm.inspection_defect d
           where d.inspection_id = fi.inspection_id)             as defect_codes,
         pk.activity_id                                          as pack_activity_id,
         pk.end_time                                             as packed_time,
         pe.employee_name                                        as packer_name,
         case when pk.activity_id is not null then 'Packed'
              when fi.result = 'Pass'         then 'Passed'
              when fi.result = 'Fail'         then 'Failed'
              else 'Not inspected' end                           as unit_status
  from ppm.production_item pi
  join ppm.production_order po on po.production_order_id = pi.production_order_id
  join key_steps ks            on ks.routing_id = po.routing_id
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
  left join ppm.employee pe on pe.employee_id = pk.employee_id
)`;

/** One row per production order with item, customer and progress counts. $1 = order id or null for all. */
export const ORDER_SUMMARY_SQL = `
with ${KEY_STEPS_CTE}, ${UNIT_STATUS_CTE}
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
left join key_steps ks          on ks.routing_id = po.routing_id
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
       select count(*)                                                     as units_registered,
              count(*) filter (where us.unit_status = 'Not inspected')      as units_not_inspected,
              count(*) filter (where us.unit_status in ('Passed','Packed')) as units_passed,
              count(*) filter (where us.unit_status = 'Failed')             as units_failed,
              count(*) filter (where us.unit_status = 'Packed')             as units_packed
         from unit_status us
        where us.production_order_id = po.production_order_id) u on true
where ($1::int is null or po.production_order_id = $1::int)
order by po.production_order_id`;

/** Units on one order. $1 = order id. */
export const UNITS_FOR_ORDER_SQL = `
with ${KEY_STEPS_CTE}, ${UNIT_STATUS_CTE}
select * from unit_status where production_order_id = $1 order by barcode`;

/** Find one unit by barcode, case-insensitive exact match. $1 = barcode. */
export const UNIT_BY_BARCODE_SQL = `
select barcode, production_order_id from ppm.production_item where upper(barcode) = upper($1)`;

/** Key steps for one routing. $1 = routing id. */
export const KEY_STEPS_FOR_ROUTING_SQL = `
with ${KEY_STEPS_CTE}
select final_inspection_step_id, pack_step_id from key_steps where routing_id = $1`;
