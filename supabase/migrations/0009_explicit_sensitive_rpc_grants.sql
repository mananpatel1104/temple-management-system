-- Explicit grants may exist separately from PUBLIC. Safe to repeat.
BEGIN;
REVOKE EXECUTE ON FUNCTION public.pin_hash(text), public.pin_verify(text,text),
  public.generate_member_id(), public.supreme_administrator_exists(),
  public.eligible_role_keys_for_category(text), public.dispatch_announcement_notifications(uuid),
  public.run_announcement_scheduler() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pin_hash(text), public.pin_verify(text,text),
  public.generate_member_id(), public.supreme_administrator_exists(),
  public.eligible_role_keys_for_category(text), public.dispatch_announcement_notifications(uuid),
  public.run_announcement_scheduler() TO postgres, service_role;
COMMIT;
