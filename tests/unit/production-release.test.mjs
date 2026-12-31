import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import ts from 'typescript';

const source=readFileSync(new URL('../../src/config/releaseMode.ts',import.meta.url),'utf8');
const {resolveReleaseMode,isVerifiedFunction}=await import('data:text/javascript;base64,'+Buffer.from(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64'));
test('production fails closed without explicit release and always uses verified modules on the Pages host',()=>{
 const host='mananpatel1104.github.io';
 assert.throws(()=>resolveReleaseMode({appEnv:'production',host,authPreview:'enabled',contentPreview:'enabled'}),/verified temple release/);
 assert.deepEqual(resolveReleaseMode({appEnv:'production',host,release:'enabled'}),{verifiedAuth:true,templeContent:true});
 assert.deepEqual(resolveReleaseMode({appEnv:'development',host,release:'enabled',authPreview:'enabled',contentPreview:'enabled'}),{verifiedAuth:false,templeContent:false});
 assert.deepEqual(resolveReleaseMode({appEnv:'development',host:'127.0.0.1',authPreview:'enabled',contentPreview:'enabled'}),{verifiedAuth:true,templeContent:true});
});
test('the production API client allowlist excludes all previous PIN and legacy content endpoints',()=>{
 for(const name of ['verified-account','owner-access','admin-permissions','thal','finance','temple-content','temple-notify'])assert.equal(isVerifiedFunction(name),true);
 for(const name of ['auth-login','auth-register','bootstrap-admin','auth-change-pin','gallery','live-darshan','notifications','member-management','audit-log','../finance','finance/'])assert.equal(isVerifiedFunction(name),false);
});
test('deployment preflight rejects old project, privileged key, wrong project key, and wrong base',()=>{
 const script=new URL('../../scripts/check-production-config.mjs',import.meta.url);
 const project='rpscdcxrlamhnnxeqpds';
 const jwt=(role,ref=project)=>'fake.'+Buffer.from(JSON.stringify({role,ref})).toString('base64url')+'.fake';
 const good={VITE_APP_ENV:'production',VITE_VERIFIED_RELEASE:'enabled',VITE_SUPABASE_URL:'https://'+project+'.supabase.co',VITE_SUPABASE_ANON_KEY:jwt('anon'),VITE_BASE_PATH:'/temple-management-system/'};
 const run=values=>spawnSync(process.execPath,[fileURLToPath(script)],{encoding:'utf8',env:{...process.env,...good,...values}});
 assert.equal(run({}).status,0);
 for(const invalid of [{VITE_SUPABASE_URL:'https://old-project.supabase.co'},{VITE_SUPABASE_ANON_KEY:jwt('service_role')},{VITE_SUPABASE_ANON_KEY:jwt('anon','other_project')},{VITE_SUPABASE_ANON_KEY:'sb_secret_fake'},{VITE_BASE_PATH:'/'},{VITE_VERIFIED_RELEASE:''}]){
  const result=run(invalid);assert.equal(result.status,1);assert.ok(!result.stderr.includes(invalid.VITE_SUPABASE_ANON_KEY||jwt('anon')));
 }
});
