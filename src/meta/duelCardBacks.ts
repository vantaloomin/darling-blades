/**
 * The card backs both sides of a Duel show: yours is the one your deck wears,
 * and an opponent's follows who they are. Phaser-free.
 */
import type { SetId } from '../data/setTitles';
import { GUAN_YU_ID, PERSEPHONE_ID, STORY_CHARACTERS, YUTU_ID } from '../data/story/characters';
import type { CardDb } from '../engine/types';
import { CARD_BACKS, CARD_BACK_FINISHES, resolveDeckCardBackFinish, resolveDeckCardBackId, type CardBackFinish } from './cosmetics';
import { savedDeckDuelCode } from './deckCodeDuel';
import type { SavedDeck } from './SaveManager';

export interface WornCardBack {
  /** null is the Violet Standard. */
  readonly id: string | null;
  readonly finish: CardBackFinish | null;
}

type CardBackId = (typeof CARD_BACKS)[number]['id'];

/** The back that goes with each set. A set without one plays the Violet Standard. */
const SET_CARD_BACKS: Partial<Record<SetId, CardBackId>> = {
  ragnarok: 'back-ragnarok-storm-gold',
  'celtic-fae': 'back-silver-veil-moonlit',
  'arthurian-court': 'back-grail-oath-chalice',
  'dark-tales': 'back-dark-tales-storybook',
  'yokai-nights': 'back-yokai-neon',
  'sands-of-the-duat': 'back-sands-of-the-duat-sun',
  starborne: 'back-starborne-seed',
  'drowned-deep': 'back-drowned-deep-lantern',
  'pearls-and-plunder': 'back-pearls-and-plunder-cutlasses',
  'brass-court': 'back-brass-court-clock',
  'broken-sky': 'back-broken-sky-crane',
};

const HEROINE_CARD_BACKS: Readonly<Record<string, CardBackId>> = {
  [GUAN_YU_ID]: 'back-story-guanyu',
  [PERSEPHONE_ID]: 'back-story-persephone',
  [YUTU_ID]: 'back-story-yutu',
};

/** Card id -> back, for the characters with one of their own: the two act bosses and the three heroines. */
const CHARACTER_CARD_BACKS: Readonly<Record<string, CardBackId>> = {
  'tk-jin-simayi': 'back-story-simayi',
  'pp-ao-guang': 'back-story-aoguang',
  ...Object.fromEntries(STORY_CHARACTERS.map((heroine) => [heroine.darlingId, HEROINE_CARD_BACKS[heroine.id]])),
};

/** An opponent's back: their own, or the one from the set their face card is in. */
export function opponentCardBack(faceCardId: string | null, db: CardDb): WornCardBack {
  const face = faceCardId ? db[faceCardId] : undefined;
  if (!face) return { id: null, finish: null };
  return { id: CHARACTER_CARD_BACKS[face.id] ?? SET_CARD_BACKS[face.set ?? 'base'] ?? null, finish: null };
}

/**
 * The finish on a Gauntlet opponent's back: plain on the first rungs, then each
 * finish in the order of its price, up to Void on the last ones, for about as
 * many rungs each. It follows the rung because the daily Gauntlet shuffles who
 * stands on it.
 */
export function gauntletCardBackFinish(rung: number, rungs: number): CardBackFinish | null {
  const steps = [null, ...CARD_BACK_FINISHES];
  return steps[Math.min(steps.length - 1, Math.floor(((rung - 1) * steps.length) / rungs))];
}

export function deckCardBack(deck: SavedDeck | null | undefined): WornCardBack {
  return { id: resolveDeckCardBackId(deck), finish: resolveDeckCardBackFinish(deck) };
}

/** The back on the saved deck a duel code was made from, or null when the code is somebody else's. */
export function ownDeckCardBack(code: string, decks: readonly SavedDeck[]): WornCardBack | null {
  const own = decks.find((deck) => savedDeckDuelCode(deck) === code);
  return own ? deckCardBack(own) : null;
}
