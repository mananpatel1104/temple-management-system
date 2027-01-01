import {functionsClient} from '@shared/lib/functionsClient';
import {getVerifiedAuthClient} from '@modules/auth/verified/verifiedAuthClient';
import {optimizeGalleryImage} from '@modules/gallery/utils/imageOptimizer';
import type {Access,ContentHistory,ContentList,ContentRecord,Kind} from './contentModel';
export const contentApi={
 access:(token:string)=>functionsClient.post<Access>('temple-content',{action:'access'},token),
 list:(kind:Kind,options:{offset?:number;search?:string;year?:number|null;parentId?:string|null;from?:string;to?:string;category?:string;state?:'active'|'archived'}={},token?:string,manage=false)=>functionsClient.post<ContentList>('temple-content',{action:manage?'manage_list':'list',kind,...options},token),
 asset:(record:ContentRecord,download=false)=>functionsClient.post<{url:string;mime:string}>('temple-content',{action:'asset',kind:record.kind,id:record.id,download}),
 manageAsset:(token:string,record:ContentRecord)=>functionsClient.post<{url:string;mime:string}>('temple-content',{action:'manage_asset',kind:record.kind,id:record.id},token),
 history:(token:string,record:ContentRecord,offset:number)=>functionsClient.post<ContentHistory>('temple-content',{action:'history',kind:record.kind,id:record.id,offset},token),
 write:(token:string,input:Record<string,unknown>)=>functionsClient.post<{record:ContentRecord;upload?:{path:string;token:string}}>('temple-content',input,token),
 usage:(token:string,kind:Kind)=>functionsClient.post<{storedBytes:number;budgetBytes:number}>('temple-content',{action:'usage',kind},token),
};
export async function prepareContentFile(file:File,kind:Kind):Promise<File>{
 if(!file.size||file.size>50*1024*1024)throw Error('invalid_asset');
 if(['photo','darshan'].includes(kind)){
  if(!['image/jpeg','image/png'].includes(file.type))throw Error('invalid_asset');
  const output=await optimizeGalleryImage(file);if(output.size>3*1024*1024)throw Error('invalid_asset');return output;
 }
 if(kind==='video'){
  if(!['video/mp4','video/webm'].includes(file.type)||file.size>20*1024*1024)throw Error('invalid_asset');
  const src=URL.createObjectURL(file);
  try{await new Promise<void>((resolve,reject)=>{const v=document.createElement('video');v.preload='metadata';const timer=window.setTimeout(()=>reject(Error('invalid_asset')),12000);const finish=(ok:boolean)=>{clearTimeout(timer);v.removeAttribute('src');v.load();ok?resolve():reject(Error('invalid_asset'));};v.onloadedmetadata=()=>finish(Number.isFinite(v.duration)&&v.duration>0&&v.duration<=60);v.onerror=()=>finish(false);v.src=src;});}finally{URL.revokeObjectURL(src);}
 }
 if(file.size>20*1024*1024)throw Error('invalid_asset');return file;
}
export async function publishContent(token:string,input:Record<string,unknown>,file?:File){
 const f=file?await prepareContentFile(file,input.kind as Kind):undefined;
 const created=await contentApi.write(token,{...input,action:'create',id:crypto.randomUUID(),mime:f?.type,bytes:f?.size});
 if(!f)return created.record;
 if(!created.upload)throw Error('upload_unavailable');
 const {error}=await getVerifiedAuthClient().storage.from('temple-content').uploadToSignedUrl(created.upload.path,created.upload.token,f,{contentType:f.type,cacheControl:'0',upsert:false});
 if(error)throw Error('upload_unavailable');
 return (await contentApi.write(token,{action:'finalize',kind:created.record.kind,id:created.record.id,revision:created.record.revision})).record;
}
