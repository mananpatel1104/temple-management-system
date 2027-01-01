import { getSupabaseAdmin } from '../_shared/supabaseAdmin.ts';
import { jsonError, jsonSuccess } from '../_shared/response.ts';
import { corsHeaders } from '../_shared/cors.ts';
import { verifiedSessionClaims } from '../_shared/verifiedSessionClaims.ts';

const actions = ['summary','read','history','family_save','assignment','link','unlink','replacement','clear_replacement','record_yesterday'];
const uuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const text = (v: unknown, limit: number): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= limit;
function date(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  try { return new Date(v + 'T00:00:00Z').toISOString().slice(0,10) === v; } catch { return false; }
}
const phone = (v: unknown): v is string => typeof v === 'string' && v.length <= 32 && /^\+?[0-9]{8,15}$/.test(v.replace(/[ ()-]/g,''));
const offering = (v: unknown) => typeof v === 'string' && ['morning','evening','both'].includes(v);
const optionalDisplay=(v:unknown)=>v===undefined||v===null||typeof v==='string'&&v.length<=80;
const optionalPhone = (v: unknown) => v === null || v === '' || v === undefined || phone(v);

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response(null,{headers:corsHeaders});
  if (request.method !== 'POST') return jsonError('Method not allowed.','400',405);
  if (['VERIFIED_ACCOUNT_PREVIEW','OWNER_ACCESS_PREVIEW','ADMIN_PERMISSIONS_PREVIEW','THAL_PREVIEW']
      .some(flag => Deno.env.get(flag) !== 'enabled')) return jsonError('Thal preview unavailable.','403');
  try {
    const bearer=request.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
    if (!bearer) return jsonError('Sign in required.','401');
    const admin=getSupabaseAdmin();
    const {data:{user},error:authError}=await admin.auth.getUser(bearer);
    if(authError||!user||user.role!=='authenticated'||!user.email||!user.email_confirmed_at)
      return jsonError('Verified email required.','401');
    const claims=verifiedSessionClaims(bearer,user.id);
    if(!claims)return jsonError('Valid session required.','401');
    const raw:unknown=await request.json().catch(()=>null);
    if(!raw||typeof raw!=='object'||Array.isArray(raw))return jsonError('Invalid request.');
    const b=raw as Record<string,unknown>;
    if(typeof b.action!=='string'||!actions.includes(b.action))return jsonError('Invalid action.');
    const input:Record<string,unknown>={};
    switch(b.action){
      case 'summary': break;
      case 'read':
        if(b.month!==undefined){if(!date(b.month)||!b.month.endsWith('-01'))return jsonError('Invalid month.');input.month=b.month;}
        break;
      case 'history':
        if(b.offset!==undefined){if(typeof b.offset!=='number'||!Number.isInteger(b.offset)||b.offset<0||b.offset>1000000)return jsonError('Invalid offset.');input.offset=b.offset;}
        break;
      case 'family_save':
        if((b.familyId!==null&&!uuid(b.familyId))||!text(b.familyName,100)||!text(b.contactName,100)||
          !optionalDisplay(b.displayName)||!phone(b.mobile)||!optionalPhone(b.alternateMobile)||typeof b.active!=='boolean')return jsonError('Invalid family details.');
        Object.assign(input,{familyId:b.familyId,familyName:b.familyName,contactName:b.contactName,mobile:b.mobile,alternateMobile:b.alternateMobile??null,active:b.active});
        if(b.displayName!==undefined)input.displayName=b.displayName;
        break;
      case 'assignment':
        if(typeof b.day!=='number'||!Number.isInteger(b.day)||b.day<1||b.day>31||(b.familyId!==null&&!uuid(b.familyId)))return jsonError('Invalid assignment.');
        Object.assign(input,{day:b.day,familyId:b.familyId});break;
      case 'link':case 'unlink':
        if(!claims.fresh)return jsonError('Recent authenticator verification required.','403');
        if(!uuid(b.familyId)||!text(b.memberId,100))return jsonError('Invalid family link.');
        Object.assign(input,{familyId:b.familyId,memberId:b.memberId});break;
      case 'replacement':case 'record_yesterday':
        if(!date(b.date)||!offering(b.offering)||!text(b.name,100)||!optionalDisplay(b.displayName)||!optionalPhone(b.mobile))return jsonError('Invalid replacement.');
        Object.assign(input,{date:b.date,offering:b.offering,name:b.name,mobile:b.mobile??null});if(b.displayName!==undefined)input.displayName=b.displayName;break;
      case 'clear_replacement':
        if(!date(b.date)||!offering(b.offering))return jsonError('Invalid date or offering.');
        Object.assign(input,{date:b.date,offering:b.offering});break;
    }
    const {data,error}=await admin.rpc('thal_preview',{
      p_actor:user.id,p_session:claims.sessionId,p_owner_mfa:claims.mfa,p_owner_fresh:claims.fresh,p_action:b.action,p_input:input,
    });
    if(error)return jsonError('Thal request denied or unavailable.',error.code==='42501'?'403':error.code==='P0001'||error.code==='P0002'?'409':'500');
    return jsonSuccess(data);
  }catch{return jsonError('Unable to complete request.','500');}
});
