-- Staging preview only. No legacy roles, records or storage policies change.
BEGIN;
CREATE TABLE temple_private.permission_catalog (
  permission_key text PRIMARY KEY
);
INSERT INTO temple_private.permission_catalog(permission_key) VALUES
 ('thal.view'), ('thal.manage'), ('finance.manage'), ('gallery.upload'),
 ('gallery.manage'), ('gallery.approve'), ('yuva_sabha.view'), ('yuva_sabha.manage'),
 ('ladies_sabha.manage'), ('calendar.manage'), ('library.manage'),
 ('announcements.manage'), ('daily_darshan.manage');
CREATE TABLE temple_private.member_permission_grants (
  auth_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  permission_key text NOT NULL REFERENCES temple_private.permission_catalog(permission_key),
  granted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(auth_user_id, permission_key)
);
-- Retain the history even if a target Auth account is later removed.
CREATE TABLE temple_private.permission_change_log (
  change_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_member_id text NOT NULL,
  target_member_id text NOT NULL,
  permission_key text NOT NULL REFERENCES temple_private.permission_catalog(permission_key),
  action text NOT NULL CHECK(action IN ('grant','revoke')),
  changed_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE temple_private.permission_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE temple_private.member_permission_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE temple_private.permission_change_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE temple_private.permission_catalog,
 temple_private.member_permission_grants, temple_private.permission_change_log
 FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON SEQUENCE temple_private.permission_change_log_change_id_seq
 FROM PUBLIC, anon, authenticated, service_role;

-- Used by future verified module endpoints on every protected operation.
-- No implicit owner bypass: owner endpoints must require Google + MFA separately.
CREATE FUNCTION public.verified_member_permissions(p_auth_user_id uuid, p_session_id uuid)
RETURNS text[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT coalesce(array_agg(g.permission_key ORDER BY g.permission_key), ARRAY[]::text[])
 FROM temple_private.member_permission_grants g
 JOIN public.members m ON m.auth_user_id=g.auth_user_id
 JOIN auth.users u ON u.id=g.auth_user_id
 JOIN auth.sessions s ON s.user_id=u.id AND s.id=p_session_id
 WHERE u.id=p_auth_user_id AND m.account_status='active' AND NOT m.is_deleted
   AND u.email IS NOT NULL AND u.email_confirmed_at IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM temple_private.supreme_owner o WHERE o.auth_user_id=u.id);
$$;
CREATE FUNCTION public.verified_member_has_permission(p_auth_user_id uuid, p_session_id uuid, p_permission_key text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT coalesce(p_permission_key=ANY(public.verified_member_permissions(p_auth_user_id,p_session_id)),false);
$$;

-- Owner-only RPCs. The Edge Function additionally validates the signed JWT
-- authentication methods and fresh authenticator verification on writes.
CREATE FUNCTION public.admin_permission_directory(p_actor uuid, p_session uuid, p_search text, p_offset integer)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_search text := lower(btrim(coalesce(p_search,''))); v_result jsonb;
BEGIN
 IF public.verified_owner_status(p_actor,p_session) IS NOT TRUE THEN
   RAISE EXCEPTION 'Owner authorization required' USING ERRCODE='42501';
 END IF;
 IF char_length(v_search)>100 OR p_offset IS NULL OR p_offset<0 OR p_offset>1000000 THEN
   RAISE EXCEPTION 'Invalid search';
 END IF;
 WITH candidates AS (
  SELECT m.member_id,m.full_name,m.account_status,m.auth_user_id
  FROM public.members m JOIN auth.users u ON u.id=m.auth_user_id
  WHERE NOT m.is_deleted AND m.auth_user_id<>p_actor
    AND u.email IS NOT NULL AND u.email_confirmed_at IS NOT NULL
    AND (v_search='' OR strpos(lower(m.full_name),v_search)>0 OR strpos(lower(m.member_id),v_search)>0)
 ), page AS (
  SELECT c.member_id,c.full_name,c.account_status,
    coalesce((SELECT jsonb_agg(g.permission_key ORDER BY g.permission_key)
       FROM temple_private.member_permission_grants g WHERE g.auth_user_id=c.auth_user_id),'[]'::jsonb) AS permissions
  FROM candidates c ORDER BY c.member_id LIMIT 20 OFFSET p_offset
 )
 SELECT jsonb_build_object(
   'members',coalesce((SELECT jsonb_agg(to_jsonb(page) ORDER BY page.member_id) FROM page),'[]'::jsonb),
   'total',(SELECT count(*) FROM candidates),
   'catalog',(SELECT jsonb_agg(permission_key ORDER BY permission_key) FROM temple_private.permission_catalog)
 ) INTO v_result;
 RETURN v_result;
END; $$;

CREATE FUNCTION public.admin_permission_set(p_actor uuid,p_session uuid,p_target_member_id text,p_permission_key text,p_enabled boolean)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_target uuid; v_actor_member text; v_status text; v_changed integer;
BEGIN
 IF public.verified_owner_status(p_actor,p_session) IS NOT TRUE THEN
   RAISE EXCEPTION 'Owner authorization required' USING ERRCODE='42501';
 END IF;
 IF p_enabled IS NULL OR NOT EXISTS(SELECT 1 FROM temple_private.permission_catalog c WHERE c.permission_key=p_permission_key) THEN
   RAISE EXCEPTION 'Invalid permission';
 END IF;
 SELECT m.member_id INTO STRICT v_actor_member FROM public.members m WHERE m.auth_user_id=p_actor;
 -- Serialize operations for a target; exclude the owner, legacy-only,
 -- unconfirmed and deleted records. Suspended members may only be revoked.
 SELECT m.auth_user_id,m.account_status::text INTO STRICT v_target,v_status
 FROM public.members m JOIN auth.users u ON u.id=m.auth_user_id
 WHERE m.member_id=p_target_member_id AND m.auth_user_id<>p_actor
   AND NOT m.is_deleted AND u.email IS NOT NULL AND u.email_confirmed_at IS NOT NULL
 FOR UPDATE OF m;
 IF p_enabled AND v_status<>'active' THEN RAISE EXCEPTION 'Inactive member'; END IF;
 IF p_enabled THEN
   INSERT INTO temple_private.member_permission_grants(auth_user_id,permission_key)
     VALUES(v_target,p_permission_key) ON CONFLICT DO NOTHING;
 ELSE
   DELETE FROM temple_private.member_permission_grants
     WHERE auth_user_id=v_target AND permission_key=p_permission_key;
 END IF;
 GET DIAGNOSTICS v_changed=ROW_COUNT;
 IF v_changed>0 THEN
   INSERT INTO temple_private.permission_change_log(actor_member_id,target_member_id,permission_key,action)
     VALUES(v_actor_member,p_target_member_id,p_permission_key,CASE WHEN p_enabled THEN 'grant' ELSE 'revoke' END);
 END IF;
 RETURN jsonb_build_object('changed',v_changed>0,'enabled',p_enabled);
END; $$;

CREATE FUNCTION public.admin_permission_history(p_actor uuid,p_session uuid,p_offset integer)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 IF public.verified_owner_status(p_actor,p_session) IS NOT TRUE THEN
   RAISE EXCEPTION 'Owner authorization required' USING ERRCODE='42501';
 END IF;
 IF p_offset IS NULL OR p_offset<0 OR p_offset>1000000 THEN RAISE EXCEPTION 'Invalid offset'; END IF;
 RETURN jsonb_build_object(
  'entries',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.change_id DESC)
   FROM (SELECT change_id,actor_member_id,target_member_id,permission_key,action,changed_at
     FROM temple_private.permission_change_log ORDER BY change_id DESC LIMIT 50 OFFSET p_offset) x),'[]'::jsonb),
  'total',(SELECT count(*) FROM temple_private.permission_change_log));
END; $$;

REVOKE ALL ON FUNCTION public.verified_member_permissions(uuid,uuid),
 public.verified_member_has_permission(uuid,uuid,text),
 public.admin_permission_directory(uuid,uuid,text,integer),
 public.admin_permission_set(uuid,uuid,text,text,boolean),
 public.admin_permission_history(uuid,uuid,integer)
 FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verified_member_permissions(uuid,uuid),
 public.verified_member_has_permission(uuid,uuid,text),
 public.admin_permission_directory(uuid,uuid,text,integer),
 public.admin_permission_set(uuid,uuid,text,text,boolean),
 public.admin_permission_history(uuid,uuid,integer)
 TO service_role;
COMMIT;
