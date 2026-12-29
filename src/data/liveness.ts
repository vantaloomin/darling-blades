import { FEATURES } from '../config/features';
import type { CardDef } from '../engine/types';
import { DARK_TALES_COMPANION } from './cards/dark-tales-companion';

/** Expansion keys shared by catalog and live-pool consumers. */
export const DUAT_SET = 'sands-of-the-duat' as const;
export const STARBORNE_SET = 'starborne' as const;
export const DROWNED_DEEP_SET = 'drowned-deep' as const;
export const FIRST_DAWN_SET = 'first-dawn' as const;
export const CORE_SET_2_SET = 'core-set-2' as const;
export const PEARLS_AND_PLUNDER_SET = 'pearls-and-plunder' as const;
export const BRASS_COURT_SET = 'brass-court' as const;
export const BROKEN_SKY_SET = 'broken-sky' as const;
const DT_COMPANION_IDS: ReadonlySet<string> = new Set(DARK_TALES_COMPANION.map((card) => card.id));

/**
 * Shared live-pool predicate. Preview and engine callers may still use every
 * CardDef in CARD_DB; only player-facing acquisition, completion, and deck
 * derivation surfaces consult this gate.
 */
export function isLiveCollectible(card: CardDef): boolean {
  if (card.token || card.supertypes?.includes('basic')) return false;
  if (DT_COMPANION_IDS.has(card.id)) return FEATURES.dtCompanionLive;
  return isLiveSet(card.set ?? 'base');
}

/**
 * Every runtime flag `isLiveCollectible` reads, folded into one value. A cache
 * of anything built from the live pool is valid only while this is unchanged:
 * FEATURES is mutable (dev cheats and tests flip it). A flag added to the gate
 * above must be added here too.
 */
export function livenessStamp(): string {
  return `${FEATURES.duatLive ? 1 : 0}${FEATURES.dtCompanionLive ? 1 : 0}${FEATURES.coreSet2Live ? 1 : 0}${FEATURES.pearlsAndPlunderLive ? 1 : 0}${FEATURES.brassCourtLive ? 1 : 0}${FEATURES.brokenSkyLive ? 1 : 0}`;
}

/**
 * Set-level twin of the card gate, for surfaces that list sets rather than
 * cards (binder/deck-builder set filters, shop strip). An unreleased set must
 * not appear as an empty filter option before its flip.
 */
export function isLiveSet(id: string): boolean {
  if (id === DUAT_SET) return FEATURES.duatLive;
  if (id === CORE_SET_2_SET) return FEATURES.coreSet2Live;
  if (id === PEARLS_AND_PLUNDER_SET) return FEATURES.pearlsAndPlunderLive;
  if (id === BRASS_COURT_SET) return FEATURES.brassCourtLive;
  if (id === BROKEN_SKY_SET) return FEATURES.brokenSkyLive;
  return true;
}
