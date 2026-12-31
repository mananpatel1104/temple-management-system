import { useEffect, useRef, useState, type ReactNode, type CSSProperties } from 'react';
import { useLocation } from 'react-router-dom';
import { useLanguage } from '@app/providers/LanguageProvider';
import { DEVELOPER_NAME, INTRO_CREDIT_LABEL, INTRO_DURATION_MS, INTRO_SESSION_KEY, shouldShowIntro } from './introModel';
import './launchIntro.css';

const splash = import.meta.env.BASE_URL + 'splash/';
const portrait = splash + 'ghanshyam-maharaj.webp';
const motion = splash + 'ghanshyam-motion.webp';
const expression = splash + 'ghanshyam-expression.webp';

function introSeen() {
  try { return sessionStorage.getItem(INTRO_SESSION_KEY) === '1'; }
  catch { return false; }
}

/**
 * A once-per-tab launch presentation, never an authentication gate.
 * The approved portrait remains at native detail; only masked transparent
 * expressions/lotus keyframes are animated. Audio is a separate local asset.
 */
export function LaunchIntro({ children }: { children: ReactNode }) {
  const location = useLocation();
  const { t } = useLanguage();
  const [visible, setVisible] = useState(() =>
    shouldShowIntro(location.pathname, location.search, location.hash, introSeen()),
  );
  const [reducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [audioUrl, setAudioUrl] = useState('');
  const [soundOn, setSoundOn] = useState(false);
  const [replay, setReplay] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const [canReplay, setCanReplay] = useState(false);
  const [motionLoaded, setMotionLoaded] = useState(false);
  const [expressionLoaded, setExpressionLoaded] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const soundRequested = useRef(false);
  const startedAt = useRef(performance.now());

  useEffect(() => {
    if (!visible) return;
    try { sessionStorage.setItem(INTRO_SESSION_KEY, '1'); } catch { /* restricted storage */ }
    const timer = window.setTimeout(() => setVisible(false), INTRO_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [visible, replay]);

  useEffect(() => {
    if (!visible || reducedMotion) return;
    const controller = new AbortController();
    let objectUrl = '';
    // Reading the complete small MP3 avoids Range requests against precached
    // media. No third-party media requests, identifiers or private data.
    void fetch(splash + 'ghanshyam-greeting.mp3', { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok || !response.headers.get('content-type')?.includes('audio/')) {
          if (!controller.signal.aborted) setAudioError(true);
          return;
        }
        const blob = await response.blob();
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setAudioUrl(objectUrl);
      }).catch(() => { if (!controller.signal.aborted) setAudioError(true); });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [visible, reducedMotion]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!visible || !audioUrl || !audio) return;
    let active = true;
    // If the greeting asset arrives late, leave the full phrase for an explicit
    // replay instead of joining the greeting halfway through.
    if (performance.now() - startedAt.current < 650) {
      void audio.play().then(() => {
        if (active) setSoundOn(true);
      }).catch(() => { if (active) setCanReplay(true); });
    } else {
      setCanReplay(true);
    }
    return () => { active = false; audio.pause(); };
  }, [visible, audioUrl]);

  function playGreeting() {
    const audio = audioRef.current;
    if (!audio || replay || soundRequested.current) return;
    soundRequested.current = true;
    audio.currentTime = 0;
    void audio.play().then(() => setSoundOn(true)).catch(() => setAudioError(true));
    // Restart the visual timing and allow one full user-requested replay.
    setReplay(true);
  }

  if (!visible) return <>{children}</>;

  return (
    <main className={`launch-intro${replay ? ' launch-intro--replay' : ''}`} aria-label={t('intro.label')}
      style={{ '--intro-duration': `${INTRO_DURATION_MS}ms` } as CSSProperties}>
      <div className="launch-intro__ambient" aria-hidden="true" />
      <div className="launch-intro__composition" key={replay ? 'replay' : 'launch'}>
        <div className="launch-intro__art">
          <div className="launch-intro__aureole" aria-hidden="true" />
          <div className="launch-intro__arc" aria-hidden="true" />
          <div className={`launch-intro__scene${motionLoaded && !reducedMotion ? ' launch-intro__scene--motion-ready' : ''}`}>
            <img
              className="launch-intro__portrait"
              src={portrait}
              alt={t('intro.portrait')}
              width="1122"
              height="1402"
              decoding="async"
              fetchPriority="high"
            />
            {!reducedMotion && <>
              <img src={portrait} alt="" aria-hidden="true" className="launch-intro__lotus-base" />
              <img src={motion} alt="" aria-hidden="true" className={`launch-intro__motion launch-intro__lotus${motionLoaded ? ' launch-intro__motion--ready' : ''}`}
                onLoad={() => setMotionLoaded(true)} />
              <img src={motion} alt="" aria-hidden="true" className={`launch-intro__motion launch-intro__mouth-rest${motionLoaded ? ' launch-intro__motion--ready' : ''}`} />
              <img src={expression} alt="" aria-hidden="true" className={`launch-intro__motion launch-intro__mouth-round${expressionLoaded ? ' launch-intro__motion--ready' : ''}`}
                onLoad={() => setExpressionLoaded(true)} />
              <img src={expression} alt="" aria-hidden="true" className={`launch-intro__motion launch-intro__blink${expressionLoaded ? ' launch-intro__motion--ready' : ''}`} />
            </>}
          </div>
          <div className="launch-intro__light" aria-hidden="true" />
          <div className="launch-intro__particles" aria-hidden="true">
            {Array.from({ length: 12 }, (_, i) => <span key={i} />)}
          </div>
        </div>
        <div className="launch-intro__credit" lang="en">
          <span className="launch-intro__flourish" aria-hidden="true"><i /></span>
          <p className="launch-intro__credit-label">{INTRO_CREDIT_LABEL}</p>
          <p className="launch-intro__name">{DEVELOPER_NAME}</p>
        </div>
      </div>
      {audioUrl && <audio ref={audioRef} src={audioUrl} preload="auto" onError={() => setAudioError(true)} />}
      {audioUrl && canReplay && !soundOn && !replay && !audioError && <button className="launch-intro__sound" type="button" onClick={playGreeting}>
        <span aria-hidden="true">♪</span> {t('intro.hearGreeting')}
      </button>}
      <button className="launch-intro__skip" type="button" onClick={() => setVisible(false)}>
        {t('intro.skip')} <span aria-hidden="true">›</span>
      </button>
    </main>
  );
}
