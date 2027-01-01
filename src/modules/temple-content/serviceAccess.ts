import type {Access,Kind} from './contentModel';
import {canManage} from './contentModel';
import type {IconName} from '@app/layout/UiIcon';
import type {TranslationKey} from '@i18n/i18n.config';
export type ServiceTile={path:string;icon:IconName;label:TranslationKey};
export type ServiceAccess={thal:boolean;finance:boolean;owner:boolean;content:Access|null};
const management: {kind:Kind;icon:IconName;label:TranslationKey}[]=[
 {kind:'album',icon:'gallery',label:'services.gallery'},
 {kind:'darshan',icon:'darshan',label:'services.darshan'},
 {kind:'festival',icon:'calendar',label:'services.calendar'},
 {kind:'library',icon:'library',label:'services.library'},
 {kind:'yuva',icon:'sabha',label:'services.yuva'},
 {kind:'ladies',icon:'sabha',label:'services.ladies'},
 {kind:'announcement',icon:'announcements',label:'services.announcements'},
 {kind:'temple_info',icon:'info',label:'content.info'}
];
export function authorizedTiles(a:ServiceAccess):ServiceTile[]{
 const items:ServiceTile[]=[];
 if(a.thal)items.push({path:'/thal',icon:'thal',label:'thalModule.title'});
 if(a.finance)items.push({path:'/money',icon:'finance',label:'finance.title'});
 if(a.owner)items.push({path:'/administrator',icon:'shield',label:'admin.title'});
 if(a.content&&Array.isArray(a.content.permissions)){
  if(a.content.owner||a.content.permissions.includes('yuva_sabha.view')||a.content.permissions.includes('yuva_sabha.manage'))items.push({path:'/sabha?tab=yuva',icon:'sabha',label:'content.yuva'});
  for(const m of management)if(canManage(a.content,m.kind))items.push({path:'/content-admin?kind='+m.kind,icon:m.icon,label:m.label});
  if(management.some(m=>canManage(a.content!,m.kind)))items.push({path:'/content-admin',icon:'settings',label:'content.manage'});
 }
 return items;
}

/** Home already has a compact Thal link; an owner reaches management via the admin hub. */
export function homeServiceTiles(services:ServiceTile[]):ServiceTile[]{
 const owner=services.some(s=>s.path==='/administrator');
 return services.filter(s=>s.path!=='/thal'&&(!owner||!s.path.startsWith('/content-admin'))&&
  !(s.path==='/content-admin'&&services.some(x=>x.path.startsWith('/content-admin?'))));
}
