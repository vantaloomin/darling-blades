import { describe, expect, it } from 'vitest';
import { buildAI, DEFAULT_PERSONALITY } from '../../src/ai/personality';
import { CARD_DB } from '../../src/data/catalog';
import { THEME_DECKS } from '../../src/data/starterDecks';
import { validateAction, type Action } from '../../src/engine/actions';
import { Game } from '../../src/engine/Game';
import { manaSources, solveMana, solveManaFrom } from '../../src/engine/mana';
import { actionManaPayment, heldCosts, keepingManaPlan, spendsMana } from '../../src/engine/manaKeep';
import type { CardDb, CardDef, GameState, ManaCost, PlayerId } from '../../src/engine/types';
import { makeTestState, TEST_DB } from '../helpers';

const card = (id: string, type: 'creature' | 'charm' | 'ritual', cost: ManaCost, extra: Partial<CardDef> = {}): CardDef => ({
  id, name: id, types: [type], subtypes: [], colors: [], rarity: 'c', cost,
  ...(type === 'creature' ? { attack: 1, defense: 1 } : {}), ...extra,
});
const DB: CardDb = {
  ...TEST_DB,
  soldier: card('soldier', 'creature', { generic: 1, pips: { W: 1 } }),
  golem: card('golem', 'creature', { generic: 1, pips: {} }),
  golem2: card('golem2', 'creature', { generic: 2, pips: {} }),
  counter: card('counter', 'charm', { generic: 0, pips: { U: 2 } }),
  jolt: card('jolt', 'charm', { generic: 0, pips: { U: 1 } }),
  nudge: card('nudge', 'charm', { generic: 1, pips: {} }),
  ghoul: card('ghoul', 'creature', { generic: 0, pips: { B: 1 } }),
  wraith: card('wraith', 'creature', { generic: 0, pips: { B: 2 } }),
  leviathan: card('leviathan', 'creature', { generic: 0, pips: { U: 3 } }),
  druid: card('druid', 'creature', { generic: 0, pips: { G: 1 } }),
  sage: card('sage', 'creature', { generic: 0, pips: { U: 1 } }, {
    activated: { cost: { tap: true, mana: { generic: 0, pips: { U: 1 } } }, ops: [{ op: 'gainLife', n: 1 }] },
  }),
  echo: card('echo', 'ritual', { generic: 5, pips: {} }, { retell: { cost: { generic: 0, pips: { B: 1 } } } }),
  echo2: card('echo2', 'ritual', { generic: 5, pips: {} }, { retell: { cost: { generic: 0, pips: { B: 2 } } } }),
};

/** Lands get iids 1..n in order; hand index 0 is the card being cast. */
function board(lands: string[], hand: string[], more: Partial<GameState> = {}): GameState {
  const state = makeTestState({
    active: 0,
    battlefield: lands.map((cardId, i) => ({ iid: i + 1, cardId, controller: 0 as PlayerId })),
    hands: [hand, []],
  });
  return Object.assign(state, more);
}
const cast: Action = { type: 'castSpell', handIndex: 0 };
const named = (state: GameState, plan: number[] | undefined): string[] | undefined =>
  plan?.map((iid) => state.battlefield.find((p) => p.iid === iid)!.cardId).sort();

describe('keepingManaPlan', () => {
  it('pays generic around the colours a held Charm needs, where the default strands it', () => {
    const state = board(['island', 'island', 'swamp', 'plains'], ['soldier', 'counter']);
    const ordinary = solveMana(state, DB, 0, DB.soldier.cost!)!;
    expect(named(state, ordinary)).toEqual(['island', 'plains']); // the default spends the plentiful colour

    const plan = keepingManaPlan(state, DB, 0, cast);
    expect(named(state, plan)).toEqual(['plains', 'swamp']);
    expect(validateAction(state, DB, 0, { ...cast, manaPlan: plan })).toBeNull();
  });

  it('returns nothing when the default payment already keeps everything it can', () => {
    // Swamps are the plentiful colour here, so the default leaves both Islands.
    expect(keepingManaPlan(board(['island', 'island', 'swamp', 'swamp', 'swamp'], ['golem2', 'counter']), DB, 0, cast)).toBeUndefined();
    // Nothing held, nothing to choose, and a card that cannot be afforded beside this one.
    expect(keepingManaPlan(board(['island', 'swamp'], ['golem']), DB, 0, cast)).toBeUndefined();
    expect(keepingManaPlan(board(['island', 'swamp'], ['golem2', 'counter']), DB, 0, cast)).toBeUndefined();
    expect(keepingManaPlan(board(['island', 'island'], ['golem', 'counter']), DB, 0, cast)).toBeUndefined();
  });

  it('keeps a Charm over another card when only one can stay castable', () => {
    for (const lands of [['island', 'swamp'], ['swamp', 'island']]) {
      const state = board(lands, ['golem', 'ghoul', 'jolt']);
      expect(named(state, keepingManaPlan(state, DB, 0, cast) ?? solveMana(state, DB, 0, DB.golem.cost!)!)).toEqual(['swamp']);
    }
  });

  it('keeps the most cards, then the most expensive', () => {
    // An Island keeps two Ghouls castable, the Swamp keeps one dearer Leviathan: two cards win.
    const most = board(['island', 'island', 'island', 'swamp'], ['golem', 'leviathan', 'ghoul', 'ghoul']);
    expect(keepingManaPlan(most, DB, 0, cast)).toBeUndefined();
    expect(named(most, solveMana(most, DB, 0, DB.golem.cost!)!)).toEqual(['island']);

    // One land must go and each choice keeps one creature: the dearer one stays.
    for (const lands of [['swamp', 'swamp', 'forest'], ['forest', 'swamp', 'swamp']]) {
      const state = board(lands, ['golem', 'wraith', 'druid']);
      expect(named(state, keepingManaPlan(state, DB, 0, cast) ?? solveMana(state, DB, 0, DB.golem.cost!)!)).toEqual(['forest']);
    }
  });

  it('protects the hand before a Duty, and a Duty before a graveyard cast', () => {
    // The Sage's Duty wants the Island, the Ghoul in hand wants the Swamp: the hand wins.
    const handFirst = board(['island', 'swamp'], ['golem', 'ghoul']);
    handFirst.battlefield.push({ ...handFirst.battlefield[0], iid: 9, cardId: 'sage' });
    expect(named(handFirst, keepingManaPlan(handFirst, DB, 0, cast) ?? solveMana(handFirst, DB, 0, DB.golem.cost!)!)).toEqual(['island']);

    // Now the Swamp is only wanted by a Retell in the graveyard: the Duty wins.
    const dutyFirst = board(['island', 'swamp'], ['golem']);
    dutyFirst.battlefield.push({ ...dutyFirst.battlefield[0], iid: 9, cardId: 'sage' });
    dutyFirst.players[0].graveyard = ['echo'];
    expect(named(dutyFirst, keepingManaPlan(dutyFirst, DB, 0, cast) ?? solveMana(dutyFirst, DB, 0, DB.golem.cost!)!)).toEqual(['swamp']);

    // With no Duty, the Retell is worth keeping.
    const grave = board(['swamp', 'island', 'island'], ['golem']);
    grave.players[0].graveyard = ['echo'];
    expect(named(grave, solveMana(grave, DB, 0, DB.golem.cost!)!)).toEqual(['island']);
    grave.battlefield[2].cardId = 'swamp'; // S I S: the default now spends a Swamp, and both are wanted
    grave.players[0].graveyard = ['echo2'];
    expect(named(grave, keepingManaPlan(grave, DB, 0, cast))).toEqual(['island']);
  });

  it('on the foe’s turn holds mana only for what can still be used at Charm speed', () => {
    // Responding with a one-mana Charm: the Wraith cannot be cast before the
    // untap, so on the foe's turn the default stands; on our own it is kept.
    const lands = ['island', 'swamp', 'swamp'];
    const theirs = board(lands, ['nudge', 'wraith'], {
      activePlayer: 1, step: 'combat', awaiting: { player: 0, kind: 'respond', over: { type: 'blockers' } } as GameState['awaiting'],
    });
    expect(heldCosts(theirs, DB, 0, cast as Extract<Action, { type: 'castSpell' }>)).toEqual([]);
    expect(keepingManaPlan(theirs, DB, 0, cast)).toBeUndefined();

    const ours = board(lands, ['nudge', 'wraith']);
    expect(named(ours, keepingManaPlan(ours, DB, 0, cast))).toEqual(['island']);

    // A Charm is held on either turn.
    const charm = board(['island', 'island', 'swamp'], ['nudge', 'counter'], { activePlayer: 1, step: 'combat' });
    expect(named(charm, keepingManaPlan(charm, DB, 0, cast))).toEqual(['swamp']);
  });

  it('leaves mana creatures untapped when a land keeps just as much', () => {
    const state = board(['forest', 'island', 'island'], ['golem', 'counter', 'druid']);
    state.battlefield.push({ ...state.battlefield[0], iid: 9, cardId: 'elf' });
    // Keeping the counter and the Druid both castable costs the Forest or the
    // Elf; the land goes and the Elf stays up.
    expect(named(state, keepingManaPlan(state, DB, 0, cast) ?? solveMana(state, DB, 0, DB.golem.cost!)!)).toEqual(['forest']);
  });

  it('does not count a tapping Duty’s own source as mana left for the hand', () => {
    // Elf-like Sage that also taps for U would be spent by its own Duty.
    const db: CardDb = { ...DB, sage: { ...DB.sage, manaAbility: ['U'] } };
    const state = board(['island', 'swamp', 'swamp'], ['jolt']);
    state.battlefield.push({ ...state.battlefield[0], iid: 9, cardId: 'sage' });
    const activate: Action = { type: 'activate', iid: 9 };
    // Paying {U} with the Island leaves the Jolt only the Sage, which is about to tap.
    const plan = keepingManaPlan(state, db, 0, activate);
    expect(plan === undefined ? named(state, solveMana(state, db, 0, { generic: 0, pips: { U: 1 } })!) : named(state, plan)).toEqual(['sage']);
  });
});

describe('keepingManaPlan in real games', () => {
  it('only ever sends payments the engine accepts, and never gives up a Charm the default kept', () => {
    const decks = THEME_DECKS.filter((d) => d.reserveCards && d.landReserve).slice(0, 6);
    let casts = 0;
    let changed = 0;
    for (let g = 0; g < decks.length; g++) {
      const sides = [decks[g], decks[(g + 1) % decks.length]];
      const seed = 4100 + g;
      const ais = sides.map((_, seat) => buildAI('medium', CARD_DB, seed * 7 + seat, DEFAULT_PERSONALITY));
      const game = new Game({
        decks: [[...sides[0].reserveCards!], [...sides[1].reserveCards!]], seed, db: CARD_DB, format: 'warchest',
        landReserves: [[...sides[0].landReserve!], [...sides[1].landReserve!]],
      });
      for (let n = 0; n < 20_000 && game.awaiting.kind !== 'gameOver'; n++) {
        const seat = (game.awaiting as { player: PlayerId }).player;
        // The brain's own plan is set aside: the planner is asked about the bare action.
        let submitted = { ...ais[seat].chooseAction(game.viewFor(seat), game.legalActions(seat)), manaPlan: undefined } as Action;
        const state = game.instanceState;
        if (spendsMana(submitted) && validateAction(state, CARD_DB, seat, submitted) === null) {
          casts++;
          const plan = keepingManaPlan(state, CARD_DB, seat, submitted);
          if (plan) {
            changed++;
            const withPlan = { ...submitted, manaPlan: plan } as Action;
            expect(validateAction(state, CARD_DB, seat, withPlan)).toBeNull();
            const payment = actionManaPayment(state, CARD_DB, seat, submitted)!;
            const sources = manaSources(state, CARD_DB, seat);
            const ordinary = solveManaFrom(sources, payment.cost, payment.extraGeneric)!;
            const charmsKept = (paid: readonly number[]): number => heldCosts(state, CARD_DB, seat, submitted as never)
              .filter((h) => h.tier === 0 && h.charm &&
                solveManaFrom(sources.filter((s) => !paid.includes(s.iid)), h.cost) !== null).length;
            expect(charmsKept(plan)).toBeGreaterThanOrEqual(charmsKept(ordinary));
            submitted = withPlan;
          }
        }
        game.submit(seat, submitted);
      }
    }
    expect(casts).toBeGreaterThan(100);
    expect(changed).toBeGreaterThan(0);
  });
});
