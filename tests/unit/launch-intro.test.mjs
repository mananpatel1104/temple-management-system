import {test} from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../../src/app/intro/introModel.ts',import.meta.url),'utf8');
const {shouldShowIntro,INTRO_DURATION_MS,DEVELOPER_NAME,INTRO_CREDIT_LABEL}=await import('data:text/javascript;base64,'+Buffer.from(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64'));
test('intro is 4–5 seconds, uses the approved credit, and appears only at fresh ordinary app entries',()=>{
 assert.equal(DEVELOPER_NAME,'Manan Patel');
 assert.ok(INTRO_DURATION_MS>=4000&&INTRO_DURATION_MS<=5000);
 assert.equal(INTRO_CREDIT_LABEL,'Created by');
 assert.equal(shouldShowIntro('/','','',false),true);
 assert.equal(shouldShowIntro('/home','','',false),true);
 assert.equal(shouldShowIntro('/home','','',true),false);
 assert.equal(shouldShowIntro('/register','?code=example','',false),false);
 assert.equal(shouldShowIntro('/','?code=example','',false),false);
 assert.equal(shouldShowIntro('/','','#access_token=example',false),false);
 assert.equal(shouldShowIntro('/thal','','',false),false);
 assert.equal(shouldShowIntro('/temple-inbox','','',false),false);
});
