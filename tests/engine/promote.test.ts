import { describe, expect, it } from 'vitest';
import { MediumAI } from '../../src/ai/MediumAI';
import type { Action } from '../../src/engine/actions';
import { Game } from '../../src/engine/Game';
import type { Permanent } from '../../src/engine/types';
import { cardIdOf, validateDownfallDef, validatePromoteDef } from '../../src/engine/types';
import { brokenSkyDb as DB } from '../brokenSkyFixture';
import { makeTestState } from '../helpers';

/** Promote and Downfall (2.3, The Broken Sky). */
type Cast = Extract<Action, { type: 'castSpell' }>;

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
  it('takes the place of the creature it is cast on, with everything on it', () => {
    const game = start([
      { iid: 1, cardId: 'recruit', plusOneCounters: 2, damage: 1, attachments: [2] },
      { iid: 2, cardId: 'wreath', attachedTo: 1 },
    ], ['captain']);
    game.submit(0, promotes(game)[0]);
    settle(game);
    const captain = perm(game, 'captain')!;
    expect(perm(game, 'recruit')).toBeUndefined();
    expect(captain).toMatchObject({ plusOneCounters: 2, damage: 1, tapped: false, enteredThisTurn: false, attachments: [2] });
    expect(captain.under).toMatchObject([{ cardId: 'recruit', owner: 0 }]);
    expect(perm(game, 'wreath')!.attachedTo).toBe(captain.iid);
    expect(grave(game, 0)).toEqual([]);
    game.submit(0, { type: 'passStep' });
    expect(game.legalActions(0)).toContainEqual({ type: 'declareAttackers', attackers: [captain.iid] });
  });

  it('keeps the spot on the board of the creature it is cast on', () => {
    const game = start([{ iid: 1, cardId: 'recruit' }, { iid: 2, cardId: 'beast' }], ['captain']);
    game.submit(0, promotes(game)[0]);
    settle(game);
    expect(game.instanceState.battlefield.map((p) => p.cardId).slice(-2)).toEqual(['captain', 'beast']);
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

  it.each([
    ['bolt', ['captain', 'recruit'], []],
    ['exile', ['recruit'], []],
    ['unsummon', ['recruit'], ['captain']],
  ])('puts the card underneath in its owner\'s graveyard when the creature leaves (%s)', (spell, graveyard, hand) => {
    const game = start([{ iid: 1, cardId: 'recruit' }], ['captain'], [spell]);
    game.submit(0, promotes(game)[0]);
    settle(game);
    game.submit(0, { type: 'passStep' });
    game.submit(0, { type: 'declareAttackers', attackers: [perm(game, 'captain')!.iid] });
    game.submit(1, { type: 'castSpell', handIndex: 0, targets: [{ kind: 'permanent', iid: perm(game, 'captain')!.iid }] });
    settle(game);
    expect(grave(game, 0)).toEqual(graveyard);
    expect(game.instanceState.players[0].hand.map(cardIdOf)).toEqual(hand);
    expect(perm(game, 'captain')).toBeUndefined();
  });

  it('keeps the whole pile when it is Promoted again, and one death empties it', () => {
    const game = start([{ iid: 1, cardId: 'herald' }], ['captain', 'marshal', 'bolt'], [], 3);
    game.submit(0, promotes(game).find((a) => a.handIndex === 0)!);
    settle(game);
    game.submit(0, promotes(game)[0]);
    settle(game);
    const top = perm(game, 'marshal')!;
    expect(top.under!.map((card) => card.cardId)).toEqual(['herald', 'captain']);
    // The pile is public: both seats read the same cards under it.
    expect(game.viewFor(1).battlefield.find((p) => p.iid === top.iid)!.under).toEqual(top.under);
    game.submit(0, { type: 'castSpell', handIndex: 0, targets: [{ kind: 'permanent', iid: top.iid }] });
    settle(game);
    expect(grave(game, 0).slice(0, 3)).toEqual(['marshal', 'herald', 'captain']);
    // Its graveyard effect hears it arrive there, as it would from anywhere.
    expect(game.instanceState.players[0].life).toBe(21);
  });

  it('returns a Darling underneath to its zone without tax', () => {
    const base = start([{ iid: 1, cardId: 'recruit' }], ['captain', 'bolt']).instanceState;
    Object.assign(base.players[0], { darlingZone: null, darlingTax: 2, darlingInstanceId: base.battlefield.find((p) => p.iid === 1)!.instanceId });
    const game = Game.restore(base, DB);
    game.submit(0, promotes(game)[0]);
    settle(game);
    expect(game.instanceState.players[0].darlingZone).toBeNull();
    game.submit(0, { type: 'castSpell', handIndex: 0, targets: [{ kind: 'permanent', iid: perm(game, 'captain')!.iid }] });
    settle(game);
    const me = game.instanceState.players[0];
    expect(cardIdOf(me.darlingZone!)).toBe('recruit');
    expect(me.darlingTax).toBe(2);
    expect(grave(game, 0)).not.toContain('recruit');
  });

  it('refuses a card that has another cost option', () => {
    expect(validatePromoteDef(DB.captain)).toEqual([]);
    expect(validatePromoteDef({ ...DB.captain, tithe: { per: 2 } })).not.toEqual([]);
  });
});

describe('Downfall', () => {
  it('belongs on a creature, with a whole number', () => {
    expect(validateDownfallDef(DB.doomed)).toEqual([]);
    expect(validateDownfallDef({ ...DB.doomed, downfall: 0 })).not.toEqual([]);
    expect(validateDownfallDef({ ...DB.bolt, downfall: 2 })).not.toEqual([]);
  });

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
