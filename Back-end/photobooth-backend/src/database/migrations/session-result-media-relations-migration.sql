DO $$
DECLARE
  constraint_record RECORD;
  target_column TEXT;
BEGIN
  FOR constraint_record IN
    SELECT
      con.conname,
      att.attname AS column_name
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN LATERAL unnest(con.conkey) WITH ORDINALITY AS keys(attnum, ordinal) ON TRUE
    JOIN pg_attribute att ON att.attrelid = con.conrelid AND att.attnum = keys.attnum
    WHERE rel.relname = 'session_results'
      AND con.contype = 'u'
      AND keys.ordinal = 1
      AND cardinality(con.conkey) = 1
      AND att.attname IN ('photo_id', 'recording_id', 'gif_id')
  LOOP
    target_column := constraint_record.column_name;
    EXECUTE format(
      'ALTER TABLE "session_results" DROP CONSTRAINT IF EXISTS %I',
      constraint_record.conname
    );
  END LOOP;
END $$;
