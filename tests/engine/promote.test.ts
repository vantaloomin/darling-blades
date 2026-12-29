import { describe, expect, it } from 'vitest';
import { MediumAI } from '../../src/ai/MediumAI';
import type { Action } from '../../src/engine/actions';
import { Game } from '../../src/engine/Game';
import type { CardDb, CardDef, Permanent } from '../../src/engine/types';
import { cardIdOf, validatePromoteDef } from '../../src/engine/types';
import { makeTestState, TEST_DB } from '../helpers';

/** Promote and Downfall, the 2.3 experiment: fixtures only, nothing here is in the catalog. */
type Cast = Extract<Action, { type: 'castSpell' }>;

const creature = (id: string, extra: Partial<CardDef> = {}): CardDef => ({
  id, name: id, types: ['creature'], subtypes: ['Soldier'], colors: ['G'], rarity: 'c',
  cost: { generic: 1, pips: { G: 1 } }, attack: 2, defense: 2, ...extra,
});
const downfall = (n: number): Partial<CardDef> => ({
  abilities: [{ when: 'dies', ops: [{ op: 'damage', n, to: 'controller' }] }],
});

const DB: CardDb = {
  ...TEST_DB,
  recruit: creature('recruit'),
  beast: creature('beast', { subtypes: ['Beast'] }),
  recruit_token: creature('recruit_token', { token: true }),
  captain: creature('captain', {
    cost: { generic: 4, pips: { G: 1 } }, attack: 5, defense: 5,
    promote: { cost: { generic: 1, pips: { G: 1 } }, subtype: 'Soldier' },
  }),
  doomed: creature('doomed', { attack: 4, defense: 3, ...downfall(3) }),
  bolt: {
    id: 'bolt', name: 'bolt', types: ['charm'], subtypes: [], colors: ['G'], rarity: 'c', cost: { generic: 0, pips: {} },
    abilities: [{ when: 'spell', targets: [{ what: 'creature' }], ops: [{ op: 'destroy', to: 'target' }] }],
  },
  exile: {
    id: 'exile', name: 'exile', types: ['charm'], subtypes: [], colors: ['G'], rarity: 'c', cost: { generic: 0, pips: {} },
    abilities: [{ when: 'spell', targets: [{ what: 'creature' }], ops: [{ op: 'sever', to: 'target' }] }],
  },
  wreath: {
    id: 'wreath', name: 'wreath', types: ['enchantment'], subtypes: ['Aura'], colors: ['G'], rarity: 'c',
    cost: { generic: 0, pips: {} }, abilities: [{ when: 'static', static: { scope: 'attached', p: 1, t: 1 } }],
  },
};

function start(battlefield: Partial<Permanent>[], mine: string[], theirs: string[] = [], lands = 2) {
  const land = Array.from({ length: lands }, (_, i) => ({ iid: 900 + i, cardId: 'forest' }));
  const state = makeTestState({ battlefield: [...land, ...battlefield], hands: [mine, theirs] });
  state.players.forEach((p) => { p.deck = Array(10).fill('forest'); });
  return Game.restore(state, DB);
}
const promotes = (game: Game): Cast[] => game.legalActions(0).filter(
  (a): a is Cast => a.type === 'castSpell' && a.promoteFrom !== undefined);
const perm = (game: Game, id: string) => game.instanceState.battlefield.find((p) => p.cardId === id);
const grave = (game: Game, p: 0 | 1) => game.instanceState.players[p].graveyard.map(cardIdOf);
/** Pass every window until nothing is on the stack. */
function settle(game: Game): void {
  for (let i = 0; i < 10 && game.awaiting.kind === 'respond'; i++) game.submit(game.awaiting.player, { type: 'passResponse' });
}

describe('Promote', () => {
  it('takes the place, Marks, attachments and readiness of the creature it is cast on', () => {
    const game = start([
      { iid: 1, cardId: 'recruit', plusOneCounters: 2, damage: 1, attachments: [2] },
      { iid: 2, cardId: 'wreath', attachedTo: 1 },
    ], ['captain']);
    game.submit(0, promotes(game)[0]);
    settle(game);
    const captain = perm(game, 'captain')!;
    expect(perm(game, 'recruit')).toBeUndefined();
    expect(captain).toMatchObject({ plusOneCounters: 2, damage: 0, tapped: false, enteredThisTurn: false, attachments: [2] });
    expect(perm(game, 'wreath')!.attachedTo).toBe(captain.iid);
    expect(grave(game, 0)).toEqual(['recruit']);
    game.submit(0, { type: 'passStep' });
    expect(game.legalActions(0)).toContainEqual({ type: 'declareAttackers', attackers: [captain.iid] });
  });

  it('cannot attack when the creature under it could not', () => {
    const fresh = start([{ iid: 1, cardId: 'recruit', enteredThisTurn: true }], ['captain']);
    fresh.submit(0, promotes(fresh)[0]);
    settle(fresh);
    expect(perm(fresh, 'captain')!.enteredThisTurn).toBe(true);
    const tapped = start([{ iid: 1, cardId: 'recruit', tapped: true }], ['captain']);
    tapped.submit(0, promotes(tapped)[0]);
    settle(tapped);
    expect(perm(tapped, 'captain')!.tapped).toBe(true);
  });

  it('needs a creature you control of the named type', () => {
    const game = start([{ iid: 1, cardId: 'beast' }, { iid: 2, cardId: 'recruit', controller: 1, owner: 1 }], ['captain']);
    expect(promotes(game)).toEqual([]);
    for (const iid of [1, 2, 77]) {
      expect(() => game.submit(0, { type: 'castSpell', handIndex: 0, promoteFrom: iid })).toThrow();
    }
  });

  it('arrives as an ordinary creature when the one under it dies in response', () => {
    const game = start([{ iid: 1, cardId: 'recruit', plusOneCounters: 2 }], ['captain'], ['bolt']);
    game.submit(0, promotes(game)[0]);
    game.submit(1, { type: 'castSpell', handIndex: 0, targets: [{ kind: 'permanent', iid: 1 }] });
    settle(game);
    expect(perm(game, 'captain')).toMatchObject({ plusOneCounters: 0, enteredThisTurn: true });
  });

  it('is offered on a full board, where the ordinary cast is not', () => {
    const bodies = Array.from({ length: 8 }, (_, i) => ({ iid: i + 1, cardId: 'recruit' }));
    const game = start(bodies, ['captain'], [], 5);
    const casts = game.legalActions(0).filter((a) => a.type === 'castSpell');
    expect(casts).toHaveLength(8);
    game.submit(0, promotes(game)[0]);
    settle(game);
    expect(game.instanceState.battlefield.filter((p) => p.cardId !== 'forest')).toHaveLength(8);
  });

  it('is not a death: Downfall under it is never paid, and a token leaves no card', () => {
    const game = start([{ iid: 1, cardId: 'doomed' }], ['captain']);
    game.submit(0, promotes(game)[0]);
    settle(game);
    expect(game.instanceState.players[0].life).toBe(20);
    const token = start([{ iid: 1, cardId: 'recruit_token', isToken: true }], ['captain']);
    token.submit(0, promotes(token)[0]);
    settle(token);
    expect(perm(token, 'recruit_token')).toBeUndefined();
    expect(grave(token, 0)).toEqual([]);
  });

  it('refuses a card that has another cost option', () => {
    expect(validatePromoteDef(DB.captain)).toEqual([]);
    expect(validatePromoteDef({ ...DB.captain, tithe: { per: 2 } })).not.toEqual([]);
  });
});

describe('Downfall', () => {
  it.each([['bolt', 17], ['exile', 20]])('costs its controller life when it dies, not when it is severed (%s)', (spell, life) => {
    const game = start([{ iid: 1, cardId: 'doomed', controller: 1, owner: 1 }], [spell]);
    game.submit(0, { type: 'castSpell', handIndex: 0, targets: [{ kind: 'permanent', iid: 1 }] });
    settle(game);
    expect(game.instanceState.players[1].life).toBe(life);
    expect(game.instanceState.players[0].life).toBe(20);
  });
});

describe('the AI', () => {
  it('Promotes when it cannot pay full price, onto the body it loses least by covering', () => {
    const game = start([{ iid: 1, cardId: 'doomed' }, { iid: 2, cardId: 'recruit' }], ['captain']);
    const choice = new MediumAI(DB).chooseAction(game.viewFor(0), game.legalActions(0));
    expect(choice).toMatchObject({ type: 'castSpell', promoteFrom: 2 });
  });

  it('kills a Downfall creature for the win', () => {
    const state = start([{ iid: 1, cardId: 'doomed', controller: 1, owner: 1 },
      { iid: 2, cardId: 'captain', controller: 1, owner: 1 }], ['bolt']).instanceState;
    state.players[1].life = 3;
    const game = Game.restore(state, DB);
    const choice = new MediumAI(DB).chooseAction(game.viewFor(0), game.legalActions(0));
    expect(choice).toMatchObject({ type: 'castSpell', targets: [{ kind: 'permanent', iid: 1 }] });
  });

  it('never blocks into its own losing Downfall', () => {
    const state = start([{ iid: 1, cardId: 'doomed', controller: 1, owner: 1 }, { iid: 2, cardId: 'captain' }], []).instanceState;
    state.players[1].life = 3;
    const game = Game.restore(state, DB);
    game.submit(0, { type: 'passStep' });
    game.submit(0, { type: 'declareAttackers', attackers: [2] });
    settle(game);
    const legal = game.legalActions(1);
    expect(new MediumAI(DB).chooseAction(game.viewFor(1), legal)).toEqual({ type: 'declareBlockers', blocks: [] });
  });
});
