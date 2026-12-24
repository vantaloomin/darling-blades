import { CARD_FACE_H, CARD_FACE_W } from '../config/cardFaceGeometry';
import { currentAccessibility } from './accessibility';
import { theme } from './theme';

/** Release sizes between ramp roles retain their original offset at 100%. */
export function duelPanelType() {
  return {
    history: theme.type.caption + 1,
    coach: theme.type.label + 1,
    coachInfo: theme.type.h2 + 2,
    dutyTitle: theme.type.h1 - 2,
    dutyBody: theme.type.body + 2,
    deadline: theme.type.micro - 1,
  };
}

/** Preserve the standard plate treatment; high contrast is always opaque. */
export const duelPanelAlpha = (standard: number): number => currentAccessibility().highContrast ? 1 : standard;

/** Rows keep the release top, 104px height and three-row capacity while they fit. */
export function dutyPanelPages(heights: readonly number[], titleHeight: number, hintHeight: number) {
  const hintY = Math.max(180, 130 + titleHeight / 2 + 8 + hintHeight / 2);
  const top = Math.max(210, hintY + hintHeight / 2 + 12);
  const bottom = 566;
  const pages: { index: number; top: number; height: number }[][] = [[]];
  let y = top;
  heights.forEach((height, index) => {
    const rowHeight = Math.max(104, height + 28);
    let page = pages[pages.length - 1];
    if (page.length && (page.length >= 3 || y + rowHeight > bottom)) {
      page = []; pages.push(page); y = top;
    }
    page.push({ index, top: y, height: rowHeight });
    y += rowHeight + 8;
  });
  return { pages, top, hintY, bottom };
}

export interface ZonePanelInput {
  /** Card tiles to list. */
  count: number;
  titleHeight: number;
  /** 0 when the zone has no line under its title. */
  subtitleHeight: number;
  /** The wider of the title and the line under it. */
  headerWidth: number;
  badgeHeight: number;
  /** The most any card carries under its face: one deadline line (0 for none), then a column of action chips. */
  deadlineHeight: number;
  actionCount: number;
  actionHeight: number;
  actionWidth: number;
}

/** A thumb is baked at half card size, so a bigger card in the window would only blur. */
const ZONE_CARD_SCALES = [0.5, 0.48, 0.46, 0.44] as const;
const ZONE_PANEL = { maxWidth: 1152, maxHeight: 648, minWidth: 440, pad: 28, columnGap: 16, closeReach: 72 } as const;

/**
 * The zone window: sized to its cards, with the largest cards that fit on one
 * page. A zone too big for that turns pages, at the size that shows the most.
 */
export function zonePanelLayout(input: ZonePanelInput) {
  const { count, titleHeight, subtitleHeight, badgeHeight, deadlineHeight, actionCount, actionHeight } = input;
  const { maxWidth, maxHeight, minWidth, pad, columnGap, closeReach } = ZONE_PANEL;
  // A chip's touch target is 44px tall however short its plate is.
  const actionGap = Math.max(46, actionHeight + 16);
  const deadlineBlock = deadlineHeight > 0 ? 6 + deadlineHeight : 0;
  const below = deadlineBlock + (actionCount > 0 ? 10 + actionHeight + (actionCount - 1) * actionGap : 0);
  // A tile's badge straddles its card's top edge.
  const badgeRise = badgeHeight / 2;
  const header = 24 + titleHeight + (subtitleHeight > 0 ? 6 + subtitleHeight : 0) + badgeRise + 8;
  const rowGap = badgeRise + 8 + (actionCount > 0 ? 8 : 0);
  const footer = (paged: boolean): number => paged ? 68 : pad;
  const cellWidth = (scale: number): number => Math.max(CARD_FACE_W * scale, input.actionWidth, deadlineHeight > 0 ? 118 : 0);
  const cellHeight = (scale: number): number => CARD_FACE_H * scale + below;
  const fit = (scale: number, paged: boolean) => ({
    scale,
    columns: Math.max(1, Math.floor((maxWidth - pad * 2 + columnGap) / (cellWidth(scale) + columnGap))),
    rows: Math.max(1, Math.floor((maxHeight - header - footer(paged) + rowGap) / (cellHeight(scale) + rowGap))),
  });
  const onePage = ZONE_CARD_SCALES.map((scale) => fit(scale, false)).find((f) => f.columns * f.rows >= count);
  const paged = onePage === undefined;
  const { scale, ...room } = onePage ?? ZONE_CARD_SCALES.map((s) => fit(s, true))
    .reduce((best, f) => (f.columns * f.rows > best.columns * best.rows ? f : best));
  const rows = paged ? room.rows : Math.ceil(count / room.columns);
  const columns = paged ? room.columns : Math.ceil(count / Math.max(1, rows));
  const cardHeight = CARD_FACE_H * scale;
  const columnPitch = cellWidth(scale) + columnGap;
  const gridHeight = rows > 0 ? rows * cellHeight(scale) + (rows - 1) * rowGap : 60;
  const width = Math.min(maxWidth, Math.max(minWidth, columns * columnPitch - columnGap + pad * 2, input.headerWidth + closeReach * 2));
  const height = Math.min(maxHeight, header + gridHeight + footer(paged));
  const top = theme.design.centerY - height / 2;
  const titleY = top + 24 + titleHeight / 2;
  return {
    width, height, top, scale, columns, rows,
    pageSize: Math.max(1, columns * rows),
    columnPitch,
    pitch: cellHeight(scale) + rowGap,
    titleY,
    subtitleY: titleY + titleHeight / 2 + 6 + subtitleHeight / 2,
    firstY: top + header + cardHeight / 2,
    emptyY: top + header + gridHeight / 2,
    /** From a card's centre to its deadline line and its first action chip. */
    deadlineOffset: cardHeight / 2 + 6 + deadlineHeight / 2,
    actionOffset: cardHeight / 2 + deadlineBlock + 10 + actionHeight / 2,
    actionGap,
    pagerY: top + height - 30,
  };
}

/** The rendered probe supplies actual title, subtitle, thumb and badge bands. */
export function zonePanelHeaderFindings(title: { y: number; height: number }, subtitle: { y: number; height: number },
  grid: readonly { y: number; height: number }[]): ('title' | 'grid')[] {
  const findings: ('title' | 'grid')[] = [];
  if (subtitle.y - (title.y + title.height) < 4 - 1e-3) findings.push('title');
  if (grid.some(item => item.y - (subtitle.y + subtitle.height) < 4 - 1e-3)) findings.push('grid');
  return findings;
}

/** Content-grown coaching card, keeping the release single-line centre/anchors. */
export function coachInfoLayout(bodyHeight: number, lineHeight: number, hintHeight: number,
  frame: { centerY: number; maxHeight: number } = { centerY: 365, maxHeight: 630 }) {
  const naturalHeight = 130 + Math.max(0, bodyHeight - lineHeight) + Math.max(0, hintHeight - 16);
  const height = Math.min(frame.maxHeight, naturalHeight);
  const top = frame.centerY - height / 2;
  const bodyTop = top + 48 - lineHeight / 2;
  const hintY = top + height - 28;
  const available = hintY - hintHeight / 2 - 16 - bodyTop;
  const bodyViewportHeight = Math.min(bodyHeight, Math.max(lineHeight, Math.floor(available / lineHeight) * lineHeight));
  return { top, height, bodyTop, hintY, bodyViewportHeight };
}

/**
 * The log's reading order, newest first: the entries arrive newest first with
 * a turn's heading under its lines, so each heading moves above them.
 */
export function historyReadingOrder<T extends { heading?: boolean }>(entries: readonly T[]): T[] {
  const ordered: T[] = [];
  let turn: T[] = [];
  for (const entry of entries) {
    if (entry.heading) {
      ordered.push(entry, ...turn);
      turn = [];
    } else turn.push(entry);
  }
  return [...ordered, ...turn];
}

/**
 * A whole visible history entry is retained or put on the following page.
 * `keepWithNext` marks a heading, which never ends a page alone.
 */
export function historyPanelPages(heights: readonly number[], top = 106, bottom = 660, keepWithNext: (index: number) => boolean = () => false) {
  const pages: { index: number; y: number }[][] = [[]];
  let y = top;
  heights.forEach((height, index) => {
    let page = pages[pages.length - 1];
    const needs = height + (keepWithNext(index) && index + 1 < heights.length ? 6 + heights[index + 1] : 0);
    if (page.length && y + needs > bottom) { page = []; pages.push(page); y = top; }
    page.push({ index, y });
    y += height + 6;
  });
  return pages;
}

/** The stack keeps the release card pitch; finite pages keep deep stacks in frame. */
export function stackPanelPage(count: number, requested: number, centerX: number, cardWidth: number, gap: number) {
  const width = Math.max(cardWidth, Math.min(centerX - 64, 1216 - centerX) * 2 - 56);
  const capacity = Math.max(1, Math.floor((width + gap) / (cardWidth + gap)));
  const pageCount = Math.max(1, Math.ceil(count / capacity));
  const page = Math.max(0, Math.min(pageCount - 1, requested));
  const start = page * capacity;
  const visible = Math.min(capacity, count - start);
  return { page, pageCount, capacity, start, count: visible, width: visible * cardWidth + Math.max(0, visible - 1) * gap };
}
