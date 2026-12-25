import type { Rect } from './layout';

/** The narrowest column a rung's name still reads in. */
const MIN_COLUMN = 104;
const PORTRAIT_H = 112;
/** Below this a portrait is a smudge: fewer rows, and pages, instead. */
const MIN_PORTRAIT_H = 48;
const NAME_GAP = 6;
const ROW_GAP = 10;

/**
 * The recap's rung grid: as few rows as the panel's width allows, and in each
 * row a portrait sized to what the row leaves over its name, so a name never
 * reaches the portrait below. Names too tall for that page the grid, with the
 * pager above the result buttons.
 */
export function duelRecapLayout(bounds: Rect, count: number, labelHeight: number, requestedPage = 0) {
  const total = Math.max(1, Math.floor(count));
  const allRows = Math.ceil(total / Math.max(1, Math.floor(bounds.width / MIN_COLUMN)));
  const columns = Math.ceil(total / allRows);
  const gridTop = Math.max(bounds.y, 206);
  const contentBottom = bounds.y + bounds.height;
  const pagerY = contentBottom - 24;
  const xPitch = Math.min(132, bounds.width / columns);
  const under = NAME_GAP + labelHeight + ROW_GAP;
  const portraitIn = (rows: number, bottom: number): number => Math.min(PORTRAIT_H, (bottom - gridTop) / rows - under);
  let rows = allRows;
  let gridBottom = contentBottom - 16;
  if (portraitIn(rows, gridBottom) < MIN_PORTRAIT_H) {
    gridBottom = pagerY - 28;
    do rows--; while (rows > 1 && portraitIn(rows, gridBottom) < MIN_PORTRAIT_H);
    rows = Math.max(1, rows);
  }
  const portraitHeight = Math.round(portraitIn(rows, gridBottom));
  const portraitWidth = Math.round(portraitHeight * (92 / PORTRAIT_H));
  const pitch = portraitHeight + under;
  const capacity = rows * columns;
  const pageCount = Math.max(1, Math.ceil(total / capacity));
  const page = Math.max(0, Math.min(pageCount - 1, Math.floor(requestedPage)));
  const start = page * capacity;
  const x0 = bounds.x + bounds.width / 2 - ((columns - 1) * xPitch) / 2;
  const y0 = gridTop + (gridBottom - gridTop - (rows * pitch - ROW_GAP)) / 2 + portraitHeight / 2;
  return {
    rows, columns, capacity, page, pageCount, start,
    visibleCount: Math.min(capacity, total - start),
    pitch, portraitWidth, portraitHeight, labelWidth: xPitch - 6,
    gridTop, gridBottom, pagerY,
    slot(index: number) {
      const x = x0 + (index % columns) * xPitch;
      const y = y0 + Math.floor(index / columns) * pitch;
      return { x, y, labelY: y + portraitHeight / 2 + NAME_GAP };
    },
  };
}
