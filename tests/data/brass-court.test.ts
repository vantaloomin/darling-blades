import { describe, expect, it } from 'vitest';
import { FEATURES } from '../../src/config/features';
import { ALL_CARDS, CARD_DB } from '../../src/data/catalog';
import { BRASS_COURT } from '../../src/data/cards/brass-court';
import { cardMechanics } from '../../src/data/glossary';
import { isLiveCollectible, livenessStamp } from '../../src/data/liveness';
import { packPool } from '../../src/meta/PackOpener';

const count = <K extends string>(keys: readonly K[]): Record<string, number> =>
  keys.reduce<Record<string, number>>((all, key) => ({ ...all, [key]: (all[key] ?? 0) + 1 }), {});

describe('The Brass Court', () => {
  it('is the 264 the owner locked, at the approved rarity counts', () => {
    expect(BRASS_COURT).toHaveLength(264);
    expect(count(BRASS_COURT.map((c) => c.rarity))).toEqual({ c: 123, r: 82, sr: 29, ssr: 17, ur: 13 });
  });

  it('stays out of every live pool until its switch flips', () => {
    const was = FEATURES.brassCourtLive;
    const live = () => ALL_CARDS.filter((c) => c.set === 'brass-court' && isLiveCollectible(c)).length;
    try {
      FEATURES.brassCourtLive = false;
      const stamp = livenessStamp();
      expect(live()).toBe(0);
      expect(packPool(CARD_DB, 'c').filter((id) => id.startsWith('bc-'))).toEqual([]);
      FEATURES.brassCourtLive = true;
      expect(live()).toBe(264);
      expect(livenessStamp()).not.toBe(stamp);
    } finally {
      FEATURES.brassCourtLive = was;
    }
  });

  it('no card outside the set uses its three mechanics', () => {
    const uses = (c: (typeof ALL_CARDS)[number]) => cardMechanics(c).some((id) => ['fullSteam', 'salvage', 'rig'].includes(id));
    expect(ALL_CARDS.filter((c) => uses(c) && c.set !== 'brass-court').map((c) => c.id)).toEqual([]);
    expect(BRASS_COURT.filter(uses).length).toBeGreaterThan(50);
  });
});
