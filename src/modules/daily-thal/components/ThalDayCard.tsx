import { useLanguage } from '@app/providers/LanguageProvider';
import type { ThalDay,ThalMeal } from '../types/thal.types';
import type { TranslationKey } from '@i18n/i18n.config';
import { actualMeal,mealOverride,hasReplacement,thalMeals } from '../services/thalSchedule';
export const thalPanel='rounded-2xl border border-black/10 bg-surface-light p-4 dark:border-white/10 dark:bg-surface-dark';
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
    <p className="text-app-sm font-semibold text-saffron">{t(`thalModule.${meal}` as const)}</p>
    <h3 className="break-words font-semibold">{actual?.name??day.planned?.name??t('thalModule.unassigned')}</h3>
    {!actual&&day.planned&&<p className="text-app-sm text-text-secondary">{t('thalModule.plannedOnly')}</p>}
    {change&&<p className="text-app-sm">{t(change.kind==='recorded'?'thalModule.recordedActual':'thalModule.replacement')}{day.assigned?' · '+t('thalModule.original')+': '+day.assigned.name:''}</p>}
    {!change&&actual?.contact&&!compact&&<p className="text-app-sm text-text-secondary">{actual.contact}</p>}
    {actual?.mobile&&<CallNumber number={actual.mobile}/>}
    {!compact&&actual?.alternate_mobile&&<CallNumber number={actual.alternate_mobile}/>}
  </div>;
}
export function ThalDayCard({day,label,onReplace,recordYesterday=false}:{day:ThalDay;label:TranslationKey;onReplace:()=>void;recordYesterday?:boolean}) {
  const {language,t}=useLanguage();
  return <article className={thalPanel+' flex min-w-0 flex-col gap-3'}>
    <div><p className="font-semibold text-saffron">{t(label)}</p>
      <p className="text-app-sm text-text-secondary">{new Date(day.date+'T12:00:00Z').toLocaleDateString(language,{day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Kolkata'})}</p></div>
    {thalMeals.map(meal=><MealDetails key={meal} day={day} meal={meal}/>)}
    {day.my_turn&&day.can_replace&&<p className="text-app-sm font-semibold">{t('thalModule.yourTurn')}</p>}
    {(day.can_replace||recordYesterday)&&<button className={thalButton+' mt-auto'} onClick={onReplace}>{t(recordYesterday?'thalModule.recordYesterday':hasReplacement(day)?'thalModule.editReplacement':'thalModule.setReplacement')}</button>}
  </article>;
}
