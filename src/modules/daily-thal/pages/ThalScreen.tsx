import { useEffect,useRef,useState,type FormEvent } from 'react';
import { Link,useSearchParams } from 'react-router-dom';
import { UiIcon,type IconName } from '@app/layout/UiIcon';
import { useLanguage } from '@app/providers/LanguageProvider';
import { useOffline } from '@app/providers/OfflineProvider';
import { ApiError } from '@shared/lib/functionsClient';
import type { TranslationKey } from '@i18n/i18n.config';
import { useVerifiedSession } from '../hooks/useVerifiedSession';
import { thalService } from '../services/thalService';
import type { ThalData,ThalDay,ThalHistory,ThalOffering } from '../types/thal.types';
import { CallNumber,MealDetails,ThalDayCard,thalButton,thalField,thalPanel } from '../components/ThalDayCard';
import { hasReplacement,mealOverride,missingMeals,shiftThalMonth,thalMeals,tiffinHandoffs } from '../services/thalSchedule';
import { ThalFamilies,ThalRoster } from '../components/ThalManager';
type Write=(input:Record<string,unknown>)=>Promise<boolean>;
type Tab='schedule'|'families'|'roster'|'history';
const historyLabels:Record<string,TranslationKey> = {
  family_save:'thalModule.familySaved',assignment:'thalModule.assignmentSaved',link:'thalModule.linkedAction',unlink:'thalModule.unlinkedAction',
  replacement:'thalModule.replacementSaved',clear_replacement:'thalModule.replacementCleared',record_yesterday:'thalModule.previousRecorded',
};

function ReplacementForm({day,yesterday,busy,write,onClose}:{day:ThalDay;yesterday:boolean;busy:boolean;write:Write;onClose:()=>void}) {
  const {t}=useLanguage();
  const available=yesterday?missingMeals(day):thalMeals;
  const choices:ThalOffering[]=[...available,...(available.length===2?['both' as const]:[])];
  const existing=(offering:ThalOffering)=>{
    if(offering!=='both')return mealOverride(day,offering);
    const a=day.morning_replacement,b=day.evening_replacement;
    return a&&b&&a.name===b.name&&a.mobile===b.mobile?a:null;
  };
  const initial:ThalOffering=yesterday?(choices.includes('both')?'both':choices[0]!):hasReplacement(day)?
    (day.morning_replacement?'morning':'evening'):'both';
  const [offering,setOffering]=useState<ThalOffering>(initial);
  const [name,setName]=useState(existing(initial)?.name??'');
  const [mobile,setMobile]=useState(existing(initial)?.mobile??'');
  const choose=(value:ThalOffering)=>{setOffering(value);setName(existing(value)?.name??'');setMobile(existing(value)?.mobile??'');};
  const canClear=!yesterday&&(offering==='both'?hasReplacement(day):mealOverride(day,offering)?.kind==='replacement');
  const submit=async (e:FormEvent)=>{
    e.preventDefault();
    if(await write({action:yesterday?'record_yesterday':'replacement',date:day.date,offering,name,mobile}))onClose();
  };
  return <form data-protect-draft className={thalPanel+' space-y-3'} onSubmit={e=>void submit(e)}>
    <h2 className="font-bold">{t(yesterday?'thalModule.recordYesterday':'thalModule.setReplacement')} · {day.date}</h2>
    <p className="text-app-sm text-text-secondary">{t(yesterday?'thalModule.previousHelp':'thalModule.replacementHelp')}</p>
    <label className="block text-app-sm">{t('thalModule.offering')}<select className={thalField} value={offering} onChange={e=>choose(e.target.value as ThalOffering)}>
      {choices.map(choice=><option key={choice} value={choice}>{t(`thalModule.${choice}` as const)}</option>)}
    </select></label>
    <label className="block text-app-sm">{t('thalModule.replacementName')}<input className={thalField} required maxLength={100} value={name} onChange={e=>setName(e.target.value)}/></label>
    <label className="block text-app-sm">{t('thalModule.replacementMobile')}<input className={thalField} type="tel" maxLength={32} value={mobile} onChange={e=>setMobile(e.target.value)}/></label>
    <div className="flex flex-wrap gap-2"><button className={thalButton+' bg-saffron/10'} disabled={busy}>{t('common.save')}</button>
      {canClear&&<button className={thalButton} type="button" disabled={busy} onClick={async()=>{if(window.confirm(t('thalModule.confirmClear'))&&await write({action:'clear_replacement',date:day.date,offering}))onClose();}}>{t('thalModule.clearReplacement')}</button>}
      <button className={thalButton} type="button" disabled={busy} onClick={onClose}>{t('common.cancel')}</button></div>
  </form>;
}
function CalendarSchedule({data,month,setMonth,write,busy}:{data:ThalData;month:string;setMonth:(v:string)=>void;write:Write;busy:boolean}) {
  const {t,language}=useLanguage();
  const [replacement,setReplacement]=useState<{day:ThalDay;yesterday:boolean}|null>(null);
  const editor=useRef<HTMLDivElement>(null);
  useEffect(()=>{if(replacement)editor.current?.scrollIntoView({behavior:'smooth',block:'center'});},[replacement]);
  const edit=(day:ThalDay,yesterday=false)=>setReplacement({day,yesterday});
  const selectedMonth=month||data.month;
  return <div className="space-y-4">
    <div className="grid gap-3 md:grid-cols-3">
      <ThalDayCard day={data.previous} label="thalModule.yesterday" onReplace={()=>edit(data.previous,true)} recordYesterday={data.can_manage&&missingMeals(data.previous).length>0}/>
      <ThalDayCard day={data.current} label="thalModule.today" onReplace={()=>edit(data.current)}/>
      <ThalDayCard day={data.next} label="thalModule.tomorrow" onReplace={()=>edit(data.next)}/>
    </div>
    <section className={thalPanel+' space-y-3'}>
      <h2 className="font-bold">{t('thalModule.tiffin')}</h2>
      <div className="grid gap-3 md:grid-cols-2">
        {tiffinHandoffs(data).map(handoff=><div key={handoff.meal} className="rounded-xl border border-saffron/30 p-3 space-y-3">
          <h3 className="font-semibold text-saffron">{t(`thalModule.${handoff.meal}` as const)}</h3>
          <div><p className="text-app-sm text-text-secondary">{t('thalModule.collectFrom')}</p><p className="break-words font-semibold">{handoff.from?.name??t('thalModule.unassigned')}</p>{handoff.from?.mobile&&<CallNumber number={handoff.from.mobile}/>}</div>
          <div><p className="text-app-sm text-text-secondary">{t('thalModule.deliverTo')}</p><p className="break-words font-semibold">{handoff.to?.name??t('thalModule.unassigned')}</p>{handoff.to?.mobile&&<CallNumber number={handoff.to.mobile}/>}</div>
          {handoff.from?.family_id&&handoff.from.family_id===handoff.to?.family_id&&<p className="text-app-sm text-text-secondary">{t('thalModule.sameTiffinFamily')}</p>}
        </div>)}
      </div>
      <p className="text-app-sm text-text-secondary">{t('thalModule.handoffHelp')}</p>
    </section>
    {replacement&&<div ref={editor}><ReplacementForm key={replacement.day.date} day={replacement.day} yesterday={replacement.yesterday} busy={busy} write={write} onClose={()=>setReplacement(null)}/></div>}
    <section className={thalPanel+' space-y-3'}>
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold text-app-lg">{t('thalModule.monthly')}</h2>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={thalButton} aria-label={t('thalModule.previousMonth')} disabled={busy||selectedMonth==='2000-01-01'} onClick={()=>setMonth(shiftThalMonth(selectedMonth,-1))}>←</button>
          <input type="month" className={thalField+' max-w-[200px]'} aria-label={t('thalModule.month')} min="2000-01" max="2100-12" value={selectedMonth.slice(0,7)} onChange={e=>{if(/^\d{4}-\d{2}$/.test(e.target.value))setMonth(e.target.value+'-01');}}/>
          <button type="button" className={thalButton} aria-label={t('thalModule.nextMonth')} disabled={busy||selectedMonth==='2100-12-01'} onClick={()=>setMonth(shiftThalMonth(selectedMonth,1))}>→</button>
        </div>
      </div>
      <p className="text-app-sm text-text-secondary font-semibold">{new Date(data.month+'T12:00:00Z').toLocaleDateString(language,{month:'long',year:'numeric',timeZone:'Asia/Kolkata'})}</p>
      <p className="text-app-sm text-text-secondary">{t('thalModule.sameFamily')}</p>
      {data.days.map(day=><article key={day.date} data-date={day.date} className={'space-y-3 rounded-xl border p-3 '+(day.date===data.today?'border-saffron bg-saffron/5':'border-black/10 dark:border-white/10')}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">{new Date(day.date+'T12:00:00Z').toLocaleDateString(language,{day:'numeric',month:'short',weekday:'short',timeZone:'Asia/Kolkata'})}</h3>
          {day.my_turn&&<p className="text-app-sm text-saffron">{t('thalModule.yourTurn')}</p>}
          {day.can_replace&&<button className={thalButton} disabled={busy} onClick={()=>edit(day)}>{t(hasReplacement(day)?'thalModule.editReplacement':'thalModule.setReplacement')}</button>}
        </div>
        <div className="grid gap-2 sm:grid-cols-2">{thalMeals.map(meal=><MealDetails key={meal} day={day} meal={meal} compact/>)}</div>
      </article>)}
    </section>
  </div>;
}

function HistoryView({token,families}:{token:string;families:ThalData['families']}) {
  const {t,language}=useLanguage();
  const [offset,setOffset]=useState(0);
  const [result,setResult]=useState<{offset:number;data:ThalHistory|null}|null>(null);
  useEffect(()=>{
    let active=true;
    thalService.history(token,offset).then(data=>{if(active)setResult({offset,data});},()=>{if(active)setResult({offset,data:null});});
    return()=>{active=false;};
  },[token,offset]);
  const current=result?.offset===offset?result:null;
  if(!current)return <p role="status">{t('common.loading')}</p>;
  if(!current.data)return <p role="alert">{t('thalModule.loadError')}</p>;
  const data=current.data;
  return <section className={thalPanel+' space-y-3'}>
    <h2 className="font-bold">{t('thalModule.history')}</h2>
    {!data.entries.length&&<p>{t('thalModule.noHistory')}</p>}
    {data.entries.map(entry=><div key={entry.change_id} className="border-b border-black/10 pb-3 dark:border-white/10">
      <p className="font-semibold">{historyLabels[entry.action]?t(historyLabels[entry.action]!):entry.action}</p>
      <p className="break-words text-app-sm text-text-secondary">{entry.actor_member_id}{entry.target_member_id?' → '+entry.target_member_id:''}{entry.family_id?' · '+(families?.find(f=>f.family_id===entry.family_id)?.family_name??entry.family_id):''}{entry.day_of_month?' · '+t('thalModule.calendarDay')+' '+entry.day_of_month:''}{entry.thal_date?' · '+entry.thal_date:''}{['replacement','clear_replacement','record_yesterday'].includes(entry.action)?' · '+t(`thalModule.${entry.offering??'both'}` as const):''}</p>
      <time className="text-app-sm text-text-secondary" dateTime={entry.changed_at}>{new Date(entry.changed_at).toLocaleString(language,{timeZone:'Asia/Kolkata'})}</time>
    </div>)}
    {data.total>50&&<div className="flex justify-between gap-2"><button className={thalButton} disabled={!offset} onClick={()=>setOffset(n=>Math.max(0,n-50))}>{t('admin.previous')}</button><span>{offset+1}–{Math.min(offset+50,data.total)}</span><button className={thalButton} disabled={offset+50>=data.total} onClick={()=>setOffset(n=>n+50)}>{t('admin.next')}</button></div>}
  </section>;
}

function ThalWorkspace({token}:{token:string}) {
  const {t}=useLanguage();
  const [params,setParams]=useSearchParams();
  const tab=params.get('section');
  const setTab=(v:Tab)=>setParams({section:v});
  const [month,setMonth]=useState('');
  const [retry,setRetry]=useState(0);
  const [result,setResult]=useState<{key:string;data?:ThalData;denied?:boolean}|null>(null);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const [failed,setFailed]=useState(false);
  const key=JSON.stringify([month,retry]);
  const current=result?.key===key?result:null;
  useEffect(()=>{
    let active=true;
    thalService.read(token,month||undefined).then(data=>{if(active)setResult({key,data});},
      e=>{if(active)setResult({key,denied:e instanceof ApiError&&[401,403].includes(e.status)});});
    return()=>{active=false;};
  },[token,month,key]);
  const write:Write=async input=>{
    if(busy)return false;
    setBusy(true);setNotice('');setFailed(false);
    let reload=true;
    try {
      const data=await thalService.write(token,input);
      setNotice(t(data.changed?'thalModule.saved':'admin.noChange'));return true;
    } catch(e) {
      if(e instanceof ApiError&&[400,409].includes(e.status))reload=false;
      setFailed(true);setNotice(t(e instanceof ApiError&&[401,403].includes(e.status)?'thalModule.writeDenied':'thalModule.writeError'));return false;
    } finally {setBusy(false);if(reload){setResult(null);setRetry(n=>n+1);}}
  };
  if(!current)return <p role="status">{t('common.loading')}</p>;
  if(!current.data)return <div className={thalPanel}><p role="alert">{t(current.denied?'thalModule.denied':'thalModule.loadError')}</p><button className={thalButton+' mt-3'} onClick={()=>setRetry(n=>n+1)}>{t('common.retry')}</button></div>;
  const data=current.data;
  const tabs:{key:Tab;label:TranslationKey;icon:IconName}[]=[{key:'schedule',label:'thalModule.schedule',icon:'calendar'},...(data.can_manage?[
    {key:'families' as const,label:'thalModule.families' as const,icon:'sabha' as const},{key:'roster' as const,label:'thalModule.roster' as const,icon:'thal' as const},{key:'history' as const,label:'thalModule.history' as const,icon:'library' as const}]:[])];
  const active=tabs.find(item=>item.key===tab)?.key??null;
  return <>
    {data.can_manage&&!active&&<div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{tabs.map(item=><button key={item.key} className="ssm-card min-h-[105px] flex flex-col gap-2 items-start justify-between text-left font-semibold" disabled={busy} onClick={()=>{setTab(item.key);setNotice('');}}><span className="ssm-tile-icon"><UiIcon name={item.icon}/></span><span className="flex w-full items-center justify-between gap-2">{t(item.label)}<UiIcon name="chevron" size={18} className="text-saffron shrink-0"/></span></button>)}</div>}
    <div className="flex justify-between items-center gap-2"><h2 className="font-bold">{t(tabs.find(item=>item.key===active)?.label??(data.can_manage?'ui.chooseModule':'thalModule.schedule'))}</h2><button className={thalButton} disabled={busy} onClick={()=>setRetry(n=>n+1)}>{t('admin.refresh')}</button></div>
    {notice&&<p role={failed?'alert':'status'} className={thalPanel+(failed?' text-danger':'')}>{notice}</p>}
    {(!data.can_manage||active==='schedule')&&<CalendarSchedule data={data} month={month} setMonth={setMonth} write={write} busy={busy}/>}
    {data.can_manage&&!active&&<section className="ssm-card space-y-3"><h2 className="font-bold">{t('ui.todayThal')}</h2><div className="grid gap-2 sm:grid-cols-2">{thalMeals.map(meal=><MealDetails key={meal} day={data.current} meal={meal} compact/>)}</div><button className="ssm-primary" onClick={()=>setTab('schedule')}>{t('ui.showSchedule')}<UiIcon name="chevron" size={16}/></button></section>}
    {active==='families'&&<ThalFamilies data={data} write={write} busy={busy}/>}
    {active==='roster'&&<ThalRoster data={data} write={write} busy={busy}/>}
    {active==='history'&&<HistoryView token={token} families={data.families}/>}
  </>;
}
export function ThalScreen() {
  const {t}=useLanguage();
  const {session,ready}=useVerifiedSession();
  const {isOffline}=useOffline();
  return <section className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 py-2">
    <header className="flex flex-wrap items-center justify-between gap-2">
      <div><h1 className="text-app-xl font-bold">{t('thalModule.title')}</h1><p className="text-app-sm text-text-secondary">{t('thalModule.private')}</p></div>
      <div className="flex flex-wrap gap-2"><Link className={thalButton} to="/register">{t('admin.account')}</Link></div>
    </header>
    {isOffline?<p role="status">{t('thalModule.online')}</p>:!ready?<p role="status">{t('common.loading')}</p>:session?<ThalWorkspace key={session.access_token} token={session.access_token}/>:<p role="alert">{t('thalModule.denied')}</p>}
  </section>;
}
