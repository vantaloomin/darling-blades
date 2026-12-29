import { describe, expect, it } from 'vitest';
import { FEATURES } from '../../src/config/features';
import { glossarySections } from '../../src/data/glossary';
import { legalActions, reasonUncastable, type Action } from '../../src/engine/actions';
import type { GameEvent } from '../../src/engine/events';
import { def } from '../../src/engine/types';
import { handCastChoices, castActionCost } from '../../src/ui/castSacrifice';
import { eventHistoryLine, promoteStepPrompt, underNote, type EventLineLookup } from '../../src/ui/duelPresentation';
import { cardGlossaryEntries, rulesText } from '../../src/ui/rulesText';
import { targetSelectionStep } from '../../src/ui/targetSelection';
import { brokenSkyDb as db } from '../brokenSkyFixture';
import { makeTestState } from '../helpers';

describe('The Broken Sky on the card face', () => {
  it('prints Promote first and Downfall last', () => {
    expect(rulesText(def(db, 'captain'))).toBe('Promote {1}{G} from a Soldier.');
    expect(rulesText(def(db, 'rider'))).toBe('Promote {G} from a Soldier.\nSkyborne\nWhen this arrives, you gain 1 life.\nDownfall 2.');
  });

  it('explains each word it prints', () => {
    expect(cardGlossaryEntries(def(db, 'rider')).map((entry) => entry.name)).toEqual(expect.arrayContaining(['Promote', 'Downfall', 'Skyborne']));
  });

  it('keeps both words out of the Glossary until the set is live', () => {
    const was = FEATURES.brokenSkyLive;
    const rows = () => glossarySections().find((s) => s.id === 'mechanics')!.terms.map((t) => t.name)
      .filter((name) => name === 'Promote' || name === 'Downfall');
    try {
      FEATURES.brokenSkyLive = false;
      expect(rows()).toEqual([]);
      FEATURES.brokenSkyLive = true;
      expect(rows()).toEqual(['Promote', 'Downfall']);
    } finally {
      FEATURES.brokenSkyLive = was;
    }
  });
});

describe('Promote in the Duel', () => {
  const board = (lands: number, creatures: string[]) => makeTestState({
    battlefield: [
      ...Array.from({ length: lands }, (_, i) => ({ iid: 900 + i, cardId: 'forest' })),
      ...creatures.map((cardId, i) => ({ iid: i + 1, cardId })),
    ],
    hands: [['captain'], []],
  });
  const promotions = (state: ReturnType<typeof board>) =>
    handCastChoices(legalActions(state, db, 0), ['captain'], 0).filter((cast) => cast.promoteFrom !== undefined);

  it('picks the creature to promote before anything else, and only one of the named type', () => {
    const casts = promotions(board(2, ['recruit', 'beast', 'recruit']));
    const step = targetSelectionStep(casts, []);
    expect(step.targets).toEqual([{ kind: 'permanent', iid: 1 }, { kind: 'permanent', iid: 3 }]);
    expect(step.complete).toBeNull();
    expect(targetSelectionStep(casts, [{ kind: 'permanent', iid: 3 }]).complete).toMatchObject({ promoteFrom: 3 });
    expect(promoteStepPrompt(def(db, 'captain'))).toBe('Choose a Soldier to promote.');
  });

  it('asks for the spell’s own targets after it', () => {
    const cast = (iid: number): Extract<Action, { type: 'castSpell' }> =>
      ({ type: 'castSpell', handIndex: 0, promoteFrom: iid, targets: [{ kind: 'permanent', iid: 7 }] });
    const step = targetSelectionStep([cast(1), cast(2)], [{ kind: 'permanent', iid: 2 }]);
    expect(step.targets).toEqual([{ kind: 'permanent', iid: 7 }]);
    expect(step.countText).toBe('1 of 2');
  });

  it('shows the Promote price, and never calls a card uncastable that can be Promoted', () => {
    const state = board(2, ['recruit']);
    expect(castActionCost(state, db, 0, promotions(state)[0])).toEqual(def(db, 'captain').promote!.cost);
    expect(reasonUncastable(state, db, 0, 0)).toBeNull();
    expect(reasonUncastable(board(1, ['recruit']), db, 0, 0)).not.toBeNull();
    expect(reasonUncastable(board(2, ['beast']), db, 0, 0)).not.toBeNull();
  });

  it('names what lies under a creature', () => {
    expect(underNote([])).toBeNull();
    expect(underNote(['Recruit'])).toBe('Promoted from Recruit.');
    expect(underNote(['Recruit', 'Captain', 'Marshal'])).toBe('Promoted from Recruit, then Captain, then Marshal.');
  });

  it('tells the History what was promoted, what left with it and what a Downfall cost', () => {
    const lookup: EventLineLookup = {
      permanent: () => null, cardRef: (id) => `[${id}]`, card: (id) => def(db, id),
      sideOf: (player) => (player === 0 ? 'you' : 'opponent'), overchargeLimit: 3,
    };
    const line = (e: GameEvent) => eventHistoryLine(e, lookup);
    expect(line({ e: 'promoted', iid: 5, cardId: 'captain', fromIid: 1, fromCardId: 'recruit', controller: 0 })).toBe('You promote [recruit] to [captain]');
    expect(line({ e: 'underReleased', iid: 5, cardId: 'recruit', owner: 1 })).toBe("[recruit] was underneath and goes to the opponent's graveyard");
    expect(line({ e: 'downfallPaid', iid: 5, cardId: 'doomed', player: 1, life: 3 })).toBe('Downfall of [doomed]: your opponent loses 3 life');
  });
});
