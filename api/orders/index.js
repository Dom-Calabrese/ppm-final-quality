// GET /api/orders — Screen 1: every production order with item, customer and progress.
import { handler } from '../_lib/http.js';
import { query } from '../_lib/db.js';
import { ORDER_SUMMARY_SQL } from '../_lib/sql.js';

export default handler(['GET'], async () => {
  const { rows } = await query(ORDER_SUMMARY_SQL, [null]);
  return rows;
});
