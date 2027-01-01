export const INTRO_SESSION_KEY = 'ssm.intro.seen.v1';
export const INTRO_DURATION_MS = 3000;
export const DEVELOPER_NAME = 'Manan Patel';
export const INTRO_CREDIT_LABEL = 'Created by';

/** Only ordinary fresh app entry, not deep links, OAuth or recovery callbacks. */
export function shouldShowIntro(pathname: string, search: string, hash: string, seen: boolean) {
  return !seen && (pathname === '/' || pathname === '/home' || pathname === '/home/') && !search && !hash;
}

/** Restart one visual pass if the audio begins too late to finish cleanly. */
export function shouldRestartIntroForPlayback(elapsedMs: number, userRequested: boolean) {
  return userRequested || elapsedMs > 300;
}

export const INTRO_MOTION_KEY = 'ssm.intro.motion.v1';
export const introMotionPreferences = ['device', 'animate', 'still'] as const;
export type IntroMotionPreference = typeof introMotionPreferences[number];

export function parseIntroMotionPreference(value: unknown): IntroMotionPreference {
  return value === 'animate' || value === 'still' ? value : 'device';
}

export function shouldAnimateIntro(preference: IntroMotionPreference, reducedMotion: boolean) {
  return preference === 'animate' || (preference === 'device' && !reducedMotion);
}

export function readIntroMotionPreference(): IntroMotionPreference {
  try { return parseIntroMotionPreference(localStorage.getItem(INTRO_MOTION_KEY)); }
  catch { return 'device'; }
}

export function saveIntroMotionPreference(preference: IntroMotionPreference) {
  try { localStorage.setItem(INTRO_MOTION_KEY, preference); }
  catch { /* local preference can still be used for this session */ }
}
