// Shared request handling for the /api endpoints.
import { RuleError } from './rules.js';

/**
 * Wraps an endpoint: enforces the HTTP method, disables caching, and turns errors into
 * JSON the browser can show. Business-rule errors (RuleError) return 400 with their
 * plain-English message. Anything else returns a generic 500 and is logged WITHOUT
 * request bodies or connection details.
 */
export function handler(methods, fn) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (!methods.includes(req.method)) {
      res.setHeader('Allow', methods.join(', '));
      return res.status(405).json({ error: `Method ${req.method} not allowed.` });
    }
    try {
      const out = await fn(req, res);
      if (!res.headersSent) res.status(out?.status || 200).json(out?.body ?? out);
    } catch (err) {
      if (err instanceof RuleError) {
        return res.status(400).json({ error: err.message, code: 'RULE' });
      }
      if (err.code === '23505') {
        // Unique-constraint backstop (e.g. two saves racing past the lock)
        return res.status(409).json({ error: 'This unit was just updated by someone else. Refresh the page and try again.', code: 'RULE' });
      }
      if (err.code === '55P03' || err.code === '57014') {
        return res.status(503).json({ error: 'The database is busy right now. Please try again in a moment.' });
      }
      console.error(`[api] ${req.method} ${req.url?.split('?')[0]} failed:`, err.code || '', err.message);
      return res.status(500).json({ error: 'The server could not complete the request. Please try again.' });
    }
  };
}

/** Request body as an object (Vercel parses JSON; the local dev server does the same). */
export function body(req) {
  const b = req.body;
  if (b && typeof b === 'object') return b;
  if (typeof b === 'string' && b.trim()) {
    try { return JSON.parse(b); } catch { /* fall through */ }
  }
  return {};
}

/** Parse a positive whole-number id from a URL parameter; returns null if invalid. */
export function parseId(v) {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 && n < 2_147_483_647 ? n : null;
}
