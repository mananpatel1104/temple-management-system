import { getSupabaseAdmin } from '../_shared/supabaseAdmin.ts';
import { jsonError, jsonSuccess } from '../_shared/response.ts';
import { corsHeaders } from '../_shared/cors.ts';

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  if (request.method !== 'POST') return jsonError('Method not allowed.', '400', 405);
  // Explicit opt-in staging secret; not a client-controlled build flag.
  if (Deno.env.get('VERIFIED_ACCOUNT_PREVIEW') !== 'enabled') return jsonError('Account preview unavailable.', '403');
  try {
    const bearer = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
    if (!bearer) return jsonError('Sign in required.', '401');
    const admin = getSupabaseAdmin();
    const { data: { user }, error: authError } = await admin.auth.getUser(bearer);
    if (authError || !user || user.role !== 'authenticated' || !user.email || !user.email_confirmed_at)
      return jsonError('Verified email required.', '401');
    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) return jsonError('Invalid request.');
    const input = body as Record<string, unknown>;
    if (input.action !== 'read' && input.action !== 'create') return jsonError('Invalid action.');
    // The ONLY identity used is the UUID returned by Auth, never a member ID,
    // role, phone, email or UUID supplied by the browser.
    if (input.action === 'create') {
      const name = typeof input.fullName === 'string' ? input.fullName.trim() : '';
      const mobile = input.mobileNumber === null ? '' : typeof input.mobileNumber === 'string' ? input.mobileNumber.trim() : '';
      const language = input.preferredLanguage;
      if (!name || name.length > 100 || (mobile && !/^\+?[0-9 ()-]{6,30}$/.test(mobile)) ||
          typeof language !== 'string' || !['en', 'gu', 'hi'].includes(language)) return jsonError('Invalid profile.');
      const { error } = await admin.rpc('create_verified_member', {
        p_auth_user_id: user.id, p_full_name: name, p_mobile_number: mobile || null, p_preferred_language: language,
      });
      if (error) return jsonError('Unable to create profile.', '409');
    }
    const { data, error } = await admin.from('members')
      .select('member_id,full_name,preferred_language,account_status,is_deleted')
      .eq('auth_user_id', user.id).maybeSingle();
    if (error) return jsonError('Unable to load profile.', '500');
    if (data && (data.account_status !== 'active' || data.is_deleted)) return jsonError('Account unavailable.', '403');
    const profile = data ? { member_id: data.member_id, full_name: data.full_name, preferred_language: data.preferred_language } : null;
    return jsonSuccess({ profile });
  } catch {
    return jsonError('Unable to complete request.', '500');
  }
});
