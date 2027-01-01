import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
const read = p => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const load = async p => import('data:text/javascript;base64,' + Buffer.from(ts.transpileModule(read(p), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext }
}).outputText).toString('base64'));
const model = await load('src/app/providers/appearanceModel.ts');
const {formatTempleDate} = await load('src/shared/utils/formatDate.ts');

test('font preferences validate allowed choices, persist only the font key, and work without storage', () => {
  const map = new Map();
  const storage = { getItem: k => map.get(k) ?? null, setItem: (k,v) => map.set(k,v) };
  assert.equal(model.readFontScale(storage), 'base');
  for (const scale of model.fontScales) {
    model.saveFontScale(storage, scale);
    assert.equal(model.readFontScale(storage), scale);
  }
  assert.deepEqual([...map.keys()], ['ssm.fontScale']);
  for (const invalid of [null,undefined,'x-large','12px',{},'1000']) assert.equal(model.parseFontScale(invalid),'base');
  assert.equal(model.readFontScale({getItem(){throw new Error('denied');}}),'base');
  assert.doesNotThrow(()=>model.saveFontScale({setItem(){throw new Error('full');}},'lg'));
  assert.equal(model.readFontScale(undefined),'base');
});
test('all four text-size choices and reload action have Gujarati, Hindi and English labels', () => {
  const css = read('src/styles/globals.css');
  const screen = read('src/modules/settings/pages/MoreScreen.tsx');
  const provider = read('src/app/providers/ThemeProvider.tsx');
  for(const scale of model.fontScales) assert.ok(css.includes("html[data-font-scale='"+scale+"']"));
  assert.match(screen,/aria-pressed=\{fontScale === scale\}/);
  assert.match(provider,/setAttribute\('data-font-scale', fontScale\)/);
  for(const locale of ['en','gu','hi']){
    const data=JSON.parse(read('src/i18n/locales/'+locale+'/translation.json'));
    for(const key of ['fontSize','fontSmall','fontNormal','fontLarge','fontExtraLarge']) assert.ok(data.settings[key]?.trim());
    assert.ok(data.common.reload?.trim());
  }
  assert.match(css,/\.nirnay-label\s*\{display:-webkit-box/);
  assert.doesNotMatch(css,/\.nirnay-label\s*\{display:none/);
});
test('calendar dates localize without time-zone shifts or silently correcting invalid dates', () => {
  for(const locale of ['en','gu','hi']){
    const expected = new Intl.DateTimeFormat(locale,{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date('2027-01-01T12:00:00Z'));
    assert.equal(formatTempleDate('2027-01-01',locale),expected);
    assert.equal(formatTempleDate('2027-02-30',locale),'2027-02-30');
    assert.equal(formatTempleDate('2027-13-01',locale),'2027-13-01');
    assert.equal(formatTempleDate(null,locale),'');
    assert.equal(formatTempleDate('2027-01-01',locale,{timeZone:'Pacific/Honolulu',year:'numeric',month:'numeric',day:'numeric'}),new Intl.DateTimeFormat(locale,{timeZone:'UTC',year:'numeric',month:'numeric',day:'numeric'}).format(new Date('2027-01-01T12:00:00Z')));
  }
});
test('saffron, success and danger foregrounds pass normal-text contrast against both theme surfaces', () => {
  const luminance = color => color.map(c=>{const v=c/255;return v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4;}).reduce((sum,c,i)=>sum+c*[0.2126,0.7152,0.0722][i],0);
  for(const theme of ['light','dark']){
    const css=read('src/styles/themes/'+theme+'.css');
    const rgb = name => css.match(new RegExp('--color-'+name+': (\\d+) (\\d+) (\\d+);')).slice(1).map(Number);
    for(const foreground of ['saffron-text','success','danger']) for(const surface of ['surface-light','cream']){
      const a=luminance(rgb(foreground)),b=luminance(rgb(surface));
      assert.ok((Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.5);
    }
  }
});
