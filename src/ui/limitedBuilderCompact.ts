/**
 * The Limited deck builder's compact composition, Phaser-free (mocks
 * S-Limited-Builder, S-Limited-BuilderDeck; docs/plan-mobile-overhaul.md,
 * wave 4).
 *
 * The top bar: back, the title over the format's rules, and Clear deck and
 * Choose lands in the right slot. The main pane: Pool and Deck as two tabs
 * over a scrolling grid of art tiles. The command column: Details (the mana
 * curve, the deck's shape, the Warchest and the first issue) over Auto build
 * and Start match. One composition serves the phone and the desktop: sizes
 * are compact design px inside the content box, times `k` (the content box
 * over the reference phone's 718 x 356, up to 1.6) where the mock sized them.
 */

import { COMPACT, compactShell, type CompactShell } from './compactLayout';
import { GAP_FLOORS, type Rect } from './layout';

export const LIMITED_BUILDER_COMPACT = {
  ref: { width: 718, height: 356 },
  maxK: 1.6,
  /** The tabs' width (the mock's 278 of a 480 pane). */
  tabsW: 278,
  /** A tile's floor and the gap between tiles (the mock's 76 x 100, six across). */
  tileMinW: 72,
  tileGap: 6,
  tileAspect: 100 / 76,
} as const;

export interface LimitedBuilderLayout {
  shell: CompactShell;
  k: number;
  /** Clear deck and Choose lands, in the top bar's right slot. */
  clearDeck: Rect;
  lands: Rect;
  /** Pool | Deck. */
  tabs: Rect;
  /** Where the tiles scroll. */
  grid: Rect;
  /** Details, above the foot. */
  details: Rect;
  auto: Rect;
  start: Rect;
}

export function limitedBuilderScale(content: Rect): number {
  const B = LIMITED_BUILDER_COMPACT;
  return Math.max(1, Math.min(B.maxK, content.width / B.ref.width, content.height / B.ref.height));
}

export function limitedBuilderLayout(content: Rect): LimitedBuilderLayout {
  const B = LIMITED_BUILDER_COMPACT;
  const k = limitedBuilderScale(content);
  const shell = compactShell(content, { back: true });
  const main = shell.main;
  const column = shell.column ?? { x: main.x + main.width, y: main.y, width: 0, height: main.height };
  const barH = COMPACT.touch;
  const barY = shell.right.y + (shell.right.height - barH) / 2;
  const clearW = Math.floor((shell.right.width - COMPACT.gap) / 2);
  const clearDeck = { x: shell.right.x, y: barY, width: clearW, height: barH };
  const lands = { x: shell.right.x + clearW + COMPACT.gap, y: barY, width: shell.right.width - clearW - COMPACT.gap, height: barH };
  const tabs = { x: main.x, y: main.y, width: Math.min(main.width, Math.round(B.tabsW * k)), height: COMPACT.touch };
  const gridTop = tabs.y + tabs.height + COMPACT.gap;
  const grid = { x: main.x, y: gridTop, width: main.width, height: Math.max(0, main.y + main.height - gridTop) };
  const foot = shell.primary?.visual ?? { x: column.x, y: column.y + column.height - COMPACT.primaryH, width: column.width, height: COMPACT.primaryH };
  // Auto build replaces a deck in progress, so it keeps the destructive gap from Start match.
  const autoW = Math.floor((foot.width - GAP_FLOORS.destructive) / 2);
  const auto = { ...foot, width: autoW };
  const start = { ...foot, x: foot.x + autoW + GAP_FLOORS.destructive, width: foot.width - autoW - GAP_FLOORS.destructive };
  const details = { x: column.x, y: column.y, width: column.width, height: Math.max(0, foot.y - COMPACT.gap - column.y) };
  return { shell, k, clearDeck, lands, tabs, grid, details, auto, start };
}

export interface LimitedLandsLayout {
  panel: Rect;
  title: Rect;
  /** Remove dual lands, at the title's right. */
  duals: Rect;
  /** One column per basic land: its name and use, then add, how many, and take out. */
  columns: { head: Rect; add: Rect; count: Rect; remove: Rect }[];
  suggest: Rect;
  done: Rect;
}

/**
 * The land picker over the builder: five basics side by side, so it stands
 * inside a phone's height with every step button at the touch floor.
 * `headH` and `countH` are the heights of the words it holds, measured.
 */
export function limitedLandsLayout(content: Rect, basics: number, headH: number, countH: number): LimitedLandsLayout {
  const k = limitedBuilderScale(content);
  const { gap, touch } = COMPACT;
  const pad = 12;
  const width = Math.min(content.width, Math.round(560 * k));
  const barH = Math.max(touch, 44);
  const height = 2 * pad + barH + gap + headH + gap + touch + countH + touch + gap + COMPACT.primaryH;
  const panel = {
    x: content.x + (content.width - width) / 2, y: content.y + Math.max(0, (content.height - height) / 2), width, height,
  };
  const x = panel.x + pad;
  const inner = width - 2 * pad;
  const half = Math.floor((inner - gap) / 2);
  const title = { x, y: panel.y + pad, width: half, height: barH };
  const duals = { x: x + inner - half, y: title.y + (barH - touch) / 2, width: half, height: touch };
  const colW = Math.floor((inner - gap * (basics - 1)) / basics);
  const top = title.y + barH + gap;
  const columns = Array.from({ length: basics }, (_, i) => {
    const cell = (y: number, h: number): Rect => ({ x: x + i * (colW + gap), y, width: colW, height: h });
    const head = cell(top, headH);
    const add = cell(head.y + headH + gap, touch);
    const count = cell(add.y + touch, countH);
    return { head, add, count, remove: cell(count.y + countH, touch) };
  });
  const footY = panel.y + height - pad - COMPACT.primaryH;
  return {
    panel, title, duals, columns,
    suggest: { x, y: footY, width: half, height: COMPACT.primaryH },
    done: { x: x + inner - half, y: footY, width: half, height: COMPACT.primaryH },
  };
}

export interface LimitedTileGrid {
  /** Each tile's rect, its y from the grid's top (the scrolling content's own space). */
  cells: Rect[];
  columns: number;
  /** The content's height, for the scroll. */
  contentH: number;
}

/**
 * As many columns as fit tiles of at least the floor (times `k`), the spare
 * shared into the tiles; the scroll thumb's lane is kept clear at the right.
 * `tile` is the floor and shape (the builder's by default; the draft's pack is
 * taller). `minColumns` asks for more columns than the floor would give.
 */
export function limitedTileGrid(area: Rect, count: number, k: number, tile: { minW: number; aspect: number } = { minW: LIMITED_BUILDER_COMPACT.tileMinW, aspect: LIMITED_BUILDER_COMPACT.tileAspect }, minColumns = 1): LimitedTileGrid {
  const B = LIMITED_BUILDER_COMPACT;
  const gap = Math.round(B.tileGap * k);
  const usable = Math.max(0, area.width - 6);
  const columns = Math.max(minColumns, Math.floor((usable + gap) / (tile.minW * k + gap)));
  const w = Math.floor((usable - gap * (columns - 1)) / columns);
  const h = Math.round(w * tile.aspect);
  const cells = Array.from({ length: count }, (_, i) => ({
    x: area.x + (i % columns) * (w + gap),
    y: Math.floor(i / columns) * (h + gap),
    width: w,
    height: h,
  }));
  const rows = Math.ceil(count / columns);
  return { cells, columns, contentH: rows > 0 ? rows * h + (rows - 1) * gap : 0 };
}
