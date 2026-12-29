/** Pure cast and Duty target selection over the engine's enumerated actions. */
import { validateAction, type Action } from '../engine/actions';
import { sameGraveCard } from '../engine/graveyard';
import type { CardDb, GameState, PlayerId, TargetRef } from '../engine/types';

export type TargetSelectionAction = Extract<Action, { type: 'castSpell' | 'castDarling' | 'activate' }>;

export interface TargetSelectionStep<T extends TargetSelectionAction = TargetSelectionAction> {
  actions: T[];
  targets: TargetRef[];
  selected: TargetRef[];
  complete: T | null;
  count: number;
  countText: string;
}

/**
 * Two refs name the same target. A graveyard ref is compared by its card's
 * identity when both refs carry one, so a pick made before the graveyard
 * changed order still names the card it was made on; a position-only ref (a
 * hand-built one, or one read from a v6-v14 replay log) falls back to where
 * the card sat, as the engine does. Every UI target comparison uses this one.
 */
export function sameTargetRef(a: TargetRef, b: TargetRef): boolean {
  if (a.kind === 'permanent' && b.kind === 'permanent') return a.iid === b.iid;
  if (a.kind === 'player' && b.kind === 'player') return a.player === b.player;
  if (a.kind === 'stackItem' && b.kind === 'stackItem') return a.sid === b.sid;
  return a.kind === 'grave' && b.kind === 'grave' && sameGraveCard(a, b);
}

/**
 * What a player picks on the board for this action, in order. A Promote cast
 * asks for the creature it is cast on first, then for the spell's own targets.
 */
export function actionPicks(action: TargetSelectionAction): readonly TargetRef[] {
  const targets = action.targets ?? [];
  return action.type === 'castSpell' && action.promoteFrom !== undefined
    ? [{ kind: 'permanent', iid: action.promoteFrom }, ...targets] : targets;
}

function chosenX(action: TargetSelectionAction): number {
  return action.type === 'activate' ? 0 : action.x ?? 0;
}

/**
 * Ordered specs match a prefix, preserving independent effect slots. A sole
 * upTo/exactly spec uses a set, so the second member of a canonical pair may
 * be chosen first. Keep the original action pool across selections and undo.
 * Every returned action is the original engine object, including its costs.
 */
export function targetSelectionStep<T extends TargetSelectionAction>(
  actions: readonly T[],
  picked: readonly TargetRef[],
  unordered = false,
): TargetSelectionStep<T> {
  const duplicate = unordered && picked.some((target, index) =>
    picked.slice(0, index).some((previous) => sameTargetRef(previous, target)),
  );
  const matches = duplicate ? [] : actions.filter((action) => {
    const targets = actionPicks(action);
    return picked.every((target, index) => unordered
      ? targets.some((candidate) => sameTargetRef(candidate, target))
      : targets[index] !== undefined && sameTargetRef(targets[index], target));
  });
  const targets: TargetRef[] = [];
  for (const action of matches) {
    const remaining = unordered
      ? actionPicks(action).filter((target) => !picked.some((chosen) => sameTargetRef(chosen, target)))
      : actionPicks(action).slice(picked.length, picked.length + 1);
    for (const target of remaining) {
      if (!targets.some((candidate) => sameTargetRef(candidate, target))) targets.push(target);
    }
  }
  const complete = matches.reduce<T | null>((best, action) => {
    if (actionPicks(action).length !== picked.length) return best;
    return best === null || chosenX(action) > chosenX(best) ? action : best;
  }, null);
  const count = actions.reduce((maximum, action) => Math.max(maximum, actionPicks(action).length), 0);
  return { actions: matches, targets, selected: [...picked], complete, count, countText: `${picked.length} of ${count}` };
}

/** Unordered picks toggle; ordered picks append only a legal next-slot ref. */
export function toggleTargetSelection<T extends TargetSelectionAction>(
  actions: readonly T[],
  picked: readonly TargetRef[],
  target: TargetRef,
  unordered = false,
): TargetRef[] {
  if (unordered && picked.some((selected) => sameTargetRef(selected, target))) {
    return picked.filter((selected) => !sameTargetRef(selected, target));
  }
  const next = targetSelectionStep(actions, picked, unordered).targets;
  return next.some((candidate) => sameTargetRef(candidate, target)) ? [...picked, target] : [...picked];
}

/** A separate undo preserves the ability to choose one ref for two slots. */
export function removeLastTargetSelection(picked: readonly TargetRef[]): TargetRef[] {
  return picked.slice(0, -1);
}

/** Pointer and keyboard confirmations share this final live engine check. */
export function confirmedTargetSelection<T extends TargetSelectionAction>(
  state: GameState,
  db: CardDb,
  player: PlayerId,
  actions: readonly T[],
  picked: readonly TargetRef[],
  unordered = false,
): T | null {
  const action = targetSelectionStep(actions, picked, unordered).complete;
  return action !== null && validateAction(state, db, player, action) === null ? action : null;
}
