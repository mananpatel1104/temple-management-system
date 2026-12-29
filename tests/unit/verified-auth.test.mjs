import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const source = path => readFile(new URL(path, import.meta.url), 'utf8');
test('verified account endpoint rejects missing, invalid or unconfirmed identity and ignores forged roles', async () => {
  let handler;
  let enabled = false;
  let user = null;
  let db = null;
  const calls = [];
  const admin = {
    auth: { getUser: async token => { calls.push(['auth', token]); return { data: { user }, error: null }; } },
    rpc: async (fn, args) => {
      calls.push(['rpc', fn, args]);
      db ??= { member_id: 'DEV-TEST', full_name: args.p_full_name, preferred_language: args.p_preferred_language, account_status: 'active', is_deleted: false };
      return { error: null };
    },
    from: table => {
      calls.push(['table', table]);
      return { select: () => ({ eq: (column, id) => {
        calls.push(['scope', column, id]);
        return { maybeSingle: async () => ({ data: db, error: null }) };
      } }) };
    },
  };
  const response = (status, body) => new Response(JSON.stringify(body), { status });
  const stub = `
    let handler; const Deno = { env: { get: () => enabled ? 'enabled' : null }, serve: fn => { handler = fn; } };
    const getSupabaseAdmin = () => admin;
    const corsHeaders = {};
    const jsonError = (message, code='400', status=Number(code)) => response(status, { message });
    const jsonSuccess = data => response(200, data);
  `;
  const code = (await source('../../supabase/functions/verified-account/index.ts')).replace(/^import .*;\s*$/gm, '');
  const compiled = ts.transpileModule(stub + code, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
  handler = new Function('admin', 'response', 'enabledRef', compiled.replace('enabled ?', 'enabledRef() ?') + '\nreturn handler;')(admin, response, () => enabled);
  const invoke = (body, token = 'synthetic-token') => handler(new Request('https://example.test/account', {
    method: 'POST', headers: token ? { Authorization: 'Bearer ' + token } : {}, body: JSON.stringify(body),
  }));
  assert.equal((await invoke({ action: 'read' })).status, 403);
  assert.equal(calls.length, 0);
  enabled = true;
  assert.equal((await invoke({ action: 'read' }, '')).status, 401);
  assert.equal((await invoke({ action: 'read' })).status, 401);
  user = { id: 'verified-owner', email: 'test@example.test', role: 'authenticated' };
  assert.equal((await invoke({ action: 'create', fullName: 'Test' })).status, 401);
  assert.ok(!calls.some(c => c[0] === 'rpc' || c[0] === 'table'));
  user.email_confirmed_at = '2026-12-29T00:00:00Z';
  assert.deepEqual(await (await invoke({ action: 'read', auth_user_id: 'other' })).json(), { profile: null });
  assert.equal((await invoke({ action: 'create', fullName: '', preferredLanguage: 'en' })).status, 400);
  const result = await invoke({ action: 'create', fullName: 'Test Devotee', mobileNumber: null, preferredLanguage: 'en', role: 'supreme_administrator', member_id: 'OTHER', auth_user_id: 'other' });
  assert.equal(result.status, 200);
  assert.deepEqual(await result.json(), { profile: { member_id: 'DEV-TEST', full_name: 'Test Devotee', preferred_language: 'en' } });
  const rpc = calls.find(c => c[0] === 'rpc');
  assert.deepEqual(rpc, ['rpc', 'create_verified_member', { p_auth_user_id: 'verified-owner', p_full_name: 'Test Devotee', p_mobile_number: null, p_preferred_language: 'en' }]);
  assert.ok(calls.filter(c => c[0] === 'scope').every(c => c[1] === 'auth_user_id' && c[2] === 'verified-owner'));
  db.account_status = 'suspended';
  assert.equal((await invoke({ action: 'read' })).status, 403);
  db.account_status = 'active'; db.is_deleted = true;
  assert.equal((await invoke({ action: 'read' })).status, 403);
});

test('migration is additive and protects account creation RPC with service-role-only access', async () => {
  const sql = await source('../../supabase/migrations/0011_verified_auth_identity.sql');
  assert.match(sql, /auth_user_id uuid UNIQUE REFERENCES auth\.users\(id\)/);
  assert.match(sql, /email_confirmed_at IS NOT NULL/);
  assert.match(sql, /role_key = 'devotee'/);
  assert.match(sql, /ON CONFLICT \(auth_user_id\) DO NOTHING/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.create_verified_member\(uuid,text,text,text\) FROM PUBLIC, anon, authenticated/);
  assert.match(sql, /GRANT EXECUTE .* TO service_role/);
  assert.doesNotMatch(sql, /\b(?:DELETE FROM|DROP TABLE|CREATE POLICY|DISABLE ROW LEVEL SECURITY)\b/i);
});
