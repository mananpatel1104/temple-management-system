import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');

test('Heranj Satsang rebrands the existing PWA without changing its identity or push scope', () => {
  const manifest = JSON.parse(read('public/manifest.webmanifest'));
  assert.equal(manifest.name, 'Heranj Satsang');
  assert.equal(manifest.short_name, 'Heranj Satsang');
  assert.equal(manifest.id, '/');
  assert.equal(manifest.start_url, '.');
  assert.equal(manifest.scope, '.');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.background_color, '#050810');
  assert.ok(manifest.icons.some(icon => icon.src === 'icons/icon-512x512.png'));
  assert.match(read('index.html'), /apple-mobile-web-app-title" content="Heranj Satsang"/);
  assert.match(read('index.html'), /<title>Heranj Satsang \| Heranj Swaminarayan Mandir<\/title>/);
  assert.match(read('public/temple-push.js'), /showNotification\('Heranj Satsang'/);
  assert.match(read('public/temple-push.js'), /new URL\('temple-inbox', self.registration.scope\)/);
  assert.match(read('.github/workflows/deploy-github-pages.yml'), /VITE_APP_NAME: 'Heranj Satsang'/);
  for (const [locale, name] of Object.entries({en:'Heranj Satsang',gu:'હેરંજ સત્સંગ',hi:'हेरंज सत्संग'})) {
    assert.equal(JSON.parse(read(`src/i18n/locales/${locale}/translation.json`)).app.name, name);
  }
  assert.match(read('src/app/intro/launchIntro.css'), /--intro-duration: 3000ms/);
});
