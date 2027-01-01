/**
 * The Practice picker's compact (phone) composition, Phaser-free (mock
 * M-Practice; docs/plan-mobile-overhaul.md, mobile wave 2).
 *
 * Left: the picked rival, large, with her name and title under her. Centre:
 * every rival in a grid that scrolls vertically (easiest first). The command
 * column: her blurb, the difficulty segments, and "Face <rival>" at the foot.
 * On a phone the column runs up beside the title, whose right slot is empty
 * here, so the blurb has the height to show whole.
 * On a phone the difficulty is chosen first and the primary launches, so a
 * mis-tap on a small button never starts a duel. Coordinates are compact
 * design px inside the content box.
 */

import type { Avatar } from '../data/opponents';
import type { PracticeLevel } from '../meta/duelSetup';
import type { ReplayLog } from '../meta/Replay';
import { COMPACT, compactShell, type CompactShell } from './compactLayout';
import type { Rect } from './layout';

export const PRACTICE_COMPACT = {
  /** The picked rival's column: a share of the main pane, inside a floor and ceiling. */
  heroShare: 0.34,
  heroMin: 120,
  heroMax: 170,
  /** The grid's narrowest tile; a column drops before a tile shrinks under it. */
  minTileW: 88,
  tileGap: 10,
  /** Tile height over width (the mock's 95 x 107). */
  tileAspect: 1.12,
  /** Under the "Difficulty" label. */
  labelGap: 6,
  /** Above the difficulty segments' label, under the blurb: a phone's, and the desktop's inside its panel. */
  blurbGap: 6,
  panelBlurbGap: 12,
  /** Above "Face <rival>", under the difficulty tracks: a phone's, and the desktop's. */
  launchGap: 14,
  panelLaunchGap: 24,
  /** Between the two difficulty tracks. */
  segmentGap: 6,
  /** A tile name's inset each side. */
  nameInset: 3,
  /** How far the picked rival's column narrows at a time to give the grid room. */
  heroStep: 8,
  /** Desktop: how far whole rows may stretch or squash a tile from `tileAspect`. */
  wholeRowsSlack: 0.12,
} as const;

export interface CompactPracticeLayout {
  shell: CompactShell;
  /** The picked rival's column (portrait above, name and title below). */
  hero: Rect;
  /** Where the rival grid scrolls. */
  grid: Rect;
  /** The grid's viewport: the grid, or its whole rows (`wholeRows`). */
  gridView: Rect;
  /** The scroll's step: 0 (free), or a row's pitch (`wholeRows`). */
  gridStep: number;
  columns: number;
  tileW: number;
  tileH: number;
  /** The blurb's scroll area: the column's top, or on a phone the content box's own. */
  blurb: Rect;
  /** The desktop's panel behind the blurb and "Difficulty" (`textPanel`), else null. */
  textPanel: Rect | null;
  /** "Difficulty": its top-left. */
  difficultyLabel: { x: number; y: number };
  /** Easy, Medium and Hard's track. */
  segments: Rect;
  /** Expert and Master's track, under it: five names do not fit the column in one row. */
  hardSegments: Rect;
  /** "Face <rival>", the column's foot. */
  launch: Rect;
}

export interface PracticeLayoutOptions {
  /** The picked rival's column width, in place of its share of the pane. */
  heroW?: number;
  /** At most this many grid columns. */
  maxColumns?: number;
  /** The narrowest tile, in place of `minTileW` (the desktop's is larger). */
  minTileW?: number;
  /**
   * Desktop: tiles a little taller or shorter (within `wholeRowsSlack`) so the
   * grid shows whole rows, no name cut at the pane's foot; `gridView` is then
   * those rows' height and the scroll steps a row at a time.
   */
  wholeRows?: boolean;
  /**
   * Desktop: one faded panel, the column's exact width, behind the blurb and
   * the "Difficulty" label; their text sits `inset` in from its sides and
   * `padY` in from its top and bottom, the segments still under it.
   */
  textPanel?: { inset: number; padY: number };
}

/** `labelH` is the measured "Difficulty" line. */
export function compactPracticeLayout(content: Rect, labelH: number, opts: PracticeLayoutOptions = {}): CompactPracticeLayout {
  const P = PRACTICE_COMPACT;
  const tp = opts.textPanel;
  const bar = compactShell(content, { back: true });
  const main = bar.main;
  const column = bar.column ?? { x: main.x + main.width, y: main.y, width: 0, height: main.height };
  // A phone's blurb takes the top bar's right slot, so the title's lines stop at the column.
  const shell = tp ? bar : { ...bar, right: { ...bar.right, x: column.x - COMPACT.gap, width: 0 } };
  const heroW = opts.heroW ?? Math.round(Math.min(P.heroMax, Math.max(P.heroMin, main.width * P.heroShare)));
  const hero = { x: main.x, y: main.y, width: heroW, height: main.height };
  const gridX = main.x + heroW + COMPACT.gap;
  const grid = { x: gridX, y: main.y, width: Math.max(0, main.x + main.width - gridX), height: main.height };
  const fitColumns = Math.floor((grid.width + P.tileGap) / ((opts.minTileW ?? P.minTileW) + P.tileGap));
  const columns = Math.max(1, Math.min(opts.maxColumns ?? fitColumns, fitColumns));
  // A scroll thumb runs down the grid's right edge; the tiles leave it room.
  const tileW = Math.max(0, Math.floor((grid.width - 6 - P.tileGap * (columns - 1)) / columns));
  let tileH = Math.round(tileW * P.tileAspect);
  let gridView = grid;
  let gridStep = 0;
  if (opts.wholeRows && tileH > 0) {
    const rows = Math.max(1, Math.round((grid.height + P.tileGap) / (tileH + P.tileGap)));
    const fitH = Math.floor((grid.height - P.tileGap * (rows - 1)) / rows);
    if (Math.abs(fitH / tileW - P.tileAspect) <= P.tileAspect * P.wholeRowsSlack) {
      tileH = fitH;
      gridView = { ...grid, height: rows * tileH + (rows - 1) * P.tileGap };
      gridStep = tileH + P.tileGap;
    }
  }
  const launch = shell.primary?.visual ?? { x: column.x, y: column.y + column.height - COMPACT.touch, width: column.width, height: COMPACT.touch };
  const hardSegments = { x: column.x, y: launch.y - (tp ? P.panelLaunchGap : P.launchGap) - COMPACT.touch, width: column.width, height: COMPACT.touch };
  const segments = { ...hardSegments, y: hardSegments.y - P.segmentGap - COMPACT.touch };
  const labelY = segments.y - P.labelGap - labelH - (tp?.padY ?? 0);
  const blurb = tp
    ? { x: column.x + tp.inset, y: column.y + tp.padY, width: Math.max(0, column.width - 2 * tp.inset), height: Math.max(0, labelY - P.panelBlurbGap - column.y - tp.padY) }
    : { x: column.x, y: content.y, width: column.width, height: Math.max(0, labelY - P.blurbGap - content.y) };
  const textPanel = tp ? { x: column.x, y: column.y, width: column.width, height: labelY + labelH + tp.padY - column.y } : null;
  const difficultyLabel = { x: column.x + (tp ? tp.inset : 2), y: labelY };
  return { shell, hero, grid, gridView, gridStep, columns, tileW, tileH, blurb, textPanel, difficultyLabel, segments, hardSegments, launch };
}

/**
 * The layout whose tiles hold every rival's name, from `namesFit(nameWidth)`
 * (the scene measures the names). The picked rival's column narrows first,
 * down to its floor, so the mock's columns keep; only then does the grid drop
 * a column, wider tiles in its place (Largest text).
 */
export function compactPracticeLayoutFitting(
  content: Rect,
  labelH: number,
  namesFit: (nameWidth: number) => boolean,
  base: Pick<PracticeLayoutOptions, 'minTileW' | 'wholeRows' | 'textPanel'> = {},
): CompactPracticeLayout {
  const P = PRACTICE_COMPACT;
  const nameWidth = (l: CompactPracticeLayout): number => l.tileW - 2 * P.nameInset;
  let layout = compactPracticeLayout(content, labelH, base);
  const firstHero = layout.hero.width;
  for (let heroW = firstHero; heroW >= P.heroMin; heroW -= P.heroStep) {
    const next = compactPracticeLayout(content, labelH, { ...base, heroW });
    if (next.columns < layout.columns) break;
    if (namesFit(nameWidth(next))) return next;
  }
  while (layout.columns > 1 && !namesFit(nameWidth(layout))) {
    layout = compactPracticeLayout(content, labelH, { ...base, heroW: firstHero, maxColumns: layout.columns - 1 });
  }
  return layout;
}

/** A tile's top-left inside the grid's scrolled content, row-major. */
export function practiceTilePosition(index: number, columns: number, tileW: number, tileH: number): { x: number; y: number } {
  const c = index % columns;
  const r = Math.floor(index / columns);
  return { x: c * (tileW + PRACTICE_COMPACT.tileGap), y: r * (tileH + PRACTICE_COMPACT.tileGap) };
}

/** The grid's content height for `count` tiles. */
export function practiceGridHeight(count: number, columns: number, tileH: number): number {
  const rows = Math.ceil(Math.max(0, count) / Math.max(1, columns));
  return rows > 0 ? rows * tileH + (rows - 1) * PRACTICE_COMPACT.tileGap : 0;
}

/**
 * A rival's short name for a grid tile or a tower row: the part before the
 * comma ("Anubis", not "Anubis, Who Holds the Scale"), as the mocks have it.
 * Her whole name heads the screen when she is picked.
 */
export function rivalShortName(name: string): string {
  return name.split(',')[0].trim();
}

/** The rivals in the order the picker lists them: the easiest deck first. */
export function practiceRoster<T extends Pick<Avatar, 'tier'>>(rivals: readonly T[]): T[] {
  return [...rivals].sort((a, b) => a.tier - b.tier);
}

/** The rival and level the picker opens on. */
export interface PracticePick {
  rivalId: string;
  difficulty: PracticeLevel;
}

/**
 * Where the picker opens when neither the caller nor this session's last pick
 * says: the last Practice duel's rival and level, once the kept replays hold a
 * Practice win. Otherwise the roster's easiest rival, on the hardest of the
 * Gauntlet's three levels the player has beaten in any mode (Easy for a new
 * player), so a first duel is not the last rival at Medium.
 */
export function practiceStartPick(
  replays: readonly { context: Pick<ReplayLog['context'], 'mode' | 'opponentId' | 'difficulty'>; result: ReplayLog['result'] }[],
  roster: readonly Pick<Avatar, 'id' | 'tier'>[],
  record: Readonly<Record<'easy' | 'medium' | 'hard', { w: number }>>,
): PracticePick {
  const practice = replays.filter((r) => r.context.mode === 'practice' && roster.some((av) => av.id === r.context.opponentId));
  const last = practice[0]?.context;
  if (last?.opponentId && practice.some((r) => r.result === 'win')) return { rivalId: last.opponentId, difficulty: last.difficulty };
  const easiest = roster.reduce((low, av) => (av.tier < low.tier ? av : low), roster[0]);
  const beaten = (['hard', 'medium'] as const).find((level) => record[level].w > 0);
  return { rivalId: easiest?.id ?? '', difficulty: beaten ?? 'easy' };
}

/**
 * How strong a rival's deck is, one to three stars, from the tier band she was
 * built for. Not a rung number: the Gauntlet deals its rungs in a new order
 * every day, so a fixed number here would disagree with it.
 */
export function rivalStars(av: Pick<Avatar, 'difficulty'>): string {
  return '★'.repeat({ easy: 1, medium: 2, hard: 3 }[av.difficulty]);
}
