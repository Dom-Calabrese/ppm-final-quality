// The browser talks ONLY to this app's own /api endpoints (Vercel serverless functions).
// It never connects to Supabase and holds no database credentials or keys.

export class ApiError extends Error {
  constructor(message, status = 0, code = '') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('Could not reach the server. Check your internet connection and try again.');
  }
  let data = null;
  try { data = await res.json(); } catch { /* non-JSON error page */ }
  if (!res.ok) {
    throw new ApiError(data?.error || `The server returned an error (HTTP ${res.status}). Please try again.`, res.status, data?.code || '');
  }
  return data;
}

export const api = {
  /** Screen 1: all production orders with progress. */
  getOrders: () => request('/api/orders'),
  /** Screen 2: { order, units, inspectors, packers, defects } */
  getOrder: (id) => request(`/api/orders/${encodeURIComponent(id)}`),
  /** Barcode search → { barcode, production_order_id } (404 if not found). */
  findUnit: (barcode) => request(`/api/units?barcode=${encodeURIComponent(barcode)}`),
  /** Save a final inspection (business rules run on the server). */
  recordInspection: (payload) => request('/api/inspections', { method: 'POST', body: payload }),
  /** Pack a unit that passed (business rules run on the server). */
  packUnit: (payload) => request('/api/pack', { method: 'POST', body: payload }),
};
