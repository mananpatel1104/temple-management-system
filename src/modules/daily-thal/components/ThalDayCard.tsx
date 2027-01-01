import { useLanguage } from '@app/providers/LanguageProvider';
import type { ThalDay,ThalMeal } from '../types/thal.types';
import type { TranslationKey } from '@i18n/i18n.config';
import { actualMeal,mealOverride,hasReplacement,thalMeals,familiarName } from '../services/thalSchedule';
export const thalPanel='ssm-card';
export const thalButton='rounded-xl border border-black/15 px-4 py-2.5 text-app-sm font-semibold dark:border-white/15 disabled:opacity-50';
export const thalField='w-full rounded-xl border border-black/15 bg-surface-light px-3 py-3 text-text-primary dark:border-white/15 dark:bg-surface-dark';
export function CallNumber({number}:{number:string}) {
  const {t}=useLanguage();
  if(!/^\+?[0-9]{8,15}$/.test(number))return null;
  return <a href={'tel:'+number} className="inline-flex flex-wrap items-center gap-2 rounded-lg border border-saffron/40 px-3 py-2 text-app-sm font-medium" aria-label={t('thalModule.call')+' '+number}>
    <span aria-hidden="true">☎</span><span>{number}</span>
  </a>;
}
export function MealDetails({day,meal,compact=false}:{day:ThalDay;meal:ThalMeal;compact?:boolean}) {
  const {t}=useLanguage();
  const actual=actualMeal(day,meal);
  const change=mealOverride(day,meal);
  return <div className={'min-w-0 space-y-2 rounded-xl bg-saffron/5 p-3'+(compact?' flex-1':'')}>
    <p className="text-app-sm font-semibold text-saffron-text">{t(`thalModule.${meal}` as const)}</p>
    <h3 className="break-words font-semibold">{familiarName(actual??day.planned)??t('thalModule.unassigned')}</h3>
    {!compact&&(actual??day.planned)?.display_name&&<p className="text-app-sm text-text-secondary">{(actual??day.planned)?.name}</p>}
    {!actual&&day.planned&&<p className="text-app-sm text-text-secondary">{t('thalModule.plannedOnly')}</p>}
    {change&&<p className="text-app-sm">{t(change.kind==='recorded'?'thalModule.recordedActual':'thalModule.replacement')}{day.assigned?' · '+t('thalModule.original')+': '+day.assigned.name:''}</p>}
    {!change&&actual?.contact&&!compact&&<p className="text-app-sm text-text-secondary">{actual.contact}</p>}
    {!compact&&actual?.mobile&&<CallNumber number={actual.mobile}/>}
    {!compact&&actual?.alternate_mobile&&<CallNumber number={actual.alternate_mobile}/>}
  </div>;
}
export function ThalDayCard({day,label,onReplace,recordYesterday=false,busy=false}:{day:ThalDay;label?:TranslationKey;onReplace:()=>void;recordYesterday?:boolean;busy?:boolean}) {
  const {language,t}=useLanguage();
  return <article data-date={label?undefined:day.date} data-quick-date={label?day.date:undefined} className="border-b border-black/10 last:border-b-0 dark:border-white/10">
    <details className="group">
      <summary className="grid cursor-pointer list-none grid-cols-[minmax(3.9rem,0.8fr)_minmax(0,1fr)_minmax(0,1fr)_auto] items-start gap-2 py-3 [&::-webkit-details-marker]:hidden">
        <div className="min-w-0 text-xs"><p className="font-bold">{label?t(label):new Date(day.date+'T12:00:00Z').toLocaleDateString(language,{weekday:'short',timeZone:'Asia/Kolkata'})}</p><p className="text-text-secondary">{new Date(day.date+'T12:00:00Z').toLocaleDateString(language,{day:'numeric',month:'short',timeZone:'Asia/Kolkata'})}</p>{day.my_turn&&<p className="font-semibold text-saffron-text">{t('thalModule.yourTurn')}</p>}</div>
        {thalMeals.map(meal=>{const actual=actualMeal(day,meal);return <div key={meal} className="min-w-0 break-words text-sm leading-snug"><p className="font-semibold">{familiarName(actual??day.planned)??t('thalModule.unassigned')}</p>{mealOverride(day,meal)&&<p className="text-xs text-saffron-text">{t(mealOverride(day,meal)?.kind==='recorded'?'thalModule.recordedActual':'thalModule.replacement')}</p>}{!actual&&day.planned&&<p className="text-xs text-text-secondary">{t('thalModule.plannedOnly')}</p>}</div>;})}
        <span className="text-saffron-text group-open:rotate-180" aria-label={t('refinement.details')}>⌄</span>
      </summary>
      <div className="grid grid-cols-1 gap-2 pb-3 sm:grid-cols-2">{thalMeals.map(meal=><MealDetails key={meal} day={day} meal={meal}/>)}
        {(day.can_replace||recordYesterday)&&<button className={thalButton+' sm:col-span-2'} disabled={busy} onClick={onReplace}>{t(recordYesterday?'thalModule.recordYesterday':hasReplacement(day)?'thalModule.editReplacement':'thalModule.setReplacement')}</button>}
      </div>
    </details>
  </article>;
}
export function ThalColumns(){
 const {t}=useLanguage();return <div className="grid grid-cols-[minmax(3.9rem,0.8fr)_minmax(0,1fr)_minmax(0,1fr)_auto] gap-2 border-b border-black/10 pb-2 text-xs font-semibold text-text-secondary dark:border-white/10"><span>{t('thalModule.calendarDay')}</span><span>{t('thalModule.morning')}</span><span>{t('thalModule.evening')}</span><span aria-hidden="true">&#160;</span></div>;
}
