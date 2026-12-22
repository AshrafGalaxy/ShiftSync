-- ============================================================================
-- Migration: Read-only student role support and RLS policies
-- Issue: https://github.com/AshrafGalaxy/ShiftSync/issues/10
--
-- Adds optional batch_group column on profiles and read-only RLS policies
-- allowing authenticated students to view only their own institution's active
-- generated timetable and institution metadata.
-- Run inside the Supabase SQL Editor once the database is online.
-- ============================================================================

BEGIN;

-- 1. Ensure optional student batch mapping exists on profiles.
ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS batch_group TEXT;

-- 2. Ensure RLS is enabled on generated_timetables and institutions.
ALTER TABLE generated_timetables ENABLE ROW LEVEL SECURITY;
ALTER TABLE institutions ENABLE ROW LEVEL SECURITY;

-- 3. Read-only SELECT policy for students on active institution timetables.
DROP POLICY IF EXISTS "students_read_active_timetables" ON generated_timetables;
CREATE POLICY "students_read_active_timetables"
  ON generated_timetables
  FOR SELECT
  TO authenticated
  USING (
    is_active = true
    AND institution_id IN (
      SELECT institution_id FROM profiles WHERE id = auth.uid() AND role = 'student'
    )
  );

-- 4. Read-only SELECT policy for students on their own institution row.
DROP POLICY IF EXISTS "students_read_own_institution" ON institutions;
CREATE POLICY "students_read_own_institution"
  ON institutions
  FOR SELECT
  TO authenticated
  USING (
    id IN (
      SELECT institution_id FROM profiles WHERE id = auth.uid() AND role = 'student'
    )
  );

COMMIT;
