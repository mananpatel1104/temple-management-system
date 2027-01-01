import {Link,Navigate,useSearchParams} from 'react-router-dom';
import {templeContentPreview} from '@config/env';
import {useLanguage} from '@app/providers/LanguageProvider';
import {UiIcon} from '@app/layout/UiIcon';
import {LibraryCategoryCard} from '../components/LibraryCategoryCard';
import {LIBRARY_CATEGORIES} from '../config/libraryCategories.config';
import {UnifiedCatalogue} from '../components/UnifiedCatalogue';

export function LibraryScreen(){
 const {t}=useLanguage();
 const [params,setParams]=useSearchParams();
 // Compatibility for old /devotional-library?category= links; there is only one library.
 const category=LIBRARY_CATEGORIES.find(c=>c.id===params.get('category')&&!['panchang','nirnay'].includes(c.id));
 if(category){const next=new URLSearchParams(params);next.delete('category');return <Navigate replace to={'/library/'+category.path+(next.size?'?'+next:'')}/>;}
 const search=(params.get('search')??'').slice(0,150);
 const saved=params.get('saved')==='1';
 const detail=params.has('view');
 const results=!!search.trim()||saved||detail||params.get('category')==='all';
 const update=(value:string)=>setParams(value?{search:value}:{},{replace:true});
 return <section className="mx-auto w-full max-w-4xl space-y-4">
  <h1 className="text-app-xl font-bold">{t(saved?'library.saved':'nav.library')}</h1>
  {!saved&&!detail&&<div className="ssm-card flex items-center gap-2 !p-3 focus-within:border-saffron">
   <UiIcon name="library" className="shrink-0 text-saffron-text"/>
   <input type="search" value={search} maxLength={150} onChange={e=>update(e.target.value)} aria-label={t('library.searchAll')} placeholder={t('library.searchAll')} className="min-w-0 flex-1 bg-transparent text-app-base outline-none"/>
   {search&&<button className="ssm-action" onClick={()=>update('')}>{t('library.clearSearch')}</button>}
  </div>}
  {results?<UnifiedCatalogue/>:<div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
   {LIBRARY_CATEGORIES.filter(c=>!templeContentPreview||!['panchang','nirnay'].includes(c.id)).map(category=><LibraryCategoryCard key={category.id} category={category}/>)}
   <Link to="/library?saved=1" className="ssm-tile min-h-[108px] p-3"><span className="ssm-tile-icon"><UiIcon name="library"/></span><span className="text-app-base">{t('library.saved')}</span></Link>
  </div>}
 </section>;
}
