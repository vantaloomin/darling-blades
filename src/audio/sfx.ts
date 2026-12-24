import { Services } from '../meta/services';
import { normalizeSoundStyle } from '../meta/soundStyle';
import { AudioManager, type SoundBus } from './AudioManager';

/** The save field that holds each bus's level. */
const LEVEL_FIELD = { sfx: 'volume', music: 'musicVolume' } as const satisfies Record<SoundBus, string>;

/**
 * UI-layer audio singleton, mirroring how Services exposes the meta layer:
 * scenes import { Sfx } directly. Both levels read and write through the
 * SaveManager so they persist like everything else.
 */
export const Sfx = new AudioManager(
  {
    get: (bus) => Services.save.data.settings[LEVEL_FIELD[bus]],
    set: (bus, v) => {
      Services.save.data.settings[LEVEL_FIELD[bus]] = v;
      Services.save.touch();
    },
  },
  // Persisted SFX toggle: gates play() only (settings.musicOn governs the music).
  () => Services.save.data.settings.sfxOn,
  // Classic (procedural) or New (recorded samples); read per play, so the
  // Settings switch applies at once.
  () => normalizeSoundStyle(Services.save.data.settings.soundStyle),
);

// Dev-tool access (trigger counts, unlock state) — mirrors window.__game.
declare global {
  interface Window {
    __sfx: AudioManager;
  }
}
if (typeof window !== 'undefined') window.__sfx = Sfx;
