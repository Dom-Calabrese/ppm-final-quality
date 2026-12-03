// Server-only database access. Runs inside Vercel serverless functions (never in the browser).
// Files in api/_lib are helpers: Vercel does not expose them as URLs.
import pg from 'pg';

// Return DATE columns as plain "YYYY-MM-DD" strings (no time-zone shifting).
pg.types.setTypeParser(1082, (v) => v);

let pool;

/**
 * One small pool per serverless instance. PPM_DATABASE_URL is the Supabase
 * TRANSACTION pooler connection string (port 6543), set only as a server
 * environment variable (Vercel → Settings → Environment Variables, and .env locally).
 * It is NOT prefixed with VITE_, so it can never be bundled into browser code.
 */
export function getPool() {
  if (!pool) {
    const connectionString = process.env.PPM_DATABASE_URL;
    if (!connectionString) {
      throw new Error('PPM_DATABASE_URL is not set on the server.');
    }
    pool = new pg.Pool({
      connectionString,
      max: 2,                        // tiny: serverless instances are short-lived
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 8_000,
      ssl: { rejectUnauthorized: false }, // Supabase pooler requires TLS
    });
    // Never let an idle-client error crash the function; log only the code/message.
    pool.on('error', (err) => console.error('[db] idle client error:', err.code || '', err.message));
  }
  return pool;
}

/** Run a single parameterized read query. */
export async function query(text, params = []) {
  return getPool().query(text, params);
}

/**
 * Run fn(client) inside ONE transaction. Commits if fn succeeds, rolls back on any error.
 * Works with the transaction pooler because BEGIN…COMMIT stay on one connection.
 */
export async function withTransaction(fn) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query("SET LOCAL statement_timeout = '8s'");
    await client.query("SET LOCAL lock_timeout = '5s'");
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch { /* connection may already be closed */ }
    throw err;
  } finally {
    client.release();
  }
}
