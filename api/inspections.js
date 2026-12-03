// POST /api/inspections — record a final inspection (rules BR1–BR6, BR9 in ./_lib/rules.js).
// Body: { barcode, inspectorId, result: "Pass"|"Fail", defectCodes: [..], productionOrderId }
import { handler, body } from './_lib/http.js';
import { recordFinalInspection } from './_lib/rules.js';

export default handler(['POST'], async (req) => {
  const saved = await recordFinalInspection(body(req));
  return { status: 201, body: saved };
});
