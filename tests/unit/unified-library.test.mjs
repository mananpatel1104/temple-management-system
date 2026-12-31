import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const source=readFileSync(new URL('../../src/modules/library/services/libraryModel.ts',import.meta.url),'utf8');
const model=await import('data:text/javascript;base64,'+Buffer.from(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64'));
const original={id:'nitya-niyam-chesta',categoryId:'nitya-niyam',title:'chesta_.docx',body:'પંક્તિ એક\r\nપંક્તિ બે\n\n\nપંક્તિ ત્રણ',language:'gu',order:1};
test('reader titles and paragraph formatting preserve the supplied devotional words',()=>{
 assert.equal(model.readingTitle(original),'ચેષ્ટા');
 assert.equal(model.cleanTitle('sample_file.txt'),'sample file');
 assert.equal(model.cleanTitle('શ્રી વચનામૃત'), 'શ્રી વચનામૃત');
 const blocks=model.readingParagraphs(original.body);
 assert.equal(blocks.length,2);
 assert.equal(blocks.join(' ').replace(/\s/g,''),original.body.replace(/\s/g,''));
 assert.ok(model.matchesReading(original,'Cheshta'));
 assert.ok(model.matchesReading(original,'ચેષ્ટા'));
 assert.ok(model.matchesReading(original,'પંક્તિ ત્રણ'));
 assert.equal(model.matchesReading(original,'not found'),false);
});
test('verified sources have unique IDs and known official HTTPS publishers; search includes them',()=>{
 const list=model.verifiedResources;
 assert.equal(list.length,7);
 assert.equal(new Set(list.map(x=>x.id)).size,list.length);
 for(const resource of list){
  const u=new URL(resource.url);
  assert.equal(u.protocol,'https:');
  assert.ok(['www.vadtalmandir.org','www.svg.org','www.swaminarayanbhagwan.org'].includes(u.hostname));
  assert.ok(resource.publisher);
 }
 assert.equal(list.filter(r=>model.matchesResource(r,'Shikshapatri')).length,1);
 assert.equal(list.filter(r=>model.matchesResource(r,'વચનામૃત')).length,1);
});
test('unified search rejects private/draft records and hides exact duplicate text without hiding alternatives',()=>{
 const rec=(id,title,body,extra={})=>({id,title,kind:'library',state:'published',details:{body},has_asset:false,...extra});
 const duplicate=rec('dup','ચેષ્ટા',original.body);
 const variant=rec('variant','ચેષ્ટા','Synthetic alternative');
 const draft=rec('draft','draft','draft',{state:'pending'});
 const privateRecord=rec('private','private','private',{kind:'yuva'});
 const media=rec('media','ચેષ્ટા',original.body,{has_asset:true});
 assert.deepEqual(model.uniquePublished([duplicate,variant,variant,draft,privateRecord,media],[original]).map(x=>x.id),['variant','media']);
 assert.equal(model.matchesPublished(variant,'alternative'),true);
});
