/**
 * Reusing the games a one-card swap cannot have changed.
 *
 * The hill climb measures a candidate deck on the same game seeds as the
 * incumbent, and the two lists differ in one slot. The engine is a pure
 * function of (decks, seed, actions), the shuffle moves list POSITIONS and
 * never looks at which card sits in one, and the brains read only the redacted
 * `PlayerView`, which holds no library contents. So until the swapped slot's
 * card first leaves the library (or is looked at by Foresee), both games are
 * the same game, action for action:
 *
 *   - if that never happens, the candidate's game IS the incumbent's game;
 *   - if it first happens before decision n, decisions 0 to n - 1 are the
 *     incumbent's, so they can be resubmitted without asking a brain, and the
 *     brains only play from n on. Nearly all of a game's cost is the brains.
 *
 * Nothing here is an estimate. `tests/personas/replay.test.ts` plays candidate
 * games both ways under the real engine and compares them action for action.
 */
import { buildAI } from '../../src/ai/personality';
import { CARD_DB } from '../../src/data/catalog';
import type { Action } from '../../src/engine/actions';
import { Game } from '../../src/engine/Game';
import type { PlayerId } from '../../src/engine/types';
import { isCardInstance } from '../../src/engine/types';
import type { MeasureGameJob } from './measure-worker';

/** One played game: enough to answer, or shorten, the same game with other cards in it. */
export interface GameTrace {
  /** 0 or 1 for the seat that won, 2 for a draw. */
  code: number;
  /**
   * Per slot of the row deck's list, the first decision at which its card was
   * out of the library or shown by Foresee; -1 when that never happened.
   */
  seen: number[];
  /** Every action of the game in order, as JSON (cheap to pass between threads). */
  actions: string;
}

const MAX_DECISIONS = 40_000;

/** The instance id of every row-deck slot, in list order. */
function slotIds(game: Game, seat: PlayerId, deck: readonly string[], seed: number): Map<number, number> {
  const player = game.instanceState.players[seat];
  const cards = [...player.deck, ...player.hand].filter(isCardInstance).sort((a, b) => a.instanceId - b.instanceId);
  // The constructor numbers a deck's cards in list order before it shuffles.
  // Check that against the list instead of trusting it: a wrong slot would
  // reuse a game the swap did change.
  if (cards.length !== deck.length || cards.some((card, slot) => card.cardId !== deck[slot])) {
    throw new Error(`Cannot tell the row deck's slots apart (seed ${seed})`);
  }
  return new Map(cards.map((card, slot) => [card.instanceId, slot]));
}

/**
 * Play one measurement game, recording its trace. `prefix`, when given, is the
 * action list of a game known to be the same up to (not including) decision
 * `from`; those actions are resubmitted and the brains take over at `from`.
 *
 * The game is exactly `playOut`'s Warchest game (scripts/balance-matrix.ts):
 * the same constructor call, brains and loop.
 */
export function playTracedGame(job: MeasureGameJob, prefix?: { actions: string; from: number }): GameTrace {
  const difficulty = job.difficulty ?? 'hard';
  const row = buildAI(difficulty, CARD_DB, job.gameSeed * 7 + 1);
  const col = buildAI(difficulty, CARD_DB, job.gameSeed * 13 + 5);
  const seats = <T>(ofRow: T, ofCol: T): [T, T] => job.rowIsP0 ? [ofRow, ofCol] : [ofCol, ofRow];
  const game = new Game({
    decks: seats([...job.rowDeck], [...job.colDeck]),
    seed: job.gameSeed,
    db: CARD_DB,
    format: 'warchest',
    landReserves: seats([...job.rowReserve], [...job.colReserve]),
  });
  const ais = seats(row, col);
  const seat: PlayerId = job.rowIsP0 ? 0 : 1;
  const slotOf = slotIds(game, seat, job.rowDeck, job.gameSeed);
  const seen = job.rowDeck.map(() => -1);
  const known = prefix ? JSON.parse(prefix.actions) as Action[] : [];
  const actions: Action[] = [];

  let sizeBefore = -1;
  const markSeen = (decision: number): void => {
    const state = game.instanceState;
    const library = state.players[seat].deck;
    const awaiting = state.awaiting;
    if (awaiting.kind === 'foresee' && awaiting.player === seat) {
      for (const card of awaiting.cards) {
        const slot = isCardInstance(card) ? slotOf.get(card.instanceId) : undefined;
        if (slot !== undefined && seen[slot] < 0) seen[slot] = decision;
      }
    }
    // Cards only leave a library from its top, one at a time, so an unchanged
    // size means an unchanged set, except across a mulligan, which reshuffles.
    if (library.length === sizeBefore && awaiting.kind !== 'mulligan') return;
    sizeBefore = library.length;
    const inside = new Set(library.map((card) => isCardInstance(card) ? slotOf.get(card.instanceId) : undefined));
    for (let slot = 0; slot < seen.length; slot++) {
      if (seen[slot] < 0 && !inside.has(slot)) seen[slot] = decision;
    }
  };

  for (let decision = 0; decision < MAX_DECISIONS; decision++) {
    markSeen(decision);
    const awaiting = game.instanceState.awaiting;
    if (awaiting.kind === 'gameOver') {
      const winner = game.instanceState.winner!;
      return { code: winner === 'draw' ? 2 : winner, seen, actions: JSON.stringify(actions) };
    }
    const player = awaiting.player;
    const action = prefix && decision < prefix.from
      ? known[decision]
      : ais[player].chooseAction(game.viewFor(player), game.legalActions(player));
    actions.push(action);
    game.submit(player, action);
  }
  throw new Error(`measurement game (seed ${job.gameSeed}) did not terminate`);
}

/** The slots where two lists of one length differ. */
export function differingSlots(left: readonly string[], right: readonly string[]): number[] {
  if (left.length !== right.length) throw new Error('Only lists of one length can share games');
  return left.flatMap((card, slot) => card === right[slot] ? [] : [slot]);
}

/**
 * The decision from which a deck differing from the traced one in `slots` can
 * play a different game, or -1 when it plays the very same game.
 */
export function divergesAt(trace: GameTrace, slots: readonly number[]): number {
  let first = -1;
  for (const slot of slots) {
    const at = trace.seen[slot];
    if (at >= 0 && (first < 0 || at < first)) first = at;
  }
  return first;
}
