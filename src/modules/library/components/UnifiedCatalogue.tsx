import {useEffect,useState} from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import {useLanguage} from '@app/providers/LanguageProvider';
import {useOffline} from '@app/providers/OfflineProvider';
import {UiIcon} from '@app/layout/UiIcon';
import {templeContentPreview} from '@config/env';
import {LIBRARY_CONTENT} from '../content';
import {LIBRARY_CATEGORIES} from '../config/libraryCategories.config';
import type {LibraryCategoryId} from '../types/library.types';
import {cleanTitle,matchesPublished,matchesReading,matchesResource,readingTitle,uniquePublished,verifiedResources} from '../services/libraryModel';
import {readBookmarks,readSaved} from '../services/libraryStorage';
import {contentApi} from '../../temple-content/contentService';
import {indiaToday,type ContentList} from '../../temple-content/contentModel';
import {ContentCard} from '../../temple-content/ContentPublic';
import {ReaderText} from './ReaderText';

const originals=Object.values(LIBRARY_CONTENT).flat();
const rowClass='ssm-card flex w-full min-h-[64px] items-center gap-3 text-start';
export function UnifiedCatalogue({category}:{category?:LibraryCategoryId}){
 const {t}=useLanguage();
 const {isOffline}=useOffline();
 const [params,setParams]=useSearchParams();
 const search=(params.get('search')??'').slice(0,150);
 const saved=params.get('saved')==='1';
 const view=params.get('view');
 const offset=Math.floor(Math.max(0,Math.min(100000,Number(params.get('offset'))||0)));
 const online=templeContentPreview&&!isOffline&&!saved;
 const [retry,setRetry]=useState(0);
 const [result,setResult]=useState<{key:string;data:ContentList|null}|null>(null);
 const requestKey=JSON.stringify([category,search,offset,retry,online]);
 useEffect(()=>{
  if(!online)return;
  let active=true;
  const timer=window.setTimeout(()=>{
   contentApi.list('library',{category,search,offset}).then(data=>{if(active)setResult({key:requestKey,data});},()=>{if(active)setResult({key:requestKey,data:null});});
  },search?250:0);
  return()=>{active=false;window.clearTimeout(timer);};
 },[category,search,offset,online,requestKey]);
 const current=result?.key===requestKey?result:null;
 const data=current?.data;
 const setFilters=(values:Record<string,string>,replace=false)=>setParams(old=>{const next=new URLSearchParams(old);for(const [k,v] of Object.entries(values)){if(v)next.set(k,v);else next.delete(k);}return next;},{replace});
 const titleFor=(id:LibraryCategoryId)=>{const c=LIBRARY_CATEGORIES.find(c=>c.id===id);return c?t(c.titleKey):id;};
 const bookmarkIds=saved?readBookmarks():[];
 const local=originals.filter(item=>(!category||item.categoryId===category)&&(!saved||bookmarkIds.includes(item.id))&&matchesReading(item,search,titleFor(item.categoryId)));
 const resourceList=templeContentPreview&&!saved?verifiedResources.filter(r=>(!category||r.category===category)&&matchesResource(r,search,titleFor(r.category))):[];
 const savedRecords=readSaved().filter(r=>(!category||r.details.category===category)&&matchesPublished(r,search));
 const allRemote=(online?data?.records??[]:saved||isOffline?savedRecords:[]).filter(r=>!category||r.details.category===category);
 const remote=uniquePublished(allRemote,originals);
 const record=allRemote.find(r=>r.id===view&&r.kind==='library'&&r.state==='published');
 if(view){
  if(online&&!current)return <p role="status">{t('common.loading')}</p>;
  if(online&&!data)return <div className="ssm-card space-y-2"><p role="alert">{t('content.loadError')}</p><button className="ssm-action" onClick={()=>setRetry(n=>n+1)}>{t('common.retry')}</button></div>;
  if(!record)return <p className="ssm-card" role="status">{t('content.missingItem')}</p>;
  return <ContentCard record={record} displayTitle={cleanTitle(record.title)} today={data?.today??indiaToday()} showAsset={online} bodyElement={record.details.body?<ReaderText body={record.details.body} language={record.details.language==='gu'?'gu':undefined}/>:undefined}/>;
 }
 const localSuffix=saved?'?saved=1':!category&&search?'?search='+encodeURIComponent(search):'';
 const showLocal=offset===0||!online;
 const showEmpty=(!showLocal||(!local.length&&!resourceList.length))&&!remote.length&&(!online||!!data);
 return <div className="space-y-3">
  {showLocal&&local.map(item=><Link key={item.id} to={'/library/'+item.categoryId+'/'+item.id+localSuffix} className={rowClass}>
   <span className="ssm-tile-icon shrink-0"><UiIcon name="library"/></span><span className="min-w-0 flex-1"><span className="block break-words font-semibold" lang="gu">{readingTitle(item)}</span>{!category&&<span className="text-app-sm text-text-secondary">{titleFor(item.categoryId)}</span>}</span><UiIcon name="chevron" className="shrink-0 text-saffron"/>
  </Link>)}
  {showLocal&&resourceList.map(r=><a key={r.id} href={r.url} target="_blank" rel="noopener noreferrer" className={rowClass}>
   <span className="ssm-tile-icon shrink-0"><UiIcon name="library"/></span><span className="min-w-0 flex-1"><span className="block break-words font-semibold" lang="gu">{r.title}</span><span className="block break-words text-app-sm text-text-secondary">{r.publisher}</span><span className="block text-app-sm text-saffron">{t('library.onlineSource')}</span></span><UiIcon name="chevron" className="shrink-0 text-saffron"/>
  </a>)}
  {remote.map(record=><button type="button" key={record.id} className={rowClass} onClick={()=>setFilters({view:record.id})}>
   <span className="ssm-tile-icon shrink-0"><UiIcon name={record.asset_mime?.startsWith('audio/')?'music':'library'}/></span><span className="min-w-0 flex-1"><span className="block break-words font-semibold">{cleanTitle(record.title)}</span>{!category&&record.details.category&&<span className="text-app-sm text-text-secondary">{titleFor(record.details.category as LibraryCategoryId)}</span>}</span><UiIcon name="chevron" className="shrink-0 text-saffron"/>
  </button>)}
  {online&&!current&&<p role="status">{t('common.loading')}</p>}
  {online&&current&&!data&&<div className="ssm-card space-y-2"><p role="alert">{t('content.loadError')}</p><button className="ssm-action" onClick={()=>setRetry(n=>n+1)}>{t('common.retry')}</button></div>}
  {isOffline&&!saved&&<p className="text-app-sm text-text-secondary">{t('content.offlineLibrary')}</p>}
  {showEmpty&&<p className="ssm-card">{t('content.empty')}</p>}
  {online&&data&&data.total>50&&<div className="flex items-center justify-between gap-2"><button className="ssm-action" disabled={!offset} onClick={()=>setFilters({offset:offset>50?String(offset-50):''},true)}>{t('admin.previous')}</button><span>{offset+1}–{Math.min(offset+50,data.total)}</span><button className="ssm-action" disabled={offset+50>=data.total} onClick={()=>setFilters({offset:String(offset+50)},true)}>{t('admin.next')}</button></div>}
 </div>;
}
