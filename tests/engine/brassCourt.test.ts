import { describe, expect, it } from 'vitest';
import { RULES } from '../../src/config/rules';
import type { Action } from '../../src/engine/actions';
import type { GameEvent } from '../../src/engine/events';
import { isFullSteam } from '../../src/engine/fullSteam';
import { Game } from '../../src/engine/Game';
import { isWornRig } from '../../src/engine/battlefield';
import { getEffectiveStats } from '../../src/engine/statics';
import type { CardDef, Permanent, PlayerId } from '../../src/engine/types';
import { cardIdOf, def, isType, validateRigDef, validateSalvageDef } from '../../src/engine/types';
import { at, brassDb as db, lands, worn } from '../brassFixture';
import { board, ref } from '../drownedDeepFixture';
import { pearl } from '../pearlFixture';

function morning(battlefield: Partial<Permanent>[], hand: string[] = [], theirHand: string[] = []): Game {
  return Game.restore(board([hand, theirHand], battlefield), db);
}
const submit = (game: Game, player: PlayerId, action: Action): GameEvent[] => {
  expect(game.legalActions(player)).toContainEqual(action);
  return game.submit(player, action);
};
/** Whoever is offered a response declines it, until nobody is. */
function settle(game: Game): void {
  for (let i = 0; i < 12 && game.awaiting.kind !== 'gameOver'; i++) {
    const { player } = game.awaiting;
    if (!game.legalActions(player).some((a) => a.type === 'passResponse')) return;
    game.submit(player, { type: 'passResponse' });
  }
}
/** Cast the first card in hand at `iid` (or with no target) and let it resolve. */
function cast(game: Game, iid?: number): void {
  submit(game, 0, { type: 'castSpell', handIndex: 0, ...(iid === undefined ? {} : { targets: [ref(iid)] }) });
  settle(game);
}
const perm = (game: Game, iid: number): Permanent | undefined => game.state.battlefield.find((p) => p.iid === iid);
const stats = (game: Game, iid: number): [number, number] => {
  const s = getEffectiveStats(game.state, db, iid);
  return [s.attack, s.defense];
};
const isCreature = (game: Game, iid: number): boolean => isType(def(db, perm(game, iid)!.cardId), 'creature');
const attachable = (game: Game): number[][] => game.legalActions(0)
  .flatMap((a) => a.type === 'attachRig' ? [[a.iid, a.hostIid]] : []);

describe('Full Steam', () => {
  const steam = (...cards: Partial<Permanent>[]): boolean => isFullSteam(board([[], []], cards).battlefield, db, 0);

  it('needs three artifacts of your own, and machines, gadgets and worn rigs all count', () => {
    expect(steam(at(1, 'machine'), at(2, 'gadget'))).toBe(false);
    expect(steam(at(1, 'machine'), at(2, 'gadget'), at(3, 'machine', {}, 1))).toBe(false);
    expect(steam(at(1, 'machine'), at(2, 'gadget'), at(3, 'body'))).toBe(false);
    expect(steam(at(1, 'machine'), at(2, 'gadget'), at(3, 'machine'))).toBe(true);
    expect(steam(at(1, 'machine'), at(2, 'gadget'), ...worn(at(3, 'body'), at(4, 'harness')))).toBe(true);
  });

  it('does not count Pearls', () => {
    expect(steam(at(1, 'machine'), pearl(2, 'Tide'), pearl(3, 'Ember'), pearl(4, 'Jade'))).toBe(false);
  });

  it('turns a bonus on and off as artifacts come and go', () => {
    const game = morning([at(1, 'drummer'), at(2, 'machine'), at(3, 'machine'), at(4, 'gadget')], ['smash']);
    expect(stats(game, 1)).toEqual([3, 2]);
    cast(game, 4);
    expect(stats(game, 1)).toEqual([2, 1]);
  });

  it('is read when a spell resolves', () => {
    const draws = (n: number): number => {
      const game = morning(Array.from({ length: n }, (_, i) => at(1 + i, 'machine')), ['steam-report']);
      cast(game);
      return game.state.players[0].hand.length;
    };
    expect([draws(2), draws(3)]).toEqual([1, 2]);
  });
});

describe('Salvage', () => {
  it('arrives with its Marks', () => {
    const game = morning([], ['salvage-2']);
    cast(game);
    const arrived = game.state.battlefield.find((p) => p.cardId === 'salvage-2')!;
    expect(arrived.plusOneCounters).toBe(2);
    expect(stats(game, arrived.iid)).toEqual([4, 4]);
  });

  it('hands every Mark it died with to an artifact creature its controller picks', () => {
    const game = morning([
      at(1, 'salvage-2', { plusOneCounters: 3 }), at(2, 'machine'), at(3, 'mark-watcher'),
      at(4, 'body'), at(5, 'gadget'), at(6, 'machine', {}, 1),
    ], ['smash']);
    const life = game.state.players[0].life;
    cast(game, 1);
    expect(game.legalActions(0).filter((a) => a.type === 'chooseTarget'))
      .toEqual([2, 3].map((iid) => ({ type: 'chooseTarget', target: ref(iid) })));
    submit(game, 0, { type: 'chooseTarget', target: ref(3) });
    expect(perm(game, 3)!.plusOneCounters).toBe(3);
    // Each one is a Mark placed there, so what watches for Marks sees three.
    expect(game.state.players[0].life).toBe(life + 3);
    expect(game.awaiting).toMatchObject({ kind: 'main', player: 0 });
  });

  it('is the machine’s controller’s choice, on the opponent’s turn too', () => {
    const game = morning([at(1, 'salvage-1', { plusOneCounters: 1 }, 1), at(2, 'machine', {}, 1), at(3, 'machine')], ['smash']);
    cast(game, 1);
    expect(game.awaiting).toMatchObject({ kind: 'chooseTarget', player: 1, targets: [ref(2)] });
  });

  it('does nothing without a death, a Mark or another artifact creature', () => {
    const choices = (spell: string, marks: number, other: string): string => {
      const game = morning([at(1, 'salvage-1', { plusOneCounters: marks }), at(2, other)], [spell]);
      cast(game, 1);
      expect(perm(game, 1)).toBeUndefined();
      return game.awaiting.kind;
    };
    expect(choices('smash', 1, 'machine')).toBe('chooseTarget');
    expect(choices('unsummon', 1, 'machine')).toBe('main');
    expect(choices('banish', 1, 'machine')).toBe('main');
    expect(choices('smash', 0, 'machine')).toBe('main');
    expect(choices('smash', 1, 'body')).toBe('main');
  });

  it('a board wiped at once has nobody left to take the Marks', () => {
    const game = morning([at(1, 'salvage-1', { plusOneCounters: 1 }), at(2, 'salvage-2', { plusOneCounters: 2 })], ['sweep']);
    cast(game);
    expect(game.state.battlefield).toHaveLength(0);
    expect(game.awaiting.kind).toBe('main');
  });
});

describe('Rigs', () => {
  it('go on another creature you control for their cost, and stop being creatures', () => {
    const game = morning([at(1, 'body'), at(2, 'harness'), at(3, 'body', {}, 1), ...lands(2)]);
    expect(attachable(game)).toEqual([[2, 1]]);
    const events = submit(game, 0, { type: 'attachRig', iid: 2, hostIid: 1 });
    expect(events).toContainEqual(expect.objectContaining({ e: 'rigAttached', rigIid: 2, hostIid: 1 }));
    expect(stats(game, 1)).toEqual([4, 4]);
    expect(isCreature(game, 2)).toBe(false);
    expect(game.state.battlefield.filter((p) => p.tapped).map((p) => p.iid)).toEqual([50, 51]);
  });

  it('give their keywords along with their stats', () => {
    const game = morning([...worn(at(1, 'body'), at(2, 'wings'))]);
    expect(stats(game, 1)).toEqual([3, 3]);
    expect(getEffectiveStats(game.state, db, 1).keywords.has('skyborne')).toBe(true);
  });

  it('can go on the turn they arrive and while tapped, but only in your main phases', () => {
    const cards = [at(1, 'body'), at(2, 'harness', { enteredThisTurn: true, tapped: true }), ...lands(2)];
    const game = morning(cards);
    expect(attachable(game)).toEqual([[2, 1]]);
    submit(game, 0, { type: 'passStep' });
    settle(game);
    expect(game.awaiting.kind).toBe('declareAttackers');
    expect(attachable(game)).toEqual([]);
    expect(() => game.submit(0, { type: 'attachRig', iid: 2, hostIid: 1 })).toThrow(/Morning or Afternoon/);
    expect(attachable(morning(cards.slice(0, 3)))).toEqual([]);
  });

  it('move to another creature for the same cost, taking their bonus along', () => {
    const game = morning([...worn(at(1, 'body', { damage: 3 }), at(2, 'harness')), at(3, 'body'), ...lands(2)]);
    expect(stats(game, 1)).toEqual([4, 4]);
    expect(attachable(game)).toEqual([[2, 3]]);
    submit(game, 0, { type: 'attachRig', iid: 2, hostIid: 3 });
    // The one it left had taken 3 damage and only the harness kept it alive.
    expect(perm(game, 1)).toBeUndefined();
    expect(stats(game, 3)).toEqual([4, 4]);
    expect(isWornRig(perm(game, 2)!)).toBe(true);
  });

  it('stand up again as they were when the wearer dies, is recalled or is severed', () => {
    for (const spell of ['burn', 'unsummon', 'banish']) {
      const game = morning([...worn(at(1, 'body', { damage: 1 }), at(2, 'harness', { plusOneCounters: 2, tapped: true }))], [spell]);
      cast(game, 1);
      expect(perm(game, 1), spell).toBeUndefined();
      expect(perm(game, 2), spell).toMatchObject({ cardId: 'harness', plusOneCounters: 2, tapped: true });
      expect(perm(game, 2)!.attachedTo, spell).toBeUndefined();
      expect(stats(game, 2), spell).toEqual([4, 4]);
    }
  });

  it('are out of a creature sweep while worn, and live through the wearer’s death', () => {
    const game = morning([...worn(at(1, 'body'), at(2, 'harness')), at(3, 'harness')], ['sweep']);
    cast(game);
    expect(game.state.battlefield.map((p) => p.iid)).toEqual([2]);
    expect(isCreature(game, 2)).toBe(true);
  });

  it('still die to artifact removal while worn, and reach the graveyard as the printed card', () => {
    const game = morning([...worn(at(1, 'body'), at(2, 'harness'))], ['smash']);
    cast(game, 2);
    expect(perm(game, 2)).toBeUndefined();
    expect(stats(game, 1)).toEqual([2, 2]);
    expect(perm(game, 1)!.attachments).toEqual([]);
    expect(game.state.players[0].graveyard.map(cardIdOf)).toContain('harness');
  });

  it('recalled from a wearer, come back to hand as the printed card', () => {
    const game = morning([...worn(at(1, 'body'), at(2, 'harness'))], ['unsummon']);
    cast(game, 2);
    expect(game.state.players[0].hand.map(cardIdOf)).toEqual(['harness']);
  });

  it('drop what they carried when they are put on: their own rig stands up and an Aura falls off', () => {
    const game = morning([
      at(1, 'body'), at(2, 'harness', { attachments: [3, 4] }),
      at(3, 'wings~rig', { attachedTo: 2 }), at(4, 'aura', { attachedTo: 2 }), ...lands(2),
    ]);
    submit(game, 0, { type: 'attachRig', iid: 2, hostIid: 1 });
    expect(perm(game, 3)).toMatchObject({ cardId: 'wings' });
    expect(perm(game, 4)).toBeUndefined();
    expect(stats(game, 1)).toEqual([4, 4]);
  });

  it('can both be worn by one creature, and their bonuses add up', () => {
    const [host, first] = worn(at(1, 'body'), at(2, 'harness'));
    const game = morning([host, first, at(3, 'boots'), ...lands(1)]);
    submit(game, 0, { type: 'attachRig', iid: 3, hostIid: 1 });
    expect(stats(game, 1)).toEqual([6, 4]);
  });

  it('keep their creature space while worn, so one that comes off always fits', () => {
    const others = (n: number) => Array.from({ length: n }, (_, i) => at(10 + i, 'body'));
    const canCast = (n: number) => morning([...worn(at(1, 'body'), at(2, 'harness')), ...others(n)], ['body'])
      .legalActions(0).some((a) => a.type === 'castSpell');
    expect(canCast(RULES.maxCreatures - 3)).toBe(true);
    expect(canCast(RULES.maxCreatures - 2)).toBe(false);
  });

  it('come off mid-combat without joining it', () => {
    const game = morning([...worn(at(1, 'body'), at(2, 'boots')), at(3, 'big-body', {}, 1)]);
    submit(game, 0, { type: 'passStep' });
    settle(game);
    expect(game.legalActions(0).filter((a) => a.type === 'declareAttackers').map((a) => a.attackers)).toEqual([[], [1]]);
    submit(game, 0, { type: 'declareAttackers', attackers: [1] });
    settle(game);
    submit(game, 1, { type: 'declareBlockers', blocks: [{ blocker: 3, attacker: 1 }] });
    settle(game);
    expect(perm(game, 1)).toBeUndefined();
    expect(perm(game, 2)).toMatchObject({ cardId: 'boots', tapped: false });
  });
});

describe('what a card may print', () => {
  const mana = (generic: number) => ({ generic, pips: {} });
  const machine = (extra: Partial<CardDef>): CardDef => ({ ...db.machine, ...extra });

  it('Salvage needs an artifact creature and a whole number of Marks', () => {
    expect(validateSalvageDef(machine({ salvage: 2 }))).toEqual([]);
    for (const bad of [{ salvage: 0 }, { salvage: 1.5 }, { salvage: 1, types: ['creature'] as CardDef['types'] }, { salvage: 1, nineLives: true as const }]) {
      expect(validateSalvageDef(machine(bad)), JSON.stringify(bad)).not.toEqual([]);
    }
  });

  it('a rig is an artifact creature with keywords and nothing else to lose while worn', () => {
    const rig = { cost: mana(2), linked: { p: 1 } };
    expect(validateRigDef(machine({ rig, keywords: ['skyborne'] }))).toEqual([]);
    for (const bad of [
      { rig: { cost: mana(0), linked: { p: 1 } } }, { rig: { cost: mana(1), linked: {} } },
      { rig, types: ['creature'] as CardDef['types'] },
      { rig, abilities: [{ when: 'dies' as const, ops: [{ op: 'draw' as const, n: 1 }] }] },
    ]) expect(validateRigDef(machine(bad)), JSON.stringify(bad)).not.toEqual([]);
  });
});
