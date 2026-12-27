/** Pure player-facing copy shared by DuelScene and headless UI tests. */
import { RUN_COUNT_FIGHTS } from '../meta/story/storyState';
import { formatCount, formatGold } from './goldFormat';
import type { ToastNotice } from './toastQueue';

export interface CombatForecastCopyInput {
  attackers: number;
  damage: number;
  lifeBefore: number;
  lifeAfter: number;
  lethal: boolean;
}

/**
 * The armed Concede label: names what the second press does, with the verb
 * for the input that pressed it (never "Click" to a touch player). Short
 * enough for the opening overlays' 220px button pitch at their 22px type;
 * `endsRun` (a Story or Gauntlet duel) adds what the loss costs, where there is room.
 */
export function concedeConfirmLabel(touch: boolean, endsRun = false): string {
  const label = `${touch ? 'Tap' : 'Click'} to concede`;
  return endsRun ? `${label}. A loss ends this run.` : label;
}

/** Thin live combat ledger, compact enough to stay in the battlefield gap. */
export function combatForecastCopy(input: CombatForecastCopyInput): string {
  const parts = [
    `${input.attackers} ${input.attackers === 1 ? 'attacker' : 'attackers'}`,
    `Incoming ${input.damage}`,
    `Life ${input.lifeBefore} → ${input.lifeAfter}`,
  ];
  return input.lethal ? `⚠ LETHAL · ${parts.join(' · ')}` : `⚔ ${parts.join(' · ')}`;
}

type EngineEndReason = 'life' | 'deck' | 'concede' | 'turnLimit';

const DEFEAT_REASON_COPY: Readonly<Record<EngineEndReason, string>> = {
  concede: 'You conceded.',
  life: 'Your life total reached 0.',
  deck: 'Your deck ran out of cards.',
  turnLimit: 'The turn limit was reached.',
};

const VICTORY_REASON_COPY: Readonly<Record<EngineEndReason, string>> = {
  life: '',
  deck: 'Your opponent ran out of cards.',
  concede: '',
  turnLimit: 'The turn limit was reached.',
};

function isEngineEndReason(reason: string): reason is EngineEndReason {
  return reason in DEFEAT_REASON_COPY;
}

/** Defeat copy also used by the gauntlet failure recap. */
export function defeatReasonCopy(reason: string): string | null {
  return isEngineEndReason(reason) ? DEFEAT_REASON_COPY[reason] : null;
}

/**
 * How a finished duel reads to the human seat. The engine ends a game with a
 * winning seat or `'draw'`; a draw is scored as a loss (`won` is false, so it
 * pays and records exactly as a loss does) and `drawn` only changes the copy.
 */
export function duelOutcome(winner: number | 'draw', human: number): { won: boolean; drawn: boolean } {
  return { won: winner === human, drawn: winner === 'draw' };
}

/** The practice result headline: a draw is named, not shown as a defeat. */
export function practiceResultHeadline(won: boolean, drawn = false): 'VICTORY' | 'DEFEAT' | 'DRAW' {
  return drawn ? 'DRAW' : won ? 'VICTORY' : 'DEFEAT';
}

/** Who won and when, by the turn number the duel's own turn pill shows. `rival` is null for the unnamed AI. */
export function resultMatchupCopy(outcome: { won: boolean; drawn: boolean }, rival: string | null, turn: number): string {
  if (outcome.drawn) return rival ? `You and ${rival} drew on turn ${turn}.` : `The match was drawn on turn ${turn}.`;
  if (outcome.won) return rival ? `You beat ${rival} on turn ${turn}.` : `You won on turn ${turn}.`;
  return rival ? `${rival[0].toUpperCase()}${rival.slice(1)} beat you on turn ${turn}.` : `You lost on turn ${turn}.`;
}

/** You gave up: said as that, not as the rival beating you. Before the first turn there is no number to give. */
export function concededCopy(turn: number): string {
  return turn > 0 ? `You conceded on turn ${turn}.` : 'You conceded.';
}

/**
 * A drawn game (the engine's `winner: 'draw'`): both players at 0 life in the
 * same check, or the turn limit. Neither side "reached 0" alone, so the defeat
 * line would be false.
 */
const DRAW_REASON_COPY: Readonly<Partial<Record<EngineEndReason, string>>> = {
  life: 'Both players reached 0 life.',
  turnLimit: 'The turn limit was reached.',
};

/**
 * Caption below a match result. Ordinary lethal victory is intentionally
 * captionless. The shipped AI never concedes, so that impossible victory also
 * has no dedicated caption. A draw (`drawn`) is scored as a loss but captioned
 * as what happened.
 */
export function resultReasonCopy(won: boolean, reason: string, drawn = false): string {
  if (drawn) return (isEngineEndReason(reason) ? DRAW_REASON_COPY[reason] : undefined) ?? 'The match was drawn.';
  if (!won) return defeatReasonCopy(reason) ?? 'The match ended.';
  return isEngineEndReason(reason) ? VICTORY_REASON_COPY[reason] : 'The match ended.';
}

/**
 * The launch notice after a Gauntlet, Limited or story duel was left unfinished
 * without being saved, and so counted as a loss (SavedDuelSlot.openSession). Its action opens the mode's hub.
 */
export function abandonedDuelNotice(mode: 'gauntlet' | 'limited' | 'story'): ToastNotice {
  switch (mode) {
    case 'gauntlet':
      return {
        title: 'Gauntlet duel forfeited',
        body: 'Your last Gauntlet duel was left unfinished, so it counted as a loss.',
        action: { scene: 'Gauntlet' },
        fitBody: true,
        neverCollapse: true,
      };
    case 'limited':
      return {
        title: 'Draft match forfeited',
        body: 'Your last draft match was left unfinished, so it counted as a loss.',
        action: { scene: 'Limited' },
        fitBody: true,
        neverCollapse: true,
      };
    case 'story':
      return {
        title: 'Story duel forfeited',
        body: 'Your last story duel was left unfinished, so it counted as a loss and the run ended.',
        action: { scene: 'Story' },
        fitBody: true,
        neverCollapse: true,
      };
  }
}

/** The notice when a story duel cannot start (the run moved on, or its setup was refused). */
export function storyDuelUnavailableNotice(reason: string): ToastNotice {
  return {
    title: 'Story duel unavailable',
    body: reason,
    fitBody: true,
  };
}

export interface StoryResultCopyInput {
  won: boolean;
  /** recordFight refused: the result was already in the run. */
  alreadyRecorded: boolean;
  /** The act this win cleared, or null. */
  actCleared: number | null;
  /** The endless loop this win cleared, or null. */
  loopCleared?: number | null;
  /** On an endless run: the loops it had cleared before this duel; null outside endless. */
  endlessLoopsBefore?: number | null;
  /**
   * A loss ended the run before it counted toward an unlock that is still
   * open: the fights it had (`uncountedRunFights`). Null or absent otherwise.
   */
  uncountedFights?: number | null;
  /** Names of characters this result unlocked. */
  unlockedNames: readonly string[];
}

export interface StoryResultCopy {
  headline: string;
  /** What the result means for the run. */
  runLine: string;
  /** The unlock announcement, or null. */
  unlockLine: string | null;
}

/** Copy for the story duel results overlay. A loss ends the run (recordFight). */
export function storyResultCopy(input: StoryResultCopyInput): StoryResultCopy {
  const loop = input.loopCleared ?? null;
  const before = input.endlessLoopsBefore ?? null;
  const uncounted = input.uncountedFights ?? null;
  const headline = input.won ? (input.actCleared !== null ? 'ACT CLEARED' : loop !== null ? 'LOOP CLEARED' : 'VICTORY') : 'DEFEAT';
  const runLine = input.alreadyRecorded
    ? 'This duel was already recorded.'
    : !input.won
      ? before !== null
        ? `Your run is over: ${before} ${before === 1 ? 'loop' : 'loops'} cleared.`
        : uncounted !== null
          ? `Your run is over. It had ${uncounted} of ${RUN_COUNT_FIGHTS} fights, so it does not count toward unlocks.`
          : 'Your run is over.'
      : input.actCleared !== null
        ? `Act ${input.actCleared} is cleared. Keep one card from your run deck.`
        : loop !== null
          ? `Loop ${loop} is cleared. Your run goes on.`
          : 'Your run goes on.';
  const names = input.unlockedNames;
  const unlockLine = names.length === 0
    ? null
    : `${names.length === 1 ? 'New character' : 'New characters'} unlocked: ${names.join(', ')}.`;
  return { headline, runLine, unlockLine };
}

export interface RewardBreakdownRow {
  label: string;
  value: string;
}

/**
 * The phone results' reward list (T-11a, T-11b): what the result paid on its
 * own, then the first win of the day and the daily streak each on their own
 * row, and the total. `gold` is the result's payout with the first-win bonus
 * in it, as the economy reports it; the streak is paid apart.
 */
export function rewardBreakdown(input: {
  /** What the result's own pay is for ("Win · Medium", "Loss"). */
  label: string;
  gold: number;
  firstWinBonus: number | null;
  streak: { count: number; gold: number } | null;
  /** The Darling whose first win this was, and what it paid. */
  firstDarlingWin?: { name: string; gold: number } | null;
}): { rows: RewardBreakdownRow[]; total: string } {
  const bonus = input.firstWinBonus ?? 0;
  const rows: RewardBreakdownRow[] = [{ label: input.label, value: `+${formatCount(input.gold - bonus)}` }];
  if (input.firstWinBonus !== null) rows.push({ label: 'First win of the day', value: `+${formatCount(bonus)}` });
  const streak = input.streak && input.streak.gold > 0 ? input.streak : null;
  if (streak) rows.push({ label: `Daily streak · ${streak.count} ${streak.count === 1 ? 'day' : 'days'}`, value: `+${formatCount(streak.gold)}` });
  const darling = input.firstDarlingWin && input.firstDarlingWin.gold > 0 ? input.firstDarlingWin : null;
  if (darling) rows.push({ label: `First win with ${darling.name}`, value: `+${formatCount(darling.gold)}` });
  return { rows, total: `+${formatGold(input.gold + (streak?.gold ?? 0) + (darling?.gold ?? 0))}` };
}

/** A saved duel this version of the game can't play on from: it is dropped with no result. */
export function duelCalledOffNotice(): ToastNotice {
  return {
    title: 'Saved duel called off',
    body: 'An update changed your saved duel, so it could not go on. It does not count as a loss.',
    fitBody: true,
    neverCollapse: true,
  };
}

/** The mode a saved duel belongs to, as the player knows it. */
export type SavedDuelMode = 'practice' | 'deckCode' | 'gauntlet' | 'limited' | 'story';

const SAVED_DUEL_MODE: Readonly<Record<SavedDuelMode, { name: string; resume: string; cost: string }>> = {
  practice: { name: 'Practice', resume: 'Resume Practice', cost: 'It will not count as a loss.' },
  deckCode: { name: 'Duel any Deck', resume: 'Resume duel', cost: 'It will not count as a loss.' },
  gauntlet: { name: 'the Gauntlet', resume: 'Resume Gauntlet', cost: 'It will count as a loss and end your Gauntlet run.' },
  limited: { name: 'Draft', resume: 'Resume Draft', cost: 'It will count as a loss in your draft.' },
  story: { name: 'Story', resume: 'Resume Story', cost: 'It will count as a loss and end your Story run.' },
};

/** The gold button back into a saved duel, named for its mode. */
export function resumeLabel(mode: SavedDuelMode): string {
  return SAVED_DUEL_MODE[mode].resume;
}

/** Where a saved duel stands: "vs Carmilla, turn 6". No number before the first turn. */
export function savedDuelLine(opponentName: string, turn: number): string {
  return turn > 0 ? `vs ${opponentName}, turn ${turn}` : `vs ${opponentName}`;
}

/** Asked before a new duel would take the saved one's place. */
export function savedDuelInTheWayCopy(mode: SavedDuelMode, opponentName: string, turn: number): { title: string; message: string[] } {
  const { name, cost } = SAVED_DUEL_MODE[mode];
  return {
    title: 'Duel in progress',
    message: [
      `You have a duel in progress in ${name} against ${opponentName}${turn > 0 ? `, on turn ${turn}` : ''}. If you start another duel, you will lose that progress.`,
      cost,
    ],
  };
}
