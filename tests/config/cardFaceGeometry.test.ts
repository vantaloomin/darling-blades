import { describe, expect, it } from 'vitest';
import {
  BADGE_TOP,
  CARD_FACE,
  CARD_FACE_H,
  CARD_FACE_W,
  FULL_ART_CENTRED,
  FULL_ART_FACE,
  FULL_ART_MAX_AUTO_SHIFT,
  FULL_ART_MIN_ZOOM,
  FULL_ART_NAME_PLATE,
  LAND_MANA_ROW,
  artBand,
  autoFullArtFraming,
  placeArt,
  toBake,
  type Rect,
} from '../../src/config/cardFaceGeometry';

const bottom = (r: Rect): number => r.y + r.h;
const inside = (inner: Rect, outer: Rect): boolean =>
  inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.w <= outer.x + outer.w && bottom(inner) <= bottom(outer);
const CARD: Rect = { x: -CARD_FACE_W / 2, y: -CARD_FACE_H / 2, w: CARD_FACE_W, h: CARD_FACE_H };

describe('card face geometry (R13: no flavor, the art window at 216)', () => {
  it('shows rows 17.3% to 82.7% of a 640x800 art file, the band the art bible composes for', () => {
    // Ruling D18 (docs/plan-1.9.md): the window is 264x216, which cover-crops
    // a 4:5 file to its middle 65.5%.
    const band = artBand(640, 800);
    expect(band.top).toBeCloseTo(0.173, 3);
    expect(band.bottom).toBeCloseTo(0.827, 3);
    expect(Math.round(band.top * 800)).toBe(138);
    expect(Math.round(band.bottom * 800)).toBe(662);
  });

  it('stacks the art window, the type band and the text box top to bottom without overlap', () => {
    expect(inside(CARD_FACE.art, CARD)).toBe(true);
    expect(CARD_FACE.typeBand.y).toBeGreaterThan(bottom(CARD_FACE.art));
    expect(CARD_FACE.textBox.y).toBeGreaterThan(bottom(CARD_FACE.typeBand));
    expect(inside(CARD_FACE.textBox, CARD)).toBe(true);
    // The type line sits on its band.
    expect(CARD_FACE.typeY).toBeGreaterThan(CARD_FACE.typeBand.y);
    expect(CARD_FACE.typeY).toBeLessThan(bottom(CARD_FACE.typeBand));
  });

  it('gives the rules text the text box down to the badge row', () => {
    expect(CARD_FACE.textTop).toBeGreaterThan(CARD_FACE.textBox.y);
    expect(CARD_FACE.boxBottom).toBeLessThan(BADGE_TOP);
    expect(CARD_FACE.boxBottom).toBeLessThanOrEqual(bottom(CARD_FACE.textBox));
    expect(FULL_ART_FACE.boxBottom).toBe(CARD_FACE.boxBottom);
  });

  it('keeps a land mana row inside the rules box, clear of the badge row and under a tapland line', () => {
    for (const size of [LAND_MANA_ROW.mono, LAND_MANA_ROW.multi]) {
      for (const face of [CARD_FACE, FULL_ART_FACE]) {
        const { bare, belowRules } = face.landRowY;
        expect(bare - size.pip / 2).toBeGreaterThanOrEqual(face.textTop);
        for (const y of [bare, belowRules]) expect(y + size.pip / 2).toBeLessThanOrEqual(BADGE_TOP - 2);
        // Room for the tapland's one 13 px rules line above the row.
        expect(belowRules - size.pip / 2 - face.textTop).toBeGreaterThanOrEqual(13);
      }
    }
  });

  it('bakes the frame at twice the card size, so the card corners are the canvas corners', () => {
    expect(toBake(CARD)).toEqual({ x: 0, y: 0, w: 600, h: 840 });
    for (const rect of [CARD_FACE.bake.art, CARD_FACE.bake.typeBand, CARD_FACE.bake.textBox]) {
      expect(inside(rect, { x: 0, y: 0, w: 600, h: 840 })).toBe(true);
    }
  });

  it('fills the frame interior on the full-art face', () => {
    expect(inside(FULL_ART_FACE.art, CARD)).toBe(true);
    expect(FULL_ART_FACE.art.x + FULL_ART_FACE.art.w / 2).toBe(0);
    expect(FULL_ART_FACE.art.y + FULL_ART_FACE.art.h / 2).toBe(0);
    expect(FULL_ART_FACE.art.h).toBeGreaterThan(CARD_FACE.art.h);
  });
});

describe('full-art framing', () => {
  const WINDOW = FULL_ART_FACE.art;
  /** Where a row of a 640x800 file lands on the card, card-local. */
  const rowY = (row: number, framing = FULL_ART_CENTRED): number => {
    const { scale, y } = placeArt(640, 800, WINDOW, framing);
    return y + (row - 400) * scale;
  };
  const band = artBand();
  const [bandTop, bandBottom] = [band.top * 800, band.bottom * 800];

  it('lifts what the regular card shows clear of the text, while there is room for it', () => {
    // Text that starts 20 px above the band's foot: a small overlap, so all of it clears.
    const textTop = rowY(bandBottom) - 20;
    expect(rowY(bandBottom, autoFullArtFraming(textTop))).toBeCloseTo(textTop, 5);
  });

  it('never lifts the regular card\'s top edge behind the name plate, however long the text', () => {
    const longest = autoFullArtFraming(-100);
    expect(longest.shift).toBe(FULL_ART_MAX_AUTO_SHIFT);
    expect(rowY(bandTop, longest)).toBeGreaterThanOrEqual(bottom(FULL_ART_NAME_PLATE));
  });

  it('leaves the picture centred when the text covers nothing the regular card shows', () => {
    expect(autoFullArtFraming(rowY(bandBottom) + 10)).toEqual(FULL_ART_CENTRED);
  });

  it('covers the window from its top edge down to the reported gap', () => {
    for (const framing of [
      FULL_ART_CENTRED,
      { shift: 0.2, zoom: 1 },
      { shift: 0, zoom: FULL_ART_MIN_ZOOM },
      { shift: 0.1, zoom: 0.92 },
    ]) {
      for (const [w, h] of [[640, 800], [320, 400]] as const) {
        const { scale, crop, x, y, gap } = placeArt(w, h, WINDOW, framing);
        // The crop stays inside the file, and lands on the window's top and sides.
        expect(crop.x).toBeGreaterThanOrEqual(-1e-6);
        expect(crop.y).toBeGreaterThanOrEqual(0);
        expect(crop.y + crop.h).toBeLessThanOrEqual(h + 1e-6);
        expect(x + (crop.x - w / 2) * scale).toBeCloseTo(WINDOW.x, 5);
        expect(crop.w * scale).toBeCloseTo(WINDOW.w, 5);
        expect(y + (crop.y - h / 2) * scale).toBeCloseTo(WINDOW.y, 5);
        expect(crop.h * scale + gap).toBeCloseTo(WINDOW.h, 5);
      }
    }
  });

  it('shows the full width of the file at the smallest zoom', () => {
    expect(placeArt(640, 800, WINDOW, { shift: 0, zoom: FULL_ART_MIN_ZOOM }).crop.w).toBeCloseTo(640, 5);
  });
});
