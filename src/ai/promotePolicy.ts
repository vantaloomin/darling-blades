import type { Action } from '../engine/actions';
import { isSummoningSick } from '../engine/statics';
import type { CardDb } from '../engine/types';
import { def, manaValue } from '../engine/types';
import type { PlayerView } from '../engine/view';
import { cardValue } from './value';

type PromoteCast = Extract<Action, { type: 'castSpell' }> & { promoteFrom: number };

/** Attacking this turn, for a creature Promoted onto one that is ready: a share of its Attack. */
const READY_SHARE = 0.35;

/**
 * The second card a Promote uses up, against playing the two side by side.
 * Tuned on Medium (scripts/promote-lab, 2,280 games each, win rate against the
 * same deck without Promote): 0 read -0.8 points, 3 read +1.2, 6 read +1.6
 * and 9 read +0.3. At 0 it covered a body whenever it could and ran short.
 */
const CARD_SPENT = 4.5;
/** The part of that a Promote which draws a card gives back. */
const CARD_DRAWN = 4;

export function isPromoteCast(action: Action): action is PromoteCast {
  return action.type === 'castSpell' && action.promoteFrom !== undefined;
}

/** The card a Promote spends beyond the one it plays, less the draw a variant gives back. 0 for any other action. */
export function promoteCardCost(view: PlayerView, db: CardDb, action: Action): number {
  if (!isPromoteCast(action)) return 0;
  return CARD_SPENT - (def(db, view.you.hand[action.handIndex]).promote?.draw ? CARD_DRAWN : 0);
}

/**
 * What Promoting adds to the plain value of the card cast: the mana it saves
 * and the attack it keeps, less the body it is built on and the card spent. The Marks and
 * attachments stay, so only the printed body is lost, and a Downfall body
 * costs less to cover because it never dies.
 */
export function promoteAdjust(view: PlayerView, db: CardDb, action: Action): number {
  if (!isPromoteCast(action)) return 0;
  const d = def(db, view.you.hand[action.handIndex]);
  const base = view.battlefield.find((perm) => perm.iid === action.promoteFrom);
  if (!base || !d.promote) return 0;
  const saved = Math.max(0, manaValue(d.cost) - manaValue(d.promote.cost));
  const ready = view.step === 'main1' && !base.tapped && !isSummoningSick(view, db, base);
  return saved - cardValue(db, base.cardId) - promoteCardCost(view, db, action) + (ready ? (d.attack ?? 0) * READY_SHARE : 0);
}

/** One base per card: the one it gives up least by covering, and only when that is worth a card. */
export function applyPromotePolicy(view: PlayerView, db: CardDb, legal: Action[]): Action[] {
  if (!legal.some(isPromoteCast)) return legal;
  const best = new Map<number, { action: PromoteCast; value: number }>();
  for (const action of legal) {
    if (!isPromoteCast(action)) continue;
    const value = cardValue(db, view.you.hand[action.handIndex], view, action) + promoteAdjust(view, db, action);
    const kept = best.get(action.handIndex);
    if (value > 0 && (!kept || value > kept.value)) best.set(action.handIndex, { action, value });
  }
  return legal.filter((action) => !isPromoteCast(action) || best.get(action.handIndex)?.action === action);
}
