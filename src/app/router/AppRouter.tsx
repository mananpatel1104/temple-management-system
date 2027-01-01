import { ContentPage } from '@modules/temple-content/ContentPublic';
import { useParams, useLocation } from 'react-router-dom';
import { verifiedAuthPreview, templeContentPreview, isProduction } from '@config/env';
import { VerifiedAdminScreen } from '@modules/admin/verified/VerifiedAdminScreen';
import { VerifiedAccountScreen } from '@modules/auth/verified/VerifiedAccountScreen';
import { useAuth } from '@modules/auth/context/AuthContext';
import { lazy, Suspense } from 'react';
import {useLanguage} from '@app/providers/LanguageProvider';
import { Routes, Route, Navigate } from 'react-router-dom';
import { RootLayout } from '@app/layout/RootLayout';
import { MainLayout } from '@app/layout/MainLayout';
import { NotFoundScreen } from '@app/layout/NotFoundScreen';
import { WelcomeScreen } from '@app/onboarding/WelcomeScreen';
import { RegistrationScreen } from '@app/onboarding/RegistrationScreen';
import { LibraryCategoryScreen } from '@modules/library/pages/LibraryCategoryScreen';
import { GalleryAlbumListScreen } from '@modules/gallery/pages/GalleryAlbumListScreen';
import { GalleryAlbumDetailScreen } from '@modules/gallery/pages/GalleryAlbumDetailScreen';
import { AnnouncementDetailScreen } from '@modules/announcements/pages/AnnouncementDetailScreen';
import { NotificationsScreen } from '@modules/notifications/pages/NotificationsScreen';
import { LiveDarshanScreen } from '@modules/live-darshan/pages/LiveDarshanScreen';
import { EditorLoginScreen } from '@modules/auth/pages/EditorLoginScreen';
import { MemberManagementScreen } from '@modules/member-management/pages/MemberManagementScreen';
import { AuditLogScreen } from '@modules/audit-log/pages/AuditLogScreen';
import {
  RequireLanguageSelected,
  RedirectIfLanguageSelected,
  RequireRegistered,
  RedirectIfRegistered,
  RequirePermission,
  RequireAuditLogAccess,
} from './RouteGuards';
import { appRoutes, REGISTRATION_PATH, EDITOR_LOGIN_PATH, MEMBER_MANAGEMENT_PATH, AUDIT_LOG_PATH } from './routes.config';

const NirnayCalendar=lazy(()=>import('@modules/nirnay/NirnayCalendar').then(m=>({default:m.NirnayCalendar})));

const ContentManager=lazy(()=>import('@modules/temple-content/ContentManager').then(m=>({default:m.ContentManager})));

const TempleInbox=lazy(()=>import('@modules/temple-content/TempleInbox').then(m=>({default:m.TempleInbox})));

const MoneyManagerScreen=lazy(()=>import('@modules/money-manager/pages/MoneyManagerScreen').then(m=>({default:m.MoneyManagerScreen})));

const ThalScreen=lazy(()=>import('@modules/daily-thal/pages/ThalScreen').then(m=>({default:m.ThalScreen})));

function LegacyLibrary(){const {search}=useLocation();return <Navigate to={'/library'+search} replace/>;}

function MemoryAlbum(){const {id}=useParams();return id?<ContentPage section="album" albumId={id}/>:<Navigate to="/gallery" replace/>;}

/** Public spiritual pages require only language selection.
 * Legacy personal/editor routes remain registered-only until verified account migration.
 * Server-side authorization remains mandatory for every private read/write.
 */
export function AppRouter() {
  const { member, editorSession } = useAuth();
  const {t}=useLanguage();
  // Remount the route tree across identity changes to discard privileged view state.
  const scope = editorSession?.sessionToken ?? member?.notificationCredential ?? member?.memberId ?? 'guest';
  return (
    <Suspense fallback={<p className="p-4" role="status">{t('common.loading')}</p>}>
      <Routes key={scope}>
        <Route element={<RootLayout />}>
          <Route element={<RedirectIfLanguageSelected />}>
            <Route index element={<WelcomeScreen />} />
          </Route>

          <Route element={<RequireLanguageSelected />}>
            <Route element={<RedirectIfRegistered />}>
              <Route path={REGISTRATION_PATH.slice(1)} element={verifiedAuthPreview ? <VerifiedAccountScreen /> : <RegistrationScreen />} />
            </Route>

            {isProduction ? <Route path={EDITOR_LOGIN_PATH.slice(1)} element={<Navigate to={REGISTRATION_PATH} replace/>}/> :
              <Route element={<RequireRegistered />}>
                <Route path={EDITOR_LOGIN_PATH.slice(1)} element={<EditorLoginScreen />} />
              </Route>}

            <Route element={<MainLayout />}>
              <Route path="content-admin" element={templeContentPreview ? <ContentManager/> : <Navigate to="/home" replace/>}/>
              <Route path="money" element={verifiedAuthPreview ? <MoneyManagerScreen /> : <Navigate to={REGISTRATION_PATH} replace />} />
              <Route path="thal" element={verifiedAuthPreview ? <ThalScreen /> : <Navigate to={REGISTRATION_PATH} replace />} />
              <Route path="administrator" element={verifiedAuthPreview ? <VerifiedAdminScreen /> : <Navigate to={REGISTRATION_PATH} replace />} />

              <Route path="administrator/permissions" element={verifiedAuthPreview ? <VerifiedAdminScreen permissionsOnly /> : <Navigate to={REGISTRATION_PATH} replace />} />
              {appRoutes.map(({ path, component: Component }) => (
                <Route key={path} path={path} element={templeContentPreview&&path==='gallery'?<ContentPage section="gallery"/>:templeContentPreview&&path==='announcements'?<ContentPage section="announcements"/>:<Component />} />
              ))}
              {templeContentPreview&&<>
              <Route path="darshan" element={<ContentPage section="darshan"/>}/>
              <Route path="calendar" element={<NirnayCalendar/>}/>
              <Route path="sabha" element={<ContentPage section="sabha"/>}/>
              <Route path="devotional-library" element={<LegacyLibrary/>}/>
              <Route path="temple-info" element={<ContentPage section="info"/>}/>
              <Route path="memories/:id" element={<MemoryAlbum/>}/>
              <Route path="temple-inbox" element={<TempleInbox/>}/>
              </>}
              {/* Bundled devotional readings are public, local-only and need no legacy API. */}
              <Route path="library/:categoryId" element={<LibraryCategoryScreen />} />
              <Route path="library/:categoryId/:itemId" element={<LibraryCategoryScreen />} />
              {isProduction ? <>
                <Route path="gallery/:albumType" element={<Navigate to="/gallery" replace/>}/>
                <Route path="gallery/album/:albumId" element={<Navigate to="/gallery" replace/>}/>
                <Route path="announcements/:id" element={<Navigate to="/announcements" replace/>}/>
                <Route path="live-darshan" element={<Navigate to="/darshan?tab=live_darshan" replace/>}/>
                <Route path="notifications" element={<Navigate to="/temple-inbox" replace/>}/>
                <Route path={MEMBER_MANAGEMENT_PATH.slice(1)} element={<Navigate to="/administrator/permissions" replace/>}/>
                <Route path={AUDIT_LOG_PATH.slice(1)} element={<Navigate to="/administrator" replace/>}/>
              </> : <>
              <Route path="gallery/:albumType" element={<GalleryAlbumListScreen />} />
              <Route path="gallery/album/:albumId" element={<GalleryAlbumDetailScreen />} />
              <Route path="announcements/:id" element={<AnnouncementDetailScreen />} />
              <Route path="live-darshan" element={<LiveDarshanScreen />} />
              <Route element={<RequireRegistered />}>
                <Route path="notifications" element={<NotificationsScreen />} />
                <Route element={<RequirePermission moduleKey="member_management" action="search_members" />}>
                  <Route path={MEMBER_MANAGEMENT_PATH.slice(1)} element={<MemberManagementScreen />} />
                </Route>
                <Route element={<RequireAuditLogAccess />}>
                  <Route path={AUDIT_LOG_PATH.slice(1)} element={<AuditLogScreen />} />
                </Route>
              </Route>
              </>}
            </Route>
          </Route>

          <Route path="*" element={<NotFoundScreen />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
