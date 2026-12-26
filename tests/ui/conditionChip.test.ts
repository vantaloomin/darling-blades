import { describe, expect, it } from 'vitest';
import { CARD_DB } from '../../src/data/catalog';
import { conditionChip, chipCondition } from '../../src/ui/conditionPresentation';
import { swornChip } from '../../src/ui/swornPresentation';
import type { PearlKind } from '../../src/engine/types';
import { card, dbOf, board } from '../drownedDeepFixture';

/** The chip on a hand card for every board-state condition but Sworn, which has its own. */

const dinoRider = card('dino-rider', {
  subtypes: ['Dinokin'],
  abilities: [{ when: 'arrives', condition: { kind: 'controlsOther', subtype: 'Dinokin' }, ops: [{ op: 'draw', n: 1 }] }],
});
const dino = card('dino', { subtypes: ['Dinokin'] });
const questRider = card('quest-rider', { abilities: [{ when: 'dawn', condition: 'questActive', ops: [{ op: 'gainLife', n: 3 }] }] });
const quest = card('quest', { types: ['enchantment'], chapters: [[{ op: 'gainLife', n: 1 }], [{ op: 'gainLife', n: 1 }]] } as never);
const markRider = card('mark-rider', { abilities: [{ when: 'arrives', condition: 'controlMarked', ops: [{ op: 'draw', n: 1 }] }] });
const fourMarked = card('four-marked', {
  abilities: [{ when: 'dawn', condition: { kind: 'markedThreshold', n: 4, subject: 'creatures' }, ops: [{ op: 'draw', n: 1 }] }],
});
const oath = card('oath', { abilities: [{ when: 'dawn', condition: 'swornActive', ops: [{ op: 'draw', n: 1 }] }] });
const died = card('died', { abilities: [{ when: 'endStep', condition: 'creatureDiedThisTurn', ops: [{ op: 'draw', n: 1 }] }] } as never);
const plain = card('plain');
const hoarder = card('hoarder', { abilities: [{ when: 'arrives', condition: 'hoard', ops: [{ op: 'draw', n: 1 }] }] });
const pearl = (kind: PearlKind) => card(`${kind}-pearl`, { types: ['artifact'], subtypes: ['Pearl', kind], token: true });
const readsPearls = (id: string, kinds: PearlKind[]) => card(id, {
  abilities: kinds.map((kind) => ({ when: 'static', static: { scope: 'self', p: 1, condition: { kind: 'controlsPearl', pearl: kind } } })),
});
const nightReader = readsPearls('night-reader', ['Night']);
const threeReader = readsPearls('three-reader', ['Tide', 'Jade', 'Night']);
const db = dbOf(hoarder, pearl('Tide'), pearl('Night'), nightReader, threeReader, dinoRider, dino, questRider, quest, markRider, fourMarked, oath, died, plain);

describe('the condition chip on a hand card', () => {
  it('says on or off for another Dinokin, counting every Dinokin you control (the card is not on the board yet)', () => {
    expect(conditionChip(dinoRider, board(), db, 0)).toEqual({ active: false, label: 'Dinokin off' });
    expect(conditionChip(dinoRider, board([[], []], [{ cardId: 'dino', controller: 0 }]), db, 0))
      .toEqual({ active: true, label: 'Dinokin on' });
    // the opponent's Dinokin does not count
    expect(conditionChip(dinoRider, board([[], []], [{ cardId: 'dino', controller: 1 }]), db, 0)?.active).toBe(false);
  });

  it('says on or off for a Quest you control', () => {
    expect(conditionChip(questRider, board(), db, 0)).toEqual({ active: false, label: 'Quest off' });
    expect(conditionChip(questRider, board([[], []], [{ cardId: 'quest', controller: 0, chapter: 1 }]), db, 0))
      .toEqual({ active: true, label: 'Quest on' });
  });

  it('counts one Marked creature for a card that needs any', () => {
    expect(conditionChip(markRider, board([[], []], [{ cardId: 'dino', controller: 0 }]), db, 0))
      .toEqual({ active: false, label: '0 of 1 Marked' });
    expect(conditionChip(markRider, board([[], []], [{ cardId: 'dino', controller: 0, plusOneCounters: 1 }]), db, 0))
      .toEqual({ active: true, label: '1 of 1 Marked' });
  });

  it('says on or off for Hoard (any Pearl you control) and for one kind of Pearl', () => {
    const mine = (cardId: string) => board([[], []], [{ cardId, controller: 0 }]);
    expect(conditionChip(hoarder, board(), db, 0)).toEqual({ active: false, label: 'Hoard off' });
    expect(conditionChip(hoarder, mine('Tide-pearl'), db, 0)).toEqual({ active: true, label: 'Hoard on' });
    expect(conditionChip(nightReader, mine('Tide-pearl'), db, 0)).toEqual({ active: false, label: 'Night Pearl off' });
    expect(conditionChip(nightReader, mine('Night-pearl'), db, 0)).toEqual({ active: true, label: 'Night Pearl on' });
  });

  it('counts the Pearls held for a card that reads several kinds', () => {
    const held = board([[], []], [{ cardId: 'Tide-pearl', controller: 0 }, { cardId: 'Night-pearl', controller: 0 }]);
    expect(conditionChip(threeReader, held, db, 0)).toEqual({ active: false, label: '2 of 3 Pearls' });
  });

  it('counts a threshold instead of a yes/no, and caps the count at the need', () => {
    const marked = (n: number) => Array.from({ length: n }, () => ({ cardId: 'dino', controller: 0 as const, plusOneCounters: 1 }));
    expect(conditionChip(fourMarked, board([[], []], marked(3)), db, 0)).toEqual({ active: false, label: '3 of 4 Marked' });
    expect(conditionChip(fourMarked, board([[], []], marked(4)), db, 0)).toEqual({ active: true, label: '4 of 4 Marked' });
    expect(conditionChip(fourMarked, board([[], []], marked(6)), db, 0)).toEqual({ active: true, label: '4 of 4 Marked' });
  });

  it('leaves Sworn to its own chip, and skips turn history and plain cards', () => {
    expect(conditionChip(oath, board(), db, 0)).toBeNull();
    expect(swornChip(oath, false)).not.toBeNull();
    expect(conditionChip(died, board(), db, 0)).toBeNull();
    expect(conditionChip(plain, board(), db, 0)).toBeNull();
  });
});

describe('the shipped pool', () => {
  const covered = Object.values(CARD_DB).filter((d) => !d.token && chipCondition(d) !== null);

  it('gives every card with a covered condition a chip', () => {
    for (const d of covered) expect(conditionChip(d, board(), CARD_DB, 0), d.id).not.toBeNull();
  });

  it('prints one kind of condition per card (or several Pearls, which the chip counts), so one chip says it all', () => {
    for (const d of covered) {
      const conditions = (d.abilities ?? []).flatMap((ab) => [ab.condition, ab.static?.condition]).filter((c) => c !== undefined);
      const kinds = new Set(conditions.map((c) => (typeof c === 'object' ? c.kind : c)));
      expect(kinds.size, d.id).toBe(1);
    }
  });
});
