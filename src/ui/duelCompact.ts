/**
 * Phaser-free geometry of the phone Duel (docs/plan-mobile-overhaul.md C4,
 * the Version C mocks T-03a, T-03b, T-10 and T-13a). The desktop board keeps
 * src/ui/duelLayout.ts; this module lays the same game out in the compact
 * design space (one design px per CSS px) inside the screen's content box:
 *
 * - a 96 px left column: the foe's portrait and life on top, her resource
 *   block (mana, then hand, library and graveyard counts), the History and
 *   Menu buttons in the middle, your block, then your portrait at the foot;
 * - the centre: each side's creatures as up to two rows of round medallions,
 *   a strip of smaller discs for its other permanents at the outer edge, and
 *   the turn and phase line between the halves;
 * - the 230 px command column: the hand as named rows (M10, M27), End turn
 *   and the primary action at the foot under the right thumb.
 *
 * `duelPhoneReadback` restates the phone positions in the desktop layout's
 * shape, so the scene's travel animations and target arrows (which read
 * piles, life badges and rows from that shape) land on the phone's own
 * places.
 */

import type { Action } from '../engine/actions';
import { COMPACT, compactList, type CompactListLayout } from './compactLayout';
import type { DUEL_LAYOUT } from './duelLayout';
import { deckRowDetail } from './deckBuilderCompact';
import type { Rect } from './layout';

export const DUEL_PHONE = {
  /** The mocks' DUEL_L: a 96 px left column, the centre, a 230 px command column. */
  leftW: 96,
  gap: 8,
  columnW: COMPACT.columnW,
  /** A resource block: the mana line over the zone counts. */
  blockH: 50,
  blockHLarge: 56,
  /** The History and Menu buttons side by side. */
  buttonH: COMPACT.touch,
  /** Air between the left column's parts. */
  stackGap: 6,
  /** The turn and phase line between the board halves. */
  lineH: 22,
  lineHLarge: 26,
  /** A creature medallion's diameter, and the floor it shrinks to on a crowded, narrow board. */
  medallion: 52,
  medallionMin: 36,
  /** Space between neighbouring medallions in a row. */
  medallionGap: 14,
  /** The P/T pill hangs this far below a medallion. */
  pillDrop: 10,
  /** The outer strip of other permanents. */
  stripD: 34,
  stripPitch: 44,
  stripInset: 4,
  /** The Pearl tray's pitch (2.1), at the strip's far end, and the floor it packs to on a narrow board. */
  pearlPitch: 40,
  pearlPitchMin: 36,
  /** What a Darling's thumbnail takes of the strip's far end. */
  darlingSlot: 40,
  /** What the "Board full" chip takes after the strip's last disc. */
  boardFullSlot: 100,
  /**
   * The short variant (M21, mock P3): 72 px portraits with only the mana
   * under them (the pile counts move behind the menu), 44 px medallions
   * whose pills tuck into the row behind, and a tighter strip.
   */
  short: { portrait: 72, manaH: 24, medallion: 44, pillDrop: 6, stripD: 32, stripInset: 1 },
  /** The hand list's rows (M27): 40 tall on a 44 pitch; 52 on 56 at the largest text. */
  handRowH: 40,
  handRowHLarge: 52,
  /** End turn's share of the foot; the primary takes the rest. */
  endTurnW: 85,
} as const;

export interface DuelPhoneLayout {
  content: Rect;
  /** The short variant (M21): small portraits, mana-only blocks, pile counts in the menu. */
  short: boolean;
  left: Rect;
  main: Rect;
  column: Rect;
  oppPortrait: Rect;
  myPortrait: Rect;
  /** The framed resource blocks (M15): one button each. */
  oppBlock: Rect;
  myBlock: Rect;
  history: Rect;
  menu: Rect;
  /** The two board halves drawn as panels, the foe's on top. */
  oppHalf: Rect;
  myHalf: Rect;
  /** The turn and phase line between them. */
  line: Rect;
  /** The hand list's pane: the column above the foot. */
  hand: Rect;
  handRowH: number;
  /** The foot of the column. */
  endTurn: Rect;
  primary: Rect;
  /** The whole foot (End turn and the primary together), for a status line that replaces both. */
  foot: Rect;
}

export interface DuelPhoneOptions {
  /** The largest text size (130%): taller blocks, line and hand rows. */
  largeText?: boolean;
  /** The short variant (M21) for a phone left with little height. */
  short?: boolean;
}

/** The phone Duel's regions inside the content box. */
export function duelPhoneLayout(content: Rect, opts: DuelPhoneOptions = {}): DuelPhoneLayout {
  const P = DUEL_PHONE;
  const large = opts.largeText === true;
  const top = content.y;
  const bottom = content.y + content.height;
  const H = content.height;
  const columnW = Math.min(P.columnW, Math.max(0, content.width - P.leftW - 2 * P.gap));
  const left: Rect = { x: content.x, y: top, width: P.leftW, height: H };
  const column: Rect = { x: content.x + content.width - columnW, y: top, width: columnW, height: H };
  const mainX = left.x + left.width + P.gap;
  const main: Rect = { x: mainX, y: top, width: Math.max(0, column.x - P.gap - mainX), height: H };

  // The left column, top to bottom: portrait, block, the two buttons on the
  // midline, block, portrait.
  const short = opts.short === true;
  const g = P.stackGap;
  const buttonsY = top + Math.round((H - P.buttonH) / 2);
  let oppPortrait: Rect, myPortrait: Rect, oppBlock: Rect, myBlock: Rect;
  if (short) {
    // P3: a square portrait at each end with its mana beside the board's edge; the middle stays open.
    const size = Math.max(0, Math.min(P.short.portrait, left.width, Math.floor((H - 2 * P.short.manaH - P.buttonH - 4 * g) / 2)));
    const px = left.x + (left.width - size) / 2;
    oppPortrait = { x: px, y: top, width: size, height: size };
    myPortrait = { x: px, y: bottom - size, width: size, height: size };
    oppBlock = { x: left.x, y: top + size + g, width: left.width, height: P.short.manaH };
    myBlock = { x: left.x, y: bottom - size - g - P.short.manaH, width: left.width, height: P.short.manaH };
  } else {
    const blockH = large ? P.blockHLarge : P.blockH;
    const portraitH = Math.max(0, Math.floor((H - 2 * blockH - P.buttonH - 4 * g) / 2));
    oppPortrait = { x: left.x, y: top, width: left.width, height: portraitH };
    myPortrait = { x: left.x, y: bottom - portraitH, width: left.width, height: portraitH };
    oppBlock = { x: left.x, y: buttonsY - g - blockH, width: left.width, height: blockH };
    myBlock = { x: left.x, y: buttonsY + P.buttonH + g, width: left.width, height: blockH };
  }
  const buttonW = (left.width - P.gap) / 2;
  const history: Rect = { x: left.x, y: buttonsY, width: buttonW, height: P.buttonH };
  const menu: Rect = { x: left.x + buttonW + P.gap, y: buttonsY, width: buttonW, height: P.buttonH };

  // The centre: two equal halves around the turn line.
  const lineH = large ? P.lineHLarge : P.lineH;
  const halfH = Math.floor((H - lineH) / 2);
  const oppHalf: Rect = { x: main.x, y: top, width: main.width, height: halfH };
  const myHalf: Rect = { x: main.x, y: bottom - halfH, width: main.width, height: halfH };
  const line: Rect = { x: main.x, y: top + halfH, width: main.width, height: bottom - halfH - (top + halfH) };

  // The command column: the hand over the foot.
  const foot: Rect = { x: column.x, y: bottom - COMPACT.touch, width: column.width, height: COMPACT.touch };
  const endW = Math.min(P.endTurnW, Math.max(0, (column.width - P.gap) / 2));
  const endTurn: Rect = { x: column.x, y: foot.y, width: endW, height: foot.height };
  const primary: Rect = { x: column.x + endW + P.gap, y: foot.y, width: column.width - endW - P.gap, height: foot.height };
  const hand: Rect = { x: column.x, y: top, width: column.width, height: Math.max(0, foot.y - P.gap - top) };

  return {
    content: { ...content }, short, left, main, column, oppPortrait, myPortrait, oppBlock, myBlock, history, menu,
    oppHalf, myHalf, line, hand, handRowH: large ? P.handRowHLarge : P.handRowH, endTurn, primary, foot,
  };
}

// ------------------------------------------------------------------ the board

export interface MedallionSpot {
  x: number;
  y: number;
}

export interface SideBoard {
  /** One diameter for every creature on the side. */
  d: number;
  /** Creature centres in the order given: the front row (nearer the turn line) first, then the back row. */
  creatures: MedallionSpot[];
  /** The y of each row's centre, front row first. */
  rowY: [number, number];
  /** The outer strip of other permanents, left to right. */
  strip: MedallionSpot[];
  stripD: number;
  stripY: number;
}

/**
 * How a side's creatures split between the two rows: everything in the front
 * row while it fits, else the front row takes the larger half (T-03a: 9 makes
 * 5 in front, 4 behind; 8 makes 4 and 4).
 */
export function medallionRows(count: number, perRow: number): [number, number] {
  const n = Math.max(0, Math.floor(count));
  if (n <= Math.max(1, perRow)) return [n, 0];
  return [Math.ceil(n / 2), Math.floor(n / 2)];
}

/** Centres for `count` items of pitch `pitch`, centred on `cx`. */
function centredRow(count: number, cx: number, pitch: number): number[] {
  return Array.from({ length: count }, (_, i) => cx + (i - (count - 1) / 2) * pitch);
}

/**
 * The phone's Pearl tray (2.1): five socket centres at the far end of a side's
 * strip, in `PEARL_KINDS` order, and the width it keeps from the strip's other
 * permanents. `inset` is what already stands at that end (a Darling's card).
 */
export function pearlStrip(half: Rect, side: 'opp' | 'mine', short: boolean, inset = 0): { spots: MedallionSpot[]; d: number; width: number } {
  const P = DUEL_PHONE;
  const { stripD: d, stripY: y } = sideBoard(half, side, 0, 0, short);
  const pitch = Math.max(P.pearlPitchMin, Math.min(P.pearlPitch, ((half.width - 2 * P.gap - inset) * 0.45 - d) / 4));
  const right = half.x + half.width - P.gap - inset - d / 2;
  return {
    spots: Array.from({ length: 5 }, (_, i) => ({ x: right - (4 - i) * pitch, y })),
    d,
    width: 4 * pitch + d + P.gap,
  };
}

/**
 * Whether "Board full" still fits in a side's strip beside its Pearl tray and
 * `others` more permanents. The narrowest phones leave the words to the hand
 * rows, which say the same of every card it stops.
 */
export function boardFullFits(half: Rect, others: number, trayWidth: number): boolean {
  const room = half.width - 2 * DUEL_PHONE.gap - trayWidth - DUEL_PHONE.boardFullSlot;
  return trayWidth === 0 || room >= Math.max(0, others) * DUEL_PHONE.medallionMin * 0.75;
}

/**
 * Lay one side of the board out in its half. `side` is 'opp' for the half
 * above the line (its strip on top, its front row at the bottom) or 'mine'
 * (front row at the top, strip at the foot). `stripReserve` is the width the
 * strip leaves free at its far end.
 */
export function sideBoard(half: Rect, side: 'opp' | 'mine', creatureCount: number, otherCount: number, short = false, stripReserve = 0): SideBoard {
  const P = DUEL_PHONE;
  const pad = P.gap;
  const medallion = short ? P.short.medallion : P.medallion;
  const pillDrop = short ? P.short.pillDrop : P.pillDrop;
  const stripInset = short ? P.short.stripInset : P.stripInset;
  const stripD = short ? P.short.stripD : P.stripD;
  const usableW = Math.max(0, half.width - 2 * pad);
  const stripZone = stripD + 2 * stripInset;
  const rowsH = Math.max(0, half.height - stripZone);
  // Two rows of a medallion plus its hanging pill share what is left.
  const rowFitD = Math.floor(rowsH / 2) - pillDrop;
  const maxPerRow = Math.max(1, Math.floor((usableW + P.medallionGap) / (medallion + P.medallionGap)));
  const [front, back] = medallionRows(creatureCount, maxPerRow);
  const widest = Math.max(front, back, 1);
  const widthFitD = Math.floor((usableW + P.medallionGap) / widest) - P.medallionGap;
  const d = Math.max(P.medallionMin, Math.min(medallion, rowFitD, widthFitD));
  const pitchX = Math.min(d + P.medallionGap, widest > 1 ? (usableW - d) / (widest - 1) : d + P.medallionGap);
  const rowPitch = d + pillDrop;
  // The rows sit centred in their band; the strip hugs the outer edge.
  const rowsTop = side === 'opp' ? half.y + stripZone : half.y;
  const slack = Math.max(0, rowsH - 2 * rowPitch);
  const firstRowY = rowsTop + slack / 2 + d / 2;
  const secondRowY = firstRowY + rowPitch;
  // The opponent's front row is the lower one, nearer the line.
  const rowY: [number, number] = side === 'opp' ? [secondRowY, firstRowY] : [firstRowY, secondRowY];
  const cx = half.x + half.width / 2;
  const creatures: MedallionSpot[] = [
    ...centredRow(front, cx, pitchX).map((x) => ({ x, y: rowY[0] })),
    ...centredRow(back, cx, pitchX).map((x) => ({ x, y: rowY[1] })),
  ];

  const stripY = side === 'opp' ? half.y + stripInset + stripD / 2 : half.y + half.height - stripInset - stripD / 2;
  const others = Math.max(0, Math.floor(otherCount));
  // The strip starts at the left and packs tighter once it would run out of room.
  const stripPitch = others > 1 ? Math.min(P.stripPitch, Math.max(0, usableW - stripReserve - stripD) / (others - 1)) : P.stripPitch;
  const strip = Array.from({ length: others }, (_, i) => ({ x: half.x + pad + stripD / 2 + i * stripPitch, y: stripY }));
  return { d, creatures, rowY, strip, stripD, stripY };
}

// ------------------------------------------------------------------ the hand list

export interface HandListLayout extends CompactListLayout {
  /** Rows pinned above the hand (the Undo toast, the Warchest drop of T-03b), top first. */
  pinned: Rect[];
}

/**
 * The hand's rows down the column (M27). Pinned rows (the Undo toast after an
 * undoable move, the Warchest while a land drop is open) take the first
 * slots; a hand longer than the pane ends in an "N more in hand" row (T-13a).
 */
export function handList(L: DuelPhoneLayout, count: number, pinnedCount = 0, captionH = 0): HandListLayout {
  const rowH = L.handRowH;
  const pitch = rowH + (COMPACT.rowPitch - COMPACT.touch);
  const pins = Math.max(0, Math.floor(pinnedCount));
  const top = L.hand.y + captionH;
  const pinned = Array.from({ length: pins }, (_, i) => ({ x: L.hand.x, y: top + i * pitch, width: L.hand.width, height: rowH }));
  const pane = { ...L.hand, y: top + pins * pitch, height: Math.max(0, L.hand.height - captionH - pins * pitch) };
  return { ...compactList(pane, count, rowH), pinned };
}

// ------------------------------------------------------------------ card focus

/**
 * Where a card opens over the board (T-04, T-05): as large as the centre
 * pane allows, centred in it, so the left column and the command column stay
 * in view.
 */
export function focusCard(L: DuelPhoneLayout, cardW: number, cardH: number): { x: number; y: number; scale: number } {
  const inset = 6;
  const scale = Math.max(0.1, Math.min((L.main.height - 2 * inset) / cardH, (L.main.width - 2 * inset) / cardW));
  return { x: L.main.x + L.main.width / 2, y: L.main.y + L.main.height / 2, scale };
}

/** What a cast leaves untapped (T-04): "Cast leaves 4 · Empower leaves 2". */
export function castLeavesLine(untapped: number, castCost: number, empowerCost: number | null): string {
  const left = (cost: number): number => Math.max(0, untapped - cost);
  const cast = `Cast leaves ${left(castCost)}`;
  return empowerCost === null ? cast : `${cast} · Empower leaves ${left(empowerCost)}`;
}

/** The Undo toast's words for the move it takes back (M20). */
export function undoToastDetail(actionType: Action['type'], cardName: string | null): string {
  switch (actionType) {
    case 'castSpell':
    case 'castDarling':
      return cardName ? `Cast ${cardName}` : 'Your cast';
    case 'playLand':
      return cardName ? `Played ${cardName}` : 'Your land';
    case 'activate':
      return cardName ? `Used ${cardName}` : 'Your ability';
    case 'declareAttackers':
      return 'Your attack';
    case 'declareBlockers':
      return 'Your blocks';
    default:
      return cardName ? `Your move with ${cardName}` : 'Your last move';
  }
}

// ------------------------------------------------------------------ windows (W-*)

/** The sheet the duel's windows open over the left column and the centre (W-Foresee, W-Loot, W-Grave*); the column stays beside it. */
export function duelSheet(L: DuelPhoneLayout): Rect {
  return { x: L.left.x, y: L.content.y, width: L.main.x + L.main.width - L.left.x, height: L.content.height };
}

export interface SheetGrid {
  cells: Rect[];
  /** The cells' total height, which can pass the body's (the caller scrolls). */
  contentH: number;
}

/**
 * Lay `count` cards of one aspect (height over width) in rows inside `body`,
 * as large as `maxW` allows while every row still fits; past `minW` the
 * rows run on below and the caller scrolls. Rows start at the left (W-Loot).
 */
export function sheetGrid(body: Rect, count: number, aspect: number, maxW: number, minW = maxW * 0.6, gap = 8): SheetGrid {
  let best: { cols: number; w: number } | null = null;
  for (let cols = 1; cols <= Math.max(1, count); cols++) {
    const w = Math.min(maxW, (body.width - (cols - 1) * gap) / cols);
    if (w < minW) break;
    const rows = Math.ceil(count / cols);
    if (rows * w * aspect + (rows - 1) * gap <= body.height + 1e-6 && (!best || w > best.w)) best = { cols, w };
  }
  const cols = best?.cols ?? Math.max(1, Math.floor((body.width + gap) / (minW + gap)));
  const w = best?.w ?? Math.min(maxW, (body.width - (cols - 1) * gap) / cols);
  const h = w * aspect;
  const cells = Array.from({ length: count }, (_, i) => ({
    x: body.x + (i % cols) * (w + gap), y: body.y + Math.floor(i / cols) * (h + gap), width: w, height: h,
  }));
  const rows = Math.ceil(count / cols);
  return { cells, contentH: rows > 0 ? rows * h + (rows - 1) * gap : 0 };
}

/** "Top", "2nd", "3rd", "4th": a Foresee card's place in the library (W-Foresee). */
export function foreseeRank(index: number): string {
  if (index === 0) return 'Top';
  const n = index + 1;
  const tens = n % 100;
  const suffix = tens >= 11 && tens <= 13 ? 'th' : n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th';
  return `${n}${suffix}`;
}

// ------------------------------------------------------------------ combat (T-07 to T-09)

/** "Incoming 12 · Life 14 → 2": what the blocks as set leave you (T-08). */
export function blockForecastLine(incoming: number, life: number): string {
  return `Incoming ${incoming} · Life ${life} → ${life - incoming}`;
}

/** One blow of a combat damage step, as the engine's combatDamage event lists it. */
export interface RecapHit {
  source: number;
  target: { kind: 'player'; player: number } | { kind: 'permanent'; iid: number } | { kind: string };
  amount: number;
}

export interface RecapLine {
  /** The creatures dealing the damage, for the row's thumbnails. */
  sources: number[];
  text: string;
  /** "Both die." or "Gaia dies.", drawn in the danger colour after the text. */
  deaths: string | null;
}

export interface RecapSection {
  /** "First Blade step" or "Damage step"; null when combat had one step. */
  title: string | null;
  lines: RecapLine[];
}

const andList = (names: readonly string[]): string =>
  names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

/**
 * The combat damage recap (T-09): each step's blows in plain sentences. Two
 * creatures that only hit each other "trade hits"; creatures that all hit one
 * target are named together; a creature that hits several targets lists them
 * ("Gaia deals 3 to Lu Bu and 6 to you"). A creature that died is named after
 * the line holding its last blow.
 */
export function combatRecap(
  rounds: readonly { hits: readonly RecapHit[]; firstStrike: boolean }[],
  died: ReadonlySet<number>,
  creatureName: (iid: number) => string,
  playerName: (player: number) => string,
): RecapSection[] {
  const permOf = (hit: RecapHit): number | null => hit.target.kind === 'permanent' ? (hit.target as { iid: number }).iid : null;
  // The round each dead creature took its last blow in, so it dies once.
  const lastHit = new Map<number, number>();
  rounds.forEach((round, r) => round.hits.forEach((hit) => {
    const iid = permOf(hit);
    if (iid !== null && hit.amount > 0) lastHit.set(iid, r);
  }));
  const targetName = (hit: RecapHit): string => {
    const iid = permOf(hit);
    if (iid !== null) return creatureName(iid);
    return hit.target.kind === 'player' ? playerName((hit.target as { player: number }).player) : 'a target';
  };
  const deathsOf = (iids: readonly number[], r: number, both: boolean): string | null => {
    const dead = iids.filter((iid, i) => iids.indexOf(iid) === i && died.has(iid) && lastHit.get(iid) === r);
    if (dead.length === 0) return null;
    if (both && dead.length === 2) return 'Both die.';
    return `${andList(dead.map(creatureName))} ${dead.length === 1 ? 'dies' : 'die'}.`;
  };
  return rounds.map((round, r) => {
    const bySource = new Map<number, RecapHit[]>();
    for (const hit of round.hits) {
      if (hit.amount <= 0) continue;
      bySource.set(hit.source, [...(bySource.get(hit.source) ?? []), hit]);
    }
    const lines: RecapLine[] = [];
    const done = new Set<number>();
    const soleTarget = (source: number): number | null => {
      const hits = bySource.get(source) ?? [];
      return hits.length === 1 ? permOf(hits[0]) : null;
    };
    for (const source of bySource.keys()) {
      if (done.has(source)) continue;
      const target = soleTarget(source);
      // Two creatures that only hit each other trade hits.
      if (target !== null && !done.has(target) && soleTarget(target) === source) {
        done.add(source).add(target);
        lines.push({ sources: [source, target], text: `${creatureName(source)} and ${creatureName(target)} trade hits.`, deaths: deathsOf([source, target], r, true) });
        continue;
      }
      // Creatures whose only blow lands on the same creature are named together.
      const partners = target === null ? [source] : [...bySource.keys()].filter((other) => !done.has(other) && soleTarget(other) === target
        && soleTarget(target) !== other);
      if (partners.length > 1) {
        partners.forEach((other) => done.add(other));
        const total = partners.reduce((sum, other) => sum + bySource.get(other)![0].amount, 0);
        lines.push({ sources: partners, text: `${andList(partners.map(creatureName))} deal ${total} to ${creatureName(target!)}.`, deaths: deathsOf([target!], r, false) });
        continue;
      }
      done.add(source);
      const hits = bySource.get(source)!;
      const blows = hits.map((hit) => `${hit.amount} to ${targetName(hit)}`);
      const hitIids = hits.map(permOf).filter((iid): iid is number => iid !== null);
      lines.push({ sources: [source], text: `${creatureName(source)} deals ${andList(blows)}.`, deaths: deathsOf(hitIids, r, false) });
    }
    const title = rounds.length > 1 ? (round.firstStrike ? 'First Blade step' : 'Damage step') : null;
    return { title, lines };
  }).filter((section) => section.lines.length > 0);
}

// ------------------------------------------------------------------ the left column

/** The life total's plate, centred on the portrait's lower edge (T-03a). */
export const LIFE_PLATE = { width: 46, height: 28, inset: 2 } as const;

export function lifePlate(portrait: Rect): Rect {
  return {
    x: portrait.x + (portrait.width - LIFE_PLATE.width) / 2,
    y: portrait.y + portrait.height - LIFE_PLATE.height - LIFE_PLATE.inset,
    width: LIFE_PLATE.width,
    height: LIFE_PLATE.height,
  };
}

/**
 * The Mandate's seal on the phone (N-02, the owner's M1): right of the
 * holder's life pill, on the portrait's inner bottom corner, never over the
 * number. `size` is the seal's diameter.
 */
export function phoneSealCenter(portrait: Rect, size: number): { x: number; y: number } {
  const plate = lifePlate(portrait);
  return { x: plate.x + plate.width + 2 + size / 2, y: plate.y + plate.height / 2 };
}

export type ZoneCount = 'hand' | 'deck' | 'grave';
export const ZONE_COUNTS: readonly ZoneCount[] = ['hand', 'deck', 'grave'];

/** The zone counts across a block's lower line, hand, library and graveyard: each count's centre. */
export function blockCounts(block: Rect, side: 'opp' | 'mine' = 'opp'): { kind: ZoneCount; x: number; y: number }[] {
  const third = block.width / 3;
  const y = block.y + block.height * (side === 'opp' ? 0.72 : 0.28);
  return ZONE_COUNTS.map((kind, i) => ({ kind, x: block.x + third * (i + 0.5), y }));
}

/**
 * The mana line's centre y in a block: the blocks mirror, so mana faces each
 * portrait's board edge (T-03a). The short variant's block is the mana alone.
 */
export function blockManaY(block: Rect, side: 'opp' | 'mine' = 'opp', short = false): number {
  return block.y + block.height * (short ? 0.5 : side === 'opp' ? 0.28 : 0.72);
}

// ------------------------------------------------------------------ read-backs

type Widen<T> = T extends number ? number : T extends string ? string : T extends boolean ? boolean : { -readonly [K in keyof T]: Widen<T[K]> };

/** The desktop layout's shape with plain numbers: what the scene's read-backs take. */
export type DuelLayoutShape = Widen<typeof DUEL_LAYOUT>;

/**
 * The phone's places in the desktop layout's shape. Piles map to the zone
 * counts in each block, life badges to the portraits' life plates, the
 * creature rows to each side's front row, the gap to the turn line and the
 * smart button to the primary action. Fields the phone does not draw (the
 * phase track, the desktop menu and undo anchors) keep sensible spots so a
 * stray read never sends a card off screen.
 */
export function duelPhoneReadback(L: DuelPhoneLayout): DuelLayoutShape {
  const opp = sideBoard(L.oppHalf, 'opp', 0, 0, L.short);
  const mine = sideBoard(L.myHalf, 'mine', 0, 0, L.short);
  const blockCx = L.left.x + L.left.width / 2;
  const oppCountsY = blockCounts(L.oppBlock)[0].y;
  const myCountsY = blockCounts(L.myBlock, 'mine')[0].y;
  const oppManaY = blockManaY(L.oppBlock, 'opp', L.short);
  const myManaY = blockManaY(L.myBlock, 'mine', L.short);
  const countX = (i: number): number => blockCounts(L.oppBlock)[i].x;
  const lifeY = (portrait: Rect): number => lifePlate(portrait).y + LIFE_PLATE.height / 2;
  const mainCx = L.main.x + L.main.width / 2;
  const primaryCx = L.primary.x + L.primary.width / 2;
  const primaryCy = L.primary.y + L.primary.height / 2;
  // The Darling zone's card sits in the strip's band at its far end, clear of the medallion rows.
  const darlingX = (half: Rect): number => half.x + half.width - 20;
  const myDarlingY = mine.stripY;
  const oppDarlingY = opp.stripY;
  const zone = (half: Rect) => ({ x0: half.x, x1: half.x + half.width, y0: half.y, y1: half.y + half.height });
  return {
    oppZone: zone(L.oppHalf),
    oppManaStrip: { cy: oppManaY, x0: L.oppBlock.x + 16, step: 46, pipSize: 20 },
    oppPermanentBand: { cy: opp.stripY, x0: L.oppHalf.x + DUEL_PHONE.gap, usable: L.oppHalf.width - 2 * DUEL_PHONE.gap },
    oppCreatures: { cy: opp.rowY[0], x: mainCx, usable: L.main.width },
    gap: { cy: L.line.y + L.line.height / 2, stackX: L.main.x + L.main.width - 60, stackY: L.oppHalf.y + L.oppHalf.height / 2 },
    myZone: zone(L.myHalf),
    myCreatures: { cy: mine.rowY[0], x: mainCx, usable: L.main.width },
    myManaStrip: { cy: myManaY, x0: L.myBlock.x + 16, step: 46, pipSize: 20 },
    reservePiles: {
      human: { x: blockCx, y: L.myBlock.y + L.myBlock.height / 2, cardScale: 0.08 },
      opponent: { x: blockCx, y: L.oppBlock.y + L.oppBlock.height / 2, cardScale: 0.08, visualHalfWidth: L.left.width / 2, visualTop: -L.oppBlock.height / 2, visualBottom: L.oppBlock.height / 2 },
    },
    myPermanentBand: { cy: mine.stripY, x1: L.myHalf.x + L.myHalf.width - DUEL_PHONE.gap, usable: L.myHalf.width - 2 * DUEL_PHONE.gap },
    portrait: { x: L.myPortrait.x, y: L.myPortrait.y, w: L.myPortrait.width, h: L.myPortrait.height },
    myLife: { x: blockCx, y: lifeY(L.myPortrait) },
    oppPortrait: { x: L.oppPortrait.x, y: L.oppPortrait.y, w: L.oppPortrait.width, h: L.oppPortrait.height },
    oppLife: { x: blockCx, y: lifeY(L.oppPortrait) },
    darlingZone: {
      human: {
        x: darlingX(L.myHalf), y: myDarlingY, labelX: darlingX(L.myHalf), labelY: myDarlingY - 30,
        // The tax sits on the thumbnail's top edge, clear of the medallions beside it.
        taxX: darlingX(L.myHalf), taxY: myDarlingY - DUEL_PHONE.stripD / 2 - 2, taxOriginX: 0.5,
        castX: darlingX(L.myHalf), castY: myDarlingY - 34, payDownX: darlingX(L.myHalf) - 90, payDownY: myDarlingY,
      },
      opponent: {
        x: darlingX(L.oppHalf), y: oppDarlingY, labelX: darlingX(L.oppHalf), labelY: oppDarlingY + 30,
        taxX: darlingX(L.oppHalf), taxY: oppDarlingY + DUEL_PHONE.stripD / 2 + 2, taxOriginX: 0.5,
        castX: darlingX(L.oppHalf), castY: 0, payDownX: 0, payDownY: 0,
      },
    },
    turnPill: { x: mainCx, y: L.line.y + L.line.height / 2 },
    phaseTrack: { x: mainCx, firstRowY: L.line.y + L.line.height / 2, rowStep: 0 },
    cluster: { x: primaryCx, passY: primaryCy, endTurnY: primaryCy, passR: L.primary.height / 2 },
    oppPiles: { x: countX(0), handY: oppCountsY, graveY: oppCountsY, deckY: oppCountsY, severedY: oppCountsY },
    piles: { x: countX(2), severedY: myCountsY, deckY: myCountsY, graveY: myCountsY },
    undo: { x: L.column.x + L.column.width / 2, y: L.column.y + 22 },
    menu: { x: L.menu.x + L.menu.width / 2, y: L.menu.y + L.menu.height / 2 },
  };
}

// ------------------------------------------------------------------ medallion rims

/** A medallion's rim follows the card's frame colour (the mocks' frameOf): gold for two or more colours. */
const MEDALLION_RIMS: Record<string, string> = {
  W: '#e6cf86',
  U: '#6ea3d8',
  B: '#9b82b4',
  R: '#d0563f',
  G: '#5fae6e',
  gold: '#eed77a',
  C: '#9aa0a8',
  land: '#b39a6c',
};

export function medallionRim(colors: readonly string[], types: readonly string[]): string {
  if (types.includes('land')) return MEDALLION_RIMS.land;
  if (colors.length >= 2) return MEDALLION_RIMS.gold;
  if (colors.length === 0) return MEDALLION_RIMS.C;
  return MEDALLION_RIMS[colors[0]] ?? MEDALLION_RIMS.C;
}

// ------------------------------------------------------------------ hand rows

export type HandRowTone = 'gold' | 'muted' | 'danger';

export interface HandRowLook {
  /** The second line: stats and kind, the card type, or why it cannot go on the board. */
  detail: string;
  /** The type glyph before it: a bolt for a Charm, a scroll for a Ritual. */
  icon: 'bolt' | 'scroll' | null;
  tone: HandRowTone;
  /** Drawn faded: not playable on your decision, or (on the foe's turn) anything but a Charm. */
  dim: boolean;
}

/** The engine's reasons a row can say in two words, as the mocks write them ("Board full"). */
const SHORT_REASONS: Record<string, string> = {
  'Your side of the battlefield is full of creatures.': 'Board full',
  'You have too many noncreature permanents in play.': 'Board full',
  'There are no legal targets for this spell.': 'No targets',
  "It can't be cast: it has no prey to hunt.": 'No prey to hunt',
  'You do not control enough creatures to pay Rite.': 'Too few for Rite',
};

/**
 * A hand row's second line and its strength (T-03a, T-10). On your decision a
 * playable card is drawn at full strength and the rest fade; a card the board
 * itself refuses says why. On the foe's turn the Charms stay lit (they can
 * answer the moment a window opens) and everything else fades.
 */
/** The two-word form of why a card cannot be cast ("Board full"), or null when there is none. */
export function shortReason(reason: string | null): string | null {
  return reason ? SHORT_REASONS[reason] ?? null : null;
}

export function handRowLook(
  card: { types: readonly string[]; subtypes: readonly string[]; attack?: number; defense?: number },
  opts: { playable: boolean; reason: string | null; yourDecision: boolean },
): HandRowLook {
  const charm = card.types.includes('charm');
  const dim = opts.yourDecision ? !opts.playable : !charm;
  const short = opts.yourDecision && !opts.playable && opts.reason ? SHORT_REASONS[opts.reason] : undefined;
  if (short) return { detail: short, icon: null, tone: 'danger', dim };
  return {
    detail: deckRowDetail(card),
    icon: charm ? 'bolt' : card.types.includes('ritual') ? 'scroll' : null,
    tone: charm ? 'gold' : 'muted',
    dim,
  };
}

// ------------------------------------------------------------------ words

const COLOR_WORDS: Record<string, string> = { W: 'white', U: 'blue', B: 'black', R: 'red', G: 'green' };

/** Why a mark-spending ability can't be used now (N-21): no marks, or the mana it lacks. */
export function markAbilityBlockedReason(marks: number, mana: { generic: number; pips: Partial<Record<string, number>> } | undefined): string {
  if (marks <= 0) return 'No marks left';
  const colors = Object.keys(mana?.pips ?? {}).filter((c) => (mana?.pips[c] ?? 0) > 0);
  return colors.length === 1 ? `Needs ${COLOR_WORDS[colors[0]] ?? 'more'} mana` : 'Needs more mana';
}

/** The turn line (T-03a, T-10): "Turn 8 · Your Morning", or the foe's name in place of "Your". */
export function turnLineLabel(turn: number, phase: string | null, foeName: string | null): string {
  if (turn === 0 || phase === null) return '';
  const word = phase.charAt(0) + phase.slice(1).toLowerCase();
  return `Turn ${turn} · ${foeName === null ? 'Your' : `${foeName}'s`} ${word}`;
}

/** A history line for the banner: the [card] marks dropped. */
export function plainHistoryLine(line: string): string {
  return line.replace(/\[([^\]]+)\]/g, '$1');
}

/**
 * A waiting trigger's prompt on the phone (N-08): the card row above already
 * names the card, so "Hebe, Cupbearer of Olympus at Sunset: choose a creature
 * you control" reads "Choose a creature you control". A title that does not
 * lead with the card's name is kept whole.
 */
export function phoneTriggerTitle(title: string, cardName: string): string {
  if (!title.startsWith(cardName)) return title;
  const at = title.indexOf(': ', cardName.length);
  if (at < 0) return title;
  const rest = title.slice(at + 2);
  return rest.charAt(0).toUpperCase() + rest.slice(1);
}
