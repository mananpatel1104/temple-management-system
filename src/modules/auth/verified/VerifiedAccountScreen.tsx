import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { PolicyLinks } from '@app/legal/PolicyLinks';
import type { Session } from '@supabase/supabase-js';
import { useLanguage } from '@app/providers/LanguageProvider';
import { isProduction } from '@config/env';
import { HOME_PATH } from '@app/router/routes.config';
import { accountRedirect, getVerifiedAuthClient, verifiedAccount, type VerifiedProfile } from './verifiedAuthClient';

import { FinanceShortcut } from '@modules/money-manager/components/FinanceShortcut';
import { ThalShortcut } from '@modules/daily-thal/components/ThalShortcut';
import { MyPermissionSummary } from '@modules/admin/verified/MyPermissionSummary';
import { OwnerSecurityPanel } from './OwnerSecurityPanel';

const field = 'w-full rounded-xl border border-black/15 bg-surface-light px-4 py-3 text-text-primary dark:border-white/15 dark:bg-surface-dark';
const primary = 'w-full rounded-xl bg-saffron px-4 py-3 font-semibold text-white disabled:opacity-50';
const secondary = 'w-full rounded-xl border border-black/15 px-4 py-3 text-text-primary dark:border-white/15 disabled:opacity-50';
type Mode = 'login' | 'register' | 'forgot';
type ProfileState = { userId: string; profile: VerifiedProfile | null; failed: boolean };

export function VerifiedAccountScreen() {
  const { language, t } = useLanguage();
  const navigate = useNavigate();
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const [profileState, setProfileState] = useState<ProfileState | null>(null);
  const [retry, setRetry] = useState(0);
  const [recoveryAttempt, setRecoveryAttempt] = useState(() => new URLSearchParams(window.location.search).get('recovery') === '1');
  const [recoveryAuthorized, setRecoveryAuthorized] = useState(false);
  const userId = session?.user.id;
  const verified = Boolean(session?.user.email && session.user.email_confirmed_at);

  useEffect(() => {
    const client = getVerifiedAuthClient();
    const { data: { subscription } } = client.auth.onAuthStateChange((event, next) => {
      // Do not await Supabase requests from inside the auth event callback.
      if (event === 'PASSWORD_RECOVERY') {
        setRecoveryAttempt(true);
        setRecoveryAuthorized(true);
      } else if (event === 'SIGNED_OUT') {
        setRecoveryAuthorized(false);
      }
      setSession(next);
      setReady(true);
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session || !verified || recoveryAttempt) {
      setProfileState(null);
      return;
    }
    let active = true;
    const id = session.user.id;
    verifiedAccount.read(session.access_token).then(
      ({ profile }) => { if (active) setProfileState({ userId: id, profile, failed: false }); },
      () => { if (active) setProfileState({ userId: id, profile: null, failed: true }); },
    );
    return () => { active = false; };
  }, [session, verified, recoveryAttempt, retry]);

  const currentProfile = profileState?.userId === userId ? profileState : null;
  const execute = async (task: () => Promise<void>) => {
    setBusy(true);
    setMessage('');
    setFailed(false);
    try {
      await task();
    } catch {
      setFailed(true);
      setMessage(t('verified.error'));
    } finally {
      setBusy(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void execute(async () => {
      const client = getVerifiedAuthClient();
      if (mode === 'register') {
        const { data, error } = await client.auth.signUp({ email: email.trim(), password,
          options: { emailRedirectTo: accountRedirect() } });
        if (error) throw error;
        // An immediate session at password signup signals missing confirmation.
        // Do not proceed with account creation: the project must require email verification.
        if (data.session) {
          await client.auth.signOut();
          throw new Error('Email confirmation must be enabled.');
        }
        setMessage(t('verified.checkEmail'));
      } else if (mode === 'forgot') {
        const { error } = await client.auth.resetPasswordForEmail(email.trim(), { redirectTo: accountRedirect(true) });
        if (error) throw error;
        setMessage(t('verified.checkEmail'));
      } else {
        const { error } = await client.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      }
      setPassword('');
    });
  };

  const signOut = () => void execute(async () => {
    const { error } = await getVerifiedAuthClient().auth.signOut({ scope: 'local' });
    if (error) throw error;
    setRecoveryAttempt(false);
    setRecoveryAuthorized(false);
    setPassword('');
    setProfileState(null);
    setMode('login');
    navigate('/register', { replace: true });
  });

  return (
    <section className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-5 py-8">
      <div className="text-center">
        <img className="mx-auto mb-4 h-20 w-20 rounded-full" src={import.meta.env.BASE_URL + 'icons/icon-144x144.png'} alt="" />
        <h1 className="text-app-xl font-bold text-text-primary">{t('verified.title')}</h1>
        <p className="mt-2 text-app-sm text-text-secondary">{t(isProduction?'verified.production':'verified.preview')}</p>
      </div>
      <div className="space-y-4 rounded-3xl border border-black/10 bg-surface-light p-5 shadow-sm dark:border-white/10 dark:bg-surface-dark">
        {!ready ? <p role="status">{t('common.loading')}</p>
          : recoveryAttempt ? (
            recoveryAuthorized && session ? (
              <form className="space-y-3" onSubmit={event => {
                event.preventDefault();
                void execute(async () => {
                  const { error } = await getVerifiedAuthClient().auth.updateUser({ password });
                  if (error) throw error;
                  const result = await getVerifiedAuthClient().auth.signOut();
                  if (result.error) throw result.error;
                  setPassword(''); setRecoveryAttempt(false); setRecoveryAuthorized(false);
                  setMode('login'); setMessage(t('verified.passwordUpdated'));
                  navigate('/register', { replace: true });
                });
              }}>
                <label className="block text-app-sm">{t('verified.newPassword')}
                  <input className={field} type="password" autoComplete="new-password" required minLength={12} maxLength={128} value={password} onChange={event => setPassword(event.target.value)} />
                </label>
                <button className={primary} disabled={busy}>{t('common.save')}</button>
              </form>
            ) : <><p role="status">{t('verified.recoveryInvalid')}</p><button className={secondary} disabled={busy} onClick={signOut}>{t('verified.signIn')}</button></>
          ) : session ? (
            <>
              <p className="break-all text-app-sm text-text-secondary">{session.user.email}</p>
              {!verified ? <p role="status">{t('verified.checkEmail')}</p>
                : !currentProfile ? <p role="status">{t('common.loading')}</p>
                  : currentProfile.failed ? <><p role="alert">{t(isProduction?'verified.productionUnavailable':'verified.profileUnavailable')}</p><button className={secondary} onClick={() => setRetry(n => n + 1)}>{t('common.retry')}</button></>
                    : currentProfile.profile ? <div className="space-y-2">
                      <p className="font-semibold">{currentProfile.profile.full_name}</p>
                      <p className="text-app-sm">{currentProfile.profile.member_id}</p>
                      <p className="text-app-sm text-text-secondary">{t('verified.profileReady')}</p>
                      <OwnerSecurityPanel key={session.user.id} session={session} />
                      <MyPermissionSummary token={session.access_token} />
                      <ThalShortcut compact />
                      <FinanceShortcut />
                    </div> : (
                      <form className="space-y-3" onSubmit={event => {
                        event.preventDefault();
                        void execute(async () => {
                          const { profile } = await verifiedAccount.create(session.access_token, name.trim(), mobile.trim(), language);
                          setProfileState({ userId: session.user.id, profile, failed: false });
                          setName(''); setMobile('');
                        });
                      }}>
                        <h2 className="font-semibold">{t('verified.completeProfile')}</h2>
                        <label className="block text-app-sm">{t('verified.name')}<input className={field} autoComplete="name" required maxLength={100} value={name} onChange={event => setName(event.target.value)} /></label>
                        <label className="block text-app-sm">{t('verified.phone')}<input className={field} type="tel" autoComplete="tel" maxLength={30} value={mobile} onChange={event => setMobile(event.target.value)} /></label>
                        <button className={primary} disabled={busy || !name.trim()}>{t('common.save')}</button>
                      </form>
                    )}
              <button className={secondary} disabled={busy} onClick={signOut}>{t('settings.logout')}</button>
            </>
          ) : (
            <>
              <form className="space-y-3" onSubmit={submit}>
                <label className="block text-app-sm">{t('verified.email')}<input className={field} type="email" autoComplete="email" required maxLength={254} value={email} onChange={event => setEmail(event.target.value)} /></label>
                {mode !== 'forgot' && <label className="block text-app-sm">{t('verified.password')}<input className={field} type="password" autoComplete={mode === 'register' ? 'new-password' : 'current-password'} required minLength={mode === 'register' ? 12 : 1} maxLength={128} value={password} onChange={event => setPassword(event.target.value)} /></label>}
                <button className={primary} disabled={busy}>{t(mode === 'register' ? 'verified.createAccount' : mode === 'forgot' ? 'verified.sendLink' : 'verified.signIn')}</button>
              </form>
              {mode === 'login' && <button className={secondary} disabled={busy} onClick={() => void execute(async () => {
                const { error } = await getVerifiedAuthClient().auth.signInWithOAuth({ provider: 'google', options: { redirectTo: accountRedirect() } });
                if (error) throw error;
              })}>{t('verified.google')}</button>}
              <div className="flex flex-wrap justify-between gap-3 text-app-sm">
                {mode === 'login' ? <>
                  <button className="text-text-primary underline" disabled={busy} onClick={() => { setMode('register'); setMessage(''); setPassword(''); }}>{t('verified.createAccount')}</button>
                  <button className="text-text-primary underline" disabled={busy} onClick={() => { setMode('forgot'); setMessage(''); setPassword(''); }}>{t('verified.forgot')}</button>
                </> : <button className="text-text-primary underline" disabled={busy} onClick={() => { setMode('login'); setMessage(''); setPassword(''); }}>{t('verified.signIn')}</button>}
              </div>
            </>
          )}
        {message && <p role={failed ? 'alert' : 'status'} className={failed ? 'text-app-sm text-danger' : 'text-app-sm text-text-secondary'}>{message}</p>}
      </div>
      <button className={secondary} disabled={busy} onClick={() => navigate(HOME_PATH)}>{t('verified.browse')}</button>
      <PolicyLinks />
    </section>
  );
}
