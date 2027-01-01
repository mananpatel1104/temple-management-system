/** A direct-opened internal page must never send a user to an unknown external history entry. */
export function parentPage(path:string,search=''):string{
 const params=new URLSearchParams(search);
 if(params.has('view')||params.has('photo')){
  params.delete('view');params.delete('photo');
  const rest=params.toString();return path+(rest?'?'+rest:'');
 }
 if(path==='/calendar'&&params.get('tab')==='choghadiya_reference'){
  const back=new URLSearchParams({tab:'choghadiya'});
  for(const key of ['solarDate','fromDate']){const value=params.get(key);if(value&&/^\d{4}-\d{2}-\d{2}$/.test(value))back.set(key,value);}
  return '/calendar?'+back.toString();
 }
 if(path==='/calendar'&&params.get('tab')==='choghadiya'){
  const date=params.get('fromDate');
  return date&&/^\d{4}-\d{2}-\d{2}$/.test(date)?'/calendar?month='+date.slice(0,7)+'&date='+date:'/calendar';
 }
 if(params.has('date')){params.delete('date');params.delete('offset');const rest=params.toString();return path+(rest?'?'+rest:'');}
 if(path==='/content-admin'&&params.get('kind')==='event'){
  const date=params.get('calendarDate');
  if(date&&/^20\d{2}-\d{2}-\d{2}$/.test(date))return '/calendar?month='+date.slice(0,7)+'&date='+date;
 }
 if(path==='/content-admin'&&params.has('kind'))return '/content-admin';
 if(path==='/calendar'&&params.get('tab')==='local_panchang')return '/calendar?tab=calendar_doc';
 if(path==='/calendar'&&params.get('tab')==='local_festival')return '/calendar?tab=festival';
 if(params.has('tab')){return path;}
 if(['/money','/thal'].includes(path)&&params.has('section'))return path;
 if(path==='/devotional-library')return '/library';
 if(path==='/library'&&(params.has('search')||params.has('saved')||params.has('category')))return '/library';
 if(path.startsWith('/memories/'))return '/gallery';
 if(path.startsWith('/gallery/'))return '/gallery';
 if(/^\/library\/[^/]+\/[^/]+$/.test(path)){
  if(params.get('saved')==='1')return '/library?saved=1';
  if(params.get('search'))return '/library?search='+encodeURIComponent(params.get('search')!);
  return path.slice(0,path.lastIndexOf('/'));
 }
 if(path.startsWith('/library/'))return '/library';
 if(path.startsWith('/announcements/'))return '/announcements';
 if(path.startsWith('/administrator/'))return '/administrator';
 if(path==='/content-admin')return '/more';
 if(['/temple-inbox','/notifications','/register','/administrator','/money','/editor-login','/member-management','/audit-log','/temple-info'].includes(path))return '/more';
 return '/home';
}

/**
 * Back is a logical parent action, not global browser history. Reuse history
 * only if the immediately preceding entry really is that parent, so normal
 * scroll restoration still works. Do not cross into a previously visited
 * unrelated main section. The album exception retains its prior public filters.
 */
export function backDecision(path:string,search:string,previous?:{path:string;search:string}):{target:string;pop:boolean}{
 const target=parentPage(path,search);
 const prev=previous?previous.path+previous.search:'';
 const same=(a:string,b:string)=>{
  const [ap,as='']=a.split('?'),[bp,bs='']=b.split('?');
  const qa=new URLSearchParams(as),qb=new URLSearchParams(bs);qa.sort();qb.sort();
  return ap===bp&&qa.toString()===qb.toString();
 };
 if(previous&&same(prev,target))return {target,pop:true};
 if(previous&&target==='/gallery'&&path.startsWith('/memories/')&&previous.path==='/gallery'){
  const filters=new URLSearchParams(previous.search);
  if([...filters.keys()].every(key=>['search','year','month','offset','tab'].includes(key))&&(!filters.has('tab')||filters.get('tab')==='album'))return {target:prev,pop:true};
 }
 return {target,pop:false};
}
