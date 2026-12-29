import type { Action } from '../engine/actions';
import type { GameEvent } from '../engine/events';
import { Game } from '../engine/Game';
import type { CardDb, PlayerId } from '../engine/types';
import { RULES, type GameFormat, type ReserveFormat } from '../config/rules';

/**
 * Deterministic replays (1.2, plan-road-to-1.0 Feature 4's deferred slice).
 *
 * The engine's contract — (decklists, seed, action sequence) → an identical
 * state and event stream, every time — means a replay is nothing more than
 * the recorded inputs. This module is the Phaser-free core: the log shape
 * persisted in SaveData v20, the recorder helpers DuelScene drives at its
 * submit sites, and the pure replayer that the golden test and the viewer
 * both run. Card-rule drift is guarded by a content stamp over the card db:
 * a log recorded against different card definitions refuses to replay
 * (hard-refuse chosen over best-effort — a silently divergent replay is
 * worse than an honest "recorded on an older version" notice).
 */

// v14 records chosen loot discards, edict sacrifices, deferred trigger targets
// and indexed Duty actions. v15 (1.8.1) records each graveyard card a target or
// a Retell, Whispers or Preserve action names by its instance id as well as its
// position, and marks the 1.8.1 engine fixes (held triggers, Duties). A v6-v14
// log still replays: Game binds its position-only refs to the card at that
// position on submit, which is the card the original game chose. v16 (1.9)
// marks the 1.9 engine: a Foresee that finds an empty deck when it is offered
// still resolves the ops after it (rules.md, Foresee). A v15 log still replays,
// identically except through such a Foresee, where the recorded game dropped
// those ops. v16 also marks the 1.9 Empower fix (the owner's E5 ruling): an
// empowered permanent whose Empower targets have all left resolves; only the
// rider is lost (The Drowned Saint; Renenutet, Who Measures the Flood;
// Tidewalk Analyst). A log recorded before this fix replays
// differently: the recorded card went to the graveyard. v16 also carries
// Overcharge (1.9 A1.7): a token refused at the creature cap beside a token
// with its name now overcharges that token, so an older log replays
// differently wherever that happened. `tokenRefused` is derived into the
// returned eventLog like every engine event; ReplayLog remains action-only and
// its format is unchanged. v11 through v16 all map to rules revision 4.
// v17 (2.0, the train's one bump, plan-2.0 P16) records each game's starting
// life (`startingLife`), since 2.0 raises it from 20; a log without the field
// was recorded at 20 and replays at 20. v17 also marks the Mandate (Core Set
// II): only cards that claim it change play, and the db stamp already refuses
// a log recorded against other cards, so v17 still maps to rules revision 4.
// Story Mode duels (2.0) record `context.mode: 'story'` with `context.story`
// inside v17: the context is metadata the replayer never reads, so it needs no
// bump of its own. Story Mode's endless claimants (2.0, still inside v17,
// which has not shipped) may start with extra life (`lifeBonus`) or holding
// the Mandate (`mandateHolder`); both are game setup the replayer passes back
// to `new Game`, and a log without them is an ordinary game.
// Pearls (2.1) need no bump either: only cards that make or read a Pearl play
// differently, and the db stamp already refuses a log from before those cards.
// The Brass Court (2.2) needs none for the same reason: its `attachRig` action
// and its Salvage choice exist only for cards that print them. The Broken Sky
// (2.3) needs none either: `promoteFrom` exists only for cards with Promote.
export const REPLAY_LOG_VERSION = 17 as const;
/** Every log before v17 was recorded at this starting life. */
const LEGACY_REPLAY_STARTING_LIFE = 20;
/** Newest-first FIFO cap for SaveData.replays (mirrors limited.history's 20). */
export const REPLAY_CAP = 10;
const LEGACY_WARCHEST_FORMATS = new Set(['battle' + 'box', 'battle' + 'Box']);

/** Which Story Mode run and node a story duel was (labels only; the replayer ignores them). */
export interface StoryReplayContext {
  runId: string;
  characterId: string;
  act: number;
  nodeId: string;
  nodeKind: 'fight' | 'elite' | 'boss';
  /** Endless loop (0 inside an act). */
  endlessLoop: number;
}

export interface ReplayContext {
  mode: 'practice' | 'gauntlet' | 'limited' | 'story';
  /** Tower logs store the floor tier's base brain, not the avatar's old band. */
  difficulty: 'easy' | 'medium' | 'hard';
  /** Avatar id for gauntlet/practice-vs-avatar duels; null for plain AI. */
  opponentId: string | null;
  /** Display name at record time (persona/avatar names survive roster edits). */
  opponentName: string;
  gauntletRung: number | null;
  /** Present exactly on story duels (`mode: 'story'`). */
  story?: StoryReplayContext;
}

export interface ReplayLog {
  /** Numeric for legacy save fixtures; v6-v16 retain executable paths. */
  v: number;
  /** Card-db drift stamp (replayDbStamp) — replays refuse a different db. */
  dbStamp: string;
  seed: number;
  /** [human deck, AI deck] card-id lists, exactly as passed to `new Game`. */
  decks: [string[], string[]];
  /** Optional simulation override; absent logs reconstruct the shipped seven-card deal. */
  startingHandSize?: number;
  /** Each player's starting life. Always recorded from v17; absent means 20. */
  startingLife?: number;
  /** Extra starting life per seat (Story endless claimants); absent means none. */
  lifeBonus?: [number, number];
  /** The seat that began holding the Mandate (Story endless claimants); absent means unclaimed. */
  mandateHolder?: PlayerId;
  /** Present only for reserve-format logs. Classic logs retain their old shape. */
  format?: ReserveFormat;
  /** Ordered reserve payload reconstructed before replaying reserve choices. */
  landReserves?: [string[], string[]];
  /** Public command-zone assignment reconstructed before replaying Darling actions. */
  darlings?: [string | null, string | null];
  context: ReplayContext;
  /** Every successful `Game.submit`, in order, both seats. */
  actions: { p: PlayerId; a: Action }[];
  result: 'win' | 'loss';
  endedAt: number;
  turns: number;
}

/** A log being recorded: everything but the outcome fields. */
export type ReplayDraft = Omit<ReplayLog, 'result' | 'endedAt' | 'turns'>;

/**
 * Content stamp over the card db: card count + FNV-1a of the sorted-id
 * definition JSON. Any errata to a card definition (cost, stats, ops) changes
 * the stamp, so drifted replays fail closed instead of diverging silently.
 */
export function replayDbStamp(db: CardDb): string {
  const ids = Object.keys(db).sort();
  const str = JSON.stringify(ids.map((id) => db[id]));
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `${ids.length}.${h.toString(16).padStart(8, '0')}`;
}

export function startReplayDraft(init: {
  dbStamp: string;
  seed: number;
  decks: [string[], string[]];
  startingHandSize?: number;
  /** Defaults to the current `RULES.startingLife`, the total `new Game` uses. */
  startingLife?: number;
  lifeBonus?: [number, number];
  mandateHolder?: PlayerId;
  context: ReplayContext;
  format?: GameFormat;
  landReserves?: [string[], string[]];
  darlings?: [string | null, string | null];
}): ReplayDraft {
  const draft: ReplayDraft = {
    v: REPLAY_LOG_VERSION,
    dbStamp: init.dbStamp,
    seed: init.seed,
    decks: [init.decks[0].slice(), init.decks[1].slice()],
    startingLife: init.startingLife ?? RULES.startingLife,
    context: { ...init.context },
    actions: [],
  };
  if (init.startingHandSize !== undefined) draft.startingHandSize = init.startingHandSize;
  if (init.lifeBonus !== undefined && (init.lifeBonus[0] !== 0 || init.lifeBonus[1] !== 0)) {
    draft.lifeBonus = [init.lifeBonus[0], init.lifeBonus[1]];
  }
  if (init.mandateHolder !== undefined) draft.mandateHolder = init.mandateHolder;
  if (init.format === 'warchest') {
    if (!init.landReserves) throw new Error('Reserve replay drafts require landReserves.');
    draft.format = 'warchest';
    draft.landReserves = [init.landReserves[0].slice(), init.landReserves[1].slice()];
  } else if (init.format === 'darlings') {
    if (!init.landReserves) throw new Error('Darlings replay drafts require landReserves.');
    if (!init.darlings) throw new Error('Darlings replay drafts require darlings.');
    draft.format = 'darlings';
    draft.landReserves = [init.landReserves[0].slice(), init.landReserves[1].slice()];
    draft.darlings = [init.darlings[0], init.darlings[1]];
  }
  return draft;
}

/** The starting life a log's game was played at (20 for every log before v17). */
export function replayStartingLife(log: Pick<ReplayLog, 'startingLife'>): number {
  return log.startingLife ?? LEGACY_REPLAY_STARTING_LIFE;
}

/**
 * Whether a log's game opened with the coin-flip winner's play/draw choice.
 * The duel screen records that choice as its first action; the headless
 * runners deal straight to the mulligan. The choice draws no randomness, so
 * the log itself says which opening to build. Only a duel saved before its
 * first action (src/meta/savedDuel.ts) has none, and it is a duel screen's.
 */
export function replayPlayDrawChoice(log: Pick<ReplayLog, 'actions'>): boolean {
  return log.actions.length === 0 || log.actions[0].a.type === 'choosePlayDraw';
}

/** Record one successful submit. The action is deep-copied so later mutation
 *  of the caller's object can never corrupt the log. */
export function recordReplayAction(draft: ReplayDraft, p: PlayerId, a: Action): void {
  draft.actions.push({ p, a: structuredClone(a) });
}

/**
 * Roll back the last recorded action for the scene's one-deep Undo. Undo is
 * only offered while the last submit was the human's (it invalidates the
 * moment priority reaches the AI), so the tail is that action by contract;
 * the seat check makes a misuse a no-op instead of a corrupted log.
 */
export function undoReplayAction(draft: ReplayDraft, human: PlayerId): void {
  const tail = draft.actions[draft.actions.length - 1];
  if (tail && tail.p === human) draft.actions.pop();
}

export function finishReplay(
  draft: ReplayDraft,
  result: 'win' | 'loss',
  endedAt: number,
  turns: number,
): ReplayLog {
  return { ...draft, actions: draft.actions.slice(), result, endedAt, turns };
}

/** Newest-first push with the FIFO cap; returns a new array (save-friendly). */
export function pushReplay(replays: ReplayLog[], log: ReplayLog): ReplayLog[] {
  return [log, ...replays].slice(0, REPLAY_CAP);
}

export function canReplay(log: ReplayLog, db: CardDb): boolean {
  return (
    log.v >= 6 &&
    log.v <= REPLAY_LOG_VERSION &&
    log.dbStamp === replayDbStamp(db)
  );
}

/**
 * Re-run a recorded game to completion. Throws on db drift (see canReplay for
 * a graceful pre-check) and on any illegal recorded action.
 *
 * HONEST LIMIT: the stamp guards card-data drift, not engine-code drift. An
 * observable engine change bumps REPLAY_LOG_VERSION and new recordings use
 * that version. Legacy revision flags remain executable while their behavior
 * is compatible with the current engine.
 */
export function replayGame(log: ReplayLog, db: CardDb): { game: Game; eventLog: GameEvent[] } {
  if (!canReplay(log, db)) {
    if (log.v < 2 || log.v < REPLAY_LOG_VERSION) {
      throw new Error('This replay was recorded with an older replay version and cannot be replayed.');
    }
    if (log.v > REPLAY_LOG_VERSION) {
      throw new Error('This replay was recorded with a newer replay version and cannot be replayed.');
    }
    throw new Error('This replay was recorded on a different card database and cannot be replayed.');
  }
  const format = normalizeReplayFormat(log.format);
  if (log.format && !format) throw new Error('This replay uses an unsupported format.');
  if (format && !log.landReserves) {
    throw new Error('This reserve replay is missing its land-reserve payload.');
  }
  if (format === 'darlings' && !log.darlings) {
    throw new Error('This Darlings replay is missing its Darling payload.');
  }
  const game = new Game({
    decks: [log.decks[0].slice(), log.decks[1].slice()],
    seed: log.seed,
    db,
    // Legacy alternate Hauntlink casts carry their own unambiguous action
    // marker, so a current-version golden can still replay that old path.
    rulesRev: log.actions.some((step) => step.a.type === 'castSpell' && step.a.hauntlinked)
      ? 2
      : log.v >= 11 ? 4 : log.v >= 8 ? 3 : log.v >= 7 ? 2 : 1,
    ...(log.startingHandSize === undefined ? {} : { startingHandSize: log.startingHandSize }),
    startingLife: replayStartingLife(log),
    ...(log.lifeBonus === undefined ? {} : { lifeBonus: [log.lifeBonus[0], log.lifeBonus[1]] as [number, number] }),
    ...(log.mandateHolder === undefined ? {} : { startingMandateHolder: log.mandateHolder }),
    playDrawChoice: replayPlayDrawChoice(log),
    ...(format === 'warchest'
      ? {
          format,
          landReserves: [log.landReserves?.[0]?.slice() ?? [], log.landReserves?.[1]?.slice() ?? []],
        }
      : format === 'darlings'
        ? {
            format,
            landReserves: [log.landReserves?.[0]?.slice() ?? [], log.landReserves?.[1]?.slice() ?? []],
            darlings: [log.darlings?.[0] ?? null, log.darlings?.[1] ?? null],
          }
        : {}),
  });
  const eventLog: GameEvent[] = [...game.initialEvents];
  for (const step of log.actions) eventLog.push(...game.submit(step.p, step.a));
  return { game, eventLog };
}

/**
 * Shallow shape check for migration/normalization of persisted blobs. v2 logs
 * remain structurally valid so SaveData/SaveCode can preserve them while the
 * revision-specific replay paths execute them through the version gate below.
 */
export function isReplayLog(value: unknown): value is ReplayLog {
  if (!value || typeof value !== 'object') return false;
  const log = value as Partial<ReplayLog>;
  const rawFormat = (log as { format?: unknown }).format;
  const format = normalizeReplayFormat(rawFormat);
  const reserveShape = Array.isArray(log.landReserves) &&
    log.landReserves.length === 2 &&
    log.landReserves.every((r) => Array.isArray(r) && r.every((id) => typeof id === 'string'));
  const darlingShape = Array.isArray(log.darlings) &&
    log.darlings.length === 2 &&
    log.darlings.every((id) => id === null || typeof id === 'string');
  const startingHandSizeShape = log.startingHandSize === undefined ||
    (Number.isSafeInteger(log.startingHandSize) && log.startingHandSize > 0);
  const startingLifeShape = log.startingLife === undefined ||
    (Number.isSafeInteger(log.startingLife) && log.startingLife > 0);
  const lifeBonusShape = log.lifeBonus === undefined || (
    Array.isArray(log.lifeBonus) && log.lifeBonus.length === 2 &&
    log.lifeBonus.every((n) => Number.isSafeInteger(n) && n >= 0)
  );
  const mandateHolderShape = log.mandateHolder === undefined || log.mandateHolder === 0 || log.mandateHolder === 1;
  // v5 added the Darlings command-zone payload. Keep old blobs structurally
  // valid for save preservation and revision-specific replay.
  const currentPayloadShape = rawFormat === undefined
    ? log.landReserves === undefined && log.darlings === undefined
    : format === 'warchest'
      ? reserveShape && log.darlings === undefined
      : format === 'darlings'
        ? reserveShape && darlingShape
        : false;
  const legacyPayloadShape = (rawFormat === undefined && log.landReserves === undefined && log.darlings === undefined) ||
    (format !== undefined && reserveShape && log.darlings === undefined);
  // Every whole version from 2 to the current one is a known log; from v5 on
  // they share the current payload shape.
  const version = typeof log.v === 'number' && Number.isInteger(log.v) ? log.v : 0;
  const payloadShape = version >= 5 && version <= REPLAY_LOG_VERSION
    ? currentPayloadShape
    : legacyPayloadShape;
  const valid =
    version >= 2 && version <= REPLAY_LOG_VERSION &&
    typeof log.dbStamp === 'string' &&
    typeof log.seed === 'number' &&
    startingHandSizeShape &&
    startingLifeShape &&
    lifeBonusShape &&
    mandateHolderShape &&
    Array.isArray(log.decks) &&
    log.decks.length === 2 &&
    log.decks.every((d) => Array.isArray(d) && d.every((id) => typeof id === 'string')) &&
    !!log.context &&
    typeof log.context === 'object' &&
    storyContextShape(log.context) &&
    Array.isArray(log.actions) &&
    log.actions.every(
      (s) => !!s && typeof s === 'object' && (s.p === 0 || s.p === 1) && !!s.a && typeof s.a.type === 'string',
    ) &&
    (log.result === 'win' || log.result === 'loss') &&
    typeof log.endedAt === 'number' &&
    typeof log.turns === 'number'
    && payloadShape;
  if (valid && format && rawFormat !== format) (log as { format?: ReserveFormat }).format = format;
  return valid;
}

/** A story duel carries well-formed story labels; no other mode carries any. */
function storyContextShape(context: ReplayContext): boolean {
  const story = (context as { story?: unknown }).story;
  if (context.mode !== 'story') return story === undefined;
  if (!story || typeof story !== 'object') return false;
  const s = story as Partial<StoryReplayContext>;
  return typeof s.runId === 'string' && s.runId.length > 0
    && typeof s.characterId === 'string' && s.characterId.length > 0
    && Number.isSafeInteger(s.act) && (s.act as number) >= 1
    && typeof s.nodeId === 'string' && s.nodeId.length > 0
    && (s.nodeKind === 'fight' || s.nodeKind === 'elite' || s.nodeKind === 'boss')
    && Number.isSafeInteger(s.endlessLoop) && (s.endlessLoop as number) >= 0;
}

function normalizeReplayFormat(value: unknown): ReserveFormat | undefined {
  if (value === 'warchest' || value === 'darlings') return value;
  return typeof value === 'string' && LEGACY_WARCHEST_FORMATS.has(value) ? 'warchest' : undefined;
}
