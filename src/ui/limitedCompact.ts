/**
 * The Draft page's compact composition, Phaser-free
 * (docs/plan-mobile-overhaul.md, wave 4).
 *
 * Two art tiles, Free and Premium, over a strip of finished drafts once there
 * are some. The column says how the chosen draft works over its gold button.
 * With a draft in progress its own tile says where it stands, the column marks
 * the steps done, and Retire run sits over the gold Continue. One composition
 * serves the phone and the desktop: sizes are compact design px inside the
 * content box.
 */

import { COMPACT, compactShell, type CompactShell } from './compactLayout';
import { GAP_FLOORS, type Rect } from './layout';

export const LIMITED_COMPACT = {
  /** A panel's inner inset. */
  pad: 12,
  /** Between the two tiles, and between them and the records strip. */
  tileGap: 12,
  /** A tile's words, in from its sides and foot. */
  tilePad: 14,
  /** Between two rows of records. */
  rowGap: 4,
  /** At most this many finished drafts to a row. */
  recordMaxColumns: 4,
} as const;

export interface DraftHubLayout {
  shell: CompactShell;
  /** Free, then Premium. */
  tiles: [Rect, Rect];
  /** The finished drafts under the tiles, or null while there are none (or no room for a row of them). */
  records: Rect | null;
  /** The strip has room for its heading and panel; without them it is a bare row. */
  recordsTitled: boolean;
  column: Rect;
  /** The column's foot: the screen's one gold action. */
  foot: Rect;
  /** Retire run, over the foot by the destructive gap. */
  retire: Rect;
}

/** The records strip's measured heights: with its heading, and as a bare row. */
export interface DraftRecordHeights { titled: number; bare: number }

/**
 * `tileWordsH` is what a tile needs to keep its tag and its words apart, and
 * `records` the strip's heights, null while no draft is finished. The strip
 * drops its heading, then goes, before it squeezes the tiles' words.
 */
export function draftHubLayout(content: Rect, tileWordsH: number, records: DraftRecordHeights | null): DraftHubLayout {
  const shell = compactShell(content, { back: true });
  const main = shell.main;
  const column = shell.column ?? { x: main.x + main.width, y: main.y, width: 0, height: main.height };
  const gap = LIMITED_COMPACT.tileGap;
  const room = main.height - gap - tileWordsH;
  const recordsTitled = records !== null && records.titled <= room;
  const recordsH = records === null ? 0 : recordsTitled ? records.titled : records.bare <= room ? records.bare : 0;
  const tileH = main.height - (recordsH > 0 ? recordsH + gap : 0);
  const tileW = Math.floor((main.width - gap) / 2);
  const tile = (i: number): Rect => ({ x: main.x + i * (main.width - tileW), y: main.y, width: tileW, height: tileH });
  const foot = shell.primary?.visual ?? { x: column.x, y: column.y + column.height - COMPACT.primaryH, width: column.width, height: COMPACT.primaryH };
  return {
    shell,
    tiles: [tile(0), tile(1)],
    records: recordsH > 0 ? { x: main.x, y: main.y + main.height - recordsH, width: main.width, height: recordsH } : null,
    recordsTitled,
    column,
    foot,
    retire: { ...foot, y: foot.y - GAP_FLOORS.destructive - COMPACT.touch, height: COMPACT.touch },
  };
}

/** The records strip's plates: how many to a row, each at least `minW` wide, and their shared width. */
export function draftRecordColumns(width: number, minW: number): { columns: number; w: number } {
  const columns = Math.max(1, Math.min(LIMITED_COMPACT.recordMaxColumns, Math.floor((width + COMPACT.gap) / (minW + COMPACT.gap))));
  return { columns, w: (width - COMPACT.gap * (columns - 1)) / columns };
}
