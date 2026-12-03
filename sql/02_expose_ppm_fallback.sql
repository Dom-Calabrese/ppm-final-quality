-- =====================================================================
-- Fallback: tell Supabase's Data API (PostgREST) to expose the ppm schema.
-- Use only if Project Settings → Data API → Exposed schemas shows "ppm"
-- but the app still gets "Invalid schema: ppm".
--
-- What it does: stores the list of exposed schemas as a setting on
-- "authenticator", the internal login the Data API uses, then tells the
-- API to reload. It does not touch any ppm table or data.
-- =====================================================================

alter role authenticator set pgrst.db_schemas = 'public, graphql_public, ppm';

notify pgrst, 'reload config';
notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------
-- TO UNDO (only if ever needed), run these two lines instead:
--   alter role authenticator reset pgrst.db_schemas;
--   notify pgrst, 'reload config';
-- ---------------------------------------------------------------------
