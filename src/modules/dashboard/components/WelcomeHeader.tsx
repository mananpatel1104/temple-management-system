import { useLanguage } from '@app/providers/LanguageProvider';

interface WelcomeHeaderProps {
  /**
   * The devotee's registered name (FR-DASH-001: "Jay Swaminarayan,
   * Manan"). Undefined for now — devotee registration (Auth module,
   * FR-AUTH-003+) is not implemented yet, so the header falls back to the
   * greeting alone rather than inventing a name.
   */
  registeredName?: string;
  compact?:boolean;
}

/**
 * Welcome Header (SRS 8.4, FR-DASH-001). Temple Logo + Temple Name +
 * personalized greeting.
 *
 * FR-DASH-002's special-day themed banner (Ekadashi/Poonam/Amavasya/major
 * festivals) depends on Panchang data that isn't available yet (no
 * Panchang data service exists — see PanchangCard), so this always
 * renders the standard dashboard theme for now, matching the SRS's own
 * "on normal days, the standard dashboard theme shall be displayed"
 * fallback.
 */
export function WelcomeHeader({ registeredName,compact=false }: WelcomeHeaderProps) {
  const { t, language } = useLanguage();
  const date = new Intl.DateTimeFormat(language, {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata'
  }).format(new Date());

  if(compact)return <header className="flex items-center justify-between gap-2 py-1 sm:py-2"><div className="min-w-0"><h1 className="font-bold text-xl sm:text-2xl leading-snug break-words">{registeredName?`${t('app.greeting')}, ${registeredName}`:t('app.greeting')}</h1><p className="text-xs sm:text-sm text-text-secondary">{date}</p></div></header>;
  return (
    <header className="relative overflow-hidden rounded-[1.75rem] border border-saffron/30 bg-gradient-to-br from-cream via-surface-light to-saffron/15 p-5 shadow-sm dark:from-cream dark:via-surface-dark dark:to-saffron/10 sm:p-7">
      <div className="flex min-w-0 items-center gap-4 sm:gap-6">
        <div className="shrink-0 rounded-full border border-golden/50 bg-surface-light/80 p-1.5 shadow-sm sm:p-2.5">
          <img src={`${import.meta.env.BASE_URL}icons/temple-logo.png`} alt={t('app.name')} className="h-16 w-16 rounded-full object-contain sm:h-20 sm:w-20" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-text-secondary sm:text-app-sm">{date}</p>
          <h1 className="mt-1 break-words text-xl font-bold leading-snug text-text-primary sm:text-3xl">
            {registeredName ? `${t('app.greeting')}, ${registeredName}` : t('app.greeting')}
          </h1>
          <p className="mt-1 text-app-sm text-text-secondary sm:text-app-base">{t('app.name')}</p>
        </div>
      </div>
    </header>
  );
}
