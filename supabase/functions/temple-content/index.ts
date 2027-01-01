import {getSupabaseAdmin} from '../_shared/supabaseAdmin.ts';
import {corsHeaders} from '../_shared/cors.ts';
import {jsonSuccess,jsonError} from '../_shared/response.ts';
import {verifiedSessionClaims} from '../_shared/verifiedSessionClaims.ts';

const kinds=['album','photo','video','darshan','festival','event','panchang','calendar_doc','library','ladies','yuva','yuva_recording','announcement','temple_info','live_darshan'];
const types=['image/jpeg','image/png','video/mp4','video/webm','application/pdf','audio/mpeg','audio/mp4','audio/ogg'];
const uuid=(v:unknown)=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const integer=(v:unknown,a:number,b:number)=>typeof v==='number'&&Number.isInteger(v)&&v>=a&&v<=b;
const str=(v:unknown,max:number)=>typeof v==='string'&&v.length<=max;
const date=(v:unknown)=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&v>='1900-01-01'&&v<='2200-12-31'&&!Number.isNaN(Date.parse(v))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const time=(v:unknown)=>typeof v==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
function url(v:unknown,host?:string[]){
 if(!str(v,1000))return false;
 try{const u=new URL(v as string);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&(!host||host.includes(u.hostname));}catch{return false;}
}
const yt=['youtube.com','www.youtube.com','youtu.be','m.youtube.com'];
export function validatedDetails(kind:string,value:unknown):Record<string,unknown>|null{
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const d=value as Record<string,unknown>,out:Record<string,unknown>={};
 const fields:Record<string,number>={body:30000,category:80,source:500,language:10,chapter:100,location:200,tithi:100,paksha:100,maas:100,significance:2000,history:10000,schedule:1000};
 for(const [k,max] of Object.entries(fields))if(d[k]!==undefined&&d[k]!==''){if(!str(d[k],max))return null;out[k]=(d[k] as string).trim();}
 // Per-kind allowlist prevents a private Meet link being put into a public URL field.
 const allowed:Record<string,string[]>={album:['body','category'],photo:['body','download'],video:['body'],darshan:['body','download'],
 festival:['body','source','significance','history','schedule','albumId'],event:['body','location','time','schedule','albumId'],
 panchang:['source','tithi','paksha','maas','sunrise','sunset'],calendar_doc:['source','category','body'],
 library:['body','category','language','chapter','source','url'],ladies:['body','location','time','weekly','exceptions'],
 yuva:['body','time','weekly','exceptions','url'],yuva_recording:['body','url'],announcement:['body'],temple_info:['body','source'],live_darshan:['body','url']};
 for(const k of ['time','sunrise','sunset'])if(d[k]!==undefined&&d[k]!==''){if(!time(d[k]))return null;out[k]=d[k];}
 if(d.weekly!==undefined){if(typeof d.weekly!=='boolean')return null;out.weekly=d.weekly;}
 if(d.exceptions!==undefined){if(!Array.isArray(d.exceptions)||d.exceptions.length>100||!d.exceptions.every(date))return null;out.exceptions=Array.from(new Set(d.exceptions));}
 if(d.download!==undefined){if(typeof d.download!=='boolean')return null;out.download=d.download;}
 if(d.albumId){if(!uuid(d.albumId))return null;out.albumId=d.albumId;}
 if(d.url){if(!url(d.url,kind==='yuva'?['meet.google.com']:yt))return null;out.url=d.url;}
 if(Object.keys(out).some(k=>!allowed[kind]?.includes(k)))return null;
 if(['festival','panchang','calendar_doc','library'].includes(kind)&&!out.source)return null;
 if(kind==='panchang'&&(!out.tithi||!out.paksha||!out.maas))return null;
 if(kind==='library'&&(!['aarti','ram-krishna-govind','nitya-niyam','janmangal','kirtans','granths','stotra-prarthana'].includes(String(out.category))||!['gu','hi','en','original'].includes(String(out.language))))return null;
 if(['ladies','yuva'].includes(kind)&&!out.time)return null;
 if(kind==='yuva'&&!out.url||kind==='yuva_recording'&&!out.url||kind==='ladies'&&!out.location)return null;
 return out;
}
const safe=new Set(['invalid_kind','invalid_input','invalid_album','invalid_asset','storage_budget','stale_record','invalid_action']);
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers:corsHeaders});
 if(req.method!=='POST'||Deno.env.get('TEMPLE_CONTENT_PREVIEW')!=='enabled')return jsonError('access_denied','403');
 try{
  const raw=await req.text();if(raw.length>110000)return jsonError('invalid_input');
  const b=JSON.parse(raw);if(!b||typeof b!=='object'||Array.isArray(b)||typeof b.action!=='string')return jsonError('invalid_input');
  const action=b.action,kind=b.kind;
  if(action!=='access'&&!kinds.includes(kind))return jsonError('invalid_kind');
  const publicRead=(action==='list'&&!['yuva','yuva_recording'].includes(kind))||action==='asset';
  const admin=getSupabaseAdmin();let actor:string|null=null,session:string|null=null,mfa=false;
  if(!publicRead){
   if(['VERIFIED_ACCOUNT_PREVIEW','OWNER_ACCESS_PREVIEW','ADMIN_PERMISSIONS_PREVIEW'].some(f=>Deno.env.get(f)!=='enabled'))return jsonError('access_denied','403');
   const bearer=req.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
   if(!bearer)return jsonError('access_denied','401');
   const {data:{user},error}=await admin.auth.getUser(bearer);
   if(error||!user||user.role!=='authenticated'||!user.email_confirmed_at)return jsonError('access_denied','401');
   const c=verifiedSessionClaims(bearer,user.id);if(!c)return jsonError('access_denied','401');
   actor=user.id;session=c.sessionId;mfa=c.mfa;
  }
  const input:Record<string,unknown>={kind};
  if(action==='list'||action==='manage_list'){
   if(b.offset!==undefined&&!integer(b.offset,0,100000)||b.year!==undefined&&b.year!==null&&!integer(b.year,1900,2200)||b.parentId&&!uuid(b.parentId)||b.search!==undefined&&!str(b.search,150))return jsonError('invalid_input');
   if(b.from&&!date(b.from)||b.to&&!date(b.to)||b.category&&!str(b.category,80))return jsonError('invalid_input');
   if(b.state!==undefined&&(action!=='manage_list'||!['active','archived'].includes(b.state)))return jsonError('invalid_input');
   if(b.state!==undefined)input.state=b.state;
   Object.assign(input,{offset:b.offset??0,year:b.year??null,parentId:b.parentId??null,search:b.search??'',from:b.from??null,to:b.to??null,category:b.category??null});
  }else if(action==='history'){
   if(!uuid(b.id)||b.offset!==undefined&&!integer(b.offset,0,100000))return jsonError('invalid_input');
   Object.assign(input,{id:b.id,offset:b.offset??0});
  }else if(['attendance_list','attendance_save'].includes(action)){
   if(kind!=='ladies'||!uuid(b.id)||action==='attendance_save'&&(!date(b.date)||!integer(b.count,0,10000)))return jsonError('invalid_input');
   Object.assign(input,{id:b.id,date:b.date,count:b.count});
  }else if(['create','edit','archive','restore','finalize','asset','manage_asset'].includes(action)){
   if(!uuid(b.id))return jsonError('invalid_input');input.id=b.id;
   if(!['create','asset','manage_asset'].includes(action)){if(!integer(b.revision,1,2147483646))return jsonError('invalid_input');input.revision=b.revision;}
   if(['create','edit'].includes(action)){
    if(!str(b.title,150)||!b.title.trim()||b.date&&!date(b.date)||(['album','photo','video','darshan','festival','event','panchang','calendar_doc','ladies','yuva','yuva_recording'].includes(kind)&&!date(b.date)))return jsonError('invalid_input');
    const d=validatedDetails(kind,b.details??{});if(!d)return jsonError('invalid_input');
    if(kind==='yuva'&&d.weekly&&new Date(b.date+'T00:00:00Z').getUTCDay()!==6)return jsonError('invalid_input');
    Object.assign(input,{title:b.title,date:b.date??null,details:d});
    if(action==='create'){
     if(b.parentId&&!uuid(b.parentId)||b.mime&&(!types.includes(b.mime)||!integer(b.bytes,1,20971520)))return jsonError('invalid_asset');
     Object.assign(input,{parentId:b.parentId??null,mime:b.mime??null,bytes:b.bytes??null});
    }
   }
  }else if(!['access','usage'].includes(action))return jsonError('invalid_action');
  const {data,error}=await admin.rpc('temple_content_preview',{p_actor:actor,p_session:session,p_mfa:mfa,p_action:action,p_input:input});
  if(error)return error.code==='42501'?jsonError('access_denied','403'):safe.has(error.message)?jsonError(error.message,'409'):jsonError('request_unavailable','500');
  if(action==='asset'||action==='manage_asset'){
   if(b.download===true&&!data.download)return jsonError('access_denied','403');
   const {data:asset,error:e}=await admin.storage.from('temple-content').createSignedUrl(data.path,300,b.download===true?{download:true}:undefined);
   return e||!asset?jsonError('asset_unavailable','500'):jsonSuccess({url:asset.signedUrl,mime:data.mime});
  }
  if(action==='create'&&data.uploadPath){
   const {data:upload,error:e}=await admin.storage.from('temple-content').createSignedUploadUrl(data.uploadPath);
   if(e||!upload)return jsonError('upload_unavailable','500');
   return jsonSuccess({record:data.record,upload:{path:data.uploadPath,token:upload.token}});
  }
  return jsonSuccess(data);
 }catch{return jsonError('request_unavailable','500');}
});
