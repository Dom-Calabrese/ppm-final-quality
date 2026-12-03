// Business rules BR1–BR9, moved unchanged from the former database functions
// ppm.record_final_inspection and ppm.pack_unit into server code.
// Each save runs in ONE transaction and locks the unit row (SELECT … FOR UPDATE),
// so two requests can never inspect or pack the same unit at the same time.
import { withTransaction } from './db.js';
import { KEY_STEPS_FOR_ROUTING_SQL } from './sql.js';

/** A business-rule or validation failure. Its message is shown to the user as-is. */
export class RuleError extends Error {}
const rule = (msg) => new RuleError(msg);

const PACIFIC_TS = `to_char(%s at time zone 'America/Los_Angeles', 'Mon DD, YYYY HH12:MI AM')`;
const asInt = (v) => (v === null || v === undefined || v === '' ? null : Number.isInteger(Number(v)) ? Number(v) : NaN);

function normalizeBarcode(v) {
  if (v !== undefined && v !== null && typeof v !== 'string') throw rule('Unit barcode must be text.');
  const b = String(v ?? '').trim().toUpperCase();
  if (!b) throw rule('Unit barcode is required.');
  if (b.length > 50) throw rule('Unit barcode is too long (50 characters maximum).');
  return b;
}

/** Locks the unit row, then checks order match (optional) and BR1 (routing released). */
async function lockUnitAndCheckRouting(client, barcode, productionOrderId, verb) {
  const { rows: items } = await client.query(
    'select * from ppm.production_item where upper(barcode) = $1 for update', [barcode]);
  if (!items.length) throw rule(`No production unit found with barcode ${barcode}.`);
  const item = items[0];

  if (productionOrderId !== null && item.production_order_id !== productionOrderId) {
    throw rule(`Unit ${item.barcode} belongs to production order ${item.production_order_id}, not order ${productionOrderId}.`);
  }

  const lockOrder = verb === 'packed' ? ' for update' : '';
  const { rows: [po] } = await client.query(
    `select * from ppm.production_order where production_order_id = $1${lockOrder}`, [item.production_order_id]);
  const { rows: [rt] } = await client.query(
    `select routing_id, revision_no, routing_status,
            (obsolete_date is not null and obsolete_date <= current_date) as is_obsolete
       from ppm.routing where routing_id = $1`, [po.routing_id]);

  if (rt.routing_status !== 'Released' || rt.is_obsolete) {                       // BR1
    throw rule(`Routing rev ${rt.revision_no} for order ${po.production_order_id} is not released (status: ${rt.routing_status}). Its units cannot be ${verb}.`);
  }
  const { rows: [ks] } = await client.query(KEY_STEPS_FOR_ROUTING_SQL, [rt.routing_id]);
  return { item, po, rt, ks };
}

/** BR3: employee must exist and have the required role. */
async function requireEmployee(client, id, role, missingMsg, article) {
  const empId = asInt(id);
  if (!Number.isInteger(empId)) throw rule(missingMsg);
  const { rows: [emp] } = await client.query('select * from ppm.employee where employee_id = $1', [empId]);
  if (!emp) throw rule(missingMsg);
  if (emp.role !== role) {
    throw rule(`${emp.employee_name} (role: ${emp.role}) is not ${article} ${role}. ${role === 'Inspector'
      ? 'Only inspectors can record a final inspection.' : 'Only packers can pack units.'}`);
  }
  return emp;
}

// ---------------------------------------------------------------------------
// Record Final Inspection  (BR1–BR6, BR9)
// ---------------------------------------------------------------------------
export async function recordFinalInspection(input) {
  // Input validation (before opening a transaction)
  const barcode = normalizeBarcode(input.barcode);
  const raw = String(input.result ?? '').trim();
  const result = raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
  if (result !== 'Pass' && result !== 'Fail') throw rule('Result must be Pass or Fail.');      // BR4

  if (input.defectCodes !== undefined && input.defectCodes !== null && !Array.isArray(input.defectCodes)) {
    throw rule('Defect codes must be a list.');
  }
  const codes = [...new Set((input.defectCodes || [])
    .filter((c) => typeof c === 'string')
    .map((c) => c.trim().toUpperCase())
    .filter(Boolean))].sort();
  if (codes.length > 20) throw rule('Too many defect codes.');

  if (result === 'Fail' && codes.length === 0) {                                                 // BR5
    throw rule('A failed inspection must list at least one defect code.');
  }
  if (result === 'Pass' && codes.length > 0) {                                                   // BR5
    throw rule('A passed inspection cannot have defect codes. Clear the defects or choose Fail.');
  }
  const productionOrderId = asInt(input.productionOrderId);
  if (Number.isNaN(productionOrderId)) throw rule('Production order number must be a whole number.');

  return withTransaction(async (client) => {
    if (codes.length) {
      const { rows } = await client.query(
        'select defect_code from ppm.defect_code where defect_code = any($1::text[])', [codes]);
      const known = new Set(rows.map((r) => r.defect_code));
      const unknown = codes.filter((c) => !known.has(c));
      if (unknown.length) throw rule(`Unknown defect code(s): ${unknown.join(', ')}.`);
    }

    const { item, rt, ks } = await lockUnitAndCheckRouting(client, barcode, productionOrderId, 'inspected');
    const step = ks?.final_inspection_step_id;                                                   // BR2
    if (!step) throw rule(`Routing rev ${rt.revision_no} has no inspection step, so final inspection cannot be recorded.`);

    const emp = await requireEmployee(client, input.inspectorId, 'Inspector', 'Select an inspector from the list.', 'an');

    // BR6: only one final inspection per unit; a Fail puts the unit on hold
    const { rows: [prev] } = await client.query(
      `select i.result, ${PACIFIC_TS.replace('%s', 'i.inspection_time')} as at_text
         from ppm.operation_activity a
         join ppm.inspection i on i.activity_id = a.activity_id
        where a.production_item_id = $1 and a.routing_step_id = $2
        order by i.inspection_time desc limit 1`, [item.production_item_id, step]);
    if (prev) {
      if (prev.result === 'Pass') {
        throw rule(`Unit ${item.barcode} already passed final inspection on ${prev.at_text}. It cannot be inspected again.`);
      }
      throw rule(`Unit ${item.barcode} failed final inspection on ${prev.at_text} and is on hold. Re-inspection needs a supervisor's rework authorization.`);
    }
    const { rowCount: existing } = await client.query(
      'select 1 from ppm.operation_activity where production_item_id = $1 and routing_step_id = $2',
      [item.production_item_id, step]);
    if (existing) throw rule(`Unit ${item.barcode} already has activity recorded at the final inspection step.`);

    // Save: activity (OP-90 performed) -> inspection -> defects.  BR9: database server time (now()).
    const { rows: [act] } = await client.query(
      `insert into ppm.operation_activity
              (production_item_id, routing_step_id, employee_id, attempt_no, start_time, end_time, activity_status)
       values ($1, $2, $3, 1, now(), now(), 'Completed')
       returning activity_id`, [item.production_item_id, step, emp.employee_id]);
    const { rows: [insp] } = await client.query(
      `insert into ppm.inspection (activity_id, inspector_id, inspection_time, result)
       values ($1, $2, now(), $3)
       returning inspection_id, inspection_time`, [act.activity_id, emp.employee_id, result]);
    if (codes.length) {
      await client.query(
        `insert into ppm.inspection_defect (inspection_id, defect_code)
         select $1, unnest($2::text[])`, [insp.inspection_id, codes]);
    }

    return {
      inspection_id: insp.inspection_id,
      activity_id: act.activity_id,
      barcode: item.barcode,
      production_order_id: item.production_order_id,
      result,
      defect_codes: codes,
      inspector_name: emp.employee_name,
      inspection_time: insp.inspection_time,
    };
  });
}

// ---------------------------------------------------------------------------
// Pack Unit  (BR1, BR3, BR7, BR8, BR9)
// ---------------------------------------------------------------------------
export async function packUnit(input) {
  const barcode = normalizeBarcode(input.barcode);
  const productionOrderId = asInt(input.productionOrderId);
  if (Number.isNaN(productionOrderId)) throw rule('Production order number must be a whole number.');

  return withTransaction(async (client) => {
    const { item, po, rt, ks } = await lockUnitAndCheckRouting(client, barcode, productionOrderId, 'packed');
    const fiStep = ks?.final_inspection_step_id;
    const packStep = ks?.pack_step_id;
    if (!packStep) throw rule(`Routing rev ${rt.revision_no} has no packaging step (OP-100), so units cannot be packed.`);

    const emp = await requireEmployee(client, input.packerId, 'Packer', 'Select a packer from the list.', 'a');

    // BR7: must have PASSED final inspection, and not already be packed
    const { rows: [last] } = await client.query(
      `select i.result
         from ppm.operation_activity a
         join ppm.inspection i on i.activity_id = a.activity_id
        where a.production_item_id = $1 and a.routing_step_id = $2
        order by i.inspection_time desc, i.inspection_id desc limit 1`, [item.production_item_id, fiStep]);
    if (!last) {
      throw rule(`Unit ${item.barcode} has not had a final inspection yet. Only units that passed final inspection can be packed.`);
    }
    if (last.result !== 'Pass') throw rule(`Unit ${item.barcode} failed final inspection and cannot be packed.`);

    const { rowCount: already } = await client.query(
      'select 1 from ppm.operation_activity where production_item_id = $1 and routing_step_id = $2',
      [item.production_item_id, packStep]);
    if (already) throw rule(`Unit ${item.barcode} is already packed.`);

    const { rows: [act] } = await client.query(
      `insert into ppm.operation_activity
              (production_item_id, routing_step_id, employee_id, attempt_no, start_time, end_time, activity_status)
       values ($1, $2, $3, 1, now(), now(), 'Completed')
       returning activity_id, end_time`, [item.production_item_id, packStep, emp.employee_id]);

    // BR8: all planned units packed -> order Completed
    const { rows: [{ packed }] } = await client.query(
      `select count(*)::int as packed
         from ppm.operation_activity a
         join ppm.production_item pi on pi.production_item_id = a.production_item_id
        where pi.production_order_id = $1 and a.routing_step_id = $2 and a.activity_status = 'Completed'`,
      [po.production_order_id, packStep]);
    let completed = false;
    if (packed >= po.quantity_planned && po.order_status !== 'Completed') {
      await client.query(
        `update ppm.production_order set order_status = 'Completed' where production_order_id = $1`,
        [po.production_order_id]);
      completed = true;
    }

    return {
      activity_id: act.activity_id,
      barcode: item.barcode,
      production_order_id: po.production_order_id,
      packer_name: emp.employee_name,
      packed_time: act.end_time,
      units_packed: packed,
      quantity_planned: po.quantity_planned,
      order_completed: completed,
    };
  });
}
