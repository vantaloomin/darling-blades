import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BlockingNotice } from '../../src/platform/blockingNotice';

// Load the real tab and reload coordination without a DOM, Phaser or a save.
async function start(load: () => { bootGame: () => false | void }, lastReload: string | null = null) {
  const reload = vi.fn();
  const release = vi.fn();
  const notice = vi.fn<(options: BlockingNotice) => void>();
  const page = Object.assign(new EventTarget(), {
    location: { reload },
    sessionStorage: { getItem: () => lastReload, setItem: vi.fn() },
  });
  vi.stubGlobal('window', page);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.doMock('../../src/platform/tabGuard', () => ({
    claimBrowserTabSession: async () => ({ acquired: true, release }),
    removeTabGuard: vi.fn(),
  }));
  vi.doMock('../../src/platform/blockingNotice', () => ({ showBlockingNotice: notice }));
  vi.doMock('../../src/gameBoot', load);
  await import('../../src/main');
  await vi.dynamicImportSettled();
  return { page, reload, release, notice };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.doUnmock('../../src/gameBoot');
  vi.doUnmock('../../src/platform/blockingNotice');
  vi.doUnmock('../../src/platform/tabGuard');
  vi.resetModules();
});

function missingBundle(): never {
  throw new Error('Script unavailable');
}

describe('startup recovery', () => {
  it('automatically refreshes a stale page once, without asking the player', async () => {
    const { reload, notice } = await start(missingBundle);
    expect(reload).toHaveBeenCalledOnce();
    expect(notice).not.toHaveBeenCalled();
  });

  it('lets another tab start after a failed import and offers an explicit reload', async () => {
    const { reload, release, notice } = await start(missingBundle, String(Date.now()));
    expect(release).toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
    notice.mock.calls[0][0].onAction();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('retains ownership after a partial boot until the page actually leaves', async () => {
    const { page, reload, release, notice } = await start(() => ({
      bootGame() { throw new Error('Renderer unavailable'); },
    }));
    expect(reload).not.toHaveBeenCalled();
    notice.mock.calls[0][0].onAction();
    expect(reload).toHaveBeenCalledOnce();
    expect(release).not.toHaveBeenCalled();
    page.dispatchEvent(new Event('pagehide'));
    expect(release).toHaveBeenCalledOnce();
  });

  it('lets another tab open if startup stops at a read-only save notice', async () => {
    const { release, reload } = await start(() => ({ bootGame: () => false }));
    expect(release).toHaveBeenCalledOnce();
    expect(reload).not.toHaveBeenCalled();
  });

  it('never starts a game if the page gave up its lock while loading', async () => {
    const bootGame = vi.fn();
    const { release } = await start(() => {
      window.dispatchEvent(new Event('pagehide'));
      return { bootGame };
    });
    expect(release).toHaveBeenCalledOnce();
    expect(bootGame).not.toHaveBeenCalled();
  });
});
