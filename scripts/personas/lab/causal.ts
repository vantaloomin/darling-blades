// Temporary: how much of a deck's strength one card carries. causal.ts <pl.json> <card> <seeds> <alt,alt,...> <shell/start ...>
import { readFileSync } from 'node:fs';
import { judge } from './climb';
const read = (f: string): any => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
const pass = process.env.PASS ?? '';
const shells = read(`./shells${pass}.json`), prefabs = read(`./prefabs${pass}.json`);
import { buildLandReserve } from '../../reserveMatrixDecks';
const list = (d: Record<string, number>) => Object.entries(d).flatMap(([id, n]) => Array<string>(n).fill(id));
const reserveOf = (s: string): string[] => shells[s].reserve ?? buildLandReserve(shells[s].colors);
const [, , file, card, seeds, alts, ...names] = process.argv;
for (const d of JSON.parse(readFileSync(file, 'utf8')) as any[]) {
  if (!names.includes(`${d.shell}/${d.start}`)) continue;
  const F = [...prefabs, ...Object.keys(shells).filter((s) => s !== d.shell).map((s) => ({ kind: 'persona', id: `persona-${s}`, name: s, personaId: s, deck: list(shells[s].old), landReserve: reserveOf(s) }))];
  const n = d.deck.filter((x: string) => x === card).length, decks: any = { [`with-${n}`]: { deck: d.deck, reserve: d.reserve } };
  for (const alt of alts.split(',').filter(Boolean)) if (d.deck.filter((x: string) => x === alt).length + n <= 4) decks[alt] = { deck: d.deck.map((x: string) => x === card ? alt : x), reserve: d.reserve };
  judge(decks, `${d.shell}/${d.start}`, F, Number(seeds), 779);
}
