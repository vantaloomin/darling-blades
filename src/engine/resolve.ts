import type { Emit } from './battlefield';
import { enterBattlefield, promotePermanent } from './battlefield';
import {
  arrivalHuntIndex,
  conditionSatisfied,
  fireGraveyardTriggers,
  fireTriggers,
  runOps,
  targetSpecsOf,
} from './effects/EffectInterpreter';
import { isLegalTarget } from './effects/targeting';
import type { CardDb, CardDef, CardEntry, EffectOp, GameState, ModalDef, StackItem, TargetSpec } from './types';
import { def, isTargetBranchOp, isType } from './types';

export type { Emit };
export { enterBattlefield };

export function isAura(d: CardDef): boolean {
  return d.subtypes.includes('Aura');
}

/**
 * Cast-time target specs: auras and Hauntlink casts target a creature, and a
 * creature with an arrival Hunt names its prey (the owner's ruling,
 * 2026-09-28: it can't be cast unless it has prey). This is the printed
 * shape; a conditional arrival Hunt whose condition fails at cast names no
 * prey (2026-09-29), which the cast enumerator and validator read from the
 * board (actions.ts, castTargetSpecsNow).
 */
export function castTargetSpecs(d: CardDef): readonly TargetSpec[] {
  if (isAura(d)) return [{ what: 'creature' }];
  const hunt = arrivalHuntIndex(d);
  if (hunt >= 0) return d.abilities![hunt].targets!;
  return targetSpecsOf(d.abilities);
}

/** Override casts use their own Retell ops and targets instead of the printed body. */
export function castTargetSpecsFor(
  d: CardDef,
  retell: boolean,
  hauntlinked = false,
  empowered = false,
): readonly TargetSpec[] {
  if (hauntlinked) return [{ what: 'yourCreature' }];
  if (retell && d.retell?.ops) return d.retell.targets ?? [];
  if (empowered && d.empower?.targets) return d.empower.targets;
  return castTargetSpecs(d);
}

function usesExplicitTargetSlot(ops: readonly EffectOp[]): boolean {
  return ops.some(op => ('targetIndex' in op && op.targetIndex !== undefined) ||
    (isTargetBranchOp(op) && (usesExplicitTargetSlot(op.then) || usesExplicitTargetSlot(op.else ?? []))));
}

/**
 * Does this op list include a Hunt? A Hunt re-checks both its creatures
 * against their specs at resolution, so its callers pass `targetSpecs`.
 */
export function usesHunt(ops: readonly EffectOp[]): boolean {
  return ops.some(op => op.op === 'hunt' ||
    (isTargetBranchOp(op) && (usesHunt(op.then) || usesHunt(op.else ?? []))));
}

function isPermanentSpell(d: CardDef, item: StackItem): boolean {
  return !(item.retell && d.retell?.ops) && (
    isType(d, 'creature') ||
    isType(d, 'artifact') ||
    isType(d, 'enchantment') ||
    (isType(d, 'ritual') && d.chapters !== undefined)
  );
}

function moveSpellOnExit(state: GameState, db: CardDb, item: StackItem, emit: Emit): void {
  const card = stackCard(state, item);
  if (item.retell) {
    state.players[item.controller].severed.push(card);
    // Deferred: the event union has no `from: 'stack'`; the UI workstream owns that decision.
    emit({ e: 'severed', player: item.controller, cardId: item.cardId, from: 'graveyard' });
  } else {
    // Stack -> graveyard (resolution/fizzle), including Whispers: stackCard
    // reconstructs identity only, so no fresh-graveyard marker survives.
    state.players[item.controller].graveyard.push(card);
    fireGraveyardTriggers(state, db, emit, card, item.controller);
  }
}

/**
 * Resolve one stack item (already popped by the flush loop). If every target
 * has become illegal, the spell fizzles to the graveyard doing nothing.
 */
export function resolveStackItem(
  state: GameState,
  db: CardDb,
  item: StackItem,
  emit: Emit,
): void {
  const d = def(db, item.cardId);
  if (d.modal && item.modes) {
    resolveModalSpell(state, db, item, d.modal, item.modes, emit);
    return;
  }

  const specs = castTargetSpecsFor(
    d,
    item.retell === true,
    item.hauntlinked === true,
    item.empowered === true,
  );
  // An empowered permanent never fizzles on its Empower targets: it resolves,
  // and only the rider finds nothing to act on (the owner's E5 ruling,
  // 2026-09-29; Magic's kicker behaves this way).
  const riderTargetsOnly = item.empowered === true && d.empower?.targets !== undefined &&
    item.hauntlinked !== true && !isAura(d) && isPermanentSpell(d, item);
  // Nor does a creature on its arrival Hunt's prey (the same ruling): it
  // arrives, and hunts only if the prey is still there and still legal. The
  // hauntlinked and Retell-override guards cannot fire for a creature (a
  // Hauntlink carrier is never one, validateHauntlinkDef); they only keep the
  // condition honest about which casts use the body's targets.
  const huntPreyCast = !riderTargetsOnly && item.hauntlinked !== true && !(item.retell && d.retell?.ops) &&
    isPermanentSpell(d, item) && arrivalHuntIndex(d) >= 0;
  if (specs.length > 0 && !riderTargetsOnly && !huntPreyCast) {
    const optionalTargets = specs.length === 1 && specs[0].upTo !== undefined;
    const batchTargets = optionalTargets || (specs.length === 1 && specs[0].exactly !== undefined);
    const anyLegal =
      (optionalTargets && item.targets.length === 0) ||
      item.targets.some((ref, i) => {
        const spec = batchTargets ? specs[0] : specs[i];
        return spec !== undefined && isLegalTarget(state, db, item.controller, spec, ref);
      });
    if (!anyLegal) {
      moveSpellOnExit(state, db, item, emit);
      emit({ e: 'targetsFizzled', sid: item.sid });
      return;
    }
  }

  emit({ e: 'spellResolved', sid: item.sid });

  if (isPermanentSpell(d, item)) {
    const attachedTo =
      (isAura(d) || item.hauntlinked === true) && item.targets[0]?.kind === 'permanent'
        ? item.targets[0].iid
        : undefined;
    const perm = enterBattlefield(state, db, stackCard(state, item), item.controller, emit, {
      attachedTo, ...(item.titheMarks ? { plusOneCounters: item.titheMarks } : {}),
    });
    const base = item.promoteFrom === undefined ? undefined
      : state.battlefield.find((p) => p.iid === item.promoteFrom && p.controller === item.controller);
    if (base) {
      promotePermanent(state, db, base, perm, emit,
        (card, owner) => fireGraveyardTriggers(state, db, emit, card, owner));
      if (d.promote?.draw) runOps(state, db, emit, { controller: item.controller, sourceCardId: item.cardId, targets: [] }, [{ op: 'draw', n: 1 }]);
    }
    if (item.hauntlinked && attachedTo !== undefined) {
      emit({
        e: 'hauntlinkFormed',
        linkIid: perm.iid,
        hostIid: attachedTo,
        cardId: perm.cardId,
        controller: perm.controller,
      });
    }
    // A cast with no prey is a conditional Hunt whose condition failed at cast
    // (the owner's ruling, 2026-09-29): its ability takes the ordinary
    // targeted-trigger path, which re-checks the condition on arrival.
    fireTriggers(state, db, emit, 'arrives', perm,
      huntPreyCast && item.targets.length > 0 ? { castHuntTargets: item.targets } : {});
    runEmpowerRider(state, db, item, d, emit, perm.iid, specs);
    return;
  }

  if (isType(d, 'charm') || isType(d, 'ritual') || (item.retell && d.retell?.ops)) {
    if (item.retell && d.retell?.ops) {
      // A Retell override resolves its own ops and target slots, then severs.
      runOps(
        state,
        db,
        emit,
        { controller: item.controller, sourceCardId: item.cardId, targets: item.targets, x: item.x,
          ...(specs.length ? { targetSpecs: specs } : {}),
          ...(specs.length === 1 && (specs[0].upTo || specs[0].exactly) ? { targetBatch: true } : {}) },
        d.retell.ops,
      );
    } else {
      for (const ab of d.abilities ?? []) {
        if (
          ab.when === 'spell' &&
          ab.ops &&
          conditionSatisfied(state, db, item.controller, ab.condition)
        ) {
          runOps(
            state,
            db,
            emit,
            {
              controller: item.controller,
              sourceCardId: item.cardId,
              targets: item.targets,
              ...(usesExplicitTargetSlot(ab.ops) || usesHunt(ab.ops) || specs.some(s => s.maxCost !== undefined || s.minAttack !== undefined || s.maxAttack !== undefined || s.exactly || s.attacking) ? { targetSpecs: specs } : {}),
              ...(specs.length === 1 && (specs[0].upTo !== undefined || specs[0].exactly !== undefined) ? { targetBatch: true } : {}),
              x: item.x,
            },
            ab.ops,
          );
        }
      }
    }
    runEmpowerRider(state, db, item, d, emit, undefined, specs);
    moveSpellOnExit(state, db, item, emit);
    return;
  }

  throw new Error(`resolveStackItem: cannot resolve card type of ${item.cardId}`);
}

/**
 * A modal spell (2.0): each chosen mode runs in printed order with its own
 * target slot. A mode whose target became illegal does nothing; the spell
 * fizzles only when every chosen mode targets and none is still legal.
 */
function resolveModalSpell(
  state: GameState, db: CardDb, item: StackItem, modal: ModalDef, modes: readonly number[], emit: Emit,
): void {
  let slot = 0;
  const chosen = modes.map((index) => {
    const mode = modal.modes[index];
    const specs = mode.targets ?? [];
    const targets = item.targets.slice(slot, slot + specs.length);
    slot += specs.length;
    const legal = specs.every((spec, i) => targets[i] !== undefined && isLegalTarget(state, db, item.controller, spec, targets[i]));
    return { mode, specs, targets, legal };
  });
  if (chosen.every((entry) => entry.specs.length > 0 && !entry.legal)) {
    moveSpellOnExit(state, db, item, emit);
    emit({ e: 'targetsFizzled', sid: item.sid });
    return;
  }
  emit({ e: 'spellResolved', sid: item.sid });
  for (const { mode, specs, targets, legal } of chosen) {
    if (!legal) continue;
    runOps(state, db, emit, {
      controller: item.controller,
      sourceCardId: item.cardId,
      targets,
      ...(specs.some((spec) => spec.maxCost !== undefined || spec.minAttack !== undefined || spec.maxAttack !== undefined || spec.attacking) ? { targetSpecs: specs } : {}),
    }, mode.ops);
  }
  moveSpellOnExit(state, db, item, emit);
}

/** Empower rider: trigger-safe extra ops that run after the card's normal resolution. */
function runEmpowerRider(
  state: GameState,
  db: CardDb,
  item: StackItem,
  d: CardDef,
  emit: Emit,
  sourceIid?: number,
  specs: readonly TargetSpec[] = [],
): void {
  if (!item.empowered || !d.empower) return;
  runOps(
    state,
    db,
    emit,
    {
      controller: item.controller,
      sourceCardId: item.cardId,
      ...(sourceIid === undefined ? {} : { sourceIid }),
      // No targetSpecs for a `reclaim` rider (Renenutet): it finds its card by
      // instance id, and real games are instance-bearing. Only test fixtures
      // use string graveyards, where it falls back to the chosen index.
      targets: item.targets,
      ...(usesExplicitTargetSlot(d.empower.ops) || usesHunt(d.empower.ops) || specs.some(spec => spec.maxCost !== undefined || spec.minAttack !== undefined || spec.maxAttack !== undefined || spec.exactly) ? { targetSpecs: specs } : {}),
      ...(specs.length === 1 && (specs[0].upTo !== undefined || specs[0].exactly !== undefined) ? { targetBatch: true } : {}),
    },
    d.empower.ops,
  );
}

function stackCard(state: GameState, item: StackItem): CardEntry {
  if (state.nextInstanceId === undefined) return item.cardId;
  return {
    instanceId: item.instanceId ?? state.nextInstanceId++,
    cardId: item.cardId,
    variantKey: item.variantKey ?? null,
  };
}
