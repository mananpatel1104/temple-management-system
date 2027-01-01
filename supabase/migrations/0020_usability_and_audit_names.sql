-- Additive refinement: familiar names, private attribution and recoverable content removal.
BEGIN;
ALTER TABLE temple_private.thal_family_versions ADD COLUMN display_name text CHECK(display_name IS NULL OR char_length(btrim(display_name)) BETWEEN 1 AND 80);
ALTER TABLE temple_private.thal_meal_overrides ADD COLUMN display_name text CHECK(display_name IS NULL OR char_length(btrim(display_name)) BETWEEN 1 AND 80);
CREATE FUNCTION temple_private.audit_member_name(p_member text)
RETURNS text LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT nullif(btrim(m.full_name),'') FROM public.members m WHERE m.member_id=p_member;
$$;
REVOKE ALL ON FUNCTION temple_private.audit_member_name(text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION temple_private.capture_audit_name()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 NEW.actor_name:=temple_private.audit_member_name(NEW.actor_member_id);
 RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION temple_private.capture_audit_name() FROM PUBLIC,anon,authenticated,service_role;
ALTER TABLE temple_private.thal_changes ADD COLUMN actor_name text;
CREATE TRIGGER capture_actor_name BEFORE INSERT ON temple_private.thal_changes
 FOR EACH ROW EXECUTE FUNCTION temple_private.capture_audit_name();
ALTER TABLE temple_private.content_history ADD COLUMN actor_name text;
CREATE TRIGGER capture_actor_name BEFORE INSERT ON temple_private.content_history
 FOR EACH ROW EXECUTE FUNCTION temple_private.capture_audit_name();
ALTER TABLE temple_private.finance_changes ADD COLUMN actor_name text;
CREATE TRIGGER capture_actor_name BEFORE INSERT ON temple_private.finance_changes
 FOR EACH ROW EXECUTE FUNCTION temple_private.capture_audit_name();
ALTER TABLE temple_private.permission_change_log ADD COLUMN actor_name text;
CREATE TRIGGER capture_actor_name BEFORE INSERT ON temple_private.permission_change_log
 FOR EACH ROW EXECUTE FUNCTION temple_private.capture_audit_name();
CREATE INDEX content_history_record_change ON temple_private.content_history(record_id,change_id DESC);
CREATE OR REPLACE FUNCTION temple_private.thal_assignment_json(p_family uuid,p_profile jsonb)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT CASE WHEN p_profile IS NULL OR NOT coalesce((p_profile->>'active')::boolean,false) THEN NULL ELSE jsonb_build_object(
 'family_id',p_family,'name',p_profile->>'family_name','display_name',p_profile->>'display_name','contact',p_profile->>'contact_name',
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
 SELECT jsonb_build_object('name',o.replacement_name,'display_name',o.display_name,'mobile',o.replacement_mobile,'kind',o.entry_kind)
 INTO v_morning FROM temple_private.thal_meal_overrides o WHERE o.thal_date=p_date AND o.offering='morning';
 SELECT jsonb_build_object('name',o.replacement_name,'display_name',o.display_name,'mobile',o.replacement_mobile,'kind',o.entry_kind)
 INTO v_evening FROM temple_private.thal_meal_overrides o WHERE o.thal_date=p_date AND o.offering='evening';
 RETURN jsonb_build_object('date',p_date,'assigned',v_assigned,'planned',v_planned,
  'morning_replacement',v_morning,'evening_replacement',v_evening,
  'my_turn',v_assigned IS NOT NULL AND EXISTS(SELECT 1 FROM temple_private.thal_family_links l WHERE l.family_id=v_family AND l.auth_user_id=p_actor),
  'can_replace',p_date>=p_today AND p_date<=p_today+366 AND (p_manager OR (v_assigned IS NOT NULL AND EXISTS(
   SELECT 1 FROM temple_private.thal_family_links l WHERE l.family_id=v_family AND l.auth_user_id=p_actor))));
END; $$;
CREATE OR REPLACE FUNCTION public.thal_preview(p_actor uuid,p_session uuid,p_owner_mfa boolean,p_owner_fresh boolean,p_action text,p_input jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_today date := timezone('Asia/Kolkata',now())::date;
 v_member text; v_is_designated boolean; v_owner boolean; v_manage boolean; v_view boolean;
 v_family uuid; v_target uuid; v_target_member text; v_day integer; v_date date; v_month date; v_profile jsonb;
 v_name text; v_display text; v_contact text; v_mobile text; v_alt text; v_active boolean; v_action_count integer;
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
    FROM(SELECT change_id,actor_member_id,coalesce(actor_name,temple_private.audit_member_name(actor_member_id)) AS actor_name,action,family_id,day_of_month,thal_date,target_member_id,temple_private.audit_member_name(target_member_id) AS target_name,changed_at,offering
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
   IF p_input ? 'displayName' AND (jsonb_typeof(p_input->'displayName') NOT IN ('string','null') OR char_length(coalesce(p_input->>'displayName',''))>80) THEN RAISE EXCEPTION 'Invalid display name'; END IF;
   v_display:=nullif(btrim(p_input->>'displayName'),'');
   INSERT INTO temple_private.thal_meal_overrides(thal_date,offering,replacement_name,replacement_mobile,entry_kind,display_name)
    SELECT v_date,meal,v_name,v_mobile,CASE WHEN p_action='record_yesterday' THEN 'recorded' ELSE 'replacement' END,v_display
    FROM unnest(v_meals) AS meals(meal) ON CONFLICT(thal_date,offering) DO UPDATE SET
    replacement_name=excluded.replacement_name,replacement_mobile=excluded.replacement_mobile,
    display_name=CASE WHEN p_input ? 'displayName' THEN excluded.display_name WHEN thal_meal_overrides.replacement_name=excluded.replacement_name THEN thal_meal_overrides.display_name ELSE NULL END,recorded_at=now();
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
  IF p_input ? 'displayName' AND (jsonb_typeof(p_input->'displayName') NOT IN ('string','null') OR char_length(coalesce(p_input->>'displayName',''))>80) THEN RAISE EXCEPTION 'Invalid display name'; END IF;
  v_display:=CASE WHEN p_input ? 'displayName' THEN nullif(btrim(p_input->>'displayName'),'') ELSE temple_private.thal_family_on(v_family,v_today)->>'display_name' END;
  INSERT INTO temple_private.thal_family_versions(family_id,effective_from,family_name,contact_name,mobile,alternate_mobile,active,display_name)
   VALUES(v_family,v_today,v_name,v_contact,v_mobile,v_alt,v_active,v_display)
   ON CONFLICT(family_id,effective_from) DO UPDATE SET family_name=excluded.family_name,contact_name=excluded.contact_name,
    mobile=excluded.mobile,alternate_mobile=excluded.alternate_mobile,active=excluded.active,display_name=excluded.display_name;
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
CREATE OR REPLACE FUNCTION public.temple_content_preview(p_actor uuid,p_session uuid,p_mfa boolean,p_action text,p_input jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_today date:=timezone('Asia/Kolkata',now())::date; v_member text; v_owner boolean:=false; v_permissions text[]:=ARRAY[]::text[];
 v_kind text:=p_input->>'kind'; v_perm text; v_manage boolean; v_id uuid; v_parent uuid;
 v_old temple_private.content_records%ROWTYPE; v_new temple_private.content_records%ROWTYPE;
 v_title text; v_details jsonb; v_date date; v_mime text; v_bytes bigint; v_path text;
 v_offset integer:=coalesce((p_input->>'offset')::integer,0); v_year integer; v_search text; v_from date; v_to date; v_category text;
 v_state text; v_rows jsonb; v_count bigint; v_usage bigint; v_actual bigint; v_actual_mime text;
BEGIN
 IF p_actor IS NOT NULL THEN
  SELECT m.member_id INTO v_member FROM public.members m JOIN auth.users u ON u.id=m.auth_user_id
   JOIN auth.sessions s ON s.user_id=u.id AND s.id=p_session
   WHERE u.id=p_actor AND m.account_status='active' AND NOT m.is_deleted AND u.email_confirmed_at IS NOT NULL;
  IF v_member IS NULL THEN RAISE EXCEPTION 'access_denied' USING ERRCODE='42501'; END IF;
  v_owner:=coalesce(p_mfa,false) AND public.verified_owner_status(p_actor,p_session);
  v_permissions:=public.verified_member_permissions(p_actor,p_session);
 END IF;
 IF p_action='access' THEN RETURN jsonb_build_object('owner',v_owner,'permissions',v_permissions); END IF;
 IF v_kind NOT IN ('album','photo','video','darshan','festival','event','panchang','calendar_doc','library','ladies','yuva','yuva_recording','announcement','temple_info','live_darshan') OR v_kind IS NULL THEN RAISE EXCEPTION 'invalid_kind'; END IF;
 v_perm:=temple_private.content_permission(v_kind);
 v_manage:=v_owner OR coalesce(v_perm=ANY(v_permissions),false) OR (v_kind IN ('album','photo','video') AND 'gallery.manage'=ANY(v_permissions));
 IF p_action IN ('list','manage_list') THEN
  IF p_action='manage_list' AND NOT v_manage THEN RAISE EXCEPTION 'access_denied' USING ERRCODE='42501'; END IF;
  IF v_kind IN ('yuva','yuva_recording') AND NOT(v_manage OR 'yuva_sabha.view'=ANY(v_permissions)) THEN RAISE EXCEPTION 'access_denied' USING ERRCODE='42501'; END IF;
  v_state:=CASE WHEN p_action='manage_list' THEN nullif(p_input->>'state','') ELSE NULL END;
  IF v_state IS NOT NULL AND v_state NOT IN ('active','archived') THEN RAISE EXCEPTION 'invalid_input'; END IF;
  v_parent:=nullif(p_input->>'parentId','')::uuid; v_year:=nullif(p_input->>'year','')::integer;
  v_search:=lower(btrim(coalesce(p_input->>'search','')));
  v_from:=nullif(p_input->>'from','')::date; v_to:=nullif(p_input->>'to','')::date; v_category:=nullif(p_input->>'category','');
  IF v_offset<0 OR v_offset>100000 OR length(v_search)>150 OR (v_year IS NOT NULL AND v_year NOT BETWEEN 1900 AND 2200) THEN RAISE EXCEPTION 'invalid_input'; END IF;
  SELECT count(*) INTO v_count FROM temple_private.content_records r
   WHERE r.kind=v_kind AND (p_action='manage_list' OR temple_private.content_visible(r))
   AND (p_action<>'manage_list' OR r.state<>'archived' OR v_kind NOT IN ('album','photo','video') OR v_owner OR 'gallery.manage'=ANY(v_permissions) OR r.created_by=v_member)
   AND (v_state IS NULL OR (v_state='active' AND r.state<>'archived') OR (v_state='archived' AND r.state='archived'))
   AND (v_parent IS NULL OR r.parent_id=v_parent) AND (v_year IS NULL OR extract(year from r.content_date)=v_year)
   AND (v_from IS NULL OR r.content_date>=v_from) AND (v_to IS NULL OR r.content_date<=v_to) AND (v_category IS NULL OR r.details->>'category'=v_category)
   AND (v_search='' OR strpos(lower(r.title||' '||coalesce(r.details->>'body','')),v_search)>0);
  SELECT coalesce(jsonb_agg(temple_private.content_snapshot(r) || CASE WHEN p_action='manage_list' THEN jsonb_build_object(
    'created_by_name',coalesce((SELECT h.actor_name FROM temple_private.content_history h WHERE h.record_id=r.id AND h.action='create' ORDER BY h.change_id LIMIT 1),temple_private.audit_member_name(r.created_by),r.created_by),
    'updated_by_name',coalesce((SELECT h.actor_name FROM temple_private.content_history h WHERE h.record_id=r.id ORDER BY h.change_id DESC LIMIT 1),temple_private.audit_member_name(r.updated_by),r.updated_by),
    'can_edit',v_kind NOT IN ('album','photo','video') OR v_owner OR 'gallery.manage'=ANY(v_permissions) OR r.created_by=v_member
   ) ELSE '{}'::jsonb END),'[]'::jsonb) INTO v_rows FROM (
   SELECT * FROM temple_private.content_records r WHERE r.kind=v_kind AND (p_action='manage_list' OR temple_private.content_visible(r))
   AND (p_action<>'manage_list' OR r.state<>'archived' OR v_kind NOT IN ('album','photo','video') OR v_owner OR 'gallery.manage'=ANY(v_permissions) OR r.created_by=v_member)
   AND (v_state IS NULL OR (v_state='active' AND r.state<>'archived') OR (v_state='archived' AND r.state='archived'))
   AND (v_parent IS NULL OR r.parent_id=v_parent) AND (v_year IS NULL OR extract(year from r.content_date)=v_year)
   AND (v_from IS NULL OR r.content_date>=v_from) AND (v_to IS NULL OR r.content_date<=v_to) AND (v_category IS NULL OR r.details->>'category'=v_category)
   AND (v_search='' OR strpos(lower(r.title||' '||coalesce(r.details->>'body','')),v_search)>0)
   ORDER BY CASE WHEN v_from IS NOT NULL THEN r.content_date END ASC NULLS LAST,r.content_date DESC NULLS LAST,r.created_at DESC,r.id LIMIT 50 OFFSET v_offset)r;
  RETURN jsonb_build_object('records',v_rows,'total',v_count,'today',v_today);
 END IF;
 v_id:=nullif(p_input->>'id','')::uuid;
 IF p_action='asset' THEN
  SELECT * INTO v_old FROM temple_private.content_records WHERE id=v_id AND kind=v_kind;
  IF v_old.id IS NULL OR v_old.asset_path IS NULL OR v_kind IN ('yuva','yuva_recording','ladies') OR NOT temple_private.content_visible(v_old)
  THEN RAISE EXCEPTION 'access_denied' USING ERRCODE='42501'; END IF;
  RETURN jsonb_build_object('path',v_old.asset_path,'mime',v_old.asset_mime,'download',coalesce((v_old.details->>'download')::boolean,false) OR v_kind IN ('library','calendar_doc'));
 END IF;
 IF NOT v_manage OR v_member IS NULL THEN RAISE EXCEPTION 'access_denied' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(180018);
 -- A grant revoked while waiting must not authorize a mutation.
 IF NOT ((coalesce(p_mfa,false) AND public.verified_owner_status(p_actor,p_session)) OR
  (v_perm IS NOT NULL AND public.verified_member_has_permission(p_actor,p_session,v_perm)) OR
  (v_kind IN ('album','photo','video') AND public.verified_member_has_permission(p_actor,p_session,'gallery.manage'))) THEN
  RAISE EXCEPTION 'access_denied' USING ERRCODE='42501';
 END IF;
 IF p_action='usage' THEN
  SELECT coalesce(sum(CASE WHEN (metadata->>'size')~'^[0-9]+$' THEN (metadata->>'size')::bigint ELSE 0 END),0) INTO v_usage FROM storage.objects;
  RETURN jsonb_build_object('storedBytes',v_usage,'budgetBytes',734003200);
 END IF;
 IF v_id IS NULL THEN RAISE EXCEPTION 'invalid_input'; END IF;
 SELECT * INTO v_old FROM temple_private.content_records WHERE id=v_id AND kind=v_kind;
 IF p_action IN ('manage_asset','history') AND v_old.state='archived' AND v_kind IN ('album','photo','video')
  AND NOT(v_owner OR 'gallery.manage'=ANY(v_permissions)) AND v_old.created_by IS DISTINCT FROM v_member THEN RAISE EXCEPTION 'access_denied' USING ERRCODE='42501'; END IF;
 IF p_action='manage_asset' THEN
  IF v_old.id IS NULL OR v_old.asset_path IS NULL OR v_old.state='pending' THEN RAISE EXCEPTION 'access_denied' USING ERRCODE='42501'; END IF;
  RETURN jsonb_build_object('path',v_old.asset_path,'mime',v_old.asset_mime,'download',false);
 END IF;
 IF p_action='history' THEN
  IF v_old.id IS NULL OR v_offset<0 OR v_offset>100000 THEN RAISE EXCEPTION 'invalid_input'; END IF;
  RETURN jsonb_build_object('total',(SELECT count(*) FROM temple_private.content_history WHERE record_id=v_id),
   'entries',coalesce((SELECT jsonb_agg(jsonb_build_object('change_id',h.change_id,'action',h.action,'actor_name',
    coalesce(h.actor_name,temple_private.audit_member_name(h.actor_member_id),h.actor_member_id),'changed_at',h.changed_at) ORDER BY h.change_id DESC)
    FROM (SELECT * FROM temple_private.content_history WHERE record_id=v_id ORDER BY change_id DESC LIMIT 50 OFFSET v_offset)h),'[]'::jsonb));
 END IF;
 IF p_action IN ('attendance_list','attendance_save') THEN
  IF v_kind<>'ladies' OR v_old.id IS NULL THEN RAISE EXCEPTION 'invalid_input'; END IF;
  IF p_action='attendance_save' THEN
   v_date:=(p_input->>'date')::date;
   IF v_date IS NULL OR v_date>v_today OR v_date<v_old.content_date OR NOT(v_date=v_old.content_date OR (coalesce((v_old.details->>'weekly')::boolean,false) AND mod(v_date-v_old.content_date,7)=0)) OR (coalesce(v_old.details->'exceptions','[]'::jsonb) ? v_date::text) THEN RAISE EXCEPTION 'invalid_input'; END IF;
   INSERT INTO temple_private.ladies_attendance(record_id,meeting_date,attendee_count,recorded_by) VALUES(v_id,v_date,(p_input->>'count')::int,v_member)
    ON CONFLICT(record_id,meeting_date) DO UPDATE SET attendee_count=excluded.attendee_count,recorded_by=v_member,updated_at=now();
  END IF;
  RETURN jsonb_build_object('attendance',coalesce((SELECT jsonb_agg((to_jsonb(x)-'recorded_by') || jsonb_build_object('recorded_by_name',coalesce(temple_private.audit_member_name(x.recorded_by),x.recorded_by)) ORDER BY meeting_date DESC) FROM (SELECT * FROM temple_private.ladies_attendance WHERE record_id=v_id ORDER BY meeting_date DESC LIMIT 50)x),'[]'::jsonb));
 END IF;
 IF p_action='create' THEN
  IF EXISTS(SELECT 1 FROM temple_private.content_records WHERE id=v_id) THEN RAISE EXCEPTION 'stale_record'; END IF;
  v_title:=btrim(coalesce(p_input->>'title','')); v_details:=coalesce(p_input->'details','{}'::jsonb);
  v_date:=nullif(p_input->>'date','')::date; v_parent:=nullif(p_input->>'parentId','')::uuid;
  IF v_kind IN ('photo','video') AND NOT EXISTS(SELECT 1 FROM temple_private.content_records WHERE id=v_parent AND kind='album' AND state='published') THEN RAISE EXCEPTION 'invalid_album'; END IF;
  IF v_kind NOT IN ('photo','video') AND v_parent IS NOT NULL THEN RAISE EXCEPTION 'invalid_album'; END IF;
  v_mime:=nullif(p_input->>'mime',''); v_bytes:=nullif(p_input->>'bytes','')::bigint;
  IF v_mime IS NOT NULL THEN
   IF v_kind NOT IN ('photo','video','darshan','calendar_doc','library') OR v_bytes IS NULL OR v_bytes<1 OR v_bytes>20971520
    OR (v_kind IN ('photo','darshan') AND (v_mime NOT IN ('image/jpeg','image/png') OR v_bytes>3145728))
    OR (v_kind='video' AND v_mime NOT IN ('video/mp4','video/webm'))
    OR (v_kind='calendar_doc' AND v_mime<>'application/pdf')
    OR (v_kind='library' AND v_mime NOT IN ('application/pdf','audio/mpeg','audio/mp4','audio/ogg','image/jpeg','image/png'))
   THEN RAISE EXCEPTION 'invalid_asset'; END IF;
   SELECT coalesce(sum(CASE WHEN (metadata->>'size')~'^[0-9]+$' THEN (metadata->>'size')::bigint ELSE 0 END),0) INTO v_usage FROM storage.objects;
   -- Reserve the bucket's maximum per outstanding signed upload, not a client-declared size.
   SELECT v_usage+count(*)*20971520 INTO v_usage FROM temple_private.content_records WHERE state='pending';
   IF v_usage+20971520>734003200 THEN RAISE EXCEPTION 'storage_budget'; END IF;
   v_path:=v_id::text||'/'||gen_random_uuid()::text;
  ELSIF v_kind IN ('photo','video','darshan','calendar_doc') THEN RAISE EXCEPTION 'invalid_asset'; END IF;
  INSERT INTO temple_private.content_records(id,kind,parent_id,title,content_date,details,state,asset_path,asset_mime,asset_bytes,created_by,updated_by)
   VALUES(v_id,v_kind,v_parent,v_title,v_date,v_details,CASE WHEN v_path IS NULL THEN 'published' ELSE 'pending' END,v_path,v_mime,v_bytes,v_member,v_member) RETURNING * INTO v_new;
 ELSIF p_action IN ('finalize','edit','archive','restore') THEN
  IF v_kind IN ('album','photo','video') AND NOT(v_owner OR 'gallery.manage'=ANY(v_permissions)) AND v_old.created_by IS DISTINCT FROM v_member THEN RAISE EXCEPTION 'access_denied' USING ERRCODE='42501'; END IF;
  IF v_old.id IS NULL OR v_old.revision IS DISTINCT FROM (p_input->>'revision')::integer THEN RAISE EXCEPTION 'stale_record'; END IF;
  IF p_action='finalize' THEN
   IF v_old.state<>'pending' OR v_old.created_by<>v_member OR v_old.asset_path IS NULL THEN RAISE EXCEPTION 'access_denied' USING ERRCODE='42501'; END IF;
   SELECT (metadata->>'size')::bigint,metadata->>'mimetype' INTO v_actual,v_actual_mime FROM storage.objects WHERE bucket_id='temple-content' AND name=v_old.asset_path;
   IF v_actual IS DISTINCT FROM v_old.asset_bytes OR v_actual_mime IS DISTINCT FROM v_old.asset_mime THEN RAISE EXCEPTION 'invalid_asset'; END IF;
   UPDATE temple_private.content_records SET state='published',revision=revision+1,updated_at=now(),updated_by=v_member WHERE id=v_id RETURNING * INTO v_new;
  ELSIF p_action='edit' THEN
   IF v_old.state='pending' THEN RAISE EXCEPTION 'stale_record'; END IF;
   UPDATE temple_private.content_records SET title=btrim(p_input->>'title'),content_date=nullif(p_input->>'date','')::date,details=p_input->'details',
    revision=revision+1,updated_at=now(),updated_by=v_member WHERE id=v_id RETURNING * INTO v_new;
  ELSE
   IF v_old.state='pending' OR (p_action='restore' AND v_old.state<>'archived') OR (p_action='archive' AND v_old.state<>'published') THEN RAISE EXCEPTION 'stale_record'; END IF;
   UPDATE temple_private.content_records SET state=CASE WHEN p_action='archive' THEN 'archived' ELSE 'published' END,
    revision=revision+1,updated_at=now(),updated_by=v_member WHERE id=v_id RETURNING * INTO v_new;
  END IF;
 ELSE RAISE EXCEPTION 'invalid_action'; END IF;
 INSERT INTO temple_private.content_history(record_id,actor_member_id,action,before_data,after_data)
 VALUES(v_id,v_member,p_action,CASE WHEN v_old.id IS NULL THEN NULL ELSE to_jsonb(v_old) END,to_jsonb(v_new));
 RETURN jsonb_build_object('record',temple_private.content_snapshot(v_new),'uploadPath',CASE WHEN p_action='create' THEN v_path ELSE NULL END);
END; $$;
CREATE OR REPLACE FUNCTION public.finance_preview(p_actor uuid,p_session uuid,p_owner_mfa boolean,p_action text,p_input jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_today date:=timezone('Asia/Kolkata',now())::date;
 v_actor text; v_is_designated boolean; v_owner boolean;
 v_id uuid; v_revision integer; v_old temple_private.finance_entries%ROWTYPE; v_new temple_private.finance_entries%ROWTYPE;
 v_kind text; v_category text; v_date date; v_amount bigint; v_donor text; v_people text; v_notes text;
 v_reason text; v_path text; v_mime text; v_snapshot jsonb;
 v_from date; v_to date; v_offset integer; v_total integer; v_result jsonb;
BEGIN
 SELECT m.member_id INTO v_actor FROM public.members m
 JOIN auth.users u ON u.id=m.auth_user_id JOIN auth.sessions s ON s.id=p_session AND s.user_id=u.id
 WHERE m.auth_user_id=p_actor AND m.account_status='active' AND NOT m.is_deleted
 AND u.email IS NOT NULL AND u.email_confirmed_at IS NOT NULL;
 IF v_actor IS NULL THEN RAISE EXCEPTION 'access_denied' USING ERRCODE='42501'; END IF;
 v_is_designated:=EXISTS(SELECT 1 FROM temple_private.supreme_owner o WHERE o.auth_user_id=p_actor);
 v_owner:=coalesce(p_owner_mfa,false) AND public.verified_owner_status(p_actor,p_session);
 IF (v_is_designated AND NOT v_owner) OR NOT (v_owner OR public.verified_member_has_permission(p_actor,p_session,'finance.manage')) THEN
  RAISE EXCEPTION 'access_denied' USING ERRCODE='42501';
 END IF;
 -- Serialize ledger writes and report snapshots. Recheck after waiting for a writer.
 PERFORM pg_advisory_xact_lock(170017);
 IF NOT EXISTS(SELECT 1 FROM public.members m JOIN auth.users u ON u.id=m.auth_user_id JOIN auth.sessions s ON s.id=p_session AND s.user_id=u.id
 WHERE m.auth_user_id=p_actor AND m.member_id=v_actor AND m.account_status='active' AND NOT m.is_deleted AND u.email IS NOT NULL AND u.email_confirmed_at IS NOT NULL)
 OR (v_is_designated AND NOT (coalesce(p_owner_mfa,false) AND public.verified_owner_status(p_actor,p_session)))
 OR NOT ((coalesce(p_owner_mfa,false) AND public.verified_owner_status(p_actor,p_session)) OR public.verified_member_has_permission(p_actor,p_session,'finance.manage')) THEN
  RAISE EXCEPTION 'access_denied' USING ERRCODE='42501';
 END IF;
 IF p_action='access' THEN RETURN jsonb_build_object('allowed',true); END IF;
 IF p_action='summary' THEN RETURN jsonb_build_object('today',v_today,'totals',temple_private.finance_totals(NULL,NULL)); END IF;
 IF p_action IN ('read','report') THEN
  v_from:=nullif(p_input->>'from','')::date; v_to:=nullif(p_input->>'to','')::date;
  IF (v_from IS NOT NULL AND v_from<date '1900-01-01') OR (v_to IS NOT NULL AND v_to>v_today) OR (v_from IS NOT NULL AND v_to IS NOT NULL AND v_from>v_to) THEN RAISE EXCEPTION 'invalid_range'; END IF;
  v_offset:=coalesce((p_input->>'offset')::integer,0);
  IF v_offset<0 OR v_offset>1000000 THEN RAISE EXCEPTION 'invalid_range'; END IF;
  SELECT count(*) INTO v_total FROM temple_private.finance_entries
  WHERE (p_action='read' OR NOT voided) AND (v_from IS NULL OR entry_date>=v_from) AND (v_to IS NULL OR entry_date<=v_to);
  IF p_action='report' AND v_total>5000 THEN RAISE EXCEPTION 'report_limit'; END IF;
  SELECT coalesce(jsonb_agg(temple_private.finance_safe_snapshot(to_jsonb(x)) || CASE WHEN p_action='read' THEN jsonb_build_object('created_by_name',coalesce((SELECT h.actor_name FROM temple_private.finance_changes h WHERE h.entry_id=x.entry_id AND h.action='create' ORDER BY h.change_id LIMIT 1),temple_private.audit_member_name(x.created_by),x.created_by),'updated_by_name',coalesce((SELECT h.actor_name FROM temple_private.finance_changes h WHERE h.entry_id=x.entry_id ORDER BY h.change_id DESC LIMIT 1),temple_private.audit_member_name(x.updated_by),x.updated_by)) ELSE '{}'::jsonb END ORDER BY
   CASE WHEN p_action='report' THEN x.entry_date END ASC,
   CASE WHEN p_action='report' THEN x.entry_no END ASC,
   CASE WHEN p_action='read' THEN x.entry_date END DESC,
   CASE WHEN p_action='read' THEN x.entry_no END DESC),'[]'::jsonb) INTO v_result FROM (
    SELECT * FROM temple_private.finance_entries WHERE (p_action='read' OR NOT voided)
    AND (v_from IS NULL OR entry_date>=v_from) AND (v_to IS NULL OR entry_date<=v_to)
    ORDER BY CASE WHEN p_action='report' THEN entry_date END ASC,
     CASE WHEN p_action='report' THEN entry_no END ASC,
     CASE WHEN p_action='read' THEN entry_date END DESC,
     CASE WHEN p_action='read' THEN entry_no END DESC
    LIMIT CASE WHEN p_action='report' THEN 5000 ELSE 50 END OFFSET CASE WHEN p_action='report' THEN 0 ELSE v_offset END
   )x;
  RETURN jsonb_build_object('today',v_today,'totals',temple_private.finance_totals(v_from,v_to),
   'all_time',temple_private.finance_totals(NULL,NULL),'entries',v_result,'total',v_total,'from',v_from,'to',v_to);
 END IF;
 IF p_action='history' THEN
  v_offset:=coalesce((p_input->>'offset')::integer,0);
  IF v_offset<0 OR v_offset>1000000 THEN RAISE EXCEPTION 'invalid_range'; END IF;
  v_id:=nullif(p_input->>'entryId','')::uuid;
  RETURN jsonb_build_object('total',(SELECT count(*) FROM temple_private.finance_changes WHERE v_id IS NULL OR entry_id=v_id),
    'entries',coalesce((SELECT jsonb_agg(jsonb_build_object('change_id',c.change_id,'entry_id',c.entry_id,'revision',c.revision,
      'action',c.action,'actor_member_id',c.actor_member_id,'actor_name',coalesce(c.actor_name,temple_private.audit_member_name(c.actor_member_id)),'reason',c.reason,'changed_at',c.changed_at,
      'before',temple_private.finance_safe_snapshot(c.before_data),'after',temple_private.finance_safe_snapshot(c.after_data)) ORDER BY c.change_id DESC)
     FROM(SELECT * FROM temple_private.finance_changes WHERE v_id IS NULL OR entry_id=v_id ORDER BY change_id DESC LIMIT 50 OFFSET v_offset)c),'[]'::jsonb));
 END IF;
 IF p_action NOT IN ('create','correct','void','receipt_prepare','receipt_attach','receipt_get') THEN RAISE EXCEPTION 'invalid_action'; END IF;
 v_id:=nullif(p_input->>'entryId','')::uuid;
 IF v_id IS NULL THEN RAISE EXCEPTION 'invalid_entry'; END IF;
 SELECT * INTO v_old FROM temple_private.finance_entries WHERE entry_id=v_id;
 IF p_action<>'create' THEN
  IF v_old.entry_id IS NULL THEN RAISE EXCEPTION 'invalid_entry'; END IF;
  IF p_action='receipt_get' THEN
   v_revision:=coalesce((p_input->>'revision')::integer,v_old.revision);
   SELECT after_data INTO v_snapshot FROM temple_private.finance_changes WHERE entry_id=v_id AND revision=v_revision;
   IF v_snapshot IS NULL OR v_snapshot->>'receipt_path' IS NULL THEN RAISE EXCEPTION 'no_receipt'; END IF;
   RETURN jsonb_build_object('path',v_snapshot->>'receipt_path','mime',v_snapshot->>'receipt_mime');
  END IF;
  IF v_old.voided OR (p_input->>'revision')::integer IS DISTINCT FROM v_old.revision THEN RAISE EXCEPTION 'stale_entry'; END IF;
  IF p_action='receipt_prepare' THEN RETURN jsonb_build_object('ready',true); END IF;
 END IF;
 v_reason:=nullif(btrim(coalesce(p_input->>'reason','')),'');
 IF p_action IN ('correct','void') AND (v_reason IS NULL OR char_length(v_reason)>300) THEN RAISE EXCEPTION 'reason_required'; END IF;
 IF p_action IN ('create','correct') THEN
  v_kind:=p_input->>'kind'; v_category:=p_input->>'category'; v_date:=(p_input->>'date')::date;
  v_amount:=(p_input->>'amountPaise')::bigint; v_donor:=nullif(btrim(coalesce(p_input->>'donor','')),'');
  v_people:=nullif(btrim(coalesce(p_input->>'people','')),''); v_notes:=nullif(btrim(coalesce(p_input->>'notes','')),'');
  IF v_date IS NULL OR v_date<date '1900-01-01' OR v_date>v_today OR v_kind IS NULL OR v_kind NOT IN ('opening','income','expense','daanpeti')
   OR v_amount IS NULL OR v_amount<0 OR v_amount>100000000000 OR (v_kind<>'opening' AND v_amount=0) THEN RAISE EXCEPTION 'invalid_entry'; END IF;
  IF p_action='create' THEN
   IF v_old.entry_id IS NOT NULL THEN
    IF v_old.created_by=v_actor AND v_old.revision=1 AND v_old.kind=v_kind AND v_old.category=v_category
     AND v_old.entry_date=v_date AND v_old.amount_paise=v_amount AND v_old.donor_name IS NOT DISTINCT FROM v_donor
     AND v_old.people_present IS NOT DISTINCT FROM v_people AND v_old.notes IS NOT DISTINCT FROM v_notes THEN
      RETURN jsonb_build_object('entry',temple_private.finance_safe_snapshot(to_jsonb(v_old)),'changed',false);
    END IF;
    RAISE EXCEPTION 'stale_entry';
   END IF;
   IF v_kind='opening' AND EXISTS(SELECT 1 FROM temple_private.finance_entries WHERE kind='opening') THEN RAISE EXCEPTION 'opening_exists'; END IF;
   INSERT INTO temple_private.finance_entries(entry_id,kind,entry_date,amount_paise,category,donor_name,people_present,notes,created_by,updated_by)
    VALUES(v_id,v_kind,v_date,v_amount,v_category,v_donor,v_people,v_notes,v_actor,v_actor) RETURNING * INTO v_new;
  ELSE
   IF (v_old.kind='opening')<>(v_kind='opening') THEN RAISE EXCEPTION 'invalid_entry'; END IF;
   UPDATE temple_private.finance_entries SET kind=v_kind,entry_date=v_date,amount_paise=v_amount,category=v_category,
    donor_name=v_donor,people_present=v_people,notes=v_notes,revision=revision+1,updated_at=now(),updated_by=v_actor
    WHERE entry_id=v_id RETURNING * INTO v_new;
  END IF;
 ELSIF p_action='void' THEN
  IF v_old.kind='opening' THEN RAISE EXCEPTION 'invalid_entry'; END IF;
  UPDATE temple_private.finance_entries SET voided=true,revision=revision+1,updated_at=now(),updated_by=v_actor WHERE entry_id=v_id RETURNING * INTO v_new;
 ELSE
  -- Only the Edge function can supply a generated path after upload, never the browser.
  v_path:=p_input->>'path'; v_mime:=p_input->>'mime';
  IF v_path IS NULL OR v_path !~ ('^'||v_id::text||'/[0-9a-f-]{36}[.](jpg|png)$') OR v_mime IS NULL OR v_mime NOT IN ('image/jpeg','image/png') THEN RAISE EXCEPTION 'invalid_receipt'; END IF;
  UPDATE temple_private.finance_entries SET receipt_path=v_path,receipt_mime=v_mime,revision=revision+1,updated_at=now(),updated_by=v_actor
   WHERE entry_id=v_id RETURNING * INTO v_new;
 END IF;
 PERFORM temple_private.finance_assert_ledger();
 INSERT INTO temple_private.finance_changes(entry_id,revision,action,actor_member_id,reason,before_data,after_data)
 VALUES(v_id,v_new.revision,CASE WHEN p_action='receipt_attach' THEN 'receipt' ELSE p_action END,v_actor,v_reason,
 CASE WHEN v_old.entry_id IS NULL THEN NULL ELSE to_jsonb(v_old) END,to_jsonb(v_new));
 RETURN jsonb_build_object('entry',temple_private.finance_safe_snapshot(to_jsonb(v_new)),'changed',true);
END; $$;
CREATE OR REPLACE FUNCTION public.admin_permission_history(p_actor uuid,p_session uuid,p_offset integer)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 IF public.verified_owner_status(p_actor,p_session) IS NOT TRUE THEN
   RAISE EXCEPTION 'Owner authorization required' USING ERRCODE='42501';
 END IF;
 IF p_offset IS NULL OR p_offset<0 OR p_offset>1000000 THEN RAISE EXCEPTION 'Invalid offset'; END IF;
 RETURN jsonb_build_object(
  'entries',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.change_id DESC)
   FROM (SELECT change_id,actor_member_id,coalesce(actor_name,temple_private.audit_member_name(actor_member_id)) AS actor_name,target_member_id,temple_private.audit_member_name(target_member_id) AS target_name,permission_key,action,changed_at
     FROM temple_private.permission_change_log ORDER BY change_id DESC LIMIT 50 OFFSET p_offset) x),'[]'::jsonb),
  'total',(SELECT count(*) FROM temple_private.permission_change_log));
END; $$;
-- Explicitly retain service-only execution for replaced RPCs and helpers.
REVOKE ALL ON FUNCTION temple_private.thal_assignment_json(uuid,jsonb),temple_private.thal_day(date,date,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.thal_preview(uuid,uuid,boolean,boolean,text,jsonb),public.temple_content_preview(uuid,uuid,boolean,text,jsonb),public.finance_preview(uuid,uuid,boolean,text,jsonb),public.admin_permission_history(uuid,uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.thal_preview(uuid,uuid,boolean,boolean,text,jsonb),public.temple_content_preview(uuid,uuid,boolean,text,jsonb),public.finance_preview(uuid,uuid,boolean,text,jsonb),public.admin_permission_history(uuid,uuid,integer) TO service_role;
COMMIT;
