import { useEffect,useRef,useState } from 'react';
import { useLanguage } from '@app/providers/LanguageProvider';
import { ApiError,functionsClient } from '@shared/lib/functionsClient';
import type { FinanceData,FinanceHistory } from '../types/finance.types';
import { financeService } from '../services/financeService';
import { money,reportRange } from '../services/financeValues';
import { buildPdf,buildXlsx,downloadReport,type ReportCell } from '../services/reportFiles';
import { EntryDetails,type ReceiptView } from './FinanceLedger';
import { box,btn,primary,field } from './financeStyles';

export function FinanceHistoryView({token,entryId,onView,onAll,onDenied}:{token:string;entryId?:string;onView:ReceiptView;onAll:()=>void;onDenied:()=>void}) {
 const {t,language}=useLanguage();const [offset,setOffset]=useState(0);
 const [result,setResult]=useState<{key:string;data:FinanceHistory|null}|null>(null);
 const [retry,setRetry]=useState(0);
 const key=JSON.stringify([entryId,offset,retry]);
 useEffect(()=>{
  let active=true;
  financeService.history(token,offset,entryId).then(data=>{if(active)setResult({key,data});},e=>{
   if(active){if(e instanceof ApiError&&[401,403].includes(e.status))onDenied();else setResult({key,data:null});}
  });
  return()=>{active=false;};
 },[token,entryId,offset,key,onDenied]);
 const current=result?.key===key?result:null;
 return <section className="space-y-4">
  <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold text-app-lg">{t('finance.history')}</h2>{entryId&&<button className={btn} onClick={()=>{setOffset(0);onAll();}}>{t('finance.allHistory')}</button>}</div>
  {!current?<p role="status">{t('common.loading')}</p>:!current.data?<p role="alert">{t('finance.loadError')} <button className={btn} onClick={()=>setRetry(n=>n+1)}>{t('common.retry')}</button></p>:<>
   {!current.data.entries.length&&<p className={box}>{t('finance.emptyHistory')}</p>}
   {current.data.entries.map(change=><article key={change.change_id} className={box+' space-y-3'}>
    <h3 className="font-semibold">#{change.after.entry_no} · {t(`finance.action_${change.action}` as const)}</h3>
    <p className="text-app-sm text-text-secondary">{change.actor_name??change.actor_member_id} · {new Date(change.changed_at).toLocaleString(language,{timeZone:'Asia/Kolkata'})}</p>
    {change.reason&&<p className="text-app-sm whitespace-pre-wrap break-words">{t('finance.reason')}: {change.reason}</p>}
    <div className="grid gap-3 md:grid-cols-2">
      {change.before&&<div className="rounded-xl border border-black/10 dark:border-white/10 p-3 space-y-2"><p className="text-app-sm text-text-secondary">{t('finance.before')}</p><EntryDetails compact entry={change.before}/>{change.before.has_receipt&&<button className={btn} onClick={()=>onView(change.before!)}>{t('finance.viewReceipt')}</button>}</div>}
      <div className="rounded-xl border border-saffron/30 p-3 space-y-2"><p className="text-app-sm text-text-secondary">{t('finance.after')}</p><EntryDetails compact entry={change.after}/>{change.after.has_receipt&&<button className={btn} onClick={()=>onView(change.after)}>{t('finance.viewReceipt')}</button>}</div>
    </div>
   </article>)}
   {current.data.total>50&&<div className="flex items-center justify-between"><button className={btn} disabled={!offset} onClick={()=>setOffset(n=>Math.max(0,n-50))}>{t('admin.previous')}</button><span>{offset+1}–{Math.min(offset+50,current.data.total)}</span><button className={btn} disabled={offset+50>=current.data.total} onClick={()=>setOffset(n=>n+50)}>{t('admin.next')}</button></div>}
  </>}
 </section>;
}
export function FinanceReports({token,today,onDenied}:{token:string;today:string;onDenied:()=>void}) {
 const {t,language}=useLanguage();
 const [period,setPeriod]=useState<'month'|'year'|'all'>('month');
 const [month,setMonth]=useState(today.slice(0,7));const [year,setYear]=useState(today.slice(0,4));
 const [data,setData]=useState<FinanceData|null>(null);const [busy,setBusy]=useState(false);const [error,setError]=useState('');
 const live=useRef(false);
 useEffect(()=>{live.current=true;return()=>{live.current=false;};},[]);
 const range=()=>{
  if(period==='month'&&(!/^\d{4}-\d{2}$/.test(month)||month<'1900-01'||month>today.slice(0,7)))throw Error('invalid_range');
  if(period==='year'&&(!/^\d{4}$/.test(year)||year<'1900'||year>today.slice(0,4)))throw Error('invalid_range');
  return reportRange(period,period==='month'?month:year,today);
 };
 const errorMessage=(e:unknown)=>{
  if(!live.current)return;
  if(e instanceof ApiError&&[401,403].includes(e.status)){onDenied();return;}
  const message=e instanceof Error?e.message:'';
  setError(t(message==='report_limit'?'finance.reportLimit':message==='pdf_limit'?'finance.pdfLimit':message==='invalid_range'?'finance.invalidRange':'finance.loadError'));
 };
 const load=async()=>{setBusy(true);setError('');setData(null);
  try{const r=range(),report=await financeService.report(token,r.from,r.to);if(live.current)setData(report);}catch(e){errorMessage(e);}finally{if(live.current)setBusy(false);}
 };
 const exportFile=async(format:'xlsx'|'pdf')=>{
  if(!data||!window.confirm(t('finance.exportWarning')))return;
  setBusy(true);setError('');
  try{
   // A new server-authorized consistent snapshot for every download.
   const report=await financeService.report(token,data.from,data.to);
   if(!live.current)return;
   setData(report);
   if(format==='pdf'&&report.entries.length>500)throw Error('pdf_limit');
   const totals=report.totals,periodLabel=(report.from??t('finance.allTime'))+' – '+(report.to??report.today);
   const summary:[string,number][]=[[t('finance.beforeBalance'),totals.before_balance],[t('finance.periodOpening'),totals.period_opening],[t('finance.totalIncome'),totals.income],[t('finance.daanpeti'),totals.daanpeti],[t('finance.totalExpenses'),totals.expenses],[t('finance.closingBalance'),totals.closing_balance]];
   const title=t('finance.title')+' · '+t('finance.cashReport');
   let bytes:Uint8Array;
   if(format==='xlsx'){
    const rows:ReportCell[][]=[[title],[periodLabel],...summary.map(([label,value])=>[label,value/100]),[],
     [t('finance.entryNumber'),t('finance.date'),t('finance.kind'),t('finance.category'),t('finance.amount'),t('finance.donor'),t('finance.people'),t('finance.notes'),t('finance.recordedBy'),t('finance.receiptPhoto')],
     ...report.entries.map(e=>[e.entry_no,e.entry_date,t(`finance.${e.kind}` as const),t(`finance.cat_${e.category}` as const),(e.kind==='expense'?-e.amount_paise:e.amount_paise)/100,e.donor_name??'',e.people_present??'',e.notes??'',e.updated_by,e.has_receipt?t('finance.yes'):t('finance.no')])];
    bytes=buildXlsx(rows);
   }else{
    bytes=await buildPdf({title,period:periodLabel,summary:summary.map(([label,value])=>label+': '+money(value,language)),
     rows:report.entries.map(e=>({heading:'#'+e.entry_no+' · '+e.entry_date+' · '+t(`finance.cat_${e.category}` as const)+' · '+(e.kind==='expense'?'−':'+')+money(e.amount_paise,language),
      details:[e.donor_name?t('finance.donor')+': '+e.donor_name:'',e.people_present?t('finance.people')+': '+e.people_present:'',e.notes??'',t('finance.recordedBy')+': '+e.updated_by]})),pageLabel:t('finance.page')});
   }
   if(!live.current||!navigator.onLine)return;
   // Recheck access after potentially expensive PDF rendering.
   const allowed=await functionsClient.post<{allowed:boolean}>('finance',{action:'access'},token);
   if(!live.current||!navigator.onLine||!allowed.allowed)return;
   const filename='Heranj_Cash_'+(report.from??'All')+'_'+(report.to??report.today)+'.'+format;
   downloadReport(bytes,filename,format==='pdf'?'application/pdf':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  }catch(e){errorMessage(e);}finally{if(live.current)setBusy(false);}
 };
 return <section className="space-y-4">
  <h2 className="font-bold text-app-lg">{t('finance.reports')}</h2>
  <div className={box+' space-y-3'}>
   <div className="flex flex-wrap gap-2">{(['month','year','all'] as const).map(p=><button key={p} className={btn+(p===period?' border-saffron/50 bg-saffron/10':'')} aria-pressed={p===period} disabled={busy} onClick={()=>{setPeriod(p);setData(null);}}>{t(`finance.period_${p}` as const)}</button>)}</div>
   {period==='month'&&<label className="block text-app-sm">{t('finance.period_month')}<input className={field} type="month" min="1900-01" max={today.slice(0,7)} value={month} disabled={busy} onChange={e=>{setMonth(e.target.value);setData(null);}}/></label>}
   {period==='year'&&<label className="block text-app-sm">{t('finance.period_year')}<input className={field} inputMode="numeric" type="number" min="1900" max={Number(today.slice(0,4))} value={year} disabled={busy} onChange={e=>{setYear(e.target.value);setData(null);}}/></label>}
   <button className={primary} disabled={busy} onClick={()=>void load()}>{t('finance.generate')}</button>
  </div>
  {busy&&<p role="status">{t('common.loading')}</p>}{error&&<p className="text-danger" role="alert">{error}</p>}
  {data&&<>
   <div className={box+' space-y-3'}><p className="text-app-sm text-text-secondary">{data.from??t('finance.allTime')} — {data.to??data.today}</p>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
     {([['beforeBalance','before_balance'],['periodOpening','period_opening'],['totalIncome','income'],['daanpeti','daanpeti'],['totalExpenses','expenses'],['closingBalance','closing_balance']] as const).map(([label,key])=><div className="rounded-xl bg-saffron/5 p-3" key={key}><p className="text-app-sm text-text-secondary">{t(`finance.${label}` as const)}</p><p className="font-bold tabular-nums break-words">{money(data.totals[key],language)}</p></div>)}
    </div>
    <div className="flex gap-2 flex-wrap"><button className={primary} disabled={busy} onClick={()=>void exportFile('pdf')}>{t('finance.downloadPdf')}</button><button className={primary} disabled={busy} onClick={()=>void exportFile('xlsx')}>{t('finance.downloadExcel')}</button></div>
    <p className="text-app-sm text-text-secondary">{t('finance.exportHelp')}</p>
   </div>
   <p className="text-text-secondary text-app-sm">{t('finance.reportCount')}: {data.total} · {t('finance.previewCount')}: {Math.min(20,data.entries.length)}</p>
   {data.entries.slice(0,20).map(e=><article className={box} key={e.entry_id}><EntryDetails entry={e} compact/></article>)}
  </>}
 </section>;
}
