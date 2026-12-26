import { attachPermanent, isWornRig, releaseRigsFrom, type Emit } from './battlefield';
import { canPay } from './mana';
import type { CardDb, GameState, Permanent, PlayerId } from './types';
import { def, isType, wornRigId, printedCardId } from './types';

/**
 * Rigs (2.2, The Brass Court; the owner's ruling of 2026-12-26). A rig is an
 * artifact creature with "Rig {cost}": in your own Morning or Afternoon, with
 * an empty stack, pay the cost to attach it to another creature you control.
 *
 * - While it is worn it is an artifact and not a creature: its permanent
 *   carries the worn id (`wornRigId`), whose card is the rig bonus as an
 *   attached static (`def`). It can't attack, block or be dealt damage, and it
 *   still counts as an artifact.
 * - When the creature wearing it leaves the battlefield, or is itself put on
 *   another creature, the rig stays as a creature again with the Marks, damage
 *   and tapped state it had. It never left, so nothing "arrives".
 * - Attaching is not an attack or a tap, so a rig can go on the turn it is
 *   cast and while tapped. Paying again moves it to another creature.
 * - A worn rig keeps its creature space (`creatureSpaces`), so a rig that
 *   comes off always has room to stand.
 */

/** The creature spaces `player` has filled: their creatures, and their rigs being worn. */
export function creatureSpaces(battlefield: readonly Permanent[], db: CardDb, player: PlayerId): number {
  let count = 0;
  for (const perm of battlefield) {
    if (perm.controller === player && (isWornRig(perm) || isType(def(db, perm.cardId), 'creature'))) count++;
  }
  return count;
}

/** Why `player` can't put `rig` on `host` right now, or null when they can. */
export function rigBlockers(
  state: GameState, db: CardDb, player: PlayerId, rig: Permanent | undefined, host: Permanent | undefined,
): string | null {
  const a = state.awaiting;
  if (a.kind !== 'main' || a.player !== player || state.activePlayer !== player) return 'Rig needs your Morning or Afternoon';
  if (state.stack.length > 0) return 'Rig needs an empty stack';
  if (!rig || rig.controller !== player) return 'that rig is not under your control';
  const d = def(db, rig.cardId);
  if (!d.rig) return 'permanent has no Rig ability';
  if (!host || host.controller !== player || host.iid === rig.iid || !isType(def(db, host.cardId), 'creature')) {
    return 'a rig goes on another creature you control';
  }
  if (rig.attachedTo === host.iid) return 'that creature is already wearing this rig';
  return canPay(state, db, player, d.rig.cost) ? null : 'cannot pay cost';
}

/** Put a rig on a creature. Whatever the rig itself was wearing comes off first. */
export function attachRig(state: GameState, rig: Permanent, host: Permanent, emit: Emit): void {
  releaseRigsFrom(state, rig, emit);
  attachPermanent(state, rig, host);
  rig.cardId = wornRigId(rig.cardId);
  emit({ e: 'rigAttached', rigIid: rig.iid, hostIid: host.iid, cardId: printedCardId(rig.cardId), controller: rig.controller });
}
