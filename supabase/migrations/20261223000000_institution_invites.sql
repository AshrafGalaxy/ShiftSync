-- Phase A.1: Role-Locked Institution Invite Links
-- Creates public.institution_invites (storing SHA-256 token hashes only),
-- strict admin-only tenant RLS, FK covering indexes, and the atomic
-- service-role-only redeem_institution_invite RPC.

CREATE TABLE IF NOT EXISTS public.institution_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES public.institutions(id) ON DELETE CASCADE,
  role public.user_role NOT NULL CHECK (
    role IN ('faculty'::public.user_role, 'student'::public.user_role)
  ),
  token_hash text NOT NULL UNIQUE CHECK (char_length(token_hash) = 64),
  email text CHECK (email IS NULL OR position('@' IN email) > 1),
  batch_group text,
  max_uses integer NOT NULL DEFAULT 1 CHECK (max_uses > 0 AND max_uses <= 500),
  uses_count integer NOT NULL DEFAULT 0 CHECK (uses_count >= 0 AND uses_count <= max_uses),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_institution_invites_institution_id
  ON public.institution_invites (institution_id);

CREATE INDEX IF NOT EXISTS idx_institution_invites_created_by
  ON public.institution_invites (created_by);

CREATE INDEX IF NOT EXISTS idx_institution_invites_active_lookup
  ON public.institution_invites (institution_id, expires_at)
  WHERE revoked_at IS NULL;

ALTER TABLE public.institution_invites ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "invites_admin_select" ON public.institution_invites;
CREATE POLICY "invites_admin_select"
  ON public.institution_invites
  FOR SELECT
  TO authenticated
  USING (
    institution_id = private.get_institution_id()
    AND private.get_user_role() = 'admin'::public.user_role
  );

DROP POLICY IF EXISTS "invites_admin_insert" ON public.institution_invites;
CREATE POLICY "invites_admin_insert"
  ON public.institution_invites
  FOR INSERT
  TO authenticated
  WITH CHECK (
    institution_id = private.get_institution_id()
    AND private.get_user_role() = 'admin'::public.user_role
    AND role IN ('faculty'::public.user_role, 'student'::public.user_role)
    AND created_by = (select auth.uid())
  );

DROP POLICY IF EXISTS "invites_admin_update" ON public.institution_invites;
CREATE POLICY "invites_admin_update"
  ON public.institution_invites
  FOR UPDATE
  TO authenticated
  USING (
    institution_id = private.get_institution_id()
    AND private.get_user_role() = 'admin'::public.user_role
  )
  WITH CHECK (
    institution_id = private.get_institution_id()
    AND private.get_user_role() = 'admin'::public.user_role
    AND role IN ('faculty'::public.user_role, 'student'::public.user_role)
  );

DROP POLICY IF EXISTS "invites_admin_delete" ON public.institution_invites;
CREATE POLICY "invites_admin_delete"
  ON public.institution_invites
  FOR DELETE
  TO authenticated
  USING (
    institution_id = private.get_institution_id()
    AND private.get_user_role() = 'admin'::public.user_role
  );

-- Atomic invite redemption RPC (service_role only).
-- Uses FOR UPDATE row locking to prevent concurrent double-redemption.
CREATE OR REPLACE FUNCTION public.redeem_institution_invite(
  p_token_hash text,
  p_user_id uuid,
  p_user_email text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'private', 'public'
AS $$
DECLARE
  v_invite public.institution_invites%ROWTYPE;
  v_profile public.profiles%ROWTYPE;
  v_now timestamptz := timezone('utc'::text, now());
BEGIN
  IF p_token_hash IS NULL OR char_length(p_token_hash) <> 64 THEN
    RAISE EXCEPTION 'Invalid invite token' USING ERRCODE = '22023';
  END IF;

  SELECT *
    INTO v_invite
    FROM public.institution_invites
   WHERE token_hash = p_token_hash
     FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invite link not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_invite.revoked_at IS NOT NULL THEN
    RAISE EXCEPTION 'Invite link has been revoked' USING ERRCODE = 'P0001';
  END IF;

  IF v_invite.expires_at <= v_now THEN
    RAISE EXCEPTION 'Invite link has expired' USING ERRCODE = 'P0001';
  END IF;

  IF v_invite.uses_count >= v_invite.max_uses THEN
    RAISE EXCEPTION 'Invite link has reached its maximum uses' USING ERRCODE = 'P0001';
  END IF;

  IF v_invite.email IS NOT NULL THEN
    IF p_user_email IS NULL OR lower(btrim(p_user_email)) <> lower(btrim(v_invite.email)) THEN
      RAISE EXCEPTION 'Invite link is locked to a different email address' USING ERRCODE = '42501';
    END IF;
  END IF;

  SELECT *
    INTO v_profile
    FROM public.profiles
   WHERE id = p_user_id
     FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_profile.institution_id IS NOT NULL AND v_profile.institution_id <> v_invite.institution_id THEN
    RAISE EXCEPTION 'Account already belongs to another institution' USING ERRCODE = '42501';
  END IF;

  IF v_profile.institution_id = v_invite.institution_id AND v_profile.role = 'admin'::public.user_role THEN
    RAISE EXCEPTION 'Administrators cannot redeem faculty or student invite links' USING ERRCODE = '42501';
  END IF;

  UPDATE public.institution_invites
     SET uses_count = uses_count + 1
   WHERE id = v_invite.id;

  UPDATE public.profiles
     SET institution_id = v_invite.institution_id,
         role = v_invite.role,
         batch_group = COALESCE(NULLIF(btrim(v_invite.batch_group), ''), batch_group)
   WHERE id = p_user_id;

  RETURN jsonb_build_object(
    'invite_id', v_invite.id,
    'institution_id', v_invite.institution_id,
    'role', v_invite.role,
    'batch_group', v_invite.batch_group
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.redeem_institution_invite(text, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.redeem_institution_invite(text, uuid, text) TO service_role;
