import {test} from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
const asModule=src=>'data:text/javascript;base64,'+Buffer.from(ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64');
const {compactTithi,observanceMarker,loadCalendarMonth,calendarMonthView}=await import(asModule(read('src/modules/nirnay/calendarGridModel.ts')));
const days=JSON.parse(read('src/modules/nirnay/data/vadtal-2026-2027.json'));
const day=date=>days.find(d=>d.date===date);
test('calendar cells show original paksha, Gujarati digits, combined tithis and genuine printed observances',()=>{
 assert.equal(compactTithi(day('2027-01-01')),'વદ ૯');
 assert.equal(compactTithi(day('2027-01-19')),'સુદ ૧૧/૧૨');
 assert.equal(observanceMarker(day('2027-01-01')),null);
 assert.equal(observanceMarker(day('2027-01-03')).title,'સફલા એકાદશી');
 assert.equal(observanceMarker(day('2027-01-07')).icon,'🌑');
 assert.equal(observanceMarker(day('2027-01-17')).icon,'🙏');
 assert.equal(observanceMarker(day('2027-01-22')).icon,'🌕');
 assert.equal(observanceMarker(day('2026-11-08')).title,'દિવાળી-દીપોત્સવ');
 // The printed date, not a nominal tithi, determines the festival.
 assert.equal(day('2026-06-14').tithi,'14');assert.equal(observanceMarker(day('2026-06-14')).icon,'🌑');
 assert.equal(observanceMarker(undefined),null);
});
const record=(id,kind,date,state='published')=>({id:String(id),kind,content_date:date,state,title:'Synthetic '+id,details:{}});
test('month event queries use only public event/festival kinds, paginate, and reject other dates, kinds and drafts',async()=>{
 const valid=Array.from({length:50},(_,i)=>record(i,'event','2028-02-29'));
 const calls=[];
 const data=await loadCalendarMonth('2028-02',async(kind,filters)=>{
  calls.push([kind,filters]);assert.equal(filters.from,'2028-02-01');assert.equal(filters.to,'2028-02-29');
  if(kind==='festival')return {records:[record('f','festival','2028-02-10'),record('private','yuva','2028-02-10'),record('draft','festival','2028-02-10','pending'),record('archive','festival','2028-02-10','archived')],total:4};
  return filters.offset===0?{records:valid,total:54}:{records:[record('extra','event','2028-02-01'),record('outside','event','2028-03-01'),record(0,'event','2028-02-29'),record('bad','event','2028-02-00')],total:54};
 });
 assert.equal(data.length,52);assert.ok(data.every(r=>r.state==='published'&&r.content_date.startsWith('2028-02')&&['event','festival'].includes(r.kind)));
 assert.deepEqual(calls.map(([kind,f])=>kind+':'+f.offset).sort(),['event:0','event:50','festival:0']);
 await assert.rejects(loadCalendarMonth('2028-13',async()=>{throw Error('not called');}),/invalid_month/);
 await assert.rejects(loadCalendarMonth('2028-02',async()=>({records:[],total:60})),/incomplete_month/);
});
test('date-specific creation uses the existing authenticated permission gate and existing publishing operation',()=>{
 const ui=read('src/modules/nirnay/CalendarEvents.tsx');assert.match(ui,/canManage\(a,'event'\)/);assert.match(ui,/token===authorized&&!offline/);
 assert.match(ui,/content-admin\?kind=event&calendarDate=/);
 const editor=read('src/modules/temple-content/ContentManager.tsx');assert.match(editor,/!canManage\(access,kind\)/);assert.match(editor,/publishContent\(token,input,file\)/);assert.match(editor,/initialDate=\{calendarDate\}/);
});

test('public calendar retains matching month only during refresh and clears on failure or offline',()=>{
 const rows=[record('old','event','2027-01-12')];
 const success={month:'2027-01',retry:1,records:rows,failed:false};
 assert.deepEqual(calendarMonthView(success,'2027-01',1,false),{records:rows,offline:false,loading:false,refreshing:false,failed:false});
 assert.deepEqual(calendarMonthView(success,'2027-01',2,false),{records:rows,offline:false,loading:false,refreshing:true,failed:false});
 assert.deepEqual(calendarMonthView(success,'2027-02',2,false).records,[]);
 assert.equal(calendarMonthView(success,'2027-02',2,false).loading,true);
 assert.deepEqual(calendarMonthView(success,'2027-01',2,true),{records:[],offline:true,loading:false,refreshing:false,failed:false});
 const failure={...success,records:[],retry:2,failed:true};
 assert.equal(calendarMonthView(failure,'2027-01',2,false).failed,true);
 assert.equal(calendarMonthView(failure,'2027-01',3,false).loading,true);
});
test('date selection stays within calendar navigation and retains festival/event words in phone cells',()=>{
 const ui=read('src/modules/nirnay/NirnayCalendar.tsx');
 assert.match(ui,/setParams\(\{month,date:d\},\{replace:!!selected\}\)/);
 assert.match(ui,/requestAnimationFrame/);
 assert.match(ui,/prefers-reduced-motion/);
 assert.match(ui,/data-testid="calendar-observance">\{marker.title\}/);
 const css=read('src/styles/globals.css');
 assert.doesNotMatch(css,/\.nirnay-marker \.nirnay-label[^}]*display\s*:\s*none/);
});
