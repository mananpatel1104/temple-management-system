import {test} from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
const data=JSON.parse(read('src/modules/nirnay/data/vadtal-2026-2027.json'));
const asModule=src=>'data:text/javascript;base64,'+Buffer.from(ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64');
const model=await import(asModule(read('src/modules/nirnay/nirnayModel.ts').replace("import raw from './data/vadtal-2026-2027.json';",'const raw='+JSON.stringify(data)+';')));
const content=asModule(read('src/modules/temple-content/contentModel.ts'));
const {authorizedTiles}=await import(asModule(read('src/modules/temple-content/serviceAccess.ts').replaceAll("from './contentModel'",'from '+JSON.stringify(content))));
test('supplied Vadtal edition covers exactly 384 consecutive calendar dates and does not invent unavailable days',()=>{
 assert.equal(data.length,384);assert.equal(model.nirnayStart,'2026-03-19');assert.equal(model.nirnayEnd,'2027-04-06');
 for(let i=0;i<data.length;i++){
  const d=data[i];assert.equal(d.date,new Date(Date.UTC(2026,2,19+i)).toISOString().slice(0,10));
  assert.ok([2082,2083].includes(d.samvat));assert.ok(d.page>=10&&d.page<=61);
  assert.match(d.tithi,/^\d{1,2}(\/\d{1,2})?$/);assert.ok(d.maas&&d.nakshatra&&d.moon);
  assert.ok(!/[⟦⟧\u0000-\u001f]/.test(d.notes));assert.ok(!d.notes.includes('^i'));
 }
 assert.equal(model.nirnayDay('2027-04-07'),undefined);assert.equal(model.nirnayDay('2026-03-18'),undefined);
 assert.equal(new Set(data.map(d=>d.nakshatra)).size,27);
});
test('festival and vrat index matches daily printed entries for selected known dates',()=>{
 for(const [date,tag,word] of [['2026-03-29','ekadashi','કામદા'],['2026-07-16','festival','રથયાત્રા'],['2026-11-08','festival','દિવાળી'],['2027-01-03','ekadashi','સફલા'],['2027-01-17','hari','જયંતી'],['2027-01-22','poonam','પૂનમ'],['2027-02-06','amas','અમાવાસ્યા'],['2027-03-22','poonam','ધુળેટી']]){
  const day=model.nirnayDay(date);assert.equal(day.festival.tag,tag);assert.ok(day.festival.title.includes(word));assert.ok(day.notes.includes(word));
 }
 assert.equal(model.nirnayDay('2027-01-19').tithi,'11/12');
 assert.equal(model.tithiLabel('11/12'),'એકાદશી / બારસ');
 assert.ok(model.observances('2027-01','ekadashi').every(d=>d.festival.tag==='ekadashi'));
 assert.equal(model.upcomingObservance('2027-04-07'),undefined);
});
test('Nirnay monthly grid uses real Gregorian lengths and Choghadiya preserves the source day/night sequence',()=>{
 assert.equal(model.monthGrid('2027-02').filter(Boolean).length,28);
 assert.equal(model.monthGrid('2028-02').filter(Boolean).length,29);
 assert.equal(model.shiftMonth('2026-12',1),'2027-01');
 assert.equal(model.monthGrid('2027-01')[5],'2027-01-01');
 assert.equal(model.choghadiyaOrder(0).day[0],'ઉદ્વેગ');
 assert.equal(model.choghadiyaOrder(0).night[0],'શુભ');
 for(let w=0;w<7;w++){assert.equal(model.choghadiyaOrder(w).day.length,8);assert.equal(model.choghadiyaOrder(w).night.length,8);}
});
test('service tiles follow independent server grants and never infer privileges from sign-in',()=>{
 const empty={thal:false,finance:false,owner:false,content:null};
 assert.deepEqual(authorizedTiles(empty),[]);
 assert.deepEqual(authorizedTiles({...empty,thal:true}).map(t=>t.path),['/thal']);
 assert.deepEqual(authorizedTiles({...empty,finance:true}).map(t=>t.path),['/money']);
 assert.deepEqual(authorizedTiles({...empty,content:{owner:false,permissions:['yuva_sabha.view']}}).map(t=>t.path),['/sabha?tab=yuva']);
 assert.deepEqual(authorizedTiles({...empty,content:{owner:false,permissions:['calendar.manage']}}).map(t=>t.path),['/content-admin?kind=festival','/content-admin']);
 assert.ok(!authorizedTiles({...empty,content:{owner:false,permissions:['gallery.upload']}}).some(t=>t.path.includes('library')));
 assert.ok(authorizedTiles({...empty,owner:true,content:{owner:true,permissions:[]}}).some(t=>t.path==='/administrator'));
 const hook=read('src/modules/temple-content/useServiceTiles.ts');assert.match(hook,/result\?\.token===token/);assert.match(hook,/!isOffline/);assert.doesNotMatch(hook,/localStorage|sessionStorage/);
});
