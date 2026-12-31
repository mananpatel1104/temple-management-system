import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const email = 'laxminarayantempleheranj@gmail.com';

test('public policy documents are standalone, multilingual and link to official temple support', () => {
  for (const doc of ['privacy-policy', 'terms-of-service']) {
    const page = read('public/' + doc + '.html');
    assert.match(page, /<!doctype html>/i);
    assert.match(page, /Heranj Swaminarayan Mandir/);
    assert.match(page, /href="\.\/temple-policy\.css"/);
    assert.match(page, /href="\.\/"/);
    for (const lang of ['en', 'gu', 'hi']) {
      assert.match(page, new RegExp('<article id="' + lang + '" lang="' + lang + '">'));
    }
    assert.ok(page.includes('mailto:' + email));
    assert.doesNotMatch(page, /<script\b|<iframe\b|<form\b/i);
  }
  const privacy = read('public/privacy-policy.html');
  for (const text of ['openid, email and profile', 'Google user data', 'Supabase', 'GitHub Pages', 'encrypted locally', 'support-assisted process']) {
    assert.ok(privacy.includes(text), text);
  }
  const terms = read('public/terms-of-service.html');
  assert.match(terms, /\.\/privacy-policy\.html/);
});

test('public homepage, signup and More all expose policy links with the deployed base and no referrer', () => {
  const links = read('src/app/legal/PolicyLinks.tsx');
  assert.match(links, /import\.meta\.env\.BASE_URL/);
  for (const file of ['privacy-policy.html', 'terms-of-service.html']) {
    assert.ok(links.includes(file));
    assert.ok(read('index.html').includes('%BASE_URL%' + file));
  }
  assert.equal((links.match(/referrerPolicy="no-referrer"/g) ?? []).length, 2);
  for (const screen of ['app/onboarding/WelcomeScreen.tsx', 'modules/dashboard/pages/HomeDashboard.tsx', 'modules/auth/verified/VerifiedAccountScreen.tsx', 'modules/settings/pages/MoreScreen.tsx']) {
    assert.match(read('src/' + screen), /<PolicyLinks\s*\/>/);
  }
  assert.match(read('vite.config.ts'), /navigateFallbackDenylist:.*privacy-policy\|terms-of-service/);
});
