import {useEffect,useState} from 'react';
import {useOffline} from '@app/providers/OfflineProvider';
import {useVerifiedSession} from '@modules/daily-thal/hooks/useVerifiedSession';
import {thalService} from '@modules/daily-thal/services/thalService';
import {functionsClient} from '@shared/lib/functionsClient';
import {contentApi} from './contentService';
import {authorizedTiles,type ServiceAccess} from './serviceAccess';
/** URLs are conveniences only; every actual operation retains its server guard. */
export function useServiceTiles(){
 const {session}=useVerifiedSession();const token=session?.access_token;const {isOffline}=useOffline();
 const [result,setResult]=useState<{token:string;access:ServiceAccess}|null>(null);
 useEffect(()=>{
  let live=true,sequence=0;setResult(null);
  if(!token||isOffline)return;
  const load=async()=>{
   const seq=++sequence;
   const [thal,finance,owner,content]=await Promise.all([
    thalService.summary(token).then(()=>true,()=>false),
    functionsClient.post<{allowed:boolean}>('finance',{action:'access'},token).then(r=>r.allowed===true,()=>false),
    functionsClient.post<{accessGranted:boolean}>('owner-access',{action:'check'},token).then(r=>r.accessGranted===true,()=>false),
    contentApi.access(token).then(r=>r,()=>null)
   ]);
   if(live&&seq===sequence)setResult({token,access:{thal,finance,owner,content}});
  };
  void load();const timer=window.setInterval(load,60000);window.addEventListener('focus',load);
  return()=>{live=false;clearInterval(timer);window.removeEventListener('focus',load);};
 },[token,isOffline]);
 return token&&!isOffline&&result?.token===token?authorizedTiles(result.access):[];
}
