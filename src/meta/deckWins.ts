/**
 * What the player's decks have won with: each Darling, and each set a deck
 * leans on. The achievements read the counts, and a Darling's first win pays
 * on its own (`ECONOMY.firstDarlingWinGold`), so every new set's legends bring
 * gold without a new goal. Save v41.
 */
import { ECONOMY } from '../config/rules';
import { SET_IDS, type SetId } from '../data/setTitles';
import { CARD_DB } from '../data/catalog';
import type { CardDb } from '../engine/types';
import type { SaveData } from './SaveManager';

export interface DeckWinsSave {
  /** Darling card id -> Practice wins on Medium or above with her deck. */
  darlings: Record<string, number>;
  /** Set id -> wins with a deck holding `SET_DECK_CARDS` or more of its cards. */
  sets: Partial<Record<SetId, number>>;
}

/** How many of a deck's cards make it a deck of one set. */
export const SET_DECK_CARDS = 20;

export function freshDeckWins(): DeckWinsSave {
  return { darlings: {}, sets: {} };
}

/** The sets a deck counts for. Basic lands belong to no set here. */
export function deckSets(cards: readonly string[], db: CardDb): SetId[] {
  const counts = new Map<string, number>();
  for (const id of cards) {
    const card = db[id];
    if (!card || card.supertypes?.includes('basic')) continue;
    const set = card.set ?? 'base';
    counts.set(set, (counts.get(set) ?? 0) + 1);
  }
  return SET_IDS.filter((set) => (counts.get(set) ?? 0) >= SET_DECK_CARDS);
}

/** Count a win for the sets its deck leans on. Every mode that records a win calls it. */
export function recordSetWin(save: SaveData, cards: readonly string[], db: CardDb): void {
  for (const set of deckSets(cards, db)) save.deckWins.sets[set] = (save.deckWins.sets[set] ?? 0) + 1;
}

/**
 * Count a Practice win for its Darling, and pay her first one. Easy counts
 * nothing. Returns the gold paid, 0 when this was not a first win.
 */
export function recordDarlingWin(
  save: SaveData,
  darlingId: string | null,
  level: keyof SaveData['stats']['byDifficulty'],
): number {
  if (!darlingId || level === 'easy') return 0;
  const before = save.deckWins.darlings[darlingId] ?? 0;
  save.deckWins.darlings[darlingId] = before + 1;
  if (before > 0) return 0;
  save.gold += ECONOMY.firstDarlingWinGold;
  return ECONOMY.firstDarlingWinGold;
}

/** How many different Darlings have won. */
export function darlingsWonWith(save: SaveData): number {
  return Object.values(save.deckWins.darlings).filter((wins) => wins > 0).length;
}

/** Keep only whole, positive counts under ids that still exist. */
export function normalizeDeckWins(value: unknown): DeckWinsSave {
  const raw = isRecord(value) ? value : {};
  const counts = (source: unknown, known: (id: string) => boolean): Record<string, number> =>
    isRecord(source)
      ? Object.fromEntries(Object.entries(source).filter((entry): entry is [string, number] =>
        known(entry[0]) && Number.isSafeInteger(entry[1]) && (entry[1] as number) > 0))
      : {};
  return {
    darlings: counts(raw.darlings, (id) => Object.hasOwn(CARD_DB, id)),
    sets: counts(raw.sets, (id) => SET_IDS.some((set) => set === id)),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}
