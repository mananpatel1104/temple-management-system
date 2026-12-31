-- Consolidated public content and private Sabha. Preserve all legacy tables.
BEGIN;
CREATE TABLE temple_private.content_records (
 id uuid PRIMARY KEY,
 kind text NOT NULL CHECK(kind IN ('album','photo','video','darshan','festival','event','panchang','calendar_doc','library','ladies','yuva','yuva_recording','announcement','temple_info','live_darshan')),
 parent_id uuid REFERENCES temple_private.content_records(id),
 title text NOT NULL CHECK(char_length(btrim(title)) BETWEEN 1 AND 150),
 content_date date,
 details jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(details)='object' AND octet_length(details::text)<=100000),
 state text NOT NULL DEFAULT 'published' CHECK(state IN ('pending','published','archived')),
 asset_path text UNIQUE,
 asset_mime text,
 asset_bytes bigint CHECK(asset_bytes BETWEEN 1 AND 20971520),
 revision integer NOT NULL DEFAULT 1,
 created_by text NOT NULL,
 updated_by text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK((asset_path IS NULL)=(asset_mime IS NULL) AND (asset_path IS NULL)=(asset_bytes IS NULL))
);
CREATE INDEX content_browse ON temple_private.content_records(kind,state,content_date DESC);
CREATE TABLE temple_private.content_history (
 change_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 record_id uuid NOT NULL REFERENCES temple_private.content_records(id),
 actor_member_id text NOT NULL,
 action text NOT NULL,
 before_data jsonb,
 after_data jsonb NOT NULL,
 changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE temple_private.ladies_attendance (
 record_id uuid NOT NULL REFERENCES temple_private.content_records(id),
 meeting_date date NOT NULL, attendee_count integer NOT NULL CHECK(attendee_count BETWEEN 0 AND 10000),
 recorded_by text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(record_id,meeting_date)
);
ALTER TABLE temple_private.ladies_attendance ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE temple_private.ladies_attendance FROM PUBLIC,anon,authenticated,service_role;
ALTER TABLE temple_private.content_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE temple_private.content_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE temple_private.content_records,temple_private.content_history FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON SEQUENCE temple_private.content_history_change_id_seq FROM PUBLIC,anon,authenticated,service_role;
INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 VALUES('temple-content','temple-content',false,20971520,ARRAY['image/jpeg','image/png','video/mp4','video/webm','application/pdf','audio/mpeg','audio/mp4','audio/ogg']);
CREATE POLICY temple_content_no_client_access ON storage.objects AS RESTRICTIVE FOR ALL TO anon,authenticated
 USING(bucket_id<>'temple-content') WITH CHECK(bucket_id<>'temple-content');
CREATE FUNCTION temple_private.content_permission(p_kind text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT CASE p_kind WHEN 'album' THEN 'gallery.upload' WHEN 'photo' THEN 'gallery.upload' WHEN 'video' THEN 'gallery.upload'
 WHEN 'darshan' THEN 'daily_darshan.manage' WHEN 'festival' THEN 'calendar.manage' WHEN 'event' THEN 'calendar.manage'
 WHEN 'panchang' THEN 'calendar.manage' WHEN 'calendar_doc' THEN 'calendar.manage' WHEN 'library' THEN 'library.manage'
 WHEN 'ladies' THEN 'ladies_sabha.manage' WHEN 'yuva' THEN 'yuva_sabha.manage' WHEN 'yuva_recording' THEN 'yuva_sabha.manage'
 WHEN 'announcement' THEN 'announcements.manage' WHEN 'live_darshan' THEN 'daily_darshan.manage' ELSE NULL END;
$$;
CREATE FUNCTION temple_private.content_visible(p_row temple_private.content_records)
RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT p_row.state='published' AND (p_row.parent_id IS NULL OR EXISTS(
 SELECT 1 FROM temple_private.content_records a WHERE a.id=p_row.parent_id AND a.kind='album' AND a.state='published'));
$$;
CREATE FUNCTION temple_private.content_snapshot(p_row temple_private.content_records)
RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT (to_jsonb(p_row)-'asset_path'-'created_by'-'updated_by') || jsonb_build_object('has_asset',p_row.asset_path IS NOT NULL);
$$;
REVOKE ALL ON FUNCTION temple_private.content_permission(text),temple_private.content_visible(temple_private.content_records),temple_private.content_snapshot(temple_private.content_records) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.temple_content_preview(p_actor uuid,p_session uuid,p_mfa boolean,p_action text,p_input jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_today date:=timezone('Asia/Kolkata',now())::date; v_member text; v_owner boolean:=false; v_permissions text[]:=ARRAY[]::text[];
 v_kind text:=p_input->>'kind'; v_perm text; v_manage boolean; v_id uuid; v_parent uuid;
 v_old temple_private.content_records%ROWTYPE; v_new temple_private.content_records%ROWTYPE;
 v_title text; v_details jsonb; v_date date; v_mime text; v_bytes bigint; v_path text;
 v_offset integer:=coalesce((p_input->>'offset')::integer,0); v_year integer; v_search text; v_from date; v_to date; v_category text;
 v_rows jsonb; v_count bigint; v_usage bigint; v_actual bigint; v_actual_mime text;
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
  v_parent:=nullif(p_input->>'parentId','')::uuid; v_year:=nullif(p_input->>'year','')::integer;
  v_search:=lower(btrim(coalesce(p_input->>'search','')));
  v_from:=nullif(p_input->>'from','')::date; v_to:=nullif(p_input->>'to','')::date; v_category:=nullif(p_input->>'category','');
  IF v_offset<0 OR v_offset>100000 OR length(v_search)>150 OR (v_year IS NOT NULL AND v_year NOT BETWEEN 1900 AND 2200) THEN RAISE EXCEPTION 'invalid_input'; END IF;
  SELECT count(*) INTO v_count FROM temple_private.content_records r
   WHERE r.kind=v_kind AND (p_action='manage_list' OR temple_private.content_visible(r))
   AND (v_parent IS NULL OR r.parent_id=v_parent) AND (v_year IS NULL OR extract(year from r.content_date)=v_year)
   AND (v_from IS NULL OR r.content_date>=v_from) AND (v_to IS NULL OR r.content_date<=v_to) AND (v_category IS NULL OR r.details->>'category'=v_category)
   AND (v_search='' OR strpos(lower(r.title||' '||coalesce(r.details->>'body','')),v_search)>0);
  SELECT coalesce(jsonb_agg(temple_private.content_snapshot(r)),'[]'::jsonb) INTO v_rows FROM (
   SELECT * FROM temple_private.content_records r WHERE r.kind=v_kind AND (p_action='manage_list' OR temple_private.content_visible(r))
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
 IF p_action IN ('attendance_list','attendance_save') THEN
  IF v_kind<>'ladies' OR v_old.id IS NULL THEN RAISE EXCEPTION 'invalid_input'; END IF;
  IF p_action='attendance_save' THEN
   v_date:=(p_input->>'date')::date;
   IF v_date IS NULL OR v_date>v_today OR v_date<v_old.content_date OR NOT(v_date=v_old.content_date OR (coalesce((v_old.details->>'weekly')::boolean,false) AND mod(v_date-v_old.content_date,7)=0)) OR (coalesce(v_old.details->'exceptions','[]'::jsonb) ? v_date::text) THEN RAISE EXCEPTION 'invalid_input'; END IF;
   INSERT INTO temple_private.ladies_attendance(record_id,meeting_date,attendee_count,recorded_by) VALUES(v_id,v_date,(p_input->>'count')::int,v_member)
    ON CONFLICT(record_id,meeting_date) DO UPDATE SET attendee_count=excluded.attendee_count,recorded_by=v_member,updated_at=now();
  END IF;
  RETURN jsonb_build_object('attendance',coalesce((SELECT jsonb_agg(to_jsonb(x)-'recorded_by' ORDER BY meeting_date DESC) FROM (SELECT * FROM temple_private.ladies_attendance WHERE record_id=v_id ORDER BY meeting_date DESC LIMIT 50)x),'[]'::jsonb));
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
REVOKE ALL ON FUNCTION public.temple_content_preview(uuid,uuid,boolean,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.temple_content_preview(uuid,uuid,boolean,text,jsonb) TO service_role;
COMMIT;
