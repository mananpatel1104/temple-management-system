-- Phase 1B staging compatibility. Apply only after reviewing migrations
-- 0002–0011 and the target database. No existing data is deleted.
-- New Supabase projects may not grant service_role access automatically.
BEGIN;
GRANT USAGE ON SCHEMA public TO service_role;
REVOKE ALL PRIVILEGES ON TABLE
  public.announcements,
  public.audit_logs,
  public.gallery_albums,
  public.gallery_photos,
  public.katha_archive,
  public.live_stream_config,
  public.members,
  public.notifications,
  public.role_change_history,
  public.roles,
  public.saturday_katha_schedule
  FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.announcements,
  public.audit_logs,
  public.gallery_albums,
  public.gallery_photos,
  public.katha_archive,
  public.live_stream_config,
  public.members,
  public.notifications,
  public.role_change_history,
  public.roles,
  public.saturday_katha_schedule
  TO service_role;
REVOKE ALL PRIVILEGES ON SEQUENCE
  public.member_id_seq,
  public.roles_role_id_seq,
  public.role_change_history_history_id_seq,
  public.audit_logs_audit_id_seq
  FROM PUBLIC, anon, authenticated;
GRANT USAGE, SELECT ON SEQUENCE
  public.member_id_seq,
  public.roles_role_id_seq,
  public.role_change_history_history_id_seq,
  public.audit_logs_audit_id_seq
  TO service_role;

-- Trigger functions are not API entry points.
REVOKE EXECUTE ON FUNCTION public.touch_updated_at(),
  public.announcements_sync_status(), public.trg_dispatch_announcement_notifications()
  FROM PUBLIC, anon, authenticated;

-- Preflight on the new test project showed service_role has auth schema
-- USAGE but cannot SELECT auth.users. Do NOT grant direct SELECT on that
-- sensitive table. The sole elevated operation is a boolean lookup, in a
-- non-exposed private schema with a fixed empty search path.
CREATE SCHEMA temple_private;
REVOKE ALL ON SCHEMA temple_private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA temple_private TO service_role;
CREATE FUNCTION temple_private.is_confirmed_email(p_auth_user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM auth.users AS u
    WHERE u.id = p_auth_user_id
      AND u.email IS NOT NULL
      AND u.email_confirmed_at IS NOT NULL
  );
$$;
REVOKE ALL ON FUNCTION temple_private.is_confirmed_email(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION temple_private.is_confirmed_email(uuid) TO service_role;

-- Keep member creation SECURITY INVOKER and the server-derived UUID,
-- validation, devotee-only role, unique identity and status checks intact.
CREATE OR REPLACE FUNCTION public.create_verified_member(
  p_auth_user_id uuid, p_full_name text, p_mobile_number text, p_preferred_language text
) RETURNS text
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, public
AS $$
DECLARE
  v_member_id text;
BEGIN
  IF NOT temple_private.is_confirmed_email(p_auth_user_id) THEN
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
REVOKE ALL ON FUNCTION public.create_verified_member(uuid,text,text,text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_verified_member(uuid,text,text,text) TO service_role;
COMMIT;
