import type { AIPlayer } from '../ai/AIPlayer';
import type { GameEvent } from '../engine/events';
import type { Game } from '../engine/Game';
import type { RngState } from '../engine/rng';
import type { CardDb, PlayerId } from '../engine/types';
import type { DeckCodeLevel } from './deckCodeDuel';
import { settleAbandonedDuel } from './Economy';
import type { Difficulty } from './Economy';
import type { PracticeSearchLevel } from './duelSetup';
import { rungSeed } from './gauntletSeed';
import type { LimitedDuelData } from './Limited';
import { isReplayLog, REPLAY_LOG_VERSION, replayDbStamp, replayGame, type ReplayDraft } from './Replay';
import type { OpenDuel, SavedDeck, SaveData } from './SaveManager';

/**
 * Resume a Duel (2.1): the one duel in progress, kept in its own storage slot.
 *
 * The slot holds the duel's inputs, exactly as a replay does (seed, decks,
 * every action so far), so resuming is replaying to the last action. It also
 * holds what a replay doesn't need: the launch, the deck as it was brought, the
 * AI's random streams and the History lines. It is written after every action,
 * outside SaveData, so a duel never rewrites the whole profile.
 *
 * `check` is a digest of the game at the last action. A build that replays the
 * actions to any other state can't continue the duel, so it is called off.
 * Comparing states rather than build or card stamps keeps a duel through every
 * update that didn't touch it.
 */
export const SAVED_DUEL_KEY = 'darlingblades.duel.v1';
const SAVED_DUEL_VERSION = 1 as const;

/** The part of a duel's launch that decides its mode, rival and brain. */
export interface SavedDuelLaunch {
  difficulty?: Difficulty;
  practiceLevel?: PracticeSearchLevel;
  opponentId?: string;
  gauntletRung?: number;
  deckOverride?: string[];
  oppDeckOverride?: string[];
  landReserveOverride?: [string[], string[]];
  seedOverride?: number;
  limited?: LimitedDuelData['limited'];
  story?: { runId: string; nodeId: string };
  deckCode?: { code: string; level: DeckCodeLevel; name?: string };
}

/** One History line, as the panel keeps it. */
export interface SavedHistoryLine {
  text: string;
  cardId?: string;
  heading?: boolean;
}

export interface SavedDuelTold {
  /** The History panel, newest first. */
  history: SavedHistoryLine[];
  /** Every time the Mandate changed hands, oldest first. */
  claims: { turn: number; to: PlayerId; reason: 'effect' | 'combat'; cards: string[] }[];
  /** Life each player has gained this turn, for the spells that count it. */
  lifeGained: [number, number];
}

export interface SavedDuel {
  v: typeof SAVED_DUEL_VERSION;
  launch: SavedDuelLaunch;
  /** The saved deck you brought, as it was then; null where the mode supplies the deck. */
  deck: SavedDeck | null;
  log: ReplayDraft;
  ai: RngState[];
  check: string;
  turn: number;
  /** What the duel screen has told the player so far. The game itself keeps none of it. */
  told: SavedDuelTold;
}

type SlotStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** FNV-1a over the whole state, hidden zones and random stream included. */
export function duelCheck(game: Game): string {
  const text = JSON.stringify(game.instanceState);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return `${text.length}.${h.toString(16)}`;
}

export function saveDuelRecord(from: {
  launch: SavedDuelLaunch;
  deck: SavedDeck | null;
  log: ReplayDraft;
  ai: AIPlayer;
  game: Game;
  told: SavedDuelTold;
}): SavedDuel {
  return {
    v: SAVED_DUEL_VERSION,
    launch: from.launch,
    deck: from.deck,
    log: from.log,
    ai: from.ai.rngStates?.() ?? [],
    check: duelCheck(from.game),
    turn: from.game.state.turn,
    told: from.told,
  };
}

/** Give a freshly built brain the random streams the saved one had. */
export function restoreAiStreams(ai: AIPlayer, saved: readonly RngState[]): void {
  ai.rngStates?.().forEach((stream, i) => {
    if (saved[i]) stream.splice(0, stream.length, ...saved[i]);
  });
}

/**
 * Play the saved actions back. Null when this build can't reach the state the
 * player left. The returned log carries this build's stamps: its actions have
 * just been shown to replay here, so the finished replay is valid here too.
 */
export function rebuildSavedDuel(
  saved: SavedDuel,
  db: CardDb,
): { game: Game; log: ReplayDraft; eventLog: GameEvent[] } | null {
  const log: ReplayDraft = { ...saved.log, v: REPLAY_LOG_VERSION, dbStamp: replayDbStamp(db), actions: saved.log.actions.slice() };
  try {
    const { game, eventLog } = replayGame({ ...log, result: 'loss', endedAt: 0, turns: 0 }, db);
    return duelCheck(game) === saved.check ? { game, log, eventLog } : null;
  } catch {
    return null;
  }
}

/** Whether `launch` asks for the very duel `saved` holds: the same rung, match or story node. */
export function isSavedDuel(saved: SavedDuel, launch: SavedDuelLaunch): boolean {
  const kept = saved.launch;
  if (kept.gauntletRung !== undefined) return launch.gauntletRung === kept.gauntletRung;
  if (kept.limited) return launch.limited?.runId === kept.limited.runId && launch.limited.matchIndex === kept.limited.matchIndex;
  if (kept.story) return launch.story?.runId === kept.story.runId && launch.story.nodeId === kept.story.nodeId;
  return false;
}

/**
 * Whether the profile still stands where the duel was left. A Gauntlet, Draft
 * or Story duel needs its run at that rung, match or node and the open-duel
 * mark; the others belong to no run.
 */
export function savedDuelFits(save: SaveData, saved: SavedDuel): boolean {
  const { gauntletRung, limited, story } = saved.launch;
  const open: OpenDuel | undefined = save.openDuel;
  if (gauntletRung !== undefined) {
    const run = save.gauntlet.run;
    return open?.mode === 'gauntlet' && open.rung === gauntletRung
      && run?.rung === gauntletRung && saved.log.seed === rungSeed(run.seed, gauntletRung);
  }
  if (limited) {
    const run = save.limited.activeRun;
    return open?.mode === 'limited' && open.runId === limited.runId && open.matchIndex === limited.matchIndex
      && run?.id === limited.runId && run.status === 'matches' && run.matchIndex === limited.matchIndex;
  }
  if (story) {
    const run = save.story.activeRun;
    return open?.mode === 'story' && open.runId === story.runId && open.nodeId === story.nodeId
      && run?.runId === story.runId && run.nodeId === story.nodeId;
  }
  return true;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseSavedDuel(raw: string): SavedDuel | null {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(value) || value.v !== SAVED_DUEL_VERSION || !isRecord(value.launch)) return null;
  const ok = isRecord(value.log)
    && isReplayLog({ ...value.log, result: 'loss', endedAt: 0, turns: 0 })
    && (value.deck === null || isRecord(value.deck))
    && Array.isArray(value.ai)
    && value.ai.every((s) => Array.isArray(s) && s.length === 4 && s.every((n) => typeof n === 'number'))
    && typeof value.check === 'string'
    && typeof value.turn === 'number'
    && isRecord(value.told)
    && [value.told.history, value.told.claims, value.told.lifeGained].every(Array.isArray);
  return ok ? (value as unknown as SavedDuel) : null;
}

/** What the last session left behind, for the launch notice. */
export type LeftDuel = { kind: 'loss'; mode: OpenDuel['mode'] } | { kind: 'calledOff' } | null;

/** The storage slot for the one duel in progress. */
export class SavedDuelSlot {
  private duel: SavedDuel | null = null;

  constructor(private readonly storage: SlotStorage, private readonly save: { readonly data: SaveData; readonly readOnly: boolean }) {}

  /** The duel that can be resumed now, if any. */
  get current(): SavedDuel | null {
    return this.duel && savedDuelFits(this.save.data, this.duel) ? this.duel : null;
  }

  /** False when the browser refused it: the slot then still holds an earlier action, or nothing. */
  write(duel: SavedDuel): boolean {
    if (this.save.readOnly) return false;
    try {
      const raw = JSON.stringify(duel);
      this.storage.setItem(SAVED_DUEL_KEY, raw);
      this.duel = JSON.parse(raw) as SavedDuel;
      return true;
    } catch {
      return false;
    }
  }

  clear(): void {
    this.duel = null;
    if (this.save.readOnly) return;
    try {
      this.storage.removeItem(SAVED_DUEL_KEY);
    } catch {
      // Storage is gone; a duel left behind no longer fits its run, or is one spare Practice duel.
    }
  }

  /**
   * On launch, before any scene can offer the same deal again: pick up the
   * duel the last session left. A run's duel that was never saved (an older
   * build, or storage that refused it) counts as a loss, as it always has. One
   * that was saved but can't be read is no fault of the player's, so it is
   * called off.
   */
  openSession(today: string): LeftDuel {
    if (this.save.readOnly) return null;
    let raw: string | null = null;
    try {
      raw = this.storage.getItem(SAVED_DUEL_KEY);
    } catch {
      // Treated as never saved.
    }
    if (raw !== null) {
      this.duel = parseSavedDuel(raw);
      if (!this.duel) {
        this.callOff();
        return { kind: 'calledOff' };
      }
      if (this.current) return null;
      this.clear();
    }
    const mode = settleAbandonedDuel(this.save.data, today);
    return mode ? { kind: 'loss', mode } : null;
  }

  /** Drop the duel without a result: its rung, match or node is still to play. */
  callOff(): void {
    delete this.save.data.openDuel;
    this.clear();
  }

  /** The player gave the duel up: a run's duel is a loss, and any other leaves no record. */
  giveUp(today: string): void {
    this.clear();
    settleAbandonedDuel(this.save.data, today);
  }
}
