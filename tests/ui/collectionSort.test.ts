import { describe, expect, it } from 'vitest';
import type { CardDef } from '../../src/engine/types';
import { freshSave } from '../../src/meta/SaveManager';
import { variantKey } from '../../src/meta/variants';
import {
  COLLECTION_SORT_OPTIONS,
  DEFAULT_COLLECTION_SORT,
  SORT_DIRECTION_LABELS,
  sortCollectionCards,
} from '../../src/ui/collectionSort';

function card(id: string, name: string, rarity: CardDef['rarity'], set?: CardDef['set']): CardDef {
  return {
    id,
    set,
    name,
    types: ['creature'],
    subtypes: [],
    colors: ['G'],
    rarity,
    cost: { generic: 1, pips: { G: 1 } },
    attack: 1,
    defense: 1,
  };
}

describe('collection sort choices', () => {
  it('keeps card rarity high-to-low as the default', () => {
    const save = freshSave(0);
    const cards = [card('c', 'Common', 'c'), card('ur', 'Ultra', 'ur'), card('r', 'Rare', 'r')];
    expect(sortCollectionCards(cards, DEFAULT_COLLECTION_SORT, save).map((entry) => entry.id)).toEqual([
      'ur',
      'r',
      'c',
    ]);
  });

  it('sorts variant rarity by the best owned finish and treats unowned cards as plain', () => {
    const save = freshSave(0);
    save.collection = { rare: 1 };
    save.collectionVariants = {
      rare: { [variantKey({ frame: 'rainbow', holo: 'void', fullArt: true })]: 1 },
    };
    const cards = [card('plain', 'Plain', 'c'), card('rare', 'Rare finish', 'c')];
    expect(sortCollectionCards(cards, { key: 'variant-rarity', reversed: false }, save).map((entry) => entry.id)).toEqual([
      'rare',
      'plain',
    ]);
    expect(sortCollectionCards(cards, { key: 'variant-rarity', reversed: true }, save).map((entry) => entry.id)).toEqual([
      'plain',
      'rare',
    ]);
  });

  it('supports both name directions with deterministic ties', () => {
    const save = freshSave(0);
    const cards = [card('z', 'Twin', 'c'), card('a', 'Twin', 'c'), card('m', 'Alpha', 'c')];
    expect(sortCollectionCards(cards, { key: 'name', reversed: false }, save).map((entry) => entry.id)).toEqual(['m', 'a', 'z']);
    expect(sortCollectionCards(cards, { key: 'name', reversed: true }, save).map((entry) => entry.id)).toEqual(['z', 'a', 'm']);
  });

  it('groups by set in either release direction, then card rarity, then name', () => {
    const save = freshSave(0);
    const cards = [
      card('base-c', 'Alpha', 'c'),
      card('fd-c', 'Beta', 'c', 'first-dawn'),
      card('rag-ur', 'Gamma', 'ur', 'ragnarok'),
      card('fd-ur', 'Zeta', 'ur', 'first-dawn'),
      card('fd-c2', 'Alpha', 'c', 'first-dawn'),
      card('base-ur', 'Delta', 'ur', 'base'),
    ];
    expect(sortCollectionCards(cards, { key: 'set', reversed: false }, save).map((entry) => entry.id)).toEqual([
      'fd-ur',
      'fd-c2',
      'fd-c',
      'rag-ur',
      'base-ur',
      'base-c',
    ]);
    expect(sortCollectionCards(cards, { key: 'set', reversed: true }, save).map((entry) => entry.id)).toEqual([
      'base-ur',
      'base-c',
      'rag-ur',
      'fd-ur',
      'fd-c2',
      'fd-c',
    ]);
  });

  it('sorts by mana cost in either direction, lands (no cost) at the cheap end, each cost in name order', () => {
    const save = freshSave(0);
    const costed = (id: string, name: string, generic: number): CardDef => ({ ...card(id, name, 'c'), cost: { generic, pips: { G: 1 } } });
    const land: CardDef = { ...card('land', 'Grove', 'r'), types: ['land'], cost: undefined };
    const cards = [costed('five', 'Zed', 4), costed('two-b', 'Beta', 1), land, costed('two-a', 'Alpha', 1)];
    expect(sortCollectionCards(cards, { key: 'mana', reversed: false }, save).map((entry) => entry.id)).toEqual([
      'land', 'two-a', 'two-b', 'five',
    ]);
    expect(sortCollectionCards(cards, { key: 'mana', reversed: true }, save).map((entry) => entry.id)).toEqual([
      'five', 'two-a', 'two-b', 'land',
    ]);
  });

  it('keeps every player-facing choice free of em-dashes', () => {
    const labels = [...COLLECTION_SORT_OPTIONS.map((option) => option.label), ...SORT_DIRECTION_LABELS];
    expect(labels.every((label) => !label.includes('—'))).toBe(true);
  });
});
