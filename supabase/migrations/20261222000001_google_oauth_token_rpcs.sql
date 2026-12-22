-- Service-role-only RPC helpers for private.google_oauth_tokens
CREATE OR REPLACE FUNCTION public.upsert_google_oauth_token(
  p_user_id uuid,
  p_refresh_token text,
  p_scope text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'private', 'public'
AS $$
BEGIN
  INSERT INTO private.google_oauth_tokens (user_id, refresh_token, scope, updated_at)
  VALUES (p_user_id, p_refresh_token, p_scope, timezone('utc'::text, now()))
  ON CONFLICT (user_id) DO UPDATE
    SET refresh_token = EXCLUDED.refresh_token,
        scope = COALESCE(EXCLUDED.scope, private.google_oauth_tokens.scope),
        updated_at = timezone('utc'::text, now());
END;
$$;

CREATE OR REPLACE FUNCTION public.get_google_oauth_token(p_user_id uuid)
RETURNS text
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'private', 'public'
AS $$
  SELECT refresh_token FROM private.google_oauth_tokens WHERE user_id = p_user_id;
$$;

CREATE OR REPLACE FUNCTION public.delete_google_oauth_token(p_user_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'private', 'public'
AS $$
  DELETE FROM private.google_oauth_tokens WHERE user_id = p_user_id;
$$;

REVOKE EXECUTE ON FUNCTION public.upsert_google_oauth_token(uuid, text, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_google_oauth_token(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.delete_google_oauth_token(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_google_oauth_token(uuid, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_google_oauth_token(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.delete_google_oauth_token(uuid) TO service_role;
