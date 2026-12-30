import {getSupabaseAdmin} from '../_shared/supabaseAdmin.ts';
import {corsHeaders} from '../_shared/cors.ts';
import {jsonError,jsonSuccess} from '../_shared/response.ts';
import {verifiedSessionClaims} from '../_shared/verifiedSessionClaims.ts';
const categories=['festival','thal','sabha','announcements','darshan'];
const uuid=(v:unknown)=>typeof v==='string'&&/^[0-9a-f-]{36}$/i.test(v);
const isTime=(v:unknown)=>typeof v==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const enc=new TextEncoder();
const b64=(v:Uint8Array)=>btoa(String.fromCharCode(...v)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const encode=(v:unknown)=>b64(enc.encode(JSON.stringify(v)));
export function safePushEndpoint(v:unknown):v is string{
 if(typeof v!=='string'||v.length>2048)return false;
 try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.hash&&
 (['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com','push.services.mozilla.com'].includes(u.hostname)||/^[a-z0-9-]+\.notify\.windows\.com$/.test(u.hostname));}catch{return false;}
}
async function vapid(endpoint:string){
 const key=JSON.parse(Deno.env.get('TEMPLE_VAPID_PRIVATE_JWK')??'null');
 const publicKey=Deno.env.get('TEMPLE_VAPID_PUBLIC_KEY'),subject=Deno.env.get('TEMPLE_VAPID_SUBJECT');
 if(!key||!publicKey||!subject?.startsWith('mailto:'))throw Error('push_not_configured');
 const cryptoKey=await crypto.subtle.importKey('jwk',key,{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
 const token=encode({typ:'JWT',alg:'ES256'})+'.'+encode({aud:new URL(endpoint).origin,exp:Math.floor(Date.now()/1000)+3600,sub:subject});
 const sig=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},cryptoKey,enc.encode(token));
 return 'vapid t='+token+'.'+b64(new Uint8Array(sig))+', k='+publicKey;
}
async function equalSecret(candidate:string,expected:string){
 if(!candidate||!expected||expected.length<32)return false;
 const [a,b]=await Promise.all([crypto.subtle.digest('SHA-256',enc.encode(candidate)),crypto.subtle.digest('SHA-256',enc.encode(expected))]);
 let diff=0;new Uint8Array(a).forEach((x,i)=>{diff|=x^new Uint8Array(b)[i]!;});return diff===0;
}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers:corsHeaders});
 if(req.method!=='POST'||Deno.env.get('TEMPLE_NOTIFY_PREVIEW')!=='enabled')return jsonError('access_denied','403');
 try{
  const raw=await req.text();if(raw.length>15000)return jsonError('invalid_input');
  const b=JSON.parse(raw);if(!b||typeof b.action!=='string')return jsonError('invalid_input');
  const admin=getSupabaseAdmin();
  if(b.action==='dispatch'){
   const secret=Deno.env.get('TEMPLE_DISPATCH_SECRET')??'';
   if(!await equalSecret(req.headers.get('x-temple-dispatch')??'',secret))return jsonError('access_denied','403');
   // Never claim work until the secrets are valid. No private notification data in push payloads.
   await vapid('https://fcm.googleapis.com');
   const {data,error}=await admin.rpc('temple_notification_dispatch',{p_action:'claim',p_input:{}});
   if(error||!Array.isArray(data))return jsonError('request_unavailable','500');
   let sent=0;
   await Promise.all(data.map(async (job:{endpoint:string;device_id:string;notification_id:string})=>{
    let result='retry';
    try{
     if(!safePushEndpoint(job.endpoint))result='gone';
     else{
      const response=await fetch(job.endpoint,{method:'POST',headers:{Authorization:await vapid(job.endpoint),TTL:'3600',Urgency:'normal'},redirect:'error',signal:AbortSignal.timeout(8000)});
      if(response.ok){result='sent';sent++;}else if([404,410].includes(response.status))result='gone';
     }
    }catch{/* retry leased job */}
    await admin.rpc('temple_notification_dispatch',{p_action:'result',p_input:{deviceId:job.device_id,notificationId:job.notification_id,result}});
   }));
   return jsonSuccess({processed:data.length,sent});
  }
  const bearer=req.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if(!bearer)return jsonError('access_denied','401');
  const {data:{user},error:authError}=await admin.auth.getUser(bearer);
  if(authError||!user||user.role!=='authenticated'||!user.email_confirmed_at)return jsonError('access_denied','401');
  const claims=verifiedSessionClaims(bearer,user.id);if(!claims)return jsonError('access_denied','401');
  const input:Record<string,unknown>={};
  if(b.action==='save_preferences'){
   if(!Array.isArray(b.categories)||b.categories.length>5||!b.categories.every((x:unknown)=>categories.includes(String(x)))||!isTime(b.quietStart)||!isTime(b.quietEnd)||typeof b.pushEnabled!=='boolean')return jsonError('invalid_input');
   Object.assign(input,{categories:b.categories,quietStart:b.quietStart,quietEnd:b.quietEnd,pushEnabled:b.pushEnabled});
  }else if(['subscribe','unsubscribe'].includes(b.action)){
   if(!safePushEndpoint(b.endpoint))return jsonError('invalid_input');input.endpoint=b.endpoint;
  }else if(b.action==='read'){
   if(!uuid(b.id))return jsonError('invalid_input');input.id=b.id;
  }else if(!['inbox','preferences','public_key'].includes(b.action))return jsonError('invalid_action');
  const {data,error}=await admin.rpc('temple_notification_preview',{p_actor:user.id,p_session:claims.sessionId,p_action:b.action==='public_key'?'preferences':b.action,p_input:input});
  if(error)return jsonError(error.code==='42501'?'access_denied':'request_unavailable',error.code==='42501'?'403':'500');
  return jsonSuccess(b.action==='public_key'?{key:Deno.env.get('TEMPLE_VAPID_PUBLIC_KEY')??null}:data);
 }catch{return jsonError('request_unavailable','500');}
});
