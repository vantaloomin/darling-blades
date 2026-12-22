import { describe, expect, it } from 'vitest';
import { EasyAI } from '../../src/ai/EasyAI';
import { MediumAI } from '../../src/ai/MediumAI';
import { buildDialAI } from '../../src/ai/tiers';
import { Game } from '../../src/engine/Game';
import type { AIPlayer } from '../../src/ai/AIPlayer';
import type { CardDb, Permanent } from '../../src/engine/types';
import { makeTestState, TEST_DB } from '../helpers';

// "Draw two cards; this deals 2 damage to you", shaped like Sea-Witch Contract
// (dt-sea-witch-contract), plus an Empower that gains the 2 back.
const DB: CardDb = {
  ...TEST_DB,
  pact: {
    id: 'pact',
    name: 'Pact',
    types: ['ritual'],
    subtypes: [],
    cost: { generic: 0, pips: { B: 1 } },
    colors: ['B'],
    abilities: [{ when: 'spell', ops: [{ op: 'draw', n: 2 }, { op: 'damage', n: 2, to: 'controller' }] }],
    empower: { cost: { generic: 0, pips: { B: 1 } }, ops: [{ op: 'gainLife', n: 2 }] },
    rarity: 'c',
  },
};

function permanent(iid: number, cardId: string, controller: 0 | 1): Partial<Permanent> {
  return { iid, cardId, controller, owner: controller, enteredThisTurn: false };
}

function gameAt(life: number, swamps: number): Game {
  const state = makeTestState({
    battlefield: Array.from({ length: swamps }, (_, i) => permanent(1 + i, 'swamp', 0)),
    hands: [['pact'], []],
    active: 0,
  });
  state.step = 'main1';
  state.players[0].life = life;
  state.players[0].deck = Array(10).fill('swamp');
  state.players[1].deck = Array(10).fill('swamp');
  return Game.restore(state, DB);
}

function play(make: () => AIPlayer, life: number, swamps: number): { cast: boolean; life: number; winner: unknown } {
  const game = gameAt(life, swamps);
  const action = make().chooseAction(game.viewFor(0), game.legalActions(0));
  if (action.type !== 'castSpell') return { cast: false, life: game.state.players[0].life, winner: game.state.winner };
  game.submit(0, action);
  return { cast: true, life: game.state.players[0].life, winner: game.state.winner };
}

const brains: [string, () => AIPlayer][] = [
  ['Medium', () => new MediumAI(DB)],
  ['Easy', () => new EasyAI(DB, 1)],
];

describe('a spell that deals damage to its own caster', () => {
  it.each(brains)('%s at 2 life does not cast it for 2 and lose', (_name, make) => {
    const result = play(make, 2, 1);
    expect(result.cast).toBe(false);
    expect(result.winner).toBeNull();
  });

  it.each(brains)('%s at 3 life still casts it and lives', (_name, make) => {
    const result = play(make, 3, 1);
    expect(result.cast).toBe(true);
    expect(result.life).toBe(1);
    expect(result.winner).toBeNull();
  });

  it.each(brains)('%s at 2 life casts it when the paid Empower gains the 2 back', (_name, make) => {
    const result = play(make, 2, 2);
    expect(result.cast).toBe(true);
    expect(result.life).toBe(2);
    expect(result.winner).toBeNull();
  });

  // The low Tower floors are Easy with seeded random mistakes; a mistake picks
  // from the whole legal list, so it has to leave the fatal cast out too.
  it('a noisy Tower-style brain never picks the fatal cast as its random mistake', () => {
    let castsWhenSafe = 0;
    for (let seed = 1; seed <= 60; seed++) {
      expect(play(() => buildDialAI('easy', 1, DB, seed), 2, 1).winner).toBeNull();
      if (play(() => buildDialAI('easy', 1, DB, seed), 3, 1).cast) castsWhenSafe++;
    }
    // The same mistakes do pick the cast when it is survivable, so the check above can fail.
    expect(castsWhenSafe).toBeGreaterThan(0);
  });
});
