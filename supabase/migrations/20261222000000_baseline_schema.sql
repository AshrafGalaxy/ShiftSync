-- ShiftSync Authoritative Baseline Schema
-- Synchronized with the hardened live database state (Phase 1 + Phase 2).
-- Includes: enums, private helper schema, tables, constraints, indexes,
-- privilege-escalation triggers, strict RBAC RLS policies, and atomic RPCs.

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

DO $$ BEGIN
  CREATE TYPE public.user_role AS ENUM ('admin', 'faculty', 'student');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.class_type AS ENUM ('Theory', 'Lab', 'Tutorial');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ── Core Tables ─────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.institutions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  days_active jsonb NOT NULL DEFAULT '["Mon","Tue","Wed","Thu","Fri"]'::jsonb,
  time_slots jsonb NOT NULL DEFAULT '[8,9,10,11,12,13,14,15,16]'::jsonb,
  lunch_slot jsonb NOT NULL DEFAULT '{"Mon":13,"Tue":13,"Wed":13,"Thu":13,"Fri":13}'::jsonb,
  max_continuous_lectures integer DEFAULT 2 CHECK (max_continuous_lectures IS NULL OR max_continuous_lectures > 0),
  solver_preferences jsonb NOT NULL DEFAULT '{}'::jsonb,
  group_sizes jsonb NOT NULL DEFAULT '{}'::jsonb,
  timezone text NOT NULL DEFAULT 'Asia/Kolkata',
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.user_role NOT NULL DEFAULT 'faculty'::public.user_role,
  institution_id uuid REFERENCES public.institutions(id) ON DELETE SET NULL,
  full_name text NOT NULL DEFAULT 'User',
  email text,
  batch_group text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.faculty_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES public.institutions(id) ON DELETE CASCADE,
  profile_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  faculty_csv_id text,
  max_load_hrs integer NOT NULL DEFAULT 20 CHECK (max_load_hrs > 0),
  max_continuous_hrs integer NOT NULL DEFAULT 3,
  shift_hours jsonb NOT NULL DEFAULT '[8,9,10,11,12,13,14,15]'::jsonb,
  blocked_slots jsonb NOT NULL DEFAULT '[]'::jsonb,
  class_teacher_for text,
  is_archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  CHECK (max_continuous_hrs > 0 AND max_continuous_hrs <= max_load_hrs)
);

CREATE TABLE IF NOT EXISTS public.rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES public.institutions(id) ON DELETE CASCADE,
  name text NOT NULL,
  type text NOT NULL DEFAULT 'Classroom',
  capacity integer NOT NULL DEFAULT 60 CHECK (capacity > 0),
  tags jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.workloads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES public.institutions(id) ON DELETE CASCADE,
  faculty_id uuid NOT NULL REFERENCES public.faculty_settings(id) ON DELETE CASCADE,
  subject_code text NOT NULL,
  type public.class_type NOT NULL DEFAULT 'Theory'::public.class_type,
  target_groups jsonb NOT NULL DEFAULT '[]'::jsonb,
  weekly_hours integer NOT NULL DEFAULT 2 CHECK (weekly_hours > 0),
  consecutive_hours integer NOT NULL DEFAULT 1,
  required_tags jsonb NOT NULL DEFAULT '[]'::jsonb,
  min_room_capacity integer CHECK (min_room_capacity IS NULL OR min_room_capacity > 0),
  is_online boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  CHECK (consecutive_hours > 0 AND consecutive_hours <= weekly_hours)
);

CREATE TABLE IF NOT EXISTS public.generated_timetables (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES public.institutions(id) ON DELETE CASCADE,
  is_active boolean NOT NULL DEFAULT false,
  matrix_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'success',
  error_message text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.constraint_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES public.institutions(id) ON DELETE CASCADE,
  name text NOT NULL,
  snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.substitute_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES public.institutions(id) ON DELETE CASCADE,
  requester_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  substitute_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  substitute_faculty_id uuid REFERENCES public.faculty_settings(id) ON DELETE CASCADE,
  subject_code text NOT NULL,
  room text NOT NULL,
  day text NOT NULL,
  time_slot integer NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status = ANY (ARRAY['pending','accepted','declined'])),
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  CHECK (substitute_id IS NOT NULL OR substitute_faculty_id IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS public.substitutions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES public.institutions(id) ON DELETE CASCADE,
  timetable_id uuid REFERENCES public.generated_timetables(id) ON DELETE SET NULL,
  day text NOT NULL,
  time_slot integer NOT NULL,
  room text,
  subject_code text NOT NULL,
  division text,
  original_faculty_id uuid REFERENCES public.faculty_settings(id) ON DELETE SET NULL,
  original_faculty_name text,
  substitute_faculty_id uuid REFERENCES public.faculty_settings(id) ON DELETE SET NULL,
  substitute_faculty_name text,
  substitute_request_id uuid REFERENCES public.substitute_requests(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status = ANY (ARRAY['active','cancelled'])),
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  sender_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  type text NOT NULL DEFAULT 'info',
  message text NOT NULL,
  metadata jsonb DEFAULT '{}'::jsonb,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Server-only OAuth refresh token store (never exposed to PostgREST)
CREATE TABLE IF NOT EXISTS private.google_oauth_tokens (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  refresh_token text NOT NULL,
  scope text,
  updated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);
REVOKE ALL ON TABLE private.google_oauth_tokens FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE private.google_oauth_tokens TO service_role;

-- ── Indexes & Uniqueness ────────────────────────────────────────────────────

CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_faculty_profile_per_inst
  ON public.faculty_settings(institution_id, profile_id)
  WHERE profile_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_faculty_csv_id_per_inst
  ON public.faculty_settings(institution_id, faculty_csv_id)
  WHERE faculty_csv_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_faculty_settings_institution ON public.faculty_settings(institution_id);
CREATE INDEX IF NOT EXISTS idx_faculty_settings_archived ON public.faculty_settings(is_archived);
CREATE INDEX IF NOT EXISTS idx_faculty_settings_profile_id ON public.faculty_settings(profile_id);
CREATE INDEX IF NOT EXISTS idx_rooms_institution ON public.rooms(institution_id);
CREATE INDEX IF NOT EXISTS idx_rooms_archived ON public.rooms(is_archived);
CREATE INDEX IF NOT EXISTS idx_workloads_institution ON public.workloads(institution_id);
CREATE INDEX IF NOT EXISTS idx_workloads_faculty ON public.workloads(faculty_id);
CREATE INDEX IF NOT EXISTS idx_generated_timetables_inst ON public.generated_timetables(institution_id);
CREATE INDEX IF NOT EXISTS idx_notifications_recipient ON public.notifications(recipient_id);
CREATE INDEX IF NOT EXISTS idx_notifications_sender_id ON public.notifications(sender_id);
CREATE INDEX IF NOT EXISTS idx_profiles_institution_id ON public.profiles(institution_id);
CREATE INDEX IF NOT EXISTS idx_substitute_requests_inst ON public.substitute_requests(institution_id);
CREATE INDEX IF NOT EXISTS idx_substitute_requests_requester_id ON public.substitute_requests(requester_id);
CREATE INDEX IF NOT EXISTS idx_substitute_requests_substitute_faculty_id ON public.substitute_requests(substitute_faculty_id);
CREATE INDEX IF NOT EXISTS idx_substitute_requests_substitute_id ON public.substitute_requests(substitute_id);
CREATE INDEX IF NOT EXISTS idx_substitutions_inst ON public.substitutions(institution_id);
CREATE INDEX IF NOT EXISTS idx_substitutions_substitute_request_id ON public.substitutions(substitute_request_id);
CREATE INDEX IF NOT EXISTS idx_substitutions_timetable_id ON public.substitutions(timetable_id);
CREATE INDEX IF NOT EXISTS idx_substitutions_original_faculty_id ON public.substitutions(original_faculty_id);
CREATE INDEX IF NOT EXISTS idx_substitutions_substitute_faculty_id ON public.substitutions(substitute_faculty_id);
CREATE INDEX IF NOT EXISTS idx_constraint_templates_inst ON public.constraint_templates(institution_id);

-- ── Private SECURITY DEFINER RLS Helpers ────────────────────────────────────

CREATE OR REPLACE FUNCTION private.get_institution_id()
RETURNS uuid
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT institution_id FROM public.profiles WHERE id = (select auth.uid());
$$;

CREATE OR REPLACE FUNCTION private.get_user_role()
RETURNS public.user_role
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT role FROM public.profiles WHERE id = (select auth.uid());
$$;

CREATE OR REPLACE FUNCTION private.same_institution(p_target_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles me
    JOIN public.profiles other ON other.id = p_target_user_id
    WHERE me.id = (select auth.uid())
      AND me.institution_id IS NOT NULL
      AND other.institution_id = me.institution_id
  );
$$;

REVOKE EXECUTE ON FUNCTION private.get_institution_id() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION private.get_user_role() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION private.same_institution(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.get_institution_id() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.get_user_role() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.same_institution(uuid) TO authenticated, service_role;

-- ── Auth & Privilege-Protection Triggers ────────────────────────────────────

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, role)
  VALUES (
    new.id,
    COALESCE(NULLIF(trim(new.raw_user_meta_data->>'full_name'), ''), 'User'),
    new.email,
    'faculty'::public.user_role
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.protect_profile_privileged_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role'
     AND current_user NOT IN ('postgres', 'supabase_admin') THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.role <> 'faculty'::public.user_role OR NEW.institution_id IS NOT NULL THEN
        RAISE EXCEPTION 'Unauthorized role or institution assignment';
      END IF;
    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.role IS DISTINCT FROM OLD.role
         OR NEW.institution_id IS DISTINCT FROM OLD.institution_id THEN
        RAISE EXCEPTION 'Unauthorized modification of protected profile fields';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_privileged_columns ON public.profiles;
CREATE TRIGGER trg_protect_profile_privileged_columns
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_privileged_columns();

-- ── Row Level Security ──────────────────────────────────────────────────────

ALTER TABLE public.institutions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.faculty_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workloads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.generated_timetables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.constraint_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.substitute_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.substitutions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- institutions
CREATE POLICY "inst_insert" ON public.institutions FOR INSERT TO authenticated WITH CHECK (private.get_institution_id() IS NULL);
CREATE POLICY "inst_select" ON public.institutions FOR SELECT TO authenticated USING (id = private.get_institution_id());
CREATE POLICY "inst_update" ON public.institutions FOR UPDATE TO authenticated
  USING (id = private.get_institution_id() AND private.get_user_role() = 'admin'::public.user_role)
  WITH CHECK (id = private.get_institution_id() AND private.get_user_role() = 'admin'::public.user_role);

-- profiles (self read/update only; privileged columns locked by trigger)
CREATE POLICY "profiles_select_self" ON public.profiles FOR SELECT TO authenticated USING (id = (select auth.uid()));
CREATE POLICY "profiles_update_self" ON public.profiles FOR UPDATE TO authenticated USING (id = (select auth.uid())) WITH CHECK (id = (select auth.uid()));

-- rooms
CREATE POLICY "rooms_select" ON public.rooms FOR SELECT TO authenticated
  USING (institution_id = private.get_institution_id() AND private.get_user_role() IN ('admin'::public.user_role, 'faculty'::public.user_role));
CREATE POLICY "rooms_admin_insert" ON public.rooms FOR INSERT TO authenticated
  WITH CHECK (institution_id = private.get_institution_id() AND private.get_user_role() = 'admin'::public.user_role);
CREATE POLICY "rooms_admin_update" ON public.rooms FOR UPDATE TO authenticated
  USING (institution_id = private.get_institution_id() AND private.get_user_role() = 'admin'::public.user_role)
  WITH CHECK (institution_id = private.get_institution_id() AND private.get_user_role() = 'admin'::public.user_role);
CREATE POLICY "rooms_admin_delete" ON public.rooms FOR DELETE TO authenticated
  USING (institution_id = private.get_institution_id() AND private.get_user_role() = 'admin'::public.user_role);

-- faculty_settings
CREATE POLICY "faculty_settings_select" ON public.faculty_settings FOR SELECT TO authenticated
  USING (institution_id = private.get_institution_id() AND private.get_user_role() IN ('admin'::public.user_role, 'faculty'::public.user_role));
CREATE POLICY "faculty_settings_admin_insert" ON public.faculty_settings FOR INSERT TO authenticated
  WITH CHECK (institution_id = private.get_institution_id() AND private.get_user_role() = 'admin'::public.user_role);
CREATE POLICY "faculty_settings_update" ON public.faculty_settings FOR UPDATE TO authenticated
  USING (institution_id = private.get_institution_id() AND (private.get_user_role() = 'admin'::public.user_role OR (private.get_user_role() = 'faculty'::public.user_role AND profile_id = (select auth.uid()))))
  WITH CHECK (institution_id = private.get_institution_id() AND (private.get_user_role() = 'admin'::public.user_role OR (private.get_user_role() = 'faculty'::public.user_role AND profile_id = (select auth.uid()))));
CREATE POLICY "faculty_settings_admin_delete" ON public.faculty_settings FOR DELETE TO authenticated
  USING (institution_id = private.get_institution_id() AND private.get_user_role() = 'admin'::public.user_role);

-- workloads
CREATE POLICY "workloads_select" ON public.workloads FOR SELECT TO authenticated
  USING (institution_id = private.get_institution_id() AND private.get_user_role() IN ('admin'::public.user_role, 'faculty'::public.user_role));
CREATE POLICY "workloads_admin_insert" ON public.workloads FOR INSERT TO authenticated
  WITH CHECK (institution_id = private.get_institution_id() AND private.get_user_role() = 'admin'::public.user_role);
CREATE POLICY "workloads_admin_update" ON public.workloads FOR UPDATE TO authenticated
  USING (institution_id = private.get_institution_id() AND private.get_user_role() = 'admin'::public.user_role)
  WITH CHECK (institution_id = private.get_institution_id() AND private.get_user_role() = 'admin'::public.user_role);
CREATE POLICY "workloads_admin_delete" ON public.workloads FOR DELETE TO authenticated
  USING (institution_id = private.get_institution_id() AND private.get_user_role() = 'admin'::public.user_role);

-- generated_timetables
CREATE POLICY "timetables_select" ON public.generated_timetables FOR SELECT TO authenticated
  USING (institution_id = private.get_institution_id() AND (private.get_user_role() IN ('admin'::public.user_role, 'faculty'::public.user_role) OR (private.get_user_role() = 'student'::public.user_role AND is_active = true)));
CREATE POLICY "timetables_admin_insert" ON public.generated_timetables FOR INSERT TO authenticated
  WITH CHECK (institution_id = private.get_institution_id() AND private.get_user_role() = 'admin'::public.user_role);
CREATE POLICY "timetables_admin_update" ON public.generated_timetables FOR UPDATE TO authenticated
  USING (institution_id = private.get_institution_id() AND private.get_user_role() = 'admin'::public.user_role)
  WITH CHECK (institution_id = private.get_institution_id() AND private.get_user_role() = 'admin'::public.user_role);
CREATE POLICY "timetables_admin_delete" ON public.generated_timetables FOR DELETE TO authenticated
  USING (institution_id = private.get_institution_id() AND private.get_user_role() = 'admin'::public.user_role);

-- constraint_templates
CREATE POLICY "templates_admin_all" ON public.constraint_templates FOR ALL TO authenticated
  USING (institution_id = private.get_institution_id() AND private.get_user_role() = 'admin'::public.user_role)
  WITH CHECK (institution_id = private.get_institution_id() AND private.get_user_role() = 'admin'::public.user_role);

-- substitute_requests
CREATE POLICY "sub_requests_select" ON public.substitute_requests FOR SELECT TO authenticated
  USING (institution_id = private.get_institution_id() AND (private.get_user_role() = 'admin'::public.user_role OR (private.get_user_role() = 'faculty'::public.user_role AND (requester_id = (select auth.uid()) OR substitute_id = (select auth.uid())))));
CREATE POLICY "sub_requests_insert" ON public.substitute_requests FOR INSERT TO authenticated
  WITH CHECK (institution_id = private.get_institution_id() AND (private.get_user_role() = 'admin'::public.user_role OR (private.get_user_role() = 'faculty'::public.user_role AND requester_id = (select auth.uid()))));
CREATE POLICY "sub_requests_update" ON public.substitute_requests FOR UPDATE TO authenticated
  USING (institution_id = private.get_institution_id() AND (private.get_user_role() = 'admin'::public.user_role OR (private.get_user_role() = 'faculty'::public.user_role AND (requester_id = (select auth.uid()) OR substitute_id = (select auth.uid())))))
  WITH CHECK (institution_id = private.get_institution_id() AND (private.get_user_role() = 'admin'::public.user_role OR (private.get_user_role() = 'faculty'::public.user_role AND (requester_id = (select auth.uid()) OR substitute_id = (select auth.uid())))));
CREATE POLICY "sub_requests_delete" ON public.substitute_requests FOR DELETE TO authenticated
  USING (institution_id = private.get_institution_id() AND (private.get_user_role() = 'admin'::public.user_role OR (private.get_user_role() = 'faculty'::public.user_role AND requester_id = (select auth.uid()))));

-- substitutions
CREATE POLICY "substitutions_select" ON public.substitutions FOR SELECT TO authenticated
  USING (institution_id = private.get_institution_id());
CREATE POLICY "substitutions_insert" ON public.substitutions FOR INSERT TO authenticated
  WITH CHECK (institution_id = private.get_institution_id() AND (private.get_user_role() = 'admin'::public.user_role OR (private.get_user_role() = 'faculty'::public.user_role AND EXISTS (SELECT 1 FROM public.substitute_requests sr WHERE sr.id = substitute_request_id AND sr.institution_id = private.get_institution_id() AND sr.substitute_id = (select auth.uid()) AND sr.status = 'accepted'))));
CREATE POLICY "substitutions_admin_update" ON public.substitutions FOR UPDATE TO authenticated
  USING (institution_id = private.get_institution_id() AND private.get_user_role() = 'admin'::public.user_role)
  WITH CHECK (institution_id = private.get_institution_id() AND private.get_user_role() = 'admin'::public.user_role);
CREATE POLICY "substitutions_admin_delete" ON public.substitutions FOR DELETE TO authenticated
  USING (institution_id = private.get_institution_id() AND private.get_user_role() = 'admin'::public.user_role);

-- notifications
CREATE POLICY "notifications_select" ON public.notifications FOR SELECT TO authenticated
  USING (recipient_id = (select auth.uid()) OR sender_id = (select auth.uid()));
CREATE POLICY "notifications_insert" ON public.notifications FOR INSERT TO authenticated
  WITH CHECK (sender_id = (select auth.uid()) AND (recipient_id = (select auth.uid()) OR private.same_institution(recipient_id)));
CREATE POLICY "notifications_update" ON public.notifications FOR UPDATE TO authenticated
  USING (recipient_id = (select auth.uid())) WITH CHECK (recipient_id = (select auth.uid()));
CREATE POLICY "notifications_delete" ON public.notifications FOR DELETE TO authenticated
  USING (recipient_id = (select auth.uid()));

-- ── Atomic RPC Functions ────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.get_institution_colleagues()
RETURNS TABLE (id uuid, full_name text, role public.user_role)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT p.id, p.full_name, p.role
  FROM public.profiles p
  WHERE private.get_institution_id() IS NOT NULL
    AND p.institution_id = private.get_institution_id()
  ORDER BY p.full_name ASC;
$$;

CREATE OR REPLACE FUNCTION public.bootstrap_institution_admin(
  p_name text,
  p_days_active jsonb DEFAULT '["Mon","Tue","Wed","Thu","Fri"]'::jsonb,
  p_time_slots jsonb DEFAULT '[8,9,10,11,12,13,14,15,16]'::jsonb,
  p_lunch_slot jsonb DEFAULT '{"Mon":13,"Tue":13,"Wed":13,"Thu":13,"Fri":13}'::jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_existing_inst uuid;
  v_new_inst_id uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  SELECT institution_id INTO v_existing_inst FROM public.profiles WHERE id = v_uid;
  IF v_existing_inst IS NOT NULL THEN RAISE EXCEPTION 'User already belongs to an institution'; END IF;
  IF NULLIF(trim(COALESCE(p_name, '')), '') IS NULL THEN RAISE EXCEPTION 'Institution name is required'; END IF;
  INSERT INTO public.institutions (name, days_active, time_slots, lunch_slot)
  VALUES (trim(p_name), p_days_active, p_time_slots, p_lunch_slot)
  RETURNING id INTO v_new_inst_id;
  UPDATE public.profiles SET institution_id = v_new_inst_id, role = 'admin'::public.user_role WHERE id = v_uid;
  RETURN v_new_inst_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_active_timetable(p_timetable_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_inst_id uuid := private.get_institution_id();
  v_role public.user_role := private.get_user_role();
BEGIN
  IF v_inst_id IS NULL OR v_role IS DISTINCT FROM 'admin'::public.user_role THEN RAISE EXCEPTION 'Admin privileges required'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.generated_timetables WHERE id = p_timetable_id AND institution_id = v_inst_id) THEN RAISE EXCEPTION 'Timetable not found'; END IF;
  UPDATE public.generated_timetables SET is_active = false WHERE institution_id = v_inst_id AND is_active = true;
  UPDATE public.generated_timetables SET is_active = true WHERE id = p_timetable_id AND institution_id = v_inst_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.publish_generated_timetable(
  p_matrix_data jsonb,
  p_status text DEFAULT 'success'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_inst_id uuid := private.get_institution_id();
  v_role public.user_role := private.get_user_role();
  v_new_id uuid;
BEGIN
  IF v_inst_id IS NULL OR v_role IS DISTINCT FROM 'admin'::public.user_role THEN RAISE EXCEPTION 'Admin privileges required'; END IF;
  UPDATE public.generated_timetables SET is_active = false WHERE institution_id = v_inst_id AND is_active = true;
  INSERT INTO public.generated_timetables (institution_id, is_active, matrix_data, status)
  VALUES (v_inst_id, true, COALESCE(p_matrix_data, '{}'::jsonb), COALESCE(p_status, 'success'))
  RETURNING id INTO v_new_id;
  RETURN v_new_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.apply_constraint_template(p_template_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_inst_id uuid := private.get_institution_id();
  v_role public.user_role := private.get_user_role();
  v_snapshot jsonb;
  v_room jsonb;
  v_fac jsonb;
  v_wl jsonb;
  v_old_fac_id text;
  v_new_fac_id uuid;
  v_fac_map jsonb := '{}'::jsonb;
  v_mapped_fac_id uuid;
BEGIN
  IF v_inst_id IS NULL OR v_role IS DISTINCT FROM 'admin'::public.user_role THEN RAISE EXCEPTION 'Admin privileges required'; END IF;
  SELECT snapshot INTO v_snapshot FROM public.constraint_templates WHERE id = p_template_id AND institution_id = v_inst_id;
  IF v_snapshot IS NULL THEN RAISE EXCEPTION 'Template not found'; END IF;
  DELETE FROM public.workloads WHERE institution_id = v_inst_id;
  DELETE FROM public.faculty_settings WHERE institution_id = v_inst_id;
  DELETE FROM public.rooms WHERE institution_id = v_inst_id;
  IF jsonb_typeof(v_snapshot->'rooms') = 'array' THEN
    FOR v_room IN SELECT * FROM jsonb_array_elements(v_snapshot->'rooms') LOOP
      INSERT INTO public.rooms (institution_id, name, type, capacity, tags, is_archived)
      VALUES (v_inst_id, COALESCE(v_room->>'name', 'Room'), COALESCE(v_room->>'type', 'Classroom'), GREATEST(1, COALESCE((v_room->>'capacity')::integer, 60)), COALESCE(v_room->'tags', '[]'::jsonb), COALESCE((v_room->>'is_archived')::boolean, false));
    END LOOP;
  END IF;
  IF jsonb_typeof(v_snapshot->'faculty') = 'array' THEN
    FOR v_fac IN SELECT * FROM jsonb_array_elements(v_snapshot->'faculty') LOOP
      v_old_fac_id := v_fac->>'id';
      INSERT INTO public.faculty_settings (institution_id, profile_id, name, faculty_csv_id, max_load_hrs, max_continuous_hrs, shift_hours, blocked_slots, class_teacher_for, is_archived)
      VALUES (v_inst_id, NULLIF(v_fac->>'profile_id', '')::uuid, COALESCE(v_fac->>'name', 'Faculty'), NULLIF(v_fac->>'faculty_csv_id', ''), GREATEST(1, COALESCE((v_fac->>'max_load_hrs')::integer, 20)), LEAST(GREATEST(1, COALESCE((v_fac->>'max_load_hrs')::integer, 20)), GREATEST(1, COALESCE((v_fac->>'max_continuous_hrs')::integer, 3))), COALESCE(v_fac->'shift_hours', '[8,9,10,11,12,13,14,15]'::jsonb), COALESCE(v_fac->'blocked_slots', '[]'::jsonb), NULLIF(v_fac->>'class_teacher_for', ''), COALESCE((v_fac->>'is_archived')::boolean, false))
      RETURNING id INTO v_new_fac_id;
      IF v_old_fac_id IS NOT NULL THEN
        v_fac_map := jsonb_set(v_fac_map, ARRAY[v_old_fac_id], to_jsonb(v_new_fac_id::text), true);
      END IF;
    END LOOP;
  END IF;
  IF jsonb_typeof(v_snapshot->'workloads') = 'array' THEN
    FOR v_wl IN SELECT * FROM jsonb_array_elements(v_snapshot->'workloads') LOOP
      v_old_fac_id := v_wl->>'faculty_id';
      v_mapped_fac_id := NULLIF(v_fac_map->>v_old_fac_id, '')::uuid;
      IF v_mapped_fac_id IS NULL THEN RAISE EXCEPTION 'Template workload references unknown faculty_id: %', COALESCE(v_old_fac_id, 'NULL'); END IF;
      INSERT INTO public.workloads (institution_id, faculty_id, subject_code, type, target_groups, weekly_hours, consecutive_hours, required_tags, min_room_capacity, is_online)
      VALUES (v_inst_id, v_mapped_fac_id, COALESCE(v_wl->>'subject_code', 'SUBJECT'), (CASE lower(COALESCE(v_wl->>'type', 'theory')) WHEN 'lab' THEN 'Lab' WHEN 'practical' THEN 'Lab' WHEN 'tutorial' THEN 'Tutorial' ELSE 'Theory' END)::public.class_type, COALESCE(v_wl->'target_groups', '[]'::jsonb), GREATEST(1, COALESCE((v_wl->>'weekly_hours')::integer, 2)), LEAST(GREATEST(1, COALESCE((v_wl->>'weekly_hours')::integer, 2)), GREATEST(1, COALESCE((v_wl->>'consecutive_hours')::integer, 1))), COALESCE(v_wl->'required_tags', '[]'::jsonb), NULLIF(v_wl->>'min_room_capacity', '')::integer, COALESCE((v_wl->>'is_online')::boolean, false));
    END LOOP;
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_institution_colleagues() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.bootstrap_institution_admin(text, jsonb, jsonb, jsonb) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.set_active_timetable(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.publish_generated_timetable(jsonb, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.apply_constraint_template(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_institution_colleagues() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.bootstrap_institution_admin(text, jsonb, jsonb, jsonb) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.set_active_timetable(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.publish_generated_timetable(jsonb, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.apply_constraint_template(uuid) TO authenticated, service_role;
