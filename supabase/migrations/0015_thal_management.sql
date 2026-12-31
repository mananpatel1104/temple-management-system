-- Phase 2A: fixed Gregorian day-of-month Thal roster with historical versions.
-- All contacts, links and schedule data remain private. No existing tables change.
BEGIN;
CREATE TABLE temple_private.thal_families (
  family_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE temple_private.thal_family_versions (
  family_id uuid NOT NULL REFERENCES temple_private.thal_families(family_id),
  effective_from date NOT NULL,
  family_name text NOT NULL CHECK(char_length(btrim(family_name)) BETWEEN 1 AND 100),
  contact_name text NOT NULL CHECK(char_length(btrim(contact_name)) BETWEEN 1 AND 100),
  mobile text NOT NULL CHECK(mobile ~ '^\+?[0-9]{8,15}$'),
  alternate_mobile text CHECK(alternate_mobile IS NULL OR alternate_mobile ~ '^\+?[0-9]{8,15}$'),
  active boolean NOT NULL DEFAULT true,
  PRIMARY KEY(family_id,effective_from)
);
CREATE TABLE temple_private.thal_assignments (
  day_of_month smallint NOT NULL CHECK(day_of_month BETWEEN 1 AND 31),
  effective_from date NOT NULL,
  family_id uuid REFERENCES temple_private.thal_families(family_id),
  PRIMARY KEY(day_of_month,effective_from)
);
CREATE TABLE temple_private.thal_family_links (
  family_id uuid NOT NULL REFERENCES temple_private.thal_families(family_id),
  auth_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  PRIMARY KEY(family_id,auth_user_id)
);
CREATE TABLE temple_private.thal_overrides (
  thal_date date PRIMARY KEY,
  replacement_name text NOT NULL CHECK(char_length(btrim(replacement_name)) BETWEEN 1 AND 100),
  replacement_mobile text CHECK(replacement_mobile IS NULL OR replacement_mobile ~ '^\+?[0-9]{8,15}$'),
  recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE temple_private.thal_changes (
  change_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_member_id text NOT NULL,
  action text NOT NULL CHECK(action IN ('family_save','assignment','link','unlink','replacement','clear_replacement','record_yesterday')),
  family_id uuid,
  day_of_month smallint,
  thal_date date,
  target_member_id text,
  changed_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE temple_private.thal_families ENABLE ROW LEVEL SECURITY;
ALTER TABLE temple_private.thal_family_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE temple_private.thal_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE temple_private.thal_family_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE temple_private.thal_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE temple_private.thal_changes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE temple_private.thal_families,temple_private.thal_family_versions,temple_private.thal_assignments,
 temple_private.thal_family_links,temple_private.thal_overrides,temple_private.thal_changes
 FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON SEQUENCE temple_private.thal_changes_change_id_seq FROM PUBLIC,anon,authenticated,service_role;

-- A volatile family name/contact is resolved as of the actual calendar day.
CREATE FUNCTION temple_private.thal_family_on(p_family uuid,p_date date)
RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT to_jsonb(v) FROM temple_private.thal_family_versions v
 WHERE v.family_id=p_family AND v.effective_from<=p_date
 ORDER BY v.effective_from DESC LIMIT 1;
$$;
CREATE FUNCTION temple_private.thal_slot_on(p_day integer,p_date date)
RETURNS uuid LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT a.family_id FROM temple_private.thal_assignments a
 WHERE a.day_of_month=p_day AND a.effective_from<=p_date
 ORDER BY a.effective_from DESC LIMIT 1;
$$;
CREATE FUNCTION temple_private.thal_day(p_date date,p_today date,p_actor uuid,p_manager boolean)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE v_family uuid; v_profile jsonb; v_override temple_private.thal_overrides%ROWTYPE;
BEGIN
 v_family:=temple_private.thal_slot_on(extract(day from p_date)::integer,p_date);
 v_profile:=temple_private.thal_family_on(v_family,p_date);
 IF v_profile IS NOT NULL AND NOT coalesce((v_profile->>'active')::boolean,false) THEN v_profile:=NULL; END IF;
 SELECT * INTO v_override FROM temple_private.thal_overrides WHERE thal_date=p_date;
 RETURN jsonb_build_object('date',p_date,
  'assigned',CASE WHEN v_profile IS NULL THEN NULL ELSE jsonb_build_object(
   'family_id',v_family,'name',v_profile->>'family_name','contact',v_profile->>'contact_name',
   'mobile',v_profile->>'mobile','alternate_mobile',v_profile->>'alternate_mobile') END,
  'replacement',CASE WHEN v_override.thal_date IS NULL THEN NULL ELSE jsonb_build_object(
   'name',v_override.replacement_name,'mobile',v_override.replacement_mobile) END,
  'my_turn',v_profile IS NOT NULL AND EXISTS(SELECT 1 FROM temple_private.thal_family_links l WHERE l.family_id=v_family AND l.auth_user_id=p_actor),
  'can_replace',p_date>=p_today AND p_date<=p_today+366 AND (p_manager OR (v_profile IS NOT NULL AND EXISTS(
   SELECT 1 FROM temple_private.thal_family_links l WHERE l.family_id=v_family AND l.auth_user_id=p_actor))));
END; $$;
REVOKE ALL ON FUNCTION temple_private.thal_family_on(uuid,date),temple_private.thal_slot_on(integer,date),
 temple_private.thal_day(date,date,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;

-- Only the trusted Edge function may execute this RPC. User and session come
-- from a validated Auth bearer, not request JSON. Owner MFA flags are derived
-- server-side, and the database rechecks the current owner and session.
CREATE FUNCTION public.thal_preview(p_actor uuid,p_session uuid,p_owner_mfa boolean,p_owner_fresh boolean,p_action text,p_input jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_today date := timezone('Asia/Kolkata',now())::date;
 v_member text; v_is_designated boolean; v_owner boolean; v_manage boolean; v_view boolean;
 v_family uuid; v_target uuid; v_target_member text; v_day integer; v_date date; v_month date; v_profile jsonb;
 v_name text; v_contact text; v_mobile text; v_alt text; v_active boolean; v_action_count integer;
 v_return jsonb; v_existing uuid; v_offset integer;
BEGIN
 IF p_action NOT IN ('read','summary','history') THEN PERFORM pg_advisory_xact_lock(150015); END IF;
 SELECT m.member_id INTO v_member
 FROM public.members m JOIN auth.users u ON u.id=m.auth_user_id
 JOIN auth.sessions s ON s.id=p_session AND s.user_id=u.id
 WHERE m.auth_user_id=p_actor AND m.account_status='active' AND NOT m.is_deleted
   AND u.email IS NOT NULL AND u.email_confirmed_at IS NOT NULL;
 IF v_member IS NULL THEN RAISE EXCEPTION 'Verified active account required' USING ERRCODE='42501'; END IF;
 v_is_designated:=EXISTS(SELECT 1 FROM temple_private.supreme_owner o WHERE o.auth_user_id=p_actor);
 v_owner:=coalesce(p_owner_mfa,false) AND public.verified_owner_status(p_actor,p_session);
 IF v_is_designated AND NOT v_owner THEN RAISE EXCEPTION 'Owner MFA required' USING ERRCODE='42501'; END IF;
 v_manage:=v_owner OR public.verified_member_has_permission(p_actor,p_session,'thal.manage');
 v_view:=v_manage OR public.verified_member_has_permission(p_actor,p_session,'thal.view') OR EXISTS(
  SELECT 1 FROM temple_private.thal_family_links l
  WHERE l.auth_user_id=p_actor AND coalesce((temple_private.thal_family_on(l.family_id,v_today)->>'active')::boolean,false));
 IF NOT v_view THEN RAISE EXCEPTION 'Thal access required' USING ERRCODE='42501'; END IF;

 IF p_action='summary' THEN
  RETURN jsonb_build_object('today',v_today,
   'previous',temple_private.thal_day(v_today-1,v_today,p_actor,v_manage),
   'current',temple_private.thal_day(v_today,v_today,p_actor,v_manage),
   'next',temple_private.thal_day(v_today+1,v_today,p_actor,v_manage));
 END IF;
 IF p_action='read' THEN
  v_month:=coalesce((p_input->>'month')::date,date_trunc('month',v_today)::date);
  IF extract(day from v_month)<>1 OR v_month<date '2000-01-01' OR v_month>date '2100-12-01' THEN RAISE EXCEPTION 'Invalid month'; END IF;
  SELECT jsonb_build_object(
   'today',v_today,'month',v_month,'can_manage',v_manage,'is_owner',v_owner,
   'fresh_owner',v_owner AND coalesce(p_owner_fresh,false),
   'previous',temple_private.thal_day(v_today-1,v_today,p_actor,v_manage),
   'current',temple_private.thal_day(v_today,v_today,p_actor,v_manage),
   'next',temple_private.thal_day(v_today+1,v_today,p_actor,v_manage),
   'days',(SELECT jsonb_agg(temple_private.thal_day(cal_date::date,v_today,p_actor,v_manage) ORDER BY cal_date)
     FROM generate_series(v_month::timestamp,(v_month+interval '1 month - 1 day')::timestamp,interval '1 day') AS dates(cal_date))
  ) INTO v_return;
  IF v_manage THEN
   v_return:=v_return || jsonb_build_object(
    'families',coalesce((SELECT jsonb_agg(temple_private.thal_family_on(f.family_id,v_today) ORDER BY f.family_id)
      FROM temple_private.thal_families f),'[]'::jsonb),
    'slots',(SELECT jsonb_agg(jsonb_build_object('day',day_number,'family_id',temple_private.thal_slot_on(day_number,v_today)) ORDER BY day_number)
      FROM generate_series(1,31) AS days(day_number)));
  END IF;
  IF v_owner THEN
   v_return:=v_return || jsonb_build_object('links',coalesce((SELECT jsonb_agg(jsonb_build_object('family_id',l.family_id,
    'member_id',m.member_id,'full_name',m.full_name) ORDER BY m.member_id)
    FROM temple_private.thal_family_links l JOIN public.members m ON m.auth_user_id=l.auth_user_id),'[]'::jsonb));
  END IF;
  RETURN v_return;
 END IF;

 IF p_action='history' THEN
  IF NOT v_manage THEN RAISE EXCEPTION 'Manager access required' USING ERRCODE='42501'; END IF;
  v_offset:=coalesce((p_input->>'offset')::integer,0);
  IF v_offset<0 OR v_offset>1000000 THEN RAISE EXCEPTION 'Invalid offset'; END IF;
  RETURN jsonb_build_object('entries',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.change_id DESC)
    FROM(SELECT change_id,actor_member_id,action,family_id,day_of_month,thal_date,target_member_id,changed_at
      FROM temple_private.thal_changes ORDER BY change_id DESC LIMIT 50 OFFSET v_offset)x),'[]'::jsonb),
    'total',(SELECT count(*) FROM temple_private.thal_changes));
 END IF;

 -- Roster writes are serialised before authorization.
 IF p_action IN ('replacement','clear_replacement','record_yesterday') THEN
  v_date:=(p_input->>'date')::date;
  IF v_date IS NULL OR v_date>v_today+366 OR v_date<v_today-1 THEN RAISE EXCEPTION 'Invalid date'; END IF;
  v_family:=temple_private.thal_slot_on(extract(day from v_date)::integer,v_date);
  v_profile:=temple_private.thal_family_on(v_family,v_date);
  IF p_action='record_yesterday' THEN
   IF NOT v_manage OR v_date<>v_today-1 OR v_family IS NOT NULL OR EXISTS(
      SELECT 1 FROM temple_private.thal_overrides WHERE thal_date=v_date) THEN
     RAISE EXCEPTION 'Previous actual family already recorded or access denied' USING ERRCODE='42501';
   END IF;
  ELSE
   IF v_date<v_today OR NOT (v_manage OR
    (coalesce((v_profile->>'active')::boolean,false) AND EXISTS(
     SELECT 1 FROM temple_private.thal_family_links l WHERE l.family_id=v_family AND l.auth_user_id=p_actor))) THEN
     RAISE EXCEPTION 'Replacement access denied' USING ERRCODE='42501';
   END IF;
  END IF;
  IF p_action='clear_replacement' THEN
   DELETE FROM temple_private.thal_overrides WHERE thal_date=v_date;
   GET DIAGNOSTICS v_action_count=ROW_COUNT;
   IF v_action_count=0 THEN RETURN jsonb_build_object('changed',false); END IF;
  ELSE
   v_name:=btrim(coalesce(p_input->>'name','')); v_mobile:=nullif(regexp_replace(coalesce(p_input->>'mobile',''),'[ ()-]','','g'),'');
   IF char_length(v_name) NOT BETWEEN 1 AND 100 OR (v_mobile IS NOT NULL AND v_mobile !~ '^\+?[0-9]{8,15}$') THEN RAISE EXCEPTION 'Invalid replacement'; END IF;
   INSERT INTO temple_private.thal_overrides(thal_date,replacement_name,replacement_mobile)
    VALUES(v_date,v_name,v_mobile) ON CONFLICT(thal_date) DO UPDATE SET
    replacement_name=excluded.replacement_name,replacement_mobile=excluded.replacement_mobile,recorded_at=now();
  END IF;
  INSERT INTO temple_private.thal_changes(actor_member_id,action,family_id,thal_date)
   VALUES(v_member,p_action,v_family,v_date);
  RETURN jsonb_build_object('changed',true);
 END IF;
 IF NOT v_manage THEN RAISE EXCEPTION 'Manager access required' USING ERRCODE='42501'; END IF;

 IF p_action='family_save' THEN
  v_family:=nullif(p_input->>'familyId','')::uuid;
  v_name:=btrim(coalesce(p_input->>'familyName','')); v_contact:=btrim(coalesce(p_input->>'contactName',''));
  v_mobile:=regexp_replace(coalesce(p_input->>'mobile',''),'[ ()-]','','g');
  v_alt:=nullif(regexp_replace(coalesce(p_input->>'alternateMobile',''),'[ ()-]','','g'),'');
  IF jsonb_typeof(p_input->'active') IS DISTINCT FROM 'boolean' OR char_length(v_name) NOT BETWEEN 1 AND 100 OR
   char_length(v_contact) NOT BETWEEN 1 AND 100 OR v_mobile !~ '^\+?[0-9]{8,15}$' OR
   (v_alt IS NOT NULL AND v_alt !~ '^\+?[0-9]{8,15}$') THEN RAISE EXCEPTION 'Invalid family details'; END IF;
  v_active:=(p_input->>'active')::boolean;
  IF v_family IS NULL THEN
   IF NOT v_active THEN RAISE EXCEPTION 'New family must be active'; END IF;
   INSERT INTO temple_private.thal_families DEFAULT VALUES RETURNING family_id INTO v_family;
  ELSIF NOT EXISTS(SELECT 1 FROM temple_private.thal_families f WHERE f.family_id=v_family) THEN RAISE EXCEPTION 'Unknown family';
  END IF;
  IF NOT v_active AND EXISTS(SELECT 1 FROM generate_series(1,31) AS days(day_number) WHERE temple_private.thal_slot_on(day_number,v_today)=v_family)
   THEN RAISE EXCEPTION 'Reassign or clear dates before deactivation'; END IF;
  INSERT INTO temple_private.thal_family_versions(family_id,effective_from,family_name,contact_name,mobile,alternate_mobile,active)
   VALUES(v_family,v_today,v_name,v_contact,v_mobile,v_alt,v_active)
   ON CONFLICT(family_id,effective_from) DO UPDATE SET family_name=excluded.family_name,contact_name=excluded.contact_name,
    mobile=excluded.mobile,alternate_mobile=excluded.alternate_mobile,active=excluded.active;
  INSERT INTO temple_private.thal_changes(actor_member_id,action,family_id) VALUES(v_member,p_action,v_family);
  RETURN jsonb_build_object('changed',true,'family_id',v_family);
 END IF;
 IF p_action='assignment' THEN
  v_day:=(p_input->>'day')::integer; v_family:=nullif(p_input->>'familyId','')::uuid;
  IF v_day IS NULL OR v_day NOT BETWEEN 1 AND 31 THEN RAISE EXCEPTION 'Invalid calendar day'; END IF;
  IF v_family IS NOT NULL AND NOT coalesce((temple_private.thal_family_on(v_family,v_today)->>'active')::boolean,false)
   THEN RAISE EXCEPTION 'Active family required'; END IF;
  v_existing:=temple_private.thal_slot_on(v_day,v_today);
  IF v_existing IS NOT DISTINCT FROM v_family THEN RETURN jsonb_build_object('changed',false); END IF;
  INSERT INTO temple_private.thal_assignments(day_of_month,effective_from,family_id)
   VALUES(v_day,v_today,v_family) ON CONFLICT(day_of_month,effective_from) DO UPDATE SET family_id=excluded.family_id;
  INSERT INTO temple_private.thal_changes(actor_member_id,action,family_id,day_of_month)
   VALUES(v_member,p_action,v_family,v_day);
  RETURN jsonb_build_object('changed',true);
 END IF;
 IF p_action IN ('link','unlink') THEN
  IF NOT v_owner OR NOT coalesce(p_owner_fresh,false) THEN RAISE EXCEPTION 'Recent owner MFA required' USING ERRCODE='42501'; END IF;
  v_family:=(p_input->>'familyId')::uuid; v_target_member:=btrim(coalesce(p_input->>'memberId',''));
  IF p_action='link' THEN
   IF NOT coalesce((temple_private.thal_family_on(v_family,v_today)->>'active')::boolean,false) THEN RAISE EXCEPTION 'Active family required'; END IF;
   SELECT m.auth_user_id INTO STRICT v_target FROM public.members m JOIN auth.users u ON u.id=m.auth_user_id
    WHERE m.member_id=v_target_member AND m.auth_user_id<>p_actor AND m.account_status='active' AND NOT m.is_deleted
    AND u.email IS NOT NULL AND u.email_confirmed_at IS NOT NULL;
   INSERT INTO temple_private.thal_family_links(family_id,auth_user_id) VALUES(v_family,v_target) ON CONFLICT DO NOTHING;
  ELSE
   SELECT m.auth_user_id INTO STRICT v_target FROM public.members m WHERE m.member_id=v_target_member;
   DELETE FROM temple_private.thal_family_links WHERE family_id=v_family AND auth_user_id=v_target;
  END IF;
  GET DIAGNOSTICS v_action_count=ROW_COUNT;
  IF v_action_count>0 THEN
   INSERT INTO temple_private.thal_changes(actor_member_id,action,family_id,target_member_id)
    VALUES(v_member,p_action,v_family,v_target_member);
  END IF;
  RETURN jsonb_build_object('changed',v_action_count>0);
 END IF;
 RAISE EXCEPTION 'Invalid action';
END; $$;
REVOKE ALL ON FUNCTION public.thal_preview(uuid,uuid,boolean,boolean,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.thal_preview(uuid,uuid,boolean,boolean,text,jsonb) TO service_role;
COMMIT;
