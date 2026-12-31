import {templeContentPreview} from '@config/env';
import { PolicyLinks } from '@app/legal/PolicyLinks';
import {TempleHome} from '@modules/temple-content/TempleHome';
import { FinanceShortcut } from '@modules/money-manager/components/FinanceShortcut';
import { ThalShortcut } from '@modules/daily-thal/components/ThalShortcut';
import { useAuth } from '@modules/auth/context/AuthContext';
import { useLanguage } from '@app/providers/LanguageProvider';
import { WelcomeHeader } from '@modules/dashboard/components/WelcomeHeader';
import { PanchangCard } from '@modules/dashboard/components/PanchangCard';
import { DailyDarshanCard } from '@modules/dashboard/components/DailyDarshanCard';
import { LiveDarshanCard } from '@modules/dashboard/components/LiveDarshanCard';
import { FestivalCountdownCard } from '@modules/dashboard/components/FestivalCountdownCard';
import { AnnouncementsSection } from '@modules/dashboard/components/AnnouncementsSection';
import { QuickActions } from '@modules/dashboard/components/QuickActions';
import { SpiritualQuoteSection } from '@modules/dashboard/components/SpiritualQuoteSection';

/** Shared public dashboard; member greeting is optional.
 * Private Thal and Sabha cards will return only after individual grants and
 * data services are implemented. No fictitious assignments are displayed.
 */
export function HomeDashboard() {
  const { member, editorSession } = useAuth();
  const { t } = useLanguage();
  return (
    <div className="flex min-w-0 flex-col gap-3 sm:gap-4">
      <WelcomeHeader registeredName={editorSession?.fullName ?? member?.fullName} compact={templeContentPreview}/>
      {templeContentPreview&&<ThalShortcut/>}
      {templeContentPreview?<TempleHome/>:<><div className="grid min-w-0 gap-4 md:grid-cols-[minmax(0,1.18fr)_minmax(0,1fr)]">
        <DailyDarshanCard />
        <div className="flex min-w-0 flex-col gap-4">
          <LiveDarshanCard />
          <AnnouncementsSection />
        </div>
      </div>
      </>}
      {!templeContentPreview&&<><ThalShortcut/><FinanceShortcut/><QuickActions/></>}
      {!templeContentPreview&&<section aria-labelledby="temple-information-title" className="flex flex-col gap-3">
        <h2 id="temple-information-title" className="text-app-lg font-bold text-text-primary">{t('dashboard.templeInformation')}</h2>
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <PanchangCard />
          <FestivalCountdownCard />
        </div>
      </section>}
      {!templeContentPreview&&<SpiritualQuoteSection/>}
      <p className="text-app-sm text-text-secondary text-center">{t('legal.purpose')}</p>
      <PolicyLinks />
    </div>
  );
}
