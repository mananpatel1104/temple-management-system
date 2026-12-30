import {test} from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../../src/app/navigation/navigationModel.ts',import.meta.url),'utf8');
const {parentPage}=await import('data:text/javascript;base64,'+Buffer.from(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64'));
test('direct-entry Back returns to a safe in-app parent, retaining public filters when closing photo',()=>{
 assert.equal(parentPage('/memories/album','?view=photo&year=2026'),'/memories/album?year=2026');
 assert.equal(parentPage('/memories/album'),'/gallery');
 assert.equal(parentPage('/administrator/permissions'),'/administrator');
 assert.equal(parentPage('/money'),'/more');
 assert.equal(parentPage('/thal'),'/home');
 assert.equal(parentPage('/calendar'),'/home');
});
