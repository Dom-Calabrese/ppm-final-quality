// POST /api/pack — pack a unit that passed final inspection (rules BR1, BR3, BR7–BR9).
// Body: { barcode, packerId, productionOrderId }
import { handler, body } from './_lib/http.js';
import { packUnit } from './_lib/rules.js';

export default handler(['POST'], async (req) => {
  const saved = await packUnit(body(req));
  return { status: 201, body: saved };
});
