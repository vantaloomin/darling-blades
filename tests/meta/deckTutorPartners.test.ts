import { describe, expect, it } from 'vitest';
import type { CardDb, CardDef } from '../../src/engine/types';
import { partnerSupport, removesCreatures } from '../../src/meta/deckTutor/partners';
import { suggestDeck } from '../../src/meta/deckTutor/suggest';

function creature(id: string, over: Partial<CardDef> = {}): CardDef {
  return {
    id, name: id, types: ['creature'], subtypes: ['Human'], colors: ['G'], cost: { generic: 1, pips: { G: 1 } },
    rarity: 'common', attack: 2, defense: 2, keywords: [], abilities: [], ...over,
  } as CardDef;
}

const lord = creature('lord', {
  subtypes: ['Dinokin'],
  abilities: [{ when: 'arrives', condition: { kind: 'controlsOther', subtype: 'Dinokin' }, ops: [{ op: 'draw', n: 1 }] }],
});

describe('what a card needs from its deck', () => {
  it('counts the cards that back it, never itself', () => {
    const plain = Array.from({ length: 34 }, (_, i) => creature(`plain-${i}`));
    const kin = Array.from({ length: 6 }, (_, i) => creature(`kin-${i}`, { subtypes: ['Dinokin'] }));
    const db: CardDb = Object.fromEntries([lord, ...plain, ...kin].map((card) => [card.id, card]));
    expect(partnerSupport(db, lord, [lord, ...plain])).toBe(0);
    expect(partnerSupport(db, lord, [lord, ...plain.slice(1), ...kin])).toBe(1);
    expect(partnerSupport(db, plain[0], plain)).toBe(1);
  });

  it('keeps a payoff out of a deck that has nothing for it', () => {
    const plain = Array.from({ length: 11 }, (_, i) => creature(`plain-${i}`));
    const kin = Array.from({ length: 11 }, (_, i) => creature(`kin-${i}`, { subtypes: ['Dinokin'] }));
    const list = (others: CardDef[]): string[] => {
      const db: CardDb = Object.fromEntries([lord, ...others].map((card) => [card.id, card]));
      const result = suggestDeck(db, () => 4, { format: 'warchest', style: 'fast', colors: ['G'], darlingId: null, creatureType: null, attempt: 0 });
      return result.ok ? result.deck.cards : [];
    };
    const lords = (cards: string[]): number => cards.filter((id) => id === 'lord').length;
    expect(lords(list(kin))).toBe(4);
    expect(lords(list(plain))).toBeLessThan(4);
  });
});

describe('what counts as removal', () => {
  it('is a card that can hit the other side, not one that costs you your own', () => {
    const spell = (what: string): CardDef => creature('spell', {
      types: ['sorcery'], abilities: [{ when: 'cast', ops: [{ op: 'destroy' }], targets: [{ what }] }],
    } as unknown as Partial<CardDef>);
    expect(removesCreatures(spell('opponentCreature'))).toBe(true);
    expect(removesCreatures(spell('yourCreature'))).toBe(false);
  });
});
