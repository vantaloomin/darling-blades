/**
 * The free Base Set pack for a new player's first win. The starting gold and a
 * first win do not add up to a pack, so the win brings one: `save.firstWinPack`
 * goes from `locked` to `ready` with the first recorded win (every mode but
 * Duel any Deck, which records none), and to `opened` when the player opens it
 * in the Shop.
 */
import type { RngState } from '../engine/rng';
import type { CardDb } from '../engine/types';
import type { BoosterSku } from './boosterSkus';
import { openPack, type PackResult } from './PackOpener';
import type { SaveData } from './SaveManager';

/** The pack the first win brings. */
export const FIRST_WIN_PACK_SKU: BoosterSku = 'base';

/** Count a win. Every mode's result records its win here, so any of them unlocks the pack. */
export function recordWin(save: SaveData, level: keyof SaveData['stats']['byDifficulty']): void {
  save.stats.wins++;
  save.stats.byDifficulty[level].w++;
  if (save.firstWinPack === 'locked') save.firstWinPack = 'ready';
}

/**
 * The result screen's line about the pack, when the win just recorded is the
 * one that unlocked it; else null.
 */
export function firstWinPackLine(save: SaveData, won: boolean): string | null {
  return won && save.stats.wins === 1 && save.firstWinPack === 'ready' ? 'A free Base Set pack is waiting in the Shop.' : null;
}

/**
 * Open the waiting pack: an ordinary Base Set pack at no price, or null when none
 * is waiting. The save is marked in the same step that adds the cards, so one
 * write holds both and the pack never opens twice.
 */
export function openFirstWinPack(save: SaveData, db: CardDb, rng: RngState): PackResult | null {
  if (save.firstWinPack !== 'ready') return null;
  save.firstWinPack = 'opened';
  return openPack(save, db, rng, FIRST_WIN_PACK_SKU);
}
