import { CARD_DB } from '../../src/data/catalog';
import type { CardDef } from '../../src/engine/types';
import { measureGamesAgainstField, recordFromOutcomes, type MeasureOptions } from '../personas/craft';
import { runParallelGames, type MeasureGameJob } from '../personas/measure-worker';
import { cardEffectOps, cardRoles } from '../personas/score';
import { cardCost, copiesOf, deckNamed, opponentsOf, spellsFor, type QuickDeck, type QuickField } from './field';
import type { Readings } from './polish';

export interface PairResult {
  a: string;
  b: string;
  /** Games `a` won; a draw is half a win. */
  wins: number;
  games: number;
}

/** Stage 3: every deck against every other, Hard on both seats. A shard plays every `shards`th pair. */
export function roundRobin(
  decks: readonly QuickDeck[],
  options: { seeds: number; seed: number; shard: number; shards: number; workers: number },
): PairResult[] {
  const pairs = decks
    .flatMap((a, i) => decks.slice(i + 1).map((b) => [a, b] as const))
    .map(([a, b], index) => ({ a, b, index }))
    .filter(({ index }) => index % options.shards === options.shard);
  const jobs: MeasureGameJob[] = pairs.flatMap(({ a, b, index }, matchupIndex) =>
    Array.from({ length: options.seeds }, (_, gameIndex) => ({
      resultIndex: matchupIndex * options.seeds + gameIndex,
      matchupIndex,
      gameIndex,
      gameSeed: options.seed * 1_000_000 + index * 1_000 + gameIndex,
      rowIsP0: gameIndex % 2 === 0,
      rowDeck: a.cards,
      colDeck: b.cards,
      rowReserve: a.landReserve,
      colReserve: b.landReserve,
      difficulty: 'hard',
    })));
  const codes = runParallelGames(jobs, options.workers);
  return pairs.map(({ a, b }, matchupIndex) => ({
    a: a.name,
    b: b.name,
    games: options.seeds,
    wins: jobs
      .filter((job) => job.matchupIndex === matchupIndex)
      .reduce((sum, job) => sum + (codes[job.resultIndex] === 2 ? 0.5 : (codes[job.resultIndex] === 0) === job.rowIsP0 ? 1 : 0), 0),
  }));
}

export interface Standing {
  name: string;
  /** Average win rate over every other deck. */
  score: number;
  beats: number;
  worst: { name: string; rate: number };
}

export function standings(results: readonly PairResult[]): Standing[] {
  const rates = new Map<string, { name: string; rate: number }[]>();
  const add = (name: string, against: string, rate: number): void => {
    rates.set(name, [...(rates.get(name) ?? []), { name: against, rate }]);
  };
  for (const { a, b, wins, games } of results) {
    add(a, b, wins / games);
    add(b, a, 1 - wins / games);
  }
  return [...rates]
    .map(([name, against]) => ({
      name,
      score: against.reduce((sum, { rate }) => sum + rate, 0) / against.length,
      beats: against.filter(({ rate }) => rate > 0.5).length,
      worst: against.reduce((low, next) => (next.rate < low.rate ? next : low)),
    }))
    .sort((x, y) => y.score - x.score || x.name.localeCompare(y.name));
}

/** The cards a top deck leans on: three or more copies. */
export function keyCards(deck: QuickDeck): string[] {
  return [...copiesOf(deck.cards)].filter(([, count]) => count >= 3).map(([id]) => id).sort();
}

/** What a card is in a deck for. Anything that takes a creature off the table for good is one job, whatever its type. */
function jobOf(card: CardDef): string | undefined {
  const kills = cardEffectOps(card).some((effect) =>
    effect.op === 'destroy' || effect.op === 'sever' || effect.op === 'massDestroy' ||
    (effect.op === 'damage' && effect.to === 'target') || (effect.op === 'sacrifice' && effect.who === 'opponent'));
  return kills ? 'kill' : cardRoles(card)[0];
}

/**
 * Cards that could take every copy of `cardId`'s place, near its cost: half of
 * them the best readings that do the same job, the rest the best readings of
 * any kind. Without the first half a removal spell is only ever compared with
 * creatures, and looks far better than it is.
 */
export function replacementsFor(deck: QuickDeck, cardId: string, pool: readonly CardDef[], readings: Readings, limit: number): string[] {
  const counts = copiesOf(deck.cards);
  const copies = counts.get(cardId) ?? 0;
  const job = jobOf(CARD_DB[cardId]);
  const ranked = pool
    .filter((card) => card.id !== cardId && (counts.get(card.id) ?? 0) + copies <= 4 && Math.abs(cardCost(card.id) - cardCost(cardId)) <= 1)
    .sort((x, y) => (readings[y.id] ?? 0) - (readings[x.id] ?? 0) || x.id.localeCompare(y.id));
  const sameJob = ranked.filter((card) => jobOf(card) === job).slice(0, Math.ceil(limit / 2));
  return [...sameJob, ...ranked.filter((card) => !sameJob.includes(card))].slice(0, limit).map((card) => card.id);
}

export interface CardCheck {
  deck: string;
  card: string;
  copies: number;
  /** The deck's Hard win rate as it is, and with the best replacement found. */
  asIs: number;
  replaced: number;
  replacement: string;
}

/**
 * Stage 4: how much of a deck's strength one card carries. Every copy gives
 * way to likely alternatives on a few games; the best three of those
 * and the untouched deck then play fresh games, so the winner of the first
 * round is not also graded on it.
 */
export function checkCard(
  field: QuickField,
  deckName: string,
  cardId: string,
  readings: Readings,
  options: { alternatives: number; quickSeeds: number; fullSeeds: number; seed: number; workers: number },
): CardCheck {
  const deck = deckNamed(field.decks, deckName);
  const opponents = opponentsOf(field, deckName);
  const score = (cards: readonly string[], seed: number, seeds: number): number => {
    const measure: MeasureOptions = {
      field: 'personas', seeds, seed, personaId: deckName,
      landReserve: deck.landReserve, fieldComposition: opponents, workers: options.workers,
    };
    return recordFromOutcomes(measure, opponents,
      measureGamesAgainstField(cards, measure, opponents, { difficulty: 'hard', from: 0, to: seeds })).score;
  };
  const swapped = (alternative: string): string[] => deck.cards.map((id) => (id === cardId ? alternative : id));
  const best = (candidates: readonly string[], seed: number, seeds: number): { id: string; score: number }[] =>
    candidates.map((id) => ({ id, score: score(swapped(id), seed, seeds) })).sort((x, y) => y.score - x.score);

  const alternatives = replacementsFor(deck, cardId, spellsFor(deck.colors), readings, options.alternatives);
  if (alternatives.length === 0) throw new Error(`Nothing can replace ${cardId} in ${deckName}`);
  const finalists = best(alternatives, options.seed, options.quickSeeds).slice(0, 3).map(({ id }) => id);
  const asIs = score(deck.cards, options.seed + 1, options.fullSeeds);
  const [replacement] = best(finalists, options.seed + 1, options.fullSeeds);
  return { deck: deckName, card: cardId, copies: copiesOf(deck.cards).get(cardId)!, asIs, replaced: replacement.score, replacement: replacement.id };
}
