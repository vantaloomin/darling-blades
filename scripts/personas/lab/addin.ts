// Temporary: what a card adds to a finished deck. addin.ts <pl.json> <seeds> <copies> <picks> <card,card,...> <shell/start ...>
// Swaps <copies> of the card in for randomly picked single slots (<picks> different picks), Hard AI, same games as the untouched deck.
import { readFileSync } from 'node:fs';
import { judge } from './climb';
import { CARD_DB } from '../../../src/data/catalog';
import { createRngState, rngInt } from '../../../src/engine/rng';
import { buildLandReserve } from '../../reserveMatrixDecks';
const read = (f: string): any => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
const pass = process.env.PASS ?? '';
const shells = read(`./shells${pass}.json`), prefabs = read(`./prefabs${pass}.json`);
const list = (d: Record<string, number>) => Object.entries(d).flatMap(([id, n]) => Array<string>(n).fill(id));
const reserveOf = (s: string): string[] => shells[s].reserve ?? buildLandReserve(shells[s].colors);
const [, , file, seeds, copies, picks, cards, ...names] = process.argv;
for (const d of JSON.parse(readFileSync(file, 'utf8')) as any[]) {
  if (!names.includes(`${d.shell}/${d.start}`)) continue;
  const F = [...prefabs, ...Object.keys(shells).filter((s) => s !== d.shell).map((s) => ({ kind: 'persona', id: `persona-${s}`, name: s, personaId: s, deck: list(shells[s].old), landReserve: reserveOf(s) }))];
  const decks: any = { base: { deck: d.deck, reserve: d.reserve } };
  for (let p = 0; p < Number(picks); p++) {
    const rng = createRngState(9100 + p), at = new Set<number>();
    while (at.size < Number(copies)) at.add(rngInt(rng, d.deck.length));
    for (const card of cards.split(',')) { if (!CARD_DB[card]) throw new Error(card);
      if (d.deck.filter((x: string, i: number) => x === card && !at.has(i)).length + Number(copies) <= 4) decks[`+${card}#${p}`] = { deck: d.deck.map((x: string, i: number) => at.has(i) ? card : x), reserve: d.reserve }; }
  }
  judge(decks, `${d.shell}/${d.start}`, F, Number(seeds), 779);
}
