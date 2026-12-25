/**
 * The Limited draft's compact composition, Phaser-free (mocks S-Draft-Pick,
 * S-Draft-Pick-130, S-Draft-Drafter, S-Draft-Inspect;
 * docs/plan-mobile-overhaul.md, wave 4).
 *
 * The top bar: back, the format over the pack and pick, and the pass
 * direction in the right slot. The main pane: the table's eight seats in a
 * row of round portraits with arrows between them, then the current pack as a
 * scrolling grid of art tiles. The command column: Your Picks (colours, the
 * mana curve, the drafted cards most recent first) and the card being read,
 * over Pick selected. A
 * drafter's profile and a card's pick impact open as a sheet over the main
 * pane, the column still in view. One composition serves the phone and the
 * desktop: sizes are compact design px, times `k` (the content box over the
 * reference phone's 718 x 356, up to 1.6) where the mock sized them.
 */

import { COMPACT, compactShell, type CompactShell } from './compactLayout';
import type { Rect } from './layout';
import { limitedBuilderScale, limitedTileGrid, type LimitedTileGrid } from './limitedBuilderCompact';

export const LIMITED_DRAFT_COMPACT = {
  /** A seat's portrait (the mock's 36 px circle). */
  seatD: 36,
  /** A pack tile's floor and shape (the mock's 72 x 102, six across). */
  tileMinW: 72,
  tileAspect: 102 / 72,
  /** The shortest tile, when it brings the pack's last row onto the screen. */
  tileAspectShort: 93 / 72,
  /** The drafted cards: six square thumbs a row, this far apart. */
  pickColumns: 6,
  pickGap: 6,
} as const;

export interface LimitedDraftLayout {
  shell: CompactShell;
  k: number;
  /** The seat row: portraits over names. */
  seats: Rect;
  /** Each seat's centre x, left to right, and the portraits' centre y. */
  seatXs: number[];
  seatY: number;
  seatD: number;
  /** Where the "Current Pack" heading sits. */
  packHeading: Rect;
  /** Where the pack's tiles scroll. */
  grid: Rect;
  /** Your Picks, above the foot. */
  picks: Rect;
  /** Pick selected. */
  foot: Rect;
  /** A drafter's profile or a card's pick impact: over the main pane, full height. */
  sheet: Rect;
}

/** `nameH` and `headingH` are the measured seat-name and heading heights. */
export function limitedDraftLayout(content: Rect, nameH: number, headingH: number): LimitedDraftLayout {
  const D = LIMITED_DRAFT_COMPACT;
  const k = limitedBuilderScale(content);
  const shell = compactShell(content, { back: true });
  const main = shell.main;
  const column = shell.column ?? { x: main.x + main.width, y: main.y, width: 0, height: main.height };
  const seatD = Math.round(D.seatD * k);
  const seats = { x: main.x, y: main.y, width: main.width, height: seatD + 2 + nameH };
  const pitch = main.width / 8;
  const seatXs = Array.from({ length: 8 }, (_, i) => Math.round(main.x + pitch * (i + 0.5)));
  const packHeading = { x: main.x, y: seats.y + seats.height + 4, width: main.width, height: headingH };
  const gridTop = packHeading.y + headingH + 6;
  const grid = { x: main.x, y: gridTop, width: main.width, height: Math.max(0, main.y + main.height - gridTop) };
  const foot = shell.primary?.visual ?? { x: column.x, y: column.y + column.height - COMPACT.primaryH, width: column.width, height: COMPACT.primaryH };
  const picks = { x: column.x, y: column.y, width: column.width, height: Math.max(0, foot.y - COMPACT.gap - column.y) };
  const sheet = { x: content.x, y: content.y, width: Math.max(0, main.x + main.width - content.x), height: content.height };
  return { shell, k, seats, seatXs, seatY: seats.y + seatD / 2, seatD, packHeading, grid, picks, foot, sheet };
}

/**
 * The pack's tiles. The whole pack shows at once where it can: a column more
 * while the last row would be cut and the tiles stay at the phone's floor, then
 * slightly shorter tiles. A phone's full pack fits neither way and scrolls.
 */
export function draftPackGrid(area: Rect, count: number, k: number): LimitedTileGrid {
  const D = LIMITED_DRAFT_COMPACT;
  const roomy = limitedTileGrid(area, count, k, { minW: D.tileMinW, aspect: D.tileAspect });
  for (const aspect of [D.tileAspect, D.tileAspectShort]) {
    for (let columns = roomy.columns; columns <= Math.max(count, roomy.columns); columns++) {
      const grid = limitedTileGrid(area, count, k, { minW: D.tileMinW, aspect }, columns);
      if (columns > roomy.columns && (grid.cells[0]?.width ?? 0) < D.tileMinW) break;
      if (grid.contentH <= area.height) return grid;
    }
  }
  return roomy;
}

/** The drafted cards: six square thumbs a row, scrolling once they outgrow `area`. */
export function draftPicksGrid(area: Rect, count: number): LimitedTileGrid {
  return limitedTileGrid(area, count, 1, { minW: Infinity, aspect: 1 }, LIMITED_DRAFT_COMPACT.pickColumns);
}

export interface DraftColumn {
  /** The drafted cards, in whole rows. */
  list: Rect;
  /** Under the list, where the card being read is written; null when the column is too short to hold both. */
  reader: Rect | null;
}

/**
 * The column under the curve, shared by the drafted cards and the card being
 * read. The list takes the rows it needs while the reader keeps `readerMin`;
 * with room for fewer than two rows beside it, the list takes the lot and the
 * reader has to cover it.
 */
export function draftColumn(area: Rect, count: number, readerMin: number): DraftColumn {
  const D = LIMITED_DRAFT_COMPACT;
  const pitch = (draftPicksGrid(area, 1).cells[0]?.height ?? 0) + D.pickGap;
  const rowsIn = (height: number): number => Math.max(0, Math.floor((height + D.pickGap) / pitch));
  const shared = rowsIn(area.height - readerMin - COMPACT.gap);
  const rows = Math.min(Math.max(1, Math.ceil(count / D.pickColumns)), shared >= 2 ? shared : rowsIn(area.height));
  const list = { ...area, height: Math.max(0, rows * pitch - D.pickGap) };
  const top = list.y + list.height + COMPACT.gap;
  return { list, reader: shared >= 2 ? { ...area, y: top, height: area.y + area.height - top } : null };
}
