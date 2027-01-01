/** Local presentation preferences only. Never store session or member data here. */
export const FONT_SCALE_STORAGE_KEY = 'ssm.fontScale';
export const fontScales = ['sm', 'base', 'lg', 'xl'] as const;
export type FontScale = typeof fontScales[number];
type ReadStorage = Pick<Storage, 'getItem'>;
type WriteStorage = Pick<Storage, 'setItem'>;

export function parseFontScale(value: unknown): FontScale {
  return typeof value === 'string' && (fontScales as readonly string[]).includes(value)
    ? value as FontScale : 'base';
}

export function readFontScale(storage?: ReadStorage): FontScale {
  try { return parseFontScale(storage?.getItem(FONT_SCALE_STORAGE_KEY)); }
  catch { return 'base'; }
}

export function saveFontScale(storage: WriteStorage | undefined, value: FontScale): void {
  try { storage?.setItem(FONT_SCALE_STORAGE_KEY, parseFontScale(value)); }
  catch { /* Appearance still changes when storage is blocked or full. */ }
}
