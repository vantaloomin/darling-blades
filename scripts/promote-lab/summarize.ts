/**
 * Win rate and play figures per arm, and the paired difference from a control
 * arm: `npx tsx scripts/promote-lab/summarize.ts <control> <rows.jsonl>...`.
 */
import { readFileSync } from 'node:fs';

type Row = { arm: string; game: number; shell: string; win: number } & Record<string, number | string>;

const [control, ...files] = process.argv.slice(2);
const rows = files.flatMap((f) => readFileSync(f, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Row));
const arms = new Map<string, Map<number, Row>>();
for (const row of rows) arms.set(row.arm, (arms.get(row.arm) ?? new Map<number, Row>()).set(row.game, row));

const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;
const error = (xs: number[]): number => {
  const m = mean(xs);
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)) / xs.length);
};
const pct = (x: number): string => (100 * x).toFixed(1);
const base = arms.get(control);
if (!base) throw new Error(`no rows for ${control}`);

console.log('arm | games | win % (se) | vs control (se) | turns | full | promoted | games with one | first turn | base lost | promoted that died | Downfall deaths | life lost | losses it caused %');
for (const [name, played] of arms) {
  const all = [...played.values()];
  const col = (key: string): number => mean(all.map((r) => Number(r[key])));
  const wins = all.map((r) => r.win);
  const shared = all.filter((r) => base.has(r.game)).map((r) => r.win - base.get(r.game)!.win);
  const withOne = all.filter((r) => Number(r.promoted) > 0);
  const losses = all.filter((r) => r.win === 0);
  console.log([
    name, all.length, `${pct(mean(wins))} (${pct(error(wins))})`,
    name === control || shared.length === 0 ? '' : `${mean(shared) >= 0 ? '+' : ''}${pct(mean(shared))} (${pct(error(shared))})`,
    col('turns').toFixed(1), col('full').toFixed(2), col('promoted').toFixed(2), `${pct(withOne.length / all.length)}%`,
    withOne.length ? mean(withOne.map((r) => Number(r.firstPromote))).toFixed(1) : '-', col('lostBase').toFixed(3),
    col('promotedDied').toFixed(2), col('downfallDeaths').toFixed(2), col('downfallLife').toFixed(1),
    losses.length ? pct(mean(losses.map((r) => Number(r.downfallLoss)))) : '-',
  ].join(' | '));
}
