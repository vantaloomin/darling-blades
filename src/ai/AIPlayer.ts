import type { Action } from '../engine/actions';
import type { RngState } from '../engine/rng';
import type { PlayerView } from '../engine/view';

/**
 * Every difficulty implements this. The AI receives ONLY the redacted view
 * and the legal action menu — no difficulty reads hidden information.
 */
export interface AIPlayer {
  chooseAction(view: PlayerView, legal: Action[]): Action;
  /**
   * The brain's own random streams, live and outermost first. They are all a
   * brain remembers between decisions, so a saved duel (src/meta/savedDuel.ts)
   * keeps them. A brain that draws no randomness leaves this out.
   */
  rngStates?(): RngState[];
}
