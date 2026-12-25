import { describe, expect, it } from 'vitest';
import type { CardDb, CardDef, EffectOp } from '../../src/engine/types';
import { buildLimitedDeck } from '../../src/meta/Limited';
import { makePicker, scorePick, type PickerProfile } from '../../src/meta/draftPicker';

// The draft picker's Pearl terms (2.1), on fixture cards: a maker by the Pearls
// it makes, a Hoard card by the makers in the pool drafted so far, and a maker
// by the Hoard cards. Each rule compares a card with a twin that lacks the role.

const cost = { generic: 2, pips: {} };
const creature = (id: string, extra: Partial<CardDef> = {}): CardDef => ({
  id, name: id, types: ['creature'], subtypes: [], colors: [], rarity: 'c', cost, attack: 2, defense: 2, ...extra,
});
const token = (id: string, extra: Partial<CardDef>): CardDef => ({
  id, name: id, types: ['artifact'], subtypes: [], colors: [], rarity: 'c', token: true, ...extra,
});
const make = (name: string): EffectOp[] => [{ op: 'createToken', token: name, count: 1 }];

const DB: CardDb = Object.fromEntries([
  token('tok-ember', { subtypes: ['Pearl', 'Ember'] }),
  token('tok-tide', { subtypes: ['Pearl', 'Tide'] }),
  token('tok-trinket', { subtypes: ['Trinket'] }),
  creature('bear'),
  creature('emberMaker', { abilities: [{ when: 'arrives', ops: make('tok-ember') }] }),
  creature('tideMaker', { abilities: [{ when: 'arrives', ops: make('tok-tide') }] }),
  creature('trinketMaker', { abilities: [{ when: 'arrives', ops: make('tok-trinket') }] }),
  /** "Plunder an Ember Pearl.", and the same trigger for another token. */
  creature('plunderer', { abilities: [{ when: 'combatDamageToPlayer', ops: make('tok-ember') }] }),
  creature('plundererTwin', { abilities: [{ when: 'combatDamageToPlayer', ops: make('tok-trinket') }] }),
  /** "{3}, {T}: Create a Tide Pearl." */
  creature('dutyMaker', { activated: { cost: { tap: true }, ops: make('tok-tide') } }),
  creature('dutyTwin', { activated: { cost: { tap: true }, ops: make('tok-trinket') } }),
  /** "Hoard: this gets +1/+0.", and the same bonus on another condition. */
  creature('hoarder', { abilities: [{ when: 'static', static: { scope: 'self', p: 1, condition: 'hoard' } }] }),
  creature('hoarderTwin', { abilities: [{ when: 'static', static: { scope: 'self', p: 1, condition: 'youHoldMandate' } }] }),
  /** "While you control a Tide Pearl, this gets +1/+0." */
  creature('kindReader', { abilities: [{ when: 'static', static: { scope: 'self', p: 1, condition: { kind: 'controlsPearl', pearl: 'Tide' } } }] }),
].map((d) => [d.id, d]));

const PROFILE: PickerProfile = makePicker();
const score = (id: string, picks: string[] = [], profile = PROFILE): number => scorePick(DB, id, picks, profile, 0);
const edge = (id: string, twin: string, picks: string[] = [], profile = PROFILE): number =>
  score(id, picks, profile) - score(twin, picks, profile);
const n = (id: string, count: number): string[] => Array<string>(count).fill(id);

describe('a Pearl maker is worth the Pearls it makes', () => {
  it('scores above the same card making another artifact token, by kind', () => {
    expect(edge('emberMaker', 'trinketMaker')).toBeGreaterThan(0);
    expect(edge('emberMaker', 'trinketMaker')).toBeGreaterThan(edge('tideMaker', 'trinketMaker'));
    expect(edge('dutyMaker', 'dutyTwin')).toBeGreaterThan(0);
  });

  it('counts Plunder for less than a Pearl on arrival, because it has to connect', () => {
    const plunder = edge('plunderer', 'plundererTwin');
    expect(plunder).toBeGreaterThan(0);
    expect(plunder).toBeLessThan(edge('emberMaker', 'trinketMaker'));
  });
});

describe('Hoard and Pearl makers are weighted by each other', () => {
  it('raises a Hoard card with each maker drafted, from nothing with none, up to a cap', () => {
    expect(edge('hoarder', 'hoarderTwin')).toBe(0);
    expect(edge('hoarder', 'hoarderTwin', n('trinketMaker', 5))).toBe(0);
    const one = edge('hoarder', 'hoarderTwin', ['plunderer']);
    expect(one).toBeGreaterThan(0);
    expect(edge('hoarder', 'hoarderTwin', ['plunderer', 'emberMaker', 'dutyMaker'])).toBeGreaterThan(one);
    expect(edge('hoarder', 'hoarderTwin', n('emberMaker', 12))).toBe(edge('hoarder', 'hoarderTwin', n('emberMaker', 20)));
  });

  it('raises a maker with each Hoard card drafted, one that names a kind included', () => {
    expect(score('emberMaker', ['hoarder'])).toBeGreaterThan(score('emberMaker', ['bear']));
    expect(score('emberMaker', ['hoarder', 'kindReader'])).toBeGreaterThan(score('emberMaker', ['hoarder', 'bear']));
  });

  it('scales with the profile\'s mechanic weight', () => {
    const at = (mechanicWeight: number): number =>
      edge('hoarder', 'hoarderTwin', ['emberMaker'], makePicker({ mechanicWeight }));
    expect(at(2)).toBeCloseTo(at(1) * 2);
    expect(at(0)).toBe(0);
  });
});

it('builds a deck with the Hoard card over an equal card only when the pool makes Pearls', () => {
  // 24 fillers that always make the deck, and two cards for its 25th slot: the
  // Hoard card and its twin, which is first by name and so wins a tie.
  const filler = (id: string): CardDef => ({ ...DB[id]!, attack: 9, defense: 9 });
  const db: CardDb = {
    ...DB, trinketMaker: filler('trinketMaker'), emberMaker: filler('emberMaker'),
    aTwin: { ...DB.hoarderTwin!, id: 'aTwin', name: 'aTwin' },
  };
  const lastSlot = (partner: string): string[] =>
    buildLimitedDeck(db, [...n(partner, 24), 'hoarder', 'aTwin']).filter((id) => id !== partner);
  expect(lastSlot('trinketMaker')).toEqual(['aTwin']);
  expect(lastSlot('emberMaker')).toEqual(['hoarder']);
});
