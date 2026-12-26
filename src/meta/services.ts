import { todayString } from './Economy';
import { SavedDuelSlot } from './savedDuel';
import { SaveManager } from './SaveManager';
import type { SaveData } from './SaveManager';

/**
 * Phaser-free module singleton wiring the meta layer. Scenes import this
 * directly — no Phaser registry, no event-bus spaghetti. Tests construct
 * their own SaveManager with a fake storage instead.
 */

const memoryStorage = (): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> => {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
  };
};

// Browsers can throw on the localStorage getter itself. Defer access until
// SaveManager's guarded read, and reserve memory storage for headless tools.
const storage = !('window' in globalThis) && !('localStorage' in globalThis) ? memoryStorage() : {
  getItem: (key: string) => localStorage.getItem(key),
  setItem: (key: string, value: string) => localStorage.setItem(key, value),
  removeItem: (key: string) => localStorage.removeItem(key),
};
const save = new SaveManager(storage);
const savedDuel = new SavedDuelSlot(storage, save);
// Settled before any scene can offer the same deal again.
const leftDuel = savedDuel.openSession(todayString());
if (leftDuel) save.flush();

export const Services = {
  save,
  /** The duel in progress, saved after every action (Resume a Duel, 2.1). */
  savedDuel,
  /** A duel the last session left that can't be resumed, for one notice. */
  leftDuel,
  /** The Profile import boundary. Scenes never write or parse save payloads. */
  replaceSave(next: SaveData): boolean {
    // A duel stays on the device it was played on. The profile that comes in
    // starts its open rung, match or story node again, and this device's own
    // saved duel goes with the profile it belonged to.
    const arriving = { ...next };
    delete arriving.openDuel;
    if (!replaceSave(arriving)) return false;
    savedDuel.clear();
    return true;
  },
  /** Erase the profile and the duel in progress. */
  resetSave(): void {
    save.reset();
    savedDuel.clear();
  },
};

/**
 * Replace a decoded profile through the shared service boundary. The optional
 * manager is a headless seam for rollback tests; production callers use the
 * singleton above.
 */
export function replaceSave(next: SaveData, manager: SaveManager = Services.save): boolean {
  return manager.replace(next);
}
