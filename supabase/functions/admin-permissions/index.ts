import { getSupabaseAdmin } from '../_shared/supabaseAdmin.ts';
import { jsonError, jsonSuccess } from '../_shared/response.ts';
import { corsHeaders } from '../_shared/cors.ts';

// Auth.getUser must validate this exact bearer before claims are inspected.
// Keep this gate at least as strict as owner-access. No client role/UUID input.
function verifiedClaims(token: string, userId: string) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3 || !parts[1]) return null;
    const encoded = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const c = JSON.parse(atob(encoded.padEnd(Math.ceil(encoded.length / 4) * 4, '=')));
    if (c.sub !== userId || c.role !== 'authenticated' ||
        typeof c.exp !== 'number' || c.exp <= Date.now() / 1000 ||
        typeof c.session_id !== 'string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(c.session_id)) return null;
    const amr = Array.isArray(c.amr) ? c.amr : [];
    const methods = amr.map((a: unknown) => a && typeof a === 'object' && 'method' in a ? a.method : null);
    const mfa = c.aal === 'aal2' && methods.includes('oauth') && methods.includes('totp') &&
      methods.every((method: unknown) => method === 'oauth' || method === 'totp');
    const now = Date.now() / 1000;
    const fresh = mfa && amr.some((a: unknown) => a && typeof a === 'object' &&
      'method' in a && a.method === 'totp' && 'timestamp' in a &&
      typeof a.timestamp === 'number' && a.timestamp <= now + 30 && a.timestamp >= now - 900);
    return { sessionId: c.session_id as string, mfa, fresh };
  } catch { return null; }
}

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  if (request.method !== 'POST') return jsonError('Method not allowed.', '400', 405);
  if (['VERIFIED_ACCOUNT_PREVIEW','OWNER_ACCESS_PREVIEW','ADMIN_PERMISSIONS_PREVIEW']
      .some(flag => Deno.env.get(flag) !== 'enabled')) return jsonError('Permission preview unavailable.', '403');
  try {
    const bearer = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
    if (!bearer) return jsonError('Sign in required.', '401');
    const admin = getSupabaseAdmin();
    const { data: { user }, error: authError } = await admin.auth.getUser(bearer);
    if (authError || !user || user.role !== 'authenticated' || !user.email || !user.email_confirmed_at)
      return jsonError('Verified email required.', '401');
    const claims = verifiedClaims(bearer, user.id);
    if (!claims) return jsonError('Valid session required.', '401');
    const raw: unknown = await request.json().catch(() => null);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return jsonError('Invalid request.');
    const body = raw as Record<string, unknown>;
    if (body.action === 'mine') {
      const { data, error } = await admin.rpc('verified_member_permissions', {
        p_auth_user_id: user.id, p_session_id: claims.sessionId,
      });
      return error || !Array.isArray(data) ? jsonError('Unable to load permissions.','500') : jsonSuccess({ permissions: data });
    }
    if (!['directory','set','history'].includes(String(body.action))) return jsonError('Invalid action.');
    // Google must be the only enabled external provider. DB checks the
    // designated owner's current session, Google identity and active membership.
    if (!claims.mfa) return jsonError('Owner Google sign-in and authenticator verification required.','403');
    const { data: owner, error: ownerError } = await admin.rpc('verified_owner_status', {
      p_auth_user_id: user.id, p_session_id: claims.sessionId,
    });
    if (ownerError) return jsonError('Unable to verify owner.','500');
    if (owner !== true) return jsonError('Owner authorization required.','403');
    const actor = { p_actor: user.id, p_session: claims.sessionId };
    const offset = body.offset ?? 0;
    if (typeof offset !== 'number' || !Number.isInteger(offset) || offset < 0 || offset > 1000000) return jsonError('Invalid offset.');
    if (body.action === 'directory') {
      const search = body.search ?? '';
      if (typeof search !== 'string' || search.length > 100) return jsonError('Invalid search.');
      const { data, error } = await admin.rpc('admin_permission_directory', { ...actor, p_search: search, p_offset: offset });
      return error ? jsonError('Unable to load directory.',error.code === '42501' ? '403' : '500') : jsonSuccess(data);
    }
    if (body.action === 'history') {
      const { data, error } = await admin.rpc('admin_permission_history', { ...actor, p_offset: offset });
      return error ? jsonError('Unable to load history.',error.code === '42501' ? '403' : '500') : jsonSuccess(data);
    }
    if (!claims.fresh) return jsonError('Recent authenticator verification required. Sign in again.','403');
    if (typeof body.memberId !== 'string' || body.memberId.length < 1 || body.memberId.length > 100 ||
        typeof body.permission !== 'string' || !/^[a-z_]+\.[a-z_]+$/.test(body.permission) ||
        body.permission.length > 80 || typeof body.enabled !== 'boolean') return jsonError('Invalid permission request.');
    const { data, error } = await admin.rpc('admin_permission_set', {
      ...actor, p_target_member_id: body.memberId, p_permission_key: body.permission, p_enabled: body.enabled,
    });
    return error ? jsonError('Permission change rejected.',error.code === '42501' ? '403' : '409') : jsonSuccess(data);
  } catch { return jsonError('Unable to complete request.','500'); }
});
