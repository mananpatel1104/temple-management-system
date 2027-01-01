import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
const source=p=>readFile(new URL(p,import.meta.url),'utf8');

test('Thal Edge boundary validates confirmed identity, inputs and server-derived MFA; never forwards forged actor',async()=>{
 const id='00000000-0000-4000-8000-000000000001',sid='00000000-0000-4000-8000-000000000002',family='00000000-0000-4000-8000-000000000003';
 const now=Math.floor(Date.now()/1000);
 const user={id,role:'authenticated',email:'member@example.test',email_confirmed_at:'2026-12-30'};
 const seg=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
 const token=(claims={})=>seg({alg:'synthetic'})+'.'+seg({sub:id,role:'authenticated',exp:now+3600,session_id:sid,aal:'aal2',
   amr:[{method:'oauth',timestamp:now-10},{method:'totp',timestamp:now-5}],...claims})+'.synthetic';
 let accepted=token(),enabled=true,denied=false;
 const calls=[];
 const admin={auth:{getUser:async bearer=>({data:{user:bearer===accepted?user:null},error:bearer!==accepted})},rpc:async(fn,args)=>{
   calls.push([fn,args]);return denied?{data:null,error:{code:'42501'}}:{data:{changed:true},error:null};
 }};
 const respond=(status,data)=>new Response(JSON.stringify(data),{status});
 const stub=`let handler;const Deno={env:{get:()=>flag()?'enabled':null},serve:fn=>handler=fn};
 const getSupabaseAdmin=()=>admin,corsHeaders={};
 const jsonError=(message,code='400',status=Number(code))=>respond(status,{message}),jsonSuccess=data=>respond(200,data);`;
 const helper=(await source('../../supabase/functions/_shared/verifiedSessionClaims.ts')).replace('export function','function');
 const code=(await source('../../supabase/functions/thal/index.ts')).replace(/^import .*;\s*$/gm,'');
 const compiled=ts.transpileModule(stub+helper+code,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const handler=new Function('admin','respond','flag',compiled+'\nreturn handler;')(admin,respond,()=>enabled);
 const req=(body,bearer=accepted)=>handler(new Request('https://example.test/thal',{method:'POST',headers:bearer?{Authorization:'Bearer '+bearer}:{},body:JSON.stringify(body)}));
 enabled=false;assert.equal((await req({action:'summary'})).status,403);enabled=true;
 assert.equal((await req({action:'read'},'')).status,401);
 assert.equal((await req({action:'read'},token({sub:'forged'}))).status,401);
 assert.equal(calls.length,0);
 const add={action:'family_save',familyId:null,familyName:'Test family',contactName:'Contact',mobile:'9876543210',alternateMobile:null,active:true};
 assert.equal((await req({...add,mobile:'javascript:alert(1)'})).status,400);
 assert.equal((await req({...add,contactName:''})).status,400);
 assert.equal((await req({action:'assignment',day:32,familyId:family})).status,400);
 assert.equal((await req({action:'read',month:'2027-02-02'})).status,400);
 assert.equal((await req({action:'replacement',date:'2027-02-29',name:'Other'})).status,400);
 assert.equal((await req({action:'replacement',date:'2028-02-29',offering:'evening',name:'Other'})).status,200);
 assert.equal(calls.at(-1)[1].p_input.date,'2028-02-29');
 assert.equal(calls.at(-1)[1].p_input.offering,'evening');
 assert.equal((await req({action:'replacement',date:'2027-01-01',name:'Other'})).status,400);
 assert.equal((await req({action:'replacement',date:'2027-01-01',offering:'night',name:'Other'})).status,400);
 assert.equal((await req({action:'clear_replacement',date:'2027-01-01',offering:'both'})).status,200);
 assert.deepEqual(calls.at(-1)[1].p_input,{date:'2027-01-01',offering:'both'});
 assert.equal((await req({...add,p_actor:'forged',owner:true,p_owner_fresh:false})).status,200);
 assert.deepEqual(calls.at(-1),['thal_preview',{p_actor:id,p_session:sid,p_owner_mfa:true,p_owner_fresh:true,p_action:'family_save',
 p_input:{familyId:null,familyName:'Test family',contactName:'Contact',mobile:'9876543210',alternateMobile:null,active:true}}]);
 // Familiar names are optional and never overwrite the formal name or actor.
 assert.equal((await req({...add,displayName:'x'.repeat(81)})).status,400);
 assert.equal((await req({...add,displayName:{name:'fake'}})).status,400);
 assert.equal((await req({...add,displayName:'કાકા',actor_name:'Forged'})).status,200);
 assert.equal(calls.at(-1)[1].p_input.displayName,'કાકા');
 assert.equal(calls.at(-1)[1].p_input.familyName,'Test family');
 assert.equal(calls.at(-1)[1].p_input.actor_name,undefined);
 assert.equal((await req({action:'replacement',date:'2027-01-01',offering:'morning',name:'Formal name',displayName:''})).status,200);
 assert.equal(calls.at(-1)[1].p_input.displayName,'');
 accepted=token({aal:'aal1',amr:[{method:'password',timestamp:now}]});
 assert.equal((await req({action:'link',familyId:family,memberId:'DEV-OTHER'})).status,403);
 assert.equal((await req({action:'read',month:'2027-02-01',actor:'other',p_owner_mfa:true})).status,200);
 assert.equal(calls.at(-1)[1].p_owner_mfa,false);
 assert.deepEqual(calls.at(-1)[1].p_input,{month:'2027-02-01'});
 denied=true;assert.equal((await req({action:'summary'})).status,403);
 assert.equal((await req({action:'replacement',date:'2027-01-01',offering:'morning',name:'Other'})).status,403);
 denied=false;accepted=token({amr:[{method:'oauth',timestamp:now-1000},{method:'totp',timestamp:now-1000}]});
 assert.equal((await req({action:'link',familyId:family,memberId:'DEV-OTHER'})).status,403);
 accepted=token();assert.equal((await req({action:'link',familyId:family,memberId:'DEV-OTHER'})).status,200);
 assert.equal(calls.at(-1)[1].p_owner_fresh,true);
});

test('Thal migration uses fixed day-of-month, historical versions, active session checks, scoped replacement and no client access',async()=>{
 const sql=await source('../../supabase/migrations/0015_thal_management.sql');
 assert.equal((sql.match(/ENABLE ROW LEVEL SECURITY/g)||[]).length,6);
 assert.match(sql,/day_of_month BETWEEN 1 AND 31/);
 assert.match(sql,/timezone\('Asia\/Kolkata',now\(\)\)::date/);
 assert.match(sql,/a\.effective_from<=p_date/);
 assert.match(sql,/v\.effective_from<=p_date/);
 assert.match(sql,/extract\(day from p_date\)::integer/);
 assert.match(sql,/v_month\+interval '1 month - 1 day'/);
 assert.match(sql,/thal_day\(v_today-1,v_today,p_actor,v_manage\)/);
 assert.match(sql,/JOIN auth\.sessions s ON s\.id=p_session AND s\.user_id=u\.id/);
 assert.match(sql,/m\.account_status='active' AND NOT m\.is_deleted/);
 assert.match(sql,/public\.verified_owner_status\(p_actor,p_session\)/);
 assert.match(sql,/public\.verified_member_has_permission\(p_actor,p_session,'thal.manage'\)/);
 assert.match(sql,/public\.verified_member_has_permission\(p_actor,p_session,'thal.view'\)/);
 assert.match(sql,/l\.family_id=v_family AND l\.auth_user_id=p_actor/);
 assert.match(sql,/v_date<v_today OR NOT \(v_manage OR/);
 assert.match(sql,/p_action='record_yesterday'[\s\S]*?v_date<>v_today-1 OR v_family IS NOT NULL/);
 assert.match(sql,/IF NOT v_owner OR NOT coalesce\(p_owner_fresh,false\)/);
 assert.match(sql,/VALUES\(v_day,v_today,v_family\)/);
 assert.match(sql,/VALUES\(v_family,v_today,v_name,v_contact,v_mobile,v_alt,v_active\)/);
 assert.match(sql,/REVOKE ALL ON FUNCTION public\.thal_preview\(uuid,uuid,boolean,boolean,text,jsonb\) FROM PUBLIC,anon,authenticated/);
 assert.doesNotMatch(sql,/UPDATE public\.members|DELETE FROM temple_private\.thal_changes|DROP TABLE|DISABLE ROW LEVEL SECURITY/);
});


test('Thal follow-up preserves the original roster, copies legacy overrides, isolates meals and restricts initial-month plans',async()=>{
 const sql=await source('../../supabase/migrations/0016_thal_offering_replacements.sql');
 assert.match(sql,/PRIMARY KEY\(thal_date,offering\)/);
 assert.match(sql,/ENABLE ROW LEVEL SECURITY/);
 assert.match(sql,/CROSS JOIN \(VALUES \('morning'\),\('evening'\)\)/);
 assert.match(sql,/REVOKE ALL ON TABLE temple_private.thal_meal_overrides FROM PUBLIC,anon,authenticated,service_role/);
 assert.match(sql,/REVOKE ALL ON FUNCTION public.thal_preview\(uuid,uuid,boolean,boolean,text,jsonb\) FROM PUBLIC,anon,authenticated/);
 assert.match(sql,/v_first_date>p_date AND date_trunc\('month',v_first_date\)=date_trunc\('month',p_date\)/);
 assert.match(sql,/NOT EXISTS\(SELECT 1 FROM temple_private.thal_assignments a[\s\S]*?a.effective_from<=p_date/);
 assert.match(sql,/'assigned',v_assigned,'planned',v_planned/);
 assert.match(sql,/v_offering NOT IN \('morning','evening','both'\)/);
 assert.match(sql,/offering=ANY\(v_meals\) AND entry_kind='replacement'/);
 assert.match(sql,/ON CONFLICT\(thal_date,offering\) DO UPDATE/);
 assert.match(sql,/v_date<v_today OR NOT \(v_manage OR/);
 assert.match(sql,/v_date<>v_today-1 OR v_family IS NOT NULL/);
 assert.match(sql,/l.family_id=v_family AND l.auth_user_id=p_actor/);
 assert.match(sql,/actor_member_id,action,family_id,thal_date,offering/);
 assert.doesNotMatch(sql,/DROP TABLE|DISABLE ROW LEVEL SECURITY|DELETE FROM temple_private.thal_overrides|DELETE FROM temple_private.thal_assignments|UPDATE public.members/);
});

test('Offering handoff uses yesterday evening, today morning and today evening; never uses an unconfirmed plan',async()=>{
 const code=await source('../../src/modules/daily-thal/services/thalSchedule.ts');
 const compiled=ts.transpileModule(code,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
 const {actualMeal,tiffinHandoffs,missingMeals,shiftThalMonth,familiarName}=await import('data:text/javascript;base64,'+Buffer.from(compiled).toString('base64'));
 const day=(date,assigned=null,morning=null,evening=null,planned=null)=>({date,assigned,planned,morning_replacement:morning,evening_replacement:evening});
 const a={name:'Family A',family_id:'A',mobile:'0000000000'},b={name:'Family B',kind:'replacement'},c={name:'Family C',kind:'replacement'};
 const summary={previous:day('2026-12-29',a,null,b),current:day('2026-12-30',a,c,null),next:day('2026-12-31',a)};
 assert.deepEqual(tiffinHandoffs(summary),[{meal:'morning',from:b,to:c},{meal:'evening',from:c,to:a}]);
 assert.equal(actualMeal(summary.next,'morning'),a);
 assert.equal(actualMeal(summary.next,'evening'),a);
 const unknown=day('2026-12-29',null,null,null,a);
 assert.equal(tiffinHandoffs({...summary,previous:unknown})[0].from,null);
 assert.deepEqual(missingMeals(unknown),['morning','evening']);
 assert.deepEqual(missingMeals(day('2026-12-29',null,c)),['evening']);
 assert.equal(familiarName({...a,display_name:'Known family'}),'Known family');
 assert.equal(familiarName({...a,display_name:'   '}),'Family A');
 assert.equal(familiarName(null),undefined);
 assert.equal(familiarName(tiffinHandoffs({...summary,current:day('2026-12-30',a,{...c,display_name:'Known replacement'},null)})[0].to),'Known replacement');
 assert.equal(shiftThalMonth('2026-12-01',1),'2027-01-01');
 assert.equal(shiftThalMonth('2027-01-01',-1),'2026-12-01');
 assert.equal(shiftThalMonth('2100-12-01',1),'2100-12-01');
});
