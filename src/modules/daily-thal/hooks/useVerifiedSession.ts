import { useEffect,useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { getVerifiedAuthClient } from '@modules/auth/verified/verifiedAuthClient';
import { verifiedAuthPreview } from '@config/env';
export function useVerifiedSession() {
  const [session,setSession]=useState<Session|null>(null);
  const [ready,setReady]=useState(!verifiedAuthPreview);
  useEffect(()=>{
    if(!verifiedAuthPreview)return;
    const {data:{subscription}}=getVerifiedAuthClient().auth.onAuthStateChange((_event,next)=>{setSession(next);setReady(true);});
    return ()=>subscription.unsubscribe();
  },[]);
  return {session,ready};
}
