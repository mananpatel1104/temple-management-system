import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import ts from 'typescript';

// The two permission matrices are standalone TypeScript modules (only
// type-only imports). Transpile with the already-installed compiler so
// tests work identically on the supported Node versions without a new runner.
async function loadStandaloneTs(relativePath) {
  const source = await readFile(new URL(relativePath, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  return import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));
}

const [client, server, optimizer] = await Promise.all([
  loadStandaloneTs('../../src/modules/roles-permissions/config/permissionMatrix.ts'),
  loadStandaloneTs('../../supabase/functions/_shared/permissionMatrix.ts'),
  loadStandaloneTs('../../src/modules/gallery/utils/imageOptimizer.ts'),
]);

test('client and server RBAC matrices have identical permissions', () => {
  assert.deepEqual(client.PERMISSION_MATRIX, server.PERMISSION_MATRIX);
});

test('representative privileged actions deny devotees and allow the designated role', () => {
  for (const matrix of [client, server]) {
    assert.equal(matrix.can('devotee', 'auth', 'reset_pin'), false);
    assert.equal(matrix.can('supreme_administrator', 'auth', 'reset_pin'), true);
    assert.equal(matrix.can('trustee', 'member_management', 'assign_role'), false);
    assert.equal(matrix.can('supreme_administrator', 'member_management', 'assign_role'), true);
    assert.equal(matrix.can('devotee', 'live_darshan', 'configure_stream'), false);
    assert.equal(matrix.can('supreme_administrator', 'live_darshan', 'configure_stream'), true);
    assert.equal(matrix.can('unknown_role', 'auth', 'register'), false);
    assert.equal(matrix.can('supreme_administrator', 'auth', 'unknown_action'), false);
    assert.equal(matrix.can('supreme_administrator', 'unknown_module', 'view'), false);
  }
});

test('gallery upload validation rejects empty, oversized and unsupported files', () => {
  assert.equal(optimizer.isSupportedGalleryMimeType('image/jpeg'), true);
  assert.equal(optimizer.isSupportedGalleryMimeType('image/png'), true);
  assert.equal(optimizer.isSupportedGalleryMimeType('image/svg+xml'), false);
  assert.equal(optimizer.isWithinGalleryFileSizeLimit(0), false);
  assert.equal(optimizer.isWithinGalleryFileSizeLimit(NaN), false);
  assert.equal(optimizer.isWithinGalleryFileSizeLimit(optimizer.GALLERY_CLIENT_MAX_FILE_SIZE_BYTES), true);
  assert.equal(optimizer.isWithinGalleryFileSizeLimit(optimizer.GALLERY_CLIENT_MAX_FILE_SIZE_BYTES + 1), false);
});

function localeKeys(value, prefix = '') {
  return Object.entries(value).flatMap(([key, item]) =>
    item && typeof item === 'object' ? localeKeys(item, prefix + key + '.') : [prefix + key]
  ).sort();
}

test('Gujarati, Hindi and English translation trees use identical keys', async () => {
  const locales = await Promise.all(['en', 'gu', 'hi'].map(async (language) =>
    JSON.parse(await readFile(new URL('../../src/i18n/locales/' + language + '/translation.json', import.meta.url), 'utf8'))
  ));
  assert.deepEqual(localeKeys(locales[1]), localeKeys(locales[0]));
  assert.deepEqual(localeKeys(locales[2]), localeKeys(locales[0]));
});

test('editor session token verifies and a tampered token is rejected', async () => {
  // Test-only runtime shim: no project environment or secret is read.
  const previousDeno = globalThis.Deno;
  globalThis.Deno = { env: { get: (key) => key === 'AUTH_JWT_SECRET' ? 'test-only-signature-key-not-for-production' : undefined } };
  try {
    const jwt = await loadStandaloneTs('../../supabase/functions/_shared/jwt.ts');
    const result = await jwt.issueSessionToken({
      memberId: 'TEST-MEMBER',
      roleKey: 'trustee',
      fullName: 'Synthetic Test',
    });
    const claims = await jwt.verifySessionToken(result.token);
    assert.equal(claims?.sub, 'TEST-MEMBER');
    assert.equal(claims?.role, 'trustee');
    assert.equal(claims.exp - claims.iat, 15 * 60);
    const [header, payload, signature] = result.token.split('.');
    const modifiedSignature = (signature[0] === 'A' ? 'B' : 'A') + signature.slice(1);
    assert.equal(await jwt.verifySessionToken([header, payload, modifiedSignature].join('.')), null);
  } finally {
    if (previousDeno === undefined) delete globalThis.Deno;
    else globalThis.Deno = previousDeno;
  }
});
