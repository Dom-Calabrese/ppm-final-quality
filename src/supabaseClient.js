import { createClient } from '@supabase/supabase-js';

// Browser-safe values only: the project URL and the public anon/publishable key.
// The anon key can only READ ppm tables and CALL the two rule-checking functions
// (see sql/01_setup_final_inspection.sql). It cannot insert, update or delete directly.
const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const configError =
  !url || !anonKey
    ? 'The app is missing its Supabase settings (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).'
    : null;

export const supabase = configError
  ? null
  : createClient(url, anonKey, {
      db: { schema: 'ppm' },
      auth: { persistSession: false },
    });

/**
 * Turn a Supabase error into a message a user can act on.
 * Business-rule errors raised by our database functions (code P0001) are
 * already written in plain English, so we show them as-is.
 */
export function friendlyError(error) {
  if (!error) return '';
  if (error.code === 'P0001') return error.message;
  const msg = String(error.message || error);
  if (/failed to fetch|networkerror|load failed/i.test(msg)) {
    return 'Could not reach the database. Check your internet connection and try again.';
  }
  if (error.code === 'PGRST106' || /schema must be one of/i.test(msg)) {
    return 'The database is not set up for this app yet: the "ppm" schema is not exposed in the Supabase Data API settings.';
  }
  if (error.code === '42501') {
    return 'The database refused access (permission denied). Run the setup script that grants the app read access.';
  }
  return `Database error: ${msg}`;
}
