/**
 * How good are the decks Suggest a deck builds? Builds one for every style
 * from seeded collections (a starter and 6 packs; a starter, a theme deck and
 * 50 packs; the full catalog) and plays each against every shipped starter and
 * theme deck, with the collection's own starter as the yardstick. Lab only:
 * the game never plays test games (docs/plan-suggested-decks.md).
 *
 *   npx tsx scripts/deck-tutor-lab.ts [--collections 5] [--games 1] [--brain medium|hard] [--workers 4] [--types 3]
 *
 * `--types n` measures the creature types instead: up to n types on offer for
 * each Aggro and Balanced deck, against the same deck without one.
 */
import { CARD_DB } from '../src/data/catalog';
import { isLiveCollectible } from '../src/data/liveness';
import { STARTER_DECKS, THEME_DECKS } from '../src/data/starterDecks';
import { createRngState } from '../src/engine/rng';
import { addCards } from '../src/meta/Collection';
import { creatureTypeChoices, DECK_STYLES, suggestDeck } from '../src/meta/deckTutor/suggest';
import { openPacks } from '../src/meta/PackOpener';
import { freshSave } from '../src/meta/SaveManager';
import { runParallelGames, type MeasureGameJob } from './personas/measure-worker';

type Stage = 'early' | 'mid' | 'full';
const argv = process.argv.slice(2);
const option = (name: string, fallback: string): string => {
  const at = argv.indexOf(`--${name}`);
  return at >= 0 ? argv[at + 1] : fallback;
};
const collections = Number(option('collections', '5'));
const games = Number(option('games', '1'));
const workers = Number(option('workers', '4'));
const types = Number(option('types', '0'));
const brain = option('brain', 'medium') === 'hard' ? 'hard' : 'medium';

function collection(stage: Stage, seed: number): Record<string, number> {
  const save = freshSave(0);
  save.collection = {};
  save.collectionVariants = {};
  if (stage === 'full') {
    for (const card of Object.values(CARD_DB)) if (isLiveCollectible(card)) save.collection[card.id] = 4;
    return save.collection;
  }
  addCards(save, CARD_DB, STARTER_DECKS[seed % STARTER_DECKS.length].reserveCards!);
  if (stage === 'mid') addCards(save, CARD_DB, THEME_DECKS[seed % THEME_DECKS.length].reserveCards!);
  openPacks(save, CARD_DB, createRngState(seed), stage === 'mid' ? 50 : 6);
  return save.collection;
}

interface Row { group: string; style: string; deck: readonly string[]; reserve: readonly string[] }
const rows: Row[] = [];
for (let seed = 1; seed <= collections; seed++) {
  const starter = STARTER_DECKS[seed % STARTER_DECKS.length];
  rows.push({ group: 'starter', style: 'as shipped', deck: starter.reserveCards!, reserve: starter.landReserve! });
}
let ms = 0;
let builds = 0;
for (const stage of ['early', 'mid', 'full'] as const) {
  for (let seed = 1; seed <= (stage === 'full' ? 1 : collections); seed++) {
    const owned = collection(stage, seed);
    for (const style of types > 0 ? DECK_STYLES.filter(({ id }) => id === 'fast' || id === 'balanced') : DECK_STYLES) {
      const from = performance.now();
      const result = suggestDeck(CARD_DB, (id) => owned[id] ?? 0, { format: 'warchest', style: style.id, colors: [], darlingId: null, creatureType: null, attempt: 0 });
      ms += performance.now() - from;
      builds++;
      if (!result.ok) throw new Error(`${stage} ${seed} ${style.id}: no deck (${result.reason})`);
      const offered = creatureTypeChoices(CARD_DB, (id) => owned[id] ?? 0, { format: 'warchest', darlingId: null, colors: result.deck.colors }).slice(0, types);
      if (types > 0 && offered.length === 0) continue;
      rows.push({ group: stage, style: style.id, deck: result.deck.cards, reserve: result.deck.landReserve });
      for (const { creatureType } of offered) {
        const built = suggestDeck(CARD_DB, (id) => owned[id] ?? 0, { format: 'warchest', style: style.id, colors: result.deck.colors, darlingId: null, creatureType, attempt: 0 });
        if (built.ok) rows.push({ group: `${stage} type`, style: `${style.id} type`, deck: built.deck.cards, reserve: built.deck.landReserve });
      }
    }
  }
}
const field = [...STARTER_DECKS, ...THEME_DECKS];
const played = rows.flatMap((row, at) => field.flatMap((foe, matchupIndex) => Array.from({ length: games }, (_, gameIndex) => ({
  at,
  job: {
    matchupIndex, gameIndex, gameSeed: (90_000 + matchupIndex) * 100_000 + gameIndex, rowIsP0: (gameIndex + matchupIndex) % 2 === 0,
    rowDeck: row.deck, rowReserve: row.reserve, colDeck: foe.reserveCards!, colReserve: foe.landReserve!, difficulty: brain,
  } satisfies Omit<MeasureGameJob, 'resultIndex'>,
}))));
const codes = runParallelGames(played.map(({ job }, resultIndex) => ({ ...job, resultIndex })), workers);
const tally = new Map<string, { won: number; of: number }>();
played.forEach(({ at, job }, i) => {
  const won = codes[i] === 2 ? 0.5 : (codes[i] === 0) === job.rowIsP0 ? 1 : 0;
  const { group, style } = rows[at];
  for (const key of new Set([group, `  ${style}`])) {
    const sum = tally.get(key) ?? { won: 0, of: 0 };
    tally.set(key, { won: sum.won + won, of: sum.of + 1 });
  }
});
for (const [key, { won, of }] of tally) console.log(`${key.padEnd(14)} ${((100 * won) / of).toFixed(1).padStart(5)}%  ${of} games`);
console.log(`${played.length} ${brain} games; a suggestion took ${(ms / builds).toFixed(1)} ms on average`);
