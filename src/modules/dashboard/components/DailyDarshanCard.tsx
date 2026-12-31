import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '@app/providers/LanguageProvider';
import { useOffline } from '@app/providers/OfflineProvider';
import { galleryService } from '@modules/gallery/services/galleryService';
import { FullScreenViewer } from '@modules/gallery/components/FullScreenViewer';
import { loadLatestDailyDarshan, type DailyDarshanResult } from '../services/dailyDarshan';

type LoadState = 'loading' | 'ready' | 'error';

export function DailyDarshanCard() {
  const { t, language } = useLanguage();
  const { isOffline } = useOffline();
  const [result, setResult] = useState<DailyDarshanResult | null>(null);
  const [state, setState] = useState<LoadState>('loading');
  const [retry, setRetry] = useState(0);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [imageError, setImageError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let localUrl: string | null = null;
    setState('loading');
    setResult(null);
    setImageError(false);
    setViewerOpen(false);
    void loadLatestDailyDarshan(galleryService).then(value => {
      localUrl = value.photo?.photo_url?.startsWith('blob:') ? value.photo.photo_url : null;
      if (cancelled) {
        if (localUrl) URL.revokeObjectURL(localUrl);
        return;
      }
      setResult(value);
      setState('ready');
    }).catch(() => {
      if (!cancelled) setState('error');
    });
    return () => {
      cancelled = true;
      if (localUrl) URL.revokeObjectURL(localUrl);
    };
  }, [retry, isOffline]);

  const photo = result?.photo;
  const hasImage = Boolean(photo?.photo_url && !imageError);
  const date = photo && Number.isFinite(Date.parse(photo.upload_time))
    ? new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }).format(new Date(photo.upload_time)) : null;
  const galleryPath = result?.albumId ? `/gallery/album/${encodeURIComponent(result.albumId)}` : '/gallery';

  return (
    <section className="flex min-w-0 flex-col overflow-hidden rounded-[1.75rem] border border-saffron/25 bg-surface-light shadow-sm dark:bg-surface-dark">
      <div className="flex items-center justify-between gap-3 px-5 py-4">
        <div>
          <h2 className="text-app-lg font-bold text-text-primary">{t('dashboard.darshan.title')}</h2>
          {date && <p className="text-app-sm text-text-secondary">{date}</p>}
        </div>
      </div>
      {hasImage && photo?.photo_url ? (
        <button type="button" onClick={() => setViewerOpen(true)} aria-label={t('dashboard.darshan.openPhoto')}
          className="group relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden bg-gradient-to-b from-cream to-saffron/10 focus-visible:outline-offset-[-4px]">
          <img src={photo.photo_url} alt={photo.caption || t('dashboard.darshan.title')} className="h-full w-full object-contain" onError={() => setImageError(true)} />
          <span className="absolute bottom-3 right-3 rounded-xl bg-black/70 px-3 py-2 text-xs font-semibold text-white">
            {t('dashboard.darshan.openPhoto')}
          </span>
        </button>
      ) : (
        <div className="mx-4 flex min-h-40 flex-col items-center justify-center gap-3 rounded-2xl border border-saffron/15 bg-gradient-to-br from-cream to-saffron/10 px-5 py-6 text-center">
          {state === 'loading' ? (
            <div role="status" className="flex flex-col items-center gap-3">
              <span aria-hidden="true" className="h-8 w-8 animate-spin rounded-full border-2 border-saffron/30 border-t-saffron motion-reduce:animate-none" />
              <p className="text-app-sm text-text-secondary">{t('common.loading')}</p>
            </div>
          ) : <>
            <img src={`${import.meta.env.BASE_URL}icons/temple-logo.png`} alt="" className="h-16 w-16 rounded-full object-contain" />
            <p className="max-w-xs text-app-sm text-text-secondary" role={state === 'error' || photo ? 'status' : undefined}>
              {state === 'error' || photo ? t('dashboard.darshan.loadError') : t('dashboard.darshan.noPhoto')}
            </p>
            {(state === 'error' || photo) && <button type="button" onClick={() => setRetry(n => n + 1)} className="rounded-xl border border-saffron/50 bg-surface-light px-4 text-sm font-semibold text-text-primary">{t('dashboard.retry')}</button>}
          </>}
        </div>
      )}
      <div className="mt-auto px-5 pb-5 pt-4">
        {photo?.uploaded_by_name && hasImage && <p className="mb-3 text-xs text-text-secondary">{t('gallery.uploadedBy')} {photo.uploaded_by_name}</p>}
        <Link to={galleryPath} className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl bg-saffron/15 px-4 py-2 font-semibold text-text-primary hover:bg-saffron/25">
          {t('dashboard.darshan.viewGallery')} <span aria-hidden="true">→</span>
        </Link>
      </div>
      {viewerOpen && photo && hasImage && <FullScreenViewer photos={[photo]} startIndex={0} onClose={() => setViewerOpen(false)} />}
    </section>
  );
}
