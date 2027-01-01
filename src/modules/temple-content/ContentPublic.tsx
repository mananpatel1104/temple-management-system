import {formatTempleDate} from '@shared/utils/formatDate';
import {useEffect,useState,type ReactNode} from 'react';
import {Link,Navigate,useSearchParams} from 'react-router-dom';
import {UiIcon} from '@app/layout/UiIcon';
import {useLanguage} from '@app/providers/LanguageProvider';
import {useOffline} from '@app/providers/OfflineProvider';
import {useVerifiedSession} from '@modules/daily-thal/hooks/useVerifiedSession';
import type {TranslationKey} from '@i18n/i18n.config';
import {contentApi} from './contentService';
import {categoryMatches,nextOccurrences,indiaToday,canManage,kinds,addDays,validRecordDate,darshanDates,recordViewMarker,recordViewId,type ContentRecord,type Kind,type ContentList} from './contentModel';
import {button,panel,field} from './contentUi';
import {publicLibraryKey,readSaved} from '@modules/library/services/libraryStorage';

const key=(s:string)=>('content.'+s) as TranslationKey;
export function PublicAsset({record,onView,full=false}:{record:ContentRecord;onView?:()=>void;full?:boolean}){
 const {t}=useLanguage();const [asset,setAsset]=useState<{url:string;mime:string}|null>(null);const [failed,setFailed]=useState(false);
 useEffect(()=>{let active=true;setAsset(null);setFailed(false);if(record.has_asset)contentApi.asset(record).then(x=>{if(active)setAsset(x);},()=>{if(active)setFailed(true);});return()=>{active=false;};},[record]);
 const download=async()=>{try{const r=await contentApi.asset(record,true);window.location.assign(r.url);}catch{setFailed(true);}};
 if(!record.has_asset)return null;
 return <div className="space-y-2">
 {failed?<p role="status" className="text-app-sm text-text-secondary">{t(key('assetError'))}</p>:!asset?<p role="status">{t('common.loading')}</p>:asset.mime.startsWith('image/')?(onView?<button type="button" aria-label={t('ui.viewPhoto')+': '+record.title} onClick={onView} className="w-full block overflow-hidden rounded-xl bg-cream/30"><img src={asset.url} alt={record.title} loading="lazy" className="w-full h-48 object-contain" onError={()=>setFailed(true)}/></button>:<img src={asset.url} alt={record.title} loading="lazy" className={'w-full rounded-xl bg-cream/30 object-contain '+(full?'max-h-[68vh]':'max-h-[50vh]')} onError={()=>setFailed(true)}/>):asset.mime.startsWith('video/')?<video className="max-h-[65vh] w-full rounded-xl" controls preload="metadata" src={asset.url}/>:asset.mime.startsWith('audio/')?<audio controls preload="none" className="w-full" src={asset.url}/>:<a className={button} href={asset.url} target="_blank" rel="noreferrer">{t(key('openDocument'))}</a>}
 {!onView&&(record.details.download||['library','calendar_doc'].includes(record.kind))&&asset&&<button className={button} onClick={()=>void download()}>{t(key('downloadFile'))}</button>}
 </div>;
}
export function YouTubeLink({url,title}:{url:string;title:string}){
 const {t}=useLanguage();const [open,setOpen]=useState(false);
 let id:string|null=null;
 try{const u=new URL(url);if(['youtube.com','www.youtube.com','m.youtube.com'].includes(u.hostname))id=u.searchParams.get('v')??u.pathname.match(/^\/(?:live|shorts|embed)\/([^/]+)$/)?.[1]??null;else if(u.hostname==='youtu.be')id=u.pathname.slice(1);if(!id||!/^[A-Za-z0-9_-]{11}$/.test(id))id=null;}catch{/* external link only */}
 return <div className="space-y-2"><div className="flex flex-wrap gap-2">{id&&<button className={button} onClick={()=>setOpen(v=>!v)}>{t(key(open?'closeVideo':'playVideo'))}</button>}<a href={url} target="_blank" rel="noreferrer" className={button}>{t(key('watchVideo'))}</a></div>{open&&id&&<iframe title={title} src={'https://www.youtube-nocookie.com/embed/'+id} className="aspect-video w-full rounded-xl" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"/>}</div>;
}
const detailFields=['category','chapter','language','source','tithi','paksha','maas','sunrise','sunset','significance','history','schedule','location','time'] as const;
export function LibrarySave({record}:{record:ContentRecord}){
 const {t}=useLanguage();const [saved,setSaved]=useState(()=>readSaved().some(r=>r.id===record.id));const [error,setError]=useState(false);
 return <><button className={button} onClick={()=>{try{const entries=readSaved().filter(r=>r.id!==record.id);if(!saved)entries.push({...record,has_asset:false,asset_mime:null,asset_bytes:null});localStorage.setItem(publicLibraryKey,JSON.stringify(entries));setSaved(!saved);setError(false);}catch{setError(true);}}}>{t(key(saved?'removeOffline':'saveOffline'))}</button>{error&&<p role="alert">{t(key('assetError'))}</p>}</>;
}
export function ContentCard({record,today,showAsset=true,onView,summary=false,bodyElement,displayTitle}:{record:ContentRecord;today:string;showAsset?:boolean;onView?:()=>void;summary?:boolean;bodyElement?:ReactNode;displayTitle?:string}){
 const {t,language}=useLanguage();const d=record.details;const dates=['ladies','yuva'].includes(record.kind)?nextOccurrences(record,today,60):[];
 return <article className={panel+' min-w-0 space-y-3'}>
  <div><h2 className="break-words text-app-lg font-bold">{displayTitle??record.title}</h2>{record.content_date&&<p className="text-app-sm text-text-secondary">{formatTempleDate(record.content_date,language)}</p>}</div>
  {showAsset&&<PublicAsset record={record} onView={onView}/>}
  {!summary&&d.body&&(bodyElement??<p className="whitespace-pre-wrap break-words leading-relaxed">{d.body}</p>)}
  {!summary&&<dl className="grid gap-2 text-app-sm sm:grid-cols-2">{detailFields.map(k=>d[k]?<div key={k}><dt className="text-text-secondary">{t(key(k))}</dt><dd className="whitespace-pre-wrap break-words">{d[k]}</dd></div>:null)}</dl>}
  {dates.length>0&&<div className="rounded-xl bg-saffron/10 p-3"><p className="font-semibold">{t(key('upcoming'))}</p>{dates.slice(0,5).map(day=><p key={day}>{formatTempleDate(day,language)} · {d.time}</p>)}</div>}
  {d.url&&(record.kind==='yuva'?<a href={d.url} target="_blank" rel="noreferrer" className={button}>{t(key('joinMeet'))}</a>:<YouTubeLink url={d.url} title={record.title}/>)}
  {record.kind==='yuva_recording'&&<p className="text-app-sm text-text-secondary">{t(key('restrictedYoutube'))}</p>}
  {d.albumId&&<Link className={button} to={'/memories/'+d.albumId}>{t(key('relatedAlbum'))}</Link>}
  {record.kind==='library'&&d.body&&<LibrarySave record={record}/>}
  {record.kind==='album'&&<Link className={primaryLink} to={'/memories/'+record.id}>{t(key('openAlbum'))}</Link>}
 </article>;
}
const primaryLink=button+' bg-saffron/10';
function RecordButton({record,onOpen}:{record:ContentRecord;onOpen:()=>void}){
 const {language}=useLanguage();
 return <button type="button" onClick={onOpen} className="ssm-card-interactive flex w-full min-h-[64px] items-center justify-between gap-3 text-left">
  <span className="min-w-0"><span className="block break-words font-semibold">{record.title}</span>{record.content_date&&<span className="block text-app-sm text-text-secondary">{formatTempleDate(record.content_date,language)}</span>}</span><UiIcon name="chevron" className="shrink-0 text-saffron-text"/>
 </button>;
}
export function ContentListView({kind,token,parentId,category,compact=false}:{kind:Kind;token?:string;parentId?:string;category?:string;compact?:boolean}){
 const {t}=useLanguage();const {isOffline}=useOffline();const [params,setParams]=useSearchParams();
 const [privateSearch,setPrivateSearch]=useState('');const [privateYear,setPrivateYear]=useState('');const [privateMonth,setPrivateMonth]=useState('');const [privateOffset,setPrivateOffset]=useState(0);
 // Only a generic screen marker is allowed in private URLs. The selected
 // record identifier remains in component memory, never in browser storage/history.
 const [privateSelection,setPrivateSelection]=useState<string|null>(null);
 const search=token?privateSearch:(params.get('search')??'').slice(0,150);
 const year=token?privateYear:/^\d{4}$/.test(params.get('year')??'')?params.get('year')!:'';
 const month=token?privateMonth:/^\d{4}-(0[1-9]|1[0-2])$/.test(params.get('month')??'')?params.get('month')!:'';
 const requestedDate=params.get('date');
 const date=!token&&kind==='darshan'&&validRecordDate(requestedDate)?requestedDate:'';
 const offset=token?privateOffset:Math.floor(Math.max(0,Math.min(100000,Number(params.get('offset'))||0)));
 const view=params.get('view');
 const setFilters=(updates:Record<string,string>,replace=true)=>setParams(prev=>{const next=new URLSearchParams(prev);for(const [k,v] of Object.entries(updates)){if(v)next.set(k,v);else next.delete(k);}return next;},{replace});
 const setSearch=(v:string)=>token?(setPrivateSearch(v),setPrivateOffset(0)):setFilters({search:v,offset:'',view:''});
 const setYear=(v:string)=>token?(setPrivateYear(v),setPrivateMonth(''),setPrivateOffset(0)):setFilters({year:v,month:'',date:'',offset:'',view:''});
 const setMonth=(v:string)=>token?(setPrivateMonth(v),setPrivateYear(''),setPrivateOffset(0)):setFilters({month:v,year:'',date:'',offset:'',view:''});
 const changeOffset=(v:number)=>token?setPrivateOffset(v):setFilters({offset:String(v)});
 const open=(r:ContentRecord)=>{if(token)setPrivateSelection(r.id);setFilters({view:recordViewMarker(r.id,!!token)},false);};
 const close=()=>setFilters({view:''});
 const [retry,setRetry]=useState(0);const [data,setData]=useState<ContentList|null>(null);const [error,setError]=useState(false);
 useEffect(()=>{let active=true;setData(null);setError(false);if(!isOffline)contentApi.list(kind,{offset,search,year:year?Number(year):null,parentId,category,from:date||(month?month+'-01':undefined),to:date||(month?addDays(new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),1)).toISOString().slice(0,10),-1):undefined)},token).then(r=>{if(active)setData(r);},()=>{if(active)setError(true);});return()=>{active=false;};},[kind,token,parentId,offset,search,year,month,date,retry,isOffline,category]);
 useEffect(()=>{if(!token||isOffline)return;const timer=window.setInterval(()=>setRetry(n=>n+1),60000);return()=>clearInterval(timer);},[token,isOffline]);
 const list=(isOffline&&kind==='library'&&!token?readSaved():data?.records??[]).filter(r=>categoryMatches(r,category??'')&&(!date||r.content_date===date));
 const selectedId=recordViewId(view,!!token,privateSelection);
 const viewed=selectedId?list.find(r=>r.id===selectedId):undefined;
 if(isOffline&&(kind!=='library'||token))return <p role="status">{t(key('online'))}</p>;
 if(error&&!isOffline)return <div className={panel}><p role="alert">{t(key('loadError'))}</p><button className={button} onClick={()=>setRetry(n=>n+1)}>{t('common.retry')}</button></div>;
 if(!data&&!isOffline)return <p role="status">{t('common.loading')}</p>;
 if(view&&!compact){
  if(!viewed)return <div className={panel}><p role="status">{t(key('missingItem'))}</p><button className={button} onClick={close}>{t('ui.back')}</button></div>;
  if(!token&&!isOffline&&['photo','darshan'].includes(viewed.kind)&&viewed.has_asset)return <section className="ssm-card space-y-3"><h2 className="font-bold break-words">{viewed.title}</h2><PublicAsset record={viewed} full/>{viewed.details.body&&<p className="whitespace-pre-wrap break-words">{viewed.details.body}</p>}</section>;
  return <ContentCard record={viewed} today={data?.today??indiaToday()} showAsset={!isOffline}/>;
 }
 const grouped=kind==='darshan'&&!date&&!compact;
 const days=darshanDates(list);
 const photos=['photo','darshan'].includes(kind);
 return <section className="space-y-3">
 {!compact&&!isOffline&&!date&&<div className="ssm-card grid gap-2 sm:grid-cols-3"><label>{t(key('search'))}<input className={field} value={search} onChange={e=>setSearch(e.target.value)} maxLength={150}/></label>{['album','darshan','festival','event','panchang','calendar_doc','yuva_recording'].includes(kind)&&<label>{t(key('year'))}<select aria-label={t(key('year'))} className={field} value={year} onChange={e=>setYear(e.target.value)}><option value="">{t(key('allYears'))}</option>{Array.from({length:60},(_,i)=>Number(indiaToday().slice(0,4))+5-i).map(y=><option key={y}>{y}</option>)}</select></label>}{['panchang','festival','event','darshan'].includes(kind)&&<label>{t(key('month'))}<input className={field} type="month" value={month} onChange={e=>setMonth(e.target.value)}/></label>}</div>}
 {date&&<h2 className="ssm-section-title">{date}</h2>}
 {list.length===0?<p className={panel}>{t(key('empty'))}</p>:grouped?<div className="grid gap-2">
  <h2 className="ssm-section-title">{t(key('chooseDate'))}</h2>
  {days.map(day=><button key={day} type="button" className="ssm-card flex items-center justify-between gap-3 font-semibold" onClick={()=>setFilters({date:day,offset:'',view:''},false)}>{day}<UiIcon name="chevron" className="text-saffron"/></button>)}
  {list.filter(r=>!validRecordDate(r.content_date)).map(r=><RecordButton key={r.id} record={r} onOpen={()=>open(r)}/>)}
 </div>:<div className={'grid gap-3 '+(['album','photo','darshan'].includes(kind)?'sm:grid-cols-2 xl:grid-cols-3':'')}>
  {(compact?list.slice(0,1):list).map(r=>compact||kind==='album'?<ContentCard key={r.id} record={r} today={data?.today??indiaToday()} summary={!compact}/>:photos&&r.has_asset&&!isOffline?<ContentCard key={r.id} record={r} today={data?.today??indiaToday()} summary onView={()=>open(r)}/>:<RecordButton key={r.id} record={r} onOpen={()=>open(r)}/>)}
 </div>}
 {isOffline&&<p className="text-app-sm">{t(key('offlineLibrary'))}</p>}
 {!compact&&!isOffline&&data&&data.total>50&&<div className="flex justify-between items-center"><button className={button} disabled={offset===0} onClick={()=>changeOffset(Math.max(offset-50,0))}>{t('admin.previous')}</button><span>{offset+1}–{Math.min(offset+50,data.total)}</span><button className={button} disabled={offset+50>=data.total} onClick={()=>changeOffset(offset+50)}>{t('admin.next')}</button></div>}
 </section>;
}
export function ContentPage({section,albumId}:{section:'gallery'|'darshan'|'calendar'|'sabha'|'announcements'|'info'|'album';albumId?:string}){
 const {t}=useLanguage();const {session,ready}=useVerifiedSession();const {isOffline}=useOffline();
 const tabs:Kind[]=section==='gallery'?['album']:section==='darshan'?['darshan','live_darshan']:section==='calendar'?['panchang','festival','event','calendar_doc']:section==='sabha'?['ladies','yuva','yuva_recording']:section==='announcements'?['announcement']:section==='info'?['temple_info']:['photo','video'];
 const [params,setParams]=useSearchParams();const selected=params.get('tab') as Kind;
 const kind=tabs.includes(selected)?selected:tabs[0]!;
 const setSelected=(v:Kind)=>setParams({tab:v});
 const inDetail=params.has('view');
 const privateTab=['yuva','yuva_recording'].includes(kind);
 if(section==='gallery'&&selected==='darshan'){const next=new URLSearchParams(params);next.delete('tab');return <Navigate to={'/darshan'+(next.size?'?'+next:'')} replace/>;}
 return <section className="space-y-4"><header className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-app-xl font-bold">{t(key(section))}</h1><ContentAdminLink/></header>
 {tabs.length>1&&!inDetail&&<nav className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">{tabs.map(k=><button key={k} className={'ssm-card min-h-[48px] text-left font-semibold '+(kind===k?' !border-saffron bg-saffron/10':'')} aria-pressed={kind===k} onClick={()=>setSelected(k)}>{t(key(k))}</button>)}</nav>}
 {section==='calendar'&&kind==='calendar_doc'&&!inDetail&&<a className="ssm-card flex items-center justify-between gap-3 font-semibold" href="https://www.vadtalmandir.org/download/view/mobile_app" target="_blank" rel="noopener noreferrer"><span>{t('library.officialNirnay')}<span className="block text-app-sm text-text-secondary font-normal">{t('library.onlineSource')}</span></span><UiIcon name="chevron" className="shrink-0 text-saffron-text"/></a>}
 {privateTab?(isOffline?<p>{t(key('online'))}</p>:!ready?<p>{t('common.loading')}</p>:session?<ContentListView key={kind+session.access_token} kind={kind} token={session.access_token}/>:<div className={panel}><p>{t(key('privateSabha'))}</p><Link to="/register" className={button}>{t('verified.signIn')}</Link></div>)
 :<ContentListView key={kind+(albumId??'')} kind={kind} parentId={albumId}/>}
 </section>;
}

export function ContentAdminLink(){
 const {t}=useLanguage();const {session}=useVerifiedSession();const {isOffline}=useOffline();const token=session?.access_token;const [allowed,setAllowed]=useState<string|null>(null);
 useEffect(()=>{let live=true;setAllowed(null);if(token&&!isOffline)contentApi.access(token).then(a=>{if(live&&kinds.some(k=>canManage(a,k)))setAllowed(token);},()=>null);return()=>{live=false;};},[token,isOffline]);
 return token&&allowed===token&&!isOffline?<Link to="/content-admin" className={button}>{t(key('manage'))}</Link>:null;
}
