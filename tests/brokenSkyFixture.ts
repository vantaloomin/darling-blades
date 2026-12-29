import type { CardDb, CardDef } from '../src/engine/types';
import { TEST_DB } from './helpers';

/** Promote and Downfall (2.3, The Broken Sky) on stand-in cards: the set's own come later. */
const creature = (id: string, extra: Partial<CardDef> = {}): CardDef => ({
  id, name: id, types: ['creature'], subtypes: ['Soldier'], colors: ['G'], rarity: 'c',
  cost: { generic: 1, pips: { G: 1 } }, attack: 2, defense: 2, ...extra,
});
const charm = (id: string, abilities: CardDef['abilities']): CardDef => ({
  id, name: id, types: ['charm'], subtypes: [], colors: ['G'], rarity: 'c', cost: { generic: 0, pips: {} }, abilities,
});

export const brokenSkyDb: CardDb = {
  ...TEST_DB,
  recruit: creature('recruit'),
  beast: creature('beast', { subtypes: ['Beast'] }),
  recruit_token: creature('recruit_token', { token: true }),
  captain: creature('captain', {
    cost: { generic: 4, pips: { G: 1 } }, attack: 5, defense: 5,
    promote: { cost: { generic: 1, pips: { G: 1 } }, subtype: 'Soldier' },
  }),
  marshal: creature('marshal', {
    cost: { generic: 5, pips: { G: 1 } }, attack: 6, defense: 6,
    promote: { cost: { generic: 0, pips: { G: 1 } }, subtype: 'Soldier' },
  }),
  /** Both rules on one card, with a keyword and an arrival line, for the card text and the Forge. */
  rider: creature('rider', {
    cost: { generic: 2, pips: { G: 1 } }, attack: 3, defense: 3, keywords: ['skyborne'], downfall: 2,
    promote: { cost: { generic: 0, pips: { G: 1 } }, subtype: 'Soldier' },
    abilities: [{ when: 'arrives', ops: [{ op: 'gainLife', n: 1 }] }],
  }),
  doomed: creature('doomed', { attack: 4, defense: 3, downfall: 3 }),
  herald: creature('herald', { abilities: [{ when: 'entersGraveyard', ops: [{ op: 'gainLife', n: 1 }] }] }),
  unsummon: charm('unsummon', [{ when: 'spell', targets: [{ what: 'creature' }], ops: [{ op: 'recall', to: 'target' }] }]),
  bolt: charm('bolt', [{ when: 'spell', targets: [{ what: 'creature' }], ops: [{ op: 'destroy', to: 'target' }] }]),
  exile: charm('exile', [{ when: 'spell', targets: [{ what: 'creature' }], ops: [{ op: 'sever', to: 'target' }] }]),
  wreath: {
    id: 'wreath', name: 'wreath', types: ['enchantment'], subtypes: ['Aura'], colors: ['G'], rarity: 'c',
    cost: { generic: 0, pips: {} }, abilities: [{ when: 'static', static: { scope: 'attached', p: 1, t: 1 } }],
  },
};
