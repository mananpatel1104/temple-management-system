// CI only: fail without printing credentials; never publish to the old project.
const expectedUrl = 'https://rpscdcxrlamhnnxeqpds.supabase.co';
const expectedBase = '/temple-management-system/';
const env = process.env;
function fail(reason) { console.error(reason); process.exit(1); }
if (env.VITE_APP_ENV !== 'production' || env.VITE_VERIFIED_RELEASE !== 'enabled') fail('Verified production release not enabled.');
if (env.VITE_SUPABASE_URL !== expectedUrl) fail('Production URL must point to the approved Heranj backend.');
if (env.VITE_BASE_PATH !== expectedBase) fail('Unexpected production base path.');
const key = env.VITE_SUPABASE_ANON_KEY || '';
// The seven Edge functions were tested with a public anon JWT. Reject secret,
// service_role, mismatched project and unrecognized credentials.
let claims;
try {
  const segments = key.split('.');
  if (segments.length !== 3 || !segments.every(Boolean)) throw Error();
  claims = JSON.parse(Buffer.from(segments[1], 'base64url').toString('utf8'));
} catch { fail('Use the approved project public anon JWT, not a secret key.'); }
if (claims.role !== 'anon' || claims.ref !== 'rpscdcxrlamhnnxeqpds') fail('Unexpected public key role or project.');
console.log('Production client configuration passed (no credentials printed).');
