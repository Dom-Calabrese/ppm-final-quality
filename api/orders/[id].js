// GET /api/orders/:id — Screen 2: one order, its units, inspectors, packers and defect codes.
import { handler, parseId } from '../_lib/http.js';
import { query } from '../_lib/db.js';
import { ORDER_SUMMARY_SQL, UNITS_FOR_ORDER_SQL } from '../_lib/sql.js';

export default handler(['GET'], async (req) => {
  const id = parseId(req.query.id);
  if (!id) return { status: 400, body: { error: 'Production order number must be a whole number.' } };

  const [order, units, employees, defects] = await Promise.all([
    query(ORDER_SUMMARY_SQL, [id]),
    query(UNITS_FOR_ORDER_SQL, [id]),
    query(`select employee_id, employee_name, role from ppm.employee
            where role in ('Inspector', 'Packer') order by employee_name`),
    query('select defect_code, description, category, severity from ppm.defect_code order by defect_code'),
  ]);
  if (!order.rows.length) return { status: 404, body: { error: `Production order ${id} was not found.` } };

  return {
    order: order.rows[0],
    units: units.rows,
    inspectors: employees.rows.filter((e) => e.role === 'Inspector'),
    packers: employees.rows.filter((e) => e.role === 'Packer'),
    defects: defects.rows,
  };
});
