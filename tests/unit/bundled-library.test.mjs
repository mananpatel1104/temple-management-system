import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../../'+path,import.meta.url),'utf8');

test('original public devotional readers remain reachable in the verified release',()=>{
 const routes=read('src/app/router/AppRouter.tsx');
 assert.match(routes, /<Route path="library\/:categoryId" element=\{<LibraryCategoryScreen \/>\} \/>/);
 assert.doesNotMatch(routes, /path="library\/:categoryId" element=\{<Navigate/);
 assert.doesNotMatch(routes, /isProduction&&path==='library'/);
 const screen=read('src/modules/library/pages/LibraryCategoryScreen.tsx');
 assert.match(screen,/useLibraryContent\(category\?\.id/);
 assert.match(screen,/lang="gu"/);
 assert.match(screen,/item\.body/);
 assert.match(routes,/library\/:categoryId\/:itemId/);
 assert.match(screen,/contentItems\.find\(entry=>entry\.id===itemId\)/);
 assert.match(screen,/UnifiedCatalogue category=\{category.id\}/);
 assert.match(screen,/ReaderText body=\{item.body\}/);
 assert.match(read('src/modules/library/hooks/useLibraryContent.ts'),/LIBRARY_CONTENT\[categoryId\]/);
 assert.match(read('src/modules/temple-content/TempleHome.tsx'),/path:'\/library\/aarti\/aarti-jay-sadguru-swami'/);
 const catalogue=read('src/modules/library/components/UnifiedCatalogue.tsx');
 assert.match(catalogue,/contentApi.list\('library'/);
 assert.match(catalogue,/Object.values\(LIBRARY_CONTENT\).flat\(\)/);
 assert.match(catalogue,/verifiedResources.filter/);
 const library=read('src/modules/library/pages/LibraryScreen.tsx');
 assert.match(library,/aria-label=\{t\('library.searchAll'\)\}/);
 assert.doesNotMatch(library,/to="\/devotional-library"/);
 assert.match(routes,/LegacyLibrary/);
 const publicContent=read('src/modules/temple-content/ContentPublic.tsx');
 assert.match(publicContent,/section==='gallery'\?\['album'\]/);
 assert.doesNotMatch(publicContent,/OriginalReadingLinks/);
 // No changes to the approved text or private authorization boundary are necessary.
 for(const route of ['member-management','audit-log','notifications']) {
   assert.ok(routes.includes(route) || routes.includes(route.toUpperCase().replaceAll('-','_')+'_PATH'));
 }
});
