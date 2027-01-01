import raw from './data/vadtal-2026-2027.json';
export type Observance='hari'|'ekadashi'|'poonam'|'amas'|'festival';
export type NirnayDay={date:string;samvat:number;maas:string;paksha:string;tithi:string;nakshatra:string;moon:string;notes:string;page:number;festival?:{title:string;tag:Observance}};
export const nirnayDays:readonly NirnayDay[]=raw as NirnayDay[];
export const nirnayStart=nirnayDays[0]!.date;
export const nirnayEnd=nirnayDays[nirnayDays.length-1]!.date;
const byDate=new Map(nirnayDays.map(day=>[day.date,day]));
export const nirnayDay=(date:string)=>byDate.get(date);
export const validMonth=(value:string|null):value is string=>!!value&&/^20\d{2}-(0[1-9]|1[0-2])$/.test(value);
export const shiftMonth=(month:string,by:number)=>new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5))-1+by,1)).toISOString().slice(0,7);
export function monthGrid(month:string){
 const first=new Date(month+'-01T00:00:00Z');
 const total=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();
 const cells:(string|null)[]=Array.from({length:first.getUTCDay()},()=>null);
 for(let i=1;i<=total;i++)cells.push(month+'-'+String(i).padStart(2,'0'));
 while(cells.length%7)cells.push(null);
 return cells;
}
export function observances(month:string,tag:Observance|'all'){
 return nirnayDays.filter(day=>(!month||day.date.startsWith(month))&&day.festival&&(tag==='all'||day.festival.tag===tag));
}
export const upcomingObservance=(today:string)=>nirnayDays.find(day=>day.date>=today&&day.festival);
const names=['','એકમ','બીજ','ત્રીજ','ચોથ','પાંચમ','છઠ્ઠ','સાતમ','આઠમ','નોમ','દશમ','એકાદશી','બારસ','તેરસ','ચૌદશ','પૂનમ'];
export const tithiLabel=(tithi:string)=>tithi.split('/').map(n=>n==='30'?'અમાસ':names[Number(n)]??n).join(' / ');

/** Weekday columns transcribed from the printed day/night tables, PDF p.129. */
const dayOrder=['ઉદ્વેગ ચલ લાભ અમૃત કાળ શુભ રોગ ઉદ્વેગ','અમૃત કાળ શુભ રોગ ઉદ્વેગ ચલ લાભ અમૃત','રોગ ઉદ્વેગ ચલ લાભ અમૃત કાળ શુભ રોગ','લાભ અમૃત કાળ શુભ રોગ ઉદ્વેગ ચલ લાભ','શુભ રોગ ઉદ્વેગ ચલ લાભ અમૃત કાળ શુભ','ચલ લાભ અમૃત કાળ શુભ રોગ ઉદ્વેગ ચલ','કાળ શુભ રોગ ઉદ્વેગ ચલ લાભ અમૃત કાળ'];
const nightOrder=['શુભ અમૃત ચલ રોગ કાળ લાભ ઉદ્વેગ શુભ','ચલ રોગ કાળ લાભ ઉદ્વેગ શુભ અમૃત ચલ','કાળ લાભ ઉદ્વેગ શુભ અમૃત ચલ રોગ કાળ','ઉદ્વેગ શુભ અમૃત ચલ રોગ કાળ લાભ ઉદ્વેગ','અમૃત ચલ રોગ કાળ લાભ ઉદ્વેગ શુભ અમૃત','રોગ કાળ લાભ ઉદ્વેગ શુભ અમૃત ચલ રોગ','લાભ ઉદ્વેગ શુભ અમૃત ચલ રોગ કાળ લાભ'];
export function choghadiyaOrder(weekday:number){
 return {day:(dayOrder[weekday]??'').split(' ').filter(Boolean),night:(nightOrder[weekday]??'').split(' ').filter(Boolean)};
}
