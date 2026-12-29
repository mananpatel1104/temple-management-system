-- Additive only: preserve members, notifications and all existing roles.
BEGIN;
ALTER TABLE public.members
  ADD COLUMN IF NOT EXISTS notification_token_hash text,
  ADD COLUMN IF NOT EXISTS notification_activation_hash text,
  ADD COLUMN IF NOT EXISTS notification_activation_expires_at timestamptz;
-- Existing RLS is deny-by-default; do not open any client policies.
ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION public.revoke_notification_identity_on_member_change()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.role_id IS DISTINCT FROM OLD.role_id
    OR NEW.account_status IS DISTINCT FROM OLD.account_status
    OR NEW.is_deleted IS DISTINCT FROM OLD.is_deleted THEN
    NEW.notification_token_hash := NULL;
    NEW.notification_activation_hash := NULL;
    NEW.notification_activation_expires_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.revoke_notification_identity_on_member_change() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS revoke_notification_identity_on_member_change ON public.members;
CREATE TRIGGER revoke_notification_identity_on_member_change
BEFORE UPDATE OF role_id, account_status, is_deleted ON public.members
FOR EACH ROW EXECUTE FUNCTION public.revoke_notification_identity_on_member_change();
COMMIT;
