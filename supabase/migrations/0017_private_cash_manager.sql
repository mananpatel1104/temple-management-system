-- Phase 2B: private cash ledger for Heranj staging. INR stored in integer paise.
-- Authoritative checks and immutable before/after audit history, no hard deletes.
BEGIN;
CREATE TABLE temple_private.finance_entries (
 entry_id uuid PRIMARY KEY,
 entry_no bigint GENERATED ALWAYS AS IDENTITY UNIQUE NOT NULL,
 kind text NOT NULL CHECK(kind IN ('opening','income','expense','daanpeti')),
 entry_date date NOT NULL,
 amount_paise bigint NOT NULL CHECK(amount_paise BETWEEN 0 AND 100000000000 AND (kind='opening' OR amount_paise>0)),
 category text NOT NULL CHECK(
  (kind='opening' AND category='opening') OR
  (kind='income' AND category IN ('donation','other_income')) OR
  (kind='expense' AND category IN ('puja','festival','utilities','maintenance','food','supplies','other_expense')) OR
  (kind='daanpeti' AND category='daanpeti')),
 donor_name text CHECK(donor_name IS NULL OR (kind='income' AND char_length(donor_name) BETWEEN 1 AND 100)),
 people_present text CHECK(people_present IS NULL OR (kind='daanpeti' AND char_length(people_present) BETWEEN 1 AND 500)),
 notes text CHECK(notes IS NULL OR char_length(notes) BETWEEN 1 AND 1000),
 CHECK(kind<>'daanpeti' OR people_present IS NOT NULL),
 CHECK(kind<>'expense' OR notes IS NOT NULL),
 receipt_path text,
 receipt_mime text CHECK(receipt_mime IS NULL OR receipt_mime IN ('image/jpeg','image/png')),
 CHECK((receipt_path IS NULL)=(receipt_mime IS NULL)),
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 voided boolean NOT NULL DEFAULT false CHECK(kind<>'opening' OR NOT voided),
 created_by text NOT NULL,
 updated_by text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX finance_single_opening ON temple_private.finance_entries(kind) WHERE kind='opening';
CREATE INDEX finance_entry_dates ON temple_private.finance_entries(entry_date,entry_no);
CREATE TABLE temple_private.finance_changes (
 change_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 entry_id uuid NOT NULL REFERENCES temple_private.finance_entries(entry_id),
 revision integer NOT NULL CHECK(revision>0),
 action text NOT NULL CHECK(action IN ('create','correct','void','receipt')),
 actor_member_id text NOT NULL,
 reason text,
 before_data jsonb,
 after_data jsonb NOT NULL,
 changed_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(entry_id,revision)
);
ALTER TABLE temple_private.finance_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE temple_private.finance_changes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE temple_private.finance_entries,temple_private.finance_changes FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON SEQUENCE temple_private.finance_entries_entry_no_seq,temple_private.finance_changes_change_id_seq FROM PUBLIC,anon,authenticated,service_role;
INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 VALUES('finance-receipts','finance-receipts',false,3145728,ARRAY['image/jpeg','image/png']);
-- Even a future permissive client Storage policy cannot grant this bucket access.
CREATE POLICY finance_receipts_no_client_access ON storage.objects AS RESTRICTIVE FOR ALL TO anon,authenticated
 USING (bucket_id<>'finance-receipts') WITH CHECK (bucket_id<>'finance-receipts');

CREATE FUNCTION temple_private.finance_safe_snapshot(p_data jsonb)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT CASE WHEN p_data IS NULL THEN NULL ELSE
 (p_data-'receipt_path'-'receipt_mime')||jsonb_build_object('has_receipt',p_data->>'receipt_path' IS NOT NULL)
 END;
$$;
CREATE FUNCTION temple_private.finance_assert_ledger()
RETURNS void LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE v_start date;
BEGIN
 SELECT entry_date INTO v_start FROM temple_private.finance_entries WHERE kind='opening';
 IF v_start IS NULL THEN RAISE EXCEPTION 'opening_required'; END IF;
 IF EXISTS(SELECT 1 FROM temple_private.finance_entries WHERE NOT voided AND entry_date<v_start) THEN
  RAISE EXCEPTION 'before_opening';
 END IF;
 -- Dates, not times, are recorded. No historical day may close with negative cash.
 IF EXISTS(SELECT 1 FROM(
  SELECT sum(delta) OVER(ORDER BY entry_date ROWS UNBOUNDED PRECEDING) AS running
  FROM(SELECT entry_date,sum(CASE WHEN kind='expense' THEN -amount_paise ELSE amount_paise END) AS delta
       FROM temple_private.finance_entries WHERE NOT voided GROUP BY entry_date)d
 ) b WHERE running<0) THEN RAISE EXCEPTION 'negative_balance'; END IF;
 -- Keep JSON numeric report values exact in the browser.
 IF EXISTS(SELECT 1 FROM(SELECT sum(amount_paise) AS gross FROM temple_private.finance_entries WHERE NOT voided)x
 WHERE gross>9007199254740991) THEN RAISE EXCEPTION 'ledger_limit'; END IF;
END; $$;
CREATE FUNCTION temple_private.finance_totals(p_from date,p_to date)
RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT jsonb_build_object(
  'initialized',EXISTS(SELECT 1 FROM temple_private.finance_entries WHERE kind='opening'),
  'opening_date',(SELECT entry_date FROM temple_private.finance_entries WHERE kind='opening'),
  'opening_amount',coalesce((SELECT amount_paise FROM temple_private.finance_entries WHERE kind='opening'),0),
  'before_balance',coalesce(sum(CASE WHEN kind='expense' THEN -amount_paise ELSE amount_paise END) FILTER(WHERE entry_date<p_from),0),
  'period_opening',coalesce(sum(amount_paise) FILTER(WHERE kind='opening' AND (p_from IS NULL OR entry_date>=p_from) AND (p_to IS NULL OR entry_date<=p_to)),0),
  'income',coalesce(sum(amount_paise) FILTER(WHERE kind IN ('income','daanpeti') AND (p_from IS NULL OR entry_date>=p_from) AND (p_to IS NULL OR entry_date<=p_to)),0),
  'daanpeti',coalesce(sum(amount_paise) FILTER(WHERE kind='daanpeti' AND (p_from IS NULL OR entry_date>=p_from) AND (p_to IS NULL OR entry_date<=p_to)),0),
  'expenses',coalesce(sum(amount_paise) FILTER(WHERE kind='expense' AND (p_from IS NULL OR entry_date>=p_from) AND (p_to IS NULL OR entry_date<=p_to)),0),
  'closing_balance',coalesce(sum(CASE WHEN kind='expense' THEN -amount_paise ELSE amount_paise END) FILTER(WHERE p_to IS NULL OR entry_date<=p_to),0),
  'count',count(*) FILTER(WHERE (p_from IS NULL OR entry_date>=p_from) AND (p_to IS NULL OR entry_date<=p_to))
 ) FROM temple_private.finance_entries WHERE NOT voided;
$$;
REVOKE ALL ON FUNCTION temple_private.finance_safe_snapshot(jsonb),temple_private.finance_assert_ledger(),temple_private.finance_totals(date,date) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.finance_preview(p_actor uuid,p_session uuid,p_owner_mfa boolean,p_action text,p_input jsonb)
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
  SELECT coalesce(jsonb_agg(temple_private.finance_safe_snapshot(to_jsonb(x)) ORDER BY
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
      'action',c.action,'actor_member_id',c.actor_member_id,'reason',c.reason,'changed_at',c.changed_at,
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
REVOKE ALL ON FUNCTION public.finance_preview(uuid,uuid,boolean,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finance_preview(uuid,uuid,boolean,text,jsonb) TO service_role;
COMMIT;
