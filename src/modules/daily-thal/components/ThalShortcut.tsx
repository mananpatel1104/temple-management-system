import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {useLanguage} from '@app/providers/LanguageProvider';
import {useOffline} from '@app/providers/OfflineProvider';
import {UiIcon} from '@app/layout/UiIcon';
import {useVerifiedSession} from '../hooks/useVerifiedSession';
import {thalService} from '../services/thalService';
import {actualMeal,thalMeals,tiffinHandoffs} from '../services/thalSchedule';
import type {ThalSummary} from '../types/thal.types';

function AuthorizedThalLink({token,compact}:{token:string;compact:boolean}){
 const {t,language}=useLanguage();const {isOffline}=useOffline();
 const [data,setData]=useState<{token:string;summary:ThalSummary}|null>(null);
 useEffect(()=>{
  let active=true,request=0;setData(null);
  const load=()=>{const seq=++request;if(!isOffline)thalService.summary(token).then(summary=>{if(active&&seq===request)setData({token,summary});},()=>{if(active&&seq===request)setData(null);});};
  load();const timer=window.setInterval(load,60000);window.addEventListener('focus',load);
  return()=>{active=false;clearInterval(timer);window.removeEventListener('focus',load);};
 },[token,isOffline]);
 if(isOffline||data?.token!==token)return null;
 if(compact)return <Link to="/thal" className="ssm-action"><UiIcon name="thal"/>{t('thalModule.open')}</Link>;
 const summary=data.summary;
 const todayDate=new Date(summary.today+'T12:00:00Z').toLocaleDateString(language,{day:'numeric',month:'short',timeZone:'Asia/Kolkata'});
 return <section className="ssm-card !border-saffron/40 !p-3 sm:!p-4" aria-labelledby="home-thal-title">
  <header className="flex items-center justify-between gap-2">
   <div className="flex items-center min-w-0 gap-2"><div className="ssm-tile-icon shrink-0"><UiIcon name="thal"/></div><div className="min-w-0"><h2 id="home-thal-title" className="font-bold text-base sm:text-lg">{t('ui.todayThal')}</h2><p className="text-xs text-text-secondary">{t('ui.mySeva')} · {todayDate}</p></div></div>
   <Link to="/thal" className="ssm-primary shrink-0">{t('ui.showSchedule')}<UiIcon name="chevron" size={16}/></Link>
  </header>
  <div className="mt-3 grid grid-cols-2 gap-2">
   {thalMeals.map(meal=>{const current=actualMeal(summary.current,meal);return <div key={meal} className="min-w-0 rounded-xl bg-cream p-2.5 sm:p-3">
     <p className="text-xs font-semibold text-text-secondary">{t(`thalModule.${meal}` as const)}</p>
     <p className="font-bold break-words leading-snug mt-1">{current?.name??summary.current.planned?.name??t('thalModule.unassigned')}</p>
     {!current&&summary.current.planned&&<p className="text-xs text-text-secondary">{t('thalModule.plannedOnly')}</p>}
    </div>;})}
  </div>
  <p className="mt-3 text-xs font-semibold text-text-secondary">{t('ui.todayHandoff')}</p>
  <div className="mt-1 grid sm:grid-cols-2 gap-1.5">
   {tiffinHandoffs(summary).map(h=><p key={h.meal} className="min-w-0 text-sm leading-snug"><span className="font-semibold">{t(`thalModule.${h.meal}` as const)}: </span><span className="break-words">{h.from?.name??t('thalModule.unassigned')} → {h.to?.name??t('thalModule.unassigned')}</span></p>)}
  </div>
  {summary.current.my_turn&&<p className="mt-2 text-sm font-bold">{t('thalModule.yourTurn')}</p>}
 </section>;
}
export function ThalShortcut({compact=false}:{compact?:boolean}){
 const {session}=useVerifiedSession();return session?<AuthorizedThalLink key={session.user.id} token={session.access_token} compact={compact}/>:null;
}
