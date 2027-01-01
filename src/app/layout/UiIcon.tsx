import type { ReactNode } from 'react';
export type IconName='home'|'darshan'|'calendar'|'library'|'more'|'gallery'|'sabha'|'bell'|'back'|'chevron'|'thal'|'finance'|'info'|'shield'|'user'|'music'|'lamp'|'settings'|'announcements'|'clock';
const paths:Record<IconName,ReactNode>={
 clock:<><circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/></>,
 home:<><path d="m3 10 9-7 9 7v10H15v-7H9v7H3z"/></>,
 darshan:<><path d="M12 2c2.5 3.4 4 6 4 9a4 4 0 0 1-8 0c0-3 1.5-5.6 4-9Z"/><path d="M3 13c0 5 4 8 9 8s9-3 9-8c-3 0-6 1-9 4-3-3-6-4-9-4Z"/></>,
 calendar:<><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18M8 15h2m4 0h2"/></>,
 library:<><path d="M12 6C9 3 5 3 2 4v15c4-1 7-1 10 2 3-3 6-3 10-2V4c-3-1-7-1-10 2Zm0 0v15"/></>,
 more:<><path d="M4 6h16M4 12h16M4 18h16"/></>,
 gallery:<><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1.5"/><path d="m3 17 5-5 4 4 4-6 5 6"/></>,
 sabha:<><circle cx="9" cy="7" r="3"/><path d="M3 20v-4a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v4M16 4a3 3 0 0 1 0 6m2 3c2 1 3 3 3 7"/></>,
 bell:<><path d="M6 8a6 6 0 0 1 12 0v5l2 3H4l2-3ZM10 20h4"/></>,
 back:<path d="m14 5-7 7 7 7"/>,chevron:<path d="m9 5 7 7-7 7"/>,
 thal:<><path d="M3 12h18a9 9 0 0 1-18 0ZM7 9c0-2 2-2 2-4m3 3c0-2 2-2 2-4m3 5c0-2 2-2 2-4M6 22h12"/></>,
 finance:<><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M16 9h5v6h-5a3 3 0 0 1 0-6ZM3 9h7"/></>,
 info:<><circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v.2"/></>,
 shield:<><path d="m12 3 8 4v6c0 4-4 7-8 9-4-2-8-5-8-9V7z"/><path d="m8 12 3 3 5-6"/></>,
 user:<><circle cx="12" cy="8" r="4"/><path d="M4 21c0-5 3-7 8-7s8 2 8 7"/></>,
 music:<><path d="M9 18V5l11-2v13M9 9l11-2"/><ellipse cx="6" cy="18" rx="3" ry="2.5"/><ellipse cx="17" cy="16" rx="3" ry="2.5"/></>,
 lamp:<><path d="M3 15h18a9 6 0 0 1-18 0ZM12 3c2 4 4 5 4 8a4 4 0 0 1-8 0c0-3 2-4 4-8Z"/></>,
 settings:<><circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/></>,
 announcements:<><path d="M3 10v4h5l10 5V5L8 10Zm5 4 2 6"/></>,
};
export function UiIcon({name,size=22,className=''}:{name:IconName;size?:number;className?:string}){return <svg aria-hidden="true" className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;}
