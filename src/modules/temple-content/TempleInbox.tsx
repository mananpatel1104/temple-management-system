import {useEffect,useState,useRef,useCallback} from 'react';
import {Link} from 'react-router-dom';
import {useLanguage} from '@app/providers/LanguageProvider';
import {useOffline} from '@app/providers/OfflineProvider';
import {useVerifiedSession} from '@modules/daily-thal/hooks/useVerifiedSession';
import {functionsClient} from '@shared/lib/functionsClient';
import {encryptSnapshot,decryptSnapshot,notificationScope,type NotificationEnvelope} from '@offline/notificationVault';
import type {Session} from '@supabase/supabase-js';
import type {TranslationKey} from '@i18n/i18n.config';
import {button,primary,field,panel} from './contentUi';
const k=(s:string)=>('content.'+s) as TranslationKey;
const cats=['festival','thal','sabha','announcements','darshan'];
type Notice={id:string;category:string;event_key:string;target_date:string;created_at:string;read_at:string|null};
type Preferences={categories:string[];quiet_start:string;quiet_end:string;push_enabled:boolean};
const vaultKey='ssm.verified.inbox.v1';
const deviceKey='ssm.verified.inbox.device.v1';
function device(){let v=localStorage.getItem(deviceKey);if(!v){v=crypto.randomUUID()+crypto.randomUUID();localStorage.setItem(deviceKey,v);}return v;}
const call=<T,>(token:string,body:Record<string,unknown>)=>functionsClient.post<T>('temple-notify',body,token);
const destination:Record<string,string>={festival:'/calendar',thal:'/thal',sabha:'/sabha',announcements:'/announcements',darshan:'/darshan'};
function readVault():NotificationEnvelope|null{try{return JSON.parse(localStorage.getItem(vaultKey)??'null');}catch{return null;}}
async function subscription(){
 if(!('serviceWorker'in navigator)||!('PushManager'in window)||!('Notification'in window))throw Error('push_unavailable');
 const r=await navigator.serviceWorker.getRegistration();
 if(!r?.active)throw Error('push_unavailable');return r;
}
async function pushOn(token:string){
 const r=await subscription();const {key}=await call<{key:string|null}>(token,{action:'public_key'});
 if(!key||await Notification.requestPermission()!=='granted')throw Error('push_unavailable');
 const bytes=Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(key.length/4)*4,'=')),c=>c.charCodeAt(0));
 const s=await r.pushManager.getSubscription()??await r.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes});
 await call(token,{action:'subscribe',endpoint:s.endpoint});
}
async function pushOff(token:string){const r=await subscription();const s=await r.pushManager.getSubscription();if(s){await call(token,{action:'unsubscribe',endpoint:s.endpoint});await s.unsubscribe();}}
function InboxWorkspace({session,offline}:{session:Session;offline:boolean}){
 const {t}=useLanguage();const token=session.access_token;
 const [items,setItems]=useState<Notice[]>([]);const [prefs,setPrefs]=useState<Preferences|null>(null);const [tab,setTab]=useState<'inbox'|'preferences'>('inbox');const [error,setError]=useState('');const [notice,setNotice]=useState('');const [busy,setBusy]=useState(false);const [ready,setReady]=useState(false);const [pass,setPass]=useState('');const [confirm,setConfirm]=useState('');const [unlocked,setUnlocked]=useState(false);const [retry,setRetry]=useState(0);const gate=useRef(0);const invalidate=useCallback(()=>{gate.current++;},[]);
 useEffect(()=>{const id=++gate.current;setItems([]);setPrefs(null);setUnlocked(false);setPass('');setConfirm('');setReady(false);setError('');setNotice('');
  if(!offline)Promise.all([call<{notifications:Notice[]}>(token,{action:'inbox'}),call<Preferences>(token,{action:'preferences'})]).then(([r,p])=>{if(id===gate.current){setItems(r.notifications);setPrefs(p);setReady(true);}},()=>{if(id===gate.current)setError('loadError');});
  return invalidate;
 },[token,offline,retry,invalidate]);
 useEffect(()=>{if(!offline)return;const timer=window.setInterval(()=>{const envelope=readVault();if(!envelope||envelope.expiresAt<=Date.now()){setUnlocked(false);setItems([]);}},10000);return()=>clearInterval(timer);},[offline]);
 const secure=async(open:boolean)=>{setBusy(true);setError('');setNotice('');const id=gate.current;
  try{
   const scope=await notificationScope(session.user.id,device(),false);
   if(open){const env=readVault();if(!env)throw Error();const data=await decryptSnapshot<Notice[]>(env,pass,scope);if(id===gate.current){setItems(data);setUnlocked(true);}}
   else{if(pass!==confirm||pass.length<12)throw Error();const env=await encryptSnapshot(items,pass,scope,Math.min(session.expires_at?session.expires_at*1000:Date.now()+3600000,Date.now()+86400000));if(id===gate.current){localStorage.setItem(vaultKey,JSON.stringify(env));setNotice('offlineSaved');}}
  }catch{if(id===gate.current)setError('vaultError');}finally{if(id===gate.current){setPass('');setConfirm('');setBusy(false);}}
 };
 const changePrefs=async(push?:boolean)=>{if(!prefs||offline)return;setBusy(true);setError('');try{
  if(push===true)await pushOn(token);else if(push===false)await pushOff(token).catch(()=>undefined);
  const enabled=push??prefs.push_enabled;
  await call(token,{action:'save_preferences',categories:prefs.categories,quietStart:prefs.quiet_start.slice(0,5),quietEnd:prefs.quiet_end.slice(0,5),pushEnabled:enabled});
  setPrefs({...prefs,push_enabled:enabled});setNotice('saved');
 }catch{setError(push!==undefined?'push_unavailable':'saveError');}finally{setBusy(false);}};
 const mark=async(id:string)=>{try{await call(token,{action:'read',id});setItems(old=>old.map(x=>x.id===id?{...x,read_at:new Date().toISOString()}:x));}catch{setError('saveError');}};
 return <div className="space-y-4">
 {offline?<div className={panel+' space-y-3'}><p>{t(k('offlineInbox'))}</p>{unlocked?<button className={button} onClick={()=>{setItems([]);setUnlocked(false);}}>{t(k('lock'))}</button>:<><label>{t(k('passphrase'))}<input className={field} type="password" value={pass} onChange={e=>setPass(e.target.value)}/></label><button className={primary} disabled={busy||!readVault()} onClick={()=>void secure(true)}>{t(k('unlock'))}</button></>}</div>:<div className="flex gap-2"><button className={button} onClick={()=>setTab('inbox')}>{t(k('inbox'))}</button><button className={button} onClick={()=>setTab('preferences')}>{t(k('preferences'))}</button><button className={button} onClick={()=>setRetry(n=>n+1)}>{t('admin.refresh')}</button></div>}
 {error&&<p role="alert" className="text-danger">{t(k(error))}</p>}{notice&&<p role="status">{t(k(notice))}</p>}
 {!offline&&tab==='preferences'&&prefs&&<div className={panel+' space-y-4'}><h2 className="font-bold">{t(k('preferences'))}</h2>
 {cats.map(c=><label key={c} className="flex gap-2 items-center"><input type="checkbox" checked={prefs.categories.includes(c)} onChange={e=>setPrefs({...prefs,categories:e.target.checked?[...prefs.categories,c]:prefs.categories.filter(x=>x!==c)})}/>{t(k('notify_'+c))}</label>)}
 <div className="grid sm:grid-cols-2 gap-3"><label>{t(k('quietStart'))}<input className={field} type="time" value={prefs.quiet_start.slice(0,5)} onChange={e=>setPrefs({...prefs,quiet_start:e.target.value})}/></label><label>{t(k('quietEnd'))}<input className={field} type="time" value={prefs.quiet_end.slice(0,5)} onChange={e=>setPrefs({...prefs,quiet_end:e.target.value})}/></label></div>
 <p className="text-app-sm text-text-secondary">{t(k('quietHelp'))}</p>
 <button className={primary} disabled={busy} onClick={()=>void changePrefs()}>{t('common.save')}</button><div><button className={button} disabled={busy} onClick={()=>void changePrefs(!prefs.push_enabled)}>{t(k(prefs.push_enabled?'pushOff':'pushOn'))}</button></div>
 <p className="text-app-sm">{t(k('pushHelp'))}</p></div>}
 {(offline&&unlocked||!offline&&tab==='inbox'&&ready)&&<><section className="space-y-3">{items.map(n=><article className={panel+(n.read_at?' opacity-75':'')} key={n.id}><h2 className="font-semibold">{t(k('notify_'+n.category))}</h2><p className="text-app-sm text-text-secondary">{n.target_date}</p><div className="mt-3 flex gap-2 flex-wrap">{!offline&&<><Link className={button} to={destination[n.category]??'/home'}>{t(k('open'))}</Link>{!n.read_at&&<button className={button} onClick={()=>void mark(n.id)}>{t(k('markRead'))}</button>}</>}</div></article>)}{!items.length&&<p>{t(k('empty'))}</p>}</section>
 {!offline&&<div className={panel+' space-y-3'}><h2 className="font-bold">{t(k('savePrivate'))}</h2><p className="text-app-sm">{t(k('vaultHelp'))}</p><label>{t(k('passphrase'))}<input className={field} type="password" value={pass} onChange={e=>setPass(e.target.value)}/></label><label>{t(k('confirmPassphrase'))}<input className={field} type="password" value={confirm} onChange={e=>setConfirm(e.target.value)}/></label><button className={primary} disabled={busy||pass.length<12||pass!==confirm} onClick={()=>void secure(false)}>{t(k('saveOffline'))}</button><button className={button} onClick={()=>{localStorage.removeItem(vaultKey);setNotice('offlineDeleted');}}>{t(k('removeOffline'))}</button></div>}</>}
 {!offline&&!ready&&!error&&<p role="status">{t('common.loading')}</p>}
 </div>;
}
export function TempleInbox(){const {t}=useLanguage();const {session,ready}=useVerifiedSession();const {isOffline}=useOffline();return <section className="space-y-4"><h1 className="text-app-xl font-bold">{t(k('inbox'))}</h1>{!ready?<p>{t('common.loading')}</p>:session?<InboxWorkspace key={session.user.id+session.access_token+String(isOffline)} session={session} offline={isOffline}/>:<Link className={button} to="/register">{t('verified.signIn')}</Link>}</section>;}
