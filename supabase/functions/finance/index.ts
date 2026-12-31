import { getSupabaseAdmin } from '../_shared/supabaseAdmin.ts';
import { jsonError, jsonSuccess } from '../_shared/response.ts';
import { corsHeaders } from '../_shared/cors.ts';
import { verifiedSessionClaims } from '../_shared/verifiedSessionClaims.ts';

const maxImage=3*1024*1024;
const maxBody=Math.ceil(maxImage*4/3)+2048;
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const date=(v:unknown):v is string=>{
 if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;
 try{return new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;}catch{return false;}
};
const optionalDate=(v:unknown)=>v===undefined||v===null||date(v);
const optional=(v:unknown,max:number)=>v===undefined||v===null||(typeof v==='string'&&v.length<=max);
const integer=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
const choices:Record<string,string[]>={opening:['opening'],income:['donation','other_income'],expense:['puja','festival','utilities','maintenance','food','supplies','other_expense'],daanpeti:['daanpeti']};
const safeErrors=new Set(['opening_required','opening_exists','before_opening','negative_balance','ledger_limit','invalid_range','report_limit','invalid_entry','stale_entry','reason_required','no_receipt','invalid_receipt']);
function mapError(error:{code?:string;message?:string}) {
 if(error.code==='42501')return jsonError('access_denied','403');
 if(error.message&&safeErrors.has(error.message))return jsonError(error.message,'409');
 if(['23514','23502','23505','22P02','22007','22003'].includes(error.code??''))return jsonError('invalid_entry','409');
 return jsonError('request_unavailable','500');
}
function imageBytes(input:unknown,mime:unknown):Uint8Array|null {
 if(typeof input!=='string'||input.length===0||input.length>Math.ceil(maxImage*4/3)||!/^[A-Za-z0-9+/]+={0,2}$/.test(input)||input.length%4!==0)return null;
 if(mime!=='image/jpeg'&&mime!=='image/png')return null;
 try{
  const raw=atob(input),bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
  if(bytes.length===0||bytes.length>maxImage)return null;
  const valid=mime==='image/jpeg'?bytes[0]===255&&bytes[1]===216&&bytes[2]===255:
    [137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v);
  return valid?bytes:null;
 }catch{return null;}
}
function encodeBytes(bytes:Uint8Array) {
 let raw='';
 for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return btoa(raw);
}
Deno.serve(async request=>{
 if(request.method==='OPTIONS')return new Response(null,{headers:corsHeaders});
 if(request.method!=='POST')return jsonError('invalid_action','400',405);
 if(['VERIFIED_ACCOUNT_PREVIEW','OWNER_ACCESS_PREVIEW','ADMIN_PERMISSIONS_PREVIEW','FINANCE_PREVIEW'].some(flag=>Deno.env.get(flag)!=='enabled'))return jsonError('access_denied','403');
 try{
  const bearer=request.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if(!bearer)return jsonError('access_denied','401');
  const admin=getSupabaseAdmin();
  const {data:{user},error:authError}=await admin.auth.getUser(bearer);
  if(authError||!user||user.role!=='authenticated'||!user.email||!user.email_confirmed_at)return jsonError('access_denied','401');
  const claims=verifiedSessionClaims(bearer,user.id);
  if(!claims)return jsonError('access_denied','401');
  if(Number(request.headers.get('content-length')??0)>maxBody)return jsonError('invalid_receipt','400',413);
  const raw=await request.text();
  if(raw.length>maxBody)return jsonError('invalid_receipt','400',413);
  let parsed:unknown;try{parsed=JSON.parse(raw);}catch{return jsonError('invalid_entry');}
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))return jsonError('invalid_entry');
  const b=parsed as Record<string,unknown>;
  if(typeof b.action!=='string')return jsonError('invalid_action');
  const input:Record<string,unknown>={};
  const call=(action:string,body:Record<string,unknown>)=>admin.rpc('finance_preview',{p_actor:user.id,p_session:claims.sessionId,p_owner_mfa:claims.mfa,p_action:action,p_input:body});
  switch(b.action){
   case 'access':case 'summary':break;
   case 'read':case 'report':
    if(!optionalDate(b.from)||!optionalDate(b.to)||(b.offset!==undefined&&!integer(b.offset,0,1000000)))return jsonError('invalid_range');
    Object.assign(input,{from:b.from??null,to:b.to??null,offset:b.offset??0});break;
   case 'history':
    if((b.entryId!==undefined&&b.entryId!==null&&!uuid(b.entryId))||(b.offset!==undefined&&!integer(b.offset,0,1000000)))return jsonError('invalid_entry');
    Object.assign(input,{entryId:b.entryId??null,offset:b.offset??0});break;
   case 'create':case 'correct': {
    if(!uuid(b.entryId)||typeof b.kind!=='string'||!Object.hasOwn(choices,b.kind)||
     typeof b.category!=='string'||!choices[b.kind]!.includes(b.category)||!date(b.date)||!integer(b.amountPaise,b.kind==='opening'?0:1,100000000000)||
     !optional(b.donor,100)||!optional(b.people,500)||!optional(b.notes,1000)||
     (b.kind!=='income'&&!!b.donor)||(b.kind!=='daanpeti'&&!!b.people)||
     (b.kind==='daanpeti'&&!(typeof b.people==='string'&&b.people.trim()))||(b.kind==='expense'&&!(typeof b.notes==='string'&&b.notes.trim())))return jsonError('invalid_entry');
    if(b.action==='correct'&&(!integer(b.revision,1,2147483646)||typeof b.reason!=='string'||!b.reason.trim()||b.reason.length>300))return jsonError('reason_required');
    Object.assign(input,{entryId:b.entryId,kind:b.kind,category:b.category,date:b.date,amountPaise:b.amountPaise,donor:b.donor??null,people:b.people??null,notes:b.notes??null});
    if(b.action==='correct')Object.assign(input,{revision:b.revision,reason:b.reason});break;
   }
   case 'void':
    if(!uuid(b.entryId)||!integer(b.revision,1,2147483646)||typeof b.reason!=='string'||!b.reason.trim()||b.reason.length>300)return jsonError('reason_required');
    Object.assign(input,{entryId:b.entryId,revision:b.revision,reason:b.reason});break;
   case 'receipt_upload': {
    if(!uuid(b.entryId)||!integer(b.revision,1,2147483646))return jsonError('invalid_entry');
    const bytes=imageBytes(b.image,b.mime);
    if(!bytes)return jsonError('invalid_receipt');
    const mime=b.mime as 'image/jpeg'|'image/png';
    const prepared=await call('receipt_prepare',{entryId:b.entryId,revision:b.revision});
    if(prepared.error)return mapError(prepared.error);
    if(!prepared.data||prepared.data.ready!==true)return jsonError('receipt_unavailable','500');
    const path=b.entryId+'/'+crypto.randomUUID()+'.'+(mime==='image/jpeg'?'jpg':'png');
    const bucket=admin.storage.from('finance-receipts');
    const {error:storageError}=await bucket.upload(path,bytes,{contentType:mime,upsert:false,cacheControl:'0'});
    if(storageError)return jsonError('receipt_unavailable','500');
    // Authorize and check the revision again after the upload. On a definite rejection,
    // remove only this new object. On an uncertain failure retain the private object for
    // reconciliation; never risk deleting an object already referenced by committed history.
    const attached=await call('receipt_attach',{entryId:b.entryId,revision:b.revision,path,mime});
    if(attached.error){
     if(attached.error.code==='42501'||attached.error.code==='P0001'||attached.error.code==='23514'||attached.error.code==='23505')await bucket.remove([path]).catch(()=>null);
     return mapError(attached.error);
    }
    return jsonSuccess(attached.data);
   }
   case 'receipt_get': {
    if(!uuid(b.entryId)||(b.revision!==undefined&&!integer(b.revision,1,2147483647)))return jsonError('invalid_entry');
    const authorized=await call('receipt_get',{entryId:b.entryId,revision:b.revision??null});
    if(authorized.error)return mapError(authorized.error);
    const {path,mime}=authorized.data as {path:string;mime:string};
    if(typeof path!=='string'||!path.startsWith(b.entryId+'/')||!['image/jpeg','image/png'].includes(mime))return jsonError('receipt_unavailable','500');
    const {data,error}=await admin.storage.from('finance-receipts').download(path);
    if(error||!data||data.size>maxImage||data.size===0)return jsonError('receipt_unavailable','500');
    // No signed/public URL; only return bytes through this authenticated no-store endpoint.
    const encoded=encodeBytes(new Uint8Array(await data.arrayBuffer()));
    if(!imageBytes(encoded,mime))return jsonError('receipt_unavailable','500');
    return jsonSuccess({image:encoded,mime});
   }
   default:return jsonError('invalid_action');
  }
  const {data,error}=await call(b.action,input);
  if(error)return mapError(error);
  return jsonSuccess(data);
 }catch{return jsonError('request_unavailable','500');}
});
