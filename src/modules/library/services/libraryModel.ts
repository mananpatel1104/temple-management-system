import type {LibraryContentItem} from '../types/libraryContent.types';
import type {LibraryCategoryId} from '../types/library.types';
import type {ContentRecord} from '../../temple-content/contentModel';

// Display metadata only. Original user-provided text files and IDs are unchanged.
const names:Record<string,{title:string;aliases:string}>={
 'nitya-niyam-shyam-tame-sachu-nanu':{title:'રે શ્યામ તમે સાચું નાણું',aliases:'Shyam Tame Sachu Nanu'},
 'nitya-niyam-aaj-mare-orde-re':{title:'આજ મારે ઓરડે રે',aliases:'Aaj Mare Orde Re'},
 'nitya-niyam-podhe-prabhu':{title:'પોઢે પ્રભુ',aliases:'Podhe Prabhu'},
 'nitya-niyam-have-mara-valane':{title:'હવે મારા વહાલાને',aliases:'Have Mara Valane Vhalane'},
 'nitya-niyam-chesta':{title:'ચેષ્ટા',aliases:'Chesta Cheshta'},
 'nitya-niyam-aora-aavo':{title:'ઓરા આવો શ્યામ સનેહી',aliases:'Aora Aura Aavo'},
};
export const cleanTitle=(value:string)=>value.replace(/\.(?:txt|docx?|pdf|rtf)$/i,'').replace(/_/g,' ').replace(/\s+/g,' ').trim();
export const readingTitle=(item:LibraryContentItem)=>names[item.id]?.title??cleanTitle(item.title);
export function searchKey(value:string){return value.normalize('NFC').toLocaleLowerCase().replace(/[_\s]+/g,' ').trim();}
export function matchesReading(item:LibraryContentItem,search:string,categoryTitle=''){
 const q=searchKey(search);
 return !q||[readingTitle(item),item.title,names[item.id]?.aliases??'',item.body,categoryTitle,item.categoryId.replace(/-/g,' ')].some(v=>searchKey(v).includes(q));
}
// Preserve every non-whitespace character and existing line order; only
// normalize line endings, outer whitespace and blank-line runs in the view.
export function readingParagraphs(body:string){
 return body.replace(/\r\n?/g,'\n').trim().split(/\n[\t ]*\n(?:[\t ]*\n)*/).map(part=>part.trim()).filter(Boolean);
}
export type VerifiedResource={id:string;category:LibraryCategoryId;title:string;keywords:string;publisher:string;url:string};
// Publisher-hosted reading pages checked 2027-01-01. No copied editions,
// lyrics, PDFs, music, artwork or scraped data is bundled.
export const verifiedResources:VerifiedResource[]=[
 {id:'vadtal-vachanamrut',category:'granths',title:'વચનામૃત',keywords:'Vachanamrut Vachanamrit Vadtal વચનામૃત',publisher:'શ્રી સ્વામિનારાયણ મંદિર, વડતાલ',url:'https://www.vadtalmandir.org/vachnamrut/vachnamrut_book/'},
 {id:'kundaldham-shikshapatri',category:'granths',title:'શિક્ષાપત્રી',keywords:'Shikshapatri Sikshapatri શિક્ષાપત્રી',publisher:'શ્રી સ્વામિનારાયણ મંદિર, કુંડળધામ અને કારેલીબાગ',url:'https://www.swaminarayanbhagwan.org/gu/sad-granth/shikshapatri'},
 {id:'vadtal-scriptures',category:'granths',title:'ધર્મગ્રંથો – વડતાલ ગાદી',keywords:'Scripture Satsangi Jivan Desh Vibhag Lekh સત્સંગીજીવન દેશ વિભાગ લેખ',publisher:'Swaminarayan Vadtal Gadi',url:'https://www.svg.org/literature/scripture/'},
 {id:'kundaldham-kirtan-sar',category:'kirtans',title:'કીર્તન સાર',keywords:'Kirtan Sar',publisher:'શ્રી સ્વામિનારાયણ મંદિર, કુંડળધામ અને કારેલીબાગ',url:'https://www.swaminarayanbhagwan.org/gu/sad-granth/kirtan-sar'},
 {id:'kundaldham-kirtan-mala',category:'kirtans',title:'કીર્તન માળા',keywords:'Kirtan Mala',publisher:'શ્રી સ્વામિનારાયણ મંદિર, કુંડળધામ અને કારેલીબાગ',url:'https://www.swaminarayanbhagwan.org/gu/sad-granth/kirtan-mala/part-1'},
 {id:'kundaldham-aadharanand',category:'kirtans',title:'આધારાનંદ કીર્તનાવલી',keywords:'Aadharanand Kirtanavali',publisher:'શ્રી સ્વામિનારાયણ મંદિર, કુંડળધામ અને કારેલીબાગ',url:'https://www.swaminarayanbhagwan.org/gu/sad-granth/aadharanand-kirtanavali'},
 {id:'kundaldham-shanti-path',category:'stotra-prarthana',title:'શાંતિપાઠ',keywords:'Shanti Path Shantipath',publisher:'શ્રી સ્વામિનારાયણ મંદિર, કુંડળધામ અને કારેલીબાગ',url:'https://www.swaminarayanbhagwan.org/gu/sad-granth/shanti-path'},
];
export function matchesResource(resource:VerifiedResource,search:string,categoryTitle=''){
 const q=searchKey(search);
 return !q||[resource.title,resource.keywords,resource.publisher,categoryTitle].some(v=>searchKey(v).includes(q));
}
export function matchesPublished(record:ContentRecord,search:string){
 const q=searchKey(search);
 return !q||[record.title,record.details.body??''].some(v=>searchKey(v).includes(q));
}
// Deduplicate identical normalized title + body, not merely titles: genuinely
// different editions with the same title remain available.
export const textIdentity=(title:string,body:string)=>searchKey(title)+'\u0000'+searchKey(body);
export function uniquePublished(records:ContentRecord[],bundled:LibraryContentItem[]){
 const ids=new Set<string>(),texts=new Set(bundled.map(item=>textIdentity(readingTitle(item),item.body)));
 return records.filter(record=>{
  if(record.kind!=='library'||record.state!=='published'||ids.has(record.id))return false;
  ids.add(record.id);
  const body=record.details.body;
  if(body&&!record.has_asset&&!record.details.url){const identity=textIdentity(cleanTitle(record.title),body);if(texts.has(identity))return false;texts.add(identity);}
  return true;
 });
}
