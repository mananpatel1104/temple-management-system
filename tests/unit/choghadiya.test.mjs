import {test} from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
const asModule=src=>'data:text/javascript;base64,'+Buffer.from(ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64');
const model=asModule(read('src/modules/nirnay/nirnayModel.ts').replace("import raw from './data/vadtal-2026-2027.json';",'const raw='+read('src/modules/nirnay/data/vadtal-2026-2027.json')+';'));
const {choghadiyaOrder}=await import(model);
const m=await import(asModule(read('src/modules/nirnay/choghadiyaModel.ts').replace("from './nirnayModel'",'from '+JSON.stringify(model))));
const ms=s=>Date.parse(s+'+05:30');
test('calculated solar times agree with independent Ahmedabad winter and summer references within two minutes',()=>{
 for(const [date,rise,set] of [['2027-01-01','07:20:00','18:05:00'],['2027-06-21','05:55:00','19:28:00']]){
  const times=m.solarTimes(date,m.ahmedabadLocation);
  assert.ok(Math.abs(times.sunrise-ms(date+'T'+rise))<120000);
  assert.ok(Math.abs(times.sunset-ms(date+'T'+set))<120000);
 }
 assert.notEqual(m.solarTimes('2027-01-01',m.heranjLocation).sunrise,m.solarTimes('2027-01-01',m.ahmedabadLocation).sunrise);
});
test('every date in 2027 uses the original weekday order and continuous eight-part daylight and night intervals',()=>{
 for(let date='2027-01-01';date<'2028-01-01';date=m.shiftSolarDate(date,1)){
  const s=m.choghadiyaSchedule(date,m.heranjLocation),order=choghadiyaOrder(new Date(date+'T00:00:00Z').getUTCDay());
  assert.ok(s);assert.deepEqual(s.day.map(p=>p.name),order.day);assert.deepEqual(s.night.map(p=>p.name),order.night);
  assert.equal(s.day[0].start,s.sunrise);assert.equal(s.day[7].end,s.sunset);assert.equal(s.night[0].start,s.sunset);assert.equal(s.night[7].end,s.nextSunrise);
  assert.equal(s.nextSunrise,m.solarTimes(m.shiftSolarDate(date,1),m.heranjLocation).sunrise);
  const all=[...s.day,...s.night];for(let i=0;i<all.length-1;i++)assert.equal(all[i].end,all[i+1].start);
  for(const arr of [s.day,s.night]){const lengths=arr.map(p=>p.end-p.start);assert.ok(Math.min(...lengths)>0);assert.ok(Math.max(...lengths)-Math.min(...lengths)<=1);}
 }
});
test('live countdown follows exact sunrise, sunset, midnight and year boundaries without overlap',()=>{
 const loc=m.heranjLocation,s=m.choghadiyaSchedule('2027-01-01',loc),prev=m.choghadiyaSchedule('2026-12-31',loc);
 assert.equal(m.liveChoghadiya(s.sunrise-1,loc).current.solarDate,prev.date);
 assert.equal(m.liveChoghadiya(s.sunrise,loc).current.name,s.day[0].name);
 assert.equal(m.liveChoghadiya(s.sunset,loc).current.part,'night');
 assert.equal(m.liveChoghadiya(ms('2027-01-02T00:01:00'),loc).current.solarDate,s.date);
 assert.equal(m.liveChoghadiya(s.nextSunrise,loc).current.solarDate,'2027-01-02');
 for(const p of [...s.day,...s.night]){
  const mid=p.start+Math.floor((p.end-p.start)/2),l=m.liveChoghadiya(mid,loc);
  assert.deepEqual(l.current,p);assert.equal(l.remainingMs,p.end-mid);
  assert.ok(l.nextFavorable.start>=p.end);assert.equal(m.traditionalStatus(l.nextFavorable),'favorable');
 }
});
test('printed weekday exceptions are respected even during the following night; invalid dates and coordinates fail closed',()=>{
 const restrictions=[['ચલ'],[],['લાભ'],['અમૃત'],['લાભ','ચલ'],['અમૃત'],['અમૃત']];
 for(let w=0;w<7;w++){
  const s=m.choghadiyaSchedule(m.shiftSolarDate('2027-01-03',w),m.heranjLocation);
  for(const p of [...s.day,...s.night]) assert.equal(m.traditionalStatus(p),restrictions[w].includes(p.name)?'restricted':['અમૃત','લાભ','શુભ','ચલ'].includes(p.name)?'favorable':'other');
 }
 assert.equal(m.validSolarDate('2027-02-29'),false);assert.equal(m.validSolarDate('2028-02-29'),true);
 assert.equal(m.solarTimes('2027-02-30',m.heranjLocation),null);
 assert.equal(m.solarTimes('2027-01-01',{latitude:90,longitude:73}),null);
 assert.equal(m.solarTimes('2027-01-01',{latitude:NaN,longitude:73}),null);
 assert.equal(m.liveChoghadiya(Infinity,m.heranjLocation),null);
 assert.ok(m.choghadiyaSchedule('2099-12-31',m.heranjLocation));
 assert.ok(m.choghadiyaSchedule('2000-01-01',m.heranjLocation));
 assert.equal(m.indiaDateAt(m.solarTimes('2027-06-21',{latitude:28,longitude:97}).sunrise),'2027-06-21');
});

test('compact Choghadiya labels preserve previous-night, next-day and rounded midnight dates',()=>{
 const clock=n=>new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Asia/Kolkata'}).format(n);
 const dateLabel=m.indiaDateAt;
 const period=(a,b)=>({start:ms(a),end:ms(b)});
 const label=(a,b,base)=>m.compactPeriodRange(period(a,b),base,clock,dateLabel);
 assert.equal(label('2027-01-01T08:00:00','2027-01-01T09:30:00','2027-01-01'),'08:00 – 09:30');
 assert.equal(label('2026-12-31T23:10:00','2027-01-01T00:40:00','2027-01-01'),'23:10 (2026-12-31) – 00:40');
 assert.equal(label('2026-12-31T23:10:00','2027-01-01T00:40:00','2026-12-31'),'23:10 – 00:40 (2027-01-01)');
 assert.equal(label('2027-01-01T01:00:00','2027-01-01T02:30:00','2026-12-31'),'01:00 – 02:30 (2027-01-01)');
 assert.equal(label('2026-12-31T22:30:00','2026-12-31T23:59:40','2026-12-31'),'22:30 – 00:00 (2027-01-01)');
});

test('optimized live clock wakes at exact period end and IST midnight, and resyncs after sleep',()=>{
 const loc=m.heranjLocation;
 const day=m.choghadiyaSchedule('2027-01-01',loc);
 const boundary=day.day[0].end;
 assert.equal(m.nextChoghadiyaWake(boundary-1,loc),boundary);
 assert.equal(m.nextChoghadiyaWake(day.sunrise-10,loc),day.sunrise);
 assert.equal(m.nextChoghadiyaWake(day.sunset-15,loc),day.sunset);
 const midnight=ms('2027-01-02T00:00:00');
 assert.equal(m.nextChoghadiyaWake(midnight-9,loc),midnight);
 assert.equal(m.nextChoghadiyaWake(midnight-9,null),midnight);
 assert.equal(m.nextChoghadiyaWake(day.day[0].start+500,loc),day.day[0].start+30500);
 assert.ok(m.nextChoghadiyaWake(boundary,loc)>boundary);
});
