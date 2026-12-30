import type { FinanceCategory,FinanceKind } from '../types/finance.types';
export const financeCategories:Record<FinanceKind,FinanceCategory[]>={
 opening:['opening'],income:['donation','other_income'],expense:['puja','festival','utilities','maintenance','food','supplies','other_expense'],daanpeti:['daanpeti'],
};
export const maxPaise=100000000000;
export function toPaise(value:string):number|null {
 const v=value.trim();
 if(!/^\d{1,10}(\.\d{1,2})?$/.test(v))return null;
 const [whole,fraction='']=v.split('.');
 const n=Number(whole)*100+Number(fraction.padEnd(2,'0'));
 return Number.isSafeInteger(n)&&n<=maxPaise?n:null;
}
export const asRupees=(paise:number)=>(paise/100).toFixed(2);
export const money=(paise:number,language='en')=>new Intl.NumberFormat(language==='en'?'en-IN':language+'-IN',{style:'currency',currency:'INR',minimumFractionDigits:2,maximumFractionDigits:2}).format(paise/100);
export const reportRange=(period:'month'|'year'|'all',selection:string,today:string):{from:string|null;to:string|null}=>{
 if(period==='all')return {from:null,to:null};
 if(period==='year'){const last=selection+'-12-31';return {from:selection+'-01-01',to:last>today?today:last};}
 const [y,m]=selection.split('-').map(Number);
 const last=new Date(Date.UTC(y!,m!,0)).toISOString().slice(0,10);
 return {from:selection+'-01',to:last>today?today:last};
};
