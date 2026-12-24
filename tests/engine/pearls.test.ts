import { describe, expect, it } from 'vitest';
import { RULES } from '../../src/config/rules';
import { PEARLS } from '../../src/data/cards/pearls';
import type { Action } from '../../src/engine/actions';
import type { GameEvent } from '../../src/engine/events';
import { runOps } from '../../src/engine/effects/EffectInterpreter';
import { Game } from '../../src/engine/Game';
import { PEARL_KINDS } from '../../src/engine/pearls';
import { getEffectiveStats } from '../../src/engine/statics';
import type { GameState, PearlKind, Permanent, PlayerId } from '../../src/engine/types';
import { activatedCatalogErrors } from '../activatedFixture';
import { board, ref } from '../drownedDeepFixture';
import { pearl, pearlDb as db, pearlId } from '../pearlFixture';

function make(state: GameState, kind: PearlKind, count = 1): GameEvent[] {
  const events: GameEvent[] = [];
  runOps(state, db, (e) => events.push(e), { controller: 0, sourceCardId: 'body', targets: [] }, [
    { op: 'createToken', token: pearlId(kind), count },
  ]);
  return events;
}
const pearlsOf = (state: GameState, player: PlayerId): string[] => state.battlefield
  .filter((p) => p.controller === player && p.cardId.endsWith('-pearl')).map((p) => p.cardId);
const bodies = (from: number, n: number): Partial<Permanent>[] =>
  Array.from({ length: n }, (_, i) => ({ iid: from + i, cardId: 'body', controller: 0 as const }));
const lands = (from: number, n: number, cardId = 'forest'): Partial<Permanent>[] =>
  Array.from({ length: n }, (_, i) => ({ iid: from + i, cardId, controller: 0 as const }));

/** The player's own Morning, with priority to act. */
function morning(battlefield: Partial<Permanent>[], hand: string[] = []): Game {
  return Game.restore(board([hand, []], battlefield), db);
}
const submit = (game: Game, player: PlayerId, action: Action): void => {
  expect(game.legalActions(player)).toContainEqual(action);
  game.submit(player, action);
};
/** Whoever is offered a response declines it, until nobody is. */
function settle(game: Game): void {
  for (let i = 0; i < 10 && game.awaiting.kind !== 'gameOver'; i++) {
    const { player } = game.awaiting;
    if (!game.legalActions(player).some((a) => a.type === 'passResponse')) return;
    game.submit(player, { type: 'passResponse' });
  }
}

describe('a Pearl is one of a kind', () => {
  it('enters once per kind, and a second of that kind is sold for life instead', () => {
    const state = board();
    const before = state.players[0].life;
    const events = make(state, 'Tide', 3);
    expect(pearlsOf(state, 0)).toEqual(['tok-tide-pearl']);
    expect(state.players[0].life).toBe(before + 2 * RULES.pearlSaleLife);
    expect(events.filter((e) => e.e === 'pearlSold')).toHaveLength(2);
    make(state, 'Night');
    expect(pearlsOf(state, 0)).toEqual(['tok-tide-pearl', 'tok-night-pearl']);
  });

  it('counts only the maker’s own Pearls', () => {
    const state = board([[], []], [pearl(1, 'Tide', 1)]);
    make(state, 'Tide');
    expect(pearlsOf(state, 0)).toEqual(['tok-tide-pearl']);
  });

  it('a sale is life gained: it fires whatever watches for that', () => {
    const state = board([[], []], [pearl(1, 'Tide'), { iid: 2, cardId: 'life-watcher', controller: 0 }]);
    make(state, 'Tide');
    expect(state.battlefield.find((p) => p.iid === 2)!.plusOneCounters).toBe(1);
  });
});

describe('Pearls have a limit of their own', () => {
  it('all five fit beside a full board of creatures, with no Overcharge', () => {
    const state = board([[], []], bodies(1, RULES.maxCreatures));
    const events = PEARL_KINDS.flatMap((kind) => make(state, kind));
    expect(pearlsOf(state, 0)).toHaveLength(PEARL_KINDS.length);
    expect(events.some((e) => e.e === 'tokenRefused' || e.e === 'overcharged')).toBe(false);
  });

  it('leave every artifact and enchantment slot free', () => {
    const relics = (n: number): Partial<Permanent>[] =>
      Array.from({ length: n }, (_, i) => ({ iid: 20 + i, cardId: 'relic', controller: 0 as const }));
    const five = PEARL_KINDS.map((kind, i) => pearl(1 + i, kind));
    const casts = (battlefield: Partial<Permanent>[]) =>
      morning(battlefield, ['relic']).legalActions(0).some((a) => a.type === 'castSpell');
    expect(casts([...five, ...relics(RULES.maxNoncreaturePermanents - 1)])).toBe(true);
    expect(casts([...five, ...relics(RULES.maxNoncreaturePermanents)])).toBe(false);
  });
});

describe('Plunder and Hoard', () => {
  function attack(blocked: boolean): Game {
    const game = morning([
      { iid: 1, cardId: 'raider', controller: 0 },
      { iid: 2, cardId: 'body', controller: 1 },
    ]);
    game.submit(0, { type: 'passStep' });
    settle(game);
    submit(game, 0, { type: 'declareAttackers', attackers: [1] });
    settle(game);
    submit(game, 1, { type: 'declareBlockers', blocks: blocked ? [{ blocker: 2, attacker: 1 }] : [] });
    settle(game);
    return game;
  }

  it('Plunder makes its Pearl when the creature connects, and not when it is blocked', () => {
    expect(pearlsOf(attack(false).state, 0)).toEqual(['tok-tide-pearl']);
    expect(pearlsOf(attack(true).state, 0)).toEqual([]);
  });

  it('Hoard is on with any one of your Pearls, and off with none or the opponent’s', () => {
    const stats = (...pearls: Partial<Permanent>[]) => {
      const state = board([[], []], [{ iid: 1, cardId: 'hoarder', controller: 0 }, ...pearls]);
      const s = getEffectiveStats(state.battlefield, db, 1);
      return [s.attack, s.defense, s.keywords.has('skyborne')];
    };
    expect(stats()).toEqual([2, 2, false]);
    expect(stats(pearl(2, 'Night', 1))).toEqual([2, 2, false]);
    expect(stats(pearl(2, 'Night'))).toEqual([5, 5, true]);
    expect(stats(pearl(2, 'Night'), pearl(3, 'Jade'))).toEqual([5, 5, true]);
  });

  it('a bonus for one kind reads that kind alone', () => {
    const stats = (kind: PearlKind) => {
      const state = board([[], []], [{ iid: 1, cardId: 'festival', controller: 0 }, pearl(2, kind)]);
      const s = getEffectiveStats(state.battlefield, db, 1);
      return [s.attack, s.keywords.has('skyborne')];
    };
    expect(stats('Tide')).toEqual([3, true]);
    expect(stats('Ember')).toEqual([5, false]);
    expect(stats('Night')).toEqual([3, false]);
  });

  it('spending the last Pearl turns Hoard off', () => {
    const game = morning([{ iid: 1, cardId: 'hoarder', controller: 0 }, pearl(2, 'Night'), ...lands(10, 2)]);
    submit(game, 0, { type: 'activate', iid: 2 });
    settle(game);
    expect(getEffectiveStats(game.state.battlefield, db, 1).attack).toBe(2);
  });
});

describe('the five Pearls', () => {
  function spend(kind: PearlKind, target?: number): Game {
    const game = morning([
      pearl(1, kind), ...lands(10, 2),
      { iid: 2, cardId: 'body', controller: 0 }, { iid: 3, cardId: 'plain-raider', controller: 1 },
    ]);
    submit(game, 0, { type: 'activate', iid: 1, ...(target === undefined ? {} : { targets: [ref(target)] }) });
    settle(game);
    expect(pearlsOf(game.state, 0)).toEqual([]);
    expect(game.state.players[0].graveyard).toEqual([]);
    return game;
  }

  it('Tide draws a card', () => {
    expect(spend('Tide').state.players[0].hand).toHaveLength(1);
  });
  it('Ember deals 2 damage to a creature', () => {
    expect(spend('Ember', 3).state.battlefield.some((p) => p.iid === 3)).toBe(false);
  });
  it('Jade Marks your creature twice', () => {
    expect(spend('Jade', 2).state.battlefield.find((p) => p.iid === 2)!.plusOneCounters).toBe(2);
  });
  it('Mist taps an opponent’s creature', () => {
    expect(spend('Mist', 3).state.battlefield.find((p) => p.iid === 3)!.tapped).toBe(true);
  });
  it('Night costs the opponent 3 life', () => {
    const start = board().players[1].life;
    expect(spend('Night').state.players[1].life).toBe(start - 3);
  });

  it('pass the Duty rules every catalog card passes', () => {
    expect(PEARLS.flatMap((p) => activatedCatalogErrors(p, db))).toEqual([]);
  });

  it('cannot be spent on the turn they arrive', () => {
    const state = board([[], []], lands(10, 2));
    make(state, 'Tide');
    expect(Game.restore(state, db).legalActions(0).some((a) => a.type === 'activate')).toBe(false);
  });
});
