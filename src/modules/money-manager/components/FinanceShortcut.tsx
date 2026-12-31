import { useEffect,useState } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '@app/providers/LanguageProvider';
import { useOffline } from '@app/providers/OfflineProvider';
import { useVerifiedSession } from '@modules/daily-thal/hooks/useVerifiedSession';
import { functionsClient } from '@shared/lib/functionsClient';
export function FinanceShortcut() {
 const {session}=useVerifiedSession();
 const {isOffline}=useOffline();const {t}=useLanguage();
 const token=session?.access_token;
 const [allowed,setAllowed]=useState<string|null>(null);
 useEffect(()=>{
  let active=true;setAllowed(null);
  if(token&&!isOffline)functionsClient.post<{allowed:boolean}>('finance',{action:'access'},token)
   .then(r=>{if(active&&r.allowed)setAllowed(token);},()=>{if(active)setAllowed(null);});
  return()=>{active=false;};
 },[token,isOffline]);
 if(!token||isOffline||allowed!==token)return null;
 return <Link to="/money" className="block rounded-xl border border-saffron/50 px-4 py-3 text-center font-semibold">{t('finance.open')}</Link>;
}
