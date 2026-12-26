import type { Action } from '../engine/actions';
import { createRngState, rngFloat, rngInt, type RngState } from '../engine/rng';
import type { CardDb } from '../engine/types';
import type { PlayerView } from '../engine/view';
import type { AIPlayer } from './AIPlayer';
import { withoutSelfLethalCasts } from './value';

/** Seeded decision-noise wrapper. The inner brain always advances first. */
export class NoisyAI implements AIPlayer {
  private readonly rng: RngState;

  constructor(
    private readonly inner: AIPlayer,
    seed: number,
    private readonly noise: number,
    /** With the card db, a random mistake is never a cast that kills its own caster. */
    private readonly db?: CardDb,
  ) {
    this.rng = createRngState(seed);
  }

  rngStates(): RngState[] {
    return [this.rng, ...(this.inner.rngStates?.() ?? [])];
  }

  chooseAction(view: PlayerView, legal: Action[]): Action {
    const innerChoice = this.inner.chooseAction(view, legal);
    if (rngFloat(this.rng) >= this.noise) return innerChoice;

    // Conceding is never a random mistake. An inner brain may still choose it.
    // Nor is a mana pump (A1.5): its legal entry carries the full count, so a
    // random pick would dump every land into it, in any phase. The inner
    // brain's pump policy still uses it. A cast whose own damage kills the
    // caster is a concession by another name, so it is out as well.
    const open = legal.filter((action) => action.type !== 'concede' && action.type !== 'activateMana');
    const pool = this.db ? withoutSelfLethalCasts(view, this.db, open) : open;
    if (pool.length === 0) return innerChoice;
    return pool[rngInt(this.rng, pool.length)];
  }
}
