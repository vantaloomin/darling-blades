import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FULL_ART_FACE, FULL_ART_MIN_ZOOM, placeArt } from '../../src/config/cardFaceGeometry';
import { FULL_ART_FRAMINGS, fullArtFramingFor } from '../../src/data/fullArtFraming';

describe('hand-set full-art framings', () => {
  it('each names a picture the game ships', () => {
    const missing = Object.keys(FULL_ART_FRAMINGS).filter((key) => !existsSync(`public/assets/art/cards/${key}.webp`));
    expect(missing).toEqual([]);
  });

  it('each keeps to the picture: no blank sides, and enough picture left to mirror into the gap', () => {
    for (const [key, framing] of Object.entries(FULL_ART_FRAMINGS)) {
      expect(framing.zoom, key).toBeGreaterThanOrEqual(FULL_ART_MIN_ZOOM);
      expect(framing.shift, key).toBeGreaterThanOrEqual(0);
      const { gap } = placeArt(640, 800, FULL_ART_FACE.art, framing);
      // More than a third of the card would be a mirror image, not a picture.
      expect(gap, key).toBeLessThan(FULL_ART_FACE.art.h / 3);
    }
  });

  it('is looked up by the picture a card uses, and by land style', () => {
    const framed = Object.keys(FULL_ART_FRAMINGS)[0];
    expect(fullArtFramingFor({ id: framed })).toBe(FULL_ART_FRAMINGS[framed]);
    expect(fullArtFramingFor({ id: 'a-reprint', artRef: framed })).toBe(FULL_ART_FRAMINGS[framed]);
    expect(fullArtFramingFor({ id: framed, artRef: 'another-picture' })).toBeUndefined();
    expect(fullArtFramingFor({ id: framed }, 'some-style')).toBeUndefined();
  });
});
