import type { CardDb, CardDef, Permanent, PlayerId } from '../src/engine/types';
import { wornRigId } from '../src/engine/types';
import { PEARLS } from '../src/data/cards/pearls';
import { card, dbOf } from './drownedDeepFixture';

/** The set's cards are not in the catalog yet, so these stand in for them. */
const machine = (id: string, extra: Partial<CardDef> = {}): CardDef =>
  card(id, { types: ['artifact', 'creature'], subtypes: ['Construct'], attack: 2, defense: 2, ...extra });
const mana = (generic: number) => ({ generic, pips: {} });

export const brassDb: CardDb = dbOf(
  ...(PEARLS as readonly CardDef[]),
  card('body', { attack: 2, defense: 2 }),
  card('big-body', { attack: 5, defense: 5 }),
  machine('machine'),
  card('gadget', { types: ['artifact'], subtypes: [], attack: undefined, defense: undefined }),
  // Full Steam
  card('drummer', { attack: 2, defense: 1, abilities: [
    { when: 'static', condition: 'fullSteam', static: { scope: 'self', p: 1, t: 1 } },
  ] }),
  card('steam-dawn', { attack: 1, defense: 4, abilities: [{ when: 'dawn', condition: 'fullSteam', ops: [{ op: 'gainLife', n: 2 }] }] }),
  card('steam-report', { types: ['ritual'], attack: undefined, defense: undefined, abilities: [
    { when: 'spell', ops: [{ op: 'draw', n: 1 }] },
    { when: 'spell', condition: 'fullSteam', ops: [{ op: 'draw', n: 1 }] },
  ] }),
  // Salvage
  machine('salvage-1', { attack: 1, defense: 1, salvage: 1 }),
  machine('salvage-2', { attack: 2, defense: 2, salvage: 2 }),
  machine('mark-watcher', { attack: 1, defense: 3, abilities: [{ when: 'gainsMark', ops: [{ op: 'gainLife', n: 1 }] }] }),
  // Rigs
  machine('harness', { rig: { cost: mana(2), linked: { p: 2, t: 2 } } }),
  machine('wings', { attack: 2, defense: 1, keywords: ['skyborne'], rig: { cost: mana(1), linked: { p: 1, t: 1, grantKeywords: ['skyborne'] } } }),
  machine('boots', { attack: 3, defense: 2, keywords: ['warcry'], rig: { cost: mana(1), linked: { p: 2 } } }),
  card('aura', { types: ['enchantment'], subtypes: ['Aura'], attack: undefined, defense: undefined, abilities: [
    { when: 'spell', ops: [], targets: [{ what: 'creature' }] },
    { when: 'static', static: { scope: 'attached', p: 1, t: 1 } },
  ] }),
  card('smash', { types: ['charm'], attack: undefined, defense: undefined, abilities: [
    { when: 'spell', ops: [{ op: 'destroy', to: 'target' }], targets: [{ what: 'artifact' }] },
  ] }),
  card('burn', { types: ['charm'], attack: undefined, defense: undefined, abilities: [
    { when: 'spell', ops: [{ op: 'damage', n: 3, to: 'target' }], targets: [{ what: 'creature' }] },
  ] }),
  card('unsummon', { types: ['charm'], attack: undefined, defense: undefined, abilities: [
    { when: 'spell', ops: [{ op: 'recall', to: 'target' }], targets: [{ what: 'yourPermanent' }] },
  ] }),
  card('sweep', { types: ['ritual'], attack: undefined, defense: undefined, abilities: [
    { when: 'spell', ops: [{ op: 'massDestroy', filter: 'allCreatures' }] },
  ] }),
  card('banish', { types: ['charm'], attack: undefined, defense: undefined, abilities: [
    { when: 'spell', ops: [{ op: 'sever', to: 'target' }], targets: [{ what: 'creature' }] },
  ] }),
);

export const at = (iid: number, cardId: string, extra: Partial<Permanent> = {}, controller: PlayerId = 0): Partial<Permanent> =>
  ({ iid, cardId, controller, ...extra });
export const lands = (n: number, from = 50, controller: PlayerId = 0): Partial<Permanent>[] =>
  Array.from({ length: n }, (_, i) => at(from + i, 'forest', {}, controller));
/** `rig` as worn by `host`: pass both, since the host lists what it carries. */
export const worn = (host: Partial<Permanent>, rig: Partial<Permanent>): Partial<Permanent>[] => [
  { ...host, attachments: [...(host.attachments ?? []), rig.iid!] },
  { ...rig, cardId: wornRigId(rig.cardId!), attachedTo: host.iid },
];
