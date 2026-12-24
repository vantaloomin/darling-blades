import type { AbilityDef, CardDef, EffectOp } from '../../engine/types';
import { cost } from '../cardTypes';

/**
 * The five Pearls of Pearls and Plunder (2.1; the owner's rulings of
 * 2026-12-24): one-use artifact tokens, at most one of each kind per player
 * (`src/engine/pearls.ts`).
 *
 * Only the set's own cards make one, so no live deck can before
 * `FEATURES.pearlsAndPlunderLive`.
 */
export const PEARLS = [
  {
    id: 'tok-tide-pearl',
    name: 'Tide Pearl',
    types: ['artifact'],
    subtypes: ['Tide', 'Pearl'],
    cost: cost(0),
    colors: ['U'],
    activated: { cost: { tap: true, mana: cost(2) }, ops: [{ op: 'draw', n: 1 }, { op: 'severSelf' }] },
    token: true,
    rarity: 'c',
  },
  {
    id: 'tok-ember-pearl',
    name: 'Ember Pearl',
    types: ['artifact'],
    subtypes: ['Ember', 'Pearl'],
    cost: cost(0),
    colors: ['R'],
    activated: {
      cost: { tap: true, mana: cost(2) },
      targets: [{ what: 'creature' }],
      ops: [{ op: 'damage', n: 2, to: 'target' }, { op: 'severSelf' }],
    },
    token: true,
    rarity: 'c',
  },
  {
    id: 'tok-jade-pearl',
    name: 'Jade Pearl',
    types: ['artifact'],
    subtypes: ['Jade', 'Pearl'],
    cost: cost(0),
    colors: ['G'],
    activated: {
      cost: { tap: true, mana: cost(2) },
      targets: [{ what: 'yourCreature' }],
      ops: [{ op: 'addCounters', n: 2, to: 'target' }, { op: 'severSelf' }],
    },
    token: true,
    rarity: 'c',
  },
  {
    id: 'tok-mist-pearl',
    name: 'Mist Pearl',
    types: ['artifact'],
    subtypes: ['Mist', 'Pearl'],
    cost: cost(0),
    colors: ['W'],
    activated: {
      cost: { tap: true, mana: cost(2) },
      targets: [{ what: 'opponentCreature' }],
      ops: [{ op: 'tap', to: 'target' }, { op: 'severSelf' }],
    },
    token: true,
    rarity: 'c',
  },
  {
    id: 'tok-night-pearl',
    name: 'Night Pearl',
    types: ['artifact'],
    subtypes: ['Night', 'Pearl'],
    cost: cost(0),
    colors: ['B'],
    activated: { cost: { tap: true, mana: cost(2) }, ops: [{ op: 'loseLife', n: 3, who: 'opponent' }, { op: 'severSelf' }] },
    token: true,
    rarity: 'c',
  },
] as const satisfies readonly CardDef[];

const PEARL_BY_ID: ReadonlyMap<string, CardDef> = new Map(PEARLS.map((pearl) => [pearl.id, pearl]));

/** The Pearl this op makes, or undefined when it makes something else. */
export function pearlMadeBy(op: EffectOp): CardDef | undefined {
  return op.op === 'createToken' ? PEARL_BY_ID.get(op.token) : undefined;
}

/** Plunder: a combat-damage trigger that does nothing but make Pearls. */
export function isPlunder(ability: AbilityDef): boolean {
  return ability.when === 'combatDamageToPlayer' && (ability.ops?.length ?? 0) > 0 &&
    ability.ops!.every((op) => pearlMadeBy(op) !== undefined);
}
