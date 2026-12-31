import {useState} from 'react';
import {useLanguage} from '@app/providers/LanguageProvider';
import {readingParagraphs} from '../services/libraryModel';

const sizes=[1,1.2,1.4,1.65,1.9];
const spaces=[1.55,1.85,2.15];
function preference(key:string,max:number,fallback:number){
 try{const raw=localStorage.getItem(key);if(raw===null)return fallback;const n=Number(raw);return Number.isInteger(n)&&n>=0&&n<max?n:fallback;}catch{return fallback;}
}
function persist(key:string,value:number){try{localStorage.setItem(key,String(value));}catch{/* preferences remain usable in memory */}}
export function ReaderText({body,language,verse=false}:{body:string;language?:string;verse?:boolean}){
 const {t}=useLanguage();
 const [size,setSize]=useState(()=>preference('ssm.public.reader.size',sizes.length,1));
 const [spacing,setSpacing]=useState(()=>preference('ssm.public.reader.spacing',spaces.length,1));
 function resize(next:number){setSize(next);persist('ssm.public.reader.size',next);}
 function reSpace(next:number){setSpacing(next);persist('ssm.public.reader.spacing',next);}
 return <div className="space-y-4">
  <div className="flex flex-wrap items-center gap-3 rounded-xl border border-black/10 p-3 dark:border-white/10">
   <div className="flex items-center gap-2" role="group" aria-label={t('library.reader.textSize')}>
    <button type="button" className="ssm-action min-w-[44px]" aria-label={t('library.reader.smaller')} disabled={size===0} onClick={()=>resize(size-1)}>A−</button>
    <button type="button" className="ssm-action min-w-[44px]" aria-label={t('library.reader.larger')} disabled={size===sizes.length-1} onClick={()=>resize(size+1)}>A+</button>
   </div>
   <label className="flex flex-wrap items-center gap-2 text-app-sm">{t('library.reader.spacing')}<select className="rounded-lg border border-black/10 bg-transparent p-2 dark:border-white/10" value={spacing} onChange={e=>reSpace(Number(e.target.value))}>
    <option value={0}>{t('library.reader.compact')}</option><option value={1}>{t('library.reader.normal')}</option><option value={2}>{t('library.reader.relaxed')}</option>
   </select></label>
  </div>
  <div lang={language} className={'space-y-3 break-words text-text-primary '+(verse?'text-center':'text-start')} style={{fontSize:sizes[size]+'rem',lineHeight:spaces[spacing]}}>
   {readingParagraphs(body).map((paragraph,index)=><p key={index} className="whitespace-pre-line">{paragraph}</p>)}
  </div>
 </div>;
}
