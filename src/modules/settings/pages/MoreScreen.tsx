import {DEVELOPER_NAME} from '@app/intro/introModel';
import { useGreetingSource } from '@app/intro/greetingSource';
import { PolicyLinks } from '@app/legal/PolicyLinks';
import {templeContentPreview} from '@config/env';
import {useVerifiedSession} from '@modules/daily-thal/hooks/useVerifiedSession';
import {TempleLinks} from '@modules/temple-content/TempleHome';
import { fontScales } from '@app/providers/appearanceModel';
import type { TranslationKey } from '@i18n/i18n.config';
import { useTheme } from '@app/providers/ThemeProvider';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '@app/providers/LanguageProvider';
import type { SupportedLanguage } from '@config/app.config';
import { APP_CONFIG } from '@config/app.config';
import { useAuth } from '@modules/auth/context/AuthContext';
import { authService } from '@modules/auth/services/authService';
import { PinDialog } from '@shared/components/pin-dialog/PinDialog';
import { EDITOR_LOGIN_PATH, MEMBER_MANAGEMENT_PATH, AUDIT_LOG_PATH, REGISTRATION_PATH, HOME_PATH } from '@app/router/routes.config';
import { ROLE_LABELS } from '@modules/roles-permissions/config/roleLabels.config';
import { ApiError } from '@shared/lib/functionsClient';

/**
 * Each language's name is intentionally shown in its OWN script (not
 * translated through `t()`), matching the Welcome Screen's language
 * picker — a devotee looking for Hindi needs to recognise "हिन्दी"
 * regardless of which language the interface currently happens to be in.
 */
const fontSizeLabels = { sm: 'settings.fontSmall', base: 'settings.fontNormal', lg: 'settings.fontLarge', xl: 'settings.fontExtraLarge' } as const satisfies Record<string, TranslationKey>;
const LANGUAGE_NAMES: Record<SupportedLanguage, string> = {
  gu: 'ગુજરાતી',
  hi: 'हिन्दी',
  en: 'English',
};

/**
 * More / Settings route (SDD 8.1 MainLayout > RouteOutlet > MoreScreen ->
 * Profile / Language / FontSize / Theme / About / Contact / Help /
 * Logout). Bottom Nav "More" destination.
 *
 * Task 4 scope: only "Change Language" (FR-SET-003/004, SRS 19.5) is
 * wired up here, since it directly exercises the language-switching
 * requirement. The remaining More-menu items listed in SRS 19.3/24.15
 * (My Profile, Font Size, Theme, About Temple, Contact Temple, Developer
 * Information, Privacy Policy, Terms & Conditions, Help & FAQ, Logout)
 * belong to the Settings module task and are intentionally not built yet.
 * Task 9 adds the Account section: Member ID display, Editor Login /
 * Exit Editor Mode, Change PIN, Logout (FR-AUTH/FR-MEM), and links into
 * Member Management / Audit Log for roles permitted to see them (SRS
 * Chapter 13/18). Font Size, Theme, About Temple, Contact Temple,
 * Developer Information, Privacy Policy, Terms & Conditions, and Help &
 * FAQ remain out of scope for this task.
 */
export function MoreScreen() {
  const { language, setLanguage, t } = useLanguage();
  const { theme, setTheme, fontScale, setFontScale } = useTheme();
  const { member, editorSession, isEditorMode, hasPermission, exitEditorMode, logout } = useAuth();
  const navigate = useNavigate();
  const {session}=useVerifiedSession();
  const greeting = useGreetingSource();

  const [isChangePinOpen, setIsChangePinOpen] = useState(false);
  const [changePinError, setChangePinError] = useState<string | null>(null);
  const [isChangingPin, setIsChangingPin] = useState(false);
  const [changePinStep, setChangePinStep] = useState<'current' | 'new'>('current');
  const [pendingCurrentPin, setPendingCurrentPin] = useState('');

  const handleChangePinSubmit = async (pin: string) => {
    setIsChangingPin(true);
    setChangePinError(null);
    try {
      if (changePinStep === 'current') {
        setPendingCurrentPin(pin);
        setChangePinStep('new');
        return;
      }
      await authService.changeOwnPin(pendingCurrentPin, pin);
      setIsChangePinOpen(false);
      setChangePinStep('current');
      setPendingCurrentPin('');
    } catch (error) {
      setChangePinError(error instanceof ApiError ? error.message : t('registration.errors.generic'));
    } finally {
      setIsChangingPin(false);
    }
  };

  return (
    <section className="flex flex-1 flex-col gap-4 px-0 py-1">
      <h1 className="text-app-xl font-bold text-text-primary">
        {t('nav.more')}
      </h1>

      {templeContentPreview&&<TempleLinks/>}
      <div className="ssm-card">
        <h2 className="mb-3 text-app-base font-semibold text-text-primary">{t('settings.account')}</h2>
        {member && (
          <p className="mb-2 text-app-sm text-text-secondary">
            {member.fullName} · {member.memberId}
            {isEditorMode && editorSession && ` · ${ROLE_LABELS[editorSession.role]}`}
          </p>
        )}

        <div className="flex flex-col gap-2">
          {!member ? (
            <>
              {session?<p className="text-app-sm text-text-secondary break-all">{session.user.email}</p>:<p className="text-app-sm text-text-secondary">{t('settings.guestHint')}</p>}
              <button type="button" onClick={() => navigate(REGISTRATION_PATH)}
                className="w-full rounded-card border border-saffron/40 px-4 py-3 text-left text-app-base font-semibold text-text-primary">
                {t(session?'ui.profile':'settings.membership')}
              </button>
            </>
          ) : !isEditorMode ? (
            <button
              type="button"
              onClick={() => navigate(EDITOR_LOGIN_PATH)}
              className="w-full rounded-card border border-black/10 px-4 py-3 text-left text-app-base text-text-primary dark:border-white/10"
            >
              {t('settings.editorLogin')}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={exitEditorMode}
                className="w-full rounded-card border border-black/10 px-4 py-3 text-left text-app-base text-text-primary dark:border-white/10"
              >
                {t('settings.exitEditorMode')}
              </button>
              <button
                type="button"
                onClick={() => setIsChangePinOpen(true)}
                className="w-full rounded-card border border-black/10 px-4 py-3 text-left text-app-base text-text-primary dark:border-white/10"
              >
                {t('settings.changePin')}
              </button>
            </>
          )}

          {hasPermission('member_management', 'search_members') && (
            <button
              type="button"
              onClick={() => navigate(MEMBER_MANAGEMENT_PATH)}
              className="w-full rounded-card border border-black/10 px-4 py-3 text-left text-app-base text-text-primary dark:border-white/10"
            >
              {t('memberManagement.title')}
            </button>
          )}

          {(hasPermission('audit_log', 'view_limited') || hasPermission('audit_log', 'view_full')) && (
            <button
              type="button"
              onClick={() => navigate(AUDIT_LOG_PATH)}
              className="w-full rounded-card border border-black/10 px-4 py-3 text-left text-app-base text-text-primary dark:border-white/10"
            >
              {t('auditLog.title')}
            </button>
          )}

          {member && <button
            type="button"
            onClick={() => { logout(); navigate(HOME_PATH, { replace: true }); }}
            className="w-full rounded-card border border-danger px-4 py-3 text-left text-app-base font-semibold text-danger"
          >
            {t('settings.logout')}
          </button>}
        </div>
      </div>

      {isChangePinOpen && (
        <PinDialog
          title={changePinStep === 'current' ? t('settings.currentPinPrompt') : t('settings.newPinPrompt')}
          onSubmit={handleChangePinSubmit}
          onCancel={() => {
            setIsChangePinOpen(false);
            setChangePinStep('current');
            setChangePinError(null);
          }}
          isSubmitting={isChangingPin}
          errorMessage={changePinError}
        />
      )}

      <div className="ssm-card">
        <h2 className="mb-3 text-app-base font-semibold text-text-primary">
          {t('settings.changeLanguage')}
        </h2>
        <div
          role="group"
          aria-label={t('settings.changeLanguage')}
          className="grid grid-cols-1 xs:grid-cols-3 gap-2"
        >
          {APP_CONFIG.supportedLanguages.map((code) => (
            <button
              key={code}
              type="button"
              aria-pressed={language === code}
              onClick={() => setLanguage(code)}
              className={`w-full rounded-xl border px-3 py-3 text-center text-app-sm font-medium transition-colors ${
                language === code
                  ? 'border-saffron bg-saffron/15 font-semibold text-text-primary'
                  : 'border-black/10 text-text-secondary dark:border-white/10'
              }`}
            >
              {language === code && <span aria-hidden="true">✓ </span>}{LANGUAGE_NAMES[code]}
            </button>
          ))}
        </div>
      </div>

      <div className="ssm-card">
        <h2 className="mb-3 text-app-base font-bold text-text-primary">{t('settings.appearance')}</h2>
        <div role="group" aria-label={t('settings.appearance')} className="grid grid-cols-1 gap-2 xs:grid-cols-3">
          {APP_CONFIG.supportedThemes.map(option => (
            <button key={option} type="button" aria-pressed={theme === option} onClick={() => setTheme(option)}
              className={`rounded-xl border px-4 py-3 text-app-sm font-medium ${theme === option ? 'border-saffron bg-saffron/15 text-text-primary' : 'border-black/10 text-text-secondary hover:bg-cream dark:border-white/10'}`}>
              {theme === option && <span aria-hidden="true">✓ </span>}{t(option === 'light' ? 'settings.themeLight' : option === 'dark' ? 'settings.themeDark' : 'settings.themeSystem')}
            </button>
          ))}
        </div>
        <div className="mt-4 border-t border-black/10 pt-4 dark:border-white/10">
          <h3 className="mb-2 font-semibold">{t('settings.fontSize')}</h3>
          <div role="group" aria-label={t('settings.fontSize')} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {fontScales.map((scale, i) => (
              <button key={scale} type="button" aria-pressed={fontScale === scale}
                onClick={() => setFontScale(scale)}
                className={'ssm-btn flex-col min-w-0 !px-2 '+(fontScale === scale?'!border-saffron !bg-saffron/15':'')}>
                <span aria-hidden="true" className={['text-sm','text-base','text-lg','text-xl'][i]}>{['A−','A','A+','A++'][i]}</span>
                <span className="text-app-sm break-words">{t(fontSizeLabels[scale])}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
      <section className="ssm-card" aria-labelledby="about-app-title">
        <h2 id="about-app-title" className="mb-2 text-app-base font-semibold">{t('intro.about')}</h2>
        <p className="text-app-sm text-text-secondary">{t('intro.developed')}</p>
        <p className="font-semibold">{DEVELOPER_NAME}</p>
        <div className="mt-3">
          <p className="mb-1 text-app-sm text-text-secondary">{t('intro.hearGreeting')}</p>
          <audio controls preload="none" className="w-full max-w-sm" aria-label={t('intro.hearGreeting')}
            src={greeting.source} onError={greeting.onError} />
          {greeting.failed && <p role="status" className="text-app-sm text-text-secondary">{t('intro.greetingUnavailable')}</p>}
        </div>
        <div className="mt-3 border-t border-black/10 pt-3 dark:border-white/10">
          <p className="text-app-sm text-text-secondary">{t('legal.support')}</p>
          <a className="inline-flex items-center break-all underline text-app-sm" href="mailto:laxminarayantempleheranj@gmail.com">laxminarayantempleheranj@gmail.com</a>
          <PolicyLinks />
        </div>
      </section>
      <p className="text-center text-app-sm text-text-secondary">
        {t('settings.languageSectionHint')}
      </p>
    </section>
  );
}
