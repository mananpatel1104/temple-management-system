/** A direct-opened internal page must never send a user to an unknown external history entry. */
export function parentPage(path:string,search=''):string{
 const params=new URLSearchParams(search);
 if(params.has('view')||params.has('photo')){
  params.delete('view');params.delete('photo');
  const rest=params.toString();return path+(rest?'?'+rest:'');
 }
 if(path.startsWith('/memories/'))return '/gallery';
 if(path.startsWith('/gallery/'))return '/gallery';
 if(path.startsWith('/library/'))return '/library';
 if(path.startsWith('/announcements/'))return '/announcements';
 if(path.startsWith('/administrator/'))return '/administrator';
 if(path==='/content-admin')return '/more';
 if(['/temple-inbox','/notifications','/register','/administrator','/money','/editor-login','/member-management','/audit-log','/temple-info'].includes(path))return '/more';
 return '/home';
}
