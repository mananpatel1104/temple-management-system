import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {useLanguage} from '@app/providers/LanguageProvider';
import {useOffline} from '@app/providers/OfflineProvider';
import {useVerifiedSession} from '@modules/daily-thal/hooks/useVerifiedSession';
import {UiIcon,type IconName} from '@app/layout/UiIcon';
import type {TranslationKey} from '@i18n/i18n.config';
import {useServiceTiles} from './useServiceTiles';
import {homeServiceTiles} from './serviceAccess';
import {nirnayDay,upcomingObservance,tithiLabel} from '@modules/nirnay/nirnayModel';
import {formatTempleDate} from '@shared/utils/formatDate';
import {contentApi} from './contentService';
import {indiaToday,type Kind,type ContentRecord} from './contentModel';

function useHomeRecord(kind:Kind){
 const {isOffline}=useOffline();const [record,setRecord]=useState<ContentRecord|null>(null);const [loading,setLoading]=useState(true);
 useEffect(()=>{let active=true;setRecord(null);setLoading(true);if(!isOffline){const today=indiaToday();contentApi.list(kind,kind==='panchang'?{from:today,to:today}:kind==='festival'?{from:today}:{}).then(r=>{if(active){setRecord(r.records[0]??null);setLoading(false);}},()=>{if(active)setLoading(false);});}else setLoading(false);return()=>{active=false;};},[kind,isOffline]);
 return {record,loading};
}
type Tile={path:string;icon:IconName;label:TranslationKey};
const tiles:Tile[]=[
 {path:'/gallery',icon:'gallery',label:'nav.gallery'},{path:'/sabha',icon:'sabha',label:'content.sabha'},
];
export function TileLinks({items}:{items:Tile[]}){
 const {t}=useLanguage();return <div className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-4 gap-2 sm:gap-3">{items.map(item=><Link key={item.path} to={item.path} className="ssm-tile"><span className="ssm-tile-icon"><UiIcon name={item.icon}/></span><span className="min-w-0 break-words text-xs sm:text-sm leading-snug">{t(item.label)}</span></Link>)}</div>;
}
function ServiceCards({items}:{items:Tile[]}){
 const {t}=useLanguage();return <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{items.map(item=><Link key={item.path} to={item.path} className="ssm-card-interactive flex min-h-[92px] flex-col justify-between gap-2 hover:!border-saffron/60"><span className="ssm-tile-icon"><UiIcon name={item.icon}/></span><span className="flex justify-between items-center gap-1 font-semibold text-sm leading-snug break-words">{t(item.label)}<UiIcon name="chevron" size={16} className="shrink-0 text-saffron-text"/></span></Link>)}</div>;
}
function DarshanHero(){
 const {t,language}=useLanguage();const {record,loading}=useHomeRecord('darshan');const [url,setUrl]=useState<string|null>(null);const live=useHomeRecord('live_darshan');
 useEffect(()=>{let active=true;setUrl(null);if(record?.has_asset)contentApi.asset(record).then(x=>{if(active)setUrl(x.url);},()=>null);return()=>{active=false;};},[record]);
 return <article className="ssm-card !p-0 overflow-hidden">
  <Link to="/darshan" className="flex items-center gap-3 p-3">
   <div className="w-20 h-20 xs:w-24 xs:h-24 sm:w-32 sm:h-32 shrink-0 rounded-xl overflow-hidden bg-gradient-to-br from-saffron/20 to-golden/10 flex items-center justify-center">
    {url&&record?<img src={url} alt={record.title} className="w-full h-full object-contain" onError={()=>setUrl(null)}/>:loading?<div className="ssm-skeleton w-full h-full" role="status" aria-label={t('common.loading')}/>:<img src={`${import.meta.env.BASE_URL}icons/temple-logo.png`} alt="" className="w-16 h-16 object-contain"/>}
   </div>
   <div className="min-w-0 flex-1"><h2 className="ssm-section-title">{t(record&&record.content_date!==indiaToday()?'ui.recentDarshan':'content.darshan')}</h2><p className="text-sm text-text-secondary break-words">{record?record.title+(record.content_date?' · '+formatTempleDate(record.content_date,language):''):t(loading?'common.loading':'ui.noDarshan')}</p></div><UiIcon name="chevron" className="shrink-0"/>
  </Link>
  {live.record?.details.url&&<Link className="flex gap-2 items-center border-t border-black/10 p-3 dark:border-white/10 font-semibold text-sm" to="/darshan?tab=live_darshan"><UiIcon name="darshan"/>{t('ui.live')}<UiIcon name="chevron" size={16}/></Link>}
 </article>;
}
function CalendarSummary(){
 const {t,language}=useLanguage();const today=indiaToday();const p=nirnayDay(today),f=upcomingObservance(today);
 return <div className="ssm-card !p-3 divide-y divide-black/10 dark:divide-white/10">
  <Link to="/calendar" className="flex items-center gap-3 pb-2"><span className="ssm-tile-icon shrink-0"><UiIcon name="calendar"/></span><div className="min-w-0 flex-1"><h2 className="font-bold">{t('nirnay.today')}</h2><p className="text-sm text-text-secondary break-words">{p?[p.maas,p.paksha,tithiLabel(p.tithi)].join(' '):t('nirnay.unavailable')}</p></div><UiIcon name="chevron" size={18}/></Link>
  <Link to="/calendar?tab=festival" className="flex items-center gap-3 pt-2"><span className="ssm-tile-icon shrink-0"><UiIcon name="lamp"/></span><div className="min-w-0 flex-1"><h2 className="font-bold">{t('ui.nextFestival')}</h2><p className="text-sm text-text-secondary break-words">{f?.festival?f.festival.title+' · '+formatTempleDate(f.date,language):t('nirnay.noObservances')}</p></div><UiIcon name="chevron" size={18}/></Link>
 </div>;
}
function AnnouncementSummary(){
 const {t}=useLanguage();const {record,loading}=useHomeRecord('announcement');
 return <Link to="/announcements" className="ssm-card-interactive flex items-center gap-3 !p-3"><span className="ssm-tile-icon shrink-0"><UiIcon name="announcements"/></span><div className="flex-1 min-w-0"><h2 className="font-bold">{t('content.announcements')}</h2>{loading?<div className="ssm-skeleton mt-1.5 h-4 w-3/4" role="status" aria-label={t('common.loading')}/>:<p className="text-sm text-text-secondary line-clamp-2 break-words">{record?.title??t('ui.noUpdates')}</p>}</div><UiIcon name="chevron" size={18}/></Link>;
}
export function TempleLinks(){
 const {t}=useLanguage();const {session}=useVerifiedSession();const services=useServiceTiles();
 return <div className="space-y-3">
 {services.length>0&&<section className="space-y-2"><h2 className="ssm-section-title">{t('services.title')}</h2><ServiceCards items={services}/></section>}
<h2 className="ssm-section-title">{t('ui.templeServices')}</h2>
 <TileLinks items={[{path:'/gallery',icon:'gallery',label:'nav.gallery'},{path:'/sabha',icon:'sabha',label:'content.sabha'},{path:'/calendar',icon:'calendar',label:'ui.calendarNav'},{path:'/library',icon:'library',label:'nav.library'},{path:'/library/aarti/aarti-jay-sadguru-swami',icon:'lamp',label:'content.cat_aarti'},{path:'/darshan',icon:'darshan',label:'ui.dailyDarshanNav'},{path:'/announcements',icon:'announcements',label:'content.announcements'},{path:'/temple-info',icon:'info',label:'content.info'},{path:'/calendar?tab=choghadiya',icon:'clock',label:'nirnay.choghadiya'},...(session?[{path:'/temple-inbox',icon:'bell' as const,label:'content.inbox' as const}]:[{path:'/register',icon:'user' as const,label:'ui.profile' as const}])]} />

 </div>;
}
export function TempleHome(){
 const {t}=useLanguage();const services=useServiceTiles();
 // Thal is already at the top of Home. Other personal shortcuts are grouped here,
 // not repeated in the public catalogue. The administrator hub replaces its submodules.
 const personal=homeServiceTiles(services);
 return <div className="space-y-3 sm:space-y-4">
  <div className="grid items-start gap-3 lg:grid-cols-2"><DarshanHero/><CalendarSummary/></div>
  {personal.length>0&&<section className="ssm-card !p-3"><h2 className="font-bold mb-2">{t('services.title')}</h2><div className="grid grid-cols-2 gap-2">{personal.map(item=><Link key={item.path} to={item.path} className="flex min-w-0 items-center gap-2 rounded-xl border border-black/10 p-2.5 dark:border-white/10"><UiIcon name={item.icon} size={20} className="shrink-0 text-saffron-text"/><span className="min-w-0 break-words text-sm font-semibold">{t(item.label)}</span></Link>)}</div></section>}
  <div className="grid grid-cols-2 gap-2">{tiles.map(item=><Link key={item.path} to={item.path} className="ssm-card-interactive flex items-center gap-2 !p-3"><UiIcon name={item.icon} className="shrink-0 text-saffron-text"/><span className="min-w-0 break-words text-sm font-semibold">{t(item.label)}</span><UiIcon name="chevron" size={16} className="ml-auto shrink-0"/></Link>)}</div>
  <AnnouncementSummary/>
 </div>;
}
