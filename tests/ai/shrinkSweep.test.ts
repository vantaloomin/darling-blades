import { describe, expect, it } from 'vitest';
import { HardAI } from '../../src/ai/HardAI';
import { MediumAI } from '../../src/ai/MediumAI';
import { Game } from '../../src/engine/Game';
import type { AIPlayer } from '../../src/ai/AIPlayer';
import type { CardDb, Permanent } from '../../src/engine/types';
import { makeTestState, TEST_DB } from '../helpers';

// A one-mana "-1/-1 to every creature until Sunset" ritual, shaped like
// Creeping Malaise (so-creeping-malaise).
const DB: CardDb = {
  ...TEST_DB,
  shrink_all: {
    id: 'shrink_all',
    name: 'Shrink All',
    types: ['ritual'],
    subtypes: [],
    cost: { generic: 0, pips: { B: 1 } },
    colors: ['B'],
    abilities: [{ when: 'spell', ops: [{ op: 'boost', p: -1, t: -1, scope: 'all' }] }],
    rarity: 'c',
  },
};

function permanent(iid: number, cardId: string, controller: 0 | 1): Partial<Permanent> {
  return { iid, cardId, controller, owner: controller, enteredThisTurn: false };
}

function gameWith(theirs: string[], step: 'main1' | 'main2' = 'main1'): Game {
  const state = makeTestState({
    battlefield: [permanent(1, 'swamp', 0), ...theirs.map((id, i) => permanent(10 + i, id, 1))],
    hands: [['shrink_all'], []],
    active: 0,
  });
  state.step = step;
  return Game.restore(state, DB);
}

const brains: [string, () => AIPlayer][] = [
  ['Medium', () => new MediumAI(DB)],
  ['Hard', () => new HardAI(DB)],
];

describe('a symmetric until-Sunset shrink sweep', () => {
  it.each(brains)('%s does not fire it into four 2/2s it cannot kill', (_name, make) => {
    const game = gameWith(['bear', 'bear', 'bear', 'bear']);
    const action = make().chooseAction(game.viewFor(0), game.legalActions(0));
    expect(action.type).toBe('passStep');
  });

  it.each(brains)('%s does not fire it in main two, after combat, into 2/2s', (_name, make) => {
    const game = gameWith(['bear', 'bear', 'bear', 'bear'], 'main2');
    const action = make().chooseAction(game.viewFor(0), game.legalActions(0));
    expect(action.type).toBe('passStep');
  });

  it.each(brains)('%s still fires it when it kills three of their 1/1s', (_name, make) => {
    const game = gameWith(['elf', 'elf', 'elf']);
    const action = make().chooseAction(game.viewFor(0), game.legalActions(0));
    expect(action.type).toBe('castSpell');
    game.submit(0, action);
  });
});
