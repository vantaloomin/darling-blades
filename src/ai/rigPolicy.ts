import type { Action } from '../engine/actions';
import { isWornRig } from '../engine/battlefield';
import type { CardDb, Permanent, PlayerId } from '../engine/types';
import { def, isType, manaValue, opponentOf, printedCardId, wornRigId } from '../engine/types';
import type { PlayerView } from '../engine/view';
import { attackForecast, type PrecombatContext } from './activatedPolicy';
import { permValue } from './value';

export type RigAction = Extract<Action, { type: 'attachRig' }>;
export interface ScoredRig { action: RigAction; value: number; lethal: boolean }

/** A move has to repay its mana too: the rig already gives its bonus where it is. */
const MOVE_MANA_RATE = 0.65;
/** How much of this turn's better attack, and of the opponent's better one next turn, counts. */
const ATTACK_WEIGHT = 0.5;
const DEFENCE_WEIGHT = 0.5;
/** The least an attach must be worth. */
const RIG_MARGIN = 0;

/** The board once `iid` is on `hostIid`: the engine's `attachRig`, on copies. */
export function withRig(battlefield: readonly Permanent[], iid: number, hostIid: number): Permanent[] {
  return battlefield.map((perm) => {
    if (perm.iid === iid) {
      return { ...perm, cardId: wornRigId(perm.cardId), attachedTo: hostIid, attachments: [] };
    }
    if (perm.iid === hostIid) return { ...perm, attachments: [...perm.attachments, iid] };
    if (perm.attachedTo === iid && isWornRig(perm)) {
      return { ...perm, attachedTo: undefined, cardId: printedCardId(perm.cardId) };
    }
    return perm.attachments.includes(iid) ? { ...perm, attachments: perm.attachments.filter((other) => other !== iid) } : perm;
  });
}

const creaturesWorth = (battlefield: readonly Permanent[], db: CardDb, me: PlayerId): number =>
  battlefield.reduce((sum, perm) => sum + (perm.controller === me && !isType(def(db, perm.cardId), 'land')
    ? permValue(battlefield, db, perm.iid) : 0), 0);

/** The opponent's next attack against this board, by the same planner. */
function theirAttack(view: PlayerView, db: CardDb, battlefield: readonly Permanent[], context: PrecombatContext): number {
  const rested = battlefield.map((perm) => ({ ...perm, tapped: false, enteredThisTurn: false, untilEotMods: [], damage: 0 }));
  return attackForecast(rested, db, opponentOf(view.myId), view.you.life, view.opp.life, { ...context, trickBuff: 0 }).score;
}

/**
 * Every rig worth putting on, best first. A rig trades a body for a bonus, so
 * an attach is priced on both boards: what the player's permanents are worth,
 * this turn's attack (before combat only) and the opponent's attack that
 * follows. `lethal` marks one that makes this turn's attack kill.
 */
export function scoredRigs(
  view: PlayerView, db: CardDb, legal: readonly Action[], context: PrecombatContext,
): ScoredRig[] {
  const actions = legal.filter((action): action is RigAction => action.type === 'attachRig');
  if (actions.length === 0) return [];
  const me = view.myId;
  const morning = view.step === 'main1' && view.combat === null;
  const board = view.battlefield as Permanent[];
  const worth = creaturesWorth(board, db, me);
  const attack = morning ? attackForecast(board, db, me, view.opp.life, view.you.life, context) : undefined;
  const threat = theirAttack(view, db, board, context);
  return actions.map((action) => {
    const after = withRig(board, action.iid, action.hostIid);
    const rig = board.find((perm) => perm.iid === action.iid)!;
    let value = creaturesWorth(after, db, me) - worth;
    let lethal = false;
    if (attack) {
      const next = attackForecast(after, db, me, view.opp.life, view.you.life, context);
      lethal = next.lethal && !attack.lethal;
      value += ATTACK_WEIGHT * (next.score - attack.score);
    }
    value -= DEFENCE_WEIGHT * (theirAttack(view, db, after, context) - threat);
    if (isWornRig(rig)) value -= MOVE_MANA_RATE * manaValue(def(db, rig.cardId).rig!.cost);
    return { action, value, lethal };
  }).filter(({ value, lethal }) => lethal || value > RIG_MARGIN)
    .sort((a, b) => Number(b.lethal) - Number(a.lethal) || b.value - a.value);
}
