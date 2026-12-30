import { verifiedAuthPreview } from '@config/env';
import { MoneyManagerScreen } from '@modules/money-manager/pages/MoneyManagerScreen';
import { ThalScreen } from '@modules/daily-thal/pages/ThalScreen';
import { VerifiedAdminScreen } from '@modules/admin/verified/VerifiedAdminScreen';
import { VerifiedAccountScreen } from '@modules/auth/verified/VerifiedAccountScreen';
import { useAuth } from '@modules/auth/context/AuthContext';
import { Suspense } from 'react';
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

/** Public spiritual pages require only language selection.
 * Legacy personal/editor routes remain registered-only until verified account migration.
 * Server-side authorization remains mandatory for every private read/write.
 */
export function AppRouter() {
  const { member, editorSession } = useAuth();
  // Remount the route tree across identity changes to discard privileged view state.
  const scope = editorSession?.sessionToken ?? member?.notificationCredential ?? member?.memberId ?? 'guest';
  return (
    <Suspense fallback={null}>
      <Routes key={scope}>
        <Route element={<RootLayout />}>
          <Route element={<RedirectIfLanguageSelected />}>
            <Route index element={<WelcomeScreen />} />
          </Route>

          <Route element={<RequireLanguageSelected />}>
            <Route element={<RedirectIfRegistered />}>
              <Route path={REGISTRATION_PATH.slice(1)} element={verifiedAuthPreview ? <VerifiedAccountScreen /> : <RegistrationScreen />} />
            </Route>

            <Route path="money" element={verifiedAuthPreview ? <MoneyManagerScreen /> : <Navigate to={REGISTRATION_PATH} replace />} />
            <Route path="thal" element={verifiedAuthPreview ? <ThalScreen /> : <Navigate to={REGISTRATION_PATH} replace />} />
            <Route path="administrator" element={verifiedAuthPreview ? <VerifiedAdminScreen /> : <Navigate to={REGISTRATION_PATH} replace />} />

            <Route element={<RequireRegistered />}>
              <Route path={EDITOR_LOGIN_PATH.slice(1)} element={<EditorLoginScreen />} />
            </Route>

            <Route element={<MainLayout />}>
              {appRoutes.map(({ path, component: Component }) => (
                <Route key={path} path={path} element={<Component />} />
              ))}
              <Route path="library/:categoryId" element={<LibraryCategoryScreen />} />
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
            </Route>
          </Route>

          <Route path="*" element={<NotFoundScreen />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
