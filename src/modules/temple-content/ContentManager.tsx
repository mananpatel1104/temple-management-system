import {functionsClient} from '@shared/lib/functionsClient';
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {Link,useNavigate,useSearchParams} from 'react-router-dom';
import {UiIcon} from '@app/layout/UiIcon';
import {useLanguage} from '@app/providers/LanguageProvider';
import {useOffline} from '@app/providers/OfflineProvider';
import {useVerifiedSession} from '@modules/daily-thal/hooks/useVerifiedSession';
import type {TranslationKey} from '@i18n/i18n.config';
import {contentApi,publishContent} from './contentService';
import {canManage,categories,indiaToday,kinds,validRecordDate,type Access,type Kind,type ContentRecord,type ContentList,type ContentHistory,type RecordDetails} from './contentModel';
import {button,panel,field,primary} from './contentUi';
const k=(name:string)=>('content.'+name) as TranslationKey;
const dateKinds:Kind[]=['album','photo','video','darshan','festival','event','panchang','calendar_doc','ladies','yuva','yuva_recording'];
const assetKinds:Kind[]=['photo','video','darshan','calendar_doc','library'];
const schema:Record<Kind,(keyof RecordDetails)[]>={album:['category','body'],photo:['body','download'],video:['body'],darshan:['body','download'],festival:['source','significance','history','schedule','body','albumId'],event:['location','time','schedule','body','albumId'],panchang:['source','tithi','paksha','maas','sunrise','sunset'],calendar_doc:['source','category','body'],library:['category','language','chapter','source','body','url'],ladies:['location','time','weekly','exceptions','body'],yuva:['time','weekly','exceptions','url','body'],yuva_recording:['url','body'],announcement:['body'],temple_info:['source','body'],live_darshan:['url','body']};
const requiredFields=['source','tithi','paksha','maas','time','location','category','language'];
function Editor({kind,record,token,albums,onDone,onClose,initialDate}:{kind:Kind;record:ContentRecord|null;token:string;albums:ContentRecord[];onDone:(date:string)=>void;onClose:()=>void;initialDate?:string}){
 const {t}=useLanguage();const [title,setTitle]=useState(record?.title??'');const [date,setDate]=useState(record?.content_date??initialDate??indiaToday());const [details,setDetails]=useState<RecordDetails>(record?.details??(kind==='library'?{category:'granths',language:'original'}:{}));const [exceptions,setExceptions]=useState(record?.details.exceptions?.join(', ')??'');const [parent,setParent]=useState(record?.parent_id??'');const [file,setFile]=useState<File>();const [busy,setBusy]=useState(false);const [error,setError]=useState('');
 const fileInput=useRef<HTMLInputElement>(null);const [preview,setPreview]=useState<string|null>(null);
 useEffect(()=>{if(!file||!file.type.startsWith('image/')){setPreview(null);return;}const url=URL.createObjectURL(file);setPreview(url);return()=>URL.revokeObjectURL(url);},[file]);
 const set=(name:keyof RecordDetails,value:string|boolean)=>setDetails(d=>({...d,[name]:value}));
 const submit=async(e:FormEvent)=>{e.preventDefault();const form=e.currentTarget as HTMLFormElement;setBusy(true);setError('');
  try{const d={...details};if(schema[kind].includes('exceptions'))d.exceptions=exceptions.split(',').map(s=>s.trim()).filter(Boolean);
   const input={kind,title,date:dateKinds.includes(kind)?date:null,details:d,parentId:parent||null};
   if(record)await contentApi.write(token,{...input,action:'edit',id:record.id,revision:record.revision});
   else await publishContent(token,input,file);
   form.removeAttribute('data-unsaved');onDone(date);
  }catch(e){setError(e instanceof Error?e.message:'request_unavailable');}finally{setBusy(false);}
 };
 const textField=(name:keyof RecordDetails)=>{
  const value=String(details[name]??'');
  if(['weekly','download'].includes(name))return <label key={name} className="flex items-center gap-2"><input type="checkbox" checked={!!details[name]} onChange={e=>set(name,e.target.checked)}/>{t(k(name))}</label>;
  if(name==='exceptions')return <label key={name} className="block">{t(k(name))}<input className={field} value={exceptions} onChange={e=>setExceptions(e.target.value)} placeholder="2027-01-02, 2027-01-09"/></label>;
  if(name==='albumId')return <label key={name} className="block">{t(k('relatedAlbum'))}<select className={field} value={value} onChange={e=>set(name,e.target.value)}><option value="">—</option>{albums.map(a=><option key={a.id} value={a.id}>{a.title}</option>)}</select></label>;
  if(name==='category'&&kind==='library')return <label key={name} className="block">{t(k(name))}<select className={field} required value={value} onChange={e=>set(name,e.target.value)}>{categories.map(c=><option key={c} value={c}>{t(k('cat_'+c))}</option>)}</select></label>;
  if(name==='language')return <label key={name} className="block">{t(k(name))}<select className={field} required value={value} onChange={e=>set(name,e.target.value)}>{[['original','Original'],['gu','ગુજરાતી'],['hi','हिन्दी'],['en','English']].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>;
  if(['body','significance','history','schedule'].includes(name))return <label key={name} className="block">{t(k(name))}<textarea className={field} value={value} onChange={e=>set(name,e.target.value)} maxLength={name==='body'?30000:name==='history'?10000:name==='significance'?2000:1000} rows={name==='body'?5:3}/></label>;
  return <label key={name} className="block">{t(k(name))}<input className={field} type={['time','sunrise','sunset'].includes(name)?'time':name==='url'?'url':'text'} value={value} required={requiredFields.includes(name)&&(name!=='source'||['festival','panchang','calendar_doc','library'].includes(kind))||name==='url'&&['yuva','yuva_recording'].includes(kind)} onChange={e=>set(name,e.target.value)}/></label>;
 };
 return <form data-protect-draft onSubmit={submit} className={panel+' space-y-4'}>
 <h2 className="font-bold text-app-lg">{t(k(record?'edit':'add'))} · {t(k(kind))}</h2>
 <label className="block">{t(k('title'))}<input className={field} value={title} onChange={e=>setTitle(e.target.value)} required maxLength={150}/></label>
 {dateKinds.includes(kind)&&<label className="block">{t(k('date'))}<input className={field} type="date" required value={date} onChange={e=>setDate(e.target.value)} min={initialDate?"2000-01-01":"1900-01-01"} max={initialDate?"2099-12-31":"2200-12-31"}/></label>}
 {!record&&['photo','video'].includes(kind)&&<label className="block">{t(k('album'))}<select className={field} required value={parent} onChange={e=>setParent(e.target.value)}><option value="">—</option>{albums.map(a=><option key={a.id} value={a.id}>{a.title}</option>)}</select></label>}
 {schema[kind].map(textField)}
 {!record&&assetKinds.includes(kind)&&<label className="block">{t(k('file'))}<input ref={fileInput} className={field} type="file" accept={kind==='photo'||kind==='darshan'?'image/jpeg,image/png':kind==='video'?'video/mp4,video/webm':kind==='calendar_doc'?'application/pdf':'application/pdf,audio/mpeg,audio/mp4,audio/ogg,image/jpeg,image/png'} required={kind!=='library'} onChange={e=>setFile(e.target.files?.[0])}/><span className="text-app-sm text-text-secondary">{t(k(kind==='video'?'videoLimit':'fileLimit'))}</span></label>}
 {file&&<div className="flex items-center gap-3">{preview&&<img className="h-24 w-24 object-contain rounded-lg" src={preview} alt={file.name}/>}<div className="min-w-0"><p className="text-sm break-words">{file.name}</p><button className={button+' text-danger'} type="button" disabled={busy} onClick={()=>{setFile(undefined);if(fileInput.current)fileInput.current.value='';}}>{t('refinement.removeFile')}</button></div></div>}
 {error&&<p role="alert" className="text-danger">{t(k(['invalid_asset','storage_budget','stale_record','invalid_input','invalid_album','upload_unavailable'].includes(error)?error:'saveError'))}</p>}
 <div className="flex flex-wrap gap-2"><button className={primary} disabled={busy}>{t('common.save')}</button><button type="button" className={button} disabled={busy} onClick={onClose}>{t('common.cancel')}</button></div>
 </form>;
}
function Attendance({record,token}:{record:ContentRecord;token:string}){
 const {t}=useLanguage();const [open,setOpen]=useState(false);const [date,setDate]=useState(indiaToday());const [count,setCount]=useState('');const [rows,setRows]=useState<{meeting_date:string;attendee_count:number;recorded_by_name?:string}[]>([]);const [failed,setFailed]=useState(false);
 const load=async(save=false,form?:HTMLFormElement)=>{try{const result=await functionsClient.post<{attendance:{meeting_date:string;attendee_count:number;recorded_by_name?:string}[]}>('temple-content',{kind:'ladies',action:save?'attendance_save':'attendance_list',id:record.id,date,count:Number(count)},token);setRows(result.attendance);setFailed(false);if(save)form?.removeAttribute('data-unsaved');}catch{setFailed(true);}};
 return <div><button className={button} onClick={()=>{setOpen(!open);if(!open)void load();}}>{t(k('attendance'))}</button>{open&&<form data-protect-draft className="mt-3 space-y-2" onSubmit={e=>{e.preventDefault();void load(true,e.currentTarget);}}><label className="block">{t(k('date'))}<input className={field} type="date" max={indiaToday()} required value={date} onChange={e=>setDate(e.target.value)}/></label><label className="block">{t(k('attendanceCount'))}<input className={field} type="number" min={0} max={10000} required value={count} onChange={e=>setCount(e.target.value)}/></label><button className={button}>{t('common.save')}</button>{failed&&<p role="alert">{t(k('saveError'))}</p>}{rows.map(r=><p key={r.meeting_date}>{r.meeting_date}: {r.attendee_count}{r.recorded_by_name?" · "+r.recorded_by_name:""}</p>)}</form>}</div>;
}
const historyActions:Record<string,TranslationKey>={create:'refinement.created',edit:'refinement.updated',archive:'refinement.deleted',restore:'refinement.restored',finalize:'refinement.published'};
function RecordHistory({record,token}:{record:ContentRecord;token:string}){
 const {t,language}=useLanguage();const [open,setOpen]=useState(false);const [offset,setOffset]=useState(0);const [data,setData]=useState<ContentHistory|null>(null);const [error,setError]=useState(false);
 useEffect(()=>{if(!open)return;let live=true;setData(null);setError(false);contentApi.history(token,record,offset).then(r=>{if(live)setData(r);},()=>{if(live)setError(true);});return()=>{live=false;};},[open,offset,record,token]);
 return <div><button className={button} onClick={()=>setOpen(v=>!v)} aria-expanded={open}>{t('refinement.history')}</button>{open&&<div className="space-y-2 mt-2">{error?<p role="alert">{t(k('loadError'))}</p>:!data?<p>{t('common.loading')}</p>:<>{data.entries.length===0&&<p>{t('thalModule.noHistory')}</p>}{data.entries.map(h=><div className="text-sm border-b border-black/10 pb-2 dark:border-white/10" key={h.change_id}><p className="font-semibold">{t(historyActions[h.action]??'refinement.updated')} · {h.actor_name}</p><time className="text-text-secondary" dateTime={h.changed_at}>{new Date(h.changed_at).toLocaleString(language,{timeZone:'Asia/Kolkata'})}</time></div>)}{data.total>50&&<div className="flex flex-wrap items-center justify-between gap-2"><button className={button} disabled={!offset} onClick={()=>setOffset(n=>n-50)}>{t('admin.previous')}</button><span className="text-app-sm text-text-secondary tabular-nums">{offset+1}–{Math.min(offset+50,data.total)} / {data.total}</span><button className={button} disabled={offset+50>=data.total} onClick={()=>setOffset(n=>n+50)}>{t('admin.next')}</button></div>}</>}</div>}</div>;
}
function RecordPreview({record,token}:{record:ContentRecord;token:string}){
 const {t}=useLanguage();const [open,setOpen]=useState(false);const [asset,setAsset]=useState<{url:string;mime:string}|null>(null);const [failed,setFailed]=useState(false);
 useEffect(()=>{if(!open)return;let live=true;setAsset(null);setFailed(false);contentApi.manageAsset(token,record).then(r=>{if(live)setAsset(r);},()=>{if(live)setFailed(true);});return()=>{live=false;};},[record,token,open]);
 if(!record.has_asset||record.state==='pending')return null;
 return <div><button className={button} aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{t('refinement.preview')}</button>{open&&(failed?<p role="alert">{t(k('loadError'))}</p>:!asset?<p>{t('common.loading')}</p>:asset.mime.startsWith('image/')?<img className="mt-2 max-h-56 w-full object-contain rounded-lg" alt={record.title} src={asset.url} onError={()=>setFailed(true)}/>:asset.mime.startsWith('video/')?<video className="mt-2 max-h-56 w-full" controls preload="metadata" src={asset.url}/>:asset.mime.startsWith('audio/')?<audio className="mt-2 w-full" controls src={asset.url}/>:<a className="block mt-2 underline" href={asset.url} target="_blank" rel="noreferrer">{t('refinement.preview')}</a>)}</div>;
}
function Workspace({token}:{token:string}){
 const {t}=useLanguage();const navigate=useNavigate();const [access,setAccess]=useState<Access|null>(null);const [params,setParams]=useSearchParams();const requested=params.get('kind') as Kind;const selected=kinds.includes(requested);const kind:Kind=selected?requested:'album';const requestedCalendarDate=params.get('calendarDate');const calendarDate=kind==='event'&&validRecordDate(requestedCalendarDate)&&requestedCalendarDate>='2000-01-01'&&requestedCalendarDate<='2099-12-31'?requestedCalendarDate:undefined;const [data,setData]=useState<ContentList|null>(null);const [albums,setAlbums]=useState<ContentRecord[]>([]);const [version,setVersion]=useState(0);const [offset,setOffset]=useState(0);const [state,setState]=useState<'active'|'archived'>('active');const [form,setForm]=useState<ContentRecord|null|undefined>(calendarDate?null:undefined);const [error,setError]=useState(false);const [busy,setBusy]=useState(false);const [usage,setUsage]=useState<{storedBytes:number;budgetBytes:number}|null>(null);
 useEffect(()=>{let live=true;contentApi.access(token).then(a=>{if(live)setAccess(a);},()=>{if(live)setError(true);});return()=>{live=false;};},[token]);
 useEffect(()=>{if(!selected||!access||!canManage(access,kind))return;let live=true;setData(null);setError(false);
  contentApi.list(kind,{offset,state},token,true).then(r=>{if(live)setData(r);},()=>{if(live)setError(true);});
  contentApi.usage(token,kind).then(r=>{if(live)setUsage(r);},()=>{if(live)setUsage(null);});
  contentApi.list('album').then(r=>{if(live)setAlbums(r.records);},()=>{if(live)setAlbums([]);});return()=>{live=false;};
 },[access,kind,offset,state,token,version,selected]);
 useEffect(()=>{const timer=window.setInterval(()=>{contentApi.access(token).then(a=>{setAccess(a);if(!canManage(a,kind)){setForm(undefined);setData(null);}},()=>{setAccess({owner:false,permissions:[]});setForm(undefined);setData(null);});},60000);return()=>clearInterval(timer);},[token,kind]);
 const permitted=access?kinds.filter(x=>canManage(access,x)):[];
 const refresh=()=>{setForm(undefined);setOffset(0);setVersion(n=>n+1);};
 const returnToCalendar=(date:string)=>navigate('/calendar?month='+date.slice(0,7)+'&date='+date,{replace:true});
 const change=async(r:ContentRecord)=>{if(busy||!window.confirm(r.state==='published'?t('refinement.confirmDelete')+'\n'+r.title:t(k('confirmChange'))))return;setBusy(true);setError(false);try{await contentApi.write(token,{action:r.state==='pending'?'finalize':r.state==='archived'?'restore':'archive',kind:r.kind,id:r.id,revision:r.revision});refresh();}catch{setError(true);}finally{setBusy(false);}};
 if(!access)return <p role="status">{t(error?k('loadError'):'common.loading')}</p>;
 if(!permitted.length)return <p role="alert">{t(k('denied'))}</p>;
 if(!selected)return <nav aria-label={t('ui.chooseModule')} className="grid grid-cols-2 gap-3 sm:grid-cols-3">{permitted.map(x=><Link key={x} to={'?kind='+x} className="ssm-card-interactive flex min-h-[76px] items-center justify-between gap-2 font-semibold"><span className="break-words">{t(k(x))}</span><UiIcon name="chevron" size={18} className="shrink-0 text-saffron-text"/></Link>)}</nav>;
 if(!canManage(access,kind))return <div className={panel}><p role="alert">{t(k('denied'))}</p><button className={button} onClick={()=>setParams({},{replace:true})}>{t('ui.chooseModule')}</button></div>;
 return <div className="space-y-4">
 <div className={panel+' space-y-3'}><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-app-lg font-semibold">{t(k(kind))}</h2><Link className={button} to="/content-admin">{t('ui.chooseModule')}</Link></div>
 {usage&&<div><p className="text-app-sm text-text-secondary">{t(k('storage'))}: {(usage.storedBytes/1048576).toFixed(1)} / {(usage.budgetBytes/1048576).toFixed(0)} MB</p><progress aria-label={t(k('storage'))} className="mt-1.5 w-full accent-saffron" value={Math.min(usage.storedBytes,usage.budgetBytes)} max={usage.budgetBytes}/></div>}
 <div className="flex flex-wrap gap-2"><button className={primary} onClick={()=>setForm(null)}>{t(k('add'))}</button>{(['active','archived'] as const).map(v=><button key={v} aria-pressed={state===v} className={button+(state===v?' border-saffron font-bold':'')} disabled={busy||form!==undefined} onClick={()=>{if(v!==state){setData(null);setOffset(0);setState(v);}}}>{t(v==='active'?'refinement.activeItems':'refinement.deletedItems')}</button>)}</div></div>
 {form!==undefined&&<Editor key={kind+(form?.id??'new')} kind={kind} record={form} token={token} albums={albums} initialDate={calendarDate} onDone={date=>{if(calendarDate&&!form)returnToCalendar(date);else refresh();}} onClose={()=>calendarDate?returnToCalendar(calendarDate):setForm(undefined)}/>}
 {error&&<p role="alert" className="text-danger">{t(k('saveError'))}</p>}
 {form===undefined&&(!data?<p role="status">{t('common.loading')}</p>:<><div className="grid gap-3 sm:grid-cols-2">{data.records.map(r=><article className={panel+' space-y-2'} key={r.id}><h2 className="font-semibold break-words">{r.title}</h2><p className="text-app-sm text-text-secondary">{r.content_date??''} · {t(k(r.state))} · v{r.revision}</p>
 {r.created_by_name&&<p className="text-xs text-text-secondary break-words">{t('refinement.createdBy')}: {r.created_by_name}</p>}
 {r.updated_by_name&&<p className="text-xs text-text-secondary break-words">{t('refinement.updatedBy')}: {r.updated_by_name}</p>}
 <RecordPreview record={r} token={token}/>
 {r.can_edit!==false&&<div className="flex flex-wrap gap-2">{r.state==='published'&&<button className={button} onClick={()=>setForm(r)} disabled={busy}>{t(k('edit'))}</button>}<button className={button+(r.state==='published'?' text-danger border-danger/30':'')} onClick={()=>void change(r)} disabled={busy}>{t(r.state==='published'?'common.delete':k(r.state==='pending'?'finalize':'restore'))}</button></div>}
 <RecordHistory record={r} token={token}/>{r.kind==='ladies'&&r.state==='published'&&<Attendance record={r} token={token}/>}</article>)}</div>
 {!data.records.length&&<p>{t(k('empty'))}</p>}
 {data.total>50&&<div className="flex flex-wrap items-center justify-between gap-2"><button className={button} disabled={!offset} onClick={()=>setOffset(n=>n-50)}>{t('admin.previous')}</button><span className="text-app-sm text-text-secondary tabular-nums">{offset+1}–{Math.min(offset+50,data.total)} / {data.total}</span><button className={button} disabled={offset+50>=data.total} onClick={()=>setOffset(n=>n+50)}>{t('admin.next')}</button></div>}</>)}
 </div>;
}
export function ContentManager(){
 const {t}=useLanguage();const {session,ready}=useVerifiedSession();const {isOffline}=useOffline();const [params]=useSearchParams();
 return <section className="mx-auto max-w-5xl w-full space-y-4 py-4"><header className="flex justify-between items-center gap-3 flex-wrap"><h1 className="text-app-xl font-bold">{t(k('manage'))}</h1></header>
 {isOffline?<p>{t(k('online'))}</p>:!ready?<p>{t('common.loading')}</p>:session?<Workspace token={session.access_token} key={session.access_token+':'+(params.get('kind')??'')+':'+(params.get('calendarDate')??'')}/>:<Link className={button} to="/register">{t('verified.signIn')}</Link>}</section>;
}
