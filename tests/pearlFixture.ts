import { PEARLS } from '../src/data/cards/pearls';
import type { AbilityDef, CardDb, CardDef, PearlKind, Permanent, PlayerId } from '../src/engine/types';
import { card, dbOf } from './drownedDeepFixture';

/** The set's cards are not in the catalog yet, so these stand in for them. */
const tide: AbilityDef = { when: 'combatDamageToPlayer', ops: [{ op: 'createToken', token: 'tok-tide-pearl', count: 1 }] };
export const pearlDb: CardDb = dbOf(
  ...(PEARLS as readonly CardDef[]),
  card('body', { attack: 1, defense: 1 }),
  card('relic', { types: ['artifact'], attack: undefined, defense: undefined }),
  card('one-use-box', { types: ['artifact'], attack: undefined, defense: undefined, activated: {
    cost: { tap: true, mana: { generic: 2, pips: {} } },
    ops: [{ op: 'draw', n: 2 }, { op: 'damage', n: 3, to: 'controller' }, { op: 'severSelf' }],
  } }),
  card('raider', { attack: 2, defense: 2, abilities: [tide] }),
  card('plain-raider', { attack: 2, defense: 2 }),
  card('hoarder', { attack: 2, defense: 2, abilities: [
    { when: 'static', condition: 'hoard', static: { scope: 'self', p: 3, t: 3, grantKeywords: ['skyborne'] } },
  ] }),
  card('hoard-dawn', { attack: 2, defense: 2, abilities: [
    { when: 'dawn', condition: 'hoard', ops: [{ op: 'gainLife', n: 2 }] },
  ] }),
  card('festival', { attack: 3, defense: 3, abilities: [
    { when: 'static', condition: { kind: 'controlsPearl', pearl: 'Tide' }, static: { scope: 'self', grantKeywords: ['skyborne'] } },
    { when: 'static', condition: { kind: 'controlsPearl', pearl: 'Ember' }, static: { scope: 'self', p: 2 } },
  ] }),
  card('life-watcher', { attack: 1, defense: 1, abilities: [
    { when: 'youGainLife', ops: [{ op: 'addCounters', n: 1, to: 'self' }] },
  ] }),
);

export const pearlId = (kind: PearlKind): string => `tok-${kind.toLowerCase()}-pearl`;
export const pearl = (iid: number, kind: PearlKind, controller: PlayerId = 0): Partial<Permanent> =>
  ({ iid, cardId: pearlId(kind), controller, isToken: true });
