import { describe, expect, it } from 'vitest';
import { ALL_CARDS } from '../../src/data/catalog';
import { encodeDeck } from '../../src/meta/DeckCode';
import {
  LAYOUT_IDS,
  MAX_GAP_MM,
  MAX_PRINT_FACES,
  PAPERS,
  PAPER_IDS,
  PRINT_CARD_MM,
  PRINTER_BORDER_MM,
  defaultPaper,
  faceCount,
  linesFromDeckCode,
  linesFromSet,
  paginate,
  sheetGeometry,
} from '../../src/forge/printSheet';
import { fromCardDef } from '../../src/forge/logic';
import { emptySet, entryFromState, type ForgeSet } from '../../src/forge/setModel';

const COLLECTIBLE = ALL_CARDS.filter((card) => !card.token);
const IDS = COLLECTIBLE.map((card) => card.id);
const [A, B, C, D] = IDS;

function setOf(count: number): ForgeSet {
  return { ...emptySet(), cards: COLLECTIBLE.slice(0, count).map((card, index) => entryFromState(fromCardDef(card), `forge-card-${index + 1}`)) };
}

describe('print sheet from a deck code', () => {
  it('prints every card the code names, with copies gathered where the card first appears', () => {
    const result = linesFromDeckCode(encodeDeck({ cards: [A, B, A, A, C] }), IDS);
    expect(result).toMatchObject({ ok: true, faces: 5 });
    if (!result.ok) return;
    expect(result.lines.map((line) => [line.face, line.copies])).toEqual([
      [{ kind: 'game', cardId: A }, 3],
      [{ kind: 'game', cardId: B }, 1],
      [{ kind: 'game', cardId: C }, 1],
    ]);
  });

  it('includes the Darling and the Warchest Reserves, which are part of the deck on the table', () => {
    const code = encodeDeck({ cards: [A, A, B], format: 'darlings', darlingId: C, landReserve: [D, D, A] });
    const result = linesFromDeckCode(code, IDS);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.faces).toBe(7);
    expect(result.lines.map((line) => [line.key, line.copies])).toEqual([
      [`game:${C}`, 1],
      [`game:${A}`, 3],
      [`game:${B}`, 1],
      [`game:${D}`, 2],
    ]);
  });

  it('refuses a code that is unreadable or names a card this build does not have', () => {
    expect(linesFromDeckCode('', IDS).ok).toBe(false);
    expect(linesFromDeckCode('not a deck code', IDS).ok).toBe(false);
    expect(linesFromDeckCode(encodeDeck({ cards: [A, B] }), [A]).ok).toBe(false);
    // A legacy code spells its ids out, so only the sheet's own check can catch an unknown one.
    expect(linesFromDeckCode(`DBD1-${btoa(JSON.stringify(['no-such-card'])).replace(/=+$/, '')}`, IDS).ok).toBe(false);
  });

  it('refuses a sheet past the page cap', () => {
    const big = encodeDeck({ cards: Array.from({ length: 240 }, () => A), format: 'warchest', landReserve: Array.from({ length: 240 }, () => B) });
    const result = linesFromDeckCode(big, IDS);
    expect(240 + 240).toBeGreaterThan(MAX_PRINT_FACES);
    expect(result.ok).toBe(false);
  });
});

describe('print sheet from a set', () => {
  it('prints each card of the set the asked number of times, clamped to what the control allows', () => {
    const set = setOf(3);
    const twice = linesFromSet(set, 2);
    expect(twice).toMatchObject({ ok: true, faces: 6 });
    expect(linesFromSet(set, 99)).toMatchObject({ ok: true, faces: 12 });
    expect(linesFromSet(set, 0)).toMatchObject({ ok: true, faces: 3 });
    expect(linesFromSet(set, Number.NaN)).toMatchObject({ ok: true, faces: 3 });
    expect(linesFromSet(emptySet(), 1).ok).toBe(false);
  });
});

describe('print sheet pages', () => {
  it('puts nine faces on an upright page and six on a sideways one, keeps copies together and loses none', () => {
    const result = linesFromSet(setOf(7), 3);
    if (!result.ok) throw new Error('expected lines');
    const faces = result.lines.flatMap((line) => [line.key, line.key, line.key]);
    const upright = paginate(result.lines, '3x3');
    expect(upright.map((page) => page.length)).toEqual([9, 9, 3]);
    expect(upright.flat()).toEqual(faces);
    const sideways = paginate(result.lines, '3x2');
    expect(sideways.map((page) => page.length)).toEqual([6, 6, 6, 3]);
    expect(sideways.flat()).toEqual(faces);
    expect(faces.length).toBe(faceCount(result.lines));
  });

  it('fits the grid on each paper in each layout, butted or spaced, inside the border a home printer leaves blank', () => {
    for (const paper of PAPER_IDS) {
      for (const layout of LAYOUT_IDS) {
        for (const spaced of [false, true]) {
          const { pageW, pageH, marginX, marginY } = sheetGeometry(paper, layout, spaced);
          const name = `${paper} ${layout}${spaced ? ' spaced' : ''}`;
          expect(marginX, `${name} side border`).toBeGreaterThanOrEqual(PRINTER_BORDER_MM);
          expect(marginY, `${name} top border`).toBeGreaterThanOrEqual(PRINTER_BORDER_MM);
          expect([pageW, pageH].sort(), `${name} is the paper`).toEqual([PAPERS[paper].w, PAPERS[paper].h].sort());
        }
      }
    }
  });

  it('spaces cards by the full gap where the paper has room, and by what fits where it does not', () => {
    expect(sheetGeometry('a4', '3x3').gap).toBe(0);
    expect(sheetGeometry('a4', '3x3', true).gap).toBe(MAX_GAP_MM);
    expect(sheetGeometry('a4', '3x2', true).gap).toBe(MAX_GAP_MM);
    expect(sheetGeometry('letter', '3x2', true).gap).toBe(MAX_GAP_MM);
    // Nine cards fill all but 15 mm of a Letter page's height: 1 mm between rows is all it can spare.
    expect(sheetGeometry('letter', '3x3', true).gap).toBe(1);
  });

  it('turns the paper on its side for the three by two layout, where the grid is wider than tall', () => {
    for (const paper of PAPER_IDS) {
      const sideways = sheetGeometry(paper, '3x2');
      expect(sideways.pageW).toBeGreaterThan(sideways.pageH);
      expect(sideways.pageW - 2 * sideways.marginX).toBeCloseTo(3 * PRINT_CARD_MM.w, 6);
      expect(sideways.pageH - 2 * sideways.marginY).toBeCloseTo(2 * PRINT_CARD_MM.h, 6);
      const upright = sheetGeometry(paper, '3x3');
      expect(upright.pageH).toBeGreaterThan(upright.pageW);
    }
  });

  it('starts on Letter where Letter is the everyday paper and on A4 elsewhere', () => {
    expect(defaultPaper('en-US')).toBe('letter');
    expect(defaultPaper('fr-CA')).toBe('letter');
    expect(defaultPaper('en-GB')).toBe('a4');
    expect(defaultPaper('de')).toBe('a4');
    expect(defaultPaper(undefined)).toBe('a4');
  });
});
