// Auth.getUser must validate this exact bearer before claims are inspected.
// Keep this gate at least as strict as owner-access. No client role/UUID input.
export function verifiedSessionClaims(token: string, userId: string) {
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
