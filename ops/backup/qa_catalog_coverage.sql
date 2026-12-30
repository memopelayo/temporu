-- PREP ONLY: run later, on the authorized private QA connection, before/after
-- the frozen capture. Catalog names only; no business row or secret access.
-- This query cannot authenticate the project: operator verifies the QA ref.
SELECT jsonb_build_object(
  'format', 'temporu-qa-catalog-v1',
  'relations', COALESCE(jsonb_agg(n.nspname || '.' || c.relname
                                ORDER BY n.nspname, c.relname), '[]'::jsonb)
)
FROM pg_catalog.pg_class c
JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
WHERE c.relkind IN ('r','p')
  AND (
    n.nspname = 'public'
    OR left(n.nspname, 8) = 'temporu_'
    OR (n.nspname, c.relname) IN (
      ('auth','users'), ('auth','identities'), ('auth','mfa_factors'),
      ('storage','buckets'), ('storage','objects'),
      ('supabase_migrations','schema_migrations')
    )
  );
