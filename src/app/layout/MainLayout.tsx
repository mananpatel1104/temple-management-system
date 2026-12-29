import { Outlet } from 'react-router-dom';
import { TopBar } from './TopBar';
import { BottomNavigationBar } from './BottomNavigationBar';

/**
 * MainLayout (SDD 8.1: App Shell -> MainLayout -> TopBar / RouteOutlet /
 * BottomNavigationBar). Wraps every post-onboarding route (Home,
 * Announcements, Gallery, Library, More — SRS 24.8).
 *
 * Nested inside RootLayout (the outer App Shell), which still owns the
 * offline banner and safe-area handling. The Welcome Screen renders
 * directly under RootLayout, outside of this layout, since it has no
 * navigation chrome of its own (SRS 24.6) — see AppRouter.tsx.
 */
export function MainLayout() {
  return (
    <div className="flex flex-1 flex-col">
      <TopBar />
      <div className="flex flex-1 flex-col gap-5 lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:items-start lg:gap-8">
        <BottomNavigationBar />
        <div className="min-w-0 flex flex-1 flex-col pb-[calc(5.25rem+env(safe-area-inset-bottom))] lg:pb-8">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
