import { useState,type FormEvent } from 'react';
import { useLanguage } from '@app/providers/LanguageProvider';
import type { ThalData,ThalFamily } from '../types/thal.types';
import { CallNumber,thalButton,thalField,thalPanel } from './ThalDayCard';
type Write=(input:Record<string,unknown>)=>Promise<boolean>;

function FamilyForm({family,write,busy,onClose}:{family:ThalFamily|null;write:Write;busy:boolean;onClose:()=>void}) {
  const {t}=useLanguage();
  const [name,setName]=useState(family?.family_name??'');
  const [alias,setAlias]=useState(family?.display_name??'');
  const [contact,setContact]=useState(family?.contact_name??'');
  const [mobile,setMobile]=useState(family?.mobile??'');
  const [alt,setAlt]=useState(family?.alternate_mobile??'');
  const [active,setActive]=useState(family?.active??true);
  const submit=async(e:FormEvent)=>{
    e.preventDefault();
    if(await write({action:'family_save',familyId:family?.family_id??null,familyName:name,displayName:alias,contactName:contact,mobile,alternateMobile:alt,active}))onClose();
  };
  return <form data-protect-draft className={thalPanel+' space-y-3'} onSubmit={e=>void submit(e)}>
    <h3 className="font-bold">{t(family?'thalModule.editFamily':'thalModule.addFamily')}</h3>
    <label className="block text-app-sm">{t('thalModule.familyName')}<input className={thalField} required maxLength={100} value={name} onChange={e=>setName(e.target.value)}/></label>
    <label className="block text-app-sm">{t('refinement.familiarName')}<input className={thalField} maxLength={80} value={alias} onChange={e=>setAlias(e.target.value)}/><span className="text-xs text-text-secondary">{t('refinement.familiarHelp')}</span></label>
    <label className="block text-app-sm">{t('thalModule.contactName')}<input className={thalField} required maxLength={100} value={contact} onChange={e=>setContact(e.target.value)}/></label>
    <label className="block text-app-sm">{t('thalModule.mobile')}<input className={thalField} required type="tel" maxLength={32} value={mobile} onChange={e=>setMobile(e.target.value)}/></label>
    <label className="block text-app-sm">{t('thalModule.alternate')}<input className={thalField} type="tel" maxLength={32} value={alt} onChange={e=>setAlt(e.target.value)}/></label>
    {family&&<label className="flex items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-saffron" checked={active} onChange={e=>setActive(e.target.checked)}/>{t('thalModule.active')}</label>}
    <p className="text-app-sm text-text-secondary">{t('thalModule.familyInfo')}</p>
    <div className="flex flex-wrap gap-2"><button className={thalButton+' bg-saffron/10'} disabled={busy}>{t('common.save')}</button><button type="button" className={thalButton} disabled={busy} onClick={onClose}>{t('common.cancel')}</button></div>
  </form>;
}
function FamilyLinks({family,data,write,busy}:{family:ThalFamily;data:ThalData;write:Write;busy:boolean}) {
  const {t}=useLanguage();
  const [member,setMember]=useState('');
  return <div className="mt-3 border-t border-black/10 pt-3 dark:border-white/10">
    <h3 className="text-app-sm font-semibold">{t('thalModule.linked')}</h3>
    <p className="text-app-sm text-text-secondary">{t('thalModule.linkHelp')}</p>
    {data.links?.filter(link=>link.family_id===family.family_id).map(link=><div key={link.member_id} className="my-2 flex flex-wrap items-center justify-between gap-2">
      <p className="break-words text-app-sm">{link.full_name} · {link.member_id}</p>
      <button className={thalButton} disabled={busy||!data.fresh_owner} onClick={()=>{if(window.confirm(t('thalModule.confirmUnlink')))void write({action:'unlink',familyId:family.family_id,memberId:link.member_id});}}>{t('thalModule.unlink')}</button>
    </div>)}
    {!data.fresh_owner&&<p className="mt-2 text-app-sm text-danger">{t('thalModule.freshRequired')}</p>}
    {family.active&&<form data-protect-draft className="mt-2 flex flex-wrap gap-2" onSubmit={async e=>{
      e.preventDefault();const form=e.currentTarget;if(window.confirm(t('thalModule.confirmLink'))&&await write({action:'link',familyId:family.family_id,memberId:member.trim()})){setMember('');form.removeAttribute('data-unsaved');}
    }}>
      <input className={thalField+' min-w-0 flex-1'} aria-label={t('thalModule.memberId')} placeholder={t('thalModule.memberId')} required maxLength={100} value={member} onChange={e=>setMember(e.target.value)}/>
      <button className={thalButton} disabled={busy||!data.fresh_owner||!member.trim()}>{t('thalModule.link')}</button>
    </form>}
  </div>;
}
export function ThalFamilies({data,write,busy}:{data:ThalData;write:Write;busy:boolean}) {
  const {t}=useLanguage();
  const [editing,setEditing]=useState<ThalFamily|null|undefined>(undefined);
  const [search,setSearch]=useState('');
  const families=(data.families??[]).filter(f=>[f.family_name,f.display_name??'',f.contact_name,f.mobile].some(v=>v.toLowerCase().includes(search.toLowerCase())))
    .sort((a,b)=>a.family_name.localeCompare(b.family_name));
  return <section className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold text-app-lg">{t('thalModule.families')}</h2><button className={thalButton+' bg-saffron/10'} disabled={busy} onClick={()=>setEditing(null)}>{t('thalModule.addFamily')}</button></div>
    {editing!==undefined&&<FamilyForm key={editing?.family_id??'new'} family={editing} write={write} busy={busy} onClose={()=>setEditing(undefined)}/>}
    <input className={thalField} aria-label={t('thalModule.searchFamily')} placeholder={t('thalModule.searchFamily')} value={search} onChange={e=>setSearch(e.target.value)}/>
    {families.length===0&&<p className="text-text-secondary">{t('thalModule.noFamilies')}</p>}
    <div className="grid items-start gap-3 lg:grid-cols-2">
      {families.map(f=><article key={f.family_id} className={thalPanel+' space-y-3'}>
        <div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0"><h3 className="break-words font-semibold">{f.family_name}</h3>{f.display_name&&<p className="text-app-sm font-medium">{t('refinement.familiarName')}: {f.display_name}</p>}<p className="text-app-sm text-text-secondary">{f.contact_name} · {t(f.active?'thalModule.active':'thalModule.inactive')}</p></div>
          <button className={thalButton} disabled={busy} onClick={()=>{setEditing(f);window.scrollTo({top:0,behavior:'smooth'});}}>{t('common.edit')}</button></div>
        <div className="flex flex-wrap gap-2"><CallNumber number={f.mobile}/>{f.alternate_mobile&&<CallNumber number={f.alternate_mobile}/>}</div>
        {data.is_owner&&<FamilyLinks family={f} data={data} write={write} busy={busy}/>}
      </article>)}
    </div>
  </section>;
}
function RosterRow({day,family,families,write,busy}:{day:number;family:string|null;families:ThalFamily[];write:Write;busy:boolean}) {
  const {t}=useLanguage();
  const [value,setValue]=useState(family??'');
  return <form data-protect-draft className="flex flex-wrap items-center gap-2 rounded-xl border border-black/10 p-3 dark:border-white/10" onSubmit={async e=>{
    e.preventDefault();const form=e.currentTarget;if(window.confirm(t('thalModule.confirmAssignment'))&&await write({action:'assignment',day,familyId:value||null}))form.removeAttribute('data-unsaved');
  }}>
    <label className="flex min-w-0 flex-1 items-center gap-3">
      <span className="w-8 shrink-0 font-bold tabular-nums">{day}</span>
      <select className={thalField+' min-w-0'} aria-label={t('thalModule.calendarDay')+' '+day} value={value} onChange={e=>setValue(e.target.value)}>
        <option value="">{t('thalModule.unassigned')}</option>
        {families.filter(f=>f.active||f.family_id===family).map(f=><option key={f.family_id} value={f.family_id}>{f.family_name}{f.display_name?' · '+f.display_name:''}</option>)}
      </select>
    </label>
    <button className={thalButton} disabled={busy||value===(family??'')}>{t('common.save')}</button>
  </form>;
}
export function ThalRoster({data,write,busy}:{data:ThalData;write:Write;busy:boolean}) {
  const {t}=useLanguage();
  return <section className={thalPanel+' space-y-3'}>
    <h2 className="font-bold text-app-lg">{t('thalModule.roster')}</h2>
    <p className="text-app-sm text-text-secondary">{t('thalModule.rosterHelp')}</p>
    <div className="grid gap-2 lg:grid-cols-2">
      {(data.slots??[]).map(s=><RosterRow key={s.day+'-'+(s.family_id??'none')} day={s.day} family={s.family_id} families={data.families??[]} write={write} busy={busy}/>)}
    </div>
  </section>;
}
