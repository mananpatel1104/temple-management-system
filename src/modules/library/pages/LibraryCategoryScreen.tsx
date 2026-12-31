import {useState} from 'react';
import {useParams,Navigate} from 'react-router-dom';
import {templeContentPreview} from '@config/env';
import {useLanguage} from '@app/providers/LanguageProvider';
import {LIBRARY_CATEGORIES} from '../config/libraryCategories.config';
import {useLibraryContent} from '../hooks/useLibraryContent';
import {UnifiedCatalogue} from '../components/UnifiedCatalogue';
import {ReaderText} from '../components/ReaderText';
import {readingTitle} from '../services/libraryModel';
import {readBookmarks,setBookmark} from '../services/libraryStorage';

function BundledBookmark({id}:{id:string}){
 const {t}=useLanguage();const [saved,setSaved]=useState(()=>readBookmarks().includes(id));const [error,setError]=useState(false);
 return <><button className="ssm-action" onClick={()=>{try{setBookmark(id,!saved);setSaved(!saved);setError(false);}catch{setError(true);}}}>{t(saved?'library.removeBookmark':'library.bookmark')}</button>{error&&<p role="alert">{t('content.assetError')}</p>}</>;
}
export function LibraryCategoryScreen(){
 const {categoryId,itemId}=useParams<{categoryId:string;itemId:string}>();
 const {t}=useLanguage();
 const category=LIBRARY_CATEGORIES.find(c=>c.path===categoryId);
 const contentItems=useLibraryContent(category?.id??'aarti');
 if(!category)return <Navigate to="/not-found" replace/>;
 if(templeContentPreview&&category.id==='panchang')return <Navigate to="/calendar" replace/>;
 if(templeContentPreview&&category.id==='nirnay')return <Navigate to="/calendar?tab=calendar_doc" replace/>;
 const item=contentItems.find(entry=>entry.id===itemId);
 if(itemId&&!item)return <Navigate to={'/library/'+category.path} replace/>;
 return <div className="mx-auto w-full max-w-3xl space-y-4">
  <h1 className="text-app-xl font-bold">{t(category.titleKey)}</h1>
  {item?<article lang="gu" className="ssm-card space-y-4">
   <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-app-lg font-bold">{readingTitle(item)}</h2><BundledBookmark id={item.id} key={item.id}/></div>
   <ReaderText body={item.body} language="gu" verse={category.id!=='granths'}/>
  </article>:<UnifiedCatalogue category={category.id}/>}
 </div>;
}
