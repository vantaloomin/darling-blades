/**
 * Balance-matrix harness — automated deck-vs-deck / difficulty-vs-difficulty
 * win-rate matrices to catch balance regressions (roadmap: "Gauntlet balance
 * pass"). Pure engine + ai + data; no Phaser.
 *
 * USAGE (via `npm run balance-matrix -- <flags>`):
 *   --avatars            The gauntlet avatars (own brain + personality +
 *                        designed reserveDeck/landReserve) vs the 5 starter
 *                        RESERVE builds piloted by a neutral Medium proxy
 *                        standing in for a competent human. Reserve-native
 *                        since 2026-08-23 (see runAvatarMatrix); this is the
 *                        harness the winrate.test.ts rung floors gate on.
 *                        DEFAULT.
 *   --starters           5x5 starter-vs-starter mirror matrix, Medium both
 *                        sides (deck strength, skill held constant).
 *   --prefabs            Full prefab round-robin (every starter + theme deck),
 *                        the same neutral brain both sides (--ai, default
 *                        hard). Upper triangle simmed, mirrored below; prints
 *                        a per-deck aggregate ranking to surface outliers.
 *   --warchest           5x5 Warchest round-robin over starter-derived legal
 *                        reserve decks. Neutral --ai brain on both sides.
 *   --warchest-tuning    Six sim-only Warchest deck/hand/color-cap configs;
 *                        telemetry is mandatory and one JSON writes per config.
 *   --config <key>       In tuning mode, run exactly one config.
 *   --out <dir>          Tuning JSON directory (default balance/warchest-tuning).
 *   --date <YYYY-MM-DD>  Reproducible tuning artifact date (defaults to today).
 *   --darlings           6x6 Darlings round-robin over a deterministic
 *                        color-spread legendary fleet. Neutral --ai brain.
 *   --darlings-precons   5x5 Darlings round-robin over the curated shop
 *                        precons. Neutral --ai brain on both sides.
 *   --ai <difficulty>    Brain for --prefabs, --warchest, and --darlings:
 *                        easy | medium | hard (default hard). Neutral (no
 *                        avatar personality).
 *   --difficulty         Easy/Medium/Hard round-robin on a fixed deck pair
 *                        (Crimson Muster vs Wild Communion, sides + decks
 *                        alternate so no brain owns the better deck).
 *   --tiers              6 tower AI tiers vs the 5 starter decks, each as a
 *                        mirror against a neutral Medium human proxy.
 *   --tier-probe         candidate (brain, noise) dials on the same harness,
 *                        for pricing a NEW tier without editing TIER_DEFS.
 *   --floors             18 rotating-tower floors (tier brain piloting the
 *                        avatar roster round-robin) vs the 5 starters.
 *   --cf-bosses          The Morrigan and Titania vs Low/Mid/High CF references
 *                        (Wild Communion / Grave Harvest / Glimmer Bargain).
 *   --ac-bosses          Morgan and Artoria vs Low/Mid/High AC references
 *                        (Crimson Muster / Shadow Mandate / Questing Table).
 *   --story              Story Mode Act 1: --seeds headless runs per
 *                        character (seeds 1..n, src/meta/story/storyMatrix.ts),
 *                        reporting clears, survival by floor, duel W-L by node
 *                        kind, boss win rate, mean turns, deck-outs vs life
 *                        losses and impossible seeds. Not a gate.
 *   --act2 <how>         With --story: measure Act 2 instead (how carry:
 *                        play Act 1 first and carry on; how menu: start at
 *                        Act 2 with its head start).
 *   --character <id>     With --story: one story character only.
 *   --endless <start>    With --story: endless runs instead (start act1: play
 *                        Act 1 first, only clears reach endless; start menu:
 *                        loop 1 with the menu head start), reporting loops
 *                        cleared and W-L per loop (src/meta/story/
 *                        endlessMatrix.ts). Not a gate.
 *   --max-loops <n>      With --endless: stop a run after n cleared loops
 *                        (default 15).
 *   --seeds <n>          Games per cell (default 20).
 *   --telemetry          Collect read-only per-game Warchest diagnostic data.
 *   --telemetry-out <p>  Also write full per-deck/per-cell telemetry JSON.
 *   --usage              Mechanic usage audit on --avatars, --avatars-reserve
 *                        and --avatars-darlings: a read-only wrapper on the
 *                        row AI counts, per boss, the turns each mechanic
 *                        was a chance and was taken, cast when seen, and
 *                        uses per cast (docs/plan-mechanic-usage-audit.md).
 *                        With --telemetry-out the rows join the JSON as
 *                        `usage`. Off by default; no number moves either way.
 *   --usage-columns      The same audit on Medium's column decks, summed over
 *                        selected bosses; can be combined with --usage.
 *   --only <id,id,...>   Avatar-matrix row filter for fast tuning iteration
 *                        (e.g. --only simayi,menghuo). Cell seeds are keyed by
 *                        (rung, starter) so filtered runs reproduce the exact
 *                        cells of a full run.
 *
 * DETERMINISM: every cell has a stable index; game seed = cellIndex * 100_000
 * + gameIdx, and AI seeds derive from the game seed. Same flags => same table.
 * Cell-index base registry (keep bases disjoint across every runCell caller):
 *   10_000 starters · 20_000 difficulty · 30_000 cf-bosses · 40_000 ac-bosses
 *   50_000 tiers · 60_000..79_999 personas/craft.ts (hash-derived) · 70_000
 *   floors (predates craft.ts; different decks/AIs, left as-is) · 100_000
 *   prefabs. 80_000/90_000 are reserved for the planned warchest/darlings
 *   matrices. 110_000 is reserved for Darlings precons. Warchest tuning uses
 *   120_000..170_000 in 10_000-wide per-config bands.
 *
 * The skipped-by-default suite tests/ai/balance.test.ts imports the run*
 * helpers below, so the manual vitest tool and this CLI share one code path.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AIPlayer } from '../src/ai/AIPlayer';
import { MediumAI } from '../src/ai/MediumAI';
import { buildAI, DEFAULT_PERSONALITY } from '../src/ai/personality';
import type { HardSearchOptions } from '../src/ai/HardAI';
import { LADDER_SEARCH } from '../src/ai/ladder';
import { buildDialAI, buildTierAI, floorTier, TIER_DEFS, type TowerTier } from '../src/ai/tiers';
import { CARD_DB } from '../src/data/catalog';
import { ALL_DARLINGS_PRECONS, DARLINGS_PRECON_MATRIX_FLEET } from '../src/data/darlingsPrecons';
import { DUAT_ARCHETYPE_DECKS } from '../src/data/duatArchetypeDecks';
import { ALL_AVATARS, AVATARS, type Avatar } from '../src/data/opponents';
import { STARTER_DECKS, THEME_DECKS } from '../src/data/starterDecks';
import type { GameFormat } from '../src/config/rules';
import { WARCHEST_HAND_SIZE } from '../src/meta/warchest';
import { Game } from '../src/engine/Game';
import type { PlayerId } from '../src/engine/types';
import type { Difficulty } from '../src/meta/Economy';
import {
  aggregatePlayerTelemetry,
  GameTelemetry,
  populationStandardDeviation,
  type GameTelemetryRecord,
  type PlayerTelemetryAggregate,
  type PlayerTelemetrySample,
} from '../src/meta/balanceTelemetry';
import {
  buildReserveMatrixFleets,
  buildWarchestTuningField,
  type ReserveMatrixDeck,
  type WarchestTuningField,
} from './reserveMatrixDecks';
import { MechanicUsageCollector, type UsageBossInfo } from './mechanicUsageCollector';
import { STORY_CHARACTERS } from '../src/data/story/characters';
import { FEATURES } from '../src/config/features';
import { ACT1 } from '../src/data/story/act1';
import { ACT2 } from '../src/data/story/act2';
import { foldStoryMatrix, playStoryMatrixRun, renderStoryMatrix, type StoryMatrixRun, type StoryMatrixScope } from '../src/meta/story/storyMatrix';
import {
  ENDLESS_MATRIX_MAX_LOOPS,
  foldEndlessMatrix,
  playEndlessMatrixRun,
  renderEndlessMatrix,
  type EndlessMatrixRun,
  type EndlessStart,
} from '../src/meta/story/endlessMatrix';

// ---------------------------------------------------------------------------
// Core sim
// ---------------------------------------------------------------------------

export interface CellResult {
  rowWins: number;
  colWins: number;
  draws: number;
  games: number;
  /** Row-side win rate over DECIDED games (0 if every game drew). */
  rate: number;
  /** Present only when telemetry was requested. Population SD over decided seed outcomes. */
  winRateStdDev?: number;
}

export interface TelemetryCellGame {
  seed: number;
  rowIsP0: boolean;
  record: GameTelemetryRecord;
}

export interface TelemetryCellDetail {
  matrix: string;
  cellIndex: number;
  rowDeck: string;
  colDeck: string;
  games: TelemetryCellGame[];
  row: PlayerTelemetryAggregate;
  col: PlayerTelemetryAggregate;
  rowWinRateStdDev: number;
}

export interface BalanceTelemetryJson {
  decks: PlayerTelemetryAggregate[];
  cells: TelemetryCellDetail[];
}

/** One opt-in sink shared across whichever matrix modes the CLI selected. */
export class BalanceTelemetryCollector {
  private readonly details: TelemetryCellDetail[] = [];

  add(detail: TelemetryCellDetail): void {
    this.details.push(detail);
  }

  toJSON(): BalanceTelemetryJson {
    const samples = new Map<string, PlayerTelemetrySample[]>();
    for (const cell of this.details) {
      for (const game of cell.games) {
        for (const player of [0, 1] as const) {
          const name = game.record.players[player].deckName;
          const rows = samples.get(name) ?? [];
          rows.push({ game: game.record, player });
          samples.set(name, rows);
        }
      }
    }
    const decks = [...samples.values()]
      .map((rows) => aggregatePlayerTelemetry(rows))
      .sort((a, b) => a.deckName.localeCompare(b.deckName));
    return { decks, cells: structuredClone(this.details) };
  }

  render(): string {
    const report = this.toJSON();
    const lines = [
      'MATCHUP WIN-RATE STANDARD DEVIATION (decided seed outcomes):',
      ...report.cells.map((cell) =>
        `  [${cell.matrix}] ${cell.rowDeck} vs ${cell.colDeck}: ${(cell.rowWinRateStdDev * 100).toFixed(1)}pp`
      ),
      '',
      'TELEMETRY PER-DECK AGGREGATE:',
      '  deck                              games cleanup clog turns gravecasts cleanup-fuel deadweight stranded mulligan',
    ];
    for (const deck of report.decks) {
      lines.push(
        `  ${deck.deckName.slice(0, 32).padEnd(32)} ${String(deck.games).padStart(5)} ` +
        `${deck.meanCleanupDiscards.toFixed(2).padStart(7)} ` +
        `${deck.meanHandCloggedTurns.toFixed(2).padStart(4)} ` +
        `${deck.meanTurns.toFixed(1).padStart(5)} ` +
        `${deck.meanGraveyardCasts.toFixed(2).padStart(10)} ` +
        `${(deck.graveyardFuelFromCleanupShare * 100).toFixed(1).padStart(9)}% ` +
        `${deck.meanDeadWeightAtEnd.toFixed(2).padStart(10)} ` +
        `${(deck.colorStrandedTurnsRate * 100).toFixed(1).padStart(7)}% ` +
        `${(deck.mulliganRate * 100).toFixed(1).padStart(7)}%`,
      );
    }
    return lines.join('\n');
  }
}

interface CellTelemetryOptions {
  collector: BalanceTelemetryCollector;
  matrix: string;
  rowDeck: string;
  colDeck: string;
}

function cellTelemetry(
  collector: BalanceTelemetryCollector | undefined,
  matrix: string,
  rowDeck: string,
  colDeck: string,
): CellTelemetryOptions | undefined {
  return collector ? { collector, matrix, rowDeck, colDeck } : undefined;
}

/** `--usage`: wrap a row-AI factory in the read-only usage recorder, or pass it through. */
function usageRowAI<A extends unknown[]>(
  usage: MechanicUsageCollector | undefined,
  info: UsageBossInfo,
  factory: (...args: A) => AIPlayer,
): (...args: A) => AIPlayer {
  return usage ? usage.wrapFactory(info, factory) : factory;
}

export interface CellSpec {
  /**
   * Fresh row-side AI for one game (seeded brains like Easy need the seed).
   * `gameIndex` lets a cell vary its pilot per game (the floor matrix rotates
   * the avatar roster through one cell); most specs ignore it.
   */
  rowAI: (seed: number, gameIndex: number) => AIPlayer;
  colAI: (seed: number) => AIPlayer;
  /** Deck assignment for game i as [rowDeck, colDeck] (lets mirrors alternate). */
  decks: (i: number) => [string[], string[]];
  /** Absent preserves the original classic Game construction path. */
  format?: GameFormat;
  /** Reserve assignment for game i, in the same row/column order as decks. */
  reserves?: (i: number) => [string[], string[]];
  /** Darling assignment for game i, in the same row/column order as decks. */
  darlings?: (i: number) => [string | null, string | null];
  /** Sim-only opening deal and full-mulligan redraw size. */
  startingHandSize?: number;
}

export interface LosslessnessCounters {
  gamesPlayed: number;
  gamesDecided: number;
  draws: number;
  engineExceptions: number;
}

/** The test-suite game-loop idiom: submit legal actions until gameOver. */
export function playOut(
  seed: number,
  p0: AIPlayer,
  p1: AIPlayer,
  decks: [string[], string[]],
  format?: GameFormat,
  landReserves?: [string[], string[]],
  onEngineException?: () => void,
  darlings?: [string | null, string | null],
  telemetryDeckNames?: [string, string],
  onTelemetry?: (record: GameTelemetryRecord) => void,
  startingHandSize?: number,
): 0 | 1 | 'draw' {
  const engineCall = <T>(run: () => T): T => {
    try {
      return run();
    } catch (error) {
      onEngineException?.();
      throw error;
    }
  };
  // Keep the original classic constructor object byte-for-byte intact.
  const telemetry = telemetryDeckNames ? new GameTelemetry(CARD_DB, telemetryDeckNames) : undefined;
  const game =
    format === undefined && landReserves === undefined && darlings === undefined && telemetry === undefined &&
      startingHandSize === undefined
      ? engineCall(() => new Game({ decks, seed, db: CARD_DB }))
      : engineCall(() => new Game({
        decks,
        seed,
        db: CARD_DB,
        format,
        ...(landReserves ? { landReserves } : {}),
        ...(darlings ? { darlings } : {}),
        ...(telemetry ? { eventObserver: telemetry.onEvent.bind(telemetry) } : {}),
        ...(startingHandSize === undefined ? {} : { startingHandSize }),
      }));
  const ais = [p0, p1];
  for (let i = 0; i < 40_000; i++) {
    const a = engineCall(() => game.awaiting);
    if (a.kind === 'gameOver') {
      const winner = engineCall(() => game.instanceState.winner!);
      if (telemetry && onTelemetry) {
        onTelemetry(telemetry.finish(game.instanceState, winner));
      }
      return winner;
    }
    const view = engineCall(() => game.viewFor(a.player));
    const legal = engineCall(() => game.legalActions(a.player));
    const action = ais[a.player].chooseAction(view, legal);
    engineCall(() => game.submit(a.player, action));
  }
  throw new Error(`balance game (seed ${seed}) did not terminate`);
}

/**
 * Play `seeds` games for one cell. Sides alternate every game; the game seed
 * is offset by the cell index so every cell samples distinct, reproducible
 * shuffles.
 */
export function runCell(
  spec: CellSpec,
  seeds: number,
  cellIndex: number,
  losslessness?: LosslessnessCounters,
  telemetry?: CellTelemetryOptions,
): CellResult {
  let rowWins = 0;
  let colWins = 0;
  let draws = 0;
  const telemetryGames: TelemetryCellGame[] = [];
  const seedOutcomes: number[] = [];
  for (let i = 0; i < seeds; i++) {
    const gameSeed = cellIndex * 100_000 + i;
    const rowIsP0 = i % 2 === 0;
    const row = spec.rowAI(gameSeed * 7 + 1, i);
    const col = spec.colAI(gameSeed * 13 + 5);
    const [rowDeck, colDeck] = spec.decks(i);
    const reserves = spec.reserves?.(i);
    const darlings = spec.darlings?.(i);
    const seats: [string[], string[]] = rowIsP0 ? [rowDeck, colDeck] : [colDeck, rowDeck];
    const seatReserves = reserves
      ? (rowIsP0 ? [reserves[0], reserves[1]] : [reserves[1], reserves[0]]) as [string[], string[]]
      : undefined;
    const seatDarlings = darlings
      ? (rowIsP0 ? [darlings[0], darlings[1]] : [darlings[1], darlings[0]]) as [string | null, string | null]
      : undefined;
    if (losslessness) losslessness.gamesPlayed++;
    try {
      const winner = playOut(
        gameSeed,
        rowIsP0 ? row : col,
        rowIsP0 ? col : row,
        seats,
        spec.format,
        seatReserves,
        () => {
          if (losslessness) losslessness.engineExceptions++;
        },
        seatDarlings,
        telemetry
          ? (rowIsP0
              ? [telemetry.rowDeck, telemetry.colDeck]
              : [telemetry.colDeck, telemetry.rowDeck])
          : undefined,
        telemetry
          ? (record) => telemetryGames.push({ seed: gameSeed, rowIsP0, record })
          : undefined,
        spec.startingHandSize,
      );
      if (winner === 'draw') {
        draws++;
        if (losslessness) losslessness.draws++;
      } else if ((winner === 0) === rowIsP0) {
        rowWins++;
        if (telemetry) seedOutcomes.push(1);
        if (losslessness) losslessness.gamesDecided++;
      } else {
        colWins++;
        if (telemetry) seedOutcomes.push(0);
        if (losslessness) losslessness.gamesDecided++;
      }
    } catch (error) {
      if (losslessness) {
        const detail = error instanceof Error ? error.message : String(error);
        throw new Error(`reserve matrix cell ${cellIndex} game ${i} failed: ${detail}`, { cause: error });
      }
      throw error;
    }
  }
  const decided = rowWins + colWins;
  const rate = decided === 0 ? 0 : rowWins / decided;
  if (!telemetry) return { rowWins, colWins, draws, games: seeds, rate };
  const rowSamples = telemetryGames.map((game) => ({
    game: game.record,
    player: (game.rowIsP0 ? 0 : 1) as PlayerId,
  }));
  const colSamples = telemetryGames.map((game) => ({
    game: game.record,
    player: (game.rowIsP0 ? 1 : 0) as PlayerId,
  }));
  const winRateStdDev = populationStandardDeviation(seedOutcomes);
  telemetry.collector.add({
    matrix: telemetry.matrix,
    cellIndex,
    rowDeck: telemetry.rowDeck,
    colDeck: telemetry.colDeck,
    games: telemetryGames,
    row: aggregatePlayerTelemetry(rowSamples),
    col: aggregatePlayerTelemetry(colSamples),
    rowWinRateStdDev: winRateStdDev,
  });
  return { rowWins, colWins, draws, games: seeds, rate, winRateStdDev };
}

// ---------------------------------------------------------------------------
// Guidance bands (from the balance plan)
// ---------------------------------------------------------------------------

export interface RungBand {
  /** Row average must not exceed this (early rungs must stay beatable). */
  maxAvg?: number;
  /** Row average must reach this (late rungs must threaten). */
  minAvg?: number;
  /** No single starter may lose this often to the rung (no hopeless matchup). */
  cellMax?: number;
}

/**
 * Plan guidance: rungs 1-3 <= ~45% AI-wins vs a Medium-proxied starter,
 * rungs 8-14 escalate (>= ~55/55/60/65/70/65/72%), roughly monotonic in between, and no
 * low rung may make any single starter hopeless. Mid bands are wide on purpose
 * — they catch regressions, not tuning jitter. Rungs 9-10 are the Ragnarök
 * expansion bosses (Hel mill-reanimator, Brunhild double-strike aggro) and
 * rungs 11-12 are the Celtic Fae bosses (Morrigan sever-control, Titania token
 * court), rungs 13-14 are the Arthurian Court pair (Morgan Quest-control,
 * Artoria awakened Knights), rungs 15-16 are the Gothic Monsters pair, and
 * rungs 17-18 are the Dark Tales summit (Glass-Coffin Queen Retell grind,
 * Abyssal Songstress Skim control).
 */
export const RUNG_BANDS: Readonly<Record<number, RungBand>> = Object.freeze({
  1: { maxAvg: 0.45, cellMax: 0.65 },
  2: { maxAvg: 0.45, cellMax: 0.65 },
  3: { maxAvg: 0.45, cellMax: 0.65 },
  // 4-13 RE-CENTRED 2026-09-21 (owner-authorized, 1.8 QC day) on the
  // reserve-native avatar matrix at 200 seeds, the table dated 2026-09-21 in
  // src/data/opponents.ts. These ten minimums had carried classic-format
  // values since 2026-07-31 (the format retired on 2026-08-10) and had never
  // been re-measured on this harness, so a manual `--avatars` run flagged
  // rungs 4, 6, 11, 12 and 13 against a game that no longer exists. Same
  // method as every other band here: the 200-seed average minus the 6.5pp
  // 40-seed noise band, rounded down to the half point. Measured: R4 28.8 ·
  // R5 43.9 · R6 22.1 · R7 76.1 · R8 63.1 · R9 67.8 · R10 75.6 · R11 43.0 ·
  // R12 58.6 · R13 49.9. Four go DOWN (4, 6, 11, 13) and six go UP; both
  // directions are the same one-time re-centre, and the maxAvg ceilings on
  // 4-6 are untouched. Superseded values, for the record: R4 .3 · R5 .35 ·
  // R6 .4 · R7 .45 · R8 .55 · R9 .55 · R10 .6 · R11 .65 · R12 .675 · R13 .565.
  // The shape these numbers describe (Hestia 8, Sima Yi 22, The Morrigan 43,
  // Yohime 76 at rung 7) is recorded there as a 1.9 lower-tower pass; nothing
  // in a list changed here.
  // 4-13 RE-CENTRED AGAIN 2026-10-05 (owner, 1.9 wave 4, Q6) on the
  // end-of-wave reading, `--avatars --seeds 200` at cb335b10 after the wave-4
  // tunes; same method, downs allowed, the 1-6 ceilings kept. Measured:
  // R4 38.2 · R5 43.6 · R6 42.3 · R7 77.2 · R8 63.1 · R9 69.0 · R10 72.3 ·
  // R11 64.8 · R12 63.1 · R13 54.4. One band comes DOWN: R10 .69 -> .655.
  // R5 and R8 are unchanged; the other seven go UP. Superseded 2026-09-21
  // values, for the record: R4 .22 · R6 .155 · R7 .695 · R9 .61 · R10 .69 ·
  // R11 .365 · R12 .52 · R13 .43. These are harness bands, not CI floors.
  // 4-14 RE-CENTRED 2026-10-16 (2.0 P8 reset at 25 life,
  // docs/plan-2.0-floor-reset.md), `--avatars --seeds 200` at 25 life, same
  // method, downs allowed, the 1-6 ceilings kept. Measured: R4 34.2 ·
  // R5 40.8 · R6 46.1 · R7 76.3 · R8 70.4 · R9 67.6 · R10 79.5 · R11 71.2 ·
  // R12 66.1 · R13 56.8 · R14 73.2. Four come DOWN, the low aggro rungs the
  // starters now survive and Hel: R4 .315 -> .275, R5 .37 -> .34, R7 .705 ->
  // .695, R9 .625 -> .61. The other seven go UP. Superseded 2026-10-05
  // values: R6 .355 · R8 .565 · R10 .655 · R11 .58 · R12 .565 · R13 .475 ·
  // R14 .565.
  4: { minAvg: 0.275, maxAvg: 0.62 },
  5: { minAvg: 0.34, maxAvg: 0.67 },
  6: { minAvg: 0.395, maxAvg: 0.72 },
  7: { minAvg: 0.695 },
  8: { minAvg: 0.635 },
  // R9 RATCHETS UP 2026-12-23 (2.0.7, LIBRARY_RUNWAY): Hel stops milling
  // her own library near its end. `--avatars --seeds 200 --only hel` reads
  // 79.8 (68/97/78/82/74); 79.8 - 6.5 = 73.3, so .61 -> .73.
  9: { minAvg: 0.73 },
  10: { minAvg: 0.73 },
  11: { minAvg: 0.645 },
  // 12-20 re-centred 2026-07-31 from the W7 combined re-baseline (200
  // seeds/cell on the post-balance-pass field): each min is the 200-seed
  // average minus a 6.5pp 40-seed noise band, rounded down to the half
  // point. Measured: R12 74 / R13 63 / R14 63 / R15 74 / R16 67 / R17 77 /
  // R18 84 / R19 62 / R20 71. User-authorized one-time downward re-centre
  // (same pattern as the economy bands): the old margins sat INSIDE 40-seed
  // noise (R14's was 1pp). The R19 dip below R18 is a documented inversion.
  // ---------------------------------------------------------------------
  // 14-22 RE-CENTRED 2026-08-23 on the RESERVE-NATIVE avatar matrix (owner-
  // authorized). Every value below 14 still dates from the classic harness
  // and is left alone: this pass re-measured only the rungs the public gate
  // in tests/ai/winrate.test.ts asserts on.
  //
  // These are NOT comparable to the values they replace. The harness changed
  // format (see runAvatarMatrix), so the old numbers priced a retired game;
  // some floors therefore move DOWN. That is not a gate being lowered to make
  // a change pass - the iron invariant still holds, because there is no
  // like-for-like measurement being weakened. Same one-time re-centre pattern
  // the 2026-07-31 W7 pass used, and the method is identical: floor = the
  // 200-seed average minus the documented 6.5pp 40-seed noise band, rounded
  // down to the half point, because CI runs this matrix at 40 seeds.
  //
  // Measured 2026-08-23, `--avatars --seeds 200` over rungs 14-22 (9,000
  // games, 1,473s), AFTER both summit tunes: R14 63 · R15 71 · R16 69 ·
  // R17 75 · R18 86 · R19 61 · R20 87 · R21 57 · R22 75. FLAGS none.
  //
  // Two rungs were hand-tuned in this pass, each for a DIFFERENT converter
  // defect (both recorded in full in their opponents.ts entries):
  //   R16 The Bride 54% -> 69%. The curve cap {6:2} halved her legend from
  //     the 4 copies her classic list runs, and she is a reanimator whose
  //     reanimation had no target worth raising. She no longer sits below
  //     rung 14, so the R16/R14 tolerance gate is a real ordering check again.
  //   R21 Anubis 33% -> 57%. Four dead cards, then body quality, then a
  //     firstBlade answer to deathblade, then - the largest single lever -
  //     cheap removal to offset four taplands she cannot change.
  // The ladder still dips at R19 (61) and R21 (57) relative to R18/R20; that
  // shape is the accepted, documented non-monotonic summit, not a regression.
  12: { minAvg: 0.595 },
  // 13-14 calibrated 2026-07-16 from fresh 40-seed tower measurements (66%/66%
  // after two card-buff rounds + six deck iterations; CI margin ~4pp at 40
  // seeds). The AC rungs are quest/attrition gates, not stat walls; Brunhild's
  // R10 (85%) has been the tower's power peak since Celtic Fae shipped (R11/12
  // measured 76%), so a non-monotonic summit continues the accepted pattern.
  // Closing the residual 10pp vs R11/12 needs in-color W/U removal (a future
  // set) or heavier cross-set splash - recorded in opponents.ts's baseline.
  // (13 and 14 carry the 2026-10-16 re-centre above.)
  13: { minAvg: 0.5 },
  14: { minAvg: 0.665 },
  // 15-22 carry the 2026-08-23 reserve-native re-centre described above.
  // Superseded classic values, for the record: R15 .675 R16 .605 R17 .705
  // R18 .775 R19 .555 R20 .645 R21 .445 R22 .705.
  // SYNCED 2026-09-19 to the floors tests/ai/winrate.test.ts gates on. These
  // bands had drifted behind the gate: rung 21 still carried its pre-ratchet
  // .505 and rungs 23-26 had no band at all, so a manual `--avatars` run
  // could not flag a summit boss under her own floor. The gate is the
  // authority; when a floor ratchets there, it ratchets here in the same PR.
  // 2026-09-19 re-baseline on the final 1.8 pool: R15 .645 -> .655,
  // R17 .685 -> .705, R18 .795 -> .82; R16, R19 and R20 kept (candidates
  // under the standing floor are recorded, never applied). R20 then took her
  // tuning pass the same day and ratcheted .805 -> .815, and R19 hers,
  // .545 -> .65.
  // SYNCED AGAIN 2026-10-05 (1.9 wave 4). The 1.8.5 ratchet had moved the
  // gate floors and not these bands, so R16-R20, R23 and R25 had fallen
  // behind; the wave-4 ratchet then raised R19 and R24, and R27-R28 got their
  // first floors. Every value below now equals its gate floor (all up).
  // SYNCED 2026-10-16 to the 2.0 P8 reset at 25 life (the gate's table in
  // tests/ai/winrate.test.ts); all up or unchanged (R20).
  15: { minAvg: 0.71 },
  16: { minAvg: 0.705 },
  17: { minAvg: 0.775 },
  18: { minAvg: 0.84 },
  19: { minAvg: 0.71 },
  20: { minAvg: 0.835 },
  21: { minAvg: 0.605 },
  22: { minAvg: 0.72 },
  23: { minAvg: 0.74 },
  24: { minAvg: 0.7 },
  25: { minAvg: 0.615 },
  26: { minAvg: 0.695 },
  27: { minAvg: 0.645 },
  28: { minAvg: 0.745 },
  // Rungs 29-30 (Pearls and Plunder, live with 2.1.0): the winrate.test.ts
  // floors. Re-read at the 2.1.0 cut, `--avatars --seeds 200`: 77 and 85.
  29: { minAvg: 0.705 },
  30: { minAvg: 0.785 },
  // Rungs 31-32 (The Brass Court, live with 2.2.0): the winrate.test.ts
  // floors. Re-read at the 2.2.0 cut, `--avatars --seeds 200`: 88 and 92.
  31: { minAvg: 0.815 },
  32: { minAvg: 0.855 },
  // Rungs 33-34 (The Broken Sky, not live): the winrate.test.ts floors.
  33: { minAvg: 0.785 },
  34: { minAvg: 0.785 },
});

// ---------------------------------------------------------------------------
// Table rendering
// ---------------------------------------------------------------------------

const CELL_W = 10;

function pctCell(c: CellResult): string {
  const decided = c.rowWins + c.colWins;
  const p = `${Math.round(c.rate * 100)}%`;
  const tail = c.draws > 0 ? `${decided}+${c.draws}d` : `${decided}`;
  return `${p.padStart(4)} (${tail})`.padEnd(CELL_W);
}

function renderTable(
  header: string,
  rowLabels: string[],
  colLabels: string[],
  cells: CellResult[][],
  rowSuffix?: (r: number) => string,
): string {
  const labelW = Math.max(...rowLabels.map((l) => l.length)) + 2;
  const lines: string[] = [header];
  lines.push(
    ''.padEnd(labelW) + colLabels.map((c) => c.padEnd(CELL_W)).join(' '),
  );
  cells.forEach((row, r) => {
    lines.push(
      rowLabels[r].padEnd(labelW) +
        row.map(pctCell).join(' ') +
        (rowSuffix ? rowSuffix(r) : ''),
    );
  });
  return lines.join('\n');
}

const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;
const shortName = (starterName: string): string => starterName.split(' ').pop() ?? starterName;

// ---------------------------------------------------------------------------
// Matrix runners (shared by the CLI and tests/ai/balance.test.ts)
// ---------------------------------------------------------------------------

export interface AvatarRow {
  avatar: Avatar;
  cells: CellResult[]; // one per starter, STARTER_DECKS order
  avg: number; // mean of cell rates (equal starter weight)
}

export interface AvatarMatrixReport {
  rows: AvatarRow[];
  flags: string[];
  table: string;
}

/**
 * Avatars (own brain + personality) vs Medium-proxied starters.
 *
 * Reserve-native since 2026-08-23 — the last harness to carry the defect the
 * floor matrix and the tier dial rows both shed the day classic retired
 * (2026-08-10). This matrix is what `tests/ai/winrate.test.ts` gates the rung
 * floors on, so while it played `avatar.deck` vs `starter.cards` the tower's
 * PUBLIC gate priced a format the game no longer plays: `DuelScene` seats
 * `avatarReserveSide` for every gauntlet duel, so a player at rung N meets the
 * avatar's designed `reserveDeck` + `landReserve` and never its classic list.
 * Columns are the shipped starter reserve builds, exactly as runFloorMatrix
 * takes them, so the two harnesses now price the same field.
 *
 * The per-cell seed base is unchanged (tier * 100 + starter index) so `--only`
 * still reproduces a full run's cells; the NUMBERS moved wholesale with the
 * format, which is the point. Floors re-centred on this harness the same day.
 */
export function runAvatarMatrix(
  seedsPerCell: number,
  onlyIds?: string[],
  telemetry?: BalanceTelemetryCollector,
  usage?: MechanicUsageCollector,
  usageColumns?: MechanicUsageCollector,
): AvatarMatrixReport {
  const columns = STARTER_DECKS.map((starter) => {
    if (!starter.reserveCards || !starter.landReserve) {
      throw new Error(`Starter ${starter.id} has no reserve build; regenerate src/data/starterDecks.ts`);
    }
    return { id: starter.id, name: starter.name, cards: starter.reserveCards, landReserve: starter.landReserve };
  });
  // Named rungs may still be behind their set's switch.
  const roster = [...(onlyIds ? ALL_AVATARS : AVATARS)]
    .sort((a, b) => a.tier - b.tier)
    .filter((a) => !onlyIds || onlyIds.includes(a.id));
  const rows: AvatarRow[] = roster.map((av) => {
    const cells = columns.map((starter, sIdx) =>
      runCell(
        {
          rowAI: usageRowAI(
            usage,
            { matrix: 'avatars', id: av.id, name: av.name, tier: av.tier, list: { deck: av.reserveDeck } },
            (seed: number) => buildAI(av.difficulty, CARD_DB, seed, av.personality),
          ),
          colAI: usageRowAI(
            usageColumns,
            { matrix: 'avatars-columns', id: starter.id, name: starter.name, list: { deck: starter.cards } },
            () => new MediumAI(CARD_DB),
          ),
          decks: () => [av.reserveDeck, starter.cards],
          format: 'warchest',
          reserves: () => [av.landReserve, starter.landReserve],
          startingHandSize: WARCHEST_HAND_SIZE,
        },
        seedsPerCell,
        av.tier * 100 + sIdx, // stable per (rung, starter) even under --only
        undefined,
        cellTelemetry(telemetry, 'avatars', `Avatar ${av.name}`, starter.name),
      ),
    );
    return { avatar: av, cells, avg: mean(cells.map((c) => c.rate)) };
  });

  const flags: string[] = [];
  for (const row of rows) {
    const band = RUNG_BANDS[row.avatar.tier] ?? {};
    const tag = `Rung ${row.avatar.tier} ${row.avatar.name}`;
    if (band.maxAvg !== undefined && row.avg > band.maxAvg) {
      flags.push(`${tag}: avg ${(row.avg * 100).toFixed(0)}% ABOVE band max ${band.maxAvg * 100}%`);
    }
    if (band.minAvg !== undefined && row.avg < band.minAvg) {
      flags.push(`${tag}: avg ${(row.avg * 100).toFixed(0)}% BELOW band min ${band.minAvg * 100}%`);
    }
    if (band.cellMax !== undefined) {
      row.cells.forEach((c, i) => {
        if (c.rate > band.cellMax!) {
          flags.push(
            `${tag} vs ${STARTER_DECKS[i].name}: cell ${(c.rate * 100).toFixed(0)}% ABOVE per-starter cap ${band.cellMax! * 100}% (starter near-hopeless)`,
          );
        }
      });
    }
  }
  // Soft ladder check (full runs only): flag big difficulty inversions.
  if (!onlyIds) {
    for (let i = 1; i < rows.length; i++) {
      if (rows[i].avg < rows[i - 1].avg - 0.12) {
        flags.push(
          `Ladder inversion: rung ${rows[i].avatar.tier} (${(rows[i].avg * 100).toFixed(0)}%) sits >12pp below rung ${rows[i - 1].avatar.tier} (${(rows[i - 1].avg * 100).toFixed(0)}%)`,
        );
      }
    }
  }

  const table = renderTable(
    `=== AVATAR GAUNTLET — avatar win % vs Medium-piloted starter · ${seedsPerCell} seeds/cell ===\n` +
      `    cell = row win % of decided games (decided count, +draws)`,
    rows.map((r) => `R${r.avatar.tier} ${r.avatar.name} [${r.avatar.difficulty}]`),
    STARTER_DECKS.map((s) => shortName(s.name)),
    rows.map((r) => r.cells),
    (r) => `| avg ${(rows[r].avg * 100).toFixed(0).padStart(3)}%`,
  );
  return { rows, flags, table };
}

export interface AvatarReserveMatrixReport {
  rows: AvatarRow[];
  table: string;
  flags: string[];
}

interface ReserveColumn {
  name: string;
  cards: string[];
  landReserve: string[];
  darlingId: string | null;
}

/**
 * Reserve-native avatar ladder (1.6 migration): each avatar pilots its own
 * reserveDeck (or darlingsDeck) with its brain and personality.
 *
 * Both formats now measure against the REAL decks a player can own
 * (2026-08-08): Warchest columns are the shipped starter and theme-precon
 * reserve builds; Darlings columns are the five curated Darlings precons
 * from the shop. Classic RUNG_BANDS do not apply to either. Losslessness
 * counts because reserve formats must never produce dead states.
 */
export function runAvatarReserveMatrix(
  format: 'warchest' | 'darlings',
  seedsPerCell: number,
  onlyIds?: string[],
  telemetry?: BalanceTelemetryCollector,
  usage?: MechanicUsageCollector,
  usageColumns?: MechanicUsageCollector,
): AvatarReserveMatrixReport {
  const columns: readonly ReserveColumn[] =
    format === 'warchest'
      ? [...STARTER_DECKS, ...THEME_DECKS].map((deck) => {
          if (!deck.reserveCards || !deck.landReserve) {
            throw new Error(`Deck ${deck.id} has no reserve build; regenerate src/data/starterDecks.ts`);
          }
          return {
            name: deck.name,
            cards: deck.reserveCards,
            landReserve: deck.landReserve,
            darlingId: null,
          };
        })
      : DARLINGS_PRECON_MATRIX_FLEET;
  const losslessness = newLosslessnessCounters();
  // Named rungs may still be behind their set's switch.
  const roster = [...(onlyIds ? ALL_AVATARS : AVATARS)]
    .sort((a, b) => a.tier - b.tier)
    .filter((a) => !onlyIds || onlyIds.includes(a.id));
  const rows: AvatarRow[] = roster.map((av) => {
    const avatarDeck = format === 'warchest' ? av.reserveDeck : av.darlingsDeck;
    const cells = columns.map((proxy, cIdx) =>
      runCell(
        {
          rowAI: usageRowAI(
            usage,
            {
              matrix: `avatars-${format}`,
              id: av.id,
              name: av.name,
              tier: av.tier,
              list: { deck: avatarDeck, darlingId: format === 'darlings' ? av.darlingId : null },
            },
            (seed: number) => buildAI(av.difficulty, CARD_DB, seed, av.personality),
          ),
          colAI: usageRowAI(
            usageColumns,
            {
              matrix: `avatars-${format}-columns`, id: proxy.name, name: proxy.name,
              list: { deck: proxy.cards, darlingId: proxy.darlingId },
            },
            () => new MediumAI(CARD_DB),
          ),
          decks: () => [avatarDeck, proxy.cards],
          format,
          reserves: () => [av.landReserve, proxy.landReserve],
          ...(format === 'darlings'
            ? { darlings: () => [av.darlingId, proxy.darlingId] as [string | null, string | null] }
            : {}),
          startingHandSize: WARCHEST_HAND_SIZE,
        },
        seedsPerCell,
        // Distinct from the classic avatar block (tier*100) and both reserve
        // fleet blocks (80k/90k); darlings offsets a further 10k.
        200_000 + (format === 'darlings' ? 10_000 : 0) + av.tier * 100 + cIdx,
        losslessness,
        cellTelemetry(telemetry, `avatars-${format}`, `Avatar ${av.name}`, proxy.name),
      ),
    );
    return { avatar: av, cells, avg: mean(cells.map((c) => c.rate)) };
  });
  const table =
    renderTable(
      `=== AVATAR ${format.toUpperCase()} — avatar win % vs Medium-piloted ${
        format === 'warchest' ? 'reserve starters' : 'PROXY fleet'
      } · ${seedsPerCell} seeds/cell ===\n` +
        (format === 'warchest'
          ? '    columns: the shipped starter and theme-precon reserve builds; classic rung bands do not apply'
          : '    columns: the five curated Darlings shop precons; classic rung bands do not apply'),
      rows.map((r) => `R${r.avatar.tier} ${r.avatar.name} [${r.avatar.difficulty}]`),
      columns.map((c) => shortName(c.name)),
      rows.map((r) => r.cells),
      (r) => `| avg ${(rows[r].avg * 100).toFixed(0).padStart(3)}%`,
    ) +
    `\nLOSSLESSNESS: games played ${losslessness.gamesPlayed}; games decided ${losslessness.gamesDecided}; draws (turn-limit hits) ${losslessness.draws}; engine exceptions ${losslessness.engineExceptions}.`;
  return { rows, table, flags: [] };
}

export interface CelticFaeBossRow {
  avatar: Avatar;
  cells: CellResult[]; // low, mid, high reference decks
  avg: number;
}

export interface CelticFaeBossMatrixReport {
  rows: CelticFaeBossRow[];
  flags: string[];
  table: string;
}

/**
 * The directed Celtic Fae boss pass: each summit avatar faces three reference
 * power bands, with the avatar's own Hard brain and a neutral Medium proxy on
 * the reference deck. Cell seeds are stable at 30_000 + row*10 + column so a
 * filtered or repeated run samples the same games.
 */
export function runCelticFaeBossMatrix(
  seedsPerCell: number,
  telemetry?: BalanceTelemetryCollector,
): CelticFaeBossMatrixReport {
  const wild = STARTER_DECKS.find((deck) => deck.id === 'starter-wild');
  const harvest = STARTER_DECKS.find((deck) => deck.id === 'starter-harvest');
  const glimmer = THEME_DECKS.find((deck) => deck.id === 'theme-celtic-fae');
  if (!wild || !harvest || !glimmer) throw new Error('Celtic Fae balance references are missing');
  const refs = [
    { label: 'LOW Wild Communion', cards: wild.cards },
    { label: 'MID Grave Harvest', cards: harvest.cards },
    { label: 'HIGH Glimmer Bargain', cards: glimmer.cards },
  ] as const;
  const bosses = [...AVATARS].filter((avatar) => avatar.tier >= 11).sort((a, b) => a.tier - b.tier);
  const rows = bosses.map((avatar, rowIndex) => {
    const cells = refs.map((ref, refIndex) =>
      runCell(
        {
          rowAI: (seed) => buildAI(avatar.difficulty, CARD_DB, seed, avatar.personality),
          colAI: () => new MediumAI(CARD_DB),
          decks: () => [avatar.deck, ref.cards],
        },
        seedsPerCell,
        30_000 + rowIndex * 10 + refIndex,
        undefined,
        cellTelemetry(telemetry, 'cf-bosses', `Avatar ${avatar.name}`, ref.label),
      ),
    );
    return { avatar, cells, avg: mean(cells.map((cell) => cell.rate)) };
  });
  const flags: string[] = [];
  for (const row of rows) {
    const band = RUNG_BANDS[row.avatar.tier] ?? {};
    const tag = `Rung ${row.avatar.tier} ${row.avatar.name}`;
    if (band.maxAvg !== undefined && row.avg > band.maxAvg) {
      flags.push(`${tag}: avg ${(row.avg * 100).toFixed(0)}% ABOVE band max ${band.maxAvg * 100}%`);
    }
    if (band.minAvg !== undefined && row.avg < band.minAvg) {
      flags.push(`${tag}: avg ${(row.avg * 100).toFixed(0)}% BELOW band min ${band.minAvg * 100}%`);
    }
  }
  const table = renderTable(
    `=== CELTIC FAE BOSSES — boss win % vs reference decks · ${seedsPerCell} seeds/cell ===\n` +
      '    LOW = Wild Communion · MID = Grave Harvest · HIGH = Glimmer Bargain; decided games (+draws)',
    rows.map((row) => `R${row.avatar.tier} ${row.avatar.name}`),
    refs.map((ref) => ref.label),
    rows.map((row) => row.cells),
    (index) => `| avg ${(rows[index].avg * 100).toFixed(0).padStart(3)}%`,
  );
  return { rows, flags, table };
}

export interface ArthurianCourtBossRow {
  avatar: Avatar;
  cells: CellResult[]; // low, mid, high reference decks
  avg: number;
}

export interface ArthurianCourtBossMatrixReport {
  rows: ArthurianCourtBossRow[];
  flags: string[];
  table: string;
}

/**
 * The directed Arthurian Court boss pass: each summit avatar faces three
 * reference power bands, with the avatar's own Hard brain and a neutral
 * Medium proxy on the reference deck. Its seed range is separate from the
 * Celtic Fae pass so the two harnesses never share sampled games.
 */
export function runArthurianCourtBossMatrix(
  seedsPerCell: number,
  telemetry?: BalanceTelemetryCollector,
): ArthurianCourtBossMatrixReport {
  const low = STARTER_DECKS.find((deck) => deck.id === 'starter-crimson');
  const mid = STARTER_DECKS.find((deck) => deck.id === 'starter-mandate');
  const questingTable = THEME_DECKS.find((deck) => deck.id === 'theme-arthurian-court');
  if (!low || !mid || !questingTable) throw new Error('Arthurian Court balance references are missing');
  const refs = [
    { label: 'LOW Crimson Muster', cards: low.cards },
    { label: 'MID Shadow Mandate', cards: mid.cards },
    { label: 'HIGH Questing Table', cards: questingTable.cards },
  ] as const;
  const bosses = [...AVATARS].filter((avatar) => avatar.tier >= 13).sort((a, b) => a.tier - b.tier);
  const rows = bosses.map((avatar, rowIndex) => {
    const cells = refs.map((ref, refIndex) =>
      runCell(
        {
          rowAI: (seed) => buildAI(avatar.difficulty, CARD_DB, seed, avatar.personality),
          colAI: () => new MediumAI(CARD_DB),
          decks: () => [avatar.deck, ref.cards],
        },
        seedsPerCell,
        40_000 + rowIndex * 10 + refIndex,
        undefined,
        cellTelemetry(telemetry, 'ac-bosses', `Avatar ${avatar.name}`, ref.label),
      ),
    );
    return { avatar, cells, avg: mean(cells.map((cell) => cell.rate)) };
  });
  const flags: string[] = [];
  for (const row of rows) {
    const band = RUNG_BANDS[row.avatar.tier] ?? {};
    const tag = `Rung ${row.avatar.tier} ${row.avatar.name}`;
    if (band.maxAvg !== undefined && row.avg > band.maxAvg) {
      flags.push(`${tag}: avg ${(row.avg * 100).toFixed(0)}% ABOVE band max ${band.maxAvg * 100}%`);
    }
    if (band.minAvg !== undefined && row.avg < band.minAvg) {
      flags.push(`${tag}: avg ${(row.avg * 100).toFixed(0)}% BELOW band min ${band.minAvg * 100}%`);
    }
  }
  const table = renderTable(
    `=== ARTHURIAN COURT BOSSES - boss win % vs reference decks · ${seedsPerCell} seeds/cell ===\n` +
      '    LOW = Crimson Muster · MID = Shadow Mandate · HIGH = Questing Table; decided games (+draws)',
    rows.map((row) => `R${row.avatar.tier} ${row.avatar.name}`),
    refs.map((ref) => ref.label),
    rows.map((row) => row.cells),
    (index) => `| avg ${(rows[index].avg * 100).toFixed(0).padStart(3)}%`,
  );
  return { rows, flags, table };
}

export interface StarterMatrixReport {
  cells: CellResult[][]; // [row starter][col starter]
  flags: string[];
  table: string;
}

/** Starter-vs-starter mirror matrix, neutral Medium piloting both sides. */
export function runStarterMatrix(
  seedsPerCell: number,
  telemetry?: BalanceTelemetryCollector,
): StarterMatrixReport {
  const cells = STARTER_DECKS.map((rowDeck, r) =>
    STARTER_DECKS.map((colDeck, c) =>
      runCell(
        {
          rowAI: () => new MediumAI(CARD_DB),
          colAI: () => new MediumAI(CARD_DB),
          decks: () => [rowDeck.cards, colDeck.cards],
        },
        seedsPerCell,
        10_000 + r * 10 + c,
        undefined,
        cellTelemetry(telemetry, 'starters', rowDeck.name, colDeck.name),
      ),
    ),
  );
  const flags: string[] = [];
  cells.forEach((row, r) =>
    row.forEach((cell, c) => {
      if (r !== c && (cell.rate >= 0.75 || cell.rate <= 0.25)) {
        flags.push(
          `Lopsided: ${STARTER_DECKS[r].name} vs ${STARTER_DECKS[c].name} = ${(cell.rate * 100).toFixed(0)}% (outside 25..75)`,
        );
      }
    }),
  );
  const table = renderTable(
    `=== STARTER MIRROR — row-deck win %, Medium piloting both sides · ${seedsPerCell} seeds/cell ===`,
    STARTER_DECKS.map((s) => shortName(s.name)),
    STARTER_DECKS.map((s) => shortName(s.name)),
    cells,
    (r) => `| avg ${(mean(cells[r].map((x) => x.rate)) * 100).toFixed(0).padStart(3)}%`,
  );
  return { cells, flags, table };
}

export interface PrefabMatrixReport {
  /** Full 7x7 grid; lower triangle is the mirror of the upper, diagonal null. */
  cells: (CellResult | null)[][];
  /** Per-deck aggregate (wins / decided across its 6 matchups), sorted desc. */
  summary: { name: string; wins: number; decided: number; draws: number; rate: number }[];
  totalGames: number;
  table: string;
}

/**
 * Every prefab deck (all starters + theme decks) in a round-robin, the SAME
 * neutral brain piloting both sides so only deck strength varies. Only the
 * upper triangle is simulated (sides alternate per game, so cell (r,c) already
 * contains the (c,r) information); the lower triangle is its mirror and the
 * diagonal is skipped. Cell seeds are stable at 100_000 + r * 100 + c (moved
 * off 40_000 + r * 10 + c on 2026-07-31: the base collided with the AC-boss
 * matrix, and the 10-stride would alias upper-triangle cells at 13+ decks;
 * prefab numbers measured since then come from fresh seed streams).
 */
export function runPrefabMatrix(
  seedsPerCell: number,
  ai: Difficulty,
  telemetry?: BalanceTelemetryCollector,
): PrefabMatrixReport {
  const decks = [...STARTER_DECKS, ...THEME_DECKS, ...DUAT_ARCHETYPE_DECKS];
  const n = decks.length;
  const cells: (CellResult | null)[][] = decks.map(() => decks.map(() => null));
  for (let r = 0; r < n; r++) {
    for (let c = r + 1; c < n; c++) {
      process.stderr.write(`  cell ${decks[r].name} vs ${decks[c].name} (${seedsPerCell} games)...\n`);
      const cell = runCell(
        {
          rowAI: (seed) => buildAI(ai, CARD_DB, seed),
          colAI: (seed) => buildAI(ai, CARD_DB, seed),
          decks: () => [decks[r].cards, decks[c].cards],
        },
        seedsPerCell,
        100_000 + r * 100 + c,
        undefined,
        cellTelemetry(telemetry, 'prefabs', decks[r].name, decks[c].name),
      );
      cells[r][c] = cell;
      const decidedMirror = cell.rowWins + cell.colWins;
      cells[c][r] = {
        rowWins: cell.colWins,
        colWins: cell.rowWins,
        draws: cell.draws,
        games: cell.games,
        rate: decidedMirror === 0 ? 0 : cell.colWins / decidedMirror,
      };
    }
  }

  const summary = decks
    .map((deck, i) => {
      let wins = 0;
      let decided = 0;
      let draws = 0;
      for (let j = 0; j < n; j++) {
        const cell = cells[i][j];
        if (!cell) continue;
        wins += cell.rowWins;
        decided += cell.rowWins + cell.colWins;
        draws += cell.draws;
      }
      return { name: deck.name, wins, decided, draws, rate: decided === 0 ? 0 : wins / decided };
    })
    .sort((a, b) => b.rate - a.rate);

  const totalGames = (n * (n - 1) / 2) * seedsPerCell;
  // First word, not shortName (last word): "Crimson Muster" and "Valhalla's
  // Muster" would otherwise both label as "Muster".
  const labels = decks.map((d) => d.name.split(' ')[0]);
  const labelW = Math.max(...labels.map((l) => l.length)) + 2;
  const lines: string[] = [
    `=== PREFAB ROUND-ROBIN — row-deck win %, neutral ${ai} piloting both sides · ${seedsPerCell} seeds/cell ===\n` +
      '    cell = row win % of decided games (decided count, +draws); diagonal skipped',
  ];
  lines.push(''.padEnd(labelW) + labels.map((l) => l.padEnd(CELL_W)).join(' '));
  cells.forEach((row, r) => {
    lines.push(
      labels[r].padEnd(labelW) +
        row.map((cell) => (cell ? pctCell(cell) : '--'.padStart(4).padEnd(CELL_W))).join(' '),
    );
  });
  lines.push('');
  lines.push('PER-DECK AGGREGATE (wins / decided across all matchups):');
  for (const s of summary) {
    lines.push(
      `  ${s.name.padEnd(labelW + 8)} ${(s.rate * 100).toFixed(1).padStart(5)}%  (${s.wins}/${s.decided}${s.draws > 0 ? ` +${s.draws}d` : ''})`,
    );
  }
  lines.push(`NOTE: ${totalGames} total games across ${n * (n - 1) / 2} cells.`);
  return { cells, summary, totalGames, table: lines.join('\n') };
}

export interface ReserveMatrixReport {
  /** Full grid; lower triangle mirrors the simulated upper triangle. */
  cells: (CellResult | null)[][];
  summary: { name: string; wins: number; decided: number; draws: number; rate: number }[];
  totalGames: number;
  losslessness: LosslessnessCounters;
  table: string;
}

function newLosslessnessCounters(): LosslessnessCounters {
  return { gamesPlayed: 0, gamesDecided: 0, draws: 0, engineExceptions: 0 };
}

/** Shared reserve-format round-robin with mandatory completion accounting. */
function runReserveMatrix(
  title: string,
  format: 'warchest' | 'darlings',
  decks: readonly ReserveMatrixDeck[],
  seedsPerCell: number,
  ai: Difficulty,
  cellBase: number,
  telemetry?: BalanceTelemetryCollector,
  options?: { startingHandSize?: number; telemetryMatrix?: string },
): ReserveMatrixReport {
  const n = decks.length;
  const cells: (CellResult | null)[][] = decks.map(() => decks.map(() => null));
  const losslessness = newLosslessnessCounters();
  for (let r = 0; r < n; r++) {
    for (let c = r + 1; c < n; c++) {
      process.stderr.write(`  cell ${decks[r].name} vs ${decks[c].name} (${seedsPerCell} games)...\n`);
      const cell = runCell(
        {
          rowAI: (seed) => buildAI(ai, CARD_DB, seed),
          colAI: (seed) => buildAI(ai, CARD_DB, seed),
          decks: () => [decks[r].cards, decks[c].cards],
          format,
          reserves: () => [decks[r].landReserve, decks[c].landReserve],
          ...(format === 'darlings'
            ? { darlings: () => [decks[r].darlingId, decks[c].darlingId] as [string | null, string | null] }
            : {}),
          ...(options?.startingHandSize === undefined
            ? {}
            : { startingHandSize: options.startingHandSize }),
        },
        seedsPerCell,
        cellBase + r * 100 + c,
        losslessness,
        cellTelemetry(telemetry, options?.telemetryMatrix ?? format, decks[r].name, decks[c].name),
      );
      cells[r][c] = cell;
      const decidedMirror = cell.rowWins + cell.colWins;
      cells[c][r] = {
        rowWins: cell.colWins,
        colWins: cell.rowWins,
        draws: cell.draws,
        games: cell.games,
        rate: decidedMirror === 0 ? 0 : cell.colWins / decidedMirror,
      };
    }
  }

  const totalGames = (n * (n - 1) / 2) * seedsPerCell;
  if (
    losslessness.gamesPlayed !== totalGames ||
    losslessness.gamesDecided + losslessness.draws !== losslessness.gamesPlayed ||
    losslessness.engineExceptions !== 0
  ) {
    throw new Error(
      `${title} losslessness accounting failed: played ${losslessness.gamesPlayed}/${totalGames}, decided ${losslessness.gamesDecided}, draws ${losslessness.draws}, engine exceptions ${losslessness.engineExceptions}`,
    );
  }

  const summary = decks
    .map((deck, i) => {
      let wins = 0;
      let decided = 0;
      let draws = 0;
      for (let j = 0; j < n; j++) {
        const cell = cells[i][j];
        if (!cell) continue;
        wins += cell.rowWins;
        decided += cell.rowWins + cell.colWins;
        draws += cell.draws;
      }
      return { name: deck.name, wins, decided, draws, rate: decided === 0 ? 0 : wins / decided };
    })
    .sort((a, b) => b.rate - a.rate || a.name.localeCompare(b.name));

  // Full names stay in the aggregate below; compact first words keep the
  // fixed-width cell grid readable in a terminal.
  const labels = decks.map((deck) => deck.name.split(' ')[0]);
  const labelW = Math.max(...labels.map((label) => label.length)) + 2;
  const lines: string[] = [
    `=== ${title} ROUND-ROBIN - row-deck win %, neutral ${ai} piloting both sides · ${seedsPerCell} seeds/cell ===\n` +
      '    cell = row win % of decided games (decided count, +draws); diagonal skipped',
  ];
  lines.push(''.padEnd(labelW) + labels.map((label) => label.padEnd(CELL_W)).join(' '));
  cells.forEach((row, r) => {
    lines.push(
      labels[r].padEnd(labelW) +
        row.map((cell) => (cell ? pctCell(cell) : '--'.padStart(4).padEnd(CELL_W))).join(' '),
    );
  });
  lines.push('');
  lines.push('PER-DECK AGGREGATE (wins / decided across all matchups):');
  for (const entry of summary) {
    lines.push(
      `  ${entry.name.padEnd(labelW + 8)} ${(entry.rate * 100).toFixed(1).padStart(5)}%  (${entry.wins}/${entry.decided}${entry.draws > 0 ? ` +${entry.draws}d` : ''})`,
    );
  }
  lines.push(`NOTE: ${totalGames} total games across ${n * (n - 1) / 2} cells.`);
  lines.push(
    `LOSSLESSNESS: games played ${losslessness.gamesPlayed}; games decided ${losslessness.gamesDecided}; draws (turn-limit hits) ${losslessness.draws}; engine exceptions ${losslessness.engineExceptions}.`,
  );
  return { cells, summary, totalGames, losslessness, table: lines.join('\n') };
}

/** Starter-derived Warchest field, passed through real reserve validation before play. */
export function runWarchestMatrix(
  seedsPerCell: number,
  ai: Difficulty,
  telemetry?: BalanceTelemetryCollector,
  startingHandSize: number = WARCHEST_HAND_SIZE,
): ReserveMatrixReport {
  return runReserveMatrix('WARCHEST', 'warchest', buildReserveMatrixFleets().warchest, seedsPerCell, ai, 80_000, telemetry, {
    startingHandSize,
  });
}

// The 50-card configs retired at the 2026-08-07 parameter flip: canonical
// lists now author at WARCHEST_DECK_SIZE=40, so a 50-card target is no longer
// buildable. The gate's 50-vs-40 evidence lives in the dated workbench JSONs.
export type WarchestTuningConfigKey =
  | '40-5-nocap'
  | '40-5-cap2'
  | '40-4-nocap'
  | '40-4-cap2';

export interface WarchestTuningConfig {
  key: WarchestTuningConfigKey;
  deckSize: 40;
  startingHandSize: 4 | 5;
  maxReserveColors?: 2;
  cellBase: number;
}

export const WARCHEST_TUNING_CONFIGS: readonly WarchestTuningConfig[] = [
  { key: '40-5-nocap', deckSize: 40, startingHandSize: 5, cellBase: 140_000 },
  { key: '40-5-cap2', deckSize: 40, startingHandSize: 5, maxReserveColors: 2, cellBase: 150_000 },
  { key: '40-4-nocap', deckSize: 40, startingHandSize: 4, cellBase: 160_000 },
  { key: '40-4-cap2', deckSize: 40, startingHandSize: 4, maxReserveColors: 2, cellBase: 170_000 },
];

export interface WarchestTuningArtifact {
  schemaVersion: 1;
  mode: 'warchest-tuning';
  date: string;
  config: WarchestTuningConfig;
  seedsPerCell: number;
  ai: Difficulty;
  field: {
    included: {
      id: string;
      name: string;
      kind: 'roster' | 'probe';
      colors: readonly string[];
      cards: string[];
      landReserve: string[];
    }[];
    excluded: WarchestTuningField['excluded'];
    trims: WarchestTuningField['trimmed'];
  };
  results: Pick<ReserveMatrixReport, 'summary' | 'totalGames' | 'losslessness'>;
  telemetry: BalanceTelemetryJson;
}

export interface WarchestTuningRun {
  config: WarchestTuningConfig;
  field: WarchestTuningField;
  report: ReserveMatrixReport;
  artifact: WarchestTuningArtifact;
  table: string;
}

function renderWarchestTuningHeadlines(
  report: ReserveMatrixReport,
  telemetry: BalanceTelemetryJson,
): string {
  const byName = new Map(telemetry.decks.map((deck) => [deck.deckName, deck]));
  const lines = [
    'TUNING HEADLINES (per-deck means):',
    '  deck                              win% games cleanup clog turns cleanup-fuel stranded mulligans',
  ];
  for (const result of report.summary) {
    const deck = byName.get(result.name);
    if (!deck) throw new Error(`Missing tuning telemetry for ${result.name}`);
    lines.push(
      `  ${result.name.slice(0, 32).padEnd(32)} ` +
      `${(result.rate * 100).toFixed(1).padStart(5)} ` +
      `${String(deck.games).padStart(5)} ` +
      `${deck.meanCleanupDiscards.toFixed(2).padStart(7)} ` +
      `${deck.meanHandCloggedTurns.toFixed(2).padStart(4)} ` +
      `${deck.meanTurns.toFixed(1).padStart(5)} ` +
      `${(deck.graveyardFuelFromCleanupShare * 100).toFixed(1).padStart(11)}% ` +
      `${(deck.colorStrandedTurnsRate * 100).toFixed(1).padStart(7)}% ` +
      `${deck.meanMulligans.toFixed(2).padStart(9)}`,
    );
  }
  return lines.join('\n');
}

/** Run one single-threaded, telemetry-mandatory tuning config. */
export function runWarchestTuningConfig(
  config: WarchestTuningConfig,
  seedsPerCell: number,
  ai: Difficulty,
  date: string,
): WarchestTuningRun {
  const field = buildWarchestTuningField(config.deckSize, config.maxReserveColors);
  const telemetry = new BalanceTelemetryCollector();
  const report = runReserveMatrix(
    `WARCHEST TUNING ${config.key}`,
    'warchest',
    field.decks,
    seedsPerCell,
    ai,
    config.cellBase,
    telemetry,
    { startingHandSize: config.startingHandSize, telemetryMatrix: config.key },
  );
  const telemetryJson = telemetry.toJSON();
  const artifact: WarchestTuningArtifact = {
    schemaVersion: 1,
    mode: 'warchest-tuning',
    date,
    config: { ...config },
    seedsPerCell,
    ai,
    field: {
      included: field.decks.map((deck) => ({
        id: deck.id,
        name: deck.name,
        kind: deck.id.startsWith('warchest-probe-') ? 'probe' : 'roster',
        colors: [...deck.colors],
        cards: deck.cards.slice(),
        landReserve: deck.landReserve.slice(),
      })),
      excluded: structuredClone(field.excluded),
      trims: structuredClone(field.trimmed),
    },
    results: {
      summary: structuredClone(report.summary),
      totalGames: report.totalGames,
      losslessness: { ...report.losslessness },
    },
    telemetry: telemetryJson,
  };
  return {
    config,
    field,
    report,
    artifact,
    table: `${report.table}\n\n${renderWarchestTuningHeadlines(report, telemetryJson)}`,
  };
}

/** Deterministic color-spread Darlings field, passed through real reserve validation before play. */
export function runDarlingsMatrix(
  seedsPerCell: number,
  ai: Difficulty,
  telemetry?: BalanceTelemetryCollector,
  // Ratified 2026-08-08 from the 5-vs-7 measurement: Darlings deals the same
  // 5-card reserve opener as Warchest. --hand-size still overrides for sims.
  startingHandSize: number = WARCHEST_HAND_SIZE,
): ReserveMatrixReport {
  return runReserveMatrix('DARLINGS', 'darlings', buildReserveMatrixFleets().darlings, seedsPerCell, ai, 90_000, telemetry, {
    startingHandSize,
  });
}

/** Curated five-Darling shop field, retaining the reviewed singleton deck identities. */
/**
 * Every deck a player can own, head to head in Warchest (5 starters + 6 theme
 * precons, reserve builds). The avatar ladder's per-column averages conflate
 * deck power with avatar power; this isolates deck power so the migration's
 * card-quality work targets the right lists.
 */
export function runPlayerDeckMatrix(
  seedsPerCell: number,
  ai: Difficulty,
  telemetry?: BalanceTelemetryCollector,
): ReserveMatrixReport {
  const decks: ReserveMatrixDeck[] = [...STARTER_DECKS, ...THEME_DECKS].map((deck) => {
    if (!deck.reserveCards || !deck.landReserve) {
      throw new Error(`Deck ${deck.id} has no reserve build; regenerate src/data/starterDecks.ts`);
    }
    const colors = (['W', 'U', 'B', 'R', 'G'] as const).filter((color) =>
      deck.reserveCards!.some((id) => CARD_DB[id]?.colors.includes(color)),
    );
    return {
      id: deck.id,
      name: deck.name,
      colors,
      cards: deck.reserveCards,
      landReserve: deck.landReserve,
      darlingId: null,
    };
  });
  return runReserveMatrix('PLAYER DECKS (WARCHEST)', 'warchest', decks, seedsPerCell, ai, 210_000, telemetry, {
    startingHandSize: WARCHEST_HAND_SIZE,
  });
}

export function runDarlingsPreconMatrix(
  seedsPerCell: number,
  ai: Difficulty,
  telemetry?: BalanceTelemetryCollector,
): ReserveMatrixReport {
  return runReserveMatrix('DARLINGS PRECONS', 'darlings', ALL_DARLINGS_PRECONS, seedsPerCell, ai, 110_000, telemetry);
}

export interface DifficultyMatrixReport {
  cells: CellResult[][]; // [row difficulty][col difficulty]
  flags: string[];
  table: string;
}

const DIFFS: readonly Difficulty[] = ['easy', 'medium', 'hard'];

/**
 * Easy/Medium/Hard round-robin on a fixed deck pair. Decks AND sides alternate
 * across seeds (the winrate.test.ts idiom) so neither brain owns the better
 * deck.
 */
export function runDifficultyMatrix(
  seedsPerCell: number,
  telemetry?: BalanceTelemetryCollector,
): DifficultyMatrixReport {
  const deckA = STARTER_DECKS[0].cards; // Crimson Muster
  const deckB = STARTER_DECKS[1].cards; // Wild Communion
  const cells = DIFFS.map((rowDiff, r) =>
    DIFFS.map((colDiff, c) =>
      runCell(
        {
          rowAI: (seed) => buildAI(rowDiff, CARD_DB, seed),
          colAI: (seed) => buildAI(colDiff, CARD_DB, seed),
          decks: (i) => (i % 4 < 2 ? [deckA, deckB] : [deckB, deckA]),
        },
        seedsPerCell,
        20_000 + r * 10 + c,
        undefined,
        cellTelemetry(
          telemetry,
          'difficulty',
          `${rowDiff} (alternating starters)`,
          `${colDiff} (alternating starters)`,
        ),
      ),
    ),
  );
  const flags: string[] = [];
  for (let hi = 1; hi < DIFFS.length; hi++) {
    for (let lo = 0; lo < hi; lo++) {
      if (cells[hi][lo].rate < 0.5) {
        flags.push(
          `Inversion: ${DIFFS[hi]} beats ${DIFFS[lo]} only ${(cells[hi][lo].rate * 100).toFixed(0)}% on this deck pair`,
        );
      }
    }
  }
  const table = renderTable(
    `=== DIFFICULTY ROUND-ROBIN — row brain win % · ${STARTER_DECKS[0].name} / ${STARTER_DECKS[1].name} (alternating) · ${seedsPerCell} seeds/cell ===`,
    DIFFS.map((d) => d),
    DIFFS.map((d) => d),
    cells,
  );
  return { cells, flags, table };
}

export interface TierRow {
  tier: TowerTier;
  cells: CellResult[]; // one same-deck mirror per starter, STARTER_DECKS order
  avg: number;
}

export interface TierMatrixReport {
  rows: TierRow[];
  flags: string[];
  table: string;
}

const TOWER_TIERS: readonly TowerTier[] = [1, 2, 3, 4, 5, 6];
const MIN_TIER_GAP = 0.04;

export function tierMonotonicityFlags(
  rows: readonly Pick<TierRow, 'tier' | 'avg'>[],
): string[] {
  const flags: string[] = [];
  for (let i = 1; i < rows.length; i++) {
    const previous = rows[i - 1];
    const current = rows[i];
    // Keep an exact 4pp boundary from failing on binary floating-point drift.
    if (current.avg - previous.avg < MIN_TIER_GAP - 1e-12) {
      flags.push(
        `Tier separation: T${current.tier} avg ${(current.avg * 100).toFixed(1)}% is less than 4pp above T${previous.tier} avg ${(previous.avg * 100).toFixed(1)}%`,
      );
    }
  }
  return flags;
}

/**
 * The reserve mirror columns the tier and probe ladders both measure against:
 * each reference starter's shipped Warchest build, piloted by both seats.
 */
function tierMirrorColumns(): { name: string; cards: string[]; landReserve: string[] }[] {
  return STARTER_DECKS.map((starter) => {
    if (!starter.reserveCards || !starter.landReserve) {
      throw new Error(`Starter ${starter.id} has no reserve build; regenerate src/data/starterDecks.ts`);
    }
    return { name: starter.name, cards: starter.reserveCards, landReserve: starter.landReserve };
  });
}

/**
 * One row of the ladder: a (brain, noise) dial vs a neutral Medium proxy
 * across all five reference starters. Same-deck mirrors isolate the strength
 * dial from prefab deck power; runCell alternates sides and supplies stable
 * per-cell seeds.
 *
 * Reserve-native since classic retired (2026-08-10) — the same defect the
 * floor matrix had. Pricing a tier on decks the game no longer plays would
 * calibrate the whole tower against a dead format.
 */
function runDialRow(
  brain: Difficulty,
  noise: number,
  seedsPerCell: number,
  seedBase: number,
  label: string,
  telemetry: BalanceTelemetryCollector | undefined,
  telemetryMatrix: string,
  search?: HardSearchOptions,
): CellResult[] {
  return tierMirrorColumns().map((starter, starterIndex) =>
    runCell(
      {
        rowAI: (seed) => buildDialAI(brain, noise, CARD_DB, seed, DEFAULT_PERSONALITY, search),
        colAI: () => new MediumAI(CARD_DB, DEFAULT_PERSONALITY),
        decks: () => [starter.cards, starter.cards],
        format: 'warchest',
        reserves: () => [starter.landReserve, starter.landReserve],
        startingHandSize: WARCHEST_HAND_SIZE,
      },
      seedsPerCell,
      seedBase + starterIndex,
      undefined,
      cellTelemetry(telemetry, telemetryMatrix, `${label}: ${starter.name}`, starter.name),
    ),
  );
}

export function runTierMatrix(
  seedsPerCell: number,
  telemetry?: BalanceTelemetryCollector,
): TierMatrixReport {
  const rows = TOWER_TIERS.map((tier) => {
    const def = TIER_DEFS[tier];
    const cells = runDialRow(
      def.brain,
      def.noise,
      seedsPerCell,
      50_000 + tier * 10,
      `Tier ${tier}`,
      telemetry,
      'tiers',
      def.search,
    );
    return { tier, cells, avg: mean(cells.map((cell) => cell.rate)) };
  });

  const flags = tierMonotonicityFlags(rows);

  const matrix = renderTable(
    `=== TOWER TIERS - tier win % vs neutral Medium mirror \u00b7 ${seedsPerCell} seeds/cell ===\n` +
      '    each tier and proxy pilot the same named starter; decided games (+draws)',
    rows.map((row) => {
      const def = TIER_DEFS[row.tier];
      return `T${row.tier} [${def.brain}${def.search ? ' +search' : ''}, noise ${def.noise}]`;
    }),
    STARTER_DECKS.map((starter) => shortName(starter.name)),
    rows.map((row) => row.cells),
    (index) => `| avg ${(rows[index].avg * 100).toFixed(1).padStart(5)}%`,
  );
  const table =
    matrix +
    `\n\nMONOTONICITY: ${flags.length === 0 ? 'PASS (every adjacent tier gains at least 4pp)' : `FAIL (${flags.length} adjacent separation${flags.length === 1 ? '' : 's'} below 4pp)`}`;
  return { rows, flags, table };
}

/**
 * A SCRATCH PAD of candidate (brain, noise) dials, deliberately outside
 * `TIER_DEFS` so nobody has to temporarily edit the shipped ladder to measure
 * one. Findings graduate into `src/ai/tiers.ts`; this list is expected to be
 * rewritten for whatever question is open.
 *
 * ANSWERED (2026-10-23, the 2.0 retune at 25 life). The dials below priced
 * T5 below its 0.12 (which read under T4 on the floors) and the Duel any Deck
 * search levels as a harder T6: hard/0.06 66.3, expert/0 80.8, expert/0.12
 * 65.5, master/0 86.8. T5 took 0.06; T6 took expert/0 after the owner's
 * human check (top floors too easy). src/ai/tiers.ts.
 *
 * ANSWERED (2026-08-10). The earlier dials were the last question: after the T3
 * retune the widest floor gap was T2 -> T3, and T2 is `easy/0.10`. Result:
 * easy/0 26.3, easy/0.05 26.7, medium/0.25 25.3. The easy brain's whole top
 * end spans 0.4pp, so T2 has NO headroom, and noising medium drops it below
 * easy rather than between. The gap is the easy->medium brain boundary and no
 * noise value closes it. Full reasoning in src/ai/tiers.ts.
 *
 * READ THESE AS A PLATEAU ESTIMATE, NOT A RANKING. The 2026-07-20 classic log
 * recorded medium 0.20 measuring ABOVE 0.05 (43.0 vs 40.1 at 40 seeds), an
 * inversion from sampling noise. Do not pick between dials on a sub-3pp
 * difference; ~2.4pp per-row SE at 80 seeds means a 3pp split is one sigma.
 */
const TIER_PROBE_DIALS: readonly {
  label: string;
  brain: Difficulty;
  noise: number;
  search?: HardSearchOptions;
}[] = [
  { label: 'hard/0.06', brain: 'hard', noise: 0.06 },
  { label: 'expert/0', brain: 'hard', noise: 0, search: LADDER_SEARCH.expert },
  { label: 'expert/0.12', brain: 'hard', noise: 0.12, search: LADDER_SEARCH.expert },
  { label: 'master/0', brain: 'hard', noise: 0, search: LADDER_SEARCH.master },
]

export interface TierProbeReport {
  rows: { label: string; cells: CellResult[]; avg: number }[];
  flags: string[];
  table: string;
}

/**
 * Price candidate tier dials on the same harness the shipped ladder uses, so
 * a probe row and a `--tiers` row are directly comparable.
 */
export function runTierProbeMatrix(
  seedsPerCell: number,
  telemetry?: BalanceTelemetryCollector,
): TierProbeReport {
  const rows = TIER_PROBE_DIALS.map((dial, index) => {
    const cells = runDialRow(
      dial.brain,
      dial.noise,
      seedsPerCell,
      60_000 + index * 10,
      dial.label,
      telemetry,
      'tier-probe',
      dial.search,
    );
    return { label: dial.label, cells, avg: mean(cells.map((cell) => cell.rate)) };
  });
  const table = renderTable(
    `=== TIER PROBE - candidate dial win % vs neutral Medium mirror · ${seedsPerCell} seeds/cell ===\n` +
      '    reserve-native same-deck mirrors; candidates are NOT shipped tiers',
    rows.map((row) => row.label.padEnd(11)),
    STARTER_DECKS.map((starter) => shortName(starter.name)),
    rows.map((row) => row.cells),
    (index) => `| avg ${(rows[index].avg * 100).toFixed(1).padStart(5)}%`,
  );
  return { rows, flags: [], table };
}

export interface FloorRow {
  floor: number;
  tier: TowerTier;
  cells: CellResult[]; // one per starter, STARTER_DECKS order
  avg: number;
}

export interface FloorMatrixReport {
  rows: FloorRow[];
  flags: string[];
  table: string;
}

/**
 * Floor guidance bands for the ROTATING tower (1.3 Pillar 1): a floor's
 * difficulty is its TIER strength marginalized over the whole avatar roster
 * (the daily shuffle can put any avatar on any floor), so rows here average
 * the roster rather than pin one avatar. Within-tier floors are statistically
 * identical by construction (same tier, same roster marginal); bands gate the
 * TIER plateaus and are wide on purpose - regressions, not tuning jitter.
 *
 * MEASURED BASELINE - 2026-08-10, `npx tsx scripts/balance-matrix.ts --floors
 * --seeds 80` (20 floors x 5 starters, roster round-robin, 8,000 games), the
 * FIRST reserve-native floor measurement, taken the day classic retired:
 *   T1 floors 1-3:   17.8 / 21.3 / 22.0        avg 20.4
 *   T2 floors 4-6:   27.8 / 26.5 / 24.5        avg 26.3
 *   T3 floors 7-9:   35.5 / 34.0 / 31.8        avg 33.8   <- superseded below
 *   T4 floors 10-12: 52.8 / 52.3 / 55.0        avg 53.4
 *   T5 floors 13-15: 61.5 / 59.0 / 58.5        avg 59.7
 *   T6 floors 16-20: 72.0 / 75.8 / 74.5 / 73.8 / 71.0   avg 73.4
 *
 * RE-MEASURED 2026-08-10 after the T3 retune (medium/0.32 -> 0.15, applied to
 * fix a monotonicity FAILURE where T3 had collapsed onto T2 - see
 * src/ai/tiers.ts). Same command, FLAGS none. Only the T3 rows moved:
 *   T3 floors 7-9:   44.3 / 43.5 / 44.8        avg 44.2
 *
 * RE-MEASURED AGAIN 2026-08-12, after the land-fetch redesign put ramp cards
 * (extraLandDrop) back into legal decks and the deterministic converter pulled
 * four of them into the avatar builds. Same command, FLAGS none:
 *   T1 18.0 · T2 24.9 · T3 45.2 · T4 53.9 · T5 62.9 · T6 72.0
 *   gaps +6.9 / +20.3 / +8.7 / +9.0 / +9.1
 *
 * THE RAMP WIDENED THE WALL. The T2->T3 step went 17.9 -> 20.3pp, worse than
 * the 19.6 this whole investigation started from - because the EASY brain does
 * not exploit an extra land drop while medium and hard do. Every OTHER gap
 * tightened to 6.9-9.1, so the ladder is now "flat easy stretch, one wall,
 * then a smooth climb". This is more evidence for the structural finding in
 * src/ai/tiers.ts: the easy->medium boundary is the discontinuity, and any
 * mechanic that rewards good play will widen it rather than close it.
 *
 * HONEST READ: the retune fixed the collapse but did NOT fix the cliff, it
 * RELOCATED it. Floor-plateau gaps went
 *   before  +5.9 / +7.5 / +19.6 / +6.3 / +13.7   (widest at T3->T4)
 *   after   +5.9 / +17.9 / +9.2 / +6.3 / +13.7   (widest now at T2->T3)
 * so the widest step only improved 19.6 -> 17.9 and moved from floors 9->10 to
 * floors 6->7. The tier ladder itself is now even (tiers harness: 14.0 / 26.5 /
 * 35.8 / 49.5 / 64.3 / 77.8, gaps 9.3-14.8, MONOTONICITY PASS); the remaining
 * lumpiness is specific to the FLOORS harness, where T1 and T2 compress
 * (tiers 14.0/26.5 vs floors 20.4/26.3) because the rotating avatar decks lift
 * the easy-brain floors more than the starter mirrors do. The next lever is
 * therefore T2, not T3.
 * FLAGS none. Clean tier plateaus, monotonic, every adjacent gap >= 4pp
 * (smallest T1->T2 +5.9pp); ~2.4pp SE per row avg (400 games).
 *
 * THE TOWER SURVIVED THE FORMAT CHANGE. Against the prior classic baselines
 * (2026-07-24 for T1-T5, the 2026-07-31 W7 re-baseline for T6) every tier
 * moved less than 3.5pp: T1 -2.9, T2 -3.2, T3 +0.0, T4 +2.8, T5 -1.1,
 * T6 +3.4. The owner's standing pre-authorization for a DOWNWARD floor
 * re-centre was therefore NOT spent - re-centring a ladder this stable would
 * have moved numbers nothing measured. Two shape observations that are not
 * band violations and remain open: the T3->T4 step is a +19.6pp cliff at
 * floors 9->10 (medium/0.32 -> medium/0, the widest gap on the ladder), and
 * Shadow Mandate is the weakest player column throughout (66-90% against
 * T4+), consistent with its 36.3 in the head-to-head table.
 *
 * Bands are unchanged and still hold with margin; they gate regressions, not
 * tuning jitter. Floors 19-20 gained bands here - the roster reached 20
 * avatars, so runFloorMatrix generates 20 floors, but FLOOR_BANDS stopped at
 * 18 and left the two summit floors ungated.
 *
 * ===========================================================================
 * RE-MEASURED 2026-08-23 - THE END-OF-SET 1.6 FLOOR RE-BASELINE.
 * ===========================================================================
 * `--floors --seeds 80`, 22 floors x 5 starters = 8,800 games, 1,217s, run
 * after BOTH summit hand tunes (rung 16 The Bride and rung 21 Anubis). This
 * matrix rotates every avatar's reserveDeck, so both tunes move every floor's
 * sample - by about a ninth of its games each, which is why the movement is
 * small and even:
 *   T1 floors 1-3:   18.3 / 20.8 / 22.0        avg 20.4
 *   T2 floors 4-6:   25.7 / 29.5 / 25.0        avg 26.7
 *   T3 floors 7-9:   41.0 / 42.0 / 43.5        avg 42.2
 *   T4 floors 10-12: 48.3 / 54.0 / 52.0        avg 51.4
 *   T5 floors 13-15: 60.7 / 61.7 / 57.8        avg 60.1
 *   T6 floors 16-22: 69.3 / 71.8 / 72.3 / 73.3 / 71.8 / 74.3 / 71.0  avg 72.0
 * Plateau gaps +6.3 / +15.5 / +9.2 / +8.7 / +11.9. FLAGS none. The T2->T3 step
 * is still the widest on the ladder - the easy->medium discontinuity recorded
 * in src/ai/tiers.ts, unchanged in character since 2026-08-12.
 *
 * No band moved. Against the pre-tune run earlier the same day every floor
 * shifted under 1.5pp (largest: F14 -1.0, F20 +1.0), and against 2026-08-12
 * every TIER moved under 3pp. The tower has now absorbed a set launch, a
 * companion wave, a 68-card health triage and two summit tunes without a
 * downward re-centre being spent.
 *
 * ===========================================================================
 * RE-MEASURED 2026-09-21 - THE 1.8 QC-DAY FLOOR READING (release tip 7ce84b2).
 * ===========================================================================
 * `--floors --seeds 80`, 26 floors x 5 starters = 10,400 games, 2,050s, one
 * turn-limit draw. The first floor measurement since the 1.6 cut; neither the
 * 1.7 cut nor any 1.8 tune re-ran it, and tests/ai/balance.test.ts is
 * `describe.skip` (a manual tool), so nothing in CI watches these bands.
 *   T1 floors 1-3:   14.3 / 15.8 / 16.5        avg 15.5
 *   T2 floors 4-6:   20.5 / 20.3 / 21.3        avg 20.7
 *   T3 floors 7-9:   39.8 / 38.5 / 40.3        avg 39.5
 *   T4 floors 10-12: 49.5 / 50.0 / 49.3        avg 49.6
 *   T5 floors 13-15: 51.2 / 57.5 / 51.7        avg 53.5
 *   T6 floors 16-26: 64.8 / 64.5 / 63.0 / 65.5 / 66.1 / 67.3 / 64.3 / 63.5 /
 *                    65.5 / 63.5 / 67.0        avg 65.0
 * Plateau gaps +5.2 / +18.8 / +10.1 / +3.9 / +11.5. FLAGS: floors 16-22 read
 * under the T6 band minimum of 68 (the manual test tolerates 63, and floor 18
 * reads exactly 63.0). T4->T5 is +3.9, under the 4-point spacing this block
 * has held itself to.
 *
 * WHEN IT MOVED: the same command on the v1.7.2 tag (24 floors) reads
 *   T1 16.6 · T2 22.2 · T3 37.5 · T4 43.8 · T5 51.8 · T6 66.2
 * with its own flags on floors 4, 13, 17, 18, 19 and 21. So T6 fell from
 * 72.0 to 66 DURING 1.7 and nobody measured it; 1.8 moved T6 by -1.2, which
 * is inside noise, and lifted the middle (T3 +2.0, T4 +5.8, T5 +1.7). 1.8 did
 * not soften the tower. What 1.7 changed under this matrix: two more avatars
 * in the rotation, the 49-card redundancy recost, and the Medium proxy in the
 * player's seat learning marks; which of those carried the six points was not
 * isolated on QC day.
 *
 * THE T6 BAND WAS RE-CENTRED THE SAME DAY (owner-authorized, the ruling the
 * paragraph above asked for): .68 -> .585, the tier average 65.0 minus the
 * 6.5pp noise band rounded down, and floors 23-26 got the same row, their
 * first. A band the tower has not met for two releases guards nothing; this
 * one guards the tower that ships. The alternative, tuning T6 back up toward
 * 72 through src/ai/tiers.ts, was NOT taken for 1.8: it would move every duel
 * on the top eleven floors a week before the cut, and the drop is the Medium
 * proxy in the player's seat getting smarter, not the tower getting easier
 * for a human. If 1.9 wants the summit harder, that is the lever, measured
 * against a human. T1-T5 rows are untouched: all hold with margin (closest:
 * F5 at 20.3 against .2).
 *
 * RE-MEASURED 2026-10-23 AT 25 LIFE (the 2.0 P14 retune, release/2.0
 * 1e91e50), `--floors --seeds 80`, 11,200 games, 4 draws, no flags:
 *   T1 19.3 · T2 27.1 · T3 44.0 · T4 58.3 · T5 56.7 · T6 71.2
 * T5 read UNDER T4, so T5 went hard/0.12 -> hard/0.06 (src/ai/tiers.ts) and
 * re-read F13 65.3 / F14 66.9 / F15 64.3 (avg 65.5), every other row
 * byte-identical. The T6 plateau on plain hard/0 read F16-28: 70.0 / 70.0 /
 * 74.0 / 72.2 / 70.0 / 67.0 / 74.8 / 69.0 / 69.0 / 71.0 / 72.2 / 73.8 / 72.3
 * (avg 71.2); the owner found the top floors too easy, so T6 took the Expert
 * search and re-read 78.0 / 77.3 / 79.5 / 82.3 / 80.3 / 77.5 / 81.8 / 81.8 /
 * 79.0 / 79.0 / 81.0 / 81.0 / 80.0 (avg 79.9), floors 1-15 byte-identical.
 * Both bands RATCHET UP by the mean - 6.5 rule: T5 .50 -> .59, T6 .585 ->
 * .73 (F17, the low row, keeps 4.3pp).
 *
 * RUN THIS AT EVERY CUT. Nothing in CI does (the vitest wrapper is
 * describe.skip), which is how a six-point drop went unmeasured through a
 * whole release. docs/git-workflow.md carries it on the cut checklist now.
 */
export const FLOOR_BANDS: Readonly<Record<number, RungBand>> = Object.freeze({
  1: { maxAvg: 0.33, cellMax: 0.5 },
  2: { maxAvg: 0.33, cellMax: 0.5 },
  3: { maxAvg: 0.33, cellMax: 0.5 },
  4: { minAvg: 0.2, maxAvg: 0.42 },
  5: { minAvg: 0.2, maxAvg: 0.42 },
  6: { minAvg: 0.2, maxAvg: 0.42 },
  // Re-derived 2026-08-10 with the T3 retune (medium/0.32 -> 0.15), which
  // moved this plateau from 33.8 to 44.2 by design. The old 0.24..0.45 band
  // still passed, but with 0.2pp of headroom against a ~2.4pp per-row SE, so
  // it would have flagged on sampling noise alone. Re-centred on the new
  // measurement at the same width its sibling bands use.
  7: { minAvg: 0.34, maxAvg: 0.53 },
  8: { minAvg: 0.34, maxAvg: 0.53 },
  9: { minAvg: 0.34, maxAvg: 0.53 },
  10: { minAvg: 0.4, maxAvg: 0.62 },
  11: { minAvg: 0.4, maxAvg: 0.62 },
  12: { minAvg: 0.4, maxAvg: 0.62 },
  13: { minAvg: 0.59, maxAvg: 0.72 },
  14: { minAvg: 0.59, maxAvg: 0.72 },
  15: { minAvg: 0.59, maxAvg: 0.72 },
  // Floors 16-18 moved from tier 6 to tier 5 on 2026-12-29 (owner: Hard gets
  // six floors like Easy and Medium; src/ai/tiers.ts), so they take the T5 band.
  // Same seeds, 80 a cell, 32 avatars: 78.2 / 78.8 / 80.5 on tier 6 before,
  // 65.2 / 62.5 / 66.8 on tier 5 after.
  16: { minAvg: 0.59, maxAvg: 0.72 },
  17: { minAvg: 0.59, maxAvg: 0.72 },
  18: { minAvg: 0.59, maxAvg: 0.72 },
  // Floors 19-20 were ungated until 2026-08-10 simply because the roster grew
  // to 20 after these bands were written. Reserve-native measurement at 80
  // seeds: F19 73.8 / F20 71.0, so the same T6 floor keeps 3.0pp+ margin.
  19: { minAvg: 0.73 },
  20: { minAvg: 0.73 },
  // Floors 21-22 RE-BASELINED 2026-08-23, `--floors --seeds 80` (22 floors x
  // 5 starters, 8,800 games, 917s). This retires a PROVISIONAL pair that was
  // a category error: 0.445/0.705 were carried over from ANUBIS's and
  // BASTET's avatar win rates, but this matrix rotates the whole roster
  // (game i uses avatar i mod roster), so floor N has nothing to do with
  // avatar N - floor rows measure the TIER DIAL, not a boss. Floor 22 duly
  // flagged against the borrowed 0.705 on the very first honest run.
  // Measured T6 plateau: F16 69.5 · F17 71.5 · F18 72.5 · F19 72.7 ·
  // F20 70.8 · F21 74.0 · F22 70.5. Floors 21-22 are tier 6 like 16-20, so
  // they take the same plateau band, which keeps 2.5pp of margin at the
  // weakest row against a ~2.4pp per-row SE at 80 seeds.
  21: { minAvg: 0.73 },
  22: { minAvg: 0.73 },
  // Floors 23-26 gated for the first time 2026-09-21 (the roster reached 26
  // on 2026-09-15 and these rows were never written). Same T6 plateau band.
  // Re-measured 2026-09-25 on the 1.8.1 release tip (the paid-Duty AI, the
  // G8 engine fixes), `--floors --seeds 80`, 10,400 games, 2,558s, no flags:
  // T1-T3 14.5-40.5, T4 49.3-49.7, T5 51.5-57.5, and the T6 plateau F16 64.3
  // · F17 64.8 · F18 63.0 · F19 65.8 · F20 66.1 · F21 67.3 · F22 64.3 · F23
  // 63.7 · F24 65.5 · F25 63.5 · F26 67.0, all above 0.585.
  23: { minAvg: 0.73 },
  24: { minAvg: 0.73 },
  25: { minAvg: 0.73 },
  26: { minAvg: 0.73 },
  // Floors 27-28 gated 2026-10-05 (1.9 wave 4; the roster reached 28 with
  // First Dawn). Same T6 plateau band. Measured at the wave-4 end-of-wave tip
  // (cb335b10), `--floors --seeds 80`, 11,200 games, 0 draws, no flags:
  // T1 18.6 · T2 25.2 · T3 41.8 · T4 56.0 · T5 55.2 avg, and the T6 plateau
  // F16 67.5 · F17 67.0 · F18 68.8 · F19 69.5 · F20 67.8 · F21 61.8 · F22 69.8
  // · F23 67.0 · F24 65.3 · F25 66.5 · F26 66.8 · F27 71.8 · F28 68.0. F21,
  // the low row (58.8 at 80 seeds in the wave-4 baseline), re-read 67.0 at
  // 200 seeds. The top tier sits near 66-68 against .585 (owner, Q4: accept;
  // a tier-dial retune is for 1.9.x or 2.0).
  27: { minAvg: 0.73 },
  28: { minAvg: 0.73 },
  // Floors 29-30 gated 2026-12-26 (2.1.0; the roster reached 30 with Pearls
  // and Plunder). Same T6 plateau band. Measured at the 2.1.0 cut, `--floors
  // --seeds 80`, 12,000 games, 2 draws, no flags: T1 17.8-20.5 · T2 21.3-30.0
  // · T3 43.2-45.3 · T4 54.0-59.0 · T5 62.8-68.2, and the T6 plateau F16-F30
  // 76.7-82.0 (F28 the low row, F29 77.0, F30 79.5).
  29: { minAvg: 0.73 },
  30: { minAvg: 0.73 },
  // Floors 31-32 gated 2026-12-29 (The Brass Court's pair, behind its switch).
  // Same T6 plateau band; 80 seeds a cell read F31 79.8 and F32 79.5.
  31: { minAvg: 0.73 },
  32: { minAvg: 0.73 },
});

/**
 * The rotating tower's floor difficulty: floorTier's (brain, noise) piloting
 * the avatar roster round-robin (game i uses avatar i mod roster) vs the
 * Medium-proxied starters. One pass measures the tower as the player meets
 * it: floor strength from the tier dial, deck/personality flavor averaged
 * over the daily shuffle's distribution.
 */
export function runFloorMatrix(
  seedsPerCell: number,
  telemetry?: BalanceTelemetryCollector,
): FloorMatrixReport {
  const roster = [...AVATARS].sort((a, b) => a.tier - b.tier);
  const floors = Array.from({ length: roster.length }, (_, i) => i + 1);
  // Reserve-native since classic retired (2026-08-10): the Tower fields each
  // avatar's designed reserveDeck against the shipped starter reserve builds,
  // which is exactly what DuelScene's gauntlet path now seats. Measuring the
  // classic decks here would price a format the game no longer plays.
  const columns = STARTER_DECKS.map((starter) => {
    if (!starter.reserveCards || !starter.landReserve) {
      throw new Error(`Starter ${starter.id} has no reserve build; regenerate src/data/starterDecks.ts`);
    }
    return { name: starter.name, cards: starter.reserveCards, landReserve: starter.landReserve };
  });
  const rows: FloorRow[] = floors.map((floor) => {
    const tier = floorTier(floor);
    const cells = columns.map((starter, sIdx) =>
      runCell(
        {
          rowAI: (seed, gameIndex) =>
            buildTierAI(tier, CARD_DB, seed, roster[gameIndex % roster.length].personality),
          colAI: () => new MediumAI(CARD_DB),
          decks: (i) => [roster[i % roster.length].reserveDeck, starter.cards],
          format: 'warchest',
          reserves: (i) => [roster[i % roster.length].landReserve, starter.landReserve],
          startingHandSize: WARCHEST_HAND_SIZE,
        },
        seedsPerCell,
        70_000 + floor * 100 + sIdx,
        undefined,
        cellTelemetry(telemetry, 'floors', `Floor ${floor} rotating avatar`, starter.name),
      ),
    );
    return { floor, tier, cells, avg: mean(cells.map((c) => c.rate)) };
  });

  const flags: string[] = [];
  for (const row of rows) {
    const band = FLOOR_BANDS[row.floor] ?? {};
    const tag = `Floor ${row.floor} (T${row.tier})`;
    if (band.maxAvg !== undefined && row.avg > band.maxAvg) {
      flags.push(`${tag}: avg ${(row.avg * 100).toFixed(0)}% ABOVE band max ${band.maxAvg * 100}%`);
    }
    if (band.minAvg !== undefined && row.avg < band.minAvg) {
      flags.push(`${tag}: avg ${(row.avg * 100).toFixed(0)}% BELOW band min ${band.minAvg * 100}%`);
    }
    if (band.cellMax !== undefined) {
      row.cells.forEach((c, i) => {
        if (c.rate > band.cellMax!) {
          flags.push(
            `${tag}: ${shortName(STARTER_DECKS[i].name)} cell ${(c.rate * 100).toFixed(0)}% ABOVE cellMax ${band.cellMax! * 100}%`,
          );
        }
      });
    }
  }

  const table = renderTable(
    `=== TOWER FLOORS - floor win % vs Medium-proxied starters · ${seedsPerCell} seeds/cell ===\n` +
      '    tier brain+noise pilots the avatar roster round-robin per game',
    rows.map((row) => `F${String(row.floor).padStart(2)} [T${row.tier}]`),
    STARTER_DECKS.map((starter) => shortName(starter.name)),
    rows.map((row) => row.cells),
    (index) => `| avg ${(rows[index].avg * 100).toFixed(1).padStart(5)}%`,
  );
  return { rows, flags, table };
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

/** --story: seeded headless Act 1 (or, with --act2, Act 2) runs per character (src/meta/story/storyMatrix.ts). */
function runStoryMatrix(seeds: number, characterIds: readonly string[], scope: StoryMatrixScope): { table: string } {
  const act2Before = FEATURES.storyAct2Live;
  if (scope !== 'act1') FEATURES.storyAct2Live = true;
  const runs: StoryMatrixRun[] = [];
  for (const characterId of characterIds) {
    const started = Date.now();
    for (let seed = 1; seed <= seeds; seed++) {
      const run = playStoryMatrixRun(characterId, seed, CARD_DB, scope);
      if (run) runs.push(run);
    }
    process.stderr.write(`  story ${characterId}: ${seeds} runs in ${((Date.now() - started) / 1000).toFixed(1)}s\n`);
  }
  FEATURES.storyAct2Live = act2Before;
  const act = scope === 'act1' ? ACT1 : ACT2;
  return { table: renderStoryMatrix(foldStoryMatrix(runs, act.mapTemplate.floors.length), seeds, scope) };
}

/** --story --endless: seeded headless endless runs per character (src/meta/story/endlessMatrix.ts). */
function runEndlessMatrix(seeds: number, characterIds: readonly string[], start: EndlessStart, maxLoops: number): { table: string } {
  const runs: EndlessMatrixRun[] = [];
  for (const characterId of characterIds) {
    const started = Date.now();
    for (let seed = 1; seed <= seeds; seed++) runs.push(playEndlessMatrixRun(characterId, seed, start, maxLoops, CARD_DB));
    process.stderr.write(`  endless ${characterId}: ${seeds} runs in ${((Date.now() - started) / 1000).toFixed(1)}s\n`);
  }
  return { table: renderEndlessMatrix(foldEndlessMatrix(runs), seeds, start, maxLoops) };
}

function main(): void {
  const argv = process.argv.slice(2);
  const flag = (name: string): boolean => argv.includes(`--${name}`);
  const opt = (name: string): string | undefined => {
    const i = argv.indexOf(`--${name}`);
    return i >= 0 && i + 1 < argv.length ? argv[i + 1] : undefined;
  };
  const seeds = Number(opt('seeds') ?? 20);
  if (!Number.isInteger(seeds) || seeds <= 0) {
    console.error(`--seeds must be a positive integer (got ${opt('seeds')})`);
    process.exitCode = 1;
    return;
  }
  const only = opt('only')?.split(',').map((s) => s.trim()).filter(Boolean);
  // Sim-only opener override for --warchest / --darlings (e.g. the Darlings
  // 5-vs-7 measurement). Defaults: warchest WARCHEST_HAND_SIZE, darlings 7.
  const handSizeRaw = opt('hand-size');
  const handSize = handSizeRaw === undefined ? undefined : Number(handSizeRaw);
  if (handSize !== undefined && (!Number.isInteger(handSize) || handSize <= 0 || handSize > 7)) {
    console.error(`--hand-size must be an integer between 1 and 7 (got ${handSizeRaw})`);
    process.exitCode = 1;
    return;
  }
  const telemetryOut = opt('telemetry-out');
  if (flag('telemetry-out') && telemetryOut === undefined) {
    console.error('--telemetry-out requires a path');
    process.exitCode = 1;
    return;
  }
  const wantTelemetry = flag('telemetry') || telemetryOut !== undefined;
  const telemetry = wantTelemetry ? new BalanceTelemetryCollector() : undefined;
  const usage = flag('usage') ? new MechanicUsageCollector(CARD_DB) : undefined;
  const usageColumns = flag('usage-columns') ? new MechanicUsageCollector(CARD_DB) : undefined;
  const wantStarters = flag('starters');
  const wantDifficulty = flag('difficulty');
  const wantTiers = flag('tiers');
  const wantTierProbe = flag('tier-probe');
  const wantFloors = flag('floors');
  const wantCelticFaeBosses = flag('cf-bosses');
  const wantPrefabs = flag('prefabs');
  const wantArthurianCourtBosses = flag('ac-bosses');
  const wantWarchest = flag('warchest');
  const wantWarchestTuning = flag('warchest-tuning');
  const wantDarlings = flag('darlings');
  const wantDarlingsPrecons = flag('darlings-precons');
  const wantPlayerDecks = flag('player-decks');
  const wantStory = flag('story');
  // Reserve avatar ladders (migration stage 2): --avatars-reserve (or the
  // spelled-out --avatars --reserve) and --avatars-darlings.
  const wantAvatarsReserve = flag('avatars-reserve') || (flag('avatars') && flag('reserve'));
  const wantAvatarsDarlings = flag('avatars-darlings');
  const wantAvatars =
    (flag('avatars') && !flag('reserve')) ||
    (!wantStarters &&
      !wantDifficulty &&
      !wantTiers &&
      !wantTierProbe &&
      !wantFloors &&
      !wantCelticFaeBosses &&
      !wantArthurianCourtBosses &&
      !wantPrefabs &&
      !wantWarchest &&
      !wantWarchestTuning &&
      !wantDarlings &&
      !wantDarlingsPrecons &&
      !wantPlayerDecks &&
      !wantStory &&
      !wantAvatarsReserve &&
      !wantAvatarsDarlings);
  const ai = (opt('ai') ?? 'hard') as Difficulty;
  if (!DIFFS.includes(ai)) {
    console.error(`--ai must be one of ${DIFFS.join(' | ')} (got ${opt('ai')})`);
    process.exitCode = 1;
    return;
  }

  if (wantWarchestTuning) {
    const configKey = opt('config');
    const outputArg = opt('out');
    const dateArg = opt('date');
    if (flag('config') && configKey === undefined) {
      console.error('--config requires a key');
      process.exitCode = 1;
      return;
    }
    if (flag('out') && outputArg === undefined) {
      console.error('--out requires a directory');
      process.exitCode = 1;
      return;
    }
    if (flag('date') && dateArg === undefined) {
      console.error('--date requires YYYY-MM-DD');
      process.exitCode = 1;
      return;
    }
    const date = dateArg ?? new Date().toISOString().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || new Date(`${date}T00:00:00.000Z`).toISOString().slice(0, 10) !== date) {
      console.error(`--date must be a real YYYY-MM-DD date (got ${date})`);
      process.exitCode = 1;
      return;
    }
    const selected = configKey === undefined
      ? [...WARCHEST_TUNING_CONFIGS]
      : WARCHEST_TUNING_CONFIGS.filter((config) => config.key === configKey);
    if (selected.length === 0) {
      console.error(`--config must be one of ${WARCHEST_TUNING_CONFIGS.map((config) => config.key).join(' | ')} (got ${configKey})`);
      process.exitCode = 1;
      return;
    }

    const outputDir = resolve(outputArg ?? 'balance/warchest-tuning');
    const tuningStarted = Date.now();
    mkdirSync(outputDir, { recursive: true });
    for (const config of selected) {
      const run = runWarchestTuningConfig(config, seeds, ai, date);
      for (const trim of run.field.trimmed) {
        const cards = trim.removed
          .map((entry) => `${entry.cardName} [${entry.cardId}] x${entry.count}`)
          .join(', ');
        process.stderr.write(`  trim ${trim.deckName}: ${cards}\n`);
      }
      for (const excluded of run.field.excluded) {
        process.stderr.write(`  excluded ${excluded.deckName} [${excluded.colors.join('')}]: ${excluded.reason}\n`);
      }
      console.log(`\n${run.table}`);
      const outputPath = resolve(outputDir, `${date}-${config.key}.json`);
      writeFileSync(outputPath, JSON.stringify(run.artifact, null, 2) + '\n', 'utf8');
      console.log(`Tuning JSON: ${outputPath}`);
    }
    console.log(`\n(${((Date.now() - tuningStarted) / 1000).toFixed(1)}s)`);
    return;
  }

  const t0 = Date.now();
  const reports: { table: string; flags?: string[] }[] = [];
  if (wantAvatars) reports.push(runAvatarMatrix(seeds, only, telemetry, usage, usageColumns));
  if (wantAvatarsReserve) reports.push(runAvatarReserveMatrix('warchest', seeds, only, telemetry, usage, usageColumns));
  if (wantAvatarsDarlings) reports.push(runAvatarReserveMatrix('darlings', seeds, only, telemetry, usage, usageColumns));
  if (wantStarters) reports.push(runStarterMatrix(seeds, telemetry));
  if (wantDifficulty) reports.push(runDifficultyMatrix(seeds, telemetry));
  if (wantTiers) reports.push(runTierMatrix(seeds, telemetry));
  if (wantTierProbe) reports.push(runTierProbeMatrix(seeds, telemetry));
  if (wantFloors) reports.push(runFloorMatrix(seeds, telemetry));
  if (wantCelticFaeBosses) reports.push(runCelticFaeBossMatrix(seeds, telemetry));
  if (wantArthurianCourtBosses) reports.push(runArthurianCourtBossMatrix(seeds, telemetry));
  if (wantPrefabs) reports.push(runPrefabMatrix(seeds, ai, telemetry));
  if (wantWarchest) reports.push(runWarchestMatrix(seeds, ai, telemetry, handSize ?? WARCHEST_HAND_SIZE));
  if (wantDarlings) reports.push(runDarlingsMatrix(seeds, ai, telemetry, handSize ?? WARCHEST_HAND_SIZE));
  if (wantDarlingsPrecons) reports.push(runDarlingsPreconMatrix(seeds, ai, telemetry));
  if (wantPlayerDecks) reports.push(runPlayerDeckMatrix(seeds, ai, telemetry));
  if (wantStory) {
    const characterId = opt('character');
    if (flag('character') && characterId === undefined) {
      console.error('--character requires a story character id');
      process.exitCode = 1;
      return;
    }
    const ids = STORY_CHARACTERS.map((character) => character.id);
    if (characterId !== undefined && !ids.includes(characterId)) {
      console.error(`--character must be one of ${ids.join(' | ')} (got ${characterId})`);
      process.exitCode = 1;
      return;
    }
    const chosen = characterId === undefined ? ids : [characterId];
    if (flag('endless')) {
      const start = opt('endless');
      if (start !== 'act1' && start !== 'menu') {
        console.error(`--endless must be act1 | menu (got ${start})`);
        process.exitCode = 1;
        return;
      }
      const maxLoops = Number(opt('max-loops') ?? ENDLESS_MATRIX_MAX_LOOPS);
      if (!Number.isInteger(maxLoops) || maxLoops <= 0) {
        console.error(`--max-loops must be a positive integer (got ${opt('max-loops')})`);
        process.exitCode = 1;
        return;
      }
      reports.push(runEndlessMatrix(seeds, chosen, start, maxLoops));
    } else {
      const act2 = opt('act2');
      if (flag('act2') && act2 !== 'carry' && act2 !== 'menu') {
        console.error(`--act2 must be carry | menu (got ${String(act2)})`);
        process.exitCode = 1;
        return;
      }
      reports.push(runStoryMatrix(seeds, chosen, act2 === undefined ? 'act1' : act2 === 'carry' ? 'act2-carry' : 'act2-menu'));
    }
  }

  for (const r of reports) {
    console.log('\n' + r.table);
    if (!r.flags) continue;
    if (r.flags.length === 0) console.log('FLAGS: none.');
    else {
      console.log('FLAGS:');
      for (const f of r.flags) console.log(`  ! ${f}`);
    }
  }
  if (telemetry) console.log('\n' + telemetry.render());
  if (usage) console.log('\n' + usage.render());
  if (usageColumns) console.log('\n' + usageColumns.render());
  if (telemetry && telemetryOut) {
    const outputPath = resolve(telemetryOut);
    mkdirSync(dirname(outputPath), { recursive: true });
    // Plain runs preserve their bytes; both opt-in sides share the usage key.
    const json = usage || usageColumns ? {
      ...telemetry.toJSON(), usage: { bosses: [...(usage?.toJSON().bosses ?? []), ...(usageColumns?.toJSON().bosses ?? [])] },
    } : telemetry.toJSON();
    writeFileSync(outputPath, JSON.stringify(json, null, 2) + '\n', 'utf8');
    console.log(`Telemetry JSON: ${outputPath}`);
  }
  console.log(`\n(${((Date.now() - t0) / 1000).toFixed(1)}s)`);
}

// Run only when invoked as a script (tsx scripts/balance-matrix.ts), not when
// imported by the vitest balance suite.
const invokedPath = process.argv[1] ? resolve(process.argv[1]).toLowerCase() : '';
if (invokedPath === resolve(fileURLToPath(import.meta.url)).toLowerCase()) main();
