import { useEffect, useRef, useState, type ReactNode, type CSSProperties } from 'react';
import { useLocation } from 'react-router-dom';
import { useLanguage } from '@app/providers/LanguageProvider';
import { DEVELOPER_NAME, INTRO_CREDIT_LABEL, INTRO_DURATION_MS, INTRO_SESSION_KEY, shouldShowIntro, shouldRestartIntroForPlayback, readIntroMotionPreference, saveIntroMotionPreference, shouldAnimateIntro } from './introModel';
import { useGreetingSource } from './greetingSource';
import './launchIntro.css';

const splash = import.meta.env.BASE_URL + 'splash/';
const portrait = splash + 'ghanshyam-maharaj.webp';
const animatedPortrait = splash + 'ghanshyam-animated.webp';

function introSeen() {
  try { return sessionStorage.getItem(INTRO_SESSION_KEY) === '1'; }
  catch { return false; }
}

/**
 * A once-per-tab launch presentation, never an authentication gate.
 * A single transparent animated WebP contains the approved movement, without
 * device-dependent compositing. The original HD still is the fallback.
 */
export function LaunchIntro({ children }: { children: ReactNode }) {
  const location = useLocation();
  const { t } = useLanguage();
  const [visible, setVisible] = useState(() =>
    shouldShowIntro(location.pathname, location.search, location.hash, introSeen()),
  );
  const [reducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const { source: audioUrl, failed: audioError, onError: handleAudioError } = useGreetingSource(visible);
  const [soundOn, setSoundOn] = useState(false);
  const [replay, setReplay] = useState(false);
  const [portraitLoaded, setPortraitLoaded] = useState(false);
  const [motionPreference, setMotionPreference] = useState(readIntroMotionPreference);
  const [animationFailed, setAnimationFailed] = useState(false);
  const animate = shouldAnimateIntro(motionPreference, reducedMotion);
  const useAnimatedPortrait = animate && !animationFailed;
  const audioRef = useRef<HTMLAudioElement>(null);
  const soundRequested = useRef(false);
  const playbackStarted = useRef(false);
  const startedAt = useRef(performance.now());

  useEffect(() => {
    if (!visible) return;
    try { sessionStorage.setItem(INTRO_SESSION_KEY, '1'); } catch { /* restricted storage */ }
    const timer = window.setTimeout(() => setVisible(false), INTRO_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [visible, replay]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!visible || !audioUrl || !audio) return;
    // Use the original same-origin media URL first. Installed browsers may
    // permit autoplay in manifest scope; a rejected play is not an error
    // requiring the user to change browser settings.
    void audio.play().catch(() => { /* the visible Hear greeting button remains */ });
    return () => { audio.pause(); };
  }, [visible, audioUrl]);

  function playGreeting() {
    const audio = audioRef.current;
    if (!audio || soundOn || audioError) return;
    soundRequested.current = true;
    // Stay inside the actual tap handler so mobile autoplay restrictions
    // permit user-requested playback. Do not wait for any network promise.
    if (audio.readyState > 0 && audio.currentTime > 0) audio.currentTime = 0;
    void audio.play().catch(() => { /* keep the button available */ });
  }

  function onGreetingPlaying() {
    setSoundOn(true);
    if (playbackStarted.current) return;
    playbackStarted.current = true;
    // Let a late-starting phrase finish instead of discarding autoplay after
    // 550ms. One bounded new three-second pass; never wait for missing media.
    if (shouldRestartIntroForPlayback(performance.now() - startedAt.current, soundRequested.current)) {
      setReplay(true);
    }
  }

  function toggleAnimation() {
    // Keep the device-specific override reversible on the splash itself.
    const preference = animate ? 'device' : 'animate';
    setMotionPreference(preference);
    saveIntroMotionPreference(preference);
    setPortraitLoaded(false);
    setReplay(true);
  }

  function onPortraitLoaded() {
    setPortraitLoaded(true);
    // If the animation reaches a slow device after the first part of launch,
    // give it one full pass instead of showing only its opening frame.
    if (useAnimatedPortrait && !replay &&
        shouldRestartIntroForPlayback(performance.now() - startedAt.current, false)) {
      setReplay(true);
    }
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
          <div className={`launch-intro__scene${portraitLoaded && animate ? ' launch-intro__scene--portrait-ready' : ''}`}>
            <img
              className="launch-intro__portrait"
              key={useAnimatedPortrait ? 'animated' : 'still'}
              src={useAnimatedPortrait ? animatedPortrait : portrait}
              alt={t('intro.portrait')}
              width="1122"
              height="1402"
              decoding="async"
              fetchPriority="high"
              onLoad={onPortraitLoaded}
              onError={() => { if (useAnimatedPortrait) setAnimationFailed(true); }}
            />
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
          {(!animate || (reducedMotion && motionPreference === 'animate')) && <button type="button" className="launch-intro__enable-motion" onClick={toggleAnimation}>
            {t(animate ? 'intro.animationDevice' : 'intro.enableAnimation')}
          </button>}
        </div>
      </div>
      <audio ref={audioRef} src={audioUrl} preload="auto" onPlaying={onGreetingPlaying}
        onError={() => { setSoundOn(false); handleAudioError(); }} />
      {!soundOn && !audioError && <button className="launch-intro__sound" type="button" onClick={playGreeting}>
        <span aria-hidden="true">♪</span> {t('intro.hearGreeting')}
      </button>}
      {audioError && <p className="launch-intro__sound" role="status">{t('intro.greetingUnavailable')}</p>}
      <button className="launch-intro__skip" type="button" onClick={() => setVisible(false)}>
        {t('intro.skip')} <span aria-hidden="true">›</span>
      </button>
    </main>
  );
}
