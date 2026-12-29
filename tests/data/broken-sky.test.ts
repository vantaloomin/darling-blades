import { describe, expect, it, vi } from 'vitest';
import { FEATURES } from '../../src/config/features';
import { ALL_CARDS, CARD_DB } from '../../src/data/catalog';
import { BROKEN_SKY } from '../../src/data/cards/broken-sky';
import { cardMechanics } from '../../src/data/glossary';
import { isLiveCollectible, livenessStamp } from '../../src/data/liveness';
import { packPool } from '../../src/meta/PackOpener';

const count = <K extends string>(keys: readonly K[]): Record<string, number> =>
  keys.reduce<Record<string, number>>((all, key) => ({ ...all, [key]: (all[key] ?? 0) + 1 }), {});

describe('The Broken Sky', () => {
  it('is the 151 the owner locked, at the approved rarity counts', () => {
    expect(BROKEN_SKY).toHaveLength(151);
    expect(count(BROKEN_SKY.map((c) => c.rarity))).toEqual({ c: 74, r: 46, sr: 14, ssr: 10, ur: 7 });
  });

  it('stays out of every live pool until its switch flips', () => {
    const was = FEATURES.brokenSkyLive;
    const live = () => ALL_CARDS.filter((c) => c.set === 'broken-sky' && isLiveCollectible(c)).length;
    try {
      FEATURES.brokenSkyLive = false;
      const stamp = livenessStamp();
      expect(live()).toBe(0);
      expect(packPool(CARD_DB, 'c').filter((id) => id.startsWith('bs-'))).toEqual([]);
      FEATURES.brokenSkyLive = true;
      expect(live()).toBe(151);
      expect(livenessStamp()).not.toBe(stamp);
    } finally {
      FEATURES.brokenSkyLive = was;
    }
  });

  it('its rungs, their gold and its decks join the game with the switch', async () => {
    const load = async (live: boolean) => {
      vi.resetModules();
      Object.assign((await import('../../src/config/features')).FEATURES, { brassCourtLive: true, brokenSkyLive: live });
      const { AVATARS } = await import('../../src/data/opponents');
      const { THEME_DECKS } = await import('../../src/data/starterDecks');
      const { DARLINGS_PRECONS } = await import('../../src/data/darlingsPrecons');
      const { ECONOMY } = await import('../../src/config/rules');
      const { ENDLESS_ROSTER } = await import('../../src/data/story/endless');
      return {
        rungs: Math.max(...AVATARS.map((a) => a.tier)), gold: ECONOMY.gauntletRungGold.length,
        theme: THEME_DECKS.some((d) => d.id === 'theme-broken-sky'),
        darlings: DARLINGS_PRECONS.some((d) => d.id === 'darlings-erlang-shen'),
        endless: ENDLESS_ROSTER.filter((id) => id === 'sima-yue' || id === 'gonggong').length,
      };
    };
    try {
      expect(await load(false)).toEqual({ rungs: 32, gold: 32, theme: false, darlings: false, endless: 0 });
      expect(await load(true)).toEqual({ rungs: 34, gold: 34, theme: true, darlings: true, endless: 0 });
    } finally {
      vi.resetModules();
    }
  });

  it('no card outside the set uses its two mechanics', () => {
    const uses = (c: (typeof ALL_CARDS)[number]) => cardMechanics(c).some((id) => ['promote', 'downfall'].includes(id));
    expect(ALL_CARDS.filter((c) => uses(c) && c.set !== 'broken-sky').map((c) => c.id)).toEqual([]);
    expect(BROKEN_SKY.filter(uses).length).toBeGreaterThan(35);
  });

  it('every Promote names a type that other creatures in the set have', () => {
    for (const card of BROKEN_SKY.filter((c) => c.promote)) {
      const bases = BROKEN_SKY.filter((c) => c.id !== card.id && c.subtypes.includes(card.promote!.subtype));
      expect(bases.length, card.id).toBeGreaterThan(5);
    }
  });
});
