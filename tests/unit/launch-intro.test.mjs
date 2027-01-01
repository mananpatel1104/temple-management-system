import {test} from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../../src/app/intro/introModel.ts',import.meta.url),'utf8');
const {shouldShowIntro,INTRO_DURATION_MS,DEVELOPER_NAME,INTRO_CREDIT_LABEL,shouldRestartIntroForPlayback}=await import('data:text/javascript;base64,'+Buffer.from(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64'));
test('intro is exactly three seconds, uses the approved credit, and appears only at fresh ordinary app entries',()=>{
 assert.equal(DEVELOPER_NAME,'Manan Patel');
 assert.equal(INTRO_DURATION_MS,3000);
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

test('early audio fits normal intro; late or user-requested playback receives a new pass',()=>{
 assert.equal(shouldRestartIntroForPlayback(0,false),false);
 assert.equal(shouldRestartIntroForPlayback(300,false),false);
 assert.equal(shouldRestartIntroForPlayback(301,false),true);
 assert.equal(shouldRestartIntroForPlayback(1400,false),true);
 assert.equal(shouldRestartIntroForPlayback(100,true),true);
});
test('greeting is independent of motion, starts from same-origin audio and remains replayable in More',()=>{
 const component=readFileSync(new URL('../../src/app/intro/LaunchIntro.tsx',import.meta.url),'utf8');
 const audioSource=readFileSync(new URL('../../src/app/intro/greetingSource.ts',import.meta.url),'utf8');
 const more=readFileSync(new URL('../../src/modules/settings/pages/MoreScreen.tsx',import.meta.url),'utf8');
 assert.match(component,/useGreetingSource\(visible\)/);
 assert.match(component,/<audio ref=\{audioRef\} src=\{audioUrl\}/);
 assert.doesNotMatch(component,/if \(!visible \|\| reducedMotion\)/);
 assert.match(component,/!soundOn && !audioError && <button/);
 assert.match(component,/playbackStarted\.current/);
 assert.match(component,/portraitLoaded && !reducedMotion/);
 assert.match(audioSource,/BASE_URL \+ 'splash\/ghanshyam-greeting\.mp3'/);
 assert.match(audioSource,/URL\.createObjectURL\(blob\)/);
 assert.match(more,/<audio controls preload="none"/);
});
