import { describe, expect, it, vi } from 'vitest';
import { createBackGuard } from '../../src/platform/backGuard';

/** A browser tab: Back pops an entry and tells the page, or leaves it when only its own is left. */
function fakePage() {
  let entries = 1;
  let left = false;
  const listeners = new Set<() => void>();
  return {
    page: {
      history: { pushState: () => { entries += 1; } },
      addEventListener: (_: 'popstate', listener: () => void) => { listeners.add(listener); },
    },
    back: () => {
      if (entries === 1) { left = true; return; }
      entries -= 1;
      for (const listener of listeners) listener();
    },
    get entries() { return entries; },
    get left() { return left; },
  };
}

describe('the browser Back guard', () => {
  it('answers every Back in a duel and never lets the page go', () => {
    const web = fakePage();
    const onBack = vi.fn(() => true);
    createBackGuard(web.page).hold(onBack);
    for (let i = 0; i < 3; i++) web.back();
    expect(onBack).toHaveBeenCalledTimes(3);
    expect(web.left).toBe(false);
  });

  it('lets Back leave the page once the duel is over', () => {
    const web = fakePage();
    const onBack = vi.fn(() => true);
    const release = createBackGuard(web.page).hold(onBack);
    release();
    web.back();
    web.back();
    expect(onBack).not.toHaveBeenCalled();
    expect(web.left).toBe(true);
  });

  it('lets go by itself when the duel answers that it has ended', () => {
    const web = fakePage();
    createBackGuard(web.page).hold(() => false);
    web.back();
    web.back();
    expect(web.left).toBe(true);
  });

  it('adds no second entry for the next duel, whose own answer wins even when the last duel releases late', () => {
    const web = fakePage();
    const guard = createBackGuard(web.page);
    const first = vi.fn(() => true), second = vi.fn(() => true);
    const releaseFirst = guard.hold(first);
    guard.hold(second);
    releaseFirst();
    expect(web.entries).toBe(2);
    web.back();
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledOnce();
  });
});
