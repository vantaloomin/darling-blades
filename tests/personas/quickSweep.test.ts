import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CARD_DB } from '../../src/data/catalog';
import { createRngState } from '../../src/engine/rng';
import { assertCraftedDeckLegal, type GameSliceRequest, type GreedyBuild } from '../../scripts/personas/craft';
import { buildLandReserve } from '../../scripts/reserveMatrixDecks';
import { replacementsFor, roundRobin, standings } from '../../scripts/quick-sweep/check';
import { cardCost, copiesOf, opponentsOf, readField, spellsFor, type FieldFile, type QuickDeck, type QuickField } from '../../scripts/quick-sweep/field';
import { polishDeck, proposeQuickSwap } from '../../scripts/quick-sweep/polish';
import { cardReadings, cardsInReach, randomDealer, solvePositiveDefinite, type ReadingGame } from '../../scripts/quick-sweep/readings';
import { buildReport, renderReport } from '../../scripts/quick-sweep/report';

const file = JSON.parse(readFileSync('scripts/quick-sweep/decks.json', 'utf8')) as FieldFile;
const field = readField(file);

const buildOf = (cards: readonly string[], landReserve: readonly string[]): GreedyBuild => ({
  deck: [...cards], landReserve: [...landReserve], selectedColors: ['U', 'R'], quotaShortfalls: [],
  assigned: cards.map((cardId) => ({ cardId, role: 'threats' })),
});

describe('quick sweep field', () => {
  it('loads the checked-in decks and never sits a deck across from itself', () => {
    const [deck] = field.decks;
    const opponents = opponentsOf(field, deck.name);
    expect(opponents).toHaveLength(field.decks.length + field.controls.length - 1);
    expect(opponents.map((opponent) => opponent.id)).not.toContain(deck.name);
  });

  it('refuses a deck outside its colors, a fifth copy and a repeated name', () => {
    const [deck, other] = file.decks;
    const withDeck = (changed: Partial<FieldFile['decks'][number]>): FieldFile => ({ ...file, decks: [{ ...deck, ...changed }, other] });
    expect(() => readField(withDeck({ colors: ['G'] }))).toThrow(/outside G/);
    const [first, second] = Object.keys(deck.cards);
    expect(() => readField(withDeck({ cards: { ...deck.cards, [first]: 5, [second]: deck.cards[first] + deck.cards[second] - 5 } }))).toThrow(deck.name);
    expect(() => readField(withDeck({ name: other.name }))).toThrow(/Two decks/);
  });
});

describe('quick sweep card readings', () => {
  it('deals legal decks, the same ones every time, and reads the cards nearest the top', () => {
    const deal = randomDealer('pearls-and-plunder', 7);
    const decks = deal(12);
    expect(randomDealer('pearls-and-plunder', 7)(12)).toEqual(decks);
    for (const deck of decks) assertCraftedDeckLegal(deck.cards, deck.landReserve);
    const reach = cardsInReach(decks, 99);
    for (const [seat, seen] of reach.entries()) {
      expect(seen).toHaveLength(18);
      const held = copiesOf(decks[seat].cards);
      for (const [id, count] of copiesOf(seen)) expect(count).toBeLessThanOrEqual(held.get(id) ?? 0);
    }
  });

  it('solves a small system', () => {
    const x = solvePositiveDefinite([Float64Array.of(4, 2), Float64Array.of(2, 3)], Float64Array.of(10, 9));
    expect([...x].map((value) => Math.round(value * 1e9) / 1e9)).toEqual([1.5, 2]);
  });

  it('finds the card that wins games, whichever seat holds it', () => {
    const ids = ['good', 'plain', 'bad'];
    const games: ReadingGame[] = Array.from({ length: 600 }, (_, i) => {
      const seen: [string[], string[]] = i % 2 === 0 ? [['good', 'plain'], ['bad', 'plain']] : [['bad', 'plain'], ['good', 'plain']];
      const goodWins = i % 10 < 8;
      return { result: (i % 2 === 0) === goodWins ? 1 : 0, pairs: [i % 3, (i + 1) % 3], seen };
    });
    const readings = cardReadings(games, ids);
    expect(readings.good).toBeGreaterThan(5);
    expect(readings.bad).toBeLessThan(-5);
    expect(Math.abs(readings.plain)).toBeLessThan(1);
  });
});

describe('quick sweep polish', () => {
  const small: QuickField = { ...field, decks: field.decks.slice(0, 2), controls: [] };
  const [deck] = small.decks;

  it('offers legal swaps that can move a whole playset, and leans to high readings', () => {
    const pool = spellsFor(deck.colors);
    const rng = createRngState(3);
    const favourite = pool.find((card) => card.set === field.focusSet && !deck.cards.includes(card.id) && cardCost(card.id) === 2)!;
    const start = buildOf(deck.cards, deck.landReserve);
    let largest = 0;
    let offered = 0;
    for (let i = 0; i < 400; i++) {
      const swap = proposeQuickSwap(start, pool, { [favourite.id]: 40 }, field.focusSet, rng)!;
      assertCraftedDeckLegal(swap.build.deck, swap.build.landReserve);
      expect(CARD_DB[swap.in].colors.every((color) => deck.colors.includes(color))).toBe(true);
      const moved = copiesOf(swap.build.deck).get(swap.in)! - (copiesOf(deck.cards).get(swap.in) ?? 0);
      expect(moved).toBeGreaterThan(0);
      largest = Math.max(largest, moved);
      if (swap.in === favourite.id) offered++;
    }
    expect(largest).toBe(4);
    expect(offered).toBeGreaterThan(100);
  });

  /** Medium always likes a changed deck; Hard says what the test wants. */
  const fakeGames = (hardLikesChanges: boolean) =>
    (cards: readonly string[], _options: unknown, opponents: readonly unknown[], request: GameSliceRequest): string[] => {
      const changed = [...cards].sort().join() !== [...deck.cards].sort().join();
      const wins = request.difficulty === 'medium' ? changed : changed === hardLikesChanges;
      return opponents.map(() => (wins ? 'W' : 'L').repeat(request.to - request.from));
    };
  const options = { iterations: 8, block: 4, mediumSeeds: 6, hardSeeds: 2, seed: 5, workers: 1 };

  it('keeps a block only when Hard agrees with Medium', () => {
    const undone = polishDeck(small, deck.name, {}, options, undefined, fakeGames(false));
    expect(undone.blocksUndone).toBe(2);
    expect(undone.after).toEqual([...deck.cards].sort());
    const kept = polishDeck(small, deck.name, {}, options, undefined, fakeGames(true));
    expect(kept.blocksKept).toBe(1);
    expect(kept.after).not.toEqual([...deck.cards].sort());
    expect([kept.hardBefore, kept.hardAfter]).toEqual([0, 1]);
  });
});

describe('quick sweep checks', () => {
  it('plays the same round robin whole or in shards', () => {
    const decks = field.decks.slice(0, 3);
    const run = (shard: number, shards: number) => roundRobin(decks, { seeds: 2, seed: 9, shard, shards, workers: 1 });
    const whole = run(0, 1);
    expect(whole).toHaveLength(3);
    const byPair = (a: { a: string; b: string }, b: { a: string; b: string }) => `${a.a}${a.b}`.localeCompare(`${b.a}${b.b}`);
    expect([...run(0, 2), ...run(1, 2)].sort(byPair)).toEqual([...whole].sort(byPair));
  }, 60_000);

  it('ranks decks by their average and names the worst matchup', () => {
    const table = standings([
      { a: 'x', b: 'y', wins: 9, games: 10 }, { a: 'x', b: 'z', wins: 4, games: 10 }, { a: 'y', b: 'z', wins: 8, games: 10 },
    ]);
    expect(table.map(({ name, beats }) => [name, beats])).toEqual([['x', 1], ['y', 1], ['z', 1]]);
    expect(table.map(({ score }) => Math.round(score * 100))).toEqual([65, 45, 40]);
    expect(table[0].worst).toEqual({ name: 'z', rate: 0.4 });
  });

  it('compares a card that kills with others that kill, even when creatures read better', () => {
    const pool = spellsFor(['U', 'B']);
    // A spell that destroys, and a creature whose arrival makes the opponent sacrifice one.
    const checked = ['cs2-purge-of-jin', 'pp-jeanne-de-clisson'];
    const filler = pool.filter((card) => card.types.includes('creature') && cardCost(card.id) <= 2).slice(0, 8).map((card) => card.id);
    const deck: QuickDeck = {
      name: 'fixture', colors: ['U', 'B'], landReserve: buildLandReserve(['U', 'B']),
      cards: [...checked, ...filler].flatMap((id) => [id, id, id, id]),
    };
    const kills = ['cs2-sentence-of-death', 'sd-the-weight-owed-in-full', 'yn-alleyway-sever'];
    const readings = Object.fromEntries(pool.map((card) => [card.id, kills.includes(card.id) ? 5 : card.types.includes('creature') ? 10 : 0]));
    for (const card of checked) {
      const picked = replacementsFor(deck, card, pool, readings, 20);
      expect(picked).toHaveLength(20);
      expect(picked).toEqual(expect.arrayContaining(kills));
      expect(CARD_DB[picked[19]].types).toContain('creature');
      for (const id of picked) assertCraftedDeckLegal(deck.cards.map((entry) => (entry === card ? id : entry)), deck.landReserve);
    }
  });

  it('flags a runaway deck and the card that carries it, and nothing in a level field', () => {
    const [a, b, c] = field.decks.map((deck) => deck.name);
    const card = field.decks[0].cards[0];
    const check = { deck: a, card, copies: 4, asIs: 0.75, replaced: 0.6, replacement: field.decks[1].cards[0] };
    const runaway = buildReport(field, [], [
      { a, b, wins: 8, games: 10 }, { a, b: c, wins: 7, games: 10 }, { a: b, b: c, wins: 5, games: 10 },
    ], [check], { [card]: 9 });
    expect([runaway.flaggedDecks, runaway.flaggedCards]).toEqual([[a], [card]]);
    expect(renderReport(runaway, 'Test')).toContain(`**Decks to look at:** ${a} (`);
    const level = buildReport(field, [], [
      { a, b, wins: 6, games: 10 }, { a, b: c, wins: 4, games: 10 }, { a: b, b: c, wins: 6, games: 10 },
    ], [{ ...check, replaced: 0.74 }], {});
    expect([level.flaggedDecks, level.flaggedCards]).toEqual([[], []]);
  });
});
