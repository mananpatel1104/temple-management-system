import { useState, type FormEvent } from 'react';
import { useLanguage } from '@app/providers/LanguageProvider';
import { useAuth } from '@modules/auth/context/AuthContext';

export function NotificationActivationForm({ existingMemberId }: { existingMemberId?: string }) {
  const { t } = useLanguage();
  const { activateNotifications } = useAuth();
  const [memberId, setMemberId] = useState(existingMemberId ?? '');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(false);
    try {
      await activateNotifications(memberId.trim(), code.trim().toLowerCase());
    } catch {
      setError(true);
    } finally {
      setCode('');
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="flex w-full flex-col gap-3 rounded-card border border-black/10 p-4 dark:border-white/10">
      <h2 className="font-semibold">{t('notificationPrivacy.activate')}</h2>
      <p className="text-app-sm text-text-secondary">{t('notificationPrivacy.activationHelp')}</p>
      <label className="text-app-sm">{t('notificationPrivacy.memberId')}
        <input className="mt-1 w-full rounded-card border border-black/10 bg-transparent p-3 dark:border-white/10" value={memberId} onChange={e => setMemberId(e.target.value)} required readOnly={!!existingMemberId} autoComplete="off" />
      </label>
      <label className="text-app-sm">{t('notificationPrivacy.code')}
        <input type="password" className="mt-1 w-full rounded-card border border-black/10 bg-transparent p-3 dark:border-white/10" value={code} onChange={e => setCode(e.target.value)} required maxLength={64} minLength={64} autoComplete="off" spellCheck={false} />
      </label>
      {error && <p role="alert" className="text-danger">{t('notificationPrivacy.activationError')}</p>}
      <button disabled={busy} type="submit" className="rounded-card bg-saffron p-3 font-semibold text-[#2b2118] disabled:opacity-60">{busy ? t('common.loading') : t('notificationPrivacy.activate')}</button>
    </form>
  );
}
