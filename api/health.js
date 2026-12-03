// GET /api/health — lightweight read-only check used by the keep-alive GitHub Action.
// Runs one SELECT against ppm so the Supabase project sees activity.
import { handler } from './_lib/http.js';
import { query } from './_lib/db.js';

export default handler(['GET', 'HEAD'], async () => {
  const { rows: [r] } = await query(
    'select count(*)::int as production_orders, now() as checked_at from ppm.production_order');
  return { ok: true, production_orders: r.production_orders, checked_at: r.checked_at };
});
