-- STAGING ONLY, until live schema and earlier migrations are reconciled.
-- Existing members remain intact, including test records and their history.
BEGIN;
ALTER TABLE public.members
  ADD COLUMN auth_user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE RESTRICT;
ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;

-- No authenticated/anon policies are added. Access stays behind a verified
-- Edge Function. The caller cannot choose a role or attach an existing row.
CREATE FUNCTION public.create_verified_member(
  p_auth_user_id uuid, p_full_name text, p_mobile_number text, p_preferred_language text
) RETURNS text
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, public
AS $$
DECLARE
  v_member_id text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = p_auth_user_id
      AND email IS NOT NULL AND email_confirmed_at IS NOT NULL) THEN
    RAISE EXCEPTION 'Verified email required';
  END IF;
  IF char_length(btrim(coalesce(p_full_name, ''))) NOT BETWEEN 1 AND 100
     OR char_length(coalesce(p_mobile_number, '')) > 30
     OR p_preferred_language IS NULL OR p_preferred_language NOT IN ('gu','hi','en') THEN
    RAISE EXCEPTION 'Invalid profile';
  END IF;
  INSERT INTO public.members (member_id, full_name, mobile_number, role_id,
    preferred_language, auth_user_id)
  VALUES (public.generate_member_id(), btrim(p_full_name), nullif(btrim(p_mobile_number), ''),
    (SELECT role_id FROM public.roles WHERE role_key = 'devotee'),
    p_preferred_language, p_auth_user_id)
  ON CONFLICT (auth_user_id) DO NOTHING;
  SELECT member_id INTO v_member_id FROM public.members
    WHERE auth_user_id = p_auth_user_id AND account_status = 'active' AND NOT is_deleted;
  IF v_member_id IS NULL THEN RAISE EXCEPTION 'Account unavailable'; END IF;
  RETURN v_member_id;
END;
$$;
REVOKE ALL ON FUNCTION public.create_verified_member(uuid,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_verified_member(uuid,text,text,text) TO service_role;
COMMIT;
