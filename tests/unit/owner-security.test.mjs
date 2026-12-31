import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const source = path => readFile(new URL(path, import.meta.url), 'utf8');
test('real owner handler fails closed except designated verified Google + TOTP session', async () => {
  const id = '00000000-0000-4000-8000-000000000001';
  const sid = '00000000-0000-4000-8000-000000000002';
  const user = { id, role: 'authenticated', email: 'owner@example.test', email_confirmed_at: '2026-12-29' };
  const segment = x => Buffer.from(JSON.stringify(x)).toString('base64url');
  let validToken = '';
  let enabled = false;
  let owner = true;
  let rpcError = false;
  const calls = [];
  const token = (overrides = {}) => segment({ alg: 'synthetic' }) + '.' +
    segment({ sub: id, role: 'authenticated', exp: Date.now() / 1000 + 3600, session_id: sid,
      aal: 'aal2', amr: [{ method: 'oauth' }, { method: 'totp' }], ...overrides }) + '.synthetic';
  const admin = {
    auth: { getUser: async bearer => ({ data: { user: bearer === validToken ? user : null }, error: bearer === validToken ? null : true }) },
    rpc: async (name, args) => {
      calls.push([name, args]);
      return { data: owner, error: rpcError };
    },
  };
  const response = (status, data) => new Response(JSON.stringify(data), { status });
  const stub = `let handler; const Deno = { env: { get: () => enabledRef() ? 'enabled' : null }, serve: fn => { handler = fn; } };
  const getSupabaseAdmin = () => admin; const corsHeaders = {};
  const jsonError = (message, code='400', status=Number(code)) => response(status, { message });
  const jsonSuccess = data => response(200,data);`;
  const code = (await source('../../supabase/functions/owner-access/index.ts')).replace(/^import .*;\s*$/gm,'');
  const compiled = ts.transpileModule(stub + code,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
  const handler = new Function('admin','response','enabledRef',compiled+'\nreturn handler;')(admin,response,()=>enabled);
  const send = (action, bearer, extra = {}) => handler(new Request('https://example.test/owner',{
    method:'POST',headers:bearer ? {Authorization:'Bearer '+bearer} : {},body:JSON.stringify({action,...extra}),
  }));
  const verified = async (claims, expected) => {
    validToken = token(claims);
    assert.equal((await send('check',validToken)).status,expected);
  };
  validToken = token();
  assert.equal((await send('check',validToken)).status,403);
  assert.equal(calls.length,0);
  enabled=true;
  assert.equal((await send('check','')).status,401);
  assert.equal((await send('check',token({amr:[{method:'oauth'}]}))).status,401);
  assert.equal(calls.length,0);
  await verified({aal:'aal1',amr:[{method:'oauth'}]},403);
  await verified({aal:'aal2',amr:[{method:'oauth'}]},403);
  await verified({amr:[{method:'password'},{method:'totp'}]},403);
  await verified({amr:[{method:'recovery'},{method:'totp'}]},403);
  await verified({amr:[{method:'oauth'},{method:'password'},{method:'totp'}]},403);
  await verified({amr:[]},403);
  await verified({exp:1},401);
  await verified({session_id:'bad'},401);
  await verified({sub:'other'},401);
  await verified({role:'service_role'},401);
  owner=false;
  validToken=token();
  assert.equal((await send('check',validToken,{owner:true,aal:'aal2',auth_user_id:id})).status,403);
  assert.deepEqual(await (await send('status',validToken)).json(),{owner:false,googleSession:false,mfaVerified:false});
  owner=true; rpcError=true;
  assert.equal((await send('check',validToken)).status,500);
  rpcError=false;
  await verified({},200);
  assert.deepEqual(await (await send('status',validToken)).json(),{owner:true,googleSession:true,mfaVerified:true});
  assert.deepEqual(await (await send('check',validToken)).json(),{accessGranted:true});
  assert.equal((await send('promote',validToken)).status,400);
  assert.ok(calls.every(c => c[0] === 'verified_owner_status' && c[1].p_auth_user_id === id && c[1].p_session_id === sid));
});

test('owner binding has one private row, service-only lookup, active member and current session checks', async () => {
  const sql = await source('../../supabase/migrations/0013_supreme_owner_preview.sql');
  assert.match(sql,/PRIMARY KEY DEFAULT true CHECK \(singleton\)/);
  assert.match(sql,/REFERENCES auth\.users\(id\) ON DELETE RESTRICT/);
  assert.match(sql,/ENABLE ROW LEVEL SECURITY/);
  assert.match(sql,/REVOKE ALL ON TABLE temple_private\.supreme_owner FROM PUBLIC, anon, authenticated, service_role/);
  assert.match(sql,/SECURITY DEFINER SET search_path = ''/);
  assert.match(sql,/JOIN auth\.sessions AS s ON s\.id = p_session_id AND s\.user_id = u\.id/);
  assert.match(sql,/m\.account_status = 'active' AND NOT m\.is_deleted/);
  assert.match(sql,/i\.provider = 'google'/);
  assert.match(sql,/i\.provider NOT IN \('google', 'email'\)/);
  assert.match(sql,/REVOKE ALL ON FUNCTION public\.verified_owner_status\(uuid,uuid\) FROM PUBLIC, anon, authenticated/);
  assert.match(sql,/GRANT EXECUTE ON FUNCTION public\.verified_owner_status\(uuid,uuid\) TO service_role/);
  assert.doesNotMatch(sql,/INSERT INTO|UPDATE public\.members|DROP TABLE|CREATE POLICY|DISABLE ROW LEVEL SECURITY/i);
});
