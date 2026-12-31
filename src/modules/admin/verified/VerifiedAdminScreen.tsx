import {templeContentPreview} from '@config/env';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {UiIcon,type IconName} from '@app/layout/UiIcon';
import type {TranslationKey} from '@i18n/i18n.config';
import type { Session } from '@supabase/supabase-js';
import { useLanguage } from '@app/providers/LanguageProvider';
import { useOffline } from '@app/providers/OfflineProvider';
import { getVerifiedAuthClient } from '@modules/auth/verified/verifiedAuthClient';
import { ApiError, functionsClient } from '@shared/lib/functionsClient';
import { permissionLabels } from './permissionLabels';

type Member = { member_id: string; full_name: string; account_status: 'active' | 'locked' | 'suspended'; permissions: string[] };
type Directory = { members: Member[]; total: number; catalog: string[] };
type Entry = { change_id: number; actor_member_id: string; target_member_id: string; permission_key: string; action: 'grant' | 'revoke'; changed_at: string };
type History = { entries: Entry[]; total: number };
type LoadResult = { key: string; data?: Directory | History; denied?: boolean };
const btn = 'rounded-xl border border-black/15 px-4 py-2.5 text-app-sm font-semibold dark:border-white/15 disabled:opacity-50';
const panel = 'ssm-card';
const input = 'w-full rounded-xl border border-black/15 bg-surface-light px-4 py-3 text-text-primary dark:border-white/15 dark:bg-surface-dark';

function PermissionWorkspace({ token }: { token: string }) {
  const { t, language } = useLanguage();
  const [tab, setTab] = useState<'members' | 'history'>('members');
  const [searchText, setSearchText] = useState('');
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<LoadResult | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const key = JSON.stringify([tab, search, offset, retry]);
  const current = result?.key === key ? result : null;
  const directory = current?.data && 'members' in current.data ? current.data : null;
  const history = current?.data && 'entries' in current.data ? current.data : null;
  const member = directory?.members.find(m => m.member_id === selected);
  useEffect(() => {
    let active = true;
    const request = tab === 'members'
      ? functionsClient.post<Directory>('admin-permissions', { action: 'directory', search, offset }, token)
      : functionsClient.post<History>('admin-permissions', { action: 'history', offset }, token);
    request.then(data => { if (active) setResult({ key, data }); },
      e => { if (active) setResult({ key, denied: e instanceof ApiError && [401,403].includes(e.status) }); });
    return () => { active = false; };
  }, [token, tab, search, offset, key]);

  const searchSubmit = (e: FormEvent) => {
    e.preventDefault(); setSearch(searchText.trim()); setOffset(0);
    setSelected(null); setError(''); setNotice(''); setRetry(n => n + 1);
  };
  const change = async (permission: string, enabled: boolean) => {
    if (!member || busy || !permissionLabels[permission]) return;
    if (!window.confirm(t(enabled ? 'admin.confirmGrant' : 'admin.confirmRevoke') + '\n' +
      member.full_name + ' (' + member.member_id + ') — ' + t(permissionLabels[permission]))) return;
    setBusy(true); setNotice(''); setError('');
    try {
      const data = await functionsClient.post<{ changed: boolean; enabled: boolean }>('admin-permissions', {
        action: 'set', memberId: member.member_id, permission, enabled,
      }, token);
      if (data.enabled !== enabled) throw new Error('Unexpected response');
      setNotice(t(data.changed ? 'admin.saved' : 'admin.noChange'));
    } catch (e) {
      setError(t(e instanceof ApiError && [401,403].includes(e.status) ? 'admin.reauth' : 'admin.changeError'));
    } finally {
      // Never leave optimistic changes or stale private directory data visible.
      setResult(null); setRetry(n => n + 1); setBusy(false);
    }
  };
  const switchTab = (value: typeof tab) => {
    setTab(value); setOffset(0); setSelected(null); setNotice(''); setError('');
  };
  const total = directory?.total ?? history?.total ?? 0;
  const size = tab === 'members' ? 20 : 50;
  return <>
    {!current ? <p role="status">{t('common.loading')}</p> : !current.data ?
      <div className={panel}>
        <p role="alert">{t(current.denied ? 'admin.denied' : 'admin.loadError')}</p>
        <button className={btn+' mt-3'} onClick={() => setRetry(n => n + 1)}>{t('common.retry')}</button>
      </div> : <>
        <div className="flex flex-wrap gap-2" aria-label={t('admin.title')}>
          <button className={btn+(tab==='members'?' border-saffron bg-saffron/10':'')} aria-pressed={tab==='members'} disabled={busy} onClick={() => switchTab('members')}>{t('admin.members')}</button>
          <button className={btn+(tab==='history'?' border-saffron bg-saffron/10':'')} aria-pressed={tab==='history'} disabled={busy} onClick={() => switchTab('history')}>{t('admin.history')}</button>

          <button className={btn+' ml-auto'} disabled={busy} onClick={() => {setRetry(n => n + 1);setNotice('');setError('');}}>{t('admin.refresh')}</button>
        </div>
        {directory && <>
          <div className="grid grid-cols-2 gap-3">
            <div className={panel}><p className="text-app-sm text-text-secondary">{t('admin.matching')}</p><p className="mt-1 text-2xl font-bold">{directory.total}</p></div>
            <div className={panel}><p className="text-app-sm text-text-secondary">{t('admin.permissionTypes')}</p><p className="mt-1 text-2xl font-bold">{directory.catalog.length}</p></div>
          </div>
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
            <section className={panel+' space-y-3'}>
              <h2 className="font-semibold">{t('admin.members')}</h2>
              <form className="flex gap-2" onSubmit={searchSubmit}>
                <input className={input} value={searchText} onChange={e=>setSearchText(e.target.value)} maxLength={100} placeholder={t('admin.search')} aria-label={t('admin.search')}/>
                <button className={btn} disabled={busy}>{t('admin.find')}</button>
              </form>
              {directory.members.length===0 && <p className="text-app-sm text-text-secondary">{t('admin.empty')}</p>}
              {directory.members.map(m => <button key={m.member_id} disabled={busy} onClick={()=>{setSelected(m.member_id);setNotice('');setError('');}}
                aria-pressed={selected===m.member_id} className={'w-full rounded-xl border px-3 py-3 text-left '+(selected===m.member_id?'border-saffron bg-saffron/10':'border-black/10 dark:border-white/10')}>
                <span className="block break-words font-semibold">{m.full_name}</span>
                <span className="mt-1 block text-app-sm text-text-secondary">{m.member_id} · {t(m.account_status==='active'?'admin.active':'admin.inactive')} · {m.permissions.length} {t('admin.grants')}</span>
              </button>)}
            </section>
            <section className={panel+' space-y-3'}>
              {!member ? <p className="text-text-secondary">{t('admin.select')}</p> : <>
                <h2 className="break-words text-app-lg font-bold">{member.full_name}</h2>
                <p className="text-app-sm text-text-secondary">{member.member_id}</p>
                {member.account_status !== 'active' && <p role="status" className="text-app-sm">{t('admin.inactiveHelp')}</p>}
                <p className="text-app-sm text-text-secondary">{t('admin.explicit')}</p>
                {directory.catalog.map(permission => {
                  const label=permissionLabels[permission], enabled=member.permissions.includes(permission);
                  if (!label) return null;
                  return <label key={permission} className="flex items-center justify-between gap-4 rounded-xl border border-black/10 p-3 dark:border-white/10">
                    <span><span className="block font-medium">{t(label)}</span><span className="text-app-sm text-text-secondary">{t(enabled?'admin.granted':'admin.notGranted')}</span></span>
                    <input type="checkbox" className="h-6 w-6 shrink-0 accent-saffron" checked={enabled} disabled={busy || (!enabled && member.account_status !== 'active')}
                      aria-label={t(label)} onChange={()=>void change(permission,!enabled)}/>
                  </label>;
                })}
              </>}
            </section>
          </div>
        </>}
        {history && <section className={panel+' space-y-3'}>
          <h2 className="font-semibold">{t('admin.history')}</h2>
          {history.entries.length===0 && <p className="text-text-secondary">{t('admin.noHistory')}</p>}
          {history.entries.map(entry => <div key={entry.change_id} className="flex flex-wrap items-start justify-between gap-2 border-b border-black/10 pb-3 dark:border-white/10">
            <div><p className="font-semibold">{t(entry.action==='grant'?'admin.granted':'admin.revoked')} · {permissionLabels[entry.permission_key]?t(permissionLabels[entry.permission_key]!):entry.permission_key}</p>
              <p className="text-app-sm text-text-secondary">{entry.actor_member_id} → {entry.target_member_id}</p></div>
            <time dateTime={entry.changed_at} className="text-app-sm text-text-secondary">{new Date(entry.changed_at).toLocaleString(language,{timeZone:'Asia/Kolkata'})}</time>
          </div>)}
        </section>}
        {total>size && <div className="flex items-center justify-between gap-2">
          <button className={btn} disabled={busy || offset===0} onClick={()=>{setOffset(n=>Math.max(0,n-size));setSelected(null);}}>{t('admin.previous')}</button>
          <span className="text-app-sm">{offset+1}–{Math.min(offset+size,total)} / {total}</span>
          <button className={btn} disabled={busy || offset+size>=total} onClick={()=>{setOffset(n=>n+size);setSelected(null);}}>{t('admin.next')}</button>
        </div>}
      </>}
    {notice && <p role="status" className={panel}>{notice}</p>}
    {error && <p role="alert" className={panel+' text-danger'}>{error}</p>}
  </>;
}

const adminTiles:{to:string;label:TranslationKey;icon:IconName}[]=[
 {to:'/thal',label:'thalModule.title',icon:'thal'},{to:'/money',label:'finance.title',icon:'finance'},
 {to:'/administrator/permissions',label:'ui.permissions',icon:'shield'},
 ...(templeContentPreview?[
 {to:'/content-admin?kind=album',label:'nav.gallery',icon:'gallery'},
 {to:'/content-admin?kind=darshan',label:'content.darshan',icon:'darshan'},
 {to:'/content-admin?kind=panchang',label:'content.calendar',icon:'calendar'},
 {to:'/content-admin?kind=library',label:'content.library',icon:'library'},
 {to:'/content-admin?kind=yuva',label:'content.yuva',icon:'sabha'},
 {to:'/content-admin?kind=ladies',label:'content.ladies',icon:'sabha'},
 {to:'/content-admin?kind=announcement',label:'content.announcements',icon:'announcements'},
 {to:'/content-admin?kind=temple_info',label:'content.info',icon:'info'},
 {to:'/content-admin',label:'content.manage',icon:'settings'},
 ] as {to:string;label:TranslationKey;icon:IconName}[]:[]),
];
function AdminDashboard({token}:{token:string}){
 const {t}=useLanguage();const [allowed,setAllowed]=useState<boolean|null>(null);
 useEffect(()=>{let active=true;setAllowed(null);functionsClient.post<{accessGranted:boolean}>('owner-access',{action:'check'},token).then(r=>{if(active)setAllowed(r.accessGranted===true);},()=>{if(active)setAllowed(false);});return()=>{active=false;};},[token]);
 if(allowed===null)return <p role="status">{t('common.loading')}</p>;
 if(!allowed)return <div className="ssm-card"><p role="alert">{t('admin.denied')}</p><Link to="/register" className="ssm-action mt-3">{t('admin.account')}</Link></div>;
 return <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">{adminTiles.map(item=><Link to={item.to} className="ssm-card flex flex-col gap-3 justify-between min-h-[110px] hover:!border-saffron/60" key={item.to}><span className="ssm-tile-icon"><UiIcon name={item.icon}/></span><span className="flex items-center justify-between gap-1 font-semibold leading-snug break-words">{t(item.label)}<UiIcon name="chevron" size={18} className="shrink-0"/></span></Link>)}</div>;
}
export function VerifiedAdminScreen({permissionsOnly=false}:{permissionsOnly?:boolean}) {
  const { t } = useLanguage();
  const { isOffline } = useOffline();
  const [session, setSession] = useState<Session | null>(null);
  const [ready,setReady] = useState(false);
  useEffect(()=>{
    const { data:{ subscription } }=getVerifiedAuthClient().auth.onAuthStateChange((_event,next)=>{
      setSession(next);setReady(true);
    });
    return ()=>subscription.unsubscribe();
  },[]);
  return <section className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 py-2">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0"><h1 className="text-app-xl font-bold">{t(permissionsOnly?'ui.permissions':'admin.title')}</h1>{!templeContentPreview&&<p className="mt-1 text-app-sm text-text-secondary">{t('admin.preview')}</p>}</div>
      <Link className={btn} to="/register">{t('admin.account')}</Link>
    </header>
    {isOffline ? <p role="status">{t('admin.online')}</p> : !ready ? <p role="status">{t('common.loading')}</p> :
      session ? permissionsOnly?<PermissionWorkspace key={session.access_token} token={session.access_token}/>:<AdminDashboard key={session.access_token} token={session.access_token}/> : <p role="alert">{t('admin.denied')}</p>}
  </section>;
}
