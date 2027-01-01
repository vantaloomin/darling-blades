import { describe, expect, it } from 'vitest';
import { EasyAI } from '../../src/ai/EasyAI';
import { HardAI } from '../../src/ai/HardAI';
import { MediumAI } from '../../src/ai/MediumAI';
import { cardValue, deathCost, removalTargetValue } from '../../src/ai/value';
import { Game } from '../../src/engine/Game';
import type { Permanent } from '../../src/engine/types';
import { viewFor } from '../../src/engine/view';
import { at, brassDb as db, lands, worn } from '../brassFixture';
import { board, ref } from '../drownedDeepFixture';

/** What a brain does on this board, in its Morning unless `step` says otherwise. */
function choice(
  battlefield: Partial<Permanent>[], opts: { hand?: string[]; step?: 'main1' | 'main2'; life?: number; brain?: Pick<MediumAI, 'chooseAction'> } = {},
) {
  const state = board([opts.hand ?? [], []], [...lands(3), ...battlefield]);
  state.step = opts.step ?? 'main1';
  state.players[1].life = opts.life ?? 25;
  const game = Game.restore(state, db);
  return (opts.brain ?? new MediumAI(db)).chooseAction(game.viewFor(0), game.legalActions(0));
}

describe('the brains put rigs on', () => {
  it.each([['Easy', new EasyAI(db, 1)], ['Medium', new MediumAI(db)], ['Hard', new HardAI(db)]] as const)('attaches one when the attack then kills (%s)', (_, brain) => {
    const board = [at(1, 'harness', { enteredThisTurn: true }), at(2, 'big-body')];
    expect(choice(board, { life: 7, brain })).toMatchObject({ type: 'attachRig', iid: 1, hostIid: 2 });
  });

  it('casts a creature first, and never moves a rig back and forth', () => {
    expect(choice([at(1, 'harness'), at(2, 'body')], { hand: ['body'] }).type).toBe('castSpell');
    // Twins: moving it gains nothing and costs the mana.
    expect(choice([...worn(at(2, 'body'), at(1, 'harness')), at(3, 'body')], { step: 'main2' }).type).not.toBe('attachRig');
  });

  it('counts the creature a worn rig becomes when its wearer dies', () => {
    const wearing = board([[], []], worn(at(2, 'body'), at(1, 'harness'))).battlefield;
    const alone = board([[], []], [at(2, 'body'), at(1, 'gadget')]).battlefield;
    expect(removalTargetValue(wearing, db, wearing.find((p) => p.iid === 1)!))
      .toBeGreaterThan(removalTargetValue(alone, db, alone.find((p) => p.iid === 1)!));
  });
});

describe('the brains price Full Steam', () => {
  const value = (cardId: string, ...battlefield: Partial<Permanent>[]) =>
    cardValue(db, cardId, viewFor(board([[cardId], []], battlefield), 0));
  const extra = (...battlefield: Partial<Permanent>[]) => value('machine', ...battlefield) - value('body', ...battlefield);

  it('wants the third artifact most, the second a little, and a fourth not at all', () => {
    const drummer = at(1, 'drummer');
    const second = extra(drummer, at(2, 'machine'));
    const third = extra(drummer, at(2, 'machine'), at(3, 'machine'));
    const fourth = extra(drummer, at(2, 'machine'), at(3, 'machine'), at(4, 'machine'));
    expect(third - fourth).toBeGreaterThan(second - fourth);
    expect(second).toBeGreaterThan(fourth);
    // With nothing to switch on, an artifact is only its body.
    expect(extra(at(2, 'machine'), at(3, 'machine'))).toBe(fourth);
  });

  it('aims at the artifact that keeps the other side on', () => {
    const target = (...cards: Partial<Permanent>[]) => {
      const state = board([['smash'], []], [...lands(3), ...cards.map((c) => ({ ...c, controller: 1 as const }))]);
      return removalTargetValue(state.battlefield, db, state.battlefield.find((p) => p.iid === 9)!);
    };
    const on = target(at(1, 'drummer'), at(2, 'machine'), at(3, 'machine'), at(9, 'gadget'));
    const spare = target(at(1, 'drummer'), at(2, 'machine'), at(3, 'machine'), at(4, 'machine'), at(9, 'gadget'));
    expect(on).toBeGreaterThan(spare);
  });
});

describe('the brains price Salvage', () => {
  it('a kill that hands the Marks on is worth less, and sending it away is not', () => {
    const cost = (...others: Partial<Permanent>[]) => {
      const { battlefield } = board([[], []], [at(1, 'salvage-2', { plusOneCounters: 2 }), ...others]);
      return deathCost(battlefield, db, 1);
    };
    expect(cost(at(2, 'machine'))).toBeLessThan(cost(at(2, 'body')));
    expect(cost(at(2, 'machine', {}, 1))).toBe(cost(at(2, 'body', {}, 1)));
  });

  it('moves the Marks to a creature of its own when it dies', () => {
    const game = Game.restore(board([['burn'], []], [
      ...lands(3), at(1, 'salvage-1', { plusOneCounters: 1 }), at(2, 'machine'), at(3, 'body'),
    ]), db);
    game.submit(0, { type: 'castSpell', handIndex: 0, targets: [ref(1)] });
    for (let i = 0; i < 6 && game.awaiting.kind !== 'chooseTarget'; i++) {
      game.submit((game.awaiting as { player: 0 | 1 }).player, { type: 'passResponse' });
    }
    game.submit(0, new MediumAI(db).chooseAction(game.viewFor(0), game.legalActions(0)));
    expect(game.state.battlefield.find((p) => p.iid === 2)?.plusOneCounters).toBe(1);
  });
});
