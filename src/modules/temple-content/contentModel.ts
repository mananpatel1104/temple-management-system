export type Kind='album'|'photo'|'video'|'darshan'|'festival'|'event'|'panchang'|'calendar_doc'|'library'|'ladies'|'yuva'|'yuva_recording'|'announcement'|'temple_info'|'live_darshan';
export type RecordDetails={body?:string;category?:string;source?:string;language?:string;chapter?:string;location?:string;tithi?:string;paksha?:string;maas?:string;sunrise?:string;sunset?:string;significance?:string;history?:string;schedule?:string;time?:string;weekly?:boolean;exceptions?:string[];url?:string;download?:boolean;albumId?:string};
export type ContentRecord={id:string;kind:Kind;parent_id:string|null;title:string;content_date:string|null;details:RecordDetails;state:'pending'|'published'|'archived';asset_mime:string|null;asset_bytes:number|null;has_asset:boolean;revision:number;created_at:string;updated_at:string;created_by_name?:string;updated_by_name?:string;can_edit?:boolean};
export type ContentHistory={total:number;entries:{change_id:number;action:string;actor_name:string;changed_at:string}[]};
export type ContentList={records:ContentRecord[];total:number;today:string};
export type Access={owner:boolean;permissions:string[]};
export const permission:Record<Kind,string>={album:'gallery.upload',photo:'gallery.upload',video:'gallery.upload',darshan:'daily_darshan.manage',festival:'calendar.manage',event:'calendar.manage',panchang:'calendar.manage',calendar_doc:'calendar.manage',library:'library.manage',ladies:'ladies_sabha.manage',yuva:'yuva_sabha.manage',yuva_recording:'yuva_sabha.manage',announcement:'announcements.manage',temple_info:'',live_darshan:'daily_darshan.manage'};
export const canManage=(a:Access,k:Kind)=>a.owner||a.permissions.includes(permission[k])||(['album','photo','video'].includes(k)&&a.permissions.includes('gallery.manage'));
export const kinds=Object.keys(permission) as Kind[];
export const categories=['aarti','ram-krishna-govind','nitya-niyam','janmangal','kirtans','granths','stotra-prarthana'];
export const indiaToday=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export function addDays(day:string,n:number){const d=new Date(day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
export function nextOccurrences(record:ContentRecord,today:string,days=60){
 const start=record.content_date;if(!start)return [];
 const exclusions=new Set(record.details.exceptions??[]);
 if(!record.details.weekly)return start>=today&&!exclusions.has(start)?[start]:[];
 const dates:string[]=[];
 for(let i=0;i<=days;i++){const day=addDays(today,i);if(day>=start&&Math.round((Date.parse(day)-Date.parse(start))/86400000)%7===0&&!exclusions.has(day))dates.push(day);}
 return dates;
}
export function categoryMatches(r:ContentRecord,category:string){return !category||r.details.category===category;}

/** Navigation only: calendar dates are real dates, not synthetic grouping keys. */
export function validRecordDate(value:string|null|undefined):value is string {
 return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&value>='1900-01-01'&&value<='2200-12-31'&&!Number.isNaN(Date.parse(value))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
}
export function darshanDates(records:Pick<ContentRecord,'content_date'>[]){
 return [...new Set(records.flatMap(record=>validRecordDate(record.content_date)?[record.content_date]:[]))].sort().reverse();
}
/** Private selections may be held in memory but must not appear in the URL. */
export function recordViewMarker(id:string,isPrivate:boolean){return isPrivate?'private':id;}
export function recordViewId(marker:string|null,isPrivate:boolean,privateSelection:string|null){
 return isPrivate?(marker==='private'?privateSelection:null):marker;
}
