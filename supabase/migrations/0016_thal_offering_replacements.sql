-- Phase 2A follow-up: offering-specific substitutions and first-month planned roster.
-- Existing fixed slots, family history, links and previous overrides are preserved.
BEGIN;
CREATE TABLE temple_private.thal_meal_overrides (
  thal_date date NOT NULL,
  offering text NOT NULL CHECK(offering IN ('morning','evening')),
  replacement_name text NOT NULL CHECK(char_length(btrim(replacement_name)) BETWEEN 1 AND 100),
  replacement_mobile text CHECK(replacement_mobile IS NULL OR replacement_mobile ~ '^\+?[0-9]{8,15}$'),
  entry_kind text NOT NULL CHECK(entry_kind IN ('replacement','recorded')),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(thal_date,offering)
);
ALTER TABLE temple_private.thal_meal_overrides ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE temple_private.thal_meal_overrides FROM PUBLIC,anon,authenticated,service_role;
-- Legacy whole-day substitutions are copied to both offerings once, not erased.
INSERT INTO temple_private.thal_meal_overrides(thal_date,offering,replacement_name,replacement_mobile,entry_kind,recorded_at)
SELECT o.thal_date,meals.offering,o.replacement_name,o.replacement_mobile,
 CASE WHEN EXISTS(SELECT 1 FROM temple_private.thal_changes c WHERE c.thal_date=o.thal_date AND c.action='record_yesterday')
 THEN 'recorded' ELSE 'replacement' END,o.recorded_at
FROM temple_private.thal_overrides o CROSS JOIN (VALUES ('morning'),('evening')) AS meals(offering);
ALTER TABLE temple_private.thal_changes ADD COLUMN offering text CHECK(offering IN ('morning','evening','both'));

CREATE FUNCTION temple_private.thal_assignment_json(p_family uuid,p_profile jsonb)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT CASE WHEN p_profile IS NULL OR NOT coalesce((p_profile->>'active')::boolean,false) THEN NULL ELSE jsonb_build_object(
 'family_id',p_family,'name',p_profile->>'family_name','contact',p_profile->>'contact_name',
 'mobile',p_profile->>'mobile','alternate_mobile',p_profile->>'alternate_mobile') END;
$$;
CREATE OR REPLACE FUNCTION temple_private.thal_day(p_date date,p_today date,p_actor uuid,p_manager boolean)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE
 v_family uuid; v_profile jsonb; v_assigned jsonb; v_planned jsonb;
 v_first_family uuid; v_first_date date; v_morning jsonb; v_evening jsonb;
BEGIN
 v_family:=temple_private.thal_slot_on(extract(day from p_date)::integer,p_date);
 v_profile:=temple_private.thal_family_on(v_family,p_date);
 v_assigned:=temple_private.thal_assignment_json(v_family,v_profile);
 -- Only fill the initial setup month's earlier calendar dates with a clearly
 -- marked plan, never rewrite historical assignments or claim an actual offering.
 IF v_assigned IS NULL AND NOT EXISTS(SELECT 1 FROM temple_private.thal_assignments a
   WHERE a.day_of_month=extract(day from p_date)::integer AND a.effective_from<=p_date) THEN
  SELECT a.family_id,a.effective_from INTO v_first_family,v_first_date
  FROM temple_private.thal_assignments a WHERE a.day_of_month=extract(day from p_date)::integer
  ORDER BY a.effective_from LIMIT 1;
  IF v_first_date>p_date AND date_trunc('month',v_first_date)=date_trunc('month',p_date) THEN
   v_planned:=temple_private.thal_assignment_json(v_first_family,temple_private.thal_family_on(v_first_family,v_first_date));
  END IF;
 END IF;
 SELECT jsonb_build_object('name',o.replacement_name,'mobile',o.replacement_mobile,'kind',o.entry_kind)
 INTO v_morning FROM temple_private.thal_meal_overrides o WHERE o.thal_date=p_date AND o.offering='morning';
 SELECT jsonb_build_object('name',o.replacement_name,'mobile',o.replacement_mobile,'kind',o.entry_kind)
 INTO v_evening FROM temple_private.thal_meal_overrides o WHERE o.thal_date=p_date AND o.offering='evening';
 RETURN jsonb_build_object('date',p_date,'assigned',v_assigned,'planned',v_planned,
  'morning_replacement',v_morning,'evening_replacement',v_evening,
  'my_turn',v_assigned IS NOT NULL AND EXISTS(SELECT 1 FROM temple_private.thal_family_links l WHERE l.family_id=v_family AND l.auth_user_id=p_actor),
  'can_replace',p_date>=p_today AND p_date<=p_today+366 AND (p_manager OR (v_assigned IS NOT NULL AND EXISTS(
   SELECT 1 FROM temple_private.thal_family_links l WHERE l.family_id=v_family AND l.auth_user_id=p_actor))));
END; $$;
REVOKE ALL ON FUNCTION temple_private.thal_assignment_json(uuid,jsonb),temple_private.thal_day(date,date,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.thal_preview(p_actor uuid,p_session uuid,p_owner_mfa boolean,p_owner_fresh boolean,p_action text,p_input jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_today date := timezone('Asia/Kolkata',now())::date;
 v_member text; v_is_designated boolean; v_owner boolean; v_manage boolean; v_view boolean;
 v_family uuid; v_target uuid; v_target_member text; v_day integer; v_date date; v_month date; v_profile jsonb;
 v_name text; v_contact text; v_mobile text; v_alt text; v_active boolean; v_action_count integer;
 v_return jsonb; v_existing uuid; v_offset integer; v_offering text; v_meals text[];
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
    FROM(SELECT change_id,actor_member_id,action,family_id,day_of_month,thal_date,target_member_id,changed_at,offering
      FROM temple_private.thal_changes ORDER BY change_id DESC LIMIT 50 OFFSET v_offset)x),'[]'::jsonb),
    'total',(SELECT count(*) FROM temple_private.thal_changes));
 END IF;

 -- Roster writes are serialised before authorization.
 IF p_action IN ('replacement','clear_replacement','record_yesterday') THEN
  v_date:=(p_input->>'date')::date;
  v_offering:=p_input->>'offering';
  IF v_date IS NULL OR v_date>v_today+366 OR v_date<v_today-1 OR v_offering IS NULL
    OR v_offering NOT IN ('morning','evening','both') THEN RAISE EXCEPTION 'Invalid date or offering'; END IF;
  v_meals:=CASE WHEN v_offering='both' THEN ARRAY['morning','evening'] ELSE ARRAY[v_offering] END;
  v_family:=temple_private.thal_slot_on(extract(day from v_date)::integer,v_date);
  v_profile:=temple_private.thal_family_on(v_family,v_date);
  IF p_action='record_yesterday' THEN
   IF NOT v_manage OR v_date<>v_today-1 OR v_family IS NOT NULL OR EXISTS(
      SELECT 1 FROM temple_private.thal_meal_overrides WHERE thal_date=v_date AND offering=ANY(v_meals)) THEN
     RAISE EXCEPTION 'Previous actual offering already recorded or access denied' USING ERRCODE='42501';
   END IF;
  ELSE
   IF v_date<v_today OR NOT (v_manage OR
    (coalesce((v_profile->>'active')::boolean,false) AND EXISTS(
     SELECT 1 FROM temple_private.thal_family_links l WHERE l.family_id=v_family AND l.auth_user_id=p_actor))) THEN
     RAISE EXCEPTION 'Replacement access denied' USING ERRCODE='42501';
   END IF;
  END IF;
  IF p_action='clear_replacement' THEN
   DELETE FROM temple_private.thal_meal_overrides WHERE thal_date=v_date AND offering=ANY(v_meals) AND entry_kind='replacement';
   GET DIAGNOSTICS v_action_count=ROW_COUNT;
   IF v_action_count=0 THEN RETURN jsonb_build_object('changed',false); END IF;
  ELSE
   v_name:=btrim(coalesce(p_input->>'name','')); v_mobile:=nullif(regexp_replace(coalesce(p_input->>'mobile',''),'[ ()-]','','g'),'');
   IF char_length(v_name) NOT BETWEEN 1 AND 100 OR (v_mobile IS NOT NULL AND v_mobile !~ '^\+?[0-9]{8,15}$') THEN RAISE EXCEPTION 'Invalid replacement'; END IF;
   INSERT INTO temple_private.thal_meal_overrides(thal_date,offering,replacement_name,replacement_mobile,entry_kind)
    SELECT v_date,meal,v_name,v_mobile,CASE WHEN p_action='record_yesterday' THEN 'recorded' ELSE 'replacement' END
    FROM unnest(v_meals) AS meals(meal) ON CONFLICT(thal_date,offering) DO UPDATE SET
    replacement_name=excluded.replacement_name,replacement_mobile=excluded.replacement_mobile,recorded_at=now();
  END IF;
  INSERT INTO temple_private.thal_changes(actor_member_id,action,family_id,thal_date,offering)
   VALUES(v_member,p_action,v_family,v_date,v_offering);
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
