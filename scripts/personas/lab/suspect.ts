// Temporary: how much a card is worth over the best thing that could take its place. suspect.ts <decks.json> <shell/start> <card,card,...>
// Tries the ten best-rated replacements on a few games, then replays the best three and the untouched deck on fresh games (Hard AI).
import { readFileSync } from 'node:fs';
import * as C0 from '../craft';
import { judge } from './climb';
import { CARD_DB } from '../../../src/data/catalog';
import { buildLandReserve } from '../../reserveMatrixDecks';
const C: any = C0;
const read = (f: string): any => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
const pass = process.env.PASS ?? '';
const shells = read(`./shells${pass}.json`), prefabs = read(`./prefabs${pass}.json`), ratings = read('./ratings.json');
const list = (d: Record<string, number>) => Object.entries(d).flatMap(([id, n]) => Array<string>(n).fill(id));
const reserveOf = (s: string): string[] => shells[s].reserve ?? buildLandReserve(shells[s].colors);
const mv = (id: string): number => { const c: any = CARD_DB[id].cost; return c.generic + Object.values(c.pips).reduce((a: any, b: any) => a + b, 0) + (c.x ? 2 : 0); };
const [, , file, name, cards, extra = ''] = process.argv;
const d = (JSON.parse(readFileSync(file, 'utf8')) as any[]).find((x) => `${x.shell}/${x.start}` === name);
const colors: string[] = shells[d.shell].colors;
const F = [...prefabs, ...Object.keys(shells).filter((s) => s !== d.shell).map((s) => ({ kind: 'persona', id: `persona-${s}`, name: s, personaId: s, deck: list(shells[s].old), landReserve: reserveOf(s) }))];
const legal = C.cardsForPool('dev').filter((c: any) => !c.types.includes('land') && !c.token && c.cost && c.colors.every((x: string) => colors.includes(x)));
const quick = Number(process.env.QUICK ?? 20), full = Number(process.env.FULL ?? 80), tries = Number(process.env.TRIES ?? 10);
const count = (id: string) => d.deck.filter((x: string) => x === id).length;
for (const card of cards.split(',')) {
  const n = count(card); if (!n) throw new Error(`${name} has no ${card}`);
  const without = (alt: string) => ({ deck: d.deck.map((x: string) => (x === card ? alt : x)), reserve: d.reserve });
  const fits = legal.filter((c: any) => c.id !== card && count(c.id) + n <= 4 && Math.abs(mv(c.id) - mv(card)) <= 1).sort((a: any, b: any) => (ratings[b.id] ?? 0) - (ratings[a.id] ?? 0)).slice(0, tries).map((c: any) => c.id);
  const alts = [...new Set([...extra.split(',').filter(Boolean), ...fits])] as string[];
  const first = judge(Object.fromEntries(alts.map((a) => [a, without(a)])), `quick ${name} ${card}`, F, quick, 4711);
  const best = alts.sort((a, b) => first[b].score - first[a].score).slice(0, 3);
  const end = judge({ as_is: { deck: d.deck, reserve: d.reserve }, ...Object.fromEntries(best.map((a) => [a, without(a)])) }, `full ${name} ${card}`, F, full, 9973);
  const top = best.sort((a, b) => end[b].score - end[a].score)[0];
  console.log(`SUSPECT ${name} ${card} x${n} as_is ${(end.as_is.score * 100).toFixed(1)} best_swap ${top} ${(end[top].score * 100).toFixed(1)} worth ${((end.as_is.score - end[top].score) * 100).toFixed(1)}`);
}
