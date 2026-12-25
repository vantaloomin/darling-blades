// exp.ts <persona> <arm> <crafts dir>: temporary experiment, never merged.
import { readFileSync } from 'node:fs';
import { assertCraftedDeckLegal } from '../craft';
import { climb, judge } from './climb';
const [, , persona, arm, dir] = process.argv;
const J = (n: number) => JSON.parse(readFileSync(`${dir}/craft-${persona}-r${n}.json`, 'utf8'));
const r4 = J(4), r3 = J(3);
const listed = JSON.parse(readFileSync(new URL('./opus-decks.json', import.meta.url), 'utf8'))[persona] as Record<string, number>;
const opus = Object.entries(listed).flatMap(([id, n]) => Array<string>(n).fill(id));
const reserve = r4.landReserve as string[];
assertCraftedDeckLegal(opus, reserve);
const SEEDS = Number(process.env.JUDGE_SEEDS ?? 40), FRESH = 777;
const base = { persona, pool: '2.0', field: r4.fieldComposition, seed: 13003, climbSeed: r4.seed, brain: 'medium', seeds: Number(process.env.CLIMB_SEEDS ?? 60) };
const ends = (d: any) => ({ deck: d.deck as string[], reserve });
const colors = r4.selectedColors;
let decks: any = {};
const run = (name: string, spec: any) => { const c = climb(spec); console.log(`CLIMB ${persona} ${name} ${JSON.stringify({ ...c, reserve: undefined })}`); decks[name] = { deck: c.deck, reserve }; };
if (arm === 'judge') decks = { S: ends(r4), S3: ends(r3), G: { deck: r4.hillClimb.initialList, reserve }, O: { deck: opus, reserve } };
else if (arm === 'M') run('M', { ...base, iterations: 80, start: { greedySeed: r4.seed } });
else if (arm === 'W') run('W', { ...base, iterations: 60, start: { deck: r3.deck, reserve, colors } });
else if (arm === 'OM') run('OM', { ...base, iterations: 60, start: { deck: opus, reserve, colors } });
if (arm === 'T') { climb({ ...base, brain: 'hard', seeds: 150, iterations: 6, start: { deck: r4.deck, reserve, colors } }, (l: string) => console.log(`TIMING ${persona} ${l}`)); process.exit(0); }
judge(decks, persona, r4.fieldComposition, SEEDS, FRESH);
