/**
 * The print sheet: which card faces go on which page, and where the grid sits
 * on the paper. Each face is 63 x 88 mm (the size a standard card sleeve
 * holds), butted edge to edge so one cut frees two cards: nine a page, three
 * by three, on upright paper, or six a page, three by two, on paper turned
 * on its side, which leaves a wider border for printers that need one.
 *
 * Headless: no Phaser, no DOM. The faces are drawn by scene.ts and laid out on
 * the page by printSheetPanel.ts.
 */
import { decodeDeck, deckCodeErrorMessage } from '../meta/DeckCode';
import type { ForgeSet } from './setModel';

export const PRINT_CARD_MM = { w: 63, h: 88 } as const;
export type LayoutId = '3x3' | '3x2';

export interface SheetLayout {
  columns: number;
  rows: number;
  /** The paper is turned on its side. */
  landscape: boolean;
}

export const LAYOUTS: Readonly<Record<LayoutId, SheetLayout>> = {
  '3x3': { columns: 3, rows: 3, landscape: false },
  '3x2': { columns: 3, rows: 2, landscape: true },
};

export const LAYOUT_IDS = Object.keys(LAYOUTS) as LayoutId[];
export const perPage = (layout: LayoutId): number => LAYOUTS[layout].columns * LAYOUTS[layout].rows;
/** Every different face on the sheet is a decoded image, so the sheet is bounded: thirty pages of nine. */
export const MAX_PRINT_FACES = 270;
export const MAX_SET_COPIES = 4;

export type PaperId = 'letter' | 'a4';

export interface Paper {
  label: string;
  /** Millimetres, portrait. */
  w: number;
  h: number;
}

export const PAPERS: Readonly<Record<PaperId, Paper>> = {
  letter: { label: 'US Letter', w: 215.9, h: 279.4 },
  a4: { label: 'A4', w: 210, h: 297 },
};

export const PAPER_IDS = Object.keys(PAPERS) as PaperId[];

/** The outer strip of a sheet a home printer cannot print: about a quarter inch. */
export const PRINTER_BORDER_MM = 6.4;
/** The space left between cards when it is asked for, where the paper has room for it. */
export const MAX_GAP_MM = 3;

export interface SheetGeometry {
  /** The page as it is printed, millimetres: the paper, turned on its side for a landscape layout. */
  pageW: number;
  pageH: number;
  /** The space between neighbouring cards: 0 when they are butted edge to edge. */
  gap: number;
  /** The blank border left around the grid once it is centred on the page. */
  marginX: number;
  marginY: number;
}

/**
 * Where the grid sits. With `spaced`, cards stand apart by MAX_GAP_MM, or by
 * the most whole millimetres that still leave the printer its border (three by
 * three on US Letter has room for 1 mm), so every card can be cut on its own.
 */
export function sheetGeometry(paper: PaperId, layout: LayoutId, spaced = false): SheetGeometry {
  const { columns, rows, landscape } = LAYOUTS[layout];
  const pageW = landscape ? PAPERS[paper].h : PAPERS[paper].w;
  const pageH = landscape ? PAPERS[paper].w : PAPERS[paper].h;
  const room = (page: number, count: number, card: number): number => (
    count > 1 ? (page - 2 * PRINTER_BORDER_MM - count * card) / (count - 1) : MAX_GAP_MM
  );
  const gap = spaced
    ? Math.max(0, Math.min(MAX_GAP_MM, Math.floor(room(pageW, columns, PRINT_CARD_MM.w)), Math.floor(room(pageH, rows, PRINT_CARD_MM.h))))
    : 0;
  return {
    pageW,
    pageH,
    gap,
    marginX: (pageW - columns * PRINT_CARD_MM.w - (columns - 1) * gap) / 2,
    marginY: (pageH - rows * PRINT_CARD_MM.h - (rows - 1) * gap) / 2,
  };
}

/** Letter where it is the everyday paper (the US, Canada, Mexico, the Philippines), A4 everywhere else. */
export function defaultPaper(locale: string | undefined): PaperId {
  const region = /[-_]([A-Za-z]{2})\b/.exec(locale ?? '')?.[1]?.toUpperCase();
  return region && ['US', 'CA', 'MX', 'PH'].includes(region) ? 'letter' : 'a4';
}

/** One face and how many copies of it the sheet carries. */
export interface PrintLine {
  /** Unique within a sheet; the drawn face is looked up by it. */
  key: string;
  copies: number;
  face: { kind: 'game'; cardId: string } | { kind: 'set'; entryId: string };
}

export type PrintLinesResult =
  | { ok: true; lines: PrintLine[]; faces: number }
  | { ok: false; message: string };

export const faceCount = (lines: readonly PrintLine[]): number => lines.reduce((sum, line) => sum + line.copies, 0);

function bounded(lines: PrintLine[], emptyMessage: string): PrintLinesResult {
  const faces = faceCount(lines);
  if (faces === 0) return { ok: false, message: emptyMessage };
  if (faces > MAX_PRINT_FACES) {
    return { ok: false, message: `That's ${faces} cards. A print sheet holds up to ${MAX_PRINT_FACES}.` };
  }
  return { ok: true, lines, faces };
}

/**
 * Everything a deck code names, as game faces: the Darling first, then the
 * deck, then its Warchest Reserves. Copies of a card are gathered into one
 * line, in the order the card first appears, so its copies sit together on
 * the sheet.
 */
export function linesFromDeckCode(code: string, knownCardIds: readonly string[]): PrintLinesResult {
  const decoded = decodeDeck(code, knownCardIds);
  if (!decoded.ok) return { ok: false, message: deckCodeErrorMessage(decoded.error) };
  const known = new Set(knownCardIds);
  const copies = new Map<string, number>();
  const ids = [...(decoded.darlingId ? [decoded.darlingId] : []), ...decoded.cards, ...(decoded.landReserve ?? [])];
  for (const id of ids) {
    // A legacy code spells its ids out, so it can name a card this build does not have.
    if (!known.has(id)) return { ok: false, message: deckCodeErrorMessage('unknown-card') };
    copies.set(id, (copies.get(id) ?? 0) + 1);
  }
  const lines = [...copies].map(([cardId, count]): PrintLine => ({ key: `game:${cardId}`, copies: count, face: { kind: 'game', cardId } }));
  return bounded(lines, 'That deck code has no cards in it.');
}

/** Every card of the set, in set order, `copies` of each. */
export function linesFromSet(set: ForgeSet, copies: number): PrintLinesResult {
  const each = Math.min(MAX_SET_COPIES, Math.max(1, Math.trunc(copies) || 1));
  const lines = set.cards.map((entry): PrintLine => ({ key: `set:${entry.card.id}`, copies: each, face: { kind: 'set', entryId: entry.card.id } }));
  return bounded(lines, 'Your set has no cards yet. Save one to it first.');
}

/** The sheet's pages: each a list of line keys, one per face, as many to a page as the layout holds. */
export function paginate(lines: readonly PrintLine[], layout: LayoutId): string[][] {
  const faces = lines.flatMap((line) => Array.from({ length: line.copies }, () => line.key));
  const size = perPage(layout);
  const pages: string[][] = [];
  for (let start = 0; start < faces.length; start += size) pages.push(faces.slice(start, start + size));
  return pages;
}
