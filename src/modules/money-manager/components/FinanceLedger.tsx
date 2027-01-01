import { useEffect,useState,type FormEvent } from 'react';
import { useLanguage } from '@app/providers/LanguageProvider';
import { optimizeGalleryImage } from '@modules/gallery/utils/imageOptimizer';
import type { FinanceData,FinanceEntry,FinanceKind,FinanceCategory,FinanceTotals } from '../types/finance.types';
import { financeCategories,money,asRupees,toPaise } from '../services/financeValues';
import { financeService } from '../services/financeService';
import { formatTempleDate } from '@shared/utils/formatDate';
import { box,btn,primary,field } from './financeStyles';
type Write=(input:Record<string,unknown>)=>Promise<boolean>;
export type ReceiptView=(entry:FinanceEntry)=>void;
export function BalanceCards({totals}:{totals:FinanceTotals}) {
 const {t,language}=useLanguage();
 return <section className="grid gap-3 sm:grid-cols-3">
  <div className="rounded-2xl bg-[#215e47] p-5 text-white">
   <p className="text-app-sm opacity-90">{t('finance.currentBalance')}</p>
   <p className="mt-2 break-words text-2xl font-bold tabular-nums">{money(totals.closing_balance,language)}</p>
   <p className="mt-2 text-app-sm opacity-90">{t('finance.openingBalance')}: {money(totals.opening_amount,language)}</p>
  </div>
  <div className={box}><p className="text-app-sm text-text-secondary">{t('finance.totalIncome')}</p><p className="mt-2 break-words text-2xl font-bold text-success tabular-nums">{money(totals.income,language)}</p><p className="mt-2 text-app-sm text-text-secondary">{t('finance.daanpeti')}: {money(totals.daanpeti,language)}</p></div>
  <div className={box}><p className="text-app-sm text-text-secondary">{t('finance.totalExpenses')}</p><p className="mt-2 break-words text-2xl font-bold text-danger tabular-nums">{money(totals.expenses,language)}</p></div>
 </section>;
}
export function EntryForm({entry,kind:initialKind,today,openingDate,busy,write,onClose}:{entry:FinanceEntry|null;kind:FinanceKind;today:string;openingDate:string|null;busy:boolean;write:Write;onClose:()=>void}) {
 const {t}=useLanguage();
 const [id]=useState(()=>entry?.entry_id??crypto.randomUUID());
 const [kind,setKind]=useState<FinanceKind>(initialKind);
 const [category,setCategory]=useState<FinanceCategory>(entry?.category??financeCategories[initialKind][0]!);
 const [date,setDate]=useState(entry?.entry_date??today);
 const [amount,setAmount]=useState(entry?asRupees(entry.amount_paise):'');
 const [donor,setDonor]=useState(entry?.donor_name??'');
 const [people,setPeople]=useState(entry?.people_present??'');
 const [notes,setNotes]=useState(entry?.notes??'');
 const [reason,setReason]=useState('');
 const [invalid,setInvalid]=useState(false);
 const submit=async(e:FormEvent)=>{
  e.preventDefault();const paise=toPaise(amount);
  if(paise===null||(kind!=='opening'&&paise===0)){setInvalid(true);return;}
  setInvalid(false);
  if(await write({action:entry?'correct':'create',entryId:id,revision:entry?.revision,kind,category,date,amountPaise:paise,donor:kind==='income'?donor:null,people:kind==='daanpeti'?people:null,notes,reason:entry?reason:undefined}))onClose();
 };
 return <form data-protect-draft className={box+' space-y-4'} onSubmit={e=>void submit(e)} aria-label={t(entry?'finance.correct':'finance.newEntry')}>
  <h2 className="font-bold text-app-lg">{t(entry?'finance.correct':`finance.${kind}` as const)}</h2>
  {kind==='opening'&&<p className="text-app-sm text-text-secondary">{t('finance.openingHelp')}</p>}
  {!!entry&&entry.kind!=='opening'&&<label className="block text-app-sm font-medium">{t('finance.kind')}<select className={field} value={kind} onChange={e=>{const k=e.target.value as FinanceKind;setKind(k);setCategory(financeCategories[k][0]!);}}>
   {(['income','expense','daanpeti'] as const).map(k=><option key={k} value={k}>{t(`finance.${k}` as const)}</option>)}
  </select></label>}
  <div className="grid gap-3 sm:grid-cols-2">
   <label className="block text-app-sm font-medium">{t('finance.date')}<input className={field} type="date" required min={kind==='opening'?'1900-01-01':openingDate??'1900-01-01'} max={today} value={date} onChange={e=>setDate(e.target.value)}/></label>
   <label className="block text-app-sm font-medium">{t('finance.amount')}<input className={field} required type="text" inputMode="decimal" maxLength={14} placeholder="0.00" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
  </div>
  {invalid&&<p className="text-danger text-app-sm" role="alert">{t('finance.invalidAmount')}</p>}
  {(kind==='income'||kind==='expense')&&<label className="block text-app-sm font-medium">{t('finance.category')}<select className={field} value={category} onChange={e=>setCategory(e.target.value as FinanceCategory)}>{financeCategories[kind].map(c=><option key={c} value={c}>{t(`finance.cat_${c}` as const)}</option>)}</select></label>}
  {kind==='income'&&<label className="block text-app-sm font-medium">{t('finance.donor')}<input className={field} maxLength={100} value={donor} onChange={e=>setDonor(e.target.value)}/></label>}
  {kind==='daanpeti'&&<label className="block text-app-sm font-medium">{t('finance.people')}<textarea className={field} required maxLength={500} rows={2} value={people} onChange={e=>setPeople(e.target.value)}/></label>}
  <label className="block text-app-sm font-medium">{t(kind==='expense'?'finance.expenseDescription':'finance.notes')}<textarea className={field} required={kind==='expense'} maxLength={1000} rows={3} value={notes} onChange={e=>setNotes(e.target.value)}/></label>
  {entry&&<label className="block text-app-sm font-medium">{t('finance.reason')}<input className={field} required maxLength={300} value={reason} onChange={e=>setReason(e.target.value)}/></label>}
  <div className="flex flex-wrap gap-2"><button className={primary} disabled={busy}>{t('common.save')}</button><button type="button" className={btn} disabled={busy} onClick={onClose}>{t('common.cancel')}</button></div>
 </form>;
}
function VoidForm({entry,busy,write,onClose}:{entry:FinanceEntry;busy:boolean;write:Write;onClose:()=>void}) {
 const {t}=useLanguage();const [reason,setReason]=useState('');
 return <form data-protect-draft className={box+' space-y-3'} onSubmit={async e=>{e.preventDefault();if(window.confirm(t('finance.confirmVoid'))&&await write({action:'void',entryId:entry.entry_id,revision:entry.revision,reason}))onClose();}}>
  <h2 className="font-bold">{t('finance.void')} #{entry.entry_no}</h2><p className="text-app-sm text-text-secondary">{t('finance.voidHelp')}</p>
  <label className="block text-app-sm">{t('finance.reason')}<input className={field} maxLength={300} required value={reason} onChange={e=>setReason(e.target.value)}/></label>
  <div className="flex gap-2"><button className={btn+' text-danger'} disabled={busy}>{t('finance.void')}</button><button className={btn} type="button" onClick={onClose}>{t('common.cancel')}</button></div>
 </form>;
}
async function prepareImage(file:File) {
 if(!['image/jpeg','image/png'].includes(file.type)||file.size>12*1024*1024||file.size===0)throw Error('invalid_receipt');
 const compressed=await optimizeGalleryImage(file);
 if(!['image/jpeg','image/png'].includes(compressed.type)||compressed.size>3*1024*1024||compressed.size===0)throw Error('invalid_receipt');
 const bytes=new Uint8Array(await compressed.arrayBuffer());
 let raw='';for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return {image:btoa(raw),mime:compressed.type};
}
function ReceiptForm({entry,busy,write,onClose}:{entry:FinanceEntry;busy:boolean;write:Write;onClose:()=>void}) {
 const {t}=useLanguage();const [file,setFile]=useState<File|null>(null);const [processing,setProcessing]=useState(false);const [error,setError]=useState(false);
 return <form data-protect-draft className={box+' space-y-3'} onSubmit={async e=>{
  e.preventDefault();if(!file||processing)return;setProcessing(true);setError(false);
  try{const data=await prepareImage(file);if(await write({action:'receipt_upload',entryId:entry.entry_id,revision:entry.revision,...data}))onClose();}catch{setError(true);}finally{setProcessing(false);}
 }}>
  <h2 className="font-bold">{t('finance.attachReceipt')} #{entry.entry_no}</h2>
  <p className="text-app-sm text-text-secondary">{t('finance.receiptHelp')}</p>
  <label className="block text-app-sm">{t('finance.receiptPhoto')}<input className={field} type="file" accept="image/jpeg,image/png" onChange={e=>setFile(e.target.files?.[0]??null)} required disabled={processing||busy}/></label>
  {error&&<p className="text-danger" role="alert">{t('finance.invalidReceipt')}</p>}
  <div className="flex gap-2"><button className={primary} disabled={busy||processing||!file}>{t('common.save')}</button><button type="button" className={btn} disabled={busy||processing} onClick={onClose}>{t('common.cancel')}</button></div>
 </form>;
}
export function ReceiptViewer({entry,token,onClose}:{entry:FinanceEntry;token:string;onClose:()=>void}) {
 const {t}=useLanguage();const [result,setResult]=useState<{url:string|null}|null>(null);
 useEffect(()=>{
  let active=true;let objectUrl:string|null=null;
  setResult(null);
  financeService.receipt(token,entry.entry_id,entry.revision).then(({image,mime})=>{
   if(!active)return;
   if(!['image/jpeg','image/png'].includes(mime))throw Error('Invalid receipt');
   const bytes=Uint8Array.from(atob(image),c=>c.charCodeAt(0));
   objectUrl=URL.createObjectURL(new Blob([bytes],{type:mime}));setResult({url:objectUrl});
  }).catch(()=>{if(active)setResult({url:null});});
  return()=>{active=false;if(objectUrl)URL.revokeObjectURL(objectUrl);};
 },[token,entry.entry_id,entry.revision]);
 return <section className={box+' space-y-3'}><div className="flex flex-wrap justify-between gap-2"><h2 className="font-bold">{t('finance.receiptPhoto')} #{entry.entry_no} · v{entry.revision}</h2><button className={btn} onClick={onClose}>{t('common.cancel')}</button></div>
  {!result?<p role="status">{t('common.loading')}</p>:result.url?<img className="max-h-[70vh] max-w-full rounded-xl object-contain" src={result.url} alt={t('finance.receiptPhoto')}/>:<p role="alert">{t('finance.loadError')}</p>}
 </section>;
}
export function EntryDetails({entry,compact=false}:{entry:FinanceEntry;compact?:boolean}) {
 const {t,language}=useLanguage();
 return <div className="min-w-0 space-y-1">
  <div className="flex flex-wrap justify-between gap-2"><p className="break-words font-semibold">#{entry.entry_no} · {t(`finance.cat_${entry.category}` as const)} {entry.voided&&<span className="text-danger">· {t('finance.voided')}</span>}</p><p className={'tabular-nums break-words font-bold '+(entry.kind==='expense'?'text-danger':'text-success')}>{entry.kind==='expense'?'−':'+'}{money(entry.amount_paise,language)}</p></div>
  <p className="text-app-sm text-text-secondary">{formatTempleDate(entry.entry_date,language)} · {t(`finance.${entry.kind}` as const)} · v{entry.revision}</p>
  {entry.donor_name&&<p className="break-words text-app-sm">{t('finance.donor')}: {entry.donor_name}</p>}
  {entry.people_present&&<p className="whitespace-pre-wrap break-words text-app-sm">{t('finance.people')}: {entry.people_present}</p>}
  {entry.notes&&<p className="whitespace-pre-wrap break-words text-app-sm">{entry.notes}</p>}
  {!compact&&<p className="text-app-sm text-text-secondary">{t('finance.recordedBy')}: {entry.updated_by_name??entry.updated_by} · {new Date(entry.updated_at).toLocaleString(language,{timeZone:'Asia/Kolkata'})}</p>}
 </div>;
}
export function FinanceLedger({data,busy,write,offset,setOffset,onView,onHistory}:{data:FinanceData;busy:boolean;write:Write;offset:number;setOffset:(n:number)=>void;onView:ReceiptView;onHistory:(id:string)=>void}) {
 const {t}=useLanguage();
 const [form,setForm]=useState<{kind:FinanceKind;entry:FinanceEntry|null}|null>(null);
 const [voidEntry,setVoidEntry]=useState<FinanceEntry|null>(null);
 const [receipt,setReceipt]=useState<FinanceEntry|null>(null);
 const close=()=>{setForm(null);setVoidEntry(null);setReceipt(null);};
 const open=(kind:FinanceKind,entry:FinanceEntry|null)=>{close();setForm({kind,entry});};
 const ready=data.all_time.initialized;
 return <section className="space-y-4">
  <div className="flex flex-wrap gap-2">
   {!ready?<button className={primary} onClick={()=>open('opening',null)} disabled={busy}>{t('finance.setOpening')}</button>:
    <>{(['income','expense','daanpeti'] as const).map(kind=><button key={kind} className={primary} disabled={busy} onClick={()=>open(kind,null)}>{t(`finance.add_${kind}` as const)}</button>)}</>}
  </div>
  {!ready&&<p className="text-app-sm text-text-secondary">{t('finance.openingRequired')}</p>}
  {form&&<EntryForm key={form.entry?.entry_id??form.kind} entry={form.entry} kind={form.kind} today={data.today} openingDate={data.all_time.opening_date} busy={busy} write={write} onClose={close}/>}
  {voidEntry&&<VoidForm entry={voidEntry} key={voidEntry.entry_id} busy={busy} write={write} onClose={close}/>}
  {receipt&&<ReceiptForm entry={receipt} key={receipt.entry_id} busy={busy} write={write} onClose={close}/>}
  <h2 className="font-bold text-app-lg">{t('finance.transactions')}</h2>
  {!data.entries.length&&<p className={box}>{t('finance.empty')}</p>}
  <div className="grid gap-3 lg:grid-cols-2">
   {data.entries.map(entry=><article key={entry.entry_id} className={box+' space-y-3 '+(entry.voided?'opacity-75':'')}>
    <EntryDetails entry={entry}/>
    <div className="flex flex-wrap gap-2">
     {!entry.voided&&<><button className={btn} disabled={busy} onClick={()=>open(entry.kind,entry)}>{t('finance.correct')}</button>
      {entry.kind!=='opening'&&<button className={btn} disabled={busy} onClick={()=>{close();setVoidEntry(entry);}}>{t('finance.void')}</button>}
      <button className={btn} disabled={busy} onClick={()=>{close();setReceipt(entry);}}>{t(entry.has_receipt?'finance.replaceReceipt':'finance.attachReceipt')}</button></>}
     {entry.has_receipt&&<button className={btn} onClick={()=>onView(entry)}>{t('finance.viewReceipt')}</button>}
     <button className={btn} onClick={()=>onHistory(entry.entry_id)}>{t('finance.history')}</button>
    </div>
   </article>)}
  </div>
  {data.total>50&&<div className="flex justify-between items-center"><button className={btn} disabled={!offset||busy} onClick={()=>setOffset(Math.max(0,offset-50))}>{t('admin.previous')}</button><span>{offset+1}–{Math.min(offset+50,data.total)}</span><button className={btn} disabled={offset+50>=data.total||busy} onClick={()=>setOffset(offset+50)}>{t('admin.next')}</button></div>}
 </section>;
}
