import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {useLanguage} from '@app/providers/LanguageProvider';
import {useOffline} from '@app/providers/OfflineProvider';
import {useVerifiedSession} from '@modules/daily-thal/hooks/useVerifiedSession';
import {contentApi} from '@modules/temple-content/contentService';
import {canManage,type ContentRecord} from '@modules/temple-content/contentModel';
import {calendarMonthView,loadCalendarMonth,type CalendarMonthResult} from './calendarGridModel';

// eslint-disable-next-line react-refresh/only-export-components
export function useCalendarEvents(month:string){
 const {isOffline}=useOffline();const [retry,setRetry]=useState(0);
 const [result,setResult]=useState<CalendarMonthResult|null>(null);
 useEffect(()=>{
  let active=true;
  if(isOffline)setResult(null);
  else{
   loadCalendarMonth(month,(kind,filters)=>contentApi.list(kind,filters)).then(records=>{
    if(active)setResult({month,retry,records,failed:false});
   },()=>{if(active)setResult({month,retry,records:[],failed:true});});
  }
  return()=>{active=false;};
 },[month,retry,isOffline]);
 useEffect(()=>{const refresh=()=>setRetry(x=>x+1);window.addEventListener('focus',refresh);return()=>window.removeEventListener('focus',refresh);},[]);
 return {...calendarMonthView(result,month,retry,isOffline),retry:()=>setRetry(x=>x+1)};
}
export function CalendarEvents({date,events,offline,loading,refreshing,failed,retry}:{date:string;events:ContentRecord[];offline:boolean;loading:boolean;refreshing:boolean;failed:boolean;retry:()=>void}){
 const {t}=useLanguage();const {session}=useVerifiedSession();const token=session?.access_token;
 const [authorized,setAuthorized]=useState<string|null>(null);
 useEffect(()=>{
  let live=true;setAuthorized(null);
  const check=()=>{if(token&&!offline)contentApi.access(token).then(a=>{if(live)setAuthorized(canManage(a,'event')?token:null);},()=>{if(live)setAuthorized(null);});};
  check();const id=window.setInterval(check,60000);
  window.addEventListener('focus',check);
  return()=>{live=false;window.clearInterval(id);window.removeEventListener('focus',check);};
 },[token,offline]);
 const canAdd=!!token&&token===authorized&&!offline;
 return <section className="ssm-card space-y-3" aria-label={t('nirnay.templeEvents')}>
  <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="ssm-section-title">{t('nirnay.templeEvents')}</h2>{canAdd&&<Link className="ssm-action" to={'/content-admin?kind=event&calendarDate='+date}>{t('nirnay.addEvent')}</Link>}</div>
  {refreshing&&<p role="status" className="text-xs text-text-secondary">{t('common.loading')}</p>}
  {offline?<p className="text-sm text-text-secondary">{t('nirnay.eventsOffline')}</p>:loading?<p role="status" className="text-sm text-text-secondary">{t('common.loading')}</p>:failed?<div><p role="status" className="text-sm text-text-secondary">{t('content.loadError')}</p><button className="ssm-action mt-2" onClick={retry}>{t('common.retry')}</button></div>:events.length?events.map(r=><article key={r.id} className="rounded-xl border border-saffron/30 p-3 space-y-1"><h3 className="font-semibold break-words">{r.title}</h3>{(r.details.time||r.details.location)&&<p className="text-sm text-text-secondary break-words">{[r.details.time,r.details.location].filter(Boolean).join(' · ')}</p>}{r.details.schedule&&<p className="text-sm whitespace-pre-wrap break-words">{r.details.schedule}</p>}{r.details.body&&<p className="text-sm whitespace-pre-wrap break-words">{r.details.body}</p>}{r.details.significance&&<p className="text-sm whitespace-pre-wrap break-words">{r.details.significance}</p>}</article>):<p className="text-sm text-text-secondary">{t('nirnay.noTempleEvents')}</p>}
 </section>;
}
