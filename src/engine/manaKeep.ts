import { DARLING_PAYDOWN_COST } from '../config/rules';
import type { Action } from './actions';
import {
  castCost, darlingCastCost, liveWhispers, manaActivationsOf, repeatedManaCost, retellable,
} from './actions';
import { canActivate } from './combat/legality';
import { manaSources, solveManaFrom, type ManaSource } from './mana';
import type { CardDb, GameState, ManaCost, PlayerId } from './types';
import { activatedAbilitiesOf, def, isType, manaValue } from './types';

/**
 * Hand-aware auto-tap for the human seat (owner ruling 2026-12-01: no manual
 * tapping, the automatic payment keeps cards castable instead).
 *
 * `solveMana` never reads the hand, and pays generic with the most plentiful
 * colour, which is the colour a hand is usually built around. This module
 * picks, among the payments that are legal for an action, the one that leaves
 * the most still usable before the player's next untap, and returns it as an
 * explicit `manaPlan`. `solveMana` itself is unchanged: the AI, the balance
 * gates and recorded replays keep the default payment.
 *
 * What is protected, in the owner's priority order: cards in hand, the
 * Darling, Duties (and repeatable mana abilities), graveyard casts. Within a
 * group: Charms first, then the most cards, then the most expensive.
 */

/** Hand, Darling, Duties, graveyard: the owner's order. */
export type KeepTier = 0 | 1 | 2 | 3;
const TIERS: readonly KeepTier[] = [0, 1, 2, 3];

export interface HeldCost {
  tier: KeepTier;
  /** Usable at Charm speed, so it is what a player holds for the foe's turn. */
  charm: boolean;
  cost: ManaCost;
}

export type ManaSpendingAction = Extract<Action, { manaPlan?: number[] }>;

const SPENDING_TYPES: ReadonlySet<Action['type']> = new Set([
  'castSpell', 'castDarling', 'activate', 'activateMana', 'linkHaunt', 'attachRig', 'preserveCard', 'payDownDarlingTax', 'skim',
]);

export function spendsMana(action: Action): action is ManaSpendingAction {
  return SPENDING_TYPES.has(action.type);
}

/** The mana an action pays, exactly as `Game` prices it; undefined when it pays none. */
export function actionManaPayment(
  state: GameState, db: CardDb, player: PlayerId, action: ManaSpendingAction,
): { cost: ManaCost; extraGeneric: number } | undefined {
  const me = state.players[player];
  const priced = (cost: ManaCost | undefined, extraGeneric = 0) => cost && { cost, extraGeneric };
  switch (action.type) {
    case 'castSpell': {
      const fromGrave = action.retell === true || action.whispers === true;
      const card = fromGrave ? me.graveyard[action.graveIndex ?? action.handIndex] : me.hand[action.handIndex];
      if (card === undefined) return undefined;
      return priced(castCost(def(db, card), action.empowered === true, action.retell === true, action.hauntlinked === true, {
        whispers: action.whispers, tithe: action.tithe, promoteFrom: action.promoteFrom, sacrifices: action.sacrifices, state, db,
      }), action.x ?? 0);
    }
    case 'castDarling': {
      const card = me.darlingZone;
      if (card === undefined || card === null) return undefined;
      return priced(darlingCastCost(def(db, card), me.darlingTax ?? 0,
        action.tithe ? { tithe: true, sacrifices: action.sacrifices, state, db } : undefined), action.x ?? 0);
    }
    case 'activate': {
      const perm = state.battlefield.find((p) => p.iid === action.iid);
      return priced(perm && activatedAbilitiesOf(def(db, perm.cardId))[action.abilityIndex ?? 0]?.cost.mana);
    }
    case 'activateMana': {
      const perm = state.battlefield.find((p) => p.iid === action.iid);
      const ability = perm && manaActivationsOf(def(db, perm.cardId))[action.abilityIndex];
      return priced(ability && repeatedManaCost(ability.cost, action.times));
    }
    case 'linkHaunt': {
      const perm = state.battlefield.find((p) => p.iid === action.iid);
      return priced(perm && def(db, perm.cardId).hauntlink?.cost);
    }
    case 'attachRig': {
      const perm = state.battlefield.find((p) => p.iid === action.iid);
      return priced(perm && def(db, perm.cardId).rig?.cost);
    }
    case 'preserveCard': {
      const card = me.graveyard[action.graveIndex];
      return priced(card === undefined ? undefined : def(db, card).preserve?.cost);
    }
    case 'payDownDarlingTax':
      return priced({ generic: DARLING_PAYDOWN_COST, pips: {} });
    case 'skim': {
      const card = me.hand[action.handIndex];
      return priced(card === undefined ? undefined : def(db, card).skim?.cost);
    }
  }
}

/**
 * Everything else `player` could still pay for before their next untap, were
 * `action` not in the way. Timing only: targets and board caps can change
 * before the mana is wanted (a counter has no target until the foe casts), so
 * they are not asked about here.
 */
export function heldCosts(state: GameState, db: CardDb, player: PlayerId, action: ManaSpendingAction): HeldCost[] {
  const me = state.players[player];
  // Ritual-speed things are still ahead only in the player's own turn, up to
  // their Afternoon. After that, and on the foe's turn, only Charm speed is.
  const mainAhead = state.activePlayer === player && state.step !== 'end' && state.step !== 'cleanup';
  const out: HeldCost[] = [];
  const offer = (tier: KeepTier, charm: boolean, cost: ManaCost | undefined): void => {
    if (cost && (charm || mainAhead)) out.push({ tier, charm, cost });
  };

  const fromGrave = action.type === 'castSpell' && (action.retell === true || action.whispers === true);
  const spentHand = action.type === 'skim' || (action.type === 'castSpell' && !fromGrave) ? action.handIndex : -1;
  me.hand.forEach((card, index) => {
    if (index === spentHand) return;
    const d = def(db, card);
    if (isType(d, 'land') || !d.cost) return;
    offer(0, isType(d, 'charm'), { generic: d.cost.generic + (d.x?.min ?? 0), pips: d.cost.pips });
  });

  if (action.type !== 'castDarling' && me.darlingZone !== undefined && me.darlingZone !== null) {
    offer(1, false, darlingCastCost(def(db, me.darlingZone), me.darlingTax ?? 0));
  }

  for (const perm of state.battlefield) {
    if (perm.controller !== player) continue;
    const d = def(db, perm.cardId);
    activatedAbilitiesOf(d).forEach((ability, index) => {
      if (!ability.cost.mana || manaValue(ability.cost.mana) === 0) return;
      // A Duty that taps is spent by its own activation.
      if (action.type === 'activate' && action.iid === perm.iid && 'tap' in ability.cost) return;
      if (canActivate(state, db, perm, player, index)) offer(2, false, ability.cost.mana);
    });
    for (const ability of manaActivationsOf(d)) offer(2, true, ability.cost);
    // A rig still standing can be put on later this turn.
    if (d.rig && isType(d, 'creature') && !(action.type === 'attachRig' && action.iid === perm.iid)) offer(2, false, d.rig.cost);
  }

  const spentGrave = fromGrave ? action.graveIndex ?? action.handIndex
    : action.type === 'preserveCard' ? action.graveIndex : -1;
  me.graveyard.forEach((card, index) => {
    if (index === spentGrave) return;
    const d = def(db, card);
    const charm = isType(d, 'charm');
    if (retellable(d)) offer(3, charm, d.retell?.cost);
    if (d.whispers && liveWhispers(state, player, index, d)) offer(3, charm, d.whispers.cost);
    if (d.preserve) offer(3, false, d.preserve.cost);
  });
  return out;
}

/** Candidate payments tried before settling for the best found; boards are far smaller. */
const MAX_CANDIDATES = 2000;

/**
 * The payment for `cost` that keeps the most of `held` payable, or undefined
 * when the default `solveMana` payment is already as good as any (so callers
 * leave the action without a plan and nothing changes).
 *
 * `spent` are permanents the action removes or taps besides its mana (Tithe
 * and Rite fodder, a tapping Duty's own source): they cannot pay for anything
 * held afterwards.
 */
export function planKeeping(
  sources: readonly ManaSource[],
  cost: ManaCost,
  extraGeneric: number,
  held: readonly HeldCost[],
  spent: readonly number[] = [],
): number[] | undefined {
  const need = manaValue(cost) + extraGeneric;
  const ordinary = solveManaFrom(sources, cost, extraGeneric);
  if (ordinary === null || need === 0 || need >= sources.length) return undefined;

  const remaining = (plan: readonly number[]): ManaSource[] =>
    sources.filter((s) => !plan.includes(s.iid) && !spent.includes(s.iid));
  // Only what could be paid alongside this action can be kept at all.
  const afterNothing = sources.filter((s) => !spent.includes(s.iid));
  const wanted = held
    .filter((h) => afterNothing.length - need >= manaValue(h.cost) && solveManaFrom(afterNothing, h.cost) !== null)
    .sort((a, b) => a.tier - b.tier || Number(b.charm) - Number(a.charm) || manaValue(a.cost) - manaValue(b.cost));
  if (wanted.length === 0) return undefined;

  const isLand = new Map(sources.map((s) => [s.iid, s.isLand]));
  /** Higher is better, compared left to right. */
  const score = (plan: readonly number[]): number[] => {
    const left = remaining(plan);
    const kept = wanted.filter((h) => solveManaFrom(left, h.cost) !== null);
    const out: number[] = [];
    for (const tier of TIERS) {
      const group = kept.filter((h) => h.tier === tier);
      out.push(group.filter((h) => h.charm).length, group.length, group.reduce((sum, h) => sum + manaValue(h.cost), 0));
    }
    // Then how many of them fit together, taken in the same priority order.
    let together = 0;
    let pool = left;
    for (const h of kept) {
      const paid = solveManaFrom(pool, h.cost);
      if (paid === null) continue;
      together++;
      pool = pool.filter((s) => !paid.includes(s.iid));
    }
    out.push(together);
    // Last, the default's own tastes: creatures stay untapped, and the plan
    // moves as little as it can from what the player has always seen.
    out.push(-plan.filter((iid) => !isLand.get(iid)).length, plan.filter((iid) => ordinary.includes(iid)).length);
    return out;
  };
  const better = (a: readonly number[], b: readonly number[]): boolean => {
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] > b[i];
    return false;
  };

  // Sources that tap for the same colours are interchangeable, so a payment
  // is a count per kind. The default's own picks lead each kind, which keeps
  // a chosen plan as close to the default as its counts allow.
  const kinds = new Map<string, ManaSource[]>();
  for (const s of sources) {
    const key = `${s.isLand ? 'L' : 'P'}:${[...s.colors].sort().join('')}`;
    const kind = kinds.get(key) ?? [];
    if (ordinary.includes(s.iid)) kind.unshift(s);
    else kind.push(s);
    kinds.set(key, kind);
  }
  const groups = [...kinds.values()];

  let best = ordinary;
  let bestScore = score(ordinary);
  let tried = 0;
  const visit = (index: number, plan: number[]): void => {
    if (tried >= MAX_CANDIDATES) return;
    const short = need - plan.length;
    if (index === groups.length) {
      if (short !== 0) return;
      tried++;
      if (solveManaFrom(sources.filter((s) => plan.includes(s.iid)), cost, extraGeneric) === null) return;
      const candidate = score(plan);
      if (better(candidate, bestScore)) {
        best = [...plan];
        bestScore = candidate;
      }
      return;
    }
    let room = 0;
    for (let i = index + 1; i < groups.length; i++) room += groups[i].length;
    const group = groups[index];
    for (let take = Math.min(short, group.length); take >= Math.max(0, short - room); take--) {
      visit(index + 1, [...plan, ...group.slice(0, take).map((s) => s.iid)]);
    }
  };
  visit(0, []);
  return best === ordinary ? undefined : best;
}

/**
 * The explicit payment the human seat should send with `action`, or undefined
 * when the default payment is already the best one (or the action pays no mana).
 */
export function keepingManaPlan(state: GameState, db: CardDb, player: PlayerId, action: Action): number[] | undefined {
  if (!spendsMana(action) || action.manaPlan) return undefined;
  const payment = actionManaPayment(state, db, player, action);
  if (!payment) return undefined;
  const spent = action.type === 'castSpell' || action.type === 'castDarling' ? [...(action.sacrifices ?? [])] : [];
  if (action.type === 'activate') {
    const perm = state.battlefield.find((p) => p.iid === action.iid);
    const ability = perm && activatedAbilitiesOf(def(db, perm.cardId))[action.abilityIndex ?? 0];
    if (ability && 'tap' in ability.cost) spent.push(action.iid);
  }
  return planKeeping(manaSources(state, db, player), payment.cost, payment.extraGeneric,
    heldCosts(state, db, player, action), spent);
}
