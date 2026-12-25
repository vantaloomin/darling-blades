import { CARD_DB } from '../../src/data/catalog';
import { rngFloat, rngInt, type RngState } from '../../src/engine/rng';
import type { CardDef } from '../../src/engine/types';
import {
  advanceHillClimb,
  createHillClimbState,
  measureGamesAgainstField,
  recordFromOutcomes,
  type FieldCompositionEntry,
  type GameDifficulty,
  type GreedyBuild,
  type HillClimbOptions,
  type MeasureOptions,
  type ProposedSwap,
} from '../personas/craft';
import { racePlan } from '../personas/lever';
import { cardRoles } from '../personas/score';
import { personaTemplate } from '../personas/templates';
import { cardCost, copiesOf, deckNamed, opponentsOf, spellsFor, type QuickField } from './field';

/** How often a proposal comes from the set being checked, and how often it stays near the outgoing card's cost. */
const FOCUS_SHARE = 0.6;
const NEAR_COST_SHARE = 0.8;
/** Six points of reading make a card e times as likely to be offered. */
const READING_SCALE = 6;
/** Dearest card the polish offers. */
const MAX_COST = 8;

export type Readings = Readonly<Record<string, number>>;

/** One card for another: one copy, two or all four at a time, so a deck can move to a playset in one step. */
export function proposeQuickSwap(
  current: GreedyBuild,
  pool: readonly CardDef[],
  readings: Readings,
  focusSet: string | null,
  rng: RngState,
): ProposedSwap | null {
  const counts = copiesOf(current.deck);
  for (let attempt = 0; attempt < 200; attempt++) {
    const out = current.deck[rngInt(rng, current.deck.length)];
    const wanted = [1, 2, 4][rngInt(rng, 3)];
    const fromFocus = rngFloat(rng) < FOCUS_SHARE;
    const nearCost = rngFloat(rng) < NEAR_COST_SHARE;
    const offers = pool.filter((card) =>
      card.id !== out &&
      (counts.get(card.id) ?? 0) < 4 &&
      (focusSet === null || (card.set === focusSet) === fromFocus) &&
      cardCost(card.id) <= MAX_COST &&
      (!nearCost || Math.abs(cardCost(card.id) - cardCost(out)) <= 1));
    if (offers.length === 0) continue;
    const weights = offers.map((card) => Math.exp((readings[card.id] ?? 0) / READING_SCALE));
    let at = rngFloat(rng) * weights.reduce((sum, weight) => sum + weight, 0);
    const picked = offers.find((_, i) => (at -= weights[i]) < 0) ?? offers[offers.length - 1];
    let left = Math.min(wanted, counts.get(out)!, 4 - (counts.get(picked.id) ?? 0));
    const role = cardRoles(picked)[0] ?? 'threats';
    const assigned = current.assigned.map((entry) =>
      entry.cardId === out && left-- > 0 ? { cardId: picked.id, role } : { ...entry });
    return { build: { ...current, assigned, deck: assigned.map((entry) => entry.cardId) }, out, in: picked.id, role };
  }
  return null;
}

export interface PolishOptions {
  /** Swaps to try in all, and how many Medium tries before Hard is asked. */
  iterations: number;
  block: number;
  mediumSeeds: number;
  hardSeeds: number;
  seed: number;
  workers: number;
}

export interface PolishedDeck {
  name: string;
  before: string[];
  after: string[];
  /** Hard win rate against the field before and after, on the games that decided. */
  hardBefore: number;
  hardAfter: number;
  blocksKept: number;
  blocksUndone: number;
  swaps: number;
}

/**
 * Stage 2: improve one deck against everyone else. Medium searches because its
 * games cost two to five times less; Hard then compares the block's deck with the
 * last one it confirmed, on the same games, and a block Hard dislikes is
 * undone. Medium alone overrates cheap team pump, so the second step matters.
 */
export function polishDeck(
  field: QuickField,
  name: string,
  readings: Readings,
  options: PolishOptions,
  log: (line: string) => void = () => {},
  games: typeof measureGamesAgainstField = measureGamesAgainstField,
): PolishedDeck {
  const deck = deckNamed(field.decks, name);
  const opponents: FieldCompositionEntry[] = opponentsOf(field, name);
  const pool = spellsFor(deck.colors);
  const measure = (seed: number): MeasureOptions => ({
    field: 'personas', seeds: options.mediumSeeds, seed, personaId: name,
    landReserve: deck.landReserve, fieldComposition: opponents, workers: options.workers,
  });
  const play = (cards: readonly string[], seed: number, difficulty: GameDifficulty, from: number, to: number) =>
    games(cards, measure(seed), opponents, { difficulty, from, to });
  const hardScore = (cards: readonly string[]): number =>
    recordFromOutcomes(measure(options.seed + 1), opponents, play(cards, options.seed + 1, 'hard', 0, options.hardSeeds)).score;

  let kept: GreedyBuild = {
    deck: [...deck.cards],
    landReserve: [...deck.landReserve],
    assigned: deck.cards.map((cardId) => ({ cardId, role: cardRoles(CARD_DB[cardId])[0] ?? 'threats' })),
    selectedColors: [...deck.colors],
    quotaShortfalls: [],
  };
  const hardBefore = hardScore(kept.deck);
  let hardAfter = hardBefore;
  let blocksKept = 0;
  let blocksUndone = 0;
  let swaps = 0;
  log(`${name}: starts at ${(hardBefore * 100).toFixed(1)}% on Hard`);
  for (let block = 0; block * options.block < options.iterations; block++) {
    const climb: HillClimbOptions = {
      initial: kept,
      pool,
      // Only the climb's own proposer reads the template, and this one replaces it.
      template: personaTemplate('midrange'),
      iterations: Math.min(options.block, options.iterations - block * options.block),
      seed: options.seed + 2 + block,
      measure: () => { throw new Error('The polish measures per game'); },
      propose: (current, cards, _template, rng) => proposeQuickSwap(current, cards, readings, field.focusSet, rng),
      lever: {
        race: racePlan({ batch: Math.max(1, Math.round(options.mediumSeeds / 6)), alpha: 0.05 }, options.mediumSeeds),
        seeds: options.mediumSeeds,
        // The climb's "hard" slot is the brain it searches with: Medium here.
        games: (cards, request) => play(cards, options.seed, 'medium', request.from, request.to),
        record: (outcomes) => recordFromOutcomes(measure(options.seed), opponents, outcomes),
      },
    };
    const state = advanceHillClimb(createHillClimbState(climb), climb, climb.iterations);
    if (state.acceptedSwaps.length === 0) {
      log(`${name}: block ${block + 1} found nothing`);
      continue;
    }
    const score = hardScore(state.retained.deck);
    const better = score > hardAfter;
    log(`${name}: block ${block + 1}, ${state.acceptedSwaps.map((swap) => `${swap.out} > ${swap.in}`).join(', ')}; ` +
      `Hard ${(hardAfter * 100).toFixed(1)} to ${(score * 100).toFixed(1)}, ${better ? 'kept' : 'undone'}`);
    if (better) {
      kept = state.retained;
      hardAfter = score;
      blocksKept++;
      swaps += state.acceptedSwaps.length;
    } else blocksUndone++;
  }
  return { name, before: [...deck.cards], after: [...kept.deck].sort(), hardBefore, hardAfter, blocksKept, blocksUndone, swaps };
}
