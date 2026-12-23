/**
 * The print sheet: which card faces go on which page, and where the grid sits
 * on the paper. Nine faces a page, three by three, each 63 x 88 mm (the size a
 * standard card sleeve holds), butted edge to edge so one cut frees two cards.
 *
 * Headless: no Phaser, no DOM. The faces are drawn by scene.ts and laid out on
 * the page by printSheetPanel.ts.
 */
import { decodeDeck, deckCodeErrorMessage } from '../meta/DeckCode';
import type { ForgeSet } from './setModel';

export const PRINT_CARD_MM = { w: 63, h: 88 } as const;
export const PRINT_COLUMNS = 3;
export const PRINT_ROWS = 3;
export const PRINT_PER_PAGE = PRINT_COLUMNS * PRINT_ROWS;
/** Thirty pages. Every face on the sheet is a decoded image, so the sheet is bounded. */
export const MAX_PRINT_FACES = 30 * PRINT_PER_PAGE;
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

/** The grid's size, and the blank border left around it once it is centred on the paper. */
export function sheetGeometry(paper: PaperId): { gridW: number; gridH: number; marginX: number; marginY: number } {
  const gridW = PRINT_COLUMNS * PRINT_CARD_MM.w;
  const gridH = PRINT_ROWS * PRINT_CARD_MM.h;
  return { gridW, gridH, marginX: (PAPERS[paper].w - gridW) / 2, marginY: (PAPERS[paper].h - gridH) / 2 };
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

/** The sheet's pages: each a list of line keys, one per face, nine to a page. */
export function paginate(lines: readonly PrintLine[]): string[][] {
  const faces = lines.flatMap((line) => Array.from({ length: line.copies }, () => line.key));
  const pages: string[][] = [];
  for (let start = 0; start < faces.length; start += PRINT_PER_PAGE) pages.push(faces.slice(start, start + PRINT_PER_PAGE));
  return pages;
}
