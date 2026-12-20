BEGIN;
-- Keep the owner identity consistent with Vercel's production OWNER_EMAIL.
-- Replace only the stale owner-email literal in existing policies; all policy
-- predicates, roles, and table permissions remain otherwise unchanged.
DO $$
DECLARE
  policy_row record;
  alter_sql text;
  old_owner constant text := 'muzamil.275pk@gmail.com';
  current_owner constant text := 'muzamil096517@gmail.com';
BEGIN
  FOR policy_row IN
    SELECT schemaname, tablename, policyname, qual, with_check
    FROM pg_policies
    WHERE coalesce(qual, '') LIKE '%' || old_owner || '%'
       OR coalesce(with_check, '') LIKE '%' || old_owner || '%'
  LOOP
    alter_sql := format(
      'ALTER POLICY %I ON %I.%I',
      policy_row.policyname,
      policy_row.schemaname,
      policy_row.tablename
    );
    IF policy_row.qual IS NOT NULL THEN
      alter_sql := alter_sql || format(
        ' USING (%s)',
        replace(policy_row.qual, old_owner, current_owner)
      );
    END IF;
    IF policy_row.with_check IS NOT NULL THEN
      alter_sql := alter_sql || format(
        ' WITH CHECK (%s)',
        replace(policy_row.with_check, old_owner, current_owner)
      );
    END IF;
    EXECUTE alter_sql;
  END LOOP;
END
$$;
COMMIT;
