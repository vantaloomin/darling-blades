// Temporary: the quick sweep's pilot on Pearls and Plunder. Never merged.
//   pilot.ts polish <shell> <old|pp> <out dir>
//   pilot.ts rr <shard> <shards> <decks dir>
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { CARD_DB } from '../../../src/data/catalog';
import { createRngState, rngInt } from '../../../src/engine/rng';
import { buildLandReserve } from '../../reserveMatrixDecks';
import * as C0 from '../craft';
import * as L0 from '../lever';
import { runParallelGames } from '../measure-worker';
import { cardRoles } from '../score';
import { personaTemplate } from '../templates';
import { judge } from './climb';
const C: any = C0, L: any = L0;
const read = (f: string): any => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
const pass = process.env.PASS ?? '';
const shells = read(`./shells${pass}.json`), ratings = read('./ratings.json'), prefabs = read(`./prefabs${pass}.json`);
const list = (d: Record<string, number>) => Object.entries(d).flatMap(([id, n]) => Array<string>(n).fill(id));
const reserveOf = (s: string): string[] => shells[s].reserve ?? buildLandReserve(shells[s].colors);
const mv = (id: string): number => C.manaValue ? C.manaValue(CARD_DB[id].cost) : (() => { const c: any = CARD_DB[id].cost; return c.generic + Object.values(c.pips).reduce((a: any, b: any) => a + b, 0) + (c.x ? 2 : 0); })();
const field = (without?: string): any[] => [...prefabs, ...Object.keys(shells).filter((s) => s !== without).map((s) => ({ kind: 'persona', id: `persona-${s}`, name: s, personaId: s, deck: list(shells[s].old), landReserve: reserveOf(s) }))];
/** A number in [0, 1); the engine's rngNext returns a 32-bit integer. */
const unit = (rng: any): number => rngInt(rng, 1_000_000) / 1_000_000;
const [, , stage, a, b, dir] = process.argv;
if (stage === 'polish') {
  const shell = a, start = b, t0 = Date.now(), colors: string[] = shells[shell].colors, reserve = reserveOf(shell), F = field(shell);
  const template = personaTemplate('midrange'), pool = C.cardsForPool('dev');
  const legal = pool.filter((c: any) => !c.types.includes('land') && !c.token && c.cost && c.colors.every((x: string) => colors.includes(x)) && mv(c.id) <= 8);
  const weight = (c: any) => Math.exp((ratings[c.id] ?? 0) / 6);
  const pick = (cards: any[], rng: any): any => { const w = cards.map(weight); let at = unit(rng) * w.reduce((x, y) => x + y, 0); for (let i = 0; i < cards.length; i++) { at -= w[i]; if (at <= 0) return cards[i]; } return cards[cards.length - 1]; };
  // One card for another, one copy or several at once, in place.
  const propose = (current: any, _p: any, _t: any, rng: any): any => {
    for (let tries = 0; tries < 200; tries++) {
      const deck: string[] = current.deck, count = (id: string) => deck.filter((x) => x === id).length;
      const out = deck[rngInt(rng, deck.length)], want = [1, 2, 4][rngInt(rng, 3)], pearls = start !== 'control' && unit(rng) < 0.6, near = unit(rng) < 0.8;
      const cards = legal.filter((c: any) => c.id !== out && count(c.id) < 4 && (c.set === 'pearls-and-plunder') === pearls && (!near || Math.abs(mv(c.id) - mv(out)) <= 1));
      if (!cards.length) continue;
      const card = pick(cards, rng); let left = Math.min(want, count(out), 4 - count(card.id));
      const assigned = current.assigned.map((e: any) => e.cardId === out && left-- > 0 ? { cardId: card.id, role: e.role } : { ...e });
      return { build: { ...current, assigned, deck: assigned.map((e: any) => e.cardId) }, out, in: card.id, role: cardRoles(card)[0] ?? 'threats' };
    }
    return null;
  };
  const deck = list(shells[shell][start === 'control' ? 'old' : start]), g = C.buildGreedyDeck(template, pool, 13003);
  const initial = { ...g, deck, landReserve: reserve, selectedColors: colors, assigned: deck.map((cardId) => ({ cardId, role: 'threats' })), quotaShortfalls: [] };
  const seeds = Number(process.env.SEEDS ?? 60), iterations = Number(process.env.ITERATIONS ?? 120);
  const mo = { field: 'personas', seeds, seed: 24001, personaId: shell, landReserve: reserve, fieldComposition: F, workers: 4 };
  const lever = { race: L.racePlan({ batch: Math.round(seeds / 6), alpha: 0.05 }, seeds), seeds,
    games: (d: string[], req: any) => C.measureGamesAgainstField(d, mo, F, { ...req, difficulty: 'medium' }), record: (o: any) => C.recordFromOutcomes(mo, F, o) };
  if (process.env.PROPOSALS) { const rng = createRngState(5), seen: Record<string, number> = {}; for (let i = 0; i < 2000; i++) { const p = propose(initial, 0, 0, rng); seen[p.in] = (seen[p.in] ?? 0) + 1; }
    const all = Object.entries(seen).sort((x, y) => y[1] - x[1]); console.log(all.length, 'cards, pearls share', all.filter(([id]) => id.startsWith('pp-')).reduce((n, x) => n + x[1], 0) / 2000, all.slice(0, 25).map((x) => x.join(' ')).join(', ')); process.exit(0); }
  // Medium searches in blocks; Hard then compares the block's deck with the
  // last one it confirmed, on the same games, and a block Hard dislikes is undone.
  const block = Number(process.env.BLOCK ?? 15), hardSeeds = Number(process.env.HARD_SEEDS ?? 30);
  const hard = (d: string[]): number => C.recordFromOutcomes(mo, F, C.measureGamesAgainstField(d, { ...mo, seed: 31007 }, F, { difficulty: 'hard', from: 0, to: hardSeeds })).score;
  let kept: any = initial, keptScore = hard(deck), kb = 0, undone = 0, accepted = 0, first = 0, last = 0;
  console.log(`start hard ${(keptScore * 100).toFixed(1)}`);
  for (let n = 0; n * block < iterations; n++) {
    const opt: any = { initial: kept, pool, template, iterations: block, seed: 24001 + shell.length * 7 + (b === 'pp' ? 1 : 0) + n * 1009, lever, propose };
    const st = C.advanceHillClimb(C.createHillClimbState(opt), opt, block); if (n === 0) first = st.initialMeasurement.score;
    if (!st.acceptedSwaps.length) { console.log(`block ${n} nothing accepted`); continue; }
    const score = hard(st.retained.deck), keep = score > keptScore;
    console.log(`block ${n} medium ${(st.initialMeasurement.score * 100).toFixed(1)} -> ${(st.retainedMeasurement.score * 100).toFixed(1)} (${st.acceptedSwaps.length} swaps) hard ${(keptScore * 100).toFixed(1)} -> ${(score * 100).toFixed(1)} ${keep ? 'kept' : 'undone'} (${((Date.now() - t0) / 1000).toFixed(0)}s) ${st.acceptedSwaps.map((x: any) => `${x.out}>${x.in}`).join(' ')}`);
    if (keep) { kept = st.retained; keptScore = score; kb++; accepted += st.acceptedSwaps.length; last = st.retainedMeasurement.score; } else undone++;
  }
  const end = [...kept.deck].sort(); C.resetMeasureCache();
  const judged = judge({ before: { deck, reserve }, after: { deck: end, reserve } }, `${shell}-${start}`, F, Number(process.env.JUDGE_SEEDS ?? 40), 777);
  const out = { shell, start, deck: end, reserve, before: deck, medium: [first, last], blocks: [kb, undone], accepted, judged, seconds: (Date.now() - t0) / 1000 };
  mkdirSync(dir, { recursive: true }); writeFileSync(`${dir}/${shell}-${start}.json`, JSON.stringify(out)); console.log(`PILOT ${JSON.stringify(out)}`);
} else if (stage === 'rr') {
  const decks = [...readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8'))).map((d) => ({ name: `${d.shell}/${d.start}`, deck: d.deck, reserve: d.reserve })),
    ...(process.env.NO_BASE ? [] : Object.keys(shells)).map((s) => ({ name: `${s}/base`, deck: list(shells[s].old), reserve: reserveOf(s) })),
    ...(pass ? prefabs.map((d: any) => ({ name: `${d.personaId}/control`, deck: d.deck, reserve: d.landReserve })) : [])];
  const seeds = Number(process.env.RR_SEEDS ?? 40), jobs: any[] = [], pairs: number[][] = [];
  for (let i = 0, n = 0; i < decks.length; i++) for (let j = i + 1; j < decks.length; j++, n++) if (n % Number(b) === Number(a)) { const matchupIndex = pairs.push([i, j]) - 1;
    for (let gameIndex = 0; gameIndex < seeds; gameIndex++) jobs.push({ resultIndex: jobs.length, matchupIndex, gameIndex, gameSeed: 88_000_000 + n * 1000 + gameIndex, rowIsP0: gameIndex % 2 === 0, rowDeck: decks[i].deck, colDeck: decks[j].deck, rowReserve: decks[i].reserve, colReserve: decks[j].reserve, difficulty: 'hard' }); }
  const codes = runParallelGames(jobs, 4), wins = pairs.map(() => 0);
  jobs.forEach((job, k) => { wins[job.matchupIndex] += codes[k] === 2 ? 0.5 : (codes[k] === 0) === job.rowIsP0 ? 1 : 0; });
  pairs.forEach(([i, j], k) => console.log(`RR ${decks[i].name} ${decks[j].name} ${wins[k]} ${seeds}`));
}
