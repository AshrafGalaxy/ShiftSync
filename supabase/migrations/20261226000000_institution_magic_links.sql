-- Phase B.1: Domain-Verified Magic Links configuration on institutions
-- Adds allowed_email_domains and magic_link_enabled, enforces that magic links
-- require at least one configured domain, and adds a service-role-only lookup RPC.

ALTER TABLE public.institutions
  ADD COLUMN IF NOT EXISTS allowed_email_domains text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS magic_link_enabled boolean NOT NULL DEFAULT false;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conname = 'institutions_magic_link_requires_domain'
       AND conrelid = 'public.institutions'::regclass
  ) THEN
    ALTER TABLE public.institutions
      ADD CONSTRAINT institutions_magic_link_requires_domain
      CHECK (NOT magic_link_enabled OR cardinality(allowed_email_domains) > 0);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_institutions_allowed_email_domains
  ON public.institutions USING gin (allowed_email_domains)
  WHERE magic_link_enabled = true;

-- Service-role-only lookup used by POST /api/auth/magic-link to verify whether
-- a requested email domain belongs to an institution with magic links enabled.
CREATE OR REPLACE FUNCTION public.lookup_magic_link_institution(p_domain text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT jsonb_build_object(
    'id', i.id,
    'name', i.name
  )
    FROM public.institutions i
   WHERE i.magic_link_enabled = true
     AND lower(btrim(p_domain)) = ANY(i.allowed_email_domains)
   LIMIT 1;
$$;

REVOKE EXECUTE ON FUNCTION public.lookup_magic_link_institution(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lookup_magic_link_institution(text) TO service_role;
