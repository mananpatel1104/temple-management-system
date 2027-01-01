import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '@app/providers/LanguageProvider';
import { useOffline } from '@app/providers/OfflineProvider';
import { useAuth } from '@modules/auth/context/AuthContext';
import { sessionStore } from '@modules/auth/services/sessionStore';
import { ApiError } from '@shared/lib/functionsClient';
import {
  clearNotificationVault, decryptSnapshot, encryptSnapshot, loadNotificationVault,
  notificationScope, NOTIFICATION_VAULT_KEY, saveNotificationVault,
} from '@offline/notificationVault';
import { notificationService } from '../services/notificationService';
import { NotificationCard } from '../components/NotificationCard';
import { NotificationActivationForm } from '../components/NotificationActivationForm';
import type { AppNotification, NotificationListResult } from '../types/notification.types';

type ViewState = 'loading' | 'online' | 'locked' | 'offline' | 'unauthorized' | 'error';

export function NotificationsScreen() {
  const { t } = useLanguage();
  const { isOffline } = useOffline();
  const { member, editorSession } = useAuth();
  const navigate = useNavigate();
  const sessionToken = editorSession?.sessionToken;
  const memberId = editorSession?.memberId ?? member?.memberId;
  const credential = sessionToken ?? member?.notificationCredential;
  const identity = useMemo(() => ({ sessionToken, memberId, notificationCredential: member?.notificationCredential }), [sessionToken, memberId, member?.notificationCredential]);
  const [state, setState] = useState<ViewState>('loading');
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [passphrase, setPassphrase] = useState('');
  const [confirmPassphrase, setConfirmPassphrase] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [savedUntil, setSavedUntil] = useState<number | null>(null);
  const operation = useRef(0);
  const invalidate = useCallback(() => { operation.current++; }, []);

  const lock = useCallback(() => {
    operation.current++;
    setNotifications([]);
    setPassphrase('');
    setConfirmPassphrase('');
    setBusy(false);
    setMessage('');
    setState('locked');
  }, []);

  // Check the current persisted identity before saving or displaying a result,
  // including when another tab logs out while a cryptographic operation runs.
  const stillCurrent = useCallback(() => {
    const liveEditor = sessionStore.getEditorSession();
    const liveMember = sessionStore.getMember();
    return sessionToken
      ? liveEditor?.sessionToken === sessionToken
      : !liveEditor && liveMember?.memberId === memberId && liveMember?.notificationCredential === credential;
  }, [credential, memberId, sessionToken]);

  useEffect(() => {
    const ticket = ++operation.current;
    setNotifications([]);
    setPassphrase('');
    setConfirmPassphrase('');
    setBusy(false);
    setMessage('');
    setSavedUntil(loadNotificationVault()?.expiresAt ?? null);
    if (!memberId || !credential) {
      setState('unauthorized');
      return invalidate;
    }
    if (isOffline) {
      setState('locked');
      return invalidate;
    }
    setState('loading');
    void notificationService.list(identity).then(result => {
      if (operation.current !== ticket || !stillCurrent()) return;
      setNotifications(result.notifications);
      setState('online');
    }).catch(error => {
      if (operation.current !== ticket) return;
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        clearNotificationVault();
        setSavedUntil(null);
        setState('unauthorized');
      } else {
        setState(error instanceof ApiError && error.errorCode === 'NETWORK' ? 'locked' : 'error');
      }
    });
    return invalidate;
  }, [credential, identity, isOffline, memberId, stillCurrent, invalidate]);

  useEffect(() => {
    // Decrypted offline contents are displayed only inside this screen,
    // and lock when the tab is hidden or the saved copy is removed.
    const hide = () => { if (document.hidden && (state === 'offline' || state === 'locked')) lock(); };
    const changed = (event: StorageEvent) => {
      if (event.key === NOTIFICATION_VAULT_KEY || event.key === null) {
        setSavedUntil(loadNotificationVault()?.expiresAt ?? null);
        if (state === 'offline' || state === 'locked') lock();
      }
    };
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('storage', changed);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('storage', changed);
    };
  }, [state, lock]);

  useEffect(() => {
    if (!savedUntil) return;
    const timer = window.setTimeout(() => {
      clearNotificationVault();
      setSavedUntil(null);
      if (state === 'offline' || state === 'locked') lock();
    }, Math.max(0, savedUntil - Date.now()));
    return () => clearTimeout(timer);
  }, [savedUntil, state, lock]);

  const saveOrUnlock = async (event: FormEvent) => {
    event.preventDefault();
    if (!memberId || !credential || !stillCurrent()) return;
    const ticket = ++operation.current;
    setBusy(true);
    setMessage('');
    try {
      const scope = await notificationScope(memberId, credential, Boolean(sessionToken));
      if (state === 'online') {
        if (passphrase !== confirmPassphrase) throw new Error('Passphrases do not match.');
        // Fresh online authorization is required for every new snapshot.
        const result = await notificationService.list(identity);
        const envelope = await encryptSnapshot(result, passphrase, scope, editorSession ? Date.parse(editorSession.expiresAt) : undefined);
        if (operation.current !== ticket || !stillCurrent() || Date.now() >= envelope.expiresAt) return;
        saveNotificationVault(envelope);
        setSavedUntil(envelope.expiresAt);
        setNotifications(result.notifications);
        setMessage(t('notificationPrivacy.saved'));
      } else if (state === 'locked') {
        const envelope = loadNotificationVault();
        if (!envelope) throw new Error('No saved copy.');
        const result = await decryptSnapshot<NotificationListResult>(envelope, passphrase, scope);
        if (operation.current !== ticket || !stillCurrent() || document.hidden || Date.now() >= envelope.expiresAt) return;
        setNotifications(result.notifications);
        setSavedUntil(envelope.expiresAt);
        setState('offline');
      }
    } catch (error) {
      if (operation.current !== ticket) return;
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        clearNotificationVault();
        setSavedUntil(null);
        setNotifications([]);
        setState('unauthorized');
      } else setMessage(t('notificationPrivacy.vaultError'));
    } finally {
      if (operation.current === ticket) {
        setBusy(false);
        setPassphrase('');
        setConfirmPassphrase('');
      }
    }
  };

  const groups = useMemo(() => {
    const byDate = new Map<string, AppNotification[]>();
    for (const n of notifications) {
      const date = new Date(n.created_at).toLocaleDateString();
      byDate.set(date, [...(byDate.get(date) ?? []), n]);
    }
    return Array.from(byDate.entries());
  }, [notifications]);

  const select = async (notification: AppNotification) => {
    if (state !== 'online' || isOffline) return;
    if (!notification.is_read) {
      try {
        await notificationService.markRead(identity, notification.notification_id);
        if (stillCurrent()) setNotifications(prev => prev.map(n => n.notification_id === notification.notification_id ? { ...n, is_read: true } : n));
      } catch (error) {
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
          clearNotificationVault();
          setSavedUntil(null);
          setNotifications([]);
          setState('unauthorized');
          return;
        }
      }
    }
    if (stillCurrent() && notification.reference_type === 'announcement' && notification.reference_id) navigate(`/announcements/${notification.reference_id}`);
  };

  const inputClass = 'w-full rounded-card border border-black/10 bg-transparent p-3 dark:border-white/10';
  return (
    <div className="flex flex-1 flex-col gap-4">
      <h1 className="text-app-xl font-bold text-text-primary">{t('notifications.title')}</h1>
      {state === 'unauthorized' && (editorSession ? <p role="alert">{t('notificationPrivacy.editorReauth')}</p> : <NotificationActivationForm existingMemberId={member?.memberId} />)}
      {state === 'loading' && <p>{t('common.loading')}</p>}
      {state === 'error' && <p role="alert">{t('notifications.errors.generic')}</p>}
      {state === 'offline' && <p role="status" className="text-app-sm text-text-secondary">{t('notificationPrivacy.offlineReadOnly')}</p>}
      {(state === 'online' || state === 'offline') && (notifications.length === 0 ?
        <p className="text-text-secondary">{t('notifications.empty')}</p> :
        groups.map(([date, group]) => <div key={date} className="flex flex-col gap-2">
          <h2 className="text-app-sm font-semibold text-text-secondary">{date}</h2>
          {group.map(n => <NotificationCard key={n.notification_id} notification={n} disabled={state !== 'online' || isOffline} onSelect={() => void select(n)} />)}
        </div>))}
      {(state === 'online' || state === 'locked') && (
        <form onSubmit={saveOrUnlock} className="flex flex-col gap-3 rounded-card border border-black/10 p-4 dark:border-white/10">
          <h2 className="font-semibold">{t(state === 'online' ? 'notificationPrivacy.save' : 'notificationPrivacy.unlock')}</h2>
          <p className="text-app-sm text-text-secondary">{t(state === 'online' ? 'notificationPrivacy.saveHelp' : 'notificationPrivacy.unlockHelp')}</p>
          {state === 'locked' && !savedUntil ? <p>{t('notificationPrivacy.noCopy')}</p> : <>
            <label className="text-app-sm">{t('notificationPrivacy.passphrase')}
              <input type="password" value={passphrase} onChange={e => setPassphrase(e.target.value)} required minLength={12} maxLength={256} autoComplete="off" className={inputClass} />
            </label>
            {state === 'online' && <label className="text-app-sm">{t('notificationPrivacy.confirm')}
              <input type="password" value={confirmPassphrase} onChange={e => setConfirmPassphrase(e.target.value)} required minLength={12} maxLength={256} autoComplete="off" className={inputClass} />
            </label>}
            <button type="submit" disabled={busy} className="rounded-card bg-saffron p-3 font-semibold text-[#2b2118] disabled:opacity-60">{busy ? t('common.loading') : t(state === 'online' ? 'notificationPrivacy.save' : 'notificationPrivacy.unlock')}</button>
          </>}
          {message && <p role="status">{message}</p>}
        </form>
      )}
      {state === 'offline' && <button onClick={lock} className="rounded-card border border-saffron p-3">{t('notificationPrivacy.lock')}</button>}
      {savedUntil && <button disabled={busy} onClick={() => { clearNotificationVault(); setSavedUntil(null); if (state !== 'online') lock(); }} className="text-app-sm text-danger">{t('notificationPrivacy.remove')}</button>}
    </div>
  );
}
