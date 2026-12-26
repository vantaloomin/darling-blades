/**
 * Where the keyboard's focus goes next (2.2, DS-06 in
 * docs/plan-design-system-alignment.md): Phaser-free geometry over the rects
 * of the controls on screen. `src/ui/focusManager.ts` finds the rects, draws
 * the mark and presses what it marks.
 */

export interface FocusRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type FocusDirection = 'left' | 'right' | 'up' | 'down';

/** A key that moves the focus, or null for every other key. */
export function focusDirection(key: string): FocusDirection | null {
  switch (key) {
    case 'ArrowLeft': return 'left';
    case 'ArrowRight': return 'right';
    case 'ArrowUp': return 'up';
    case 'ArrowDown': return 'down';
    default: return null;
  }
}

/** Sideways distance counts this much more than distance along the arrow. */
const SIDEWAYS_COST = 3;
/** Between controls that line up equally well, the one nearer the middle wins. */
const MISALIGN_COST = 0.15;

/**
 * The control an arrow key moves to from `from`, as an index into `rects`, or
 * -1 when nothing lies that way. A control counts as "that way" when its
 * centre is past the current one's; the nearest wins, with controls in the
 * same row (or column) preferred over closer ones off to the side.
 */
export function moveFocus(from: FocusRect, rects: readonly FocusRect[], direction: FocusDirection): number {
  const horizontal = direction === 'left' || direction === 'right';
  const sign = direction === 'right' || direction === 'down' ? 1 : -1;
  const span = (r: FocusRect, along: boolean): { lo: number; hi: number; mid: number } => {
    const lo = along === horizontal ? r.x : r.y;
    const size = along === horizontal ? r.width : r.height;
    return { lo, hi: lo + size, mid: lo + size / 2 };
  };
  const a = span(from, true);
  const side = span(from, false);
  let best = -1;
  let bestScore = Infinity;
  rects.forEach((rect, i) => {
    const b = span(rect, true);
    const ahead = (b.mid - a.mid) * sign;
    if (ahead < 1) return;
    const other = span(rect, false);
    const gap = Math.max(0, sign > 0 ? b.lo - a.hi : a.lo - b.hi);
    const off = Math.max(0, other.lo - side.hi, side.lo - other.hi);
    // Wholly beside it, not past it: its centre is a hair further on, but the
    // other arrow is the way there.
    if (off > 0 && gap === 0 && ahead < off) return;
    const score = gap + ahead * 0.1 + off * SIDEWAYS_COST + Math.abs(other.mid - side.mid) * MISALIGN_COST;
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  });
  return best;
}

/**
 * Tab's order: rows from the top, each from the left. Controls share a row
 * when they overlap its first one by at least half the shorter height.
 */
export function readingOrder(rects: readonly FocusRect[]): number[] {
  const left = rects.map((_, i) => i).sort((a, b) => rects[a].y - rects[b].y || rects[a].x - rects[b].x);
  const order: number[] = [];
  while (left.length > 0) {
    const first = rects[left[0]];
    const row = left.filter((i) => {
      const r = rects[i];
      const overlap = Math.min(first.y + first.height, r.y + r.height) - Math.max(first.y, r.y);
      return i === left[0] || overlap >= Math.min(first.height, r.height) / 2;
    });
    order.push(...row.sort((a, b) => rects[a].x - rects[b].x || rects[a].y - rects[b].y));
    for (const i of row) left.splice(left.indexOf(i), 1);
  }
  return order;
}

/** The next control in Tab's order after `current` (or before it), wrapping; -1 when there are none. */
export function stepFocus(rects: readonly FocusRect[], current: number, delta: 1 | -1): number {
  const order = readingOrder(rects);
  if (order.length === 0) return -1;
  const at = order.indexOf(current);
  if (at < 0) return delta > 0 ? order[0] : order[order.length - 1];
  return order[(at + delta + order.length) % order.length];
}

/** Whether two rects are the same control drawn again: mostly the same place and size. */
export function samePlace(a: FocusRect, b: FocusRect): boolean {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  if (w <= 0 || h <= 0) return false;
  const shared = w * h;
  return shared / (a.width * a.height + b.width * b.height - shared) > 0.6;
}

/** The control closest to `from`, centre to centre; -1 when there are none. */
export function nearestFocus(from: FocusRect, rects: readonly FocusRect[]): number {
  const cx = from.x + from.width / 2;
  const cy = from.y + from.height / 2;
  let best = -1;
  let bestDistance = Infinity;
  rects.forEach((r, i) => {
    const distance = Math.hypot(r.x + r.width / 2 - cx, r.y + r.height / 2 - cy);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = i;
    }
  });
  return best;
}

/** The tiles of an even grid from (x, 0) down, left to right then row by row. */
export function gridTiles(count: number, grid: { columns: number; pitchX: number; pitchY: number }, width: number, height: number, x = 0): FocusRect[] {
  return Array.from({ length: count }, (_, i) => ({
    x: x + (i % grid.columns) * grid.pitchX, y: Math.floor(i / grid.columns) * grid.pitchY, width, height,
  }));
}
