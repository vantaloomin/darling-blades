import { afterEach, describe, expect, it } from 'vitest';
import { FEATURES } from '../../src/config/features';
import {
  CARD_BACKS,
  COSMETIC_CATALOG,
  DEFAULT_CARD_BACK_ID,
  DEFAULT_PLAYMAT_ID,
  PLAYMATS,
  cardBackTextureKey,
  isCosmeticOwned,
  liveCardBacks,
  livePlaymats,
  playmatForId,
} from '../../src/meta/cosmetics';

describe('cosmetics catalog', () => {
  const brassWasLive = FEATURES.brassCourtLive;
  afterEach(() => {
    FEATURES.brassCourtLive = brassWasLive;
  });

  it("hides a set's styles from the pickers until the set is live", () => {
    const sets = (): (string | undefined)[] => [...liveCardBacks(), ...livePlaymats()].map((entry) => entry.set);
    FEATURES.brassCourtLive = false;
    expect(sets()).not.toContain('brass-court');
    FEATURES.brassCourtLive = true;
    expect(sets().filter((set) => set === 'brass-court')).toHaveLength(2);
  });

  it('ships the v1 card-back and playmat catalog as default-unlock cosmetics', () => {
    expect(new Set(COSMETIC_CATALOG.map((entry) => entry.id)).size).toBe(COSMETIC_CATALOG.length);
    expect(COSMETIC_CATALOG.every((entry) => entry.unlock === 'default')).toBe(true);
    expect(COSMETIC_CATALOG.every((entry) => !entry.name.includes('—') && !entry.blurb.includes('—'))).toBe(true);
    expect(COSMETIC_CATALOG.every((entry) => !/isn't just/i.test(`${entry.name} ${entry.blurb}`))).toBe(true);
  });

  it('keeps the default texture and equipment policy canonical', () => {
    expect(cardBackTextureKey(null)).toBe('cardback');
    expect(cardBackTextureKey(DEFAULT_CARD_BACK_ID)).toBe('cardback');
    expect(cardBackTextureKey(CARD_BACKS[1].id)).toBe(`cardback-${CARD_BACKS[1].id}`);
    expect(cardBackTextureKey('junk')).toBe('cardback');
    expect(isCosmeticOwned(DEFAULT_CARD_BACK_ID, [])).toBe(true);
    expect(isCosmeticOwned(PLAYMATS[1].id, [])).toBe(true);
    expect(isCosmeticOwned('junk', [])).toBe(false);
    expect(playmatForId('junk').id).toBe(DEFAULT_PLAYMAT_ID);
  });
});
