import {NavLink,useLocation} from 'react-router-dom';
import {useLanguage} from '@app/providers/LanguageProvider';
import {templeContentPreview} from '@config/env';
import {appRoutes} from '@app/router/routes.config';
import {UiIcon,type IconName} from './UiIcon';
import type {TranslationKey} from '@i18n/i18n.config';
type Tab={path:string;label:TranslationKey;icon:IconName};
const tabs:Tab[]=[
 {path:'/home',label:'nav.home',icon:'home'},
 {path:'/darshan',label:'ui.dailyDarshanNav',icon:'darshan'},
 {path:'/calendar',label:'ui.calendarNav',icon:'calendar'},
 {path:'/devotional-library',label:'nav.library',icon:'library'},
 {path:'/more',label:'nav.more',icon:'more'},
];
const explore:Tab[]=[
 {path:'/gallery',label:'nav.gallery',icon:'gallery'},
 {path:'/sabha',label:'content.sabha',icon:'sabha'},
 {path:'/announcements',label:'nav.announcements',icon:'announcements'},
];
export function BottomNavigationBar(){
 const {t}=useLanguage();const loc=useLocation();
 const list=templeContentPreview?tabs:appRoutes.map(r=>({path:'/'+r.path,label:r.navLabelKey,icon:r.navIcon}));
 const active=(route:Tab)=>loc.pathname===route.path||loc.pathname.startsWith(route.path+'/')||
  (route.path==='/devotional-library'&&loc.pathname.startsWith('/library'))||
  (route.path==='/gallery'&&loc.pathname.startsWith('/memories/'));
 const render=(route:Tab)=><NavLink end={route.path==='/home'} key={route.path} to={route.path} aria-label={t(route.label)} title={t(route.label)}
  className={'ssm-nav-link '+(active(route)?'ssm-nav-active':'')}><span className="ssm-nav-icon"><UiIcon name={route.icon}/></span><span className="min-w-0 break-words">{t(route.label)}</span></NavLink>;
 return <nav aria-label={t('nav.main')} className="ssm-navigation">
  <div className="ssm-nav-grid">{list.map(render)}</div>
  {templeContentPreview&&<div className="hidden lg:block mt-5 border-t border-black/10 pt-4 dark:border-white/10"><p className="px-3 mb-2 text-xs font-semibold text-text-secondary">{t('ui.browse')}</p><div className="flex flex-col gap-1">{explore.map(render)}</div></div>}
 </nav>;
}
