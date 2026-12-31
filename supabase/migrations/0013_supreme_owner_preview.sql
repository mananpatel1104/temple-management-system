-- Additive, opt-in owner preview. No legacy roles or permissions are changed.
BEGIN;
CREATE TABLE temple_private.supreme_owner (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  auth_user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE RESTRICT,
  designated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE temple_private.supreme_owner ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE temple_private.supreme_owner FROM PUBLIC, anon, authenticated, service_role;

-- Do not expose identities or an owner-changing RPC. The only API operation
-- is a boolean, evaluated again on every protected request.
CREATE FUNCTION public.verified_owner_status(p_auth_user_id uuid, p_session_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM temple_private.supreme_owner AS o
    JOIN public.members AS m ON m.auth_user_id = o.auth_user_id
    JOIN auth.users AS u ON u.id = o.auth_user_id
    JOIN auth.sessions AS s ON s.id = p_session_id AND s.user_id = u.id
    WHERE o.singleton AND u.id = p_auth_user_id
      AND m.account_status = 'active' AND NOT m.is_deleted
      AND u.email IS NOT NULL AND u.email_confirmed_at IS NOT NULL
      AND EXISTS (SELECT 1 FROM auth.identities AS i WHERE i.user_id = u.id AND i.provider = 'google')
      AND NOT EXISTS (SELECT 1 FROM auth.identities AS i WHERE i.user_id = u.id AND i.provider NOT IN ('google', 'email'))
  );
$$;
REVOKE ALL ON FUNCTION public.verified_owner_status(uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verified_owner_status(uuid,uuid) TO service_role;
COMMIT;
