import {test} from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../../src/app/intro/introModel.ts',import.meta.url),'utf8');
const {shouldShowIntro,INTRO_DURATION_MS,DEVELOPER_NAME,INTRO_CREDIT_LABEL,shouldRestartIntroForPlayback,parseIntroMotionPreference,shouldAnimateIntro}=await import('data:text/javascript;base64,'+Buffer.from(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64'));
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
test('greeting is independent of motion and confined to the launch screen',()=>{
 const component=readFileSync(new URL('../../src/app/intro/LaunchIntro.tsx',import.meta.url),'utf8');
 const audioSource=readFileSync(new URL('../../src/app/intro/greetingSource.ts',import.meta.url),'utf8');
 const more=readFileSync(new URL('../../src/modules/settings/pages/MoreScreen.tsx',import.meta.url),'utf8');
 assert.match(component,/useGreetingSource\(visible\)/);
 assert.match(component,/<audio ref=\{audioRef\} src=\{audioUrl\}/);
 assert.doesNotMatch(component,/if \(!visible \|\| reducedMotion\)/);
 assert.match(component,/!soundOn && !audioError && <button/);
 assert.match(component,/playbackStarted\.current/);
 assert.match(component,/portraitLoaded && animate/);
 assert.match(audioSource,/BASE_URL \+ 'splash\/ghanshyam-greeting\.mp3'/);
 assert.match(audioSource,/URL\.createObjectURL\(blob\)/);
 assert.doesNotMatch(more,/<audio|useGreetingSource|intro\.animation|introMotion/);
});

test('intro animation respects system motion by default and has an explicit local opt-in',()=>{
 assert.equal(parseIntroMotionPreference(null),'device');
 assert.equal(parseIntroMotionPreference('invalid'),'device');
 assert.equal(parseIntroMotionPreference('animate'),'animate');
 assert.equal(shouldAnimateIntro('device',true),false);
 assert.equal(shouldAnimateIntro('device',false),true);
 assert.equal(shouldAnimateIntro('animate',true),true);
 assert.equal(shouldAnimateIntro('still',false),false);
 const component=readFileSync(new URL('../../src/app/intro/LaunchIntro.tsx',import.meta.url),'utf8');
 assert.match(component,/src=\{useAnimatedPortrait \? animatedPortrait : portrait\}/);
 assert.match(component,/saveIntroMotionPreference\(preference\)/);
 assert.match(component,/animate \? 'device' : 'animate'/);
 assert.doesNotMatch(component,/launch-intro__mouth/);
});
test('animated portrait is a genuine multi-frame transparent WebP under the PWA precache limit',()=>{
 const asset=readFileSync(new URL('../../public/splash/ghanshyam-animated.webp',import.meta.url));
 assert.equal(asset.toString('ascii',0,4),'RIFF');
 assert.equal(asset.toString('ascii',8,12),'WEBP');
 assert.ok(asset.length<2*1024*1024);
 let animated=false,alpha=false,frames=0,duration=0;
 const payloads=new Set();
 let width,height;
 for(let i=12;i+8<=asset.length;) {
   const type=asset.toString('ascii',i,i+4);
   const len=asset.readUInt32LE(i+4),p=i+8;
   assert.ok(p+len<=asset.length);
   if(type==='VP8X') {
     animated=!!(asset[p]&2);alpha=!!(asset[p]&16);
     width=asset.readUIntLE(p+4,3)+1;height=asset.readUIntLE(p+7,3)+1;
   }
   if(type==='ANMF') {
     frames++;duration+=asset.readUIntLE(p+12,3);
     payloads.add(asset.subarray(p,p+len).toString('base64'));
   }
   i=p+len+(len%2);
 }
 assert.ok(animated&&alpha);
 assert.equal(width,720);assert.equal(height,900);
 assert.ok(frames>=12 && payloads.size>=12);
 assert.ok(duration>=2800&&duration<=3200);
});
