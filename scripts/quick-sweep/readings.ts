import { Game } from '../../src/engine/Game';
import { CARD_DB } from '../../src/data/catalog';
import { createRngState, rngInt, type RngState } from '../../src/engine/rng';
import { cardIdOf, type CardDef, type Color } from '../../src/engine/types';
import type { MeasureGameJob } from '../personas/measure-worker';
import { buildLandReserve } from '../reserveMatrixDecks';
import { cardCost, spellsFor } from './field';

/**
 * Stage 1: a rough reading of every card in the pool, from games between
 * random two-color decks. It is what the polish stage uses to offer good cards
 * more often than bad ones, and it reaches cards no hand-built deck holds.
 *
 * Read it as a hint. Random decks undersell tribal cards, and the Medium AI
 * undersells card draw.
 */
const PAIRS: readonly (readonly [Color, Color])[] = [
  ['W', 'U'], ['W', 'B'], ['W', 'R'], ['W', 'G'], ['U', 'B'], ['U', 'R'], ['U', 'G'], ['B', 'R'], ['B', 'G'], ['R', 'G'],
];
/** Cards at mana value 1 or less, 2, 3, 4, 5, and 6 or more: 40 in all. */
const CURVE = [4, 10, 10, 7, 5, 4];
/** A card counts for a game when it is among the first this many of its shuffled deck. */
const SEEN = 18;
/** Random decks hold cards of the set being checked this many times as often. */
const FOCUS_WEIGHT = 3;
const RIDGE = 20;

type Bins = readonly (readonly string[])[];

export interface RandomDeck {
  pair: number;
  cards: string[];
  landReserve: string[];
}

export type RandomDealer = (game: number) => [RandomDeck, RandomDeck];

function binsFor(pair: readonly Color[], focusSet: string | null): Bins {
  const cards = spellsFor(pair);
  const weighted = (card: CardDef): string[] =>
    Array<string>(focusSet !== null && card.set === focusSet ? FOCUS_WEIGHT : 1).fill(card.id);
  return CURVE.map((_, bin) =>
    cards.filter((card) => Math.max(0, Math.min(CURVE.length, cardCost(card.id)) - 1) === bin).flatMap(weighted));
}

function randomDeck(pools: readonly Bins[], rng: RngState): RandomDeck {
  const pair = rngInt(rng, PAIRS.length);
  const copies = new Map<string, number>();
  const cards: string[] = [];
  for (const [bin, wanted] of CURVE.entries()) {
    const pool = pools[pair][bin];
    for (let held = 0; held < wanted;) {
      const id = pool[rngInt(rng, pool.length)];
      if ((copies.get(id) ?? 0) >= 2) continue;
      copies.set(id, (copies.get(id) ?? 0) + 1);
      cards.push(id);
      held++;
    }
  }
  return { pair, cards, landReserve: buildLandReserve(PAIRS[pair]) };
}

/** Game n is always the same two decks, so a shard's results are all that has to travel. */
export function randomDealer(focusSet: string | null, seed: number): RandomDealer {
  const pools = PAIRS.map((pair) => binsFor(pair, focusSet));
  return (game) => {
    const rng = createRngState(seed * 1_000_003 + game);
    return [randomDeck(pools, rng), randomDeck(pools, rng)];
  };
}

export const readingSeed = (seed: number, game: number): number => seed * 10_000_000 + game;

export function readingJob(dealer: RandomDealer, seed: number, game: number, resultIndex: number): MeasureGameJob {
  const [first, second] = dealer(game);
  return {
    resultIndex,
    matchupIndex: 0,
    gameIndex: game,
    gameSeed: readingSeed(seed, game),
    rowIsP0: true,
    rowDeck: first.cards,
    colDeck: second.cards,
    rowReserve: first.landReserve,
    colReserve: second.landReserve,
    difficulty: 'medium',
  };
}

/** The cards each seat had a real chance to draw: its opening hand and the next cards down. */
export function cardsInReach(decks: readonly [RandomDeck, RandomDeck], gameSeed: number): [string[], string[]] {
  const game = new Game({
    decks: [[...decks[0].cards], [...decks[1].cards]],
    landReserves: [[...decks[0].landReserve], [...decks[1].landReserve]],
    seed: gameSeed,
    db: CARD_DB,
    format: 'warchest',
  });
  const reach = (seat: 0 | 1): string[] => {
    const { hand, deck } = game.instanceState.players[seat];
    return [...hand, ...[...deck].reverse()].slice(0, SEEN).map(cardIdOf);
  };
  return [reach(0), reach(1)];
}

/** Solve A x = b for a symmetric positive definite A (Cholesky, in place). */
export function solvePositiveDefinite(a: Float64Array[], b: Float64Array): Float64Array {
  const n = b.length;
  for (let j = 0; j < n; j++) {
    const row = a[j];
    let diagonal = row[j];
    for (let k = 0; k < j; k++) diagonal -= row[k] * row[k];
    if (!(diagonal > 0)) throw new Error('The card readings have no unique solution');
    row[j] = Math.sqrt(diagonal);
    for (let i = j + 1; i < n; i++) {
      const below = a[i];
      let sum = below[j];
      for (let k = 0; k < j; k++) sum -= below[k] * row[k];
      below[j] = sum / row[j];
    }
  }
  const x = Float64Array.from(b);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < i; k++) x[i] -= a[i][k] * x[k];
    x[i] /= a[i][i];
  }
  for (let i = n - 1; i >= 0; i--) {
    for (let k = i + 1; k < n; k++) x[i] -= a[k][i] * x[k];
    x[i] /= a[i][i];
  }
  return x;
}

export interface ReadingGame {
  /** 1 when the first seat won, 0 when it lost, 0.5 for a draw. */
  result: number;
  pairs: readonly [number, number];
  seen: readonly [readonly string[], readonly string[]];
}

/**
 * Win-rate points each card adds when it is in reach, over the average card,
 * with the color pairs and the first seat accounted for (ridge regression).
 */
export function cardReadings(games: Iterable<ReadingGame>, cardIds: readonly string[]): Record<string, number> {
  const index = new Map(cardIds.map((id, i) => [id, i]));
  const seat = cardIds.length + PAIRS.length;
  const size = seat + 1;
  const a = Array.from({ length: size }, () => new Float64Array(size));
  const b = new Float64Array(size);
  for (const { result, pairs, seen } of games) {
    const row = new Map<number, number>([[seat, 1]]);
    const add = (column: number, sign: number): void => { row.set(column, (row.get(column) ?? 0) + sign); };
    for (const [side, sign] of [[0, 1], [1, -1]] as const) {
      add(cardIds.length + pairs[side], sign);
      for (const id of seen[side]) {
        const column = index.get(id);
        if (column === undefined) throw new Error(`A card outside the pool was dealt: ${id}`);
        add(column, sign);
      }
    }
    for (const [i, x] of row) {
      b[i] += x * (result - 0.5);
      for (const [j, y] of row) a[i][j] += x * y;
    }
  }
  for (let i = 0; i < size; i++) a[i][i] += i < cardIds.length ? RIDGE : 1;
  const x = solvePositiveDefinite(a, b);
  const points = cardIds.map((_, i) => x[i] * 100);
  const mean = points.reduce((sum, value) => sum + value, 0) / points.length;
  return Object.fromEntries(cardIds.map((id, i) => [id, Math.round((points[i] - mean) * 10) / 10]));
}
