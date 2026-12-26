/**
 * The quick sweep (docs/metagame-sweep.md). Every stage reads and writes one
 * directory, so the hosted workflow can run the stages as separate jobs and a
 * local run can do them all in a row.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { resolveMeasureWorkers } from '../personas/craft';
import { runParallelGames } from '../personas/measure-worker';
import { checkCard, keyCards, roundRobin, standings, type CardCheck, type PairResult } from './check';
import { deckNamed, readField, spellsFor, type FieldFile, type QuickField } from './field';
import { polishDeck, type PolishedDeck, type Readings } from './polish';
import { cardReadings, cardsInReach, randomDealer, readingJob, readingSeed, type ReadingGame } from './readings';
import { buildReport, renderReport } from './report';

const HELP = `Quick sweep: is any deck or card too strong?

npx tsx scripts/quick-sweep/run.ts <stage> --dir <directory> [options]

Stages, in order (all runs every one of them on this machine):
  read     play random decks on Medium          --shard, --shards, --games (per shard, 10000)
  rate     turn those games into card readings
  polish   improve one deck                     --deck, --iterations (120), --medium-seeds (60), --hard-seeds (30)
  rr       play every deck against every other  --shard, --shards, --seeds (40 a pair)
  cards    check what one deck leans on         --deck, --seeds (60 a matchup), --card (only this one, nothing saved)
  report   write report.md and report.json      --title
Lists for the workflow, as JSON:
  decks    the decks to polish
  top      the best decks of the round robin    --count (5)
Common: --decks <file> (scripts/quick-sweep/decks.json), --seed (24001), --workers`;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    dir: { type: 'string' }, decks: { type: 'string', default: 'scripts/quick-sweep/decks.json' }, deck: { type: 'string' }, card: { type: 'string' },
    shard: { type: 'string', default: '0' }, shards: { type: 'string', default: '1' }, games: { type: 'string', default: '10000' },
    iterations: { type: 'string', default: '120' }, 'medium-seeds': { type: 'string', default: '60' }, 'hard-seeds': { type: 'string', default: '30' },
    seeds: { type: 'string' }, seed: { type: 'string', default: '24001' }, workers: { type: 'string' }, count: { type: 'string', default: '5' },
    title: { type: 'string', default: 'Quick sweep' }, help: { type: 'boolean', default: false },
  },
});

function whole(name: string, value: string): number {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 0) throw new Error(`--${name} must be a whole number (got ${value})`);
  return number;
}

const stage = positionals[0];
if (values.help || !stage) {
  console.log(HELP);
  process.exit(values.help ? 0 : 1);
}

const seed = whole('seed', values.seed);
const shard = whole('shard', values.shard);
const shards = whole('shards', values.shards);
const workers = resolveMeasureWorkers(values.workers === undefined ? undefined : whole('workers', values.workers));
const start: QuickField = readField(JSON.parse(readFileSync(resolve(values.decks), 'utf8')) as FieldFile);

const directory = (): string => {
  if (!values.dir) throw new Error('--dir is required');
  mkdirSync(values.dir, { recursive: true });
  return values.dir;
};
const save = (name: string, value: unknown): void => writeFileSync(join(directory(), name), `${JSON.stringify(value)}\n`);
const load = <T>(prefix: string): T[] => readdirSync(directory())
  .filter((name) => name.startsWith(prefix) && name.endsWith('.json'))
  .sort()
  .map((name) => JSON.parse(readFileSync(join(directory(), name), 'utf8')) as T);
const loadReadings = (): Readings => {
  const path = join(directory(), 'readings.json');
  if (!existsSync(path)) throw new Error(`No readings.json in ${values.dir}; run the rate stage first`);
  return JSON.parse(readFileSync(path, 'utf8')) as Readings;
};
/** The field with every polished deck in place of the one it grew from. */
const polishedField = (): QuickField => {
  const polished = new Map(load<PolishedDeck>('deck-').map((deck) => [deck.name, deck.after]));
  return { ...start, decks: start.decks.map((deck) => ({ ...deck, cards: polished.get(deck.name) ?? deck.cards })) };
};
const topDecks = (count: number): string[] => {
  const improvable = new Set(start.decks.map((deck) => deck.name));
  return standings(load<PairResult[]>('rr-').flat()).map(({ name }) => name).filter((name) => improvable.has(name)).slice(0, count);
};

interface ReadShard { first: number; results: string }

const stages = {
  read(): void {
    const games = whole('games', values.games);
    const first = shard * games;
    const dealer = randomDealer(start.focusSet, seed);
    const codes = runParallelGames(Array.from({ length: games }, (_, i) => readingJob(dealer, seed, first + i, i)), workers);
    save(`read-${shard}.json`, { first, results: codes.join('') } satisfies ReadShard);
  },
  rate(): void {
    const dealer = randomDealer(start.focusSet, seed);
    const played = load<ReadShard>('read-');
    if (played.length === 0) throw new Error(`No random-deck games in ${values.dir}; run the read stage first`);
    function* games(): Generator<ReadingGame> {
      for (const { first, results } of played) {
        for (let i = 0; i < results.length; i++) {
          const decks = dealer(first + i);
          yield {
            result: results[i] === '2' ? 0.5 : results[i] === '0' ? 1 : 0,
            pairs: [decks[0].pair, decks[1].pair],
            seen: cardsInReach(decks, readingSeed(seed, first + i)),
          };
        }
      }
    }
    save('readings.json', cardReadings(games(), spellsFor(['W', 'U', 'B', 'R', 'G']).map((card) => card.id)));
  },
  polish(names: readonly string[] = [values.deck ?? '']): void {
    const readings = loadReadings();
    for (const name of names) {
      save(`deck-${name}.json`, polishDeck(start, name, readings, {
        iterations: whole('iterations', values.iterations), block: 15,
        mediumSeeds: whole('medium-seeds', values['medium-seeds']), hardSeeds: whole('hard-seeds', values['hard-seeds']),
        seed, workers,
      }, console.log));
    }
  },
  rr(): void {
    const field = polishedField();
    save(`rr-${shard}.json`, roundRobin([...field.decks, ...field.controls], {
      seeds: whole('seeds', values.seeds ?? '40'), seed: seed + 1, shard, shards, workers,
    }));
  },
  cards(names: readonly string[] = [values.deck ?? '']): void {
    const field = polishedField();
    const readings = loadReadings();
    const seeds = whole('seeds', values.seeds ?? '60');
    for (const name of names) {
      const checks: CardCheck[] = [];
      for (const card of values.card ? [values.card] : keyCards(deckNamed(field.decks, name))) {
        const check = checkCard(field, name, card, readings, {
          alternatives: 10, quickSeeds: Math.ceil(seeds / 4), fullSeeds: seeds, seed: seed + 2, workers,
        });
        checks.push(check);
        console.log(`${name}: ${card} is worth ${((check.asIs - check.replaced) * 100).toFixed(1)} points over ${check.replacement}`);
      }
      if (!values.card) save(`cards-${name}.json`, checks);
    }
  },
  report(): void {
    const report = buildReport(polishedField(), load<PolishedDeck>('deck-'), load<PairResult[]>('rr-').flat(), load<CardCheck[]>('cards-').flat(), loadReadings());
    writeFileSync(join(directory(), 'report.json'), `${JSON.stringify(report, null, 1)}\n`);
    const text = renderReport(report, values.title);
    writeFileSync(join(directory(), 'report.md'), text);
    console.log(text);
  },
  decks: (): void => console.log(JSON.stringify(start.decks.map((deck) => deck.name))),
  top: (): void => console.log(JSON.stringify(topDecks(whole('count', values.count)))),
  all(): void {
    stages.read();
    stages.rate();
    stages.polish(start.decks.map((deck) => deck.name));
    stages.rr();
    stages.cards(topDecks(whole('count', values.count)));
    stages.report();
  },
};

if (!Object.hasOwn(stages, stage)) throw new Error(`Unknown stage: ${stage}\n\n${HELP}`);
stages[stage as keyof typeof stages]();
