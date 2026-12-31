import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '@app/providers/LanguageProvider';
import { useOffline } from '@app/providers/OfflineProvider';
import { useAuth } from '@modules/auth/context/AuthContext';
import { announcementService } from '@modules/announcements/services/announcementService';
import type { AnnouncementSummary } from '@modules/dashboard/types/dashboard.types';

interface AnnouncementsSectionProps { announcements?: AnnouncementSummary[] }

export function AnnouncementsSection({ announcements: announcementsProp }: AnnouncementsSectionProps) {
  const { t, language } = useLanguage();
  const { editorSession } = useAuth();
  const { isOffline } = useOffline();
  const [fetched, setFetched] = useState<AnnouncementSummary[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>(announcementsProp ? 'ready' : 'loading');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (announcementsProp !== undefined) return;
    let cancelled = false;
    setState('loading');
    setFetched([]);
    void announcementService.list({ view: 'active', limit: 5 }, editorSession?.sessionToken)
      .then(result => {
        if (cancelled) return;
        setFetched(result.announcements.map(a => ({
          id: a.announcement_id, title: a.title, publishedAt: a.publish_at, priority: a.priority,
        })));
        setState('ready');
      })
      .catch(() => { if (!cancelled) setState('error'); });
    return () => { cancelled = true; };
  }, [announcementsProp, editorSession?.sessionToken, isOffline, retry]);

  const announcements = announcementsProp ?? fetched;
  const displayState = announcementsProp !== undefined ? 'ready' : state;
  const formatDate = (value: string) => Number.isFinite(Date.parse(value))
    ? new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }).format(new Date(value)) : '';

  return (
    <section className="flex min-w-0 flex-1 flex-col rounded-3xl border border-black/10 bg-surface-light p-5 shadow-sm dark:border-white/10 dark:bg-surface-dark">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-app-lg font-bold text-text-primary">{t('nav.announcements')}</h2>
        <Link to="/announcements" className="inline-flex items-center gap-1 rounded-xl px-2 text-app-sm font-semibold text-text-primary hover:bg-cream">{t('dashboard.announcements.viewAll')} <span aria-hidden="true">→</span></Link>
      </div>
      {displayState === 'loading' ? (
        <p role="status" className="py-4 text-app-sm text-text-secondary">{t('common.loading')}</p>
      ) : displayState === 'error' ? (
        <div className="py-2">
          <p role="status" className="text-app-sm text-text-secondary">{t('dashboard.announcements.loadError')}</p>
          <button type="button" onClick={() => setRetry(n => n + 1)} className="mt-2 rounded-xl border border-saffron/50 px-4 text-sm font-semibold text-text-primary">{t('dashboard.retry')}</button>
        </div>
      ) : announcements.length ? (
        <ul className="divide-y divide-black/10 dark:divide-white/10">
          {announcements.map(item => (
            <li key={item.id}>
              <Link to={`/announcements/${encodeURIComponent(item.id)}`} className="flex min-w-0 items-start gap-3 rounded-lg px-1 py-3 hover:bg-cream/50">
                <span aria-hidden="true" className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${item.priority === 'high' ? 'bg-danger' : 'bg-saffron'}`} />
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-app-sm font-semibold text-text-primary">{item.title}</span>
                  {formatDate(item.publishedAt) && <span className="mt-1 block text-xs text-text-secondary">{formatDate(item.publishedAt)}</span>}
                  {item.priority === 'high' && <span className="mt-1 block text-xs font-semibold text-danger">{t('dashboard.announcements.important')}</span>}
                </span>
                <span aria-hidden="true" className="text-text-secondary">›</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="py-3 text-app-sm text-text-secondary">{t('dashboard.announcements.empty')}</p>}
    </section>
  );
}
