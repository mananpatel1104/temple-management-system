import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '@app/providers/LanguageProvider';
import { useOffline } from '@app/providers/OfflineProvider';
import { useAuth } from '@modules/auth/context/AuthContext';
import { liveDarshanService } from '@modules/live-darshan/services/liveDarshanService';
import type { LiveDarshanStatus } from '@modules/dashboard/types/dashboard.types';

interface LiveDarshanCardProps { status?: LiveDarshanStatus }

export function LiveDarshanCard({ status: statusProp }: LiveDarshanCardProps) {
  const { t } = useLanguage();
  const { isOffline } = useOffline();
  const { editorSession } = useAuth();
  const [fetched, setFetched] = useState<LiveDarshanStatus>();
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    if (statusProp !== undefined || isOffline) return;
    let cancelled = false;
    setFetched(undefined);
    setState('loading');
    void liveDarshanService.getStatus(editorSession?.sessionToken).then(result => {
      if (!cancelled) {
        setFetched({ isLive: result.darshan.isLive, streamUrl: result.darshan.streamUrl });
        setState('ready');
      }
    }).catch(() => { if (!cancelled) setState('error'); });
    return () => { cancelled = true; };
  }, [statusProp, isOffline, editorSession?.sessionToken]);

  const status = statusProp ?? fetched;
  const displayState = isOffline ? 'offline' : statusProp !== undefined ? 'ready' : state;
  const isLive = displayState === 'ready' && Boolean(status?.isLive && status.streamUrl);
  const text = displayState === 'offline' ? t('dashboard.liveDarshan.networkOffline')
    : displayState === 'loading' ? t('common.loading')
    : displayState === 'error' ? t('dashboard.liveDarshan.loadError')
    : isLive ? t('dashboard.liveDarshan.liveNow') : t('dashboard.liveDarshan.unavailable');

  return (
    <section className="rounded-3xl border border-saffron/25 bg-gradient-to-br from-cream via-surface-light to-golden/10 p-5 shadow-sm dark:from-cream dark:via-surface-dark dark:to-golden/10">
      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-saffron/20 text-text-primary">
          <svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9 5 3-5 3z" strokeLinejoin="round"/></svg>
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-app-lg font-bold text-text-primary">{t('dashboard.liveDarshan.title')}</h2>
          <p className="text-app-sm text-text-secondary" role="status">{text}</p>
        </div>
        {isLive && <span className="shrink-0 rounded-full bg-danger/10 px-3 py-1 text-xs font-bold text-danger">{t('dashboard.liveDarshan.liveStatus')}</span>}
      </div>
      <Link to="/live-darshan" className="mt-4 flex min-h-11 items-center justify-between gap-2 rounded-xl border border-saffron/35 bg-surface-light/80 px-4 py-2 font-semibold text-text-primary hover:bg-saffron/15">
        {isLive ? t('dashboard.liveDarshan.watchNow') : t('dashboard.liveDarshan.open')} <span aria-hidden="true">→</span>
      </Link>
    </section>
  );
}
