import { RULES } from '../config/rules';
import { isPearl } from './pearls';
import type { CardDb, Permanent, PlayerId } from './types';
import { def, isType } from './types';

/**
 * Full Steam (2.2, The Brass Court; the owner's ruling of 2026-12-26): the
 * `fullSteam` condition holds while its controller controls
 * `RULES.fullSteamArtifacts` or more artifacts. The source counts itself when
 * it is one, a worn rig counts (it is still an artifact), and Pearls do not.
 */
export function fullSteamCount(battlefield: readonly Permanent[], db: CardDb, player: PlayerId): number {
  let count = 0;
  for (const perm of battlefield) {
    if (perm.controller !== player) continue;
    const d = def(db, perm.cardId);
    if (isType(d, 'artifact') && !isPearl(d)) count++;
  }
  return count;
}

export function isFullSteam(battlefield: readonly Permanent[], db: CardDb, player: PlayerId): boolean {
  return fullSteamCount(battlefield, db, player) >= RULES.fullSteamArtifacts;
}
