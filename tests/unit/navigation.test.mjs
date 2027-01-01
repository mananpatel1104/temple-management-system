import {test} from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../../src/app/navigation/navigationModel.ts',import.meta.url),'utf8');
const {parentPage,backDecision}=await import('data:text/javascript;base64,'+Buffer.from(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64'));
test('direct-entry Back returns to a safe in-app parent, retaining public filters when closing photo',()=>{
 assert.equal(parentPage('/memories/album','?view=photo&year=2026'),'/memories/album?year=2026');
 assert.equal(parentPage('/memories/album'),'/gallery');
 assert.equal(parentPage('/administrator/permissions'),'/administrator');
 assert.equal(parentPage('/money'),'/more');
 assert.equal(parentPage('/thal'),'/home');
 assert.equal(parentPage('/calendar'),'/home');
});

test('reader, date, published-content and finance details have safe single-level parents',()=>{
 assert.equal(parentPage('/library/nitya-niyam/chesta'),'/library/nitya-niyam');
 assert.equal(parentPage('/library/nitya-niyam'),'/library');
 assert.equal(parentPage('/darshan','?date=2026-12-30&year=2026&view=abc'),'/darshan?date=2026-12-30&year=2026');
 assert.equal(parentPage('/darshan','?date=2026-12-30&year=2026'),'/darshan?year=2026');
 assert.equal(parentPage('/devotional-library','?category=granths&view=abc'),'/devotional-library?category=granths');
 assert.equal(parentPage('/devotional-library','?category=granths'),'/library');
 assert.equal(parentPage('/sabha','?tab=yuva&view=private'),'/sabha?tab=yuva');
 assert.equal(parentPage('/money','?section=reports'),'/money');
 assert.equal(parentPage('/content-admin','?kind=event'),'/content-admin');
 assert.equal(parentPage('/sabha','?tab=yuva'),'/sabha');
});

test('main section Back ignores unrelated previously visited sections',()=>{
 assert.deepEqual(backDecision('/library','',{path:'/calendar',search:''}),{target:'/home',pop:false});
 assert.deepEqual(backDecision('/calendar','',{path:'/library/nitya-niyam/chesta',search:''}),{target:'/home',pop:false});
 assert.deepEqual(backDecision('/library/nitya-niyam/chesta','',{path:'/library/nitya-niyam',search:''}),{target:'/library/nitya-niyam',pop:true});
 assert.deepEqual(backDecision('/library/nitya-niyam/chesta','',{path:'/calendar',search:''}),{target:'/library/nitya-niyam',pop:false});
 assert.deepEqual(backDecision('/library/nitya-niyam/chesta','?search=Chesta',{path:'/library',search:'?search=Chesta'}),{target:'/library?search=Chesta',pop:true});
 assert.equal(parentPage('/library/nitya-niyam/chesta','?saved=1'),'/library?saved=1');
 assert.equal(parentPage('/library','?search=Chesta'),'/library');
 assert.deepEqual(backDecision('/memories/id','',{path:'/gallery',search:'?year=2026'}),{target:'/gallery?year=2026',pop:true});
 assert.deepEqual(backDecision('/memories/id','',{path:'/gallery',search:'?tab=darshan'}),{target:'/gallery',pop:false});
 assert.deepEqual(backDecision('/darshan','?date=2027-01-01&view=id',{path:'/calendar',search:''}),{target:'/darshan?date=2027-01-01',pop:false});
});

test('Nirnay and authorized workspaces retain logical single-level parents',()=>{
 assert.equal(parentPage('/calendar','?month=2027-01&date=2027-01-19'),'/calendar?month=2027-01');
 assert.equal(parentPage('/calendar','?tab=festival&date=2027-01-19'),'/calendar?tab=festival');
 assert.equal(parentPage('/calendar','?tab=local_panchang'),'/calendar?tab=calendar_doc');
 assert.equal(parentPage('/calendar','?tab=local_festival'),'/calendar?tab=festival');
 assert.equal(parentPage('/thal','?section=roster'),'/thal');
});

test('calculated and printed Choghadiya keep the selected date and return to the original Nirnay detail',()=>{
 assert.equal(parentPage('/calendar','?tab=choghadiya_reference&solarDate=2027-01-02&fromDate=2027-01-01&weekday=6'),'/calendar?tab=choghadiya&solarDate=2027-01-02&fromDate=2027-01-01');
 assert.equal(parentPage('/calendar','?tab=choghadiya&solarDate=2027-01-02&fromDate=2027-01-01'),'/calendar?month=2027-01&date=2027-01-01');
 assert.equal(parentPage('/calendar','?tab=choghadiya'),'/calendar');
});

test('Back from a date-prefilled temple event returns to its selected Nirnay day',()=>{
 assert.equal(parentPage('/content-admin','?kind=event&calendarDate=2027-01-19'),'/calendar?month=2027-01&date=2027-01-19');
 assert.equal(parentPage('/content-admin','?kind=library&calendarDate=2027-01-19'),'/content-admin');
});
