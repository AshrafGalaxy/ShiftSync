-- ============================================================================
-- Migration: Remove dead legacy 'Practical' value from Postgres class_type enum
-- Issue: https://github.com/AshrafGalaxy/ShiftSync/issues/12
--
-- PostgreSQL cannot DROP VALUE from an existing enum in place. This script
-- safely converts any remaining 'Practical' rows to 'Lab', recreates the enum
-- with only canonical values ('Theory', 'Lab', 'Tutorial'), and swaps it atomically.
-- Run inside the Supabase SQL Editor once the database is online.
-- ============================================================================

BEGIN;

-- 1. Guard: normalize any lingering legacy rows before recreating the enum.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'class_type' AND e.enumlabel = 'Practical'
  ) THEN
    EXECUTE 'UPDATE workloads SET type = ''Lab'' WHERE type::text = ''Practical''';

    -- 2. Create replacement enum with canonical values only.
    CREATE TYPE class_type_new AS ENUM ('Theory', 'Lab', 'Tutorial');

    -- 3. Swap column type atomically.
    ALTER TABLE workloads
      ALTER COLUMN type TYPE class_type_new
      USING (
        CASE WHEN type::text = 'Practical' THEN 'Lab' ELSE type::text END
      )::class_type_new;

    -- 4. Drop old enum and rename replacement.
    DROP TYPE class_type;
    ALTER TYPE class_type_new RENAME TO class_type;
  END IF;
END $$;

COMMIT;

-- Verification: should return only 'Lab', 'Theory', 'Tutorial'.
SELECT enumlabel FROM pg_enum e
JOIN pg_type t ON t.oid = e.enumtypid
WHERE t.typname = 'class_type'
ORDER BY enumlabel;
