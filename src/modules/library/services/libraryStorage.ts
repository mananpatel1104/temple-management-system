import type {ContentRecord} from '../../temple-content/contentModel';
export const publicLibraryKey='ssm.public.library.downloads.v1';
const bookmarksKey='ssm.public.library.bookmarks.v1';
export function readSaved():ContentRecord[]{
 try{
  const data=JSON.parse(localStorage.getItem(publicLibraryKey)??'[]');
  return Array.isArray(data)?data.filter(r=>r&&r.kind==='library'&&r.state==='published'&&typeof r.title==='string'&&typeof r.id==='string'&&r.details&&typeof r.details.body==='string'):[];
 }catch{return [];}
}
export function readBookmarks():string[]{
 try{const data=JSON.parse(localStorage.getItem(bookmarksKey)??'[]');return Array.isArray(data)?data.filter(id=>typeof id==='string'):[];}catch{return [];}
}
export function setBookmark(id:string,saved:boolean){
 const list=readBookmarks().filter(v=>v!==id);
 if(saved)list.push(id);
 localStorage.setItem(bookmarksKey,JSON.stringify(list));
}
