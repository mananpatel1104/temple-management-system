import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {useLanguage} from '@app/providers/LanguageProvider';
import {useOffline} from '@app/providers/OfflineProvider';
import {useVerifiedSession} from '@modules/daily-thal/hooks/useVerifiedSession';
import {UiIcon,type IconName} from '@app/layout/UiIcon';
import type {TranslationKey} from '@i18n/i18n.config';
import {useServiceTiles} from './useServiceTiles';
import {nirnayDay,upcomingObservance,tithiLabel} from '@modules/nirnay/nirnayModel';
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
 {path:'/library/granths',icon:'library',label:'content.cat_granths'},{path:'/library/kirtans',icon:'music',label:'content.cat_kirtans'},
 {path:'/library/aarti/aarti-jay-sadguru-swami',icon:'lamp',label:'content.cat_aarti'},{path:'/calendar?tab=festival',icon:'calendar',label:'content.festival'},
 {path:'/announcements',icon:'announcements',label:'content.announcements'},{path:'/calendar?tab=choghadiya',icon:'clock',label:'nirnay.choghadiya'},
];
export function TileLinks({items}:{items:Tile[]}){
 const {t}=useLanguage();return <div className="grid grid-cols-4 gap-2 sm:gap-3">{items.map(item=><Link key={item.path} to={item.path} className="ssm-tile"><span className="ssm-tile-icon"><UiIcon name={item.icon}/></span><span className="min-w-0 break-words text-xs sm:text-sm leading-snug">{t(item.label)}</span></Link>)}</div>;
}
function ServiceCards({items}:{items:Tile[]}){
 const {t}=useLanguage();return <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{items.map(item=><Link key={item.path} to={item.path} className="ssm-card flex min-h-[92px] flex-col justify-between gap-2 hover:!border-saffron/60"><span className="ssm-tile-icon"><UiIcon name={item.icon}/></span><span className="flex justify-between items-center gap-1 font-semibold text-sm leading-snug break-words">{t(item.label)}<UiIcon name="chevron" size={16} className="shrink-0 text-saffron"/></span></Link>)}</div>;
}
function DarshanHero(){
 const {t}=useLanguage();const {record,loading}=useHomeRecord('darshan');const [url,setUrl]=useState<string|null>(null);const live=useHomeRecord('live_darshan');
 useEffect(()=>{let active=true;setUrl(null);if(record?.has_asset)contentApi.asset(record).then(x=>{if(active)setUrl(x.url);},()=>null);return()=>{active=false;};},[record]);
 return <article className="ssm-card !p-0 overflow-hidden">
  <Link to="/darshan" className="block">
   {url&&record?<div className="bg-[#201b16]"><img src={url} alt={record.title} className="block w-full h-[clamp(145px,37vw,310px)] object-contain" onError={()=>setUrl(null)}/></div>:
   <div className="flex items-center gap-3 bg-gradient-to-br from-saffron/20 to-golden/10 p-4 sm:p-6"><img src={`${import.meta.env.BASE_URL}icons/temple-logo.png`} alt="" className="w-16 h-16 sm:w-24 sm:h-24 object-contain shrink-0"/><p className="text-sm font-medium text-text-secondary">{t(loading?'common.loading':'ui.noDarshan')}</p></div>}
   <div className="flex items-center justify-between gap-3 p-3 sm:p-4"><div className="min-w-0"><h2 className="ssm-section-title">{t(record&&record.content_date!==indiaToday()?'ui.recentDarshan':'content.darshan')}</h2>{record&&<p className="text-sm text-text-secondary break-words">{record.title}{record.content_date?' · '+record.content_date:''}</p>}</div><UiIcon name="chevron" className="shrink-0"/></div>
  </Link>
  {live.record?.details.url&&<Link className="flex gap-2 items-center border-t border-black/10 p-3 dark:border-white/10 font-semibold text-sm" to="/darshan?tab=live_darshan"><UiIcon name="darshan"/>{t('ui.live')}<UiIcon name="chevron" size={16}/></Link>}
 </article>;
}
function CalendarSummary(){
 const {t}=useLanguage();const today=indiaToday();const p=nirnayDay(today),f=upcomingObservance(today);
 return <div className="ssm-card !p-3 divide-y divide-black/10 dark:divide-white/10">
  <Link to="/calendar" className="flex items-center gap-3 pb-2"><span className="ssm-tile-icon shrink-0"><UiIcon name="calendar"/></span><div className="min-w-0 flex-1"><h2 className="font-bold">{t('nirnay.today')}</h2><p className="text-sm text-text-secondary break-words">{p?[p.maas,p.paksha,tithiLabel(p.tithi)].join(' '):t('nirnay.unavailable')}</p></div><UiIcon name="chevron" size={18}/></Link>
  <Link to="/calendar?tab=festival" className="flex items-center gap-3 pt-2"><span className="ssm-tile-icon shrink-0"><UiIcon name="lamp"/></span><div className="min-w-0 flex-1"><h2 className="font-bold">{t('ui.nextFestival')}</h2><p className="text-sm text-text-secondary break-words">{f?.festival?f.festival.title+' · '+f.date:t('nirnay.noObservances')}</p></div><UiIcon name="chevron" size={18}/></Link>
 </div>;
}
function AnnouncementSummary(){
 const {t}=useLanguage();const {record,loading}=useHomeRecord('announcement');
 return <Link to="/announcements" className="ssm-card flex items-center gap-3 !p-3"><span className="ssm-tile-icon shrink-0"><UiIcon name="announcements"/></span><div className="flex-1 min-w-0"><h2 className="font-bold">{t('content.announcements')}</h2><p className="text-sm text-text-secondary line-clamp-1 break-words">{record?.title??t(loading?'common.loading':'ui.noUpdates')}</p></div><UiIcon name="chevron" size={18}/></Link>;
}
export function TempleLinks(){
 const {t}=useLanguage();const {session}=useVerifiedSession();const services=useServiceTiles();
 return <div className="space-y-3">
 {services.length>0&&<section className="space-y-2"><h2 className="ssm-section-title">{t('services.title')}</h2><ServiceCards items={services}/></section>}
<h2 className="ssm-section-title">{t('ui.templeServices')}</h2>
 <TileLinks items={[{path:'/gallery',icon:'gallery',label:'nav.gallery'},{path:'/sabha',icon:'sabha',label:'content.sabha'},{path:'/calendar',icon:'calendar',label:'ui.calendarNav'},{path:'/library',icon:'library',label:'nav.library'},{path:'/darshan',icon:'darshan',label:'ui.dailyDarshanNav'},{path:'/announcements',icon:'announcements',label:'content.announcements'},{path:'/temple-info',icon:'info',label:'content.info'},{path:'/calendar?tab=choghadiya',icon:'clock',label:'nirnay.choghadiya'},...(session?[{path:'/temple-inbox',icon:'bell' as const,label:'content.inbox' as const}]:[{path:'/register',icon:'user' as const,label:'ui.profile' as const}])]} />

 </div>;
}
export function TempleHome(){
 const {t}=useLanguage();const services=useServiceTiles();const primaryServices=services.some(s=>s.path==='/administrator')?services.filter(s=>!s.path.startsWith('/content-admin')):services;return <div className="space-y-3 sm:space-y-4">
  <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]"><DarshanHero/><div className="space-y-3"><CalendarSummary/><AnnouncementSummary/></div></div>
  <section><div className="flex justify-between items-center gap-2 mb-2"><h2 className="ssm-section-title">{t('ui.explore')}</h2><Link className="ssm-action" to="/more">{t('ui.viewAll')}<UiIcon name="chevron" size={16}/></Link></div>{services.length>0&&<div className="mb-3"><h3 className="text-sm font-semibold text-text-secondary mb-2">{t('services.title')}</h3><ServiceCards items={primaryServices}/></div>}<TileLinks items={tiles}/></section>
 </div>;
}
