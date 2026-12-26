import type { GameEvent } from '../engine/events';
import type { TargetRef } from '../engine/types';

/**
 * Pure combat-choreography planner (no Phaser — Vitest-importable). The engine
 * resolves all combat damage atomically and emits it as one `combatDamage`
 * batch (all hits at once). To let the player watch attackers strike the
 * defenders one at a time, DuelScene feeds those hits here and plays back the
 * returned per-attacker steps on a stagger, deferring the board sync until the
 * sequence ends. This module owns only the ORDER + TIMING; DuelScene resolves
 * tile positions, card art, and the actual tweens/SFX.
 *
 * @see src/ui/CombatFx.ts (the per-strike renderer) and
 *      src/scenes/DuelScene.ts `playCombatSequence` (the consumer).
 */

export interface CombatHit {
  source: number; // attacker iid
  target: TargetRef;
  amount: number;
}

/** One attacker's moment in the sequence. */
export interface CombatStep {
  attacker: number; // source iid
  hits: CombatHit[]; // this attacker's hits, in engine order
  deaths: number[]; // permanent iids that die AT this step (last hitter wins)
  atMs: number; // offset from sequence start when this step plays
}

export interface CombatPlan {
  steps: CombatStep[];
  staggerMs: number; // gap between consecutive steps
  totalMs: number; // when the whole sequence (incl. the last strike) is done
}

export interface CombatPlanOpts {
  minStagger?: number; // floor on the per-attacker gap (busy combats)
  maxStagger?: number; // ceiling (a lone attacker still gets a beat)
  budget?: number; // target total stagger span; gap ≈ budget / stepCount
  strikeMs?: number; // tail so the last strike finishes before the sync
}

/** Combat's full-motion timing; the Hunt's exchange (huntPresentation.ts) plays at the same. */
export const COMBAT_SEQUENCE_TIMING: Readonly<Required<CombatPlanOpts>> = {
  minStagger: 140,
  maxStagger: 300,
  budget: 1100,
  strikeMs: 460,
};

/**
 * Plan the playback of a combat-damage batch.
 *
 * @param rounds  combat-damage rounds in engine order (first-strike round(s)
 *                precede the normal round), each carrying its hits.
 * @param diedIids permanent iids that died this combat (state-based actions).
 *
 * Steps are one-per-attacker in first-seen order across the flattened hits, so
 * first-strikers act before normal combatants. A death is attributed to the
 * LAST step that hit that permanent (it falls when the killing blow lands);
 * a death not traceable to any tracked hit attaches to the final step.
 */
export function planCombat(
  rounds: readonly { hits: readonly CombatHit[] }[],
  diedIids: readonly number[] = [],
  opts: CombatPlanOpts = {},
): CombatPlan {
  const { minStagger, maxStagger, budget, strikeMs } = { ...COMBAT_SEQUENCE_TIMING, ...opts };

  const flat: CombatHit[] = [];
  for (const r of rounds) for (const h of r.hits) flat.push(h);

  // Ordered unique attackers (first appearance wins the ordering).
  const order: number[] = [];
  const byAttacker = new Map<number, CombatHit[]>();
  for (const h of flat) {
    let list = byAttacker.get(h.source);
    if (!list) {
      list = [];
      byAttacker.set(h.source, list);
      order.push(h.source);
    }
    list.push(h);
  }

  const steps: CombatStep[] = order.map((attacker) => ({
    attacker,
    hits: byAttacker.get(attacker)!,
    deaths: [],
    atMs: 0,
  }));

  if (steps.length === 0) return { steps, staggerMs: minStagger, totalMs: 0 };

  // Attribute each death to the last step whose hits struck that permanent.
  for (const iid of diedIids) {
    let stepIndex = -1;
    for (let i = 0; i < steps.length; i++) {
      if (steps[i].hits.some((h) => h.target.kind === 'permanent' && h.target.iid === iid)) {
        stepIndex = i;
      }
    }
    if (stepIndex < 0) stepIndex = steps.length - 1; // untraceable → resolve last
    steps[stepIndex].deaths.push(iid);
  }

  const staggerMs = Math.max(minStagger, Math.min(maxStagger, Math.round(budget / steps.length)));
  steps.forEach((s, i) => {
    s.atMs = i * staggerMs;
  });
  const totalMs = (steps.length - 1) * staggerMs + strikeMs;
  return { steps, staggerMs, totalMs };
}

/**
 * Where an event of a full-motion sequence goes (DuelScene
 * `playCombatSequence`). A sequence holds the board while combat's strikes
 * or a Hunt's exchange play out, so each event of its batch is either drawn by
 * those strikes, held for the moment they land, or narrated at once.
 *
 * - `combatRound` / `hunt`: the strikes themselves.
 * - `died`: logged when the blow that caused it lands.
 * - `heal`: a life gain (Blood Oath), popped once the strikes settle.
 * - `afterStrikes`: a Provoked trigger (1.9), logged once the strikes settle,
 *   so "is provoked" never reads before the blow that provoked it; likewise
 *   the Mandate taken in combat (2.0). A whole
 *   batch (`sequencedBatchRoutes`) holds the trigger's effect with it.
 * - `drawn`: already shown by a strike's own number (a combat hit, a Hunt's
 *   blow, a combat hit on a player).
 * - `gameEnded`: shown after the sequence.
 * - `narrate`: everything else, at once (triggers, the pump's line, and any
 *   damage or life loss a Hunt batch did not draw).
 *
 * `combat` says whether the batch lands combat damage; `huntDrawn` is
 * `huntDrawnDamage(batch)`.
 */
export type SequencedRoute = 'combatRound' | 'hunt' | 'died' | 'heal' | 'afterStrikes' | 'drawn' | 'gameEnded' | 'narrate';

export function sequencedEventRoute(
  e: GameEvent,
  batch: { readonly combat: boolean; readonly huntDrawn: ReadonlySet<GameEvent> },
): SequencedRoute {
  switch (e.e) {
    case 'combatDamage':
      return 'combatRound';
    case 'hunted':
      return 'hunt';
    case 'died':
      return 'died';
    case 'lifeChanged':
      // Combat draws each hit on a player per strike; a Hunt never hits one.
      return e.delta > 0 ? 'heal' : batch.combat ? 'drawn' : 'narrate';
    case 'damageMarked':
      return batch.combat || batch.huntDrawn.has(e) ? 'drawn' : 'narrate';
    case 'triggerFired':
      return e.when === 'provoked' ? 'afterStrikes' : 'narrate';
    case 'gameEnded':
      return 'gameEnded';
    case 'overcharged':
    case 'tokenRefused':
    case 'pearlSold':
      return 'narrate';
    case 'mandateChanged':
      // Combat takes the Mandate after the damage lands: the seal flies once
      // the blows have, never ahead of them.
      return e.reason === 'combat' ? 'afterStrikes' : 'narrate';
    default:
      return 'narrate';
  }
}

/**
 * The events that end a Provoked effect's run in a batch: the next trigger,
 * the next strikes, and the engine moving on (a step, a turn, a window, a
 * cast, a declaration, the game's end). Everything else between a Provoked
 * `triggerFired` and one of these is what the effect did.
 */
const ENDS_PROVOKED_EFFECT: ReadonlySet<GameEvent['e']> = new Set<GameEvent['e']>([
  'triggerFired', 'graveyardTriggerFired', 'combatDamage', 'hunted',
  'stepChanged', 'turnBegan', 'responseWindowOpened', 'spellCast',
  'attackersDeclared', 'blockersDeclared', 'gameEnded',
]);

/**
 * Route a whole full-motion batch, in order. Each event takes its own route
 * (`sequencedEventRoute`), except the effect of a Provoked trigger: the
 * events that follow a Provoked `triggerFired`, up to the next trigger or
 * strike or the engine moving on, are held with it (`afterStrikes`), so the
 * history never reads what the creature did before "is provoked". That holds
 * the effect's own damage and life change too, which no strike draws. A death
 * keeps its place with the blow that caused it (a Hunt's own blows come before
 * the trigger, so they are never in the run). A batch with no Provoked trigger
 * routes exactly as its events do one by one.
 */
export function sequencedBatchRoutes(
  events: readonly GameEvent[],
  batch: { readonly combat: boolean; readonly huntDrawn: ReadonlySet<GameEvent> },
): SequencedRoute[] {
  let provokedEffect = false;
  return events.map((e) => {
    const own = sequencedEventRoute(e, batch);
    if (ENDS_PROVOKED_EFFECT.has(e.e)) {
      provokedEffect = e.e === 'triggerFired' && e.when === 'provoked';
      return own;
    }
    return provokedEffect && own !== 'died' ? 'afterStrikes' : own;
  });
}
