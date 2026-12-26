import { afterEach, describe, expect, it, vi } from 'vitest';
import { freshSave } from '../../src/meta/SaveManager';

// Services reads storage during module initialization. Give each launch its
// own adapter and restore the host descriptor without invoking its getter.
const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
afterEach(() => {
  if (original) Object.defineProperty(globalThis, 'localStorage', original);
  else Reflect.deleteProperty(globalThis, 'localStorage');
  vi.resetModules();
});

describe('save service startup', () => {
  it('blocks play when the localStorage getter throws, even if access later returns', async () => {
    const storage = { setItem: vi.fn(), removeItem: vi.fn() };
    let blocked = true;
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        if (blocked) throw new Error('SecurityError');
        return storage;
      },
    });
    const { Services } = await import('../../src/meta/services');
    blocked = false;
    expect(Services.save.loadStatus).toBe('unavailable');
    expect(Services.save.readOnly).toBe(true);
    expect(Services.leftDuel).toBeNull();
    Services.save.flush();
    Services.save.reset();
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(storage.removeItem).not.toHaveBeenCalled();
  });

  it('reports an unsaved abandoned duel when the boot handler arrives, once per launch', async () => {
    const save = freshSave(0);
    save.gauntlet.run = { rung: 3, startedAt: 1, seed: 22 };
    save.openDuel = { mode: 'gauntlet', rung: 3, difficulty: 'hard' };
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (key: string) => (key === 'darlingblades.save.v1' ? JSON.stringify(save) : null),
        setItem: () => { throw new Error('QuotaExceededError'); },
      },
    });
    const { Services } = await import('../../src/meta/services');
    expect(Services.leftDuel).toEqual({ kind: 'loss', mode: 'gauntlet' });
    expect(Services.save.data.stats.losses).toBe(1);
    const notify = vi.fn();
    Services.save.onWriteFailure = notify;
    expect(notify).toHaveBeenCalledTimes(1);
    Services.save.flush();
    Services.save.onWriteFailure = notify;
    expect(notify).toHaveBeenCalledTimes(1);
  });
});
