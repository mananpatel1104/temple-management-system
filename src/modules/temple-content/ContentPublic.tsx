import {useEffect,useState} from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import {useLanguage} from '@app/providers/LanguageProvider';
import {useOffline} from '@app/providers/OfflineProvider';
import {useVerifiedSession} from '@modules/daily-thal/hooks/useVerifiedSession';
import type {TranslationKey} from '@i18n/i18n.config';
import {contentApi} from './contentService';
import {categoryMatches,nextOccurrences,indiaToday,categories,canManage,kinds,addDays,type ContentRecord,type Kind,type ContentList} from './contentModel';
import {button,panel,field} from './contentUi';

const key=(s:string)=>('content.'+s) as TranslationKey;
export function PublicAsset({record,onView,full=false}:{record:ContentRecord;onView?:()=>void;full?:boolean}){
 const {t}=useLanguage();const [asset,setAsset]=useState<{url:string;mime:string}|null>(null);const [failed,setFailed]=useState(false);
 useEffect(()=>{let active=true;setAsset(null);setFailed(false);if(record.has_asset)contentApi.asset(record).then(x=>{if(active)setAsset(x);},()=>{if(active)setFailed(true);});return()=>{active=false;};},[record]);
 const download=async()=>{try{const r=await contentApi.asset(record,true);window.location.assign(r.url);}catch{setFailed(true);}};
 if(!record.has_asset)return null;
 return <div className="space-y-2">
 {failed?<p role="status" className="text-app-sm text-text-secondary">{t(key('assetError'))}</p>:!asset?<p role="status">{t('common.loading')}</p>:asset.mime.startsWith('image/')?(onView?<button type="button" aria-label={t('ui.viewPhoto')+': '+record.title} onClick={onView} className="w-full block overflow-hidden rounded-xl bg-cream/30"><img src={asset.url} alt={record.title} loading="lazy" className="w-full h-48 object-contain" onError={()=>setFailed(true)}/></button>:<img src={asset.url} alt={record.title} loading="lazy" className={'w-full rounded-xl bg-cream/30 object-contain '+(full?'max-h-[68vh]':'max-h-[50vh]')} onError={()=>setFailed(true)}/>):asset.mime.startsWith('video/')?<video className="max-h-[65vh] w-full rounded-xl" controls preload="metadata" src={asset.url}/>:asset.mime.startsWith('audio/')?<audio controls preload="none" className="w-full" src={asset.url}/>:<a className={button} href={asset.url} target="_blank" rel="noreferrer">{t(key('openDocument'))}</a>}
 {(record.details.download||['library','calendar_doc'].includes(record.kind))&&asset&&<button className={button} onClick={()=>void download()}>{t(key('downloadFile'))}</button>}
 </div>;
}
export function YouTubeLink({url,title}:{url:string;title:string}){
 const {t}=useLanguage();const [open,setOpen]=useState(false);
 let id:string|null=null;
 try{const u=new URL(url);if(['youtube.com','www.youtube.com','m.youtube.com'].includes(u.hostname))id=u.searchParams.get('v')??u.pathname.match(/^\/(?:live|shorts|embed)\/([^/]+)$/)?.[1]??null;else if(u.hostname==='youtu.be')id=u.pathname.slice(1);if(!id||!/^[A-Za-z0-9_-]{11}$/.test(id))id=null;}catch{/* external link only */}
 return <div className="space-y-2"><div className="flex flex-wrap gap-2">{id&&<button className={button} onClick={()=>setOpen(v=>!v)}>{t(key(open?'closeVideo':'playVideo'))}</button>}<a href={url} target="_blank" rel="noreferrer" className={button}>{t(key('watchVideo'))}</a></div>{open&&id&&<iframe title={title} src={'https://www.youtube-nocookie.com/embed/'+id} className="aspect-video w-full rounded-xl" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"/>}</div>;
}
const detailFields=['category','chapter','language','source','tithi','paksha','maas','sunrise','sunset','significance','history','schedule','location','time'] as const;
const publicLibraryKey='ssm.public.library.downloads.v1';
function readSaved():ContentRecord[]{try{const a=JSON.parse(localStorage.getItem(publicLibraryKey)??'[]');return Array.isArray(a)?a.filter(r=>r.kind==='library'&&typeof r.title==='string'&&typeof r.id==='string'):[];}catch{return [];}}
function LibrarySave({record}:{record:ContentRecord}){
 const {t}=useLanguage();const [saved,setSaved]=useState(()=>readSaved().some(r=>r.id===record.id));const [error,setError]=useState(false);
 return <><button className={button} onClick={()=>{try{const entries=readSaved().filter(r=>r.id!==record.id);if(!saved)entries.push({...record,has_asset:false,asset_mime:null,asset_bytes:null});localStorage.setItem(publicLibraryKey,JSON.stringify(entries));setSaved(!saved);setError(false);}catch{setError(true);}}}>{t(key(saved?'removeOffline':'saveOffline'))}</button>{error&&<p role="alert">{t(key('assetError'))}</p>}</>;
}
export function ContentCard({record,today,showAsset=true,onView}:{record:ContentRecord;today:string;showAsset?:boolean;onView?:()=>void}){
 const {t}=useLanguage();const d=record.details;const dates=['ladies','yuva'].includes(record.kind)?nextOccurrences(record,today,60):[];
 return <article className={panel+' min-w-0 space-y-3'}>
  <div><h2 className="break-words text-app-lg font-bold">{record.title}</h2>{record.content_date&&<p className="text-app-sm text-text-secondary">{record.content_date}</p>}</div>
  {showAsset&&<PublicAsset record={record} onView={onView}/>}
  {d.body&&<p className="whitespace-pre-wrap break-words leading-relaxed">{d.body}</p>}
  <dl className="grid gap-2 text-app-sm sm:grid-cols-2">{detailFields.map(k=>d[k]?<div key={k}><dt className="text-text-secondary">{t(key(k))}</dt><dd className="whitespace-pre-wrap break-words">{d[k]}</dd></div>:null)}</dl>
  {dates.length>0&&<div className="rounded-xl bg-saffron/10 p-3"><p className="font-semibold">{t(key('upcoming'))}</p>{dates.slice(0,5).map(day=><p key={day}>{day} · {d.time}</p>)}</div>}
  {d.url&&(record.kind==='yuva'?<a href={d.url} target="_blank" rel="noreferrer" className={button}>{t(key('joinMeet'))}</a>:<YouTubeLink url={d.url} title={record.title}/>)}
  {record.kind==='yuva_recording'&&<p className="text-app-sm text-text-secondary">{t(key('restrictedYoutube'))}</p>}
  {d.albumId&&<Link className={button} to={'/memories/'+d.albumId}>{t(key('relatedAlbum'))}</Link>}
  {record.kind==='library'&&d.body&&<LibrarySave record={record}/>}
  {record.kind==='album'&&<Link className={primaryLink} to={'/memories/'+record.id}>{t(key('openAlbum'))}</Link>}
 </article>;
}
const primaryLink=button+' bg-saffron/10';
export function ContentListView({kind,token,parentId,category,compact=false}:{kind:Kind;token?:string;parentId?:string;category?:string;compact?:boolean}){
 const {t}=useLanguage();const {isOffline}=useOffline();const [params,setParams]=useSearchParams();
 const [privateSearch,setPrivateSearch]=useState('');const [privateYear,setPrivateYear]=useState('');const [privateMonth,setPrivateMonth]=useState('');const [privateOffset,setPrivateOffset]=useState(0);
 const search=token?privateSearch:(params.get('search')??'').slice(0,150);
 const year=token?privateYear:/^\d{4}$/.test(params.get('year')??'')?params.get('year')!:'';
 const month=token?privateMonth:/^\d{4}-(0[1-9]|1[0-2])$/.test(params.get('month')??'')?params.get('month')!:'';
 const offset=token?privateOffset:Math.floor(Math.max(0,Math.min(100000,Number(params.get('offset'))||0)));
 const setFilters=(updates:Record<string,string>,replace=true)=>setParams(prev=>{const next=new URLSearchParams(prev);for(const [k,v] of Object.entries(updates)){if(v)next.set(k,v);else next.delete(k);}return next;},{replace});
 const setSearch=(v:string)=>token?(setPrivateSearch(v),setPrivateOffset(0)):setFilters({search:v,offset:''});
 const setYear=(v:string)=>token?(setPrivateYear(v),setPrivateMonth(''),setPrivateOffset(0)):setFilters({year:v,month:'',offset:''});
 const setMonth=(v:string)=>token?(setPrivateMonth(v),setPrivateYear(''),setPrivateOffset(0)):setFilters({month:v,year:'',offset:''});
 const changeOffset=(v:number)=>token?setPrivateOffset(v):setFilters({offset:String(v)});
 const [retry,setRetry]=useState(0);const [data,setData]=useState<ContentList|null>(null);const [error,setError]=useState(false);
 useEffect(()=>{let active=true;setData(null);setError(false);if(!isOffline)contentApi.list(kind,{offset,search,year:year?Number(year):null,parentId,category,from:month?month+'-01':undefined,to:month?addDays(new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),1)).toISOString().slice(0,10),-1):undefined},token).then(r=>{if(active)setData(r);},()=>{if(active)setError(true);});return()=>{active=false;};},[kind,token,parentId,offset,search,year,month,retry,isOffline,category]);
 useEffect(()=>{if(!token||isOffline)return;const timer=window.setInterval(()=>setRetry(n=>n+1),60000);return()=>clearInterval(timer);},[token,isOffline]);
 if(isOffline)return kind==='library'?<div className="space-y-3">{readSaved().filter(r=>categoryMatches(r,category??'')).map(r=><ContentCard key={r.id} record={r} today={indiaToday()} showAsset={false}/>)}<p className="text-app-sm">{t(key('offlineLibrary'))}</p></div>:<p role="status">{t(key('online'))}</p>;
 const list=(data?.records??[]).filter(r=>categoryMatches(r,category??''));
 const view=!token&&params.get('view');
 const viewed=view?list.find(r=>r.id===view&&['photo','darshan'].includes(r.kind)&&r.has_asset):null;
 if(viewed)return <section className="ssm-card space-y-3"><div className="flex items-center gap-2"><h2 className="font-bold break-words">{viewed.title}</h2></div><PublicAsset record={viewed} full/>{viewed.details.body&&<p>{viewed.details.body}</p>}</section>;

 return <section className="space-y-3">
 {!compact&&<div className="ssm-card grid gap-2 sm:grid-cols-3"><label>{t(key('search'))}<input className={field} value={search} onChange={e=>setSearch(e.target.value)} maxLength={150}/></label>{['album','darshan','festival','event','panchang','calendar_doc','yuva_recording'].includes(kind)&&<label>{t(key('year'))}<select aria-label={t(key('year'))} className={field} value={year} onChange={e=>setYear(e.target.value)}><option value="">{t(key('allYears'))}</option>{Array.from({length:60},(_,i)=>Number(indiaToday().slice(0,4))+5-i).map(y=><option key={y}>{y}</option>)}</select></label>}{['panchang','festival','event','darshan'].includes(kind)&&<label>{t(key('month'))}<input className={field} type="month" value={month} onChange={e=>setMonth(e.target.value)}/></label>}</div>}
 {error?<div className={panel}><p role="alert">{t(key('loadError'))}</p><button className={button} onClick={()=>setRetry(n=>n+1)}>{t('common.retry')}</button></div>:!data?<p role="status">{t('common.loading')}</p>:list.length===0?<p className={panel}>{t(key('empty'))}</p>:<div className={'grid gap-3 '+(['album','photo','darshan','video'].includes(kind)?'sm:grid-cols-2 xl:grid-cols-3':'')}>{(compact?list.slice(0,1):list).map(r=><ContentCard key={r.id} record={r} today={data.today} onView={!token&&r.has_asset&&['photo','darshan'].includes(r.kind)?()=>setFilters({view:r.id},false):undefined}/>)}</div>}
 {!compact&&data&&data.total>50&&<div className="flex justify-between items-center"><button className={button} disabled={offset===0} onClick={()=>changeOffset(Math.max(offset-50,0))}>{t('admin.previous')}</button><span>{offset+1}–{Math.min(offset+50,data.total)}</span><button className={button} disabled={offset+50>=data.total} onClick={()=>changeOffset(offset+50)}>{t('admin.next')}</button></div>}
 </section>;
}
export function ContentPage({section,albumId}:{section:'gallery'|'darshan'|'calendar'|'sabha'|'library'|'announcements'|'info'|'album';albumId?:string}){
 const {t}=useLanguage();const {session,ready}=useVerifiedSession();const {isOffline}=useOffline();
 const tabs:Kind[]=section==='gallery'?['album','darshan']:section==='darshan'?['darshan','live_darshan']:section==='calendar'?['panchang','festival','event','calendar_doc']:section==='sabha'?['ladies','yuva','yuva_recording']:section==='library'?['library']:section==='announcements'?['announcement']:section==='info'?['temple_info']:['photo','video'];
 const [params,setParams]=useSearchParams();const selected=params.get('tab') as Kind;
 const category=categories.includes(params.get('category')??'')?params.get('category')!:'';
 const kind=tabs.includes(selected)?selected:tabs[0]!;
 const setSelected=(v:Kind)=>setParams({tab:v});
 const setCategory=(v:string)=>setParams(v?{category:v}:{},{replace:true});
 const privateTab=['yuva','yuva_recording'].includes(kind);
 return <section className="space-y-4"><header className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-app-xl font-bold">{t(key(section))}</h1><ContentAdminLink/></header>
 {section==='library'&&<><Link to="/library" className={button}>{t(key('bundledLibrary'))}</Link><label>{t(key('category'))}<select aria-label={t(key('category'))} className={field} value={category} onChange={e=>setCategory(e.target.value)}><option value="">{t(key('allCategories'))}</option>{categories.map(c=><option key={c} value={c}>{t(key('cat_'+c))}</option>)}</select></label></>}
 {tabs.length>1&&<nav className="flex flex-wrap gap-2 rounded-xl bg-surface-light p-2">{tabs.map(k=><button key={k} className={button+(kind===k?' !bg-saffron font-bold':'')} aria-pressed={kind===k} onClick={()=>setSelected(k)}>{t(key(k))}</button>)}</nav>}
 {privateTab?(isOffline?<p>{t(key('online'))}</p>:!ready?<p>{t('common.loading')}</p>:session?<ContentListView key={kind+session.access_token} kind={kind} token={session.access_token}/>:<div className={panel}><p>{t(key('privateSabha'))}</p><Link to="/register" className={button}>{t('verified.signIn')}</Link></div>)
 :<ContentListView key={kind+(albumId??'')+category} kind={kind} parentId={albumId} category={category}/>}
 </section>;
}

export function ContentAdminLink(){
 const {t}=useLanguage();const {session}=useVerifiedSession();const {isOffline}=useOffline();const token=session?.access_token;const [allowed,setAllowed]=useState<string|null>(null);
 useEffect(()=>{let live=true;setAllowed(null);if(token&&!isOffline)contentApi.access(token).then(a=>{if(live&&kinds.some(k=>canManage(a,k)))setAllowed(token);},()=>null);return()=>{live=false;};},[token,isOffline]);
 return token&&allowed===token&&!isOffline?<Link to="/content-admin" className={button}>{t(key('manage'))}</Link>:null;
}
