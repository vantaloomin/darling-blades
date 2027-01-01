import { describe, expect, it, vi } from 'vitest';
import { FEATURES } from '../../src/config/features';
import { ALL_CARDS, CARD_DB } from '../../src/data/catalog';
import { PEARLS } from '../../src/data/cards/pearls';
import { PEARLS_AND_PLUNDER } from '../../src/data/cards/pearls-and-plunder';
import { isLiveCollectible } from '../../src/data/liveness';
import { Game } from '../../src/engine/Game';
import { cardMechanics } from '../../src/data/glossary';
import { packPool } from '../../src/meta/PackOpener';
import { board, card, ref } from '../drownedDeepFixture';
import { pearl } from '../pearlFixture';

const count = <K extends string>(keys: readonly K[]): Record<string, number> =>
  keys.reduce<Record<string, number>>((all, key) => ({ ...all, [key]: (all[key] ?? 0) + 1 }), {});

describe('Pearls and Plunder', () => {
  it('is the 150 the owner locked, at the brief’s rarity counts', () => {
    expect(PEARLS_AND_PLUNDER).toHaveLength(150);
    expect(count(PEARLS_AND_PLUNDER.map((c) => c.rarity))).toEqual({ c: 74, r: 45, sr: 14, ssr: 10, ur: 7 });
  });

  it('stays out of every live pool until its switch flips', () => {
    const was = FEATURES.pearlsAndPlunderLive;
    const live = () => ALL_CARDS.filter((c) => c.set === 'pearls-and-plunder' && isLiveCollectible(c)).length;
    try {
      FEATURES.pearlsAndPlunderLive = false;
      expect(live()).toBe(0);
      expect(packPool(CARD_DB, 'c').filter((id) => id.startsWith('pp-'))).toEqual([]);
      FEATURES.pearlsAndPlunderLive = true;
      expect(live()).toBe(150);
    } finally {
      FEATURES.pearlsAndPlunderLive = was;
    }
  });

  it('its rungs, their gold and its theme deck join the game with the switch', async () => {
    const load = async (live: boolean) => {
      vi.resetModules();
      // The Brass Court's rungs come after these two, so its own switch stays off here.
      Object.assign((await import('../../src/config/features')).FEATURES, { pearlsAndPlunderLive: live, brassCourtLive: false });
      const { AVATARS } = await import('../../src/data/opponents');
      const { THEME_DECKS } = await import('../../src/data/starterDecks');
      const { ECONOMY } = await import('../../src/config/rules');
      return {
        rungs: Math.max(...AVATARS.map((a) => a.tier)), gold: ECONOMY.gauntletRungGold.length,
        deck: THEME_DECKS.some((d) => d.id === 'theme-pearls-and-plunder'),
      };
    };
    try {
      expect(await load(false)).toEqual({ rungs: 28, gold: 28, deck: false });
      expect(await load(true)).toEqual({ rungs: 30, gold: 30, deck: true });
    } finally {
      vi.resetModules();
    }
  });

  it('no card from an earlier set reads or makes a Pearl', () => {
    const pearlCards = ALL_CARDS.filter((c) => cardMechanics(c).includes('pearl'));
    expect(pearlCards.length).toBeGreaterThan(PEARLS.length);
    expect(pearlCards.filter((c) => !['pearls-and-plunder', 'brass-court'].includes(c.set!)).map((c) => c.id)).toEqual([]);
  });

  it('Trouble at the Watering Hole Marks the hunter before the Hunt, on the one target it names', () => {
    const hunt = (...pearls: ReturnType<typeof pearl>[]) => {
      const state = board([['pp-trouble-at-the-watering-hole'], []], [
        ...[10, 11, 12].map((iid) => ({ iid, cardId: 'land-forest', controller: 0 as const })),
        { iid: 1, cardId: 'pp-raft-racing-islander', controller: 0 }, { iid: 2, cardId: 'reef', controller: 1 }, ...pearls,
      ]);
      const game = Game.restore(state, { ...CARD_DB, reef: card('reef', { attack: 0, defense: 9 }) });
      game.submit(0, { type: 'castSpell', handIndex: 0, targets: [ref(1), ref(2)] });
      for (let i = 0; i < 5 && game.awaiting.kind !== 'main'; i++) {
        if (game.awaiting.kind === 'gameOver') break;
        game.submit(game.awaiting.player, { type: 'passResponse' });
      }
      return game.state.battlefield.find((perm) => perm.iid === 2)!.damage;
    };
    const attack = CARD_DB['pp-raft-racing-islander'].attack!;
    expect(hunt()).toBe(attack);
    expect(hunt(pearl(20, 'Tide'))).toBe(attack + 1);
  });
});
