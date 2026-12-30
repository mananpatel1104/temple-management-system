import { useEffect,useState } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '@app/providers/LanguageProvider';
import { useOffline } from '@app/providers/OfflineProvider';
import { useVerifiedSession } from '../hooks/useVerifiedSession';
import { thalService } from '../services/thalService';
import { actualMeal,thalMeals } from '../services/thalSchedule';
import type { ThalSummary } from '../types/thal.types';

function AuthorizedThalLink({token,compact}:{token:string;compact:boolean}) {
  const {t}=useLanguage();
  const {isOffline}=useOffline();
  const [data,setData]=useState<{token:string;summary:ThalSummary}|null>(null);
  useEffect(()=>{
    let active=true;setData(null);
    if(!isOffline)thalService.summary(token).then(summary=>{if(active)setData({token,summary});},()=>{if(active)setData(null);});
    return()=>{active=false;};
  },[token,isOffline]);
  if(isOffline||data?.token!==token)return null;
  if(compact)return <Link to="/thal" className="block rounded-xl border border-saffron/50 px-4 py-3 text-center font-semibold">{t('thalModule.open')}</Link>;
  const summary=data.summary;
  return <section className="rounded-3xl border border-saffron/30 bg-surface-light p-5 dark:bg-surface-dark">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-bold text-app-lg">{t('thalModule.title')}</h2>
      <Link to="/thal" className="rounded-xl border border-saffron/50 px-3 py-2 font-semibold text-app-sm">{t('thalModule.open')}</Link>
    </div>
    <div className="mt-4 grid gap-3 sm:grid-cols-3">
      {[['thalModule.yesterday',summary.previous],['thalModule.today',summary.current],['thalModule.tomorrow',summary.next]].map(([label,day])=>{
        const d=day as ThalSummary['current'];
        return <div key={d.date} className="rounded-xl border border-black/10 p-3 dark:border-white/10">
          <p className="text-app-sm text-text-secondary">{t(label as 'thalModule.today'|'thalModule.tomorrow'|'thalModule.yesterday')}</p>
          {thalMeals.map(meal=><div key={meal} className="mt-1"><p className="text-app-sm text-text-secondary">{t(`thalModule.${meal}` as const)}</p><p className="break-words font-semibold">{actualMeal(d,meal)?.name??d.planned?.name??t('thalModule.unassigned')}</p>{!actualMeal(d,meal)&&d.planned&&<p className="text-app-sm text-text-secondary">{t('thalModule.plannedOnly')}</p>}</div>)}
          {d.my_turn&&d.date>=summary.today&&<p className="text-app-sm text-saffron">{t('thalModule.yourTurn')}</p>}
        </div>;
      })}
    </div>
  </section>;
}
export function ThalShortcut({compact=false}:{compact?:boolean}) {
  const {session}=useVerifiedSession();
  return session?<AuthorizedThalLink key={session.user.id} token={session.access_token} compact={compact}/>:null;
}
