import {choghadiyaOrder} from './nirnayModel';

export type SolarLocation={latitude:number;longitude:number};
export type ChoghadiyaPeriod={name:string;start:number;end:number;solarDate:string;part:'day'|'night';index:number};
export type ChoghadiyaSchedule={date:string;sunrise:number;sunset:number;nextSunrise:number;day:ChoghadiyaPeriod[];night:ChoghadiyaPeriod[]};
// BBNL village-coordinate listing, Kheda / Mahudha / Heranj (not a surveyed
// temple pin). Local horizon, elevation and atmospheric conditions can differ.
export const heranjLocation:SolarLocation={latitude:22.73699,longitude:73.04103};
export const ahmedabadLocation:SolarLocation={latitude:23.03,longitude:72.58};
const IST_OFFSET=330*60_000;
const DAY_MS=86_400_000;
const MINUTE_MS=60_000;
const rad=Math.PI/180;
const sin=(d:number)=>Math.sin(d*rad);
const cos=(d:number)=>Math.cos(d*rad);

export function validSolarDate(date:string|null):date is string{
 if(!date||!/^\d{4}-\d{2}-\d{2}$/.test(date))return false;
 const ms=Date.parse(date+'T00:00:00Z');
 return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===date&&date>='2000-01-01'&&date<='2099-12-31';
}
function validCalculationDate(date:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return false;
 const ms=Date.parse(date+'T00:00:00Z');
 return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===date&&date>='1999-12-30'&&date<='2100-01-02';
}
export function validIndiaLocation(loc:SolarLocation){
 // This offline edition uses Indian Standard Time; do not silently apply IST
 // to arbitrary overseas coordinates. Generous bounds include India's islands.
 return Number.isFinite(loc.latitude)&&Number.isFinite(loc.longitude)&&loc.latitude>=6&&loc.latitude<=38&&loc.longitude>=68&&loc.longitude<=98;
}
export const indiaDateAt=(instant:number)=>new Date(instant+IST_OFFSET).toISOString().slice(0,10);
export const shiftSolarDate=(date:string,days:number)=>new Date(Date.parse(date+'T00:00:00Z')+days*DAY_MS).toISOString().slice(0,10);

/**
 * Meeus-style apparent solar longitude, declination and equation of time.
 * Units: Julian day, degrees and minutes. Standard solar center altitude
 * -0.833 degrees (upper limb plus average refraction, level horizon).
 * References: NOAA Solar Calculation Details and NOAA solar-position equations.
 * No network, location permission, external time service or annual date table.
 */
function solarCoordinates(jd:number){
 const T=(jd-2451545.0)/36525;
 const L=((280.46646+T*(36000.76983+0.0003032*T))%360+360)%360;
 const M=357.52911+T*(35999.05029-0.0001537*T);
 const e=0.016708634-T*(0.000042037+0.0000001267*T);
 const C=sin(M)*(1.914602-T*(0.004817+0.000014*T))+sin(2*M)*(0.019993-0.000101*T)+sin(3*M)*0.000289;
 const omega=125.04-1934.136*T;
 const lambda=L+C-0.00569-0.00478*sin(omega);
 const eps0=23+(26+(21.448-T*(46.815+T*(0.00059-0.001813*T)))/60)/60;
 const eps=eps0+0.00256*cos(omega);
 const decl=Math.asin(sin(eps)*sin(lambda));
 const y=Math.tan(eps*rad/2)**2;
 const eqTime=4/rad*(y*sin(2*L)-2*e*sin(M)+4*e*y*sin(M)*cos(2*L)-0.5*y*y*sin(4*L)-1.25*e*e*sin(2*M));
 return {decl,eqTime};
}

export function solarTimes(date:string,loc:SolarLocation):{sunrise:number;sunset:number}|null{
 if(!validCalculationDate(date)||!validIndiaLocation(loc))return null;
 // Use the UTC midnight bearing the same Gregorian label as the IST date.
 // Negative UTC minutes (dawn in eastern India) are correctly retained.
 const base=Date.parse(date+'T00:00:00Z');
 const jd=base/DAY_MS+2440587.5;
 const event=(rise:boolean)=>{
  let minutes=720-4*loc.longitude+(rise?-360:360);
  for(let i=0;i<5;i++){
   const {decl,eqTime}=solarCoordinates(jd+minutes/1440);
   const latitude=loc.latitude*rad;
   const h=(cos(90.833333333)-Math.sin(latitude)*Math.sin(decl))/(Math.cos(latitude)*Math.cos(decl));
   if(!Number.isFinite(h)||h < -1||h>1)return NaN;
   const degrees=Math.acos(h)/rad;
   minutes=720-4*loc.longitude-eqTime+(rise?-4:4)*degrees;
  }
  return Math.round(base+minutes*MINUTE_MS);
 };
 const sunrise=event(true),sunset=event(false);
 if(!Number.isFinite(sunrise)||!Number.isFinite(sunset)||sunrise>=sunset||indiaDateAt(sunrise)!==date||indiaDateAt(sunset)!==date)return null;
 return {sunrise,sunset};
}

function periods(names:string[],start:number,end:number,solarDate:string,part:'day'|'night'):ChoghadiyaPeriod[]{
 return names.map((name,index)=>({name,index,solarDate,part,start:start+Math.round((end-start)*index/8),end:start+Math.round((end-start)*(index+1)/8)}));
}
export function choghadiyaSchedule(date:string,loc:SolarLocation):ChoghadiyaSchedule|null{
 if(!validCalculationDate(date))return null;
 const sun=solarTimes(date,loc),next=solarTimes(shiftSolarDate(date,1),loc);
 if(!sun||!next||sun.sunset>=next.sunrise)return null;
 const weekday=new Date(date+'T00:00:00Z').getUTCDay();
 const order=choghadiyaOrder(weekday);
 return {date,...sun,nextSunrise:next.sunrise,
  day:periods(order.day,sun.sunrise,sun.sunset,date,'day'),
  night:periods(order.night,sun.sunset,next.sunrise,date,'night')};
}
// Vadtal Nirnay 2026–27, PDF p. 129: do not begin auspicious work
// during the following weekday-specific periods. Use the weekday of the
// sunrise that begins the solar day, including the following night.
const exceptions=[['ચલ'],[],['લાભ'],['અમૃત'],['લાભ','ચલ'],['અમૃત'],['અમૃત']];
export function traditionalStatus(period:ChoghadiyaPeriod):'favorable'|'restricted'|'other'{
 const weekday=new Date(period.solarDate+'T00:00:00Z').getUTCDay();
 if(exceptions[weekday]?.includes(period.name))return 'restricted';
 return ['અમૃત','લાભ','શુભ','ચલ'].includes(period.name)?'favorable':'other';
}
export const isTraditionallyFavorable=(period:ChoghadiyaPeriod)=>traditionalStatus(period)==='favorable';
export const isActivePeriod=(p:ChoghadiyaPeriod,now:number)=>p.start<=now&&now<p.end;
export function liveChoghadiya(now:number,loc:SolarLocation){
 if(!Number.isFinite(now)||now<Date.UTC(1999,11,30)||now>=Date.UTC(2100,0,2))return null;
 const today=indiaDateAt(now);
 const schedule=choghadiyaSchedule(today,loc);
 if(!schedule)return null;
 const solarSchedule=now<schedule.sunrise?choghadiyaSchedule(shiftSolarDate(today,-1),loc):schedule;
 if(!solarSchedule)return null;
 const all=[...solarSchedule.day,...solarSchedule.night];
 const current=all.find(p=>isActivePeriod(p,now));
 if(!current)return null;
 // Include the following solar day so the last unfavorable night period has
 // a real next favorable interval; never re-use today's sunrise at midnight.
 const after=choghadiyaSchedule(shiftSolarDate(solarSchedule.date,1),loc);
 const nextFavorable=[...all,...(after?[...after.day,...after.night]:[])].find(p=>p.start>=current.end&&isTraditionallyFavorable(p));
 return {current,nextFavorable,remainingMs:current.end-now};
}


// Only the time presentation is rounded. All actual period boundaries stay exact.
// A night interval can start the previous calendar day or end the next one.
export function compactPeriodRange(period:Pick<ChoghadiyaPeriod,'start'|'end'>,base:string,clock:(instant:number)=>string,shortDate:(instant:number)=>string){
 const start=Math.round(period.start/MINUTE_MS)*MINUTE_MS,end=Math.round(period.end/MINUTE_MS)*MINUTE_MS;
 const sd=indiaDateAt(start),ed=indiaDateAt(end);
 const label=(ms:number)=>' ('+shortDate(ms)+')';
 if(sd===ed)return clock(start)+' – '+clock(end)+(ed!==base?label(end):'');
 return clock(start)+(sd!==base?label(start):'')+' – '+clock(end)+(ed!==base?label(end):'');
}

/** Wake at the next exact period end or IST midnight, with a short clock-resync
 * ceiling for browser sleep and wall-clock changes. Not a rounded minute. */
export function nextChoghadiyaWake(now:number, loc:SolarLocation|null):number {
 const midnight=(Math.floor((now+IST_OFFSET)/DAY_MS)+1)*DAY_MS-IST_OFFSET;
 const live=loc?liveChoghadiya(now,loc):null;
 return Math.min(now+30_000,midnight,live?.current.end??Infinity);
}
