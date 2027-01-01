import { useCallback,useEffect,useState } from 'react';
import { Link,useSearchParams } from 'react-router-dom';
import { UiIcon } from '@app/layout/UiIcon';
import { useLanguage } from '@app/providers/LanguageProvider';
import { useOffline } from '@app/providers/OfflineProvider';
import { useVerifiedSession } from '@modules/daily-thal/hooks/useVerifiedSession';
import { ApiError,functionsClient } from '@shared/lib/functionsClient';
import { BalanceCards,FinanceLedger,ReceiptViewer } from '../components/FinanceLedger';
import { FinanceHistoryView,FinanceReports } from '../components/FinanceReports';
import { financeService } from '../services/financeService';
import type { FinanceData,FinanceEntry } from '../types/finance.types';
import { box,btn,primary } from '../components/financeStyles';
type Tab='transactions'|'reports'|'history';
function CashWorkspace({token}:{token:string}) {
 const {t}=useLanguage(); const [params,setParams]=useSearchParams();
 const requested=params.get('section');
 const tab:Tab|null=requested==='transactions'||requested==='reports'||requested==='history'?requested:null;
 const setTab=(v:Tab)=>setParams({section:v});
 const [offset,setOffset]=useState(0);const [retry,setRetry]=useState(0);
 const [result,setResult]=useState<{key:string;data:FinanceData|null}|null>(null);
 const [denied,setDenied]=useState(false);const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');const [notice,setNotice]=useState('');
 const [entryId,setEntryId]=useState<string|undefined>();const [receipt,setReceipt]=useState<FinanceEntry|null>(null);
 const key=JSON.stringify([offset,retry]);
 const current=result?.key===key?result:null;
 const deny=useCallback(()=>{setDenied(true);setResult(null);setReceipt(null);},[]);
 useEffect(()=>{
  if(denied)return;
  let active=true;
  financeService.read(token,null,null,offset).then(data=>{if(active)setResult({key,data});},e=>{
   if(active){if(e instanceof ApiError&&[401,403].includes(e.status))deny();else setResult({key,data:null});}
  });
  return()=>{active=false;};
 },[token,offset,key,deny,denied]);
 useEffect(()=>{
  if(denied)return;let active=true;
  const id=window.setInterval(()=>{
   functionsClient.post<{allowed:boolean}>('finance',{action:'access'},token).then(r=>{if(active&&!r.allowed)deny();},()=>{if(active)deny();});
  },60000);
  return()=>{active=false;window.clearInterval(id);};
 },[token,deny,denied]);
 const write=async(input:Record<string,unknown>)=>{
  if(busy||denied)return false;
  setBusy(true);setError('');setNotice('');
  try{
   await financeService.write(token,input);setNotice(t('finance.saved'));setReceipt(null);setRetry(n=>n+1);return true;
  }catch(e){
   if(e instanceof ApiError&&[401,403].includes(e.status))deny();
   else{
    const code=e instanceof ApiError?e.message:'';
    setError(t(code==='negative_balance'?'finance.negative':code==='before_opening'?'finance.beforeOpening':code==='opening_required'?'finance.openingRequired':code==='opening_exists'?'finance.openingExists':code==='stale_entry'?'finance.stale':code==='reason_required'?'finance.reasonRequired':code==='invalid_receipt'?'finance.invalidReceipt':'finance.saveError'));
   }
   return false;
  }finally{setBusy(false);}
 };
 if(denied)return <div className={box}><p role="alert">{t('finance.denied')}</p><button className={btn+' mt-3'} onClick={()=>{setDenied(false);setRetry(n=>n+1);setNotice('');setError('');}}>{t('common.retry')}</button></div>;
 if(!current)return <p role="status">{t('common.loading')}</p>;
 if(!current.data)return <div className={box}><p role="alert">{t('finance.loadError')}</p><button className={btn+' mt-3'} onClick={()=>setRetry(n=>n+1)}>{t('common.retry')}</button></div>;
 const data=current.data;
 const changeTab=(v:Tab)=>{setTab(v);setReceipt(null);setError('');setNotice('');if(v==='history')setEntryId(undefined);};
 return <>
  {!tab&&<BalanceCards totals={data.all_time}/>}
  {!tab&&<div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
   {(['transactions','reports','history'] as const).map(v=><button key={v} className="ssm-card-interactive min-h-[108px] flex flex-col gap-2 items-start justify-between text-left font-semibold" disabled={busy} onClick={()=>changeTab(v)}><span className="ssm-tile-icon"><UiIcon name={v==='transactions'?'finance':v==='reports'?'library':'calendar'}/></span><span className="flex w-full items-center justify-between gap-1">{t(`finance.${v}` as const)}<UiIcon name="chevron" size={18} className="text-saffron-text shrink-0"/></span></button>)}
  </div>}
  {tab&&<nav aria-label={t('finance.title')} className="flex flex-wrap gap-2">
   {(['transactions','reports','history'] as const).map(v=><button key={v} type="button" aria-pressed={tab===v} disabled={busy} onClick={()=>{if(tab!==v)changeTab(v);}} className={tab===v?primary:btn}>{t(`finance.${v}` as const)}</button>)}
  </nav>}
  <div className="flex items-center justify-between gap-2">{!tab&&<h2 className="font-semibold">{t('ui.chooseModule')}</h2>}<button className={btn+' ml-auto'} disabled={busy} onClick={()=>{setReceipt(null);setError('');setNotice('');setRetry(n=>n+1);}}>{t('admin.refresh')}</button></div>
  {error&&<div className={box+' text-danger'} role="alert">{error}</div>}
  {notice&&<p className={box+' text-success'} role="status">{notice}</p>}
  {tab&&receipt&&<ReceiptViewer key={receipt.entry_id+'-'+receipt.revision} entry={receipt} token={token} onClose={()=>setReceipt(null)}/>}
  {tab==='transactions'&&<FinanceLedger data={data} busy={busy} write={write} offset={offset} setOffset={setOffset} onView={setReceipt} onHistory={id=>{setEntryId(id);setTab('history');setReceipt(null);}}/>}
  {tab==='reports'&&<FinanceReports token={token} today={data.today} onDenied={deny}/>}
  {tab==='history'&&<FinanceHistoryView key={entryId??'all'} token={token} entryId={entryId} onView={setReceipt} onAll={()=>setEntryId(undefined)} onDenied={deny}/>}
 </>;
}
export function MoneyManagerScreen() {
 const {t}=useLanguage();const {session,ready}=useVerifiedSession();const {isOffline}=useOffline();
 return <section className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 py-2">
  <header className="flex flex-wrap items-center justify-between gap-2"><div><h1 className="text-app-xl font-bold">{t('finance.title')}</h1><p className="text-text-secondary text-app-sm">{t('finance.private')}</p></div>
   <div className="flex flex-wrap gap-2"><Link to="/register" className={btn}>{t('admin.account')}</Link></div></header>
  {isOffline?<p role="status">{t('finance.online')}</p>:!ready?<p role="status">{t('common.loading')}</p>:session?<CashWorkspace key={session.access_token} token={session.access_token}/>:<p role="alert">{t('finance.denied')}</p>}
 </section>;
}
