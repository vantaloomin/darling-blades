import { describe, expect, it } from 'vitest';
import type { GameEvent } from '../../src/engine/events';
import { endGame } from '../../src/engine/phases';
import { checkStateBased } from '../../src/engine/sba';
import {
  combatForecastCopy,
  concedeConfirmLabel,
  concededCopy,
  defeatReasonCopy,
  duelOutcome,
  practiceResultHeadline,
  resultMatchupCopy,
  resultReasonCopy,
  rewardBreakdown,
  storyResultCopy,
} from '../../src/ui/duelCopy';
import { makeTestState, TEST_DB } from '../helpers';

/**
 * The Practice result panel's headline and caption for an engine-ended game,
 * read off its gameEnded event the way the duel reads it (`duelOutcome`, seat 0
 * as the human).
 */
function resultFor(events: GameEvent[]): { headline: string; caption: string } {
  const ended = events.find((e) => e.e === 'gameEnded');
  if (!ended || ended.e !== 'gameEnded') throw new Error('the game did not end');
  const { won, drawn } = duelOutcome(ended.winner, 0);
  return { headline: practiceResultHeadline(won, drawn), caption: resultReasonCopy(won, ended.reason, drawn) };
}

describe('Duel player-facing copy', () => {
  it('asks a touch player to tap and a mouse player to click to confirm Concede', () => {
    expect(concedeConfirmLabel(true)).toMatch(/^Tap /);
    expect(concedeConfirmLabel(true)).not.toMatch(/click/i);
    expect(concedeConfirmLabel(false)).toMatch(/^Click /);
    for (const touch of [true, false]) expect(concedeConfirmLabel(touch)).toMatch(/concede/);
  });

  it.each([
    [{ attackers: 1, damage: 0, lifeBefore: 8, lifeAfter: 8, lethal: false }, '⚔ 1 attacker · Incoming 0 · Life 8 → 8'],
    [{ attackers: 2, damage: 3, lifeBefore: 8, lifeAfter: 5, lethal: false }, '⚔ 2 attackers · Incoming 3 · Life 8 → 5'],
    [{ attackers: 3, damage: 5, lifeBefore: 5, lifeAfter: 0, lethal: true }, '⚠ LETHAL · 3 attackers · Incoming 5 · Life 5 → 0'],
  ])('formats the live combat ledger %#', (input, expected) => {
    expect(combatForecastCopy(input)).toBe(expected);
  });

  it('maps defeat reasons to the gauntlet failure-screen wording', () => {
    expect(defeatReasonCopy('life')).toBe('Your life total reached 0.');
    expect(defeatReasonCopy('deck')).toBe('Your deck ran out of cards.');
    expect(defeatReasonCopy('concede')).toBe('You conceded.');
    expect(defeatReasonCopy('turnLimit')).toBe('The turn limit was reached.');
  });

  it('keeps normal lethal victories captionless and explains deck-out victories', () => {
    expect(resultReasonCopy(true, 'life')).toBe('');
    expect(resultReasonCopy(true, 'deck')).toBe('Your opponent ran out of cards.');
    expect(resultReasonCopy(true, 'concede')).toBe('');
  });

  it.each([
    ['a win', { won: true, drawn: false }, 'You beat Hestia on turn 9.', 'You won on turn 9.'],
    ['a loss', { won: false, drawn: false }, 'Hestia beat you on turn 9.', 'You lost on turn 9.'],
    ['a draw', { won: false, drawn: true }, 'You and Hestia drew on turn 9.', 'The match was drawn on turn 9.'],
  ])('says who won %s and when, with a named rival and without one', (_name, outcome, named, unnamed) => {
    expect(resultMatchupCopy(outcome, 'Hestia', 9)).toBe(named);
    expect(resultMatchupCopy(outcome, null, 9)).toBe(unnamed);
  });

  it('leaves the turn out when you concede before the first one', () => {
    expect(concededCopy(4)).toContain('turn 4');
    expect(concededCopy(0)).not.toContain('turn');
  });

  it('names a mutual-lethal draw instead of telling the player only their life reached 0', () => {
    const state = makeTestState({});
    state.players[0].life = 0;
    state.players[1].life = 0;
    const events: GameEvent[] = [];
    checkStateBased(state, TEST_DB, (e) => events.push(e));
    expect(resultFor(events)).toEqual({ headline: 'DRAW', caption: 'Both players reached 0 life.' });
  });

  it('names a turn-limit draw as a draw', () => {
    const state = makeTestState({});
    const events: GameEvent[] = [];
    endGame(state, (e) => events.push(e), 'draw', 'turnLimit');
    expect(resultFor(events)).toEqual({ headline: 'DRAW', caption: 'The turn limit was reached.' });
  });

  it('scores a draw as a loss for the human seat, so it pays and records as one', () => {
    const state = makeTestState({});
    state.players[0].life = 0;
    state.players[1].life = 0;
    const events: GameEvent[] = [];
    checkStateBased(state, TEST_DB, (e) => events.push(e));
    const ended = events.find((e) => e.e === 'gameEnded');
    if (!ended || ended.e !== 'gameEnded') throw new Error('the game did not end');
    expect(duelOutcome(ended.winner, 0).won).toBe(false);
    expect(duelOutcome(ended.winner, 1).won).toBe(false);
  });

  it('still calls a one-sided lethal a win for one seat and a defeat for the other', () => {
    const state = makeTestState({});
    state.players[0].life = 0;
    const events: GameEvent[] = [];
    checkStateBased(state, TEST_DB, (e) => events.push(e));
    expect(resultFor(events)).toEqual({ headline: 'DEFEAT', caption: 'Your life total reached 0.' });
    const ended = events.find((e) => e.e === 'gameEnded');
    if (!ended || ended.e !== 'gameEnded') throw new Error('the game did not end');
    expect(duelOutcome(ended.winner, 1)).toEqual({ won: true, drawn: false });
  });

  it('never uses em-dashes in mapped player copy', () => {
    const copy = [
      combatForecastCopy({ attackers: 2, damage: 2, lifeBefore: 4, lifeAfter: 2, lethal: false }),
      ...['life', 'deck', 'concede', 'turnLimit'].flatMap((reason) => [
        resultReasonCopy(true, reason),
        resultReasonCopy(false, reason),
        resultReasonCopy(false, reason, true),
      ]),
    ];
    expect(copy.join('\n')).not.toContain('—');
  });
});

describe('rewardBreakdown', () => {
  it('takes the first-win bonus out of the base row and adds the streak to the total', () => {
    const { rows, total } = rewardBreakdown({ label: 'Win · Medium', gold: 200, firstWinBonus: 100, streak: { count: 3, gold: 55 } });
    expect(rows).toEqual([
      { label: 'Win · Medium', value: '+100' },
      { label: 'First win of the day', value: '+100' },
      { label: 'Daily streak · 3 days', value: '+55' },
    ]);
    expect(total).toBe('+255 gold');
  });

  it('leaves out a streak that paid nothing', () => {
    const { rows, total } = rewardBreakdown({ label: 'Loss', gold: 20, firstWinBonus: null, streak: { count: 2, gold: 0 } });
    expect(rows).toEqual([{ label: 'Loss', value: '+20' }]);
    expect(total).toBe('+20 gold');
  });
});

describe('storyResultCopy in endless', () => {
  const base = { alreadyRecorded: false, act1Cleared: false, unlockedNames: [] };

  it('names the loop a claimant win cleared', () => {
    expect(storyResultCopy({ ...base, won: true, loopCleared: 4, endlessLoopsBefore: 3 })).toMatchObject({
      headline: 'LOOP CLEARED', runLine: 'Loop 4 is cleared. Your run goes on.',
    });
  });

  it('tells an endless loss how far the run got, and an Act 1 loss only that it is over', () => {
    expect(storyResultCopy({ ...base, won: false, endlessLoopsBefore: 1 }).runLine).toBe('Your run is over: 1 loop cleared.');
    expect(storyResultCopy({ ...base, won: false, endlessLoopsBefore: 0 }).runLine).toBe('Your run is over: 0 loops cleared.');
    expect(storyResultCopy({ ...base, won: false }).runLine).toBe('Your run is over.');
  });

  it('tells a loss before the third fight that the run does not count toward unlocks', () => {
    const early = storyResultCopy({ ...base, won: false, uncountedFights: 2 }).runLine;
    expect(early).toContain('2 of 3 fights');
    expect(early).toContain('does not count');
    expect(storyResultCopy({ ...base, won: false, uncountedFights: null }).runLine).not.toContain('count');
  });
});
