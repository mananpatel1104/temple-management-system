import { handleCorsPreflight } from '../_shared/cors.ts';
import { jsonError, jsonSuccess } from '../_shared/response.ts';
import { getSupabaseAdmin } from '../_shared/supabaseAdmin.ts';
import { resolveOptionalEditorRole } from '../_shared/rbac.ts';
import { isNonEmptyString } from '../_shared/validation.ts';

import { createNotificationCredential, hashNotificationCredential, isNotificationCredential } from '../_shared/notificationCredential.ts';

/** Private notification access: validated editor session or active devotee device credential.
 * Member IDs alone are never accepted. Activation codes are single-use and expire.
 */
Deno.serve(async (req) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  if (req.method !== 'POST') {
    return jsonError('Method not allowed.', '400', 405);
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return jsonError('Invalid JSON body.', '400');
  }

  const action = body.action;
  if (typeof action !== 'string') {
    return jsonError('action is required.', '400');
  }

  switch (action) {
    case 'activate':
      return handleActivate(body);
    case 'list':
      return handleList(req, body);
    case 'markRead':
      return handleMarkRead(req, body);
    default:
      return jsonError(`Unknown action "${action}".`, '400');
  }
});

async function resolveRecipientMemberId(
  req: Request,
  body: Record<string, unknown>,
): Promise<{ ok: true; memberId: string } | { ok: false; response: Response }> {
  const editor = await resolveOptionalEditorRole(req);
  if (editor) return { ok: true, memberId: editor.memberId };

  const denied = { ok: false as const, response: jsonError('Notification activation required.', '401') };
  if (!isNonEmptyString(body.memberId) || !isNotificationCredential(body.notificationCredential)) return denied;
  const { data: member, error } = await getSupabaseAdmin()
    .from('members')
    .select('member_id, roles!inner(role_key)')
    .eq('member_id', body.memberId)
    .eq('notification_token_hash', await hashNotificationCredential(body.notificationCredential))
    .eq('roles.role_key', 'devotee')
    .eq('account_status', 'active')
    .eq('is_deleted', false)
    .maybeSingle();
  if (error) return { ok: false, response: jsonError('Unable to verify notification identity.', '500') };
  return member ? { ok: true, memberId: member.member_id } : denied;
}

async function handleActivate(body: Record<string, unknown>): Promise<Response> {
  const denied = () => jsonError('Invalid or expired activation code.', '401');
  if (!isNonEmptyString(body.memberId) || !isNotificationCredential(body.code)) return denied();
  const admin = getSupabaseAdmin();
  const { data: role, error: roleError } = await admin.from('roles').select('role_id').eq('role_key', 'devotee').single();
  if (roleError || !role) return jsonError('Activation unavailable.', '500');
  const credential = createNotificationCredential();
  // The conditional UPDATE consumes the code atomically, even for concurrent requests.
  const { data: member, error } = await admin.from('members')
    .update({
      notification_token_hash: await hashNotificationCredential(credential),
      notification_activation_hash: null,
      notification_activation_expires_at: null,
    })
    .eq('member_id', body.memberId)
    .eq('role_id', role.role_id)
    .eq('account_status', 'active')
    .eq('is_deleted', false)
    .eq('notification_activation_hash', await hashNotificationCredential(body.code))
    .gt('notification_activation_expires_at', new Date().toISOString())
    .select('member_id, full_name, mobile_number, preferred_language, registration_date')
    .maybeSingle();
  if (error) return jsonError('Activation unavailable.', '500');
  if (!member) return denied();
  return jsonSuccess({ ...member, role: 'devotee', notification_credential: credential }, 'Notifications activated.');
}

// FR-NOT: "Get Notifications" — SRS 23.17. Newest first; grouping by
// date (SRS 24.16) is a presentation concern handled client-side.
async function handleList(req: Request, body: Record<string, unknown>): Promise<Response> {
  const recipient = await resolveRecipientMemberId(req, body);
  if (!recipient.ok) return recipient.response;

  const limitRaw = body.limit;
  const limit = typeof limitRaw === 'number' && limitRaw > 0 && limitRaw <= 100 ? limitRaw : 50;

  const admin = getSupabaseAdmin();
  const { data, error, count } = await admin
    .from('notifications')
    .select('notification_id, title, reference_type, reference_id, is_read, created_at', {
      count: 'exact',
    })
    .eq('member_id', recipient.memberId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    console.error('notifications list failed', error);
    return jsonError('Unable to load notifications.', '500');
  }

  const { count: unreadCount, error: unreadError } = await admin
    .from('notifications')
    .select('notification_id', { count: 'exact', head: true })
    .eq('member_id', recipient.memberId)
    .eq('is_read', false);

  if (unreadError) {
    console.error('notifications unread count failed', unreadError);
  }

  return jsonSuccess({
    notifications: data ?? [],
    total: count ?? (data?.length ?? 0),
    unread_count: unreadError ? null : unreadCount ?? 0,
  });
}

// FR-NOT / SRS 23.17 "Mark as Read" — PUT /api/notifications/read/{id}
// in the SRS's abstract API list; implemented as an action on this
// project's single action-routed function, matching the
// announcements/member-management convention (see those files' header
// comments). Ownership is enforced by scoping the update to
// (notification_id = id AND member_id = resolvedMemberId) — a
// mismatched/foreign id updates zero rows and is reported as not found,
// never silently succeeding against someone else's notification.
async function handleMarkRead(req: Request, body: Record<string, unknown>): Promise<Response> {
  const recipient = await resolveRecipientMemberId(req, body);
  if (!recipient.ok) return recipient.response;

  const id = body.id;
  if (!isNonEmptyString(id)) {
    return jsonError('id is required.', '400');
  }

  const admin = getSupabaseAdmin();
  const { data, error } = await admin
    .from('notifications')
    .update({ is_read: true })
    .eq('notification_id', id)
    .eq('member_id', recipient.memberId)
    .select('notification_id, is_read')
    .maybeSingle();

  if (error) {
    console.error('notifications markRead failed', error);
    return jsonError('Unable to update notification.', '500');
  }

  if (!data) {
    // Either the id does not exist, or it belongs to a different
    // member — both are reported identically (no ownership oracle).
    return jsonError('Notification not found.', '404');
  }

  return jsonSuccess({ notification_id: data.notification_id, is_read: data.is_read }, 'Marked as read.');
}
