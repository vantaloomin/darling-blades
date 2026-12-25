import { describe, expect, it } from 'vitest';
import { homeScreenOfferedFor, saveOverNoticeOwed } from '../../src/platform/homeScreen';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const SAFARI = `${IPHONE} Version/18.5 Mobile/15E148 Safari/604.1`;

describe('homeScreenOfferedFor', () => {
  it('is offered in a Safari tab on an iPhone, and not once the game runs from the home screen', () => {
    expect(homeScreenOfferedFor({ userAgent: SAFARI, standalone: false })).toBe(true);
    expect(homeScreenOfferedFor({ userAgent: SAFARI, standalone: true })).toBe(false);
  });

  it('is not offered in the iPhone\'s other browsers, in an app\'s web view, or on any other device', () => {
    for (const userAgent of [
      `${IPHONE} CriOS/137.0.7151.79 Mobile/15E148 Safari/604.1`,
      `${IPHONE} FxiOS/139.0 Mobile/15E148 Safari/605.1.15`,
      `${IPHONE} Version/18.0 EdgiOS/137.0.3296.65 Mobile/15E148 Safari/605.1.15`,
      `${IPHONE} Version/18.5 Mobile/15E148 DuckDuckGo/7 Safari/605.1.15`,
      `${IPHONE} Mobile/15E148`,
      SAFARI.replace('iPhone; CPU iPhone OS', 'iPad; CPU OS'),
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15',
      'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Mobile Safari/537.36',
    ]) expect(homeScreenOfferedFor({ userAgent, standalone: undefined }), userAgent).toBe(false);
  });
});

describe('saveOverNoticeOwed (M9)', () => {
  it('is owed only in an iOS home-screen app, on a fresh save, the first time', () => {
    expect(saveOverNoticeOwed({ standalone: true, shown: false, freshSave: true })).toBe(true);
    expect(saveOverNoticeOwed({ standalone: true, shown: true, freshSave: true })).toBe(false);
    expect(saveOverNoticeOwed({ standalone: true, shown: false, freshSave: false })).toBe(false);
  });

  it('is never owed in a browser tab or on Android, where standalone is missing or false', () => {
    for (const standalone of [undefined, false, 'true', 1]) {
      expect(saveOverNoticeOwed({ standalone, shown: false, freshSave: true }), String(standalone)).toBe(false);
    }
  });
});
