import {Link,useLocation,useNavigate} from 'react-router-dom';
import {useAuth} from '@modules/auth/context/AuthContext';
import {useLanguage} from '@app/providers/LanguageProvider';
import {useUnreadNotificationCount} from '@modules/notifications/hooks/useUnreadNotificationCount';
import {useVerifiedSession} from '@modules/daily-thal/hooks/useVerifiedSession';
import {templeContentPreview} from '@config/env';
import {useStackBack} from '@app/navigation/NavigationEffects';
import {UiIcon} from './UiIcon';
export function BackButton(){
 const {t}=useLanguage();const back=useStackBack();
 return <button type="button" className="ssm-icon-button shrink-0" aria-label={t('ui.back')} title={t('ui.back')} onClick={back}><UiIcon name="back" size={24}/></button>;
}
export function TopBar(){
 const {t}=useLanguage();const {pathname}=useLocation();const navigate=useNavigate();
 const {isRegistered}=useAuth();const {session}=useVerifiedSession();const unreadCount=useUnreadNotificationCount();
 const hasAccount=templeContentPreview?!!session:isRegistered;
 return <header className="ssm-topbar">
  <div className="flex items-center min-w-0 gap-2 sm:gap-3 flex-1">
   {pathname!=='/home'&&<BackButton/>}
   <Link to="/home" className="flex items-center gap-2 min-w-0">
    <img src={`${import.meta.env.BASE_URL}icons/temple-logo.png`} className="w-9 h-9 shrink-0 object-contain rounded-full" alt=""/>
    <span className="font-bold text-sm sm:text-base leading-tight min-w-0 break-words">{t('app.name')}</span>
   </Link>
  </div>
  <div className="flex shrink-0 items-center gap-1 sm:gap-2">
   {hasAccount?<button type="button" onClick={()=>navigate(templeContentPreview?'/temple-inbox':'/notifications')} aria-label={t('notifications.bellAriaLabel')} className="ssm-icon-button relative"><UiIcon name="bell"/>{!templeContentPreview&&unreadCount>0&&<span className="absolute top-0 right-0 bg-saffron text-[#2b2118] rounded-full px-1 text-xs">{unreadCount>9?'9+':unreadCount}</span>}</button>:null}
   {hasAccount?<Link aria-label={t('ui.profile')} title={t('ui.profile')} to="/register" className="ssm-icon-button"><UiIcon name="user"/></Link>:<button type="button" onClick={()=>navigate('/register')} className="ssm-action whitespace-nowrap">{t('settings.membership')}</button>}
  </div>
 </header>;
}
