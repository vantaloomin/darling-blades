import { describe, expect, it } from 'vitest';
import { chooseBlocks } from '../../src/ai/combatPlans';
import { MediumAI } from '../../src/ai/MediumAI';
import { makePersonality } from '../../src/ai/personality';
import { opImpactValue } from '../../src/ai/value';
import { Game } from '../../src/engine/Game';
import type { Permanent } from '../../src/engine/types';
import { viewFor } from '../../src/engine/view';
import { board, ref } from '../drownedDeepFixture';
import { pearl, pearlDb as db } from '../pearlFixture';

const lands: Partial<Permanent>[] = [10, 11].map((iid) => ({ iid, cardId: 'forest', controller: 0 }));

/** The Pearl the Medium brain spends from its Afternoon, or null. */
function spent(...battlefield: Partial<Permanent>[]) {
  const state = board([[], []], [...lands, ...battlefield]);
  state.step = 'main2';
  const game = Game.restore(state, db);
  const action = new MediumAI(db).chooseAction(game.viewFor(0), game.legalActions(0));
  return action.type === 'activate' ? action : null;
}

describe('the brains spend Pearls', () => {
  it('cashes a Tide Pearl with mana to spare', () => {
    expect(spent(pearl(1, 'Tide'))).toMatchObject({ iid: 1 });
  });

  it('spends an Ember Pearl on a creature it kills, not on one that heals at Sunset', () => {
    expect(spent(pearl(1, 'Ember'), { iid: 2, cardId: 'giant', controller: 1 })).toBeNull();
    expect(spent(pearl(1, 'Ember'), { iid: 2, cardId: 'giant', controller: 1 }, { iid: 3, cardId: 'plain-raider', controller: 1 }))
      .toMatchObject({ iid: 1, targets: [ref(3)] });
  });

  it.each(['hoarder', 'hoard-dawn'])('keeps the last Pearl a %s needs, and spends a second one', (cardId) => {
    const reader = { iid: 5, cardId, controller: 0 as const };
    expect(spent(reader, pearl(1, 'Tide'))).toBeNull();
    expect(spent(reader, pearl(1, 'Tide'), pearl(2, 'Night'))).not.toBeNull();
  });
});

describe('the brains use a card built like a Pearl', () => {
  const opened = (life: number) => {
    const state = board([[], []], [...lands, { iid: 1, cardId: 'one-use-box', controller: 0 }]);
    state.step = 'main2';
    state.players[0].life = life;
    const game = Game.restore(state, db);
    return new MediumAI(db).chooseAction(game.viewFor(0), game.legalActions(0)).type === 'activate';
  };

  it('opens the box for two cards at a healthy life total, never when the damage kills', () => {
    expect(opened(20)).toBe(true);
    expect(opened(3)).toBe(false);
  });
});

describe('the brains price making a Pearl', () => {
  it('a duplicate is worth its sale, well under a new one', () => {
    const op = { op: 'createToken', token: 'tok-tide-pearl', count: 1 } as const;
    const value = (...battlefield: Partial<Permanent>[]) =>
      opImpactValue(op, undefined, undefined, { view: viewFor(board([[], []], battlefield), 0), db });
    expect(value(pearl(1, 'Tide'))).toBeGreaterThan(0);
    expect(value(pearl(1, 'Tide'))).toBeLessThan(value() / 2);
    expect(value(pearl(1, 'Tide', 1))).toBe(value());
  });

  it('blocks a Plunder creature where it lets the same body without Plunder through', () => {
    const blocks = (attacker: string, ...pearls: Partial<Permanent>[]) => {
      const state = board([[], []], [
        { iid: 1, cardId: attacker, controller: 0, tapped: true }, { iid: 2, cardId: 'body', controller: 1 }, ...pearls,
      ]);
      state.step = 'combat';
      state.awaiting = { kind: 'declareBlockers', player: 1 };
      state.combat = { attackers: [1], blocks: [], phase: 'attackersDeclared', damagePrevented: false };
      const view = Game.restore(state, db).viewFor(1);
      return chooseBlocks(view.battlefield, db, 1, view.you.life, view.combat!, 0, makePersonality({ blockThreshold: 0 }));
    };
    expect(blocks('plain-raider')).toEqual([]);
    expect(blocks('raider')).toEqual([{ blocker: 2, attacker: 1 }]);
    // The Pearl it would make is a duplicate, so there is little to deny.
    expect(blocks('raider', pearl(3, 'Tide'))).toEqual([]);
  });
});
