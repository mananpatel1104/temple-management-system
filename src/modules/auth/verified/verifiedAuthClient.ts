import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env, verifiedAuthPreview } from '@config/env';
import { functionsClient } from '@shared/lib/functionsClient';

let client: SupabaseClient | undefined;

export function getVerifiedAuthClient() {
  if (!verifiedAuthPreview) throw new Error('Account preview is disabled.');
  if(client) return client;
  client = createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: {
      flowType: 'pkce',
      storageKey: 'ssm.verified.auth.v1',
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  let lastUser:string|null = null;
  client.auth.onAuthStateChange((event, next) => {
    const current=next?.user.id??null;
    if(event==='SIGNED_OUT'||(lastUser&&current!==lastUser)){
      try{localStorage.removeItem('ssm.verified.inbox.v1');}catch{/* unavailable */}
      if('serviceWorker' in navigator)void navigator.serviceWorker.getRegistration().then(r=>r?.pushManager?.getSubscription()).then(s=>s?.unsubscribe()).catch(()=>null);
    }
    lastUser=current;
  });
  return client;
}

export function accountRedirect(recovery = false): string {
  const base = new URL(import.meta.env.BASE_URL, window.location.origin);
  const redirect = new URL('register', base);
  if (recovery) redirect.searchParams.set('recovery', '1');
  return redirect.toString();
}

export type VerifiedProfile = { member_id: string; full_name: string; preferred_language: string };
export const verifiedAccount = {
  read: (token: string) => functionsClient.post<{ profile: VerifiedProfile | null }>('verified-account', { action: 'read' }, token),
  create: (token: string, name: string, mobile: string, language: string) =>
    functionsClient.post<{ profile: VerifiedProfile }>('verified-account', {
      action: 'create', fullName: name, mobileNumber: mobile || null, preferredLanguage: language,
    }, token),
};
