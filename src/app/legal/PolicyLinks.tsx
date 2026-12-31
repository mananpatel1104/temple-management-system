import { useLanguage } from '@app/providers/LanguageProvider';

/**
 * Plain document links: public static pages, independent of the app router,
 * login state and intro. Use the same URLs registered in Google Branding.
 * No session, callback or recovery parameters travel to these pages.
 */
export function PolicyLinks() {
  const { t } = useLanguage();
  const base = import.meta.env.BASE_URL;
  return (
    <nav aria-label={t('legal.links')} className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-app-sm text-text-secondary">
      <a className="inline-flex items-center underline underline-offset-4" href={base + 'privacy-policy.html'} referrerPolicy="no-referrer">
        {t('legal.privacy')}
      </a>
      <a className="inline-flex items-center underline underline-offset-4" href={base + 'terms-of-service.html'} referrerPolicy="no-referrer">
        {t('legal.terms')}
      </a>
    </nav>
  );
}
