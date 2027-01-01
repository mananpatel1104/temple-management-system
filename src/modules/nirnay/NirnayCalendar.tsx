import {useEffect,useRef,useState} from 'react';
import {Link,useLocation,useSearchParams} from 'react-router-dom';
import {useLanguage} from '@app/providers/LanguageProvider';
import {UiIcon,type IconName} from '@app/layout/UiIcon';
import type {TranslationKey} from '@i18n/i18n.config';
import {ContentAdminLink,ContentListView} from '@modules/temple-content/ContentPublic';
import {indiaToday,validRecordDate} from '@modules/temple-content/contentModel';
import {choghadiyaOrder,nirnayDay,nirnayStart,nirnayEnd,monthGrid,shiftMonth,validMonth,tithiLabel,observances,type NirnayDay,type Observance} from './nirnayModel';
import {ChoghadiyaScreen} from './ChoghadiyaScreen';
import {CalendarEvents,useCalendarEvents} from './CalendarEvents';
import {formatTempleDate} from '@shared/utils/formatDate';
import {compactTithi,observanceMarker} from './calendarGridModel';
const tags:('all'|Observance)[]=['all','hari','ekadashi','poonam','amas','festival'];
const labels:Record<'all'|Observance,TranslationKey>={all:'nirnay.all',hari:'nirnay.hari',ekadashi:'nirnay.ekadashi',poonam:'nirnay.poonam',amas:'nirnay.amas',festival:'nirnay.festival'};
const buttons:{tab:string;label:TranslationKey;icon:IconName}[]=[
 {tab:'',label:'nirnay.title',icon:'calendar'},{tab:'choghadiya',label:'nirnay.choghadiya',icon:'clock'},{tab:'festival',label:'nirnay.observances',icon:'lamp'},{tab:'event',label:'nirnay.templeEvents',icon:'sabha'},{tab:'calendar_doc',label:'nirnay.documents',icon:'library'}
];
function SourceNote(){
 const {t}=useLanguage();
 return <p className="text-xs leading-relaxed text-text-secondary">{t('nirnay.source')} · {nirnayStart} – {nirnayEnd}. {t('nirnay.sourceLanguage')}</p>;
}
function DayDetail({day,date}:{day:NirnayDay|undefined;date:string}){
 const {t,language}=useLanguage();
 return <article aria-label={t('nirnay.daily')} className="ssm-card space-y-4">
  <div className="flex items-start justify-between gap-3"><div><h2 className="text-lg font-bold">{new Date(date+'T12:00:00Z').toLocaleDateString(language,{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'})}</h2><p className="text-sm text-text-secondary">{t('nirnay.daily')}</p></div><span className="ssm-tile-icon shrink-0"><UiIcon name="calendar"/></span></div>
  {!day?<p role="status" className="text-text-secondary">{t('nirnay.unavailable')}</p>:<>
   <div className="rounded-xl bg-saffron/10 p-4 space-y-1" lang="gu"><p className="text-sm">{t('nirnay.samvat')} {day.samvat}</p><p className="text-xl font-bold">{day.maas} {day.paksha} {tithiLabel(day.tithi)}</p><p className="text-sm text-text-secondary">{t('nirnay.printedTithi')}: {day.tithi}</p></div>
   <dl className="grid grid-cols-2 gap-3">
    <div className="rounded-xl bg-cream p-3 min-w-0"><dt className="text-xs text-text-secondary">{t('nirnay.nakshatra')}</dt><dd lang="gu" className="font-semibold mt-1 break-words">{day.nakshatra}</dd></div>
    <div className="rounded-xl bg-cream p-3 min-w-0"><dt className="text-xs text-text-secondary">{t('nirnay.moon')}</dt><dd lang="gu" className="font-semibold mt-1 break-words">{day.moon}</dd></div>
   </dl>
   {day.festival&&<div className="rounded-xl border border-saffron/40 p-3"><p className="text-xs text-text-secondary">{t(labels[day.festival.tag])}</p><p lang="gu" className="font-bold leading-relaxed">{day.festival.title}</p></div>}
   <div><h3 className="font-bold mb-2">{t('nirnay.notes')}</h3>{day.notes?<p lang="gu" className="leading-loose whitespace-pre-wrap break-words">{day.notes}</p>:<p className="text-sm text-text-secondary">{t('nirnay.noNotes')}</p>}</div>
   <p className="text-xs text-text-secondary">{t('nirnay.pdfPage')} {day.page}</p>
  </>}
 </article>;
}
function MonthCalendar(){
 const {t,language}=useLanguage();const [params,setParams]=useSearchParams();const today=indiaToday();
 const request=params.get('date');const selected=validRecordDate(request)&&validMonth(request.slice(0,7))?request:null;
 const requestMonth=params.get('month');const month=selected?.slice(0,7)??(validMonth(requestMonth)?requestMonth:today.slice(0,7));
 const date=selected??(month===today.slice(0,7)?today:month+'-01');
 const events=useCalendarEvents(month);
 const monthTitle=new Date(month+'-01T12:00:00Z').toLocaleDateString(language,{month:'long',year:'numeric',timeZone:'UTC'});
 const weekdays=Array.from({length:7},(_,i)=>new Date(Date.UTC(2027,0,3+i)).toLocaleDateString(language,{weekday:'short',timeZone:'UTC'}));
 const pendingPick=useRef<string|null>(null);const detail=useRef<HTMLDivElement>(null);const location=useLocation();
 useEffect(()=>{
  if(!selected||pendingPick.current!==selected)return;
  pendingPick.current=null;
  // Wait until the new date and the app's navigation-scroll handling have committed.
  const frame=window.requestAnimationFrame(()=>{
   if(window.matchMedia('(max-width:1279px)').matches)detail.current?.scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  });
  return()=>window.cancelAnimationFrame(frame);
 },[selected,location.key]);
 const pick=(d:string)=>{pendingPick.current=d;setParams({month,date:d},{replace:!!selected});};
 const move=(value:string)=>{if(validMonth(value))setParams({month:value},{replace:true});};
 return <div className="grid gap-3 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] items-start">
  <section className="ssm-card !p-2 sm:!p-4 space-y-3 min-w-0">
   <div className="flex items-center gap-2 justify-between"><button className="ssm-action min-w-10" aria-label={t('thalModule.previousMonth')} disabled={month<='2000-01'} onClick={()=>move(shiftMonth(month,-1))}><UiIcon name="back"/></button><h2 className="font-bold text-lg text-center">{monthTitle}</h2><button className="ssm-action min-w-10" aria-label={t('thalModule.nextMonth')} disabled={month>='2099-12'} onClick={()=>move(shiftMonth(month,1))}><UiIcon name="chevron"/></button></div>
   <div className="flex justify-between items-center gap-2"><input type="month" className="rounded-lg border border-saffron/30 bg-cream p-2 text-sm min-w-0" aria-label={t('content.month')} min="2000-01" max="2099-12" value={month} onChange={e=>move(e.target.value)}/><button className="ssm-action" onClick={()=>setParams({},{replace:true})}>{t('ui.today')}</button></div>
   <div className="grid grid-cols-7 gap-0.5 sm:gap-1 text-center" role="group" aria-label={monthTitle}>
    {weekdays.map((w,i)=><span key={i} className="text-xs text-text-secondary font-semibold py-1 truncate">{w}</span>)}
    {monthGrid(month).map((d,i)=>{
     if(!d)return <span key={'blank'+i}/>;
     const day=nirnayDay(d),marker=observanceMarker(day);
     const local=events.records.filter(r=>r.content_date===d);
     const isSelected=d===date,isToday=d===today;
     return <button key={d} type="button" data-testid={'nirnay-date-'+d}
      aria-label={[d,day?compactTithi(day):'',marker?.title??'',...local.map(r=>r.title)].filter(Boolean).join(' · ')}
      title={[marker?.title,...local.map(r=>r.title)].filter(Boolean).join(' · ')}
      aria-pressed={isSelected} aria-current={isToday?'date':undefined}
      className={'nirnay-day '+(isSelected?'nirnay-day-selected ':isToday?'nirnay-day-today ':'')+(marker?'nirnay-day-observance ':'')+(!day?'text-text-secondary':'')}
      onClick={()=>pick(d)}>
      <span className={'font-bold text-sm sm:text-lg '+(i%7===0?'text-red-700 dark:text-red-300':'')}>{Number(d.slice(8))}</span>
      {day&&<span lang="gu" data-testid="calendar-tithi" className="nirnay-tithi">{compactTithi(day)}</span>}
      {marker&&<span className="nirnay-marker"><span aria-hidden="true" className="nirnay-marker-symbol">{marker.icon}</span><span lang="gu" className="nirnay-label" data-testid="calendar-observance">{marker.title}</span></span>}
      {local.length>0&&<span className="nirnay-local" data-testid="calendar-local-event"><span aria-hidden="true">● </span><span className="nirnay-label">{local[0]?.title}</span>{local.length>1&&<span>+{local.length-1}</span>}</span>}
     </button>;
    })}
   </div>
   <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-text-secondary"><span>🪷 {t('nirnay.ekadashi')}</span><span>🙏 {t('nirnay.hari')}</span><span>🌕 {t('nirnay.poonam')}</span><span>🌑 {t('nirnay.amas')}</span><span>🪔 {t('nirnay.festival')}</span><span className="text-teal-700 dark:text-teal-300">● {t('nirnay.templeEvents')}</span></div>
   <SourceNote/>
  </section>
  <div ref={detail} className="space-y-3 scroll-mt-24"><DayDetail day={nirnayDay(date)} date={date}/><CalendarEvents date={date} events={events.records.filter(r=>r.content_date===date)} offline={events.offline} loading={events.loading} refreshing={events.refreshing} failed={events.failed} retry={events.retry}/><Link className="ssm-card flex justify-between items-center gap-2 font-semibold" to={'/calendar?tab=choghadiya&solarDate='+date+'&fromDate='+date}>{t('nirnay.choghadiya')}<UiIcon name="chevron" className="text-saffron-text"/></Link></div>
 </div>;
}
function FestivalList(){
 const {t,language}=useLanguage();const [params]=useSearchParams();
 const today=indiaToday();const [month,setMonth]=useState(today>=nirnayStart&&today<=nirnayEnd?today.slice(0,7):'');const [tag,setTag]=useState<'all'|Observance>('all');const [search,setSearch]=useState('');
 const query=search.trim().toLocaleLowerCase(language);
 const list=observances(month,tag).filter(x=>!query||(x.festival?.title+' '+x.date+' '+x.notes).toLocaleLowerCase(language).includes(query));
 if(params.has('view'))return <ContentListView kind="festival"/>;
 const date=params.get('date');if(validRecordDate(date))return <DayDetail day={nirnayDay(date)} date={date}/>;
 return <div className="space-y-4">
  <div className="ssm-card space-y-3"><h2 className="ssm-section-title">{t('nirnay.observances')}</h2><div className="flex gap-2 flex-wrap">{tags.map(x=><button key={x} className={'ssm-action '+(tag===x?'!border-saffron bg-saffron/10':'')} aria-pressed={tag===x} onClick={()=>setTag(x)}>{t(labels[x])}</button>)}</div>
   <div className="grid gap-2 sm:grid-cols-2"><label className="text-sm">{t('content.month')}<select className="block w-full rounded-lg bg-cream border border-saffron/30 px-2 py-2 mt-1" value={month} onChange={e=>setMonth(e.target.value)}><option value="">{t('nirnay.allMonths')}</option>{[...new Set(observances('','all').map(x=>x.date.slice(0,7)))].map(m=><option value={m} key={m}>{new Date(m+'-01T12:00:00Z').toLocaleDateString(language,{month:'long',year:'numeric',timeZone:'UTC'})}</option>)}</select></label><label className="text-sm">{t('content.search')}<input className="block w-full rounded-lg bg-cream border border-saffron/30 px-2 py-2 mt-1" value={search} onChange={e=>setSearch(e.target.value)} maxLength={100}/></label></div><SourceNote/>
  </div>
  {list.length?list.map(day=><Link key={day.date} to={'/calendar?tab=festival&date='+day.date} className="ssm-card-interactive flex gap-3 items-center"><span className="w-14 shrink-0 rounded-xl bg-saffron/10 flex flex-col items-center py-2"><span className="font-bold text-xl">{Number(day.date.slice(8))}</span><span className="text-xs">{new Date(day.date+'T12:00:00Z').toLocaleDateString(language,{month:'short',timeZone:'UTC'})}</span></span><span className="flex-1 min-w-0"><span lang="gu" className="block font-bold break-words">{day.festival!.title}</span><span className="block text-xs text-text-secondary">{formatTempleDate(day.date,language)} · {t(labels[day.festival!.tag])}</span></span><UiIcon name="chevron" size={18} className="shrink-0 text-saffron-text"/></Link>):<p className="ssm-card text-text-secondary">{t('nirnay.noObservances')}</p>}
  <Link className="ssm-card flex items-center justify-between gap-2 font-semibold" to="/calendar?tab=local_festival">{t('nirnay.localFestivals')}<UiIcon name="chevron" className="text-saffron-text"/></Link>
 </div>;
}
function PrintedChoghadiya(){
 const {t,language}=useLanguage();const [params]=useSearchParams();
 const requested=params.get('weekday');const day=Number(requested);
 const [weekday,setWeekday]=useState(requested!==null&&Number.isInteger(day)&&day>=0&&day<=6?day:new Date(indiaToday()+'T12:00:00Z').getUTCDay());
 const orders=choghadiyaOrder(weekday);
 return <section className="ssm-card space-y-3"><h2 className="ssm-section-title">{t('choghadiya.reference')}</h2><label className="text-sm">{t('nirnay.weekday')}<select className="block w-full rounded-lg bg-cream border border-saffron/30 p-2 mt-1" value={weekday} onChange={e=>setWeekday(Number(e.target.value))}>{Array.from({length:7},(_,i)=><option key={i} value={i}>{new Date(Date.UTC(2027,0,3+i)).toLocaleDateString(language,{weekday:'long',timeZone:'UTC'})}</option>)}</select></label><div className="grid grid-cols-2 gap-2">{(['day','night'] as const).map(part=><div key={part} className="space-y-1"><h3 className="font-bold">{t(part==='day'?'nirnay.daytime':'nirnay.nighttime')}</h3>{orders[part].map((name,i)=><p lang="gu" key={i} className="rounded-lg bg-cream p-2 flex items-center gap-2"><span className="text-xs text-text-secondary">{i+1}</span>{name}</p>)}</div>)}</div><p className="text-sm text-text-secondary">{t('nirnay.orderOnly')} · {t('nirnay.pdfPage')} 129.</p></section>;
}
export function NirnayCalendar(){
 const {t}=useLanguage();const [params]=useSearchParams();const requested=params.get('tab');
 const tab=buttons.some(b=>b.tab===requested)||requested==='choghadiya_reference'||requested==='local_panchang'||requested==='local_festival'?requested:'';
 return <section className="space-y-4"><header className="flex items-center justify-between gap-2"><h1 className="text-app-xl font-bold">{t('nirnay.title')}</h1><ContentAdminLink/></header>
 {!params.has('view')&&<nav className="grid grid-cols-3 lg:grid-cols-5 gap-2">{buttons.map(b=><Link key={b.tab} to={'/calendar'+(b.tab?'?tab='+b.tab:'')} aria-current={tab===b.tab||tab==='choghadiya_reference'&&b.tab==='choghadiya'?'page':undefined} className={'ssm-card !p-2 flex flex-col lg:flex-row gap-1.5 items-center justify-center text-center min-h-[68px] min-w-0 break-words font-semibold text-xs sm:text-sm '+(tab===b.tab?'!border-saffron bg-saffron/10':'')}><span className="ssm-tile-icon shrink-0"><UiIcon name={b.icon}/></span>{t(b.label)}</Link>)}</nav>}
 {tab==='festival'?<FestivalList/>:tab==='local_festival'?<ContentListView kind="festival"/>:tab==='local_panchang'?<ContentListView kind="panchang"/>:tab==='choghadiya'?<ChoghadiyaScreen/>:tab==='choghadiya_reference'?<PrintedChoghadiya/>:tab==='event'?<ContentListView kind="event"/>:tab==='calendar_doc'?<><a className="ssm-card flex items-center justify-between gap-3 font-semibold" href="https://www.vadtalmandir.org/download/view/mobile_app" target="_blank" rel="noopener noreferrer">{t('library.officialNirnay')}<UiIcon name="chevron" className="text-saffron-text"/></a><Link to="/calendar?tab=local_panchang" className="ssm-card flex justify-between gap-2 font-semibold">{t('nirnay.localPanchang')}<UiIcon name="chevron" className="text-saffron-text"/></Link><ContentListView kind="calendar_doc"/></>:<MonthCalendar/>}
 </section>;
}
