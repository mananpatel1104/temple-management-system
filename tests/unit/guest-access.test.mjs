import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import ts from 'typescript';

async function source(path) { return readFile(new URL(path, import.meta.url), 'utf8'); }
async function load(code) {
  const { outputText } = ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
  return import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));
}

test('legacy Saturday schedule is owner-only in both permission matrices', async () => {
  for (const path of ['../../src/modules/roles-permissions/config/permissionMatrix.ts','../../supabase/functions/_shared/permissionMatrix.ts']) {
    const matrix = await load(await source(path));
    for (const role of matrix.ALL_ROLES) {
      for (const action of ['manage_archive','view_saturday_schedule','edit_saturday_schedule']) {
        assert.equal(matrix.can(role, 'live_darshan', action), role === 'supreme_administrator');
      }
    }
  }
});

test('actual legacy live handler queries public Darshan only for anonymous/nonowner and refuses private archive and schedule', async () => {
  const matrix = await load(await source('../../supabase/functions/_shared/permissionMatrix.ts'));
  const records = {
    live_stream_config: [
      { stream_type:'darshan', stream_url:'https://example.invalid/public', is_live:true },
      { stream_type:'katha', stream_url:'https://example.invalid/legacy-private-meet', katha_title:'Synthetic private title', is_live:true },
    ],
    katha_archive: [{ archive_id:'KA', watch_url:'https://example.invalid/private-recording', is_deleted:false }],
    saturday_katha_schedule: [{ schedule_id:'SC', venue:'Synthetic private venue' }]
  };
  let handler;
  const reads = [];
  const prevDeno = globalThis.Deno;
  globalThis.Deno = { serve(fn) { handler = fn; } };
  const role = req => ({
    'Bearer synthetic-owner':'supreme_administrator',
    'Bearer synthetic-trustee':'trustee',
    'Bearer synthetic-head':'shreeji_yuvak_mandal_head',
  }[req.headers.get('Authorization')] ?? null);
  function jsonError(message, code) { return Response.json({success:false,message},{status:Number(code)}); }
  globalThis.__guestFixtures = {
    handleCorsPreflight: () => null,
    jsonError,
    jsonSuccess: data => Response.json({success:true,data}),
    resolveOptionalEditorRole: async req => role(req) ? { roleKey: role(req), memberId:'synthetic' } : null,
    requirePermission: async (req, module, action) => matrix.can(role(req), module, action) ? {granted:true,claims:{sub:'synthetic'},roleKey:role(req)} : {granted:false,response:jsonError('Not authorized',role(req)?'403':'401')},
    getSupabaseAdmin: () => ({from(table) {
      reads.push(table);
      let data = records[table].slice();
      const query = {
        select: () => query, eq: (key,value) => {data = data.filter(row => row[key]===value); return query;},
        order: () => query, range: () => query, limit: () => query,
        maybeSingle: async () => ({data:data[0]??null,error:null}),
        then: (resolve,reject) => Promise.resolve({data,error:null,count:data.length}).then(resolve,reject)
      };
      return query;
    }})
  };
  try {
    const code = (await source('../../supabase/functions/live-darshan/index.ts')).replace(/import\s*\{([^}]+)\}\s*from\s*'[^']+';/g, (_, names) => `const {${names}} = globalThis.__guestFixtures;`);
    await load(code);
    async function call(action, bearer) {
      const result = await handler(new Request('https://example.invalid/live-darshan',{method:'POST',headers:bearer?{Authorization:bearer}:{},body:JSON.stringify({action,role:'supreme_administrator'})}));
      return { status:result.status, json:await result.json() };
    }
    for (const bearer of [undefined,'Bearer forged','Bearer synthetic-trustee','Bearer synthetic-head']) {
      const publicData = await call('getStatus',bearer);
      assert.equal(publicData.status,200);
      assert.equal(publicData.json.data.darshan.streamUrl,'https://example.invalid/public');
      assert.equal(publicData.json.data.katha.streamUrl,null);
      assert.ok(!JSON.stringify(publicData.json).includes('Synthetic private'));
      const before=reads.length;
      assert.ok([401,403].includes((await call('listArchive',bearer)).status));
      assert.ok([401,403].includes((await call('getSaturdaySchedule',bearer)).status));
      assert.ok([401,403].includes((await call('updateSaturdaySchedule',bearer)).status));
      assert.equal(reads.length,before,'denied request must not read private tables');
    }
    assert.equal((await call('getStatus','Bearer synthetic-owner')).json.data.katha.streamUrl,'https://example.invalid/legacy-private-meet');
    assert.equal((await call('listArchive','Bearer synthetic-owner')).json.data.entries[0].archive_id,'KA');
    assert.equal((await call('getSaturdaySchedule','Bearer synthetic-owner')).json.data.schedule_id,'SC');
  } finally {
    delete globalThis.__guestFixtures;
    if (prevDeno===undefined) delete globalThis.Deno; else globalThis.Deno=prevDeno;
  }
});

test('legacy plaintext Katha cache is purged and archive requests require a session', async () => {
  const cache = await source('../../src/offline/cacheStrategies.ts');
  assert.match(cache, /'live-darshan-public-metadata-v2'/);
  assert.ok(!cache.includes('function cacheLiveDarshanMetadata'));
  const service = await source('../../src/modules/live-darshan/services/liveDarshanService.ts');
  assert.match(service,/listArchive\(sessionToken: string/);
  assert.ok(!service.includes('getCachedLiveDarshanMetadata'));
});
