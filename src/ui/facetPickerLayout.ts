import type { Rect } from './layout';

/** Rects for `count` cells, `columns` to a row, sharing `width` with the gap between them. Phaser-free, so tests can drive it. */
export function facetGridCells(count: number, columns: number, x: number, y: number, width: number, cellH: number, gap: number): Rect[] {
  const per = Math.max(1, columns);
  const cellW = (width - gap * (per - 1)) / per;
  return Array.from({ length: count }, (_, i) => ({
    x: x + (i % per) * (cellW + gap),
    y: y + Math.floor(i / per) * (cellH + gap),
    width: cellW,
    height: cellH,
  }));
}
