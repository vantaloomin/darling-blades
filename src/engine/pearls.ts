import type { CardDb, CardDef, PearlKind, Permanent, PlayerId } from './types';
import { def, isType } from './types';

/**
 * Pearls (2.1, Pearls and Plunder; the owner's rulings of 2026-12-24): artifact
 * tokens of five kinds, each a one-use Duty that severs itself.
 *
 * - One of each kind: a player never controls two Pearls of the same kind. One
 *   that would be a duplicate does not enter; its maker sells it and gains
 *   `RULES.pearlSaleLife` life (`createToken` in the effect interpreter).
 * - Their own limit: five kinds is the most a player can hold, so Pearls count
 *   toward neither the creature cap nor `RULES.maxNoncreaturePermanents`.
 * - Plunder is a `combatDamageToPlayer` trigger that creates a Pearl, and Hoard
 *   is the `hoard` condition: you control a Pearl of any kind. One is enough,
 *   and nothing counts them.
 */
export const PEARL_KINDS: readonly PearlKind[] = ['Tide', 'Ember', 'Jade', 'Mist', 'Night'];

export function isPearl(d: CardDef): boolean {
  return d.token === true && isType(d, 'artifact') && d.subtypes.includes('Pearl');
}

export function pearlKindOf(d: CardDef): PearlKind | undefined {
  return PEARL_KINDS.find((kind) => d.subtypes.includes(kind));
}

/** Does `player` control a Pearl: of `kind`, or of any kind when none is named? */
export function controlsPearl(
  battlefield: readonly Permanent[], db: CardDb, player: PlayerId, kind?: PearlKind,
): boolean {
  return battlefield.some((perm) => {
    if (perm.controller !== player) return false;
    const d = def(db, perm.cardId);
    return isPearl(d) && (kind === undefined || pearlKindOf(d) === kind);
  });
}
