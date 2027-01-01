import {useEffect,useMemo,useState,type ReactNode} from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import {useLanguage} from '@app/providers/LanguageProvider';
import {UiIcon} from '@app/layout/UiIcon';
import type {TranslationKey} from '@i18n/i18n.config';
import {ahmedabadLocation,choghadiyaSchedule,compactPeriodRange,heranjLocation,indiaDateAt,isActivePeriod,liveChoghadiya,nextChoghadiyaWake,shiftSolarDate,traditionalStatus,validIndiaLocation,validSolarDate,type ChoghadiyaPeriod,type SolarLocation} from './choghadiyaModel';
const nameKeys:Record<string,TranslationKey>={'અમૃત':'choghadiya.amrit','લાભ':'choghadiya.labh','શુભ':'choghadiya.shubh','ચલ':'choghadiya.chal','રોગ':'choghadiya.rog','કાળ':'choghadiya.kaal','ઉદ્વેગ':'choghadiya.udveg'};
const statusStyles={favorable:'text-green-700 dark:text-green-300',restricted:'text-amber-700 dark:text-amber-300',other:'text-text-secondary'};
function countdown(ms:number){
 const seconds=Math.max(0,Math.ceil(ms/1000));
 return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(x=>String(x).padStart(2,'0')).join(':');
}
// The countdown is the only part of the screen that needs a one-second render.
// The main screen wakes at the exact solar boundary or IST midnight.
function LiveCard({live,today,name,status,range,dateLabel,changeDate}:{
 live:NonNullable<ReturnType<typeof liveChoghadiya>>;today:string;
 name:(p:ChoghadiyaPeriod)=>string;status:(p:ChoghadiyaPeriod)=>ReactNode;
 range:(p:ChoghadiyaPeriod,base:string)=>string;dateLabel:(d:string)=>string;changeDate:(d:string|null)=>void;
}){
 const {t}=useLanguage();const [now,setNow]=useState(Date.now);
 useEffect(()=>{
  const sync=()=>setNow(Date.now());const timer=window.setInterval(sync,1000);
  window.addEventListener('focus',sync);document.addEventListener('visibilitychange',sync);
  return()=>{window.clearInterval(timer);window.removeEventListener('focus',sync);document.removeEventListener('visibilitychange',sync);};
 },[]);
 return <article className="ssm-card !border-saffron/60 space-y-3" data-testid="current-choghadiya">
   <p className="text-sm font-semibold text-text-secondary">{t('choghadiya.current')} · {t(live.current.part==='day'?'nirnay.daytime':'nirnay.nighttime')}</p>
   <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="text-3xl font-bold">{name(live.current)}</h3>{status(live.current)}<p className="text-sm mt-1">{range(live.current,today)}</p></div><div className="text-right shrink-0"><p className="text-xs text-text-secondary">{t('choghadiya.remaining')}</p><p className="font-bold tabular-nums text-xl">{countdown(live.current.end-now)}</p></div></div>
   <div className="h-2 overflow-hidden rounded-full bg-saffron/15" aria-hidden="true"><div className="h-full rounded-full bg-saffron" style={{width:Math.max(0,Math.min(100,100*(now-live.current.start)/(live.current.end-live.current.start)))+'%'}}/></div>
   {live.current.solarDate!==today&&<p className="text-sm text-text-secondary">{t('choghadiya.previousNight')} · {dateLabel(live.current.solarDate)}{' '}<button className="underline font-semibold" onClick={()=>changeDate(live.current.solarDate)}>{t('choghadiya.viewNight')}</button></p>}
   {live.nextFavorable&&<div className="border-t border-saffron/20 pt-3"><p className="text-xs text-text-secondary">{t('choghadiya.nextFavorable')}</p><p className="font-semibold mt-1">{name(live.nextFavorable)} · {range(live.nextFavorable,today)}</p></div>}
  </article>;
}

export function ChoghadiyaScreen(){
 const {t,language}=useLanguage();const [params,setParams]=useSearchParams();
 const [now,setNow]=useState(Date.now);
 const today=indiaDateAt(now);const requested=params.get('solarDate');const date=validSolarDate(requested)?requested:today;
 const [place,setPlace]=useState('heranj');const [custom,setCustom]=useState<SolarLocation|null>(null);
 const [latitude,setLatitude]=useState('');const [longitude,setLongitude]=useState('');const [error,setError]=useState(false);
 const loc=place==='heranj'?heranjLocation:place==='ahmedabad'?ahmedabadLocation:custom;
 useEffect(()=>{
  let timer:number|undefined;
  const sync=()=>{
   window.clearTimeout(timer);
   const instant=Date.now();setNow(instant);
   const wake=nextChoghadiyaWake(instant,loc);
   timer=window.setTimeout(sync,Math.max(1,wake-Date.now()));
  };
  sync();
  window.addEventListener('focus',sync);document.addEventListener('visibilitychange',sync);
  return()=>{window.clearTimeout(timer);window.removeEventListener('focus',sync);document.removeEventListener('visibilitychange',sync);};
 },[loc]);
 const schedule=useMemo(()=>loc?choghadiyaSchedule(date,loc):null,[date,loc]);
 const live=loc?liveChoghadiya(now,loc):null;
 const showLive=!!live&&(date===today||date===live.current.solarDate);
 const formatter=useMemo(()=>new Intl.DateTimeFormat(language,{hour:'numeric',minute:'2-digit',hour12:true,timeZone:'Asia/Kolkata'}),[language]);
 const clock=(ms:number)=>formatter.format(Math.round(ms/60000)*60000);
 const dateLabel=(d:string)=>new Date(d+'T12:00:00Z').toLocaleDateString(language,{weekday:'short',day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
 const shortDateFormatter=useMemo(()=>new Intl.DateTimeFormat(language,{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Kolkata'}),[language]);
 const name=(p:ChoghadiyaPeriod)=>{const key=nameKeys[p.name];return key?t(key):p.name;};
 const range=(p:ChoghadiyaPeriod,base:string)=>compactPeriodRange(p,base,clock,ms=>shortDateFormatter.format(ms));
 const changeDate=(d:string|null)=>{if(d!==null&&!validSolarDate(d))return;const next=new URLSearchParams(params);if(d)next.set('solarDate',d);else next.delete('solarDate');setParams(next,{replace:true});};
 const reference=new URLSearchParams(params);reference.set('tab','choghadiya_reference');reference.set('weekday',String(new Date(date+'T00:00:00Z').getUTCDay()));
 const status=(p:ChoghadiyaPeriod)=>{const s=traditionalStatus(p);return <span className={'text-xs font-medium '+statusStyles[s]}>{t(s==='favorable'?'choghadiya.favorable':s==='restricted'?'choghadiya.restricted':'choghadiya.other')}</span>;};
 return <section className="space-y-3" data-testid="choghadiya-screen">
  <div className="ssm-card space-y-3">
   <div className="flex justify-between items-center gap-2"><h2 className="ssm-section-title">{t('nirnay.choghadiya')}</h2><span className="ssm-tile-icon"><UiIcon name="clock"/></span></div>
   <label className="block text-sm font-semibold">{t('choghadiya.location')}<select className="block w-full rounded-lg border border-saffron/30 bg-cream p-2 mt-1" value={place} onChange={e=>{setPlace(e.target.value);setError(false);}}>
    <option value="heranj">{t('choghadiya.heranj')}</option><option value="ahmedabad">{t('choghadiya.ahmedabad')}</option><option value="custom">{t('choghadiya.custom')}</option></select></label>
   {place==='custom'&&<form className="space-y-2" onSubmit={e=>{e.preventDefault();const candidate={latitude:Number(latitude),longitude:Number(longitude)};if(!latitude.trim()||!longitude.trim()||!validIndiaLocation(candidate)){setError(true);return;}setCustom(candidate);setError(false);}}>
    <div className="grid grid-cols-1 xs:grid-cols-2 gap-2">{([{label:'choghadiya.latitude',value:latitude,set:setLatitude},{label:'choghadiya.longitude',value:longitude,set:setLongitude}] as const).map(field=><label key={field.label} className="text-sm min-w-0">{t(field.label)}<input type="number" step="any" required className="block w-full rounded-lg border border-saffron/30 bg-cream p-2 mt-1" value={field.value} onChange={e=>field.set(e.target.value)}/></label>)}</div>
    <button type="submit" className="ssm-action">{t('choghadiya.apply')}</button>{error&&<p role="alert" className="text-sm text-red-600 dark:text-red-300">{t('choghadiya.invalidLocation')}</p>}
   </form>}
   {loc&&<p className="text-xs text-text-secondary">{loc.latitude.toFixed(5)}°, {loc.longitude.toFixed(5)}° · IST (UTC+05:30)</p>}
   <div className="flex items-center gap-2">
    <button type="button" aria-label={t('choghadiya.previous')} className="ssm-action shrink-0" disabled={date<='2000-01-01'} onClick={()=>changeDate(shiftSolarDate(date,-1))}><UiIcon name="back"/></button>
    <input type="date" className="min-w-0 flex-1 rounded-lg border border-saffron/30 bg-cream p-2" aria-label={t('choghadiya.date')} min="2000-01-01" max="2099-12-31" value={date} onChange={e=>changeDate(e.target.value)}/>
    <button type="button" aria-label={t('choghadiya.next')} className="ssm-action shrink-0" disabled={date>='2099-12-31'} onClick={()=>changeDate(shiftSolarDate(date,1))}><UiIcon name="chevron"/></button>
   </div>
   <div className="flex items-center justify-between gap-2"><span className="text-sm font-semibold">{dateLabel(date)}</span><button className="ssm-action" onClick={()=>changeDate(null)}>{t('ui.today')}</button></div>
  </div>
  {showLive&&live&&<LiveCard key={live.current.start} live={live} today={today} name={name} status={status} range={range} dateLabel={dateLabel} changeDate={changeDate}/>}
  {schedule?<><div className="ssm-card grid grid-cols-1 xs:grid-cols-3 gap-2 text-center">
   {([{label:'choghadiya.sunrise',ms:schedule.sunrise},{label:'choghadiya.sunset',ms:schedule.sunset},{label:'choghadiya.nextSunrise',ms:schedule.nextSunrise}] as const).map(x=><div key={x.label}><p className="text-xs text-text-secondary">{t(x.label)}</p><p className="font-bold mt-1 text-sm tabular-nums">{clock(x.ms)}</p>{x.ms===schedule.nextSunrise&&<p className="text-xs text-text-secondary">{dateLabel(shiftSolarDate(date,1))}</p>}</div>)}</div>
   <div className="grid gap-3 lg:grid-cols-2">{(['day','night'] as const).map(part=><section key={part} className="ssm-card space-y-2"><h3 className="ssm-section-title">{t(part==='day'?'choghadiya.daySchedule':'choghadiya.nightSchedule')}</h3>
    {schedule[part].map(p=>{const active=isActivePeriod(p,now);return <div key={p.index} data-testid={'choghadiya-'+part+'-period'} aria-current={active?'true':undefined} className={'flex items-center justify-between gap-2 rounded-lg p-3 border '+(active?'border-saffron bg-saffron/10':'border-transparent bg-cream')}><div className="min-w-0"><p className="font-bold">{name(p)}</p>{status(p)}</div><div className="text-right text-sm min-w-0">{range(p,date)}{active&&<p className="text-xs font-semibold text-saffron-text">{t('choghadiya.current')}</p>}</div></div>;})}
   </section>)}</div></>:<p className="ssm-card text-sm text-text-secondary">{t(loc?'choghadiya.unavailable':'choghadiya.chooseLocation')}</p>}
  <p className="text-xs text-text-secondary leading-relaxed">{t('choghadiya.estimate')} {t('choghadiya.tradition')}</p>
  <Link className="ssm-card flex justify-between gap-2 font-semibold items-center" to={'/calendar?'+reference.toString()}>{t('choghadiya.reference')}<UiIcon name="chevron" className="text-saffron shrink-0"/></Link>
 </section>;
}
