/** One explicit release mode, separate from local development flags. */
export function resolveReleaseMode(options: {
  appEnv: string;
  host: string;
  release?: string;
  authPreview?: string;
  contentPreview?: string;
}) {
  if (options.appEnv === 'production') {
    if (options.release !== 'enabled') {
      throw new Error('Production requires the verified temple release; legacy mode is prohibited.');
    }
    return { verifiedAuth: true, templeContent: true };
  }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(options.host);
  const verifiedAuth = local && options.authPreview === 'enabled';
  return { verifiedAuth, templeContent: verifiedAuth && options.contentPreview === 'enabled' };
}

// Defense in depth for the client. The deployed server must independently
// authenticate the bearer and authorize every protected action.
const verifiedFunctions = new Set([
  'verified-account', 'owner-access', 'admin-permissions', 'thal',
  'finance', 'temple-content', 'temple-notify',
]);
export function isVerifiedFunction(name: string): boolean {
  return verifiedFunctions.has(name);
}
