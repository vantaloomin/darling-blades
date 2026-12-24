/**
 * Story Mode's compact composition, Phaser-free (frames N-31 to N-37;
 * docs/plan-mobile-overhaul.md, wave 4).
 *
 * Every run screen is the Version C shell: back, the screen's title over one
 * line of context, and the run's gold and deck size in the right slot; the
 * main pane holds what is being chosen (heroines, boons, cards, the map, the
 * scene); the command column says what the choice does, over the screen's one
 * gold action. A scene's lines and choices sit in a band at the stage's foot,
 * under the painting and the speaker, and a run ends over a painting of its
 * own. One composition serves the phone and the desktop: sizes are compact
 * design px, times `k` (the content box over the reference phone's 718 x 356,
 * up to 1.6) where the frames sized them.
 */

import { COMPACT, compactShell, type CompactShell } from './compactLayout';
import { GAP_FLOORS, type Rect } from './layout';
import { limitedBuilderScale } from './limitedBuilderCompact';

export const STORY_COMPACT = {
  /** A panel's inner inset. */
  pad: 12,
  /** The column plate's inset round its words. */
  textPadX: 10,
  textPadY: 8,
  /** A card tile's floor and shape (the frames' 72 x 102). */
  tileMinW: 72,
  tileAspect: 102 / 72,
  /** Tiles in a choice row stop growing here (times `k`), so three cards never fill a desktop pane. */
  tileMaxW: 150,
  /** The caption band under a row tile (a price, "Not enough gold"). */
  captionH: 20,
  /** The secondary action's share of a split foot (View deck, Skip, Leave). */
  secondaryShare: 0.42,
  /** Map stops: a stop's and the boss's medallion (times `k`). */
  stopD: 36,
  bossD: 46,
  /** The map's inset from its panel's edge, beyond a medallion's radius. */
  mapPad: 14,
  /** The story portraits' shape, and how far down one its face reaches. */
  portraitAspect: 2 / 3,
  faceDown: 0.46,
  /** A speaker drawn shorter than this is left out: there is no room over the band. */
  portraitMinH: 150,
  /** A scene's band on desktop: between its parts, the longest line of words, and a choice's least height. */
  bandGap: 14,
  bandMeasure: 900,
  bandRowH: 52,
  /** Desktop's offered cards: the gap between two faces, and the price band under them. */
  faceGap: 16,
  priceH: 30,
} as const;

/** The compact scale for a content box (the Limited screens' own). */
export function storyCompactScale(content: Rect): number {
  return limitedBuilderScale(content);
}

export interface StoryColumn {
  /** Text over the foot: the column's top to a gap above the foot. */
  body: Rect;
  /** The whole foot, and its two halves when it splits (secondary left, primary right). */
  foot: Rect;
  secondary: Rect;
  primary: Rect;
}

/** The command column's text area and foot; the foot splits secondary : primary by `secondaryShare`. */
export function storyColumn(shell: CompactShell): StoryColumn {
  const main = shell.main;
  const column = shell.column ?? { x: main.x + main.width, y: main.y, width: 0, height: main.height };
  const foot = shell.primary?.visual ?? { x: column.x, y: column.y + column.height - COMPACT.primaryH, width: column.width, height: COMPACT.primaryH };
  const secondaryW = Math.round(foot.width * STORY_COMPACT.secondaryShare);
  return {
    body: { x: column.x, y: column.y, width: column.width, height: Math.max(0, foot.y - COMPACT.gap - column.y) },
    foot,
    secondary: { ...foot, width: secondaryW },
    primary: { ...foot, x: foot.x + secondaryW + COMPACT.gap, width: foot.width - secondaryW - COMPACT.gap },
  };
}

export interface StoryMapColumn {
  /** The stop in view, over Abandon. */
  body: Rect;
  abandon: Rect;
  viewDeck: Rect;
  mapKey: Rect;
}

/** The map's column over its foot: View deck and Map key side by side, then Abandon run a destructive gap clear of them. */
export function storyMapColumn(column: StoryColumn): StoryMapColumn {
  const { foot, body } = column;
  const h = COMPACT.touch;
  const rowY = foot.y - COMPACT.gap - h;
  const abandonY = rowY - GAP_FLOORS.destructive - h;
  const half = Math.floor((foot.width - COMPACT.gap) / 2);
  return {
    body: { ...body, height: Math.max(0, abandonY - COMPACT.gap - body.y) },
    abandon: { x: foot.x, y: abandonY, width: foot.width, height: h },
    viewDeck: { x: foot.x, y: rowY, width: half, height: h },
    mapKey: { x: foot.x + half + COMPACT.gap, y: rowY, width: foot.width - half - COMPACT.gap, height: h },
  };
}

/** A full-width button over the foot, `gap` above it, and the column's body left over it. */
export function storyOverFoot(column: StoryColumn, gap: number = COMPACT.gap): { over: Rect; body: Rect } {
  const { foot, body } = column;
  const over = { x: foot.x, y: foot.y - gap - COMPACT.touch, width: foot.width, height: COMPACT.touch };
  return { over, body: { ...body, height: Math.max(0, over.y - COMPACT.gap - body.y) } };
}

export interface StoryScreenLayout {
  shell: CompactShell;
  k: number;
  column: StoryColumn;
}

export function storyScreenLayout(content: Rect): StoryScreenLayout {
  const shell = compactShell(content, { back: true });
  return { shell, k: storyCompactScale(content), column: storyColumn(shell) };
}

/** `count` tall tiles side by side across `area`, its full height (the heroines, the boons). */
export function storyTiles(area: Rect, count: number): Rect[] {
  if (count <= 0) return [];
  const gap = COMPACT.gap;
  const w = Math.floor((area.width - gap * (count - 1)) / count);
  return Array.from({ length: count }, (_, i) => ({ x: area.x + i * (w + gap), y: area.y, width: w, height: area.height }));
}

export interface StoryCardRow {
  /** Each card tile, then its caption band under it. */
  tiles: Rect[];
  captions: Rect[];
}

/**
 * Offered cards in one centred row inside `area`: as wide as the pane allows,
 * no taller than the area leaves above a caption band (with `captions`), and
 * no wider than the tile's cap. The row sits centred in the area.
 */
export function storyCardRow(area: Rect, count: number, k: number, captions: boolean): StoryCardRow {
  const C = STORY_COMPACT;
  if (count <= 0) return { tiles: [], captions: [] };
  const gap = Math.round(COMPACT.gap * Math.min(k, 1.25));
  const band = captions ? Math.round(C.captionH * Math.min(k, 1.25)) : 0;
  const byWidth = (area.width - gap * (count - 1)) / count;
  const byHeight = (area.height - band) / C.tileAspect;
  const w = Math.max(0, Math.floor(Math.min(byWidth, byHeight, C.tileMaxW * k)));
  const h = Math.round(w * C.tileAspect);
  const rowW = count * w + (count - 1) * gap;
  const x0 = Math.round(area.x + (area.width - rowW) / 2);
  const y0 = Math.round(area.y + Math.max(0, (area.height - h - band) / 2));
  const tiles = Array.from({ length: count }, (_, i) => ({ x: x0 + i * (w + gap), y: y0, width: w, height: h }));
  return { tiles, captions: tiles.map((t) => ({ x: t.x, y: t.y + t.height + 2, width: t.width, height: band - 2 })) };
}

/** Between a stop on the map and the word over or under it. */
export const STOP_LABEL_GAP = 4;

export interface StoryFaceRow {
  /** The row's heading, just over the cards. */
  headY: number;
  cards: Rect[];
  captions: Rect[];
}

/**
 * Offered cards on desktop: full faces of `aspect` side by side, as large as
 * the pane allows under a heading `headH` tall and over a price band (with
 * `captions`). Heading, cards and prices sit together, centred in the area.
 */
export function storyFaceRow(area: Rect, count: number, aspect: number, headH: number, captions: boolean): StoryFaceRow {
  const C = STORY_COMPACT;
  if (count <= 0) return { headY: area.y, cards: [], captions: [] };
  const head = headH + COMPACT.gap * 1.5;
  const band = captions ? COMPACT.gap + C.priceH : 0;
  const w = Math.max(0, Math.floor(Math.min((area.width - C.faceGap * (count - 1)) / count, (area.height - head - band) / aspect)));
  const h = Math.round(w * aspect);
  const x0 = Math.round(area.x + (area.width - count * w - (count - 1) * C.faceGap) / 2);
  const headY = Math.round(area.y + Math.max(0, (area.height - head - h - band) / 2));
  const cards = Array.from({ length: count }, (_, i) => ({ x: x0 + i * (w + C.faceGap), y: Math.round(headY + head), width: w, height: h }));
  return { headY, cards, captions: cards.map((c) => ({ x: c.x, y: c.y + c.height + COMPACT.gap, width: c.width, height: C.priceH })) };
}

export interface StoryMapPlan {
  /** Each stop's centre and diameter, by node id. */
  stops: Map<string, { x: number; y: number; d: number }>;
  /** A stop's hit square: never under the touch floor, never into the next floor's. */
  hit: number;
}

/**
 * The act's floors left to right (owner ruling M1) inside `area`: one column
 * per floor at an even pitch, each floor's stops spread down it, the boss
 * larger. Medallions shrink to keep half a stop's gap between floors. The top
 * and bottom stops leave `labelH` for the word over or under them (You, Next).
 */
export function storyMapPlan(area: Rect, floors: readonly (readonly { id: string; kind: string }[])[], k: number, labelH = 0): StoryMapPlan {
  const C = STORY_COMPACT;
  const n = floors.length;
  const boss = Math.round(C.bossD * k);
  const pad = Math.round(C.mapPad * k);
  const left = area.x + pad + boss / 2;
  const right = area.x + area.width - pad - boss / 2;
  const pitchX = n > 1 ? (right - left) / (n - 1) : 0;
  const most = Math.max(1, ...floors.map((f) => f.length));
  const inset = Math.max(pad + boss / 2, C.stopD * k / 2 + STOP_LABEL_GAP + labelH + 2);
  const top = area.y + inset;
  const bottom = area.y + area.height - inset;
  const pitchY = most > 1 ? (bottom - top) / (most - 1) : 0;
  const room = Math.min(n > 1 ? pitchX : Infinity, most > 1 ? pitchY : Infinity);
  const d = Math.max(20, Math.round(Math.min(C.stopD * k, room / 1.5)));
  const bossD = Math.max(d, Math.round(Math.min(boss, room * 0.9)));
  const stops = new Map<string, { x: number; y: number; d: number }>();
  floors.forEach((floor, f) => {
    const x = Math.round(n > 1 ? left + f * pitchX : area.x + area.width / 2);
    const span = (floor.length - 1) * pitchY;
    const mid = (top + bottom) / 2;
    floor.forEach((node, i) => {
      const y = Math.round(floor.length > 1 ? mid - span / 2 + i * pitchY : mid);
      stops.set(node.id, { x, y, d: node.kind === 'boss' ? bossD : d });
    });
  });
  return { stops, hit: Math.max(d, Math.min(COMPACT.touch, Math.floor(room) - 2)) };
}

/**
 * How a choice band gives way when it is too tall for the stage, in order: the
 * choices drop to the label size, then sit tighter with their line left to
 * Earlier lines.
 */
export const STORY_CHOICE_STEPS = [
  { small: false, padY: 8, line: true },
  { small: true, padY: 8, line: true },
  { small: true, padY: 4, line: false },
] as const;

export interface StoryBandInput {
  /** Desktop sets a scene's choices side by side over a row of controls; the phone stacks them beside its command column's foot. */
  desktop: boolean;
  /** The speaker's name plate, straddling the band's edge; 0 with no line to name. */
  nameH: number;
  /** The line's words, wrapped to `storyBandWidths`; 0 for none. */
  wordsH: number;
  /** The choices' rows, wrapped to `storyBandWidths`; none while a scene is read. */
  rowHs: readonly number[];
  /** What the phone sets over the gold action: the line count, or Earlier lines. */
  overH: number;
}

export interface StoryBandLayout {
  shell: CompactShell;
  /** The band, the stage's full width and down to its foot. */
  band: Rect;
  /** Where the speaker's name plate starts, and its height. */
  plate: { x: number; y: number; height: number };
  words: Rect;
  rows: Rect[];
  /** The other controls: desktop's row left of the gold action, the phone's slot over it. */
  over: Rect;
  primary: Rect;
  /** The speaker, standing behind the band; null when it leaves her too little room. */
  portrait: Rect | null;
  /** The band and its name plate stop short of the top bar. */
  fits: boolean;
}

/** What a line and each of its `choices` wrap to in the band. */
export function storyBandWidths(content: Rect, desktop: boolean, choices: number): { words: number; row: number } {
  if (desktop) {
    const gaps = COMPACT.gap * 1.5 * Math.max(0, choices - 1);
    return { words: Math.min(content.width, STORY_COMPACT.bandMeasure), row: Math.floor((content.width - gaps) / Math.max(1, choices)) };
  }
  const beside = content.width - COMPACT.columnW - 2 * COMPACT.gap;
  return { words: choices > 0 ? content.width : beside, row: beside };
}

/**
 * A scene (frame N-34): the painting clear, and a band across the stage's foot
 * with the line, the choices that answer it and the gold action, which keeps
 * its place at the column's foot. The band is as tall as its words need, and
 * the speaker stands behind it at the left, where the paintings leave room,
 * sized so neither the band nor her name covers her face.
 */
export function storyBandLayout(content: Rect, stage: { width: number; height: number }, input: StoryBandInput): StoryBandLayout {
  const C = STORY_COMPACT;
  const { gap } = COMPACT;
  const { desktop, nameH, wordsH, rowHs, overH } = input;
  const shell = compactShell(content, { back: true });
  const primary = storyColumn(shell).foot;
  const bottom = primary.y + primary.height;
  const width = storyBandWidths(content, desktop, rowHs.length);
  const between = rowHs.length > 0 && wordsH > 0 ? (desktop ? C.bandGap : gap) : 0;
  let rows: Rect[];
  let rowsTop: number;
  if (desktop) {
    const h = Math.max(C.bandRowH, ...rowHs);
    rowsTop = primary.y - C.bandGap - (rowHs.length > 0 ? h : 0);
    rows = rowHs.map((_, i) => ({ x: content.x + i * (width.row + gap * 1.5), y: rowsTop, width: width.row, height: h }));
  } else {
    const side = primary.height + (overH > 0 ? overH + gap : 0);
    const stacked = rowHs.reduce((sum, h) => sum + h + gap, -gap);
    const beside = rowHs.length > 0 ? stacked : wordsH;
    rowsTop = bottom - Math.max(side, beside) + (rowHs.length > 0 ? 0 : wordsH);
    let y = rowsTop;
    rows = rowHs.map((h) => {
      const r = { x: content.x, y, width: width.row, height: h };
      y += h + gap;
      return r;
    });
  }
  const words = { x: content.x, y: rowsTop - between - wordsH, width: width.words, height: wordsH };
  const y = words.y - Math.max(gap, Math.round(nameH / 2) + (desktop ? 11 : 4));
  const plate = { x: content.x, y: Math.round(y - nameH / 2 - 4), height: nameH };
  const portraitH = Math.min(stage.height - shell.main.y, Math.round((plate.y - shell.main.y) / C.faceDown));
  return {
    shell,
    band: { x: 0, y, width: stage.width, height: stage.height - y },
    plate,
    words,
    rows,
    over: desktop
      ? { x: content.x, y: primary.y, width: primary.x - gap - content.x, height: primary.height }
      : { x: primary.x, y: primary.y - gap - overH, width: primary.width, height: overH },
    primary,
    portrait: portraitH < C.portraitMinH ? null : { x: content.x, y: shell.main.y, width: Math.round(portraitH * C.portraitAspect), height: portraitH },
    fits: plate.y >= shell.main.y - gap,
  };
}

export interface StoryEndingInput {
  /** The kept card's height over its width; null when there is no card to show. */
  cardAspect: number | null;
  /** The other duelist: a cut-out figure, her card art in a frame, or no one (the run was abandoned). */
  rival: 'figure' | 'framed' | null;
  titleH: number;
  captionH: number;
  statH: number;
  stats: number;
}

export interface StoryEndingLayout {
  shell: CompactShell;
  column: StoryColumn;
  /** The title and who beat whom, centred over the pane clear of Back. */
  title: Rect;
  /** The heroine at the left and the rival at the right, 2:3 figures that stand past the pane's edges. */
  heroine: Rect;
  rival: Rect | null;
  /** The kept card between them, null when a tile's floor does not fit, and its line under it. */
  card: Rect | null;
  caption: Rect;
  /** The run's numbers across the pane's foot. */
  stats: Rect[];
}

/** Where the face sits across a story portrait. */
const FACE = { left: 0.345, right: 0.7 } as const;
/** How much of a figure stands past the pane's side and the stage's foot. */
const FIGURE_OUT = { heroine: 0.1, rival: 0.14, down: 0.07 } as const;

/** A run's number tile's width: an even share of the pane, up to a cap. */
export function storyEndingStatW(content: Rect, stats: number): number {
  const main = compactShell(content, { back: true }).main;
  return Math.floor(Math.min(150, (main.width - COMPACT.gap * (stats - 1)) / stats));
}

/** What the title wraps to, clear of Back on both sides so it stays centred. */
export function storyEndingTitleW(content: Rect): number {
  return compactShell(content, { back: true }).main.width - 2 * (COMPACT.touch + 12);
}

/**
 * How a run ends (an act or a loop cleared, a duel lost, the run abandoned):
 * the heroine and her rival over a painting, the kept card between them, the
 * run's numbers under them, and the column for what comes next. The figures
 * give way to the card, so it never covers a face.
 */
export function storyEndingLayout(content: Rect, stage: { width: number; height: number }, input: StoryEndingInput): StoryEndingLayout {
  const { gap } = COMPACT;
  const shell = compactShell(content, { back: true });
  const main = shell.main;
  const right = main.x + main.width;
  const mid = main.x + main.width / 2;
  const titleW = storyEndingTitleW(content);
  const title = { x: mid - titleW / 2, y: content.y, width: titleW, height: input.titleH };
  const statW = storyEndingStatW(content, input.stats);
  const statsX = Math.round(mid - (statW * input.stats + gap * (input.stats - 1)) / 2);
  const statsY = main.y + main.height - input.statH;
  const caption = { x: main.x, y: statsY - gap - input.captionH, width: main.width, height: input.captionH };
  const top = title.y + title.height + gap;
  const card = input.cardAspect === null ? null : ((): Rect | null => {
    const h = Math.max(0, Math.min(caption.y - 4 - top, main.width * 0.36 * input.cardAspect));
    const w = Math.round(h / input.cardAspect);
    if (w < STORY_COMPACT.tileMinW) return null;
    return { x: Math.round(mid - w / 2), y: Math.round(caption.y - 4 - h), width: w, height: Math.round(h) };
  })();
  const figure = (share: number, faceRoom: number, faceShare: number): { width: number; height: number } => {
    const width = Math.round(Math.max(0, Math.min(stage.height * share * STORY_COMPACT.portraitAspect, faceRoom / faceShare)));
    return { width, height: Math.round(width / STORY_COMPACT.portraitAspect) };
  };
  const foot = (h: number): number => Math.round(stage.height - h * (1 - FIGURE_OUT.down));
  const h = figure(0.98, card ? card.x - gap - main.x : Infinity, FACE.right - FIGURE_OUT.heroine);
  const heroine = { x: Math.round(main.x - h.width * FIGURE_OUT.heroine), y: foot(h.height), ...h };
  const rival = input.rival === null ? null : input.rival === 'figure' ? ((): Rect => {
    const r = figure(card ? 0.72 : 0.86, card ? right - card.x - card.width - gap : Infinity, 1 - FACE.left - FIGURE_OUT.rival);
    return { x: Math.round(right - r.width * (1 - FIGURE_OUT.rival)), y: foot(r.height), ...r };
  })() : ((): Rect => {
    // Card art is 4:5.
    const w = Math.round(Math.max(0, Math.min(main.width * 0.38, (statsY - gap - top) * 0.8)));
    const height = Math.round(w * 1.25);
    return { x: Math.round(right - w - main.width * 0.06), y: Math.round(top + (statsY - gap - top - height) / 2), width: w, height };
  })();
  return {
    shell,
    column: storyColumn(shell),
    title,
    heroine,
    rival,
    card,
    caption,
    stats: Array.from({ length: input.stats }, (_, i) => ({ x: statsX + i * (statW + gap), y: statsY, width: statW, height: input.statH })),
  };
}
