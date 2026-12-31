import { useEffect, useState } from 'react';
import { useLanguage } from '@app/providers/LanguageProvider';
import { useOffline } from '@app/providers/OfflineProvider';
import { functionsClient } from '@shared/lib/functionsClient';
import { permissionLabels } from './permissionLabels';

export function MyPermissionSummary({ token }: { token: string }) {
  const { t } = useLanguage();
  const { isOffline } = useOffline();
  const [result,setResult]=useState<{token:string; permissions:string[]} | null>(null);
  useEffect(()=>{
    let active=true;
    setResult(null);
    if (!isOffline) functionsClient.post<{permissions:string[]}>('admin-permissions',{action:'mine'},token)
      .then(data=>{if(active)setResult({token,permissions:data.permissions});},()=>{if(active)setResult(null);});
    return ()=>{active=false;};
  },[token,isOffline]);
  const permissions=!isOffline && result?.token===token ? result.permissions.filter(p=>permissionLabels[p]) : [];
  if (!permissions.length) return null;
  return <section className="space-y-2 rounded-xl border border-black/10 p-3 dark:border-white/10">
    <h2 className="font-semibold">{t('admin.myAccess')}</h2>
    <p className="text-app-sm text-text-secondary">{t('admin.myAccessNote')}</p>
    <ul className="list-disc space-y-1 pl-5 text-app-sm">{permissions.map(p=><li key={p}>{t(permissionLabels[p]!)}</li>)}</ul>
  </section>;
}
