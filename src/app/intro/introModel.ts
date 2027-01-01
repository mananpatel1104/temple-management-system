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
