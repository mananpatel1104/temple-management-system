BEGIN;
CREATE TABLE temple_private.temple_notification_preferences(
 auth_user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 categories text[] NOT NULL DEFAULT ARRAY['festival','thal','sabha','announcements']::text[],
 quiet_start time NOT NULL DEFAULT '22:00',quiet_end time NOT NULL DEFAULT '07:00',
 push_enabled boolean NOT NULL DEFAULT false,
 CHECK(categories <@ ARRAY['festival','thal','sabha','announcements','darshan']::text[])
);
CREATE TABLE temple_private.temple_inbox(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),auth_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 category text NOT NULL, event_key text NOT NULL, target_date date NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),read_at timestamptz,
 UNIQUE(auth_user_id,event_key)
);
CREATE INDEX temple_inbox_owner ON temple_private.temple_inbox(auth_user_id,created_at DESC);
CREATE TABLE temple_private.temple_push_devices(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),auth_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 endpoint text NOT NULL UNIQUE, created_at timestamptz NOT NULL DEFAULT now(),last_seen timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE temple_private.temple_push_delivery(
 device_id uuid NOT NULL REFERENCES temple_private.temple_push_devices(id) ON DELETE CASCADE,
 notification_id uuid NOT NULL REFERENCES temple_private.temple_inbox(id) ON DELETE CASCADE,
 state text NOT NULL DEFAULT 'pending', attempts int NOT NULL DEFAULT 0,
 next_try timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(device_id,notification_id)
);
ALTER TABLE temple_private.temple_notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE temple_private.temple_inbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE temple_private.temple_push_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE temple_private.temple_push_delivery ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE temple_private.temple_notification_preferences,temple_private.temple_inbox,temple_private.temple_push_devices,temple_private.temple_push_delivery FROM PUBLIC,anon,authenticated,service_role;
-- Generate only category/date metadata (no names, contacts, Meet URLs or finance values).
CREATE FUNCTION temple_private.temple_make_reminders(p_user uuid,p_now timestamptz)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE d date:=timezone('Asia/Kolkata',p_now)::date; h time:=timezone('Asia/Kolkata',p_now)::time; cats text[];
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.members m JOIN auth.users u ON u.id=m.auth_user_id WHERE u.id=p_user AND u.email_confirmed_at IS NOT NULL AND m.account_status='active' AND NOT m.is_deleted) THEN RETURN; END IF;
 SELECT categories INTO cats FROM temple_private.temple_notification_preferences WHERE auth_user_id=p_user;
 cats:=coalesce(cats,ARRAY['festival','thal','sabha','announcements']::text[]);
 IF 'festival'=ANY(cats) THEN
 INSERT INTO temple_private.temple_inbox(auth_user_id,category,event_key,target_date)
 SELECT p_user,'festival','festival:'||id||':'||content_date||':'||(content_date-d),content_date
 FROM temple_private.content_records WHERE kind IN ('festival','event') AND state='published' AND content_date IN(d,d+1,d+7)
 ON CONFLICT DO NOTHING;
 END IF;
 IF 'darshan'=ANY(cats) THEN
 INSERT INTO temple_private.temple_inbox(auth_user_id,category,event_key,target_date)
 SELECT p_user,'darshan','darshan:'||d,d WHERE EXISTS(SELECT 1 FROM temple_private.content_records WHERE kind='darshan' AND state='published' AND content_date=d)
 ON CONFLICT DO NOTHING;
 END IF;
 IF 'announcements'=ANY(cats) THEN
 INSERT INTO temple_private.temple_inbox(auth_user_id,category,event_key,target_date)
 SELECT p_user,'announcements','announcement:'||id,d FROM temple_private.content_records WHERE kind='announcement' AND state='published' AND created_at>p_now-interval '7 days'
 ON CONFLICT DO NOTHING;
 END IF;
 IF 'sabha'=ANY(cats) THEN
 -- Only public Ladies' Sabha or explicitly selected current Yuvamandal members.
 INSERT INTO temple_private.temple_inbox(auth_user_id,category,event_key,target_date)
 SELECT p_user,'sabha',kind||':'||id||':'||d,d FROM temple_private.content_records r WHERE state='published' AND kind IN('ladies','yuva')
 AND content_date<=d AND (content_date=d OR (coalesce((details->>'weekly')::boolean,false) AND mod(d-content_date,7)=0))
 AND NOT(coalesce(details->'exceptions','[]'::jsonb) ? d::text)
 AND (kind='ladies' OR EXISTS(SELECT 1 FROM temple_private.member_permission_grants g WHERE g.auth_user_id=p_user AND g.permission_key IN ('yuva_sabha.view','yuva_sabha.manage')))
 ON CONFLICT DO NOTHING;
 END IF;
 IF 'thal'=ANY(cats) THEN
 INSERT INTO temple_private.temple_inbox(auth_user_id,category,event_key,target_date)
 SELECT p_user,'thal','thal:'||target||':'||label,target FROM (VALUES(d,'today'),(d+1,'eve')) dates(target,label)
 WHERE (label='today' OR h>=time '18:00') AND coalesce((temple_private.thal_day(target,d,p_user,false)->>'my_turn')::boolean,false)
 ON CONFLICT DO NOTHING;
 END IF;
END; $$;
REVOKE ALL ON FUNCTION temple_private.temple_make_reminders(uuid,timestamptz) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.temple_notification_preview(p_actor uuid,p_session uuid,p_action text,p_input jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE prefs temple_private.temple_notification_preferences%ROWTYPE; cats text[]; a text; b text; endpoint_value text; r jsonb;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.members m JOIN auth.users u ON u.id=m.auth_user_id JOIN auth.sessions s ON s.user_id=u.id AND s.id=p_session WHERE u.id=p_actor AND u.email_confirmed_at IS NOT NULL AND m.account_status='active' AND NOT m.is_deleted)
 THEN RAISE EXCEPTION 'access_denied' USING ERRCODE='42501'; END IF;
 INSERT INTO temple_private.temple_notification_preferences(auth_user_id) VALUES(p_actor) ON CONFLICT DO NOTHING;
 IF p_action='preferences' THEN
  SELECT * INTO prefs FROM temple_private.temple_notification_preferences WHERE auth_user_id=p_actor;
  RETURN to_jsonb(prefs)-'auth_user_id';
 ELSIF p_action='save_preferences' THEN
  SELECT coalesce(array_agg(DISTINCT value),ARRAY[]::text[]) INTO cats FROM jsonb_array_elements_text(p_input->'categories');
  a:=p_input->>'quietStart';b:=p_input->>'quietEnd';
  UPDATE temple_private.temple_notification_preferences SET categories=cats,quiet_start=a::time,quiet_end=b::time,push_enabled=coalesce((p_input->>'pushEnabled')::boolean,false) WHERE auth_user_id=p_actor;
  RETURN jsonb_build_object('saved',true);
 ELSIF p_action='inbox' THEN
  PERFORM temple_private.temple_make_reminders(p_actor,now());
  SELECT coalesce(jsonb_agg(to_jsonb(x)-'auth_user_id'),'[]'::jsonb) INTO r FROM (
   SELECT * FROM temple_private.temple_inbox n WHERE auth_user_id=p_actor AND created_at>now()-interval '30 days'
    AND (event_key NOT LIKE 'yuva:%' OR EXISTS(SELECT 1 FROM temple_private.member_permission_grants g WHERE g.auth_user_id=p_actor AND g.permission_key IN ('yuva_sabha.view','yuva_sabha.manage')))
   ORDER BY created_at DESC,id DESC LIMIT 100)x;
  RETURN jsonb_build_object('notifications',r);
 ELSIF p_action='read' THEN
  UPDATE temple_private.temple_inbox SET read_at=coalesce(read_at,now()) WHERE auth_user_id=p_actor AND id=(p_input->>'id')::uuid;
  RETURN jsonb_build_object('saved',true);
 ELSIF p_action='subscribe' THEN
  endpoint_value:=p_input->>'endpoint';
  IF char_length(endpoint_value)>2048 OR endpoint_value IS NULL THEN RAISE EXCEPTION 'invalid_input'; END IF;
  -- A browser subscription is scoped to the account currently using that browser.
  IF (SELECT count(*) FROM temple_private.temple_push_devices WHERE auth_user_id=p_actor)>=10 AND NOT EXISTS(SELECT 1 FROM temple_private.temple_push_devices WHERE endpoint=endpoint_value AND auth_user_id=p_actor) THEN RAISE EXCEPTION 'device_limit'; END IF;
  INSERT INTO temple_private.temple_push_devices(auth_user_id,endpoint) VALUES(p_actor,endpoint_value)
   ON CONFLICT(endpoint) DO UPDATE SET auth_user_id=excluded.auth_user_id,last_seen=now();
  -- Prevent deliveries queued for the previous account on a shared browser.
  DELETE FROM temple_private.temple_push_delivery q USING temple_private.temple_push_devices d,temple_private.temple_inbox n
   WHERE q.device_id=d.id AND q.notification_id=n.id AND d.endpoint=endpoint_value AND d.auth_user_id<>n.auth_user_id;
  RETURN jsonb_build_object('saved',true);
 ELSIF p_action='unsubscribe' THEN
  DELETE FROM temple_private.temple_push_devices WHERE auth_user_id=p_actor AND endpoint=p_input->>'endpoint';
  RETURN jsonb_build_object('saved',true);
 END IF;
 RAISE EXCEPTION 'invalid_action';
END; $$;
REVOKE ALL ON FUNCTION public.temple_notification_preview(uuid,uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.temple_notification_preview(uuid,uuid,text,jsonb) TO service_role;
-- Private scheduler RPC: recurring generation + leased delivery, rechecks current rights.
CREATE FUNCTION public.temple_notification_dispatch(p_action text,p_input jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r record; jobs jsonb; local_time time:=timezone('Asia/Kolkata',now())::time;
BEGIN
 IF p_action='claim' THEN
  IF NOT pg_try_advisory_xact_lock(190019) THEN RETURN '[]'::jsonb; END IF;
  FOR r IN SELECT DISTINCT d.auth_user_id FROM temple_private.temple_push_devices d JOIN temple_private.temple_notification_preferences p USING(auth_user_id) WHERE p.push_enabled LOOP
   PERFORM temple_private.temple_make_reminders(r.auth_user_id,now());
  END LOOP;
  INSERT INTO temple_private.temple_push_delivery(device_id,notification_id)
  SELECT d.id,n.id FROM temple_private.temple_push_devices d JOIN temple_private.temple_inbox n USING(auth_user_id)
   WHERE n.created_at>=greatest(now()-interval '1 day',d.created_at) AND n.read_at IS NULL ON CONFLICT DO NOTHING;
  WITH chosen AS (
   SELECT q.device_id,q.notification_id,d.endpoint FROM temple_private.temple_push_delivery q
   JOIN temple_private.temple_push_devices d ON d.id=q.device_id JOIN temple_private.temple_inbox n ON n.id=q.notification_id AND n.auth_user_id=d.auth_user_id
   JOIN temple_private.temple_notification_preferences p ON p.auth_user_id=d.auth_user_id
   JOIN public.members m ON m.auth_user_id=d.auth_user_id JOIN auth.users u ON u.id=d.auth_user_id
   WHERE q.state IN ('pending','leased') AND q.attempts<3 AND q.next_try<=now() AND n.created_at>now()-interval '1 day'
   AND n.read_at IS NULL AND p.push_enabled AND n.category=ANY(p.categories) AND m.account_status='active' AND NOT m.is_deleted AND u.email_confirmed_at IS NOT NULL
   AND (n.event_key NOT LIKE 'yuva:%' OR EXISTS(SELECT 1 FROM temple_private.member_permission_grants g WHERE g.auth_user_id=d.auth_user_id AND g.permission_key IN('yuva_sabha.view','yuva_sabha.manage')))
   AND (p.quiet_start=p.quiet_end OR CASE WHEN p.quiet_start<p.quiet_end THEN NOT(local_time>=p.quiet_start AND local_time<p.quiet_end) ELSE NOT(local_time>=p.quiet_start OR local_time<p.quiet_end) END)
   ORDER BY n.created_at LIMIT 30
  ), leased AS (
   UPDATE temple_private.temple_push_delivery q SET state='leased',attempts=q.attempts+1,next_try=now()+interval '15 minutes'
   FROM chosen c WHERE q.device_id=c.device_id AND q.notification_id=c.notification_id RETURNING q.device_id,q.notification_id,c.endpoint
  ) SELECT coalesce(jsonb_agg(to_jsonb(leased)),'[]'::jsonb) INTO jobs FROM leased;
  RETURN jobs;
 ELSIF p_action='result' THEN
  IF p_input->>'result'='gone' THEN DELETE FROM temple_private.temple_push_devices WHERE id=(p_input->>'deviceId')::uuid;
  ELSE UPDATE temple_private.temple_push_delivery SET state=CASE WHEN p_input->>'result'='sent' THEN 'sent' ELSE 'pending' END WHERE device_id=(p_input->>'deviceId')::uuid AND notification_id=(p_input->>'notificationId')::uuid;
  END IF;
  RETURN jsonb_build_object('saved',true);
 END IF;
 RAISE EXCEPTION 'invalid_action';
END; $$;
REVOKE ALL ON FUNCTION public.temple_notification_dispatch(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.temple_notification_dispatch(text,jsonb) TO service_role;
COMMIT;
