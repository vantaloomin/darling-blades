import { describe, expect, it } from 'vitest';
import { FEATURES } from '../../src/config/features';
import { cardMechanics, glossarySections } from '../../src/data/glossary';
import { Game } from '../../src/engine/Game';
import { def, wornRigId } from '../../src/engine/types';
import { conditionChip } from '../../src/ui/conditionPresentation';
import { deferredTargetPrompt } from '../../src/ui/drownedDeepChoices';
import { linkActionLabel } from '../../src/ui/duelPresentation';
import { cardGlossaryEntries, rulesText } from '../../src/ui/rulesText';
import { at, brassDb as db, lands } from '../brassFixture';
import { board, ref } from '../drownedDeepFixture';

describe('The Brass Court on the card face', () => {
  it.each([
    ['drummer', 'Full Steam: this gets +1/+1.'],
    ['steam-dawn', 'Full Steam: during your Dawn, you gain 2 life.'],
    ['salvage-2', 'Salvage 2.'],
    ['harness', 'Rig {2}: the creature wearing this gets +2/+2.'],
    ['wings', 'Skyborne\nRig {1}: the creature wearing this gets +1/+1 and has Skyborne.'],
  ])('prints %s', (id, text) => {
    expect(rulesText(def(db, id))).toBe(text);
  });

  it('prints a worn rig’s bonus once, on its Rig line', () => {
    expect(rulesText(def(db, wornRigId('harness')))).toBe(rulesText(def(db, 'harness')));
  });

  it('explains each word it prints', () => {
    const names = (id: string) => cardGlossaryEntries(def(db, id)).map((entry) => entry.name);
    expect(names('drummer')).toContain('Full Steam');
    expect(names('salvage-1')).toEqual(expect.arrayContaining(['Salvage', 'Mark']));
    expect(names('wings')).toEqual(expect.arrayContaining(['Rig', 'Skyborne']));
    expect(cardMechanics(def(db, 'machine'))).toEqual([]);
  });

  it('keeps the three words out of the Glossary until the set is live', () => {
    const was = FEATURES.brassCourtLive;
    const rows = () => glossarySections().find((s) => s.id === 'mechanics')!.terms.map((t) => t.name)
      .filter((name) => ['Full Steam', 'Salvage', 'Rig'].includes(name));
    try {
      FEATURES.brassCourtLive = false;
      expect(rows()).toEqual([]);
      FEATURES.brassCourtLive = true;
      expect(rows()).toEqual(['Full Steam', 'Salvage', 'Rig']);
    } finally {
      FEATURES.brassCourtLive = was;
    }
  });
});

describe('The Brass Court in the Duel', () => {
  it('counts artifacts toward Full Steam on the hand chip', () => {
    const chip = (...ids: string[]) => conditionChip(def(db, 'drummer'), board([[], []], ids.map((id, i) => at(i + 1, id))), db, 0);
    expect(chip('machine', 'body')).toEqual({ active: false, label: '1/3 artifacts' });
    expect(chip('machine', 'gadget', 'machine', 'machine')).toEqual({ active: true, label: '3/3 artifacts' });
  });

  it('asks where Salvage’s Marks go in the card’s own words', () => {
    const game = Game.restore(board([['burn'], []], [
      ...lands(3), at(1, 'salvage-1', { plusOneCounters: 1 }), at(2, 'machine'),
    ]), db);
    game.submit(0, { type: 'castSpell', handIndex: 0, targets: [ref(1)] });
    for (let i = 0; i < 6 && game.awaiting.kind !== 'chooseTarget'; i++) {
      game.submit((game.awaiting as { player: 0 | 1 }).player, { type: 'passResponse' });
    }
    expect(deferredTargetPrompt(game.instanceState, db, 0)).toMatchObject({
      title: 'salvage-1: choose another artifact creature you control',
      text: 'When this dies, move its Marks to another artifact creature you control.',
    });
  });

  it('names a rig’s chip apart from a Hauntlink’s', () => {
    expect(linkActionLabel({ type: 'attachRig', iid: 1, hostIid: 2 }, false)).toBe('Rig');
    expect(linkActionLabel({ type: 'linkHaunt', iid: 1, hostIid: 2 }, true)).toBe('Relink');
    expect(linkActionLabel(undefined, false)).toBeNull();
  });
});
