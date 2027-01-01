import type {NirnayDay} from './nirnayModel';
import type {ContentRecord,ContentList,Kind} from '@modules/temple-content/contentModel';
const guDigits='૦૧૨૩૪૫૬૭૮૯';
export function compactTithi(day:NirnayDay){
 return day.paksha+' '+day.tithi.replace(/\d/g,d=>guDigits[Number(d)]??d);
}
export function observanceMarker(day:NirnayDay|undefined){
 if(!day?.festival)return null;
 // The printed observance may occur on a combined or preceding tithi.
 // Use its actual annual index category rather than guessing from the number.
 const icons={hari:'🙏',ekadashi:'🪷',poonam:'🌕',amas:'🌑',festival:'🪔'};
 return {icon:icons[day.festival.tag],title:day.festival.title};
}
export type CalendarKind=Extract<Kind,'event'|'festival'>;
type CalendarList=(kind:CalendarKind,filters:{from:string;to:string;offset:number})=>Promise<ContentList>;
/** Fetch public pages only; never accept an unbounded response or silently
 * present the first page as the complete month. No user token is needed. */
export async function loadCalendarMonth(month:string,list:CalendarList){
 if(!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month))throw Error('invalid_month');
 const from=month+'-01',to=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),0)).toISOString().slice(0,10);
 const fetchKind=async(kind:CalendarKind)=>{
  const records:ContentRecord[]=[];
  for(let offset=0;offset<=950;offset+=50){
   const page=await list(kind,{from,to,offset});
   records.push(...page.records.filter(r=>r.kind===kind&&r.state==='published'&&r.content_date!==null&&r.content_date>=from&&r.content_date<=to&&/^\d{4}-\d{2}-\d{2}$/.test(r.content_date)&&!Number.isNaN(Date.parse(r.content_date))&&new Date(r.content_date+'T00:00:00Z').toISOString().slice(0,10)===r.content_date));
   if(offset+50>=page.total)return records;
   if(page.records.length!==50)throw Error('incomplete_month');
  }
  throw Error('calendar_month_limit');
 };
 const rows=(await Promise.all([fetchKind('event'),fetchKind('festival')])).flat();
 return [...new Map(rows.map(r=>[r.id,r])).values()];
}


// Preserve only a successful public result for the same month during a refresh.
// Offline data, another month's result and failed requests must not appear as current.
export type CalendarMonthResult={month:string;retry:number;records:ContentRecord[];failed:boolean};
export function calendarMonthView(result:CalendarMonthResult|null,month:string,retry:number,offline:boolean){
 const current=!offline&&result?.month===month&&(result.retry===retry||!result.failed)?result:null;
 return {records:current?.records??[],offline,loading:!offline&&!current,
  refreshing:!!current&&current.retry!==retry,failed:current?.failed??false};
}
