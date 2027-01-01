import type { ThalDay,ThalMeal,ThalSummary,ThalParty } from '../types/thal.types';
export const familiarName=(party:ThalParty|null|undefined)=>party?.display_name?.trim()||party?.name;
export const thalMeals=['morning','evening'] as const;
export const mealOverride=(day:ThalDay,meal:ThalMeal)=>meal==='morning'?day.morning_replacement:day.evening_replacement;
export const actualMeal=(day:ThalDay,meal:ThalMeal)=>mealOverride(day,meal)??day.assigned;
export const hasReplacement=(day:ThalDay)=>thalMeals.some(meal=>mealOverride(day,meal)?.kind==='replacement');
export const missingMeals=(day:ThalDay)=>thalMeals.filter(meal=>!actualMeal(day,meal));
export function tiffinHandoffs(summary:ThalSummary) {
  return [
    {meal:'morning' as const,from:actualMeal(summary.previous,'evening'),to:actualMeal(summary.current,'morning')},
    {meal:'evening' as const,from:actualMeal(summary.current,'morning'),to:actualMeal(summary.current,'evening')},
  ];
}
export function shiftThalMonth(month:string,offset:number) {
  const [year,m]=month.split('-').map(Number);
  const next=new Date(Date.UTC(year!,m!-1+offset,1)).toISOString().slice(0,10);
  return next<'2000-01-01'||next>'2100-12-01'?month:next;
}
