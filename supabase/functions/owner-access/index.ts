import { getSupabaseAdmin } from '../_shared/supabaseAdmin.ts';
import { jsonError, jsonSuccess } from '../_shared/response.ts';
import { corsHeaders } from '../_shared/cors.ts';

// Call ONLY after Auth has validated the exact bearer token via getUser(token).
// The decoded claims are not independently trusted or accepted from request JSON.
function validatedClaims(token: string, id: string) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3 || !parts[1]) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')));
    if (claims.sub !== id || claims.role !== 'authenticated' ||
        typeof claims.exp !== 'number' || claims.exp <= Date.now() / 1000 ||
        typeof claims.session_id !== 'string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(claims.session_id)) return null;
    const methods: string[] = Array.isArray(claims.amr)
      ? claims.amr.flatMap((entry: unknown) => entry && typeof entry === 'object' &&
          'method' in entry && typeof entry.method === 'string' ? [entry.method] : [])
      : [];
    // OAuth AMR does not specify a provider. Google must be the sole enabled
    // external provider in this deployment; the DB also rejects non-Google
    // external identities on the designated account.
    const googleSession = methods.includes('oauth') &&
      !methods.some(method => !['oauth', 'totp'].includes(method));
    return { sessionId: claims.session_id as string, googleSession,
      mfaVerified: claims.aal === 'aal2' && methods.includes('totp') };
  } catch { return null; }
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  if (request.method !== 'POST') return jsonError('Method not allowed.', '400', 405);
  if (Deno.env.get('VERIFIED_ACCOUNT_PREVIEW') !== 'enabled' ||
      Deno.env.get('OWNER_ACCESS_PREVIEW') !== 'enabled') return jsonError('Owner preview unavailable.', '403');
  try {
    const bearer = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
    if (!bearer) return jsonError('Sign in required.', '401');
    const admin = getSupabaseAdmin();
    const { data: { user }, error: authError } = await admin.auth.getUser(bearer);
    if (authError || !user || user.role !== 'authenticated' || !user.email || !user.email_confirmed_at)
      return jsonError('Verified email required.', '401');
    const claims = validatedClaims(bearer, user.id);
    if (!claims) return jsonError('Valid session required.', '401');
    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body) ||
        !('action' in body) || (body.action !== 'status' && body.action !== 'check'))
      return jsonError('Invalid request.');
    const { data: owner, error } = await admin.rpc('verified_owner_status', {
      p_auth_user_id: user.id, p_session_id: claims.sessionId,
    });
    if (error) return jsonError('Unable to verify owner.', '500');
    const isOwner = owner === true;
    const googleSession = isOwner && claims.googleSession;
    const mfaVerified = googleSession && claims.mfaVerified;
    if (body.action === 'check') {
      if (!mfaVerified) return jsonError('Owner Google sign-in and authenticator verification required.', '403');
      // A protected read-only preview, not a grant of legacy editor privileges.
      return jsonSuccess({ accessGranted: true });
    }
    return jsonSuccess({ owner: isOwner, googleSession, mfaVerified });
  } catch { return jsonError('Unable to complete request.', '500'); }
});
