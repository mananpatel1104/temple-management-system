import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import ts from 'typescript';

async function loadTs(path) {
  const code = await readFile(new URL(path, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
  return import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));
}

const { loadLatestDailyDarshan } = await loadTs('../../src/modules/dashboard/services/dailyDarshan.ts');
const { photoCacheKey } = await loadTs('../../src/modules/gallery/utils/photoCacheKey.ts');
const album = { album_id:'darshan-actual',album_type:'daily_darshan',is_archived:false,cover_image_url:null };
const latest = { album_id:'darshan-actual',photo_id:'latest',photo_url:'https://example.invalid/signed',upload_time:'2026-12-29T10:00:00Z' };
const unrelated = { album_id:'festival',album_type:'festival',cover_image_url:null };

test('dashboard fetches newest actual Daily Darshan photo from existing gallery API', async () => {
  const calls = [];
  const result = await loadLatestDailyDarshan({
    listAlbums: async type => { calls.push(type); return [unrelated, { ...album, album_id:'archived', is_archived:true }, album]; },
    listPhotos: async (id, opts) => { calls.push([id,opts]); return { photos:[latest],total:12 }; }
  });
  assert.deepEqual(calls, ['daily_darshan',['darshan-actual',{limit:1,offset:0}]]);
  assert.deepEqual(result,{albumId:'darshan-actual',photo:latest});
});

test('dashboard handles absent or empty albums without manufacturing photos', async () => {
  const source = { listAlbums:async()=>[unrelated,{...album,is_archived:true}], listPhotos:async()=>{assert.fail('must not fetch unrelated album');} };
  assert.deepEqual(await loadLatestDailyDarshan(source),{albumId:null,photo:null});
  assert.deepEqual(await loadLatestDailyDarshan({listAlbums:async()=>[album],listPhotos:async()=>({photos:[],total:0})}),{albumId:album.album_id,photo:null});
});

test('dashboard rejects a photo returned for the wrong album and propagates load errors', async () => {
  const source = { listAlbums:async()=>[album],listPhotos:async()=>({photos:[{...latest,album_id:'wrong'}],total:1}) };
  assert.deepEqual(await loadLatestDailyDarshan(source),{albumId:album.album_id,photo:null});
  await assert.rejects(loadLatestDailyDarshan({ ...source,listPhotos:async()=>{throw new Error('offline cache missing');} }),/offline cache missing/);
});

test('dashboard one-photo requests cannot overwrite the regular gallery cache page', () => {
  assert.equal(photoCacheKey('album'),'photos:album');
  const keys = [photoCacheKey('album'),photoCacheKey('album',{limit:1,offset:0}),photoCacheKey('album',{limit:10,offset:0}),photoCacheKey('album',{limit:10,offset:10}),photoCacheKey('another',{limit:1,offset:0})];
  assert.equal(new Set(keys).size,keys.length);
});
