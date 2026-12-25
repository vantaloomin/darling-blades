/**
 * Home-screen mode (docs/plan-mobile-overhaul.md M9). On iPhone and iPad a
 * game added to the home screen keeps storage of its own, apart from
 * Safari's, so it opens with a fresh save. The first time that happens the
 * main menu says once how to bring the Safari save over (Export a save code
 * there, Import it here). Android's home-screen app shares Chrome's storage,
 * so it is never told.
 *
 * The "already told" mark lives in its own localStorage key, not the save:
 * it belongs to this storage, and an imported save must not carry it over.
 *
 * In a Safari tab on an iPhone the game loses about a quarter of its height to
 * the browser's bars, and the home screen is the only way to be rid of them
 * (src/platform/fullscreen.ts), so the main menu's corner icon explains it there.
 */

export const SAVE_OVER_NOTICE_KEY = 'darlingblades.saveOverNotice';

/** The other iPhone browsers, which name Safari in their user agent too. */
const OTHER_IPHONE_BROWSER = /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|OPX\/|DuckDuckGo|Ddg\/|YaBrowser|GSA\//;

export interface HomeScreenEnv {
  userAgent: string;
  /** `navigator.standalone`: true when the page already runs from the home screen. */
  standalone: unknown;
}

/** Whether the page is in a Safari tab on an iPhone. An app's own web view carries no `Version/` and is left out. */
export function homeScreenOfferedFor({ userAgent, standalone }: HomeScreenEnv): boolean {
  return standalone !== true && /iPhone|iPod/.test(userAgent) && /Version\/\d.*Safari\//.test(userAgent)
    && !OTHER_IPHONE_BROWSER.test(userAgent);
}

/** Whether this page's full-screen icon explains the home screen instead. */
export function homeScreenOffered(): boolean {
  if (typeof navigator === 'undefined') return false;
  return homeScreenOfferedFor({
    userAgent: navigator.userAgent ?? '',
    standalone: (navigator as { standalone?: unknown }).standalone,
  });
}

export interface SaveOverInput {
  /** `navigator.standalone`: true only in an iOS or iPadOS home-screen app. */
  standalone: unknown;
  /** The mark is already in this storage. */
  shown: boolean;
  /** No games played and the tutorial neither done nor skipped. */
  freshSave: boolean;
}

export function saveOverNoticeOwed(input: SaveOverInput): boolean {
  return input.standalone === true && !input.shown && input.freshSave;
}

/** Read the browser's side of `saveOverNoticeOwed`. */
export function readSaveOverNoticeOwed(freshSave: boolean): boolean {
  let shown = true;
  try {
    shown = window.localStorage.getItem(SAVE_OVER_NOTICE_KEY) !== null;
  } catch {
    // Storage blocked: nothing could be imported or remembered anyway.
  }
  return saveOverNoticeOwed({ standalone: (navigator as { standalone?: unknown }).standalone, shown, freshSave });
}

export function markSaveOverNoticeShown(): void {
  try {
    window.localStorage.setItem(SAVE_OVER_NOTICE_KEY, '1');
  } catch {
    // Storage blocked: the message may show again, which is harmless.
  }
}
