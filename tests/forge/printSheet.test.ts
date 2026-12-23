import { describe, expect, it } from 'vitest';
import { ALL_CARDS } from '../../src/data/catalog';
import { encodeDeck } from '../../src/meta/DeckCode';
import {
  MAX_PRINT_FACES,
  PAPER_IDS,
  PRINT_PER_PAGE,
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
  it('puts nine faces on a page, keeps a card\'s copies together and loses none', () => {
    const result = linesFromSet(setOf(7), 3);
    if (!result.ok) throw new Error('expected lines');
    const pages = paginate(result.lines);
    expect(pages.map((page) => page.length)).toEqual([9, 9, 3]);
    expect(pages.flat()).toEqual(result.lines.flatMap((line) => [line.key, line.key, line.key]));
    expect(pages.flat().length).toBe(faceCount(result.lines));
    expect(PRINT_PER_PAGE).toBe(9);
  });

  it('fits the grid on each paper with a border a home printer can leave blank', () => {
    // Home printers cannot print the outer ~6.4 mm (a quarter inch) of a sheet.
    for (const paper of PAPER_IDS) {
      const { marginX, marginY } = sheetGeometry(paper);
      expect(marginX, `${paper} side border`).toBeGreaterThanOrEqual(6.4);
      expect(marginY, `${paper} top border`).toBeGreaterThanOrEqual(6.4);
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
