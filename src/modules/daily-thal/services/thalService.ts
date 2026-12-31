import { functionsClient } from '@shared/lib/functionsClient';
import type { ThalData, ThalHistory, ThalSummary } from '../types/thal.types';
function checked<T extends ThalSummary>(data:T):T {
  if(![data.previous,data.current,data.next].every(day=>day&&'morning_replacement' in day&&'evening_replacement' in day&&'planned' in day))
    throw new Error('Thal database update required.');
  return data;
}
export const thalService = {
  summary:(token:string)=>functionsClient.post<ThalSummary>('thal',{action:'summary'},token).then(checked),
  read:(token:string,month?:string)=>functionsClient.post<ThalData>('thal',{action:'read',...(month?{month}: {})},token).then(checked),
  history:(token:string,offset:number)=>functionsClient.post<ThalHistory>('thal',{action:'history',offset},token),
  write:(token:string,input:Record<string,unknown>)=>functionsClient.post<{changed:boolean;family_id?:string}>('thal',input,token),
};
