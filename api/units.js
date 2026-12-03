// GET /api/units?barcode=PPM-4201-001 — find which order a unit belongs to (Screen 1 search).
import { handler } from './_lib/http.js';
import { query } from './_lib/db.js';
import { UNIT_BY_BARCODE_SQL } from './_lib/sql.js';

export default handler(['GET'], async (req) => {
  const barcode = String(req.query.barcode || '').trim();
  if (!/^[A-Za-z0-9-]{3,50}$/.test(barcode)) {
    return { status: 400, body: { error: 'A barcode can only contain letters, numbers and dashes (for example PPM-4201-001).' } };
  }
  const { rows } = await query(UNIT_BY_BARCODE_SQL, [barcode]);
  if (!rows.length) return { status: 404, body: { error: `No production unit with barcode ${barcode.toUpperCase()} was found.` } };
  return rows[0];
});
