import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import ts from 'typescript';

async function source(path) { return readFile(new URL(path, import.meta.url), 'utf8'); }
async function load(code) {
  const { outputText } = ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
  return import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));
}
const credential = await load(await source('../../supabase/functions/_shared/notificationCredential.ts'));
const vault = await load(await source('../../src/offline/notificationVault.ts'));
const matrix = await load(await source('../../supabase/functions/_shared/permissionMatrix.ts'));
const passphrase = 'synthetic strong test passphrase only';
const privateData = { notifications: [{ title: 'Synthetic private title' }], total: 1, unread_count: 1 };

test('credentials are 256-bit random hexadecimal values and stored as hashes', async () => {
  const a = credential.createNotificationCredential(), b = credential.createNotificationCredential();
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.notEqual(a, b);
  assert.notEqual(await credential.hashNotificationCredential(a), a);
  assert.notEqual(await credential.hashNotificationCredential(a), await credential.hashNotificationCredential(b));
  for (const invalid of [undefined, null, 'DEV-00001', 'a'.repeat(63), 'z'.repeat(64)]) {
    assert.equal(credential.isNotificationCredential(invalid), false);
  }
});

test('only Supreme Administrator may issue notification activation codes', () => {
  for (const role of matrix.ALL_ROLES) {
    assert.equal(matrix.can(role, 'member_management', 'issue_notification_code'), role === 'supreme_administrator');
  }
});

test('encrypted snapshots hide plaintext and round-trip with fresh randomness', async () => {
  const scope = await vault.notificationScope('DEV-A', 'a'.repeat(64), false);
  const snapshot = await vault.encryptSnapshot(privateData, passphrase, scope);
  const second = await vault.encryptSnapshot(privateData, passphrase, scope);
  assert.notDeepEqual(snapshot.salt, second.salt);
  assert.notDeepEqual(snapshot.iv, second.iv);
  assert.notDeepEqual(snapshot.ciphertext, second.ciphertext);
  assert.ok(!JSON.stringify(snapshot).includes(privateData.notifications[0].title));
  assert.ok(!JSON.stringify(snapshot).includes(passphrase));
  assert.deepEqual(await vault.decryptSnapshot(snapshot, passphrase, scope), privateData);
});

test('wrong password, wrong member/device, and editor/devotee scope fail closed', async () => {
  const scope = await vault.notificationScope('DEV-A', 'a'.repeat(64), false);
  const snapshot = await vault.encryptSnapshot(privateData, passphrase, scope);
  await assert.rejects(vault.decryptSnapshot(snapshot, 'wrong synthetic passphrase', scope));
  for (const alt of [
    await vault.notificationScope('DEV-B', 'a'.repeat(64), false),
    await vault.notificationScope('DEV-A', 'b'.repeat(64), false),
    await vault.notificationScope('DEV-A', 'a'.repeat(64), true),
  ]) await assert.rejects(vault.decryptSnapshot(snapshot, passphrase, alt));
  await assert.rejects(vault.encryptSnapshot(privateData, '123456', scope));
});

test('tampered ciphertext, expiration and editor session expiry fail closed', async () => {
  const scope = await vault.notificationScope('DEV-A', 'a'.repeat(64), true);
  const now = Date.now();
  const snapshot = await vault.encryptSnapshot(privateData, passphrase, scope, now + 1000, now);
  assert.equal(snapshot.expiresAt, now + 1000);
  const modified = structuredClone(snapshot);
  modified.ciphertext[0] ^= 1;
  await assert.rejects(vault.decryptSnapshot(modified, passphrase, scope, now));
  await assert.rejects(vault.decryptSnapshot({ ...snapshot, expiresAt: now + 2000 }, passphrase, scope, now));
  await assert.rejects(vault.decryptSnapshot(snapshot, passphrase, scope, now + 1000));
  const regular = await vault.encryptSnapshot(privateData, passphrase, scope, Infinity, now);
  assert.equal(regular.expiresAt, now + vault.SNAPSHOT_MAX_AGE_MS);
});

test('logout/delete removes the encrypted snapshot rather than only its in-memory state', () => {
  const previous = globalThis.localStorage;
  const storage = new Map();
  globalThis.localStorage = { getItem: k => storage.get(k) ?? null, setItem: (k,v) => storage.set(k,v), removeItem: k => storage.delete(k) };
  try {
    vault.saveNotificationVault({ version: 1, expiresAt: Date.now() + 10000 });
    assert.ok(storage.has(vault.NOTIFICATION_VAULT_KEY));
    vault.clearNotificationVault();
    assert.equal(vault.loadNotificationVault(), null);
  } finally {
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
  }
});

// Exercise the actual notification Edge handler with an in-memory PostgREST
// double. These test query scoping and handler behavior, not live Supabase RLS.
test('notification handler rejects impersonation and atomically consumes activation codes', async () => {
  const a = credential.createNotificationCredential(), b = credential.createNotificationCredential();
  const code = credential.createNotificationCredential();
  const rows = {
    roles: [{ role_id: 1, role_key: 'devotee' }],
    members: [
      { member_id: 'A', role_id: 1, roles: { role_key: 'devotee' }, account_status: 'active', is_deleted: false, notification_token_hash: await credential.hashNotificationCredential(a) },
      { member_id: 'B', role_id: 1, roles: { role_key: 'devotee' }, account_status: 'active', is_deleted: false, notification_token_hash: await credential.hashNotificationCredential(b), notification_activation_hash: await credential.hashNotificationCredential(code), notification_activation_expires_at: new Date(Date.now()+60000).toISOString() },
    ],
    notifications: [{ member_id: 'A', notification_id: 'NA', title: 'A only', is_read: false }, { member_id: 'B', notification_id: 'NB', title: 'B only', is_read: false }],
  };
  const database = { from(table) {
    const filters = [];
    let changes, head = false, limit = Infinity;
    const query = {
      select(_columns, opts) { head = !!opts?.head; return query; },
      eq(key, value) { filters.push(row => key.split('.').reduce((item, name) => item?.[name], row) === value); return query; },
      gt(key, value) { filters.push(row => row[key] > value); return query; },
      update(fields) { changes = fields; return query; },
      order() { return query; },
      limit(n) { limit = n; return query; },
      execute(single) {
        const found = rows[table].filter(row => filters.every(pred => pred(row)));
        if (changes) found.forEach(row => Object.assign(row, changes));
        return { data: head ? null : single ? found[0] ?? null : found.slice(0, limit), count: found.length, error: null };
      },
      maybeSingle() { return Promise.resolve(query.execute(true)); },
      single() { return query.maybeSingle(); },
      then(resolve, reject) { return Promise.resolve(query.execute(false)).then(resolve, reject); },
    };
    return query;
  }};
  const prevDeno = globalThis.Deno;
  let handler;
  globalThis.Deno = { serve(fn) { handler = fn; } };
  globalThis.__notificationFixtures = {
    ...credential,
    handleCorsPreflight: () => null,
    getSupabaseAdmin: () => database,
    resolveOptionalEditorRole: req => req.headers.get('Authorization') === 'Bearer editor-A' ? { memberId: 'A', roleKey: 'trustee' } : null,
    isNonEmptyString: v => typeof v === 'string' && v.trim().length > 0,
    jsonError: (message, code) => Response.json({ success: false, message }, { status: Number(code) }),
    jsonSuccess: data => Response.json({ success: true, data }),
  };
  try {
    const handlerCode = (await source('../../supabase/functions/notifications/index.ts')).replace(/import\s*\{([^}]+)\}\s*from\s*'[^']+';/g, (_, names) => `const {${names}} = globalThis.__notificationFixtures;`);
    await load(handlerCode);
    const call = async (body, bearer) => {
      const res = await handler(new Request('https://example.invalid/notifications', {method:'POST', headers: bearer ? {Authorization: bearer} : {}, body: JSON.stringify(body)}));
      return { status: res.status, body: await res.json() };
    };
    assert.equal((await call({action:'list', memberId:'A'})).status, 401);
    assert.equal((await call({action:'list', memberId:'B', notificationCredential:a})).status, 401);
    const own = await call({action:'list', memberId:'A', notificationCredential:a});
    assert.equal(own.status, 200);
    assert.deepEqual(own.body.data.notifications.map(n => n.notification_id), ['NA']);
    assert.equal((await call({action:'markRead', memberId:'A', notificationCredential:a, id:'NB'})).status, 404);
    assert.equal(rows.notifications[1].is_read, false);
    assert.equal((await call({action:'markRead', memberId:'A', notificationCredential:a, id:'NA'})).status, 200);
    const editor = await call({action:'list', memberId:'B', notificationCredential:b}, 'Bearer editor-A');
    assert.deepEqual(editor.body.data.notifications.map(n => n.notification_id), ['NA']);
    rows.members[0].account_status = 'locked';
    assert.equal((await call({action:'list', memberId:'A', notificationCredential:a})).status, 401);
    rows.members[0].account_status = 'active'; rows.members[0].is_deleted = true;
    assert.equal((await call({action:'list', memberId:'A', notificationCredential:a})).status, 401);
    const [first, second] = await Promise.all([call({action:'activate',memberId:'B',code}), call({action:'activate',memberId:'B',code})]);
    assert.deepEqual([first.status,second.status].sort(), [200,401]);
    const token = [first,second].find(result => result.status===200).body.data.notification_credential;
    assert.equal(rows.members[1].notification_token_hash, await credential.hashNotificationCredential(token));
    assert.equal((await call({action:'list',memberId:'B',notificationCredential:b})).status,401);
    assert.equal((await call({action:'list',memberId:'B',notificationCredential:token})).status,200);
    rows.members[1].notification_activation_hash = await credential.hashNotificationCredential(code);
    rows.members[1].notification_activation_expires_at = new Date(Date.now()-1000).toISOString();
    assert.equal((await call({action:'activate',memberId:'B',code})).status,401);
  } finally {
    delete globalThis.__notificationFixtures;
    if (prevDeno === undefined) delete globalThis.Deno; else globalThis.Deno = prevDeno;
  }
});

test('legacy private caches are removed and the service worker no longer caches API responses', async () => {
  const config = await source('../../vite.config.ts');
  assert.match(config, /navigateFallback: 'index.html'/);
  assert.match(config, /runtimeCaching: \[\]/);
  const caches = await source('../../src/offline/cacheStrategies.ts');
  assert.ok(!caches.includes('function cacheNotificationsMetadata'));
  assert.match(caches, /purgeLegacyPrivateCaches/);
  assert.match(caches, /'notifications-metadata-cache-v1'/);
  const client = await source('../../src/shared/lib/functionsClient.ts');
  assert.match(client, /cache: 'no-store'/);
});
