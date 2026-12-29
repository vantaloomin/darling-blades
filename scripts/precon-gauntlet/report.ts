/**
 * Rank the shop decks from the cells run.ts wrote.
 *
 * USAGE  npx tsx scripts/precon-gauntlet/report.ts <dir> [--out report.md]
 *
 * A deck's score is its average win rate over the rivals, each rival counting
 * the same, a draw as half a win. The margins and rank ranges come from
 * redrawing the seeds (a seed's two games together, and the same seeds for
 * every deck, as they were played), so they cover luck in the draws only. They
 * say nothing about how a better or worse pilot would do.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { GauntletCell } from './run';

const BANDS: readonly [string, number, number][] = [
  ['Rungs 1 to 10', 1, 10],
  ['Rungs 11 to 20', 11, 20],
  ['Rungs 21 and up', 21, Infinity],
];
const REDRAWS = 4000;

const mean = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;
const pct = (x: number): string => `${(x * 100).toFixed(1)}%`;

/** Mulberry32, so the same cells always give the same report. */
function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Score of each seed: the average of its two games. */
function seedScores(results: string): number[] {
  const points = [...results].map((r) => (r === 'W' ? 1 : r === 'D' ? 0.5 : 0));
  return Array.from({ length: points.length / 2 }, (_, i) => (points[2 * i] + points[2 * i + 1]) / 2);
}

function rankOf(scores: readonly number[]): number[] {
  const order = scores.map((_, i) => i).sort((a, b) => scores[b] - scores[a]);
  const ranks = new Array<number>(scores.length);
  order.forEach((deck, place) => { ranks[deck] = place + 1; });
  return ranks;
}

function section(cells: GauntletCell[]): string {
  const { format, pilot } = cells[0];
  const decks = [...new Map(cells.map((c) => [c.deck, c.deckName]))];
  const rivals = [...new Map(cells.map((c) => [c.rival, { name: c.rivalName, rung: c.rung }]))].sort((a, b) => a[1].rung - b[1].rung);
  // scores[deck][rival][seed]; separate runs of one pairing are joined in seed order.
  const scores = decks.map(([deck]) => rivals.map(([rival]) => {
    const parts = cells.filter((c) => c.deck === deck && c.rival === rival).sort((a, b) => a.from - b.from);
    parts.forEach((part, i) => {
      if (i > 0 && part.from !== parts[i - 1].from + parts[i - 1].results.length) throw new Error(`${deck} vs ${rival}: games overlap or are missing`);
    });
    return seedScores(parts.map((p) => p.results).join(''));
  }));
  const seeds = scores[0][0].length;
  if (scores.some((row) => row.some((cell) => cell.length !== seeds))) throw new Error(`${format} ${pilot}: some pairings are short of games`);

  const rates = scores.map((row) => row.map(mean));
  const overall = rates.map(mean);
  const draws = decks.map(([deck]) => cells.filter((c) => c.deck === deck).reduce((n, c) => n + [...c.results].filter((r) => r === 'D').length, 0));

  const rng = random(1);
  const drawnScores = decks.map((): number[] => []);
  const drawnRanks = decks.map((): number[] => []);
  for (let redraw = 0; redraw < REDRAWS; redraw++) {
    const totals = decks.map(() => 0);
    for (let r = 0; r < rivals.length; r++) {
      const picks = Array.from({ length: seeds }, () => Math.floor(rng() * seeds));
      for (let d = 0; d < decks.length; d++) {
        const cell = scores[d][r];
        for (const pick of picks) totals[d] += cell[pick];
      }
    }
    const drawn = totals.map((t) => t / (seeds * rivals.length));
    rankOf(drawn).forEach((rank, d) => {
      drawnRanks[d].push(rank);
      drawnScores[d].push(drawn[d]);
    });
  }
  const span = (xs: number[]): [number, number] => {
    xs.sort((a, b) => a - b);
    return [xs[Math.floor(xs.length * 0.025)], xs[Math.ceil(xs.length * 0.975) - 1]];
  };

  const order = decks.map((_, i) => i).sort((a, b) => overall[b] - overall[a]);
  const lines = [
    `## ${format === 'warchest' ? 'Shop decks' : 'Darlings shop decks'}, ${pilot[0].toUpperCase()}${pilot.slice(1)} AI playing the shop deck`,
    '',
    `${decks.length} decks, ${rivals.length} rivals, ${seeds * 2} games per pairing (${seeds} seeds, both seats), ${(decks.length * rivals.length * seeds * 2).toLocaleString('en-US')} games.`,
    '',
    `| Place | Deck | Win rate | Margin | Place could be | ${BANDS.map(([name]) => name).join(' | ')} | Rivals it beats | Draws |`,
    `| ---: | --- | ---: | ---: | :---: | ${BANDS.map(() => '---:').join(' | ')} | ---: | ---: |`,
  ];
  order.forEach((d, place) => {
    const [low, high] = span(drawnScores[d]);
    const [best, worst] = span(drawnRanks[d]);
    const bands = BANDS.map(([, from, to]) => pct(mean(rates[d].filter((_, r) => rivals[r][1].rung >= from && rivals[r][1].rung <= to))));
    lines.push(`| ${place + 1} | ${decks[d][1]} | ${pct(overall[d])} | ±${((high - low) * 50).toFixed(1)} | ${best === worst ? best : `${best} to ${worst}`} | ${bands.join(' | ')} | ${rates[d].filter((x) => x > 0.5).length} | ${draws[d]} |`);
  });
  lines.push(
    '',
    'Win rate against each rival, decks in the order above:',
    '',
    `| Rival | ${order.map((d) => decks[d][1]).join(' | ')} | All decks |`,
    `| --- | ${order.map(() => '---:').join(' | ')} | ---: |`,
    ...rivals.map(([, rival], r) => `| ${rival.rung}. ${rival.name} | ${order.map((d) => `${Math.round(rates[d][r] * 100)}%`).join(' | ')} | ${Math.round(mean(rates.map((row) => row[r])) * 100)}% |`),
    '',
  );
  return lines.join('\n');
}

const args = process.argv.slice(2);
const outAt = args.indexOf('--out');
const dir = args[0];
const cells = readdirSync(dir).filter((f) => f.endsWith('.jsonl')).sort().flatMap((f) =>
  readFileSync(join(dir, f), 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line) as GauntletCell));
const report = (['warchest', 'darlings'] as const).flatMap((format) => (['medium', 'hard', 'master'] as const).map((pilot) =>
  cells.filter((c) => c.format === format && c.pilot === pilot))).filter((group) => group.length > 0).map(section).join('\n');
if (outAt >= 0) writeFileSync(args[outAt + 1], report);
else console.log(report);
