import { describe, expect, it } from 'vitest';
import type { AIPlayer } from '../../src/ai/AIPlayer';
import { EasyAI } from '../../src/ai/EasyAI';
import { MediumAI } from '../../src/ai/MediumAI';
import { buildDialAI } from '../../src/ai/tiers';
import { withoutSelfLethalCasts } from '../../src/ai/value';
import { Game } from '../../src/engine/Game';
import type { CardDb, CardDef, Permanent } from '../../src/engine/types';
import { makeTestState, TEST_DB } from '../helpers';

const card = (id: string, rest: Partial<CardDef>): CardDef => ({
  id, name: id, types: ['ritual'], subtypes: [], cost: { generic: 0, pips: { B: 1 } }, colors: ['B'], rarity: 'c', ...rest,
});

const DB: CardDb = {
  ...TEST_DB,
  study: card('study', { abilities: [{ when: 'spell', ops: [{ op: 'draw', n: 2 }] }] }),
  // "Put the top three cards of your library into your graveyard, then draw a
  // card", shaped like Seeress of the Mist Well (rg-mist-seer).
  seer: card('seer', {
    types: ['creature'], attack: 2, defense: 3,
    abilities: [{ when: 'arrives', ops: [{ op: 'grind', n: 3, who: 'self' }, { op: 'draw', n: 1 }] }],
  }),
  // "Return target creature card from your graveyard to the battlefield",
  // shaped like Call the Einherjar.
  // "Put the top three cards of your library into your graveyard", shaped like Hel's Handmaiden.
  digger: card('digger', {
    types: ['creature'], attack: 3, defense: 3,
    abilities: [{ when: 'arrives', ops: [{ op: 'grind', n: 3, who: 'self' }] }],
  }),
  summons: card('summons', { abilities: [{ when: 'spell', targets: [{ what: 'yourGraveCreature' }], ops: [{ op: 'raise' }] }] }),
  bolt: card('bolt', { abilities: [{ when: 'spell', targets: [{ what: 'any' }], ops: [{ op: 'damage', n: 3, to: 'target' }] }] }),
  page: card('page', { types: ['creature'], cost: { generic: 9, pips: {} }, colors: [], attack: 1, defense: 1, skim: { cost: { generic: 1, pips: {} } } }),
  // A Quest whose first chapter hurts its owner, shaped like The Green Knight's Challenge.
  dare: card('dare', {
    types: ['enchantment'], subtypes: ['Quest'],
    chapters: [[{ op: 'damage', n: 2, to: 'controller' }], [{ op: 'draw', n: 1 }], [{ op: 'draw', n: 2 }]],
  }),
  scribe: card('scribe', { types: ['creature'], attack: 1, defense: 1, activated: { cost: { tap: true }, ops: [{ op: 'draw', n: 1 }] } }),
  // "Whenever you cast a Charm, draw a card. This triggers only once each turn", shaped like Sherlock Holmes.
  sleuth: card('sleuth', {
    types: ['creature'], attack: 3, defense: 4,
    abilities: [{ when: 'youCastCharm', ops: [{ op: 'draw', n: 1 }], oncePerTurn: true }],
  }),
  // "Whenever another creature arrives under your control, draw a card", shaped like Ada Lovelace.
  countess: card('countess', {
    types: ['creature'], attack: 3, defense: 4,
    abilities: [{ when: 'allyCreatureArrives', ops: [{ op: 'draw', n: 1 }], filter: { other: true }, oncePerTurn: true }],
  }),
  jab: card('jab', { types: ['charm'], abilities: [{ when: 'spell', ops: [{ op: 'damage', n: 3, to: 'opponent' }] }] }),
  squire: card('squire', { types: ['creature'], attack: 2, defense: 2 }),
};

interface Setup { hand?: string[]; life?: number; library?: number; graveyard?: string[]; board?: string[] }

/** The player's main phase with one swamp, 20 life and ten cards in the library unless `at` says otherwise. */
function gameAt(at: Setup): Game {
  const permanent = (iid: number, cardId: string): Partial<Permanent> => ({ iid, cardId, controller: 0, owner: 0, enteredThisTurn: false });
  const state = makeTestState({
    battlefield: [permanent(1, 'swamp'), ...(at.board ?? []).map((cardId, i) => permanent(2 + i, cardId))],
    hands: [at.hand ?? [], []],
    active: 0,
  });
  state.step = 'main1';
  state.players[0].life = at.life ?? 20;
  state.players[0].deck = Array(at.library ?? 10).fill('swamp');
  state.players[0].graveyard = [...(at.graveyard ?? [])];
  state.players[1].deck = Array(10).fill('swamp');
  return Game.restore(state, DB);
}

/** One decision, played out. `did` is the action type the brain chose. */
function decide(make: () => AIPlayer, at: Setup): { did: string; winner: unknown; selfTarget: boolean } {
  const game = gameAt(at);
  const action = make().chooseAction(game.viewFor(0), game.legalActions(0));
  if (action.type !== 'passStep') game.submit(0, action);
  const selfTarget = action.type === 'castSpell' && !!action.targets?.some((t) => t.kind === 'player' && t.player === 0);
  return { did: action.type, winner: game.state.winner, selfTarget };
}

const brains: [string, () => AIPlayer][] = [
  ['Medium', () => new MediumAI(DB)],
  ['Easy', () => new EasyAI(DB, 1)],
];
const held = { did: 'passStep', winner: null };
const cast = { did: 'castSpell', winner: null };

describe('a cast that loses the game for its own caster', () => {
  it.each(brains)('%s holds a draw-two with one card left in its library, and casts it with two', (_name, make) => {
    expect(decide(make, { hand: ['study'], library: 1 })).toMatchObject(held);
    expect(decide(make, { hand: ['study'], library: 2 })).toMatchObject(cast);
  });

  it.each(brains)('%s holds a mill-three-then-draw creature with three cards left, and casts it from a full library', (_name, make) => {
    expect(decide(make, { hand: ['seer'], library: 3 })).toMatchObject(held);
    expect(decide(make, { hand: ['seer'], library: 10 })).toMatchObject(cast);
  });

  it.each(brains)('%s does not return that creature from its graveyard with three cards left, and does from a full library', (_name, make) => {
    expect(decide(make, { hand: ['summons'], graveyard: ['seer'], library: 3 })).toMatchObject(held);
    expect(decide(make, { hand: ['summons'], graveyard: ['seer'], library: 10 })).toMatchObject(cast);
  });

  it('drops a cast its own permanent answers with a draw once the library is empty', () => {
    const canCast = (at: Setup): boolean => {
      const game = gameAt(at);
      return withoutSelfLethalCasts(game.viewFor(0), DB, game.legalActions(0)).some((action) => action.type === 'castSpell');
    };
    for (const [observer, spell] of [['sleuth', 'jab'], ['countess', 'squire']]) {
      expect(canCast({ hand: [spell], board: [observer], library: 0 })).toBe(false);
      expect(canCast({ hand: [spell], board: [observer], library: 1 })).toBe(true);
      expect(canCast({ hand: [spell], library: 0 })).toBe(true);
    }
  });

  // Not a loss on the spot, but the turns it has left: a mill deck that never
  // stops milling is empty about its twelfth turn (LIBRARY_RUNWAY).
  it.each(brains)('%s holds a self-mill creature that would leave five cards in its library, and casts it to leave six', (_name, make) => {
    expect(decide(make, { hand: ['digger'], library: 8 })).toMatchObject(held);
    expect(decide(make, { hand: ['digger'], library: 9 })).toMatchObject(cast);
  });

  it.each(brains)('%s holds a Quest whose first chapter would kill it, and casts it with life to spare', (_name, make) => {
    expect(decide(make, { hand: ['dare'], life: 2 })).toMatchObject(held);
    expect(decide(make, { hand: ['dare'], life: 3 })).toMatchObject(cast);
  });

  it('Easy skims while its library holds a card, and holds the Skim when it is empty', () => {
    const easy = (): AIPlayer => new EasyAI(DB, 1);
    expect(decide(easy, { hand: ['page'], library: 1 })).toMatchObject({ did: 'skim', winner: null });
    expect(decide(easy, { hand: ['page'], library: 0 })).toMatchObject(held);
  });

  // The low Tower floors add seeded random mistakes that pick from the whole
  // legal list. Each check has a twin showing the same mistakes do take the
  // action when it is survivable, so the first half can fail.
  it('a random Tower mistake never burns its own face for lethal', () => {
    let selfBurnsWhenSafe = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const noisy = (): AIPlayer => buildDialAI('easy', 1, DB, seed);
      expect(decide(noisy, { hand: ['bolt'], life: 3 }).winner).toBeNull();
      if (decide(noisy, { hand: ['bolt'] }).selfTarget) selfBurnsWhenSafe++;
    }
    expect(selfBurnsWhenSafe).toBeGreaterThan(0);
  });

  it('a random Tower mistake never activates a draw from an empty library', () => {
    let drawsWhenSafe = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const noisy = (): AIPlayer => buildDialAI('easy', 1, DB, seed);
      expect(decide(noisy, { board: ['scribe'], library: 0 }).winner).toBeNull();
      if (decide(noisy, { board: ['scribe'], library: 1 }).did === 'activate') drawsWhenSafe++;
    }
    expect(drawsWhenSafe).toBeGreaterThan(0);
  });
});
