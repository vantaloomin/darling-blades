import { DRAFT_PERSONAS } from '../data/draftPersonas';
import { CARD_DB } from '../data/catalog';
import { STARTER_DECKS, THEME_DECKS } from '../data/starterDecks';
import { convertUnmodifiedStarter } from './deckRepair';
import { grantDeckCards } from './Economy';
import { assignDraftPersonas } from './draftPicker';
import { dayStringFromTimestamp, freshDailyState } from './Quests';
import { DRAFT_PACKS, DRAFT_SEATS, freshLimitedState, type LimitedDeckStyle, type LimitedRun, type LimitedState } from './Limited';
import { isReplayLog, REPLAY_CAP, type ReplayLog } from './Replay';
import { normalizeDarlingsFields } from './darlings';
import { parseVariantKey, PLAIN_VARIANT, variantKey } from './variants';
import { CARD_BACKS, PLAYMATS, cosmeticById, isCardBackFinish, isKnownCosmeticId, isKnownFinishKey, type CardBackFinish } from './cosmetics';
import { freshDeckWins, normalizeDeckWins, type DeckWinsSave } from './deckWins';
import { normalizeStatsNoticeVersion } from './statsNotice';
import { DEFAULT_TEXT_SCALE, normalizeHighContrast, normalizeTextScale } from './accessibilitySettings';
import { DEFAULT_SOUND_STYLE, normalizeSoundStyle, type SoundStyle } from './soundStyle';
import { freshStoryState, normalizeStoryState, type StoryState } from './story/storyState';

export const CURRENT_SAVE_VERSION = 42 as const;

/** The theme deck whose 1.9.1 list upgrade the v36 -> v37 step back-grants. */
export const HOOVES_AND_FIRE_DECK_ID = 'theme-first-dawn';
/**
 * The cards PR #578 (1.9.1) added to Hooves and Fire, one copy each: Ember-Crest
 * Tyrant (replacing Rage-Kin Brawler), Fern-Crown Tyrant (replacing Blaze-Crest
 * Tyrant) and Oru, the Tyrant Queen (replacing one Horn-Crest Charger).
 */
export const HOOVES_AND_FIRE_1_9_1_ADDS: readonly string[] = [
  'fd-ember-crest-tyrant',
  'fd-fern-crown-tyrant',
  'fd-oru-tyrant-queen',
];

/** The cards the 2.2 list changes added to four shop decks, which the v41 -> v42 step gives earlier buyers. */
export const SHOP_DECK_2_2_ADDS: Readonly<Record<string, readonly string[]>> = {
  'theme-ragnarok': [
    'in-doom-bolt', 'in-doom-bolt', 'in-doom-bolt', 'in-reapers-due', 'in-reapers-due', 'gk-nyx', 'gk-nyx',
  ],
  'theme-celtic-fae': [
    'cf-bog-banshee', 'cf-bog-banshee', 'cf-bog-banshee', 'cf-bog-banshee',
    'cf-bean-sidhe-keening', 'cf-bean-sidhe-keening', 'cf-bean-sidhe-keening',
    'dt-apple-of-endless-sleep', 'dt-apple-of-endless-sleep', 'dt-apple-of-endless-sleep',
    'dt-thorn-fairy-uninvited', 'dt-thorn-fairy-uninvited', 'cf-clouded-memory', 'cf-clouded-memory',
  ],
  'theme-drowned-deep': [
    'dd-wharf-rat', 'dd-wharf-rat', 'dd-wharf-rat', 'dd-wharf-rat',
    'dd-drowned-lighthouse-keeper', 'dd-drowned-lighthouse-keeper',
    'dd-drowned-fisherman', 'dd-drowned-fisherman',
  ],
  'darlings-aine': [
      'rg-valkyrie-scout', 'gk-nike', 'rg-dawn-valkyrie', 'gk-eos', 'bk-foxfire-priestess',
      'rg-valkyrie-vanguard', 'rg-idun', 'bk-deerkin-grovekeeper', 'rg-elder-jotun', 'gk-artemis',
      'tk-other-menghuo', 'rg-jotun-warleader', 'rg-jotun-earthshaker', 'rg-great-stag', 'ar-siege-juggernaut',
      'en-wings-of-dawn', 'so-stampede-season', 'cf-tithe-of-seasons', 'gk-hestia', 'gk-demeter',
  ],
};

const LEGACY_WARCHEST_FORMAT = 'battle' + 'box';

/**
 * Every deck the game can GRANT, and therefore every deck the retirement
 * migration may auto-convert. Both lists carry `reserveCards` + `landReserve`;
 * a player-created deck has no shipped source, so it never matches.
 */
const GRANTED_DECKS = [...STARTER_DECKS, ...THEME_DECKS];

/** When an empty blocking step needs a second confirmation. */
export type ConfirmNoBlockSetting = 'always' | 'lethal' | 'off';

/**
 * A Tower rung or Limited match whose deal the player has already seen but
 * whose result is not yet recorded. Both modes deal a fixed seed per rung or
 * match, so a duel left by closing the app would otherwise replay the same
 * deal with the opponent's cards known. The next launch counts it as a loss
 * (settleAbandonedDuel). v38 addition.
 */
export type OpenDuel =
  | { mode: 'gauntlet'; rung: number; difficulty: 'easy' | 'medium' | 'hard' }
  | {
      mode: 'limited';
      runId: string;
      matchIndex: number;
      difficulty: 'easy' | 'medium' | 'hard';
      deckStyle: LimitedDeckStyle;
    }
  /** A Story Mode duel: the run and the duel node it was launched at (docs/plan-story-mode.md). */
  | { mode: 'story'; runId: string; nodeId: string; difficulty: 'easy' | 'medium' | 'hard' };

const DIFFICULTIES: readonly unknown[] = ['easy', 'medium', 'hard'];
const DECK_STYLES: readonly unknown[] = ['mono', 'dual', 'other'];

/** Keep a stored open-duel record only when every field is well formed. */
export function normalizeOpenDuel(raw: unknown): OpenDuel | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const o = raw as Record<string, unknown>;
  if (!DIFFICULTIES.includes(o.difficulty)) return undefined;
  const difficulty = o.difficulty as OpenDuel['difficulty'];
  if (o.mode === 'gauntlet' && Number.isInteger(o.rung) && (o.rung as number) >= 1) {
    return { mode: 'gauntlet', rung: o.rung as number, difficulty };
  }
  if (
    o.mode === 'limited'
    && typeof o.runId === 'string'
    && Number.isInteger(o.matchIndex)
    && (o.matchIndex as number) >= 0
    && DECK_STYLES.includes(o.deckStyle)
  ) {
    return {
      mode: 'limited',
      runId: o.runId,
      matchIndex: o.matchIndex as number,
      difficulty,
      deckStyle: o.deckStyle as LimitedDeckStyle,
    };
  }
  if (
    o.mode === 'story'
    && typeof o.runId === 'string' && o.runId !== ''
    && typeof o.nodeId === 'string' && o.nodeId !== ''
  ) {
    return { mode: 'story', runId: o.runId, nodeId: o.nodeId, difficulty };
  }
  return undefined;
}

/** Active gauntlet run state; null when no run is in progress. */
export interface GauntletState {
  /**
   * 1-based current rung + the run's fixed RNG seed. Every duel in the run
   * derives its per-rung seed from `seed` (src/meta/gauntletSeed.ts), so a run
   * is fully reproducible and two runs with different seeds diverge — "every
   * playthrough is different". The seed is chosen once, when the run begins.
   */
  run: {
    rung: number;
    startedAt: number;
    seed: number;
    /** v22 migration stamps legacy runs 0/0; the later tower UI stamps new runs. */
    rosterDay?: number;
    rosterSeed?: number;
  } | null;
  bestRung: number; // highest rung ever cleared
  completions: number; // full gauntlet clears
  clearStyles: GauntletClearStyles;
}

export interface GauntletClearStyles {
  monoColor: number;
  dualColor: number;
}

export interface AchievementState {
  unlocked: string[];
  claimed: string[];
  /**
   * Trophy Hall showcase: claimed achievement ids pinned to the Profile, in
   * pin order, capped at three (pinning a fourth evicts the oldest). v31.
   */
  pinned: string[];
}

/**
 * Account-level cosmetic state. This used to carry `cardBack` and `playmat`
 * too; v33 moved style onto the deck you built (`SavedDeck.cardBack` /
 * `SavedDeck.playmat`, below) and left the account pair unreachable, and v35
 * removed them. `normalizeCosmetics` drops the dead keys on load, so a v34 blob
 * that still carries them comes back with `owned` alone.
 *
 * The two removed names were IDENTICAL to the live per-deck fields on
 * `SavedDeck`, so anything touching this shape anchors on `CosmeticsSave`, not
 * on the field name. The per-deck pair is the 1.6.3 Style feature and is
 * untouched. There is no account-level fallback and never was one after v33:
 * the single deckless surface, Pack Opening, reads the ACTIVE DECK's back and
 * says why in `resolveCardBackTexture`.
 */
export interface CosmeticsSave {
  /** Granted non-default ids only. Default-unlock entries are always owned. */
  owned: string[];
  /** Card back finishes bought with gold, as `finishKey` writes them (`<back id>|<finish>`). v41 addition. */
  finishes: string[];
}

export interface DailyQuestSave {
  id: string;
  progress: number;
  target: number;
  rewardGold: number;
  claimed: boolean;
}

export interface DailyState {
  day: string; // YYYY-MM-DD local calendar day for the active quest set
  quests: DailyQuestSave[];
  rerollsUsed: number;
  streak: {
    count: number;
    lastWinDay: string | null; // streak advances only from the first win on a day
  };
}

export interface SavedDeck {
  id: string;
  name: string;
  cards: string[];
  /** Per-deck hero card art for the commander portrait. `null` = auto/default. v15 addition. */
  heroCardId: string | null;
  /** Per-basic land art styles. `null` or a missing key = default art. v22 addition. */
  landStyle: LandStyleMap | null;
  /** Rules format metadata. v23 addition. */
  format?: 'constructed' | 'darlings' | 'warchest';
  /** Selected Darling card, only meaningful for the Darlings format. v23 addition. */
  darlingId?: string | null;
  /** Per-deck reserve land list for reserve formats. v23 addition. */
  landReserve?: string[] | null;
  /** Positional treatment pins. `variantPins[i]` belongs to `cards[i]`; null = Auto. v23 addition. */
  variantPins?: Array<string | null>;
  /**
   * Per-deck card back. `null` equips the catalog default. v33 addition,
   * alongside `playmat`: style became a property of the deck you built, not
   * the account.
   *
   * These do NOT fall back to `CosmeticsSave.cardBack`. An earlier version of
   * this comment said they did, and said deckless contexts kept using the
   * account pick; `PackOpeningScene.resolveCardBackTexture` reads the ACTIVE
   * DECK and documents why the account value is unusable.
   */
  cardBack?: string | null;
  /** The finish on this deck's card back; `null` is the plain back. v41 addition. */
  cardBackFinish?: CardBackFinish | null;
  /** Per-deck playmat. `null` equips the catalog default. v33 addition. */
  playmat?: string | null;
}

export const BASIC_LAND_IDS = [
  'land-plains',
  'land-island',
  'land-swamp',
  'land-mountain',
  'land-forest',
] as const;
export type BasicLandId = (typeof BASIC_LAND_IDS)[number];

export const LAND_STYLE_IDS = ['base', 'ragnarok', 'celtic-fae', 'dark-tales'] as const;
export type LandStyleId = (typeof LAND_STYLE_IDS)[number];
export type LandStyleMap = Partial<Record<BasicLandId, LandStyleId>>;

export interface PremiumWeekState {
  week: number;
  entries: number;
}

/**
 * What a Premium draft's grant did, kept so the Limited deck builder can show
 * its note ("You drafted 45 cards. N have been added to your collection, and M
 * were duplicates that were converted to G gold.") on every Deck Builder
 * visit during the run's Build step, not only the one that follows the draft. The grant's per-card result exists only at
 * the moment the draft completes, and the conversions depend on what the
 * collection held then, so it cannot be recomputed later. v36 addition (plan
 * 1.9 I7).
 *
 * Belongs to one run: it is kept only while the active run is the Premium run
 * `runId` names, and dropped on the first load after that run ends. The four
 * counts mirror `PremiumGrantSummary` (src/meta/Limited.ts) field for field, so a stored
 * value can be handed straight to `premiumGrantNote`.
 *
 * In memory the field outlives its run until the next load (retiring or
 * finishing a run does not clear it), so readers never use
 * `limited.premiumGrant` directly: they call `storedPremiumGrant`, which
 * applies the same rule as the migration.
 */
export interface PremiumDraftGrant {
  /** The `LimitedRun.id` of the Premium run whose draft this grant paid out. */
  runId: string;
  /** Cards the player drafted, `added + converted`. */
  drafted: number;
  /** Copies the collection kept. */
  added: number;
  /** Plain copies past the playset, converted to gold instead. */
  converted: number;
  /** The gold those conversions paid. */
  gold: number;
}

export { DEFAULT_TEXT_SCALE, TEXT_SCALES, normalizeHighContrast, normalizeTextScale } from './accessibilitySettings';

export interface SaveData {
  version: typeof CURRENT_SAVE_VERSION;
  createdAt: number;
  gold: number;
  collection: Record<string, number>; // cardId -> copies owned (aggregate across variants)
  /**
   * cardId -> variantKey (`${frame}|${holo}|${treatment}`, src/meta/variants.ts) -> count.
   * Invariant: per-card variant counts sum to `collection[cardId]`.
   */
  collectionVariants: Record<string, Record<string, number>>;
  /** Player-chosen collection display treatment by card id. v25 addition. */
  pinnedVariants: Record<string, string>;
  decks: SavedDeck[];
  activeDeckId: string | null;
  starterChosen: string | null;
  /**
   * Legacy/default player-chosen hero card. Deck-specific `SavedDeck.heroCardId`
   * takes precedence; this remains as a fallback for older choices and the
   * Collection-scene default hero action.
   */
  heroCardId: string | null;
  /**
   * Player-chosen PREMIUM hero portrait (src/data/heroes.ts) — a bespoke,
   * non-card illustration unlocked only by owning its theme deck. Takes
   * precedence over the fallback `heroCardId` in the duel unless the active
   * saved deck has its own `SavedDeck.heroCardId`. `null` = none selected.
   * v9 addition.
   */
  heroPortraitId: string | null;
  /**
   * Whether the optional first-launch tutorial has been completed OR skipped
   * (both set it true — see docs/plan-road-to-1.0.md Feature 1). v10 addition;
   * a fresh save is `false`, and any player with a win/loss record is coerced
   * `true` on migration so genre veterans never see it.
  */
  tutorialDone: boolean;
  /** Darlings command-zone format explainer dismissed by this profile. v26 addition. */
  darlingsTutorialSeen: boolean;
  /** The one-time free Zhou Yu Darlings precon has been claimed. v26 extension. */
  darlingsFreeDeckClaimed: boolean;
  /** Canonical JSON snapshot of flagged deck ids acknowledged by the player. v27 addition. */
  deckRepairNoticeAck: string;
  /**
   * Road-to-1.0 achievements. Unlocks are recomputed from durable save/card-db
   * state by src/meta/Achievements.ts; claimed is separate so migrated/imported
   * saves do not silently consume rewards. v11 addition.
   */
  achievements: AchievementState;
  /** Account-level presentation choices. v32 addition. */
  cosmetics: CosmeticsSave;
  /**
   * Road-to-1.0 daily quests and win streaks. Three quests are rolled per local
   * calendar day with three total rerolls; the streak advances only when the
   * player wins at least one duel that day. v13 addition.
   */
  daily: DailyState;
  /**
   * Road-to-1.0 Limited mode. Free-run cards are ephemeral; Premium Draft's 45
   * human picks enter the collection on draft completion. Active run state,
   * compact history, and best records persist. v14 addition; Premium fields
   * v18, weekly allowance v19, the stored Premium grant note v36.
   * `premiumGrant` is present only while a Premium run's note can be shown
   * (see `PremiumDraftGrant`); absent means no note.
   */
  limited: LimitedState & { premiumWeek: PremiumWeekState; premiumGrant?: PremiumDraftGrant };
  /**
   * Deterministic replays: the last few completed duels as recorded input
   * logs (seed + decks + action stream — src/meta/Replay.ts), newest first,
   * capped at REPLAY_CAP. v20 addition.
   */
  replays: ReplayLog[];
  stats: {
    wins: number;
    losses: number;
    /** Wins and losses by AI level. Expert and Master (Practice only) are a v39 addition. */
    byDifficulty: Record<'easy' | 'medium' | 'hard' | 'expert' | 'master', { w: number; l: number }>;
    packsOpened: number;
    lastWinDay: string | null; // YYYY-MM-DD of last first-win-of-day bonus
  };
  /** What the player's decks have won with, by Darling and by set (src/meta/deckWins.ts). v41 addition. */
  deckWins: DeckWinsSave;
  /** The free Base Set pack for a new player's first win. v40 addition; `opened` for a save that already had a win. */
  firstWinPack: 'locked' | 'ready' | 'opened';
  gauntlet: GauntletState;
  /** The Tower or Limited duel in progress, if any (see `OpenDuel`). v38 addition. */
  openDuel?: OpenDuel;
  /**
   * Story Mode: unlocks, run counts, wins, exactly-once reward keys and the
   * run in progress (src/meta/story/storyState.ts). v38 addition, in the same
   * v37 -> v38 step as `openDuel` (the 2.0 train's one save bump, plan-2.0 P10).
   */
  story: StoryState;
  settings: {
    /** The sound effects' level, 0 to 1. It covered the music too until v40. */
    volume: number;
    /** The music's own level, 0 to 1. v40 addition. */
    musicVolume: number;
    sfxOn: boolean;
    musicOn: boolean;
    animations: 'full' | 'reduced' | 'off';
    /** Hard-coded 16:9 render resolution (720p/1080p/1440p); no "auto" (v5). */
    renderScale: 1 | 1.5 | 2;
    autoSkip: boolean;
    /**
     * One shared policy for the two-tap "arm → confirm" guard on maximal-cost
     * destructive actions (concede, gauntlet abandon, shard/sell). v7 addition;
     * defaults on so an accidental tap can never fire the action outright.
     */
    confirmDestructive: boolean;
    /**
     * Explain a card's keywords beside it: the keyword guide in the
     * Collection, Deck Builder and Shop, and the reminder lines in the draft's
     * and the duel's side panels. Card faces never carry them. v8 addition; defaults on.
     */
    keywordReminders: boolean;
    /**
     * Empty blocks state their incoming damage. This decides whether submitting
     * one needs a second press: every time, only when lethal, or never.
     * v24 addition.
     */
    confirmNoBlock: ConfirmNoBlockSetting;
    /**
     * Restore the pre-carry click-to-cast: an untargeted spell resolves on
     * the click instead of lifting a carried card. v30 addition; defaults
     * off so carry-cast is the shipped feel.
     */
    instantCast: boolean;
    /**
     * Ending your turn with an unplayed land drop takes a second press. In a
     * reserve format the lands live in the Warchest instead of your hand, so
     * nothing on the board reminds you the drop is still there and it is easy
     * to skip a turn's land by accident (player report 2026-08-25). v34
     * addition; defaults on.
     */
    confirmLandDrop: boolean;
    /**
     * Whether this profile contributes anonymous aggregate play statistics.
     * v35 addition; defaults ON for a fresh save AND for a migrated one (owner
     * decision 1 of the telemetry rollout). The signals gate re-reads it at
     * every send (src/net/signalsGate.ts); the Settings row and the first-run
     * notice edit it; an import can turn it off but never on
     * (`withDeviceStatsChoice`).
     */
    shareAnonStats: boolean;
    /**
     * The last version of the anonymous-stats notice this profile was shown.
     * v35 addition; `0` for a fresh save AND for every migrated save, so every
     * player is TOLD before anything is sent rather than having collection
     * start silently. Owner ruling 2026-09-17: show the notice to all players
     * unless we can verify they have seen it, and the only proof is this stamp.
     * (The first draft started a fresh save already-notified on the grounds
     * that "the first-run flow covers it"; no first-run flow mentions stats.) The
     * client shows the notice while this is below `STATS_NOTICE_VERSION` and
     * then stamps it, so a later change to the fields sent re-arms the notice
     * by bumping the constant, with no further save bump. A number rather
     * than a boolean by owner ruling 2026-09-10: the privacy policy promises
     * that re-notification. Garbage normalizes to `0`: not-yet-notified is
     * the safe reading, because showing the notice twice costs far less than
     * never showing it.
     */
    statsNoticeVersion: number;
    /**
     * Text size, as a multiple of the base type scale. v36 addition; defaults
     * to 1. Stored as a number rather than a union so the allowed sizes
     * (`TEXT_SCALES`) can change without a save bump: every load snaps the
     * stored value onto the list with `normalizeTextScale`.
     */
    textScale: number;
    /** High-contrast palette. v36 addition; defaults off. */
    highContrast: boolean;
    /**
     * Classic (procedural) or New (recorded CC0 samples and music loops) sound.
     * v38 addition, riding the 2.0 train's one save bump; defaults to Classic
     * for fresh and migrated saves alike. Garbage normalizes to Classic.
     */
    soundStyle: SoundStyle;
  };
}

/** Default render resolution for a fresh save / a coerced legacy 'auto'. */
const DEFAULT_RENDER_SCALE = 2; // 1440p (user-directed 2026-07-12); lite caps to 1

/** The gauntlet defaults spread into any save that lacks them. */
export function freshGauntlet(): GauntletState {
  return { run: null, bestRung: 0, completions: 0, clearStyles: freshGauntletClearStyles() };
}

export function freshGauntletClearStyles(): GauntletClearStyles {
  return { monoColor: 0, dualColor: 0 };
}

export function freshAchievements(): AchievementState {
  return { unlocked: [], claimed: [], pinned: [] };
}

export function freshCosmetics(): CosmeticsSave {
  return { owned: [], finishes: [] };
}

export function freshSave(now: number): SaveData {
  return {
    version: CURRENT_SAVE_VERSION,
    createdAt: now,
    gold: 0,
    collection: {},
    collectionVariants: {},
    pinnedVariants: {},
    decks: [],
    activeDeckId: null,
    starterChosen: null,
    heroCardId: null,
    heroPortraitId: null,
    tutorialDone: false,
    darlingsTutorialSeen: false,
    darlingsFreeDeckClaimed: false,
    deckRepairNoticeAck: '[]',
    achievements: freshAchievements(),
    cosmetics: freshCosmetics(),
    deckWins: freshDeckWins(),
    daily: freshDailyState(dayStringFromTimestamp(now)),
    limited: { ...freshLimitedState(), premiumWeek: { week: 0, entries: 0 } },
    replays: [],
    stats: {
      wins: 0,
      losses: 0,
      byDifficulty: { easy: { w: 0, l: 0 }, medium: { w: 0, l: 0 }, hard: { w: 0, l: 0 }, expert: { w: 0, l: 0 }, master: { w: 0, l: 0 } },
      packsOpened: 0,
      lastWinDay: null,
    },
    firstWinPack: 'locked',
    gauntlet: freshGauntlet(),
    story: freshStoryState(),
    settings: {
      volume: 0.8,
      musicVolume: 0.8,
      sfxOn: true,
      musicOn: true,
      animations: 'full',
      renderScale: DEFAULT_RENDER_SCALE,
      autoSkip: false,
      confirmDestructive: true,
      keywordReminders: true,
      confirmNoBlock: 'lethal',
      instantCast: false,
      confirmLandDrop: true,
      shareAnonStats: true,
      // Not yet notified. A new player is told exactly as an existing one is:
      // the only proof that anyone has seen the notice is the stamp the UI
      // writes after showing it (owner ruling 2026-09-17).
      statsNoticeVersion: 0,
      textScale: DEFAULT_TEXT_SCALE,
      highContrast: false,
      soundStyle: DEFAULT_SOUND_STYLE,
    },
  };
}

/**
 * Both local storage and save codes must be usable by the first achievement
 * sync, before any scene has a chance to repair a profile. Walk only fields
 * declared by the fresh profile, never arbitrary extra keys in the input.
 * Deck, replay and story normalization remains the migration's job.
 */
export function hasCompleteSaveShape(save: SaveData, source?: Record<string, unknown>): boolean {
  if (save.version !== CURRENT_SAVE_VERSION || !matchesProfile(save, freshSave(0))) return false;
  // A current profile should never silently lose a deck during normalization.
  // Deck legality and ownership still belong to the builder's repair flow.
  const decks = source?.version === CURRENT_SAVE_VERSION ? source.decks : save.decks;
  if (!Array.isArray(decks) || !decks.every((deck) => isRecord(deck)
    && typeof deck.id === 'string' && typeof deck.name === 'string' && stringList(deck.cards))) return false;
  const tower = save.gauntlet.run;
  return save.story.unlockedCharacterIds.length > 0
    && (!tower || [tower.rung, tower.startedAt, tower.seed].every(Number.isFinite))
    && stringList(save.achievements.unlocked) && stringList(save.achievements.claimed)
    && stringList(save.achievements.pinned)
    && validLimitedRun(save.limited.activeRun)
    && save.limited.history.every((entry) => isRecord(entry) && (entry.mode === 'draft' || entry.mode === 'sealed'))
    && Object.values(save.collection).every(Number.isFinite)
    && Object.values(save.collectionVariants).every((counts) => isRecord(counts) && Object.values(counts).every(Number.isFinite));
}

function stringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

/** Validate the containers read when resuming a draft or settling a match. */
function validLimitedRun(run: LimitedRun | null): boolean {
  if (run === null) return true;
  if (run.mode !== 'draft' || typeof run.id !== 'string' || !['draft', 'build', 'matches'].includes(run.status)
    || ![run.seed, run.startedAt, run.wins, run.losses, run.matchIndex].every(Number.isFinite)
    || !stringList(run.pool) || !stringList(run.deck)
    || !Array.isArray(run.opponentSeeds) || !run.opponentSeeds.every(Number.isFinite)
    || !Array.isArray(run.opponentDecks) || !run.opponentDecks.every(stringList)) return false;
  const draft = run.draft;
  if (!draft) return run.status !== 'draft';
  const seats = (rows: unknown) => Array.isArray(rows) && rows.length === DRAFT_SEATS && rows.every(stringList);
  return stringList(draft.personaIds) && seats(draft.picks) && seats(draft.currentPacks)
    && Array.isArray(draft.packs) && draft.packs.length === DRAFT_PACKS && draft.packs.every(seats)
    && [draft.seed, draft.packIndex, draft.pickIndex].every(Number.isFinite)
    && typeof draft.completed === 'boolean' && validDraftVariants(draft);
}

/** Premium variants travel with the cards, including on the next pack change. */
function validDraftVariants(draft: NonNullable<LimitedRun['draft']>): boolean {
  const { packVariants, currentPackVariants, pickVariants } = draft;
  if (!packVariants && !currentPackVariants && !pickVariants) return true;
  const aligned = (row: unknown, cards: string[]) => Array.isArray(row) && row.length === cards.length
    && row.every((v) => isRecord(v) && typeof v.frame === 'string' && typeof v.holo === 'string');
  const round = (rows: unknown, packs: string[][]) => Array.isArray(rows) && rows.length === packs.length
    && rows.every((row, seat) => aligned(row, packs[seat]));
  return aligned(pickVariants, draft.picks[0]) && round(currentPackVariants, draft.currentPacks)
    && Array.isArray(packVariants) && packVariants.length === draft.packs.length
    && packVariants.every((rows, i) => round(rows, draft.packs[i]));
}

function matchesProfile(value: unknown, expected: unknown, key?: string): boolean {
  if (expected === null) {
    // A run or daily challenge can be in progress. Other nullable defaults
    // are the selected ids and day strings.
    if (value === null) return true;
    return key === 'run' || key === 'activeRun' || key === 'daily' ? isRecord(value) : typeof value === 'string';
  }
  if (Array.isArray(expected)) {
    // Daily quests have a populated template. Empty lists have no template.
    return Array.isArray(value) && (!expected.length || value.every((item) => matchesProfile(item, expected[0])));
  }
  if (isRecord(expected)) {
    return isRecord(value) && Object.entries(expected).every(([field, sample]) =>
      Object.hasOwn(value, field) && matchesProfile(value[field], sample, field));
  }
  return typeof expected === 'number' ? Number.isFinite(value) : typeof value === typeof expected;
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const KEY = 'darlingblades.save.v1';
// The game was renamed WaifuTCG → Darling Blades. Read the legacy key once so
// an existing save (collection / gold / gauntlet progress) survives the rename;
// the next flush rewrites it under KEY. The `.v1` suffix is a slot name, not a
// schema version — schema versioning lives inside the blob (`SaveData.version`).
const LEGACY_KEY = 'waifutcg.save.v1';

/**
 * The storage slot that keeps the last save blob the game could not read, so
 * a damaged save, or one a migration bug threw on, is never simply written
 * over by the fresh save that replaces it. Verified on load so the blob can
 * still be recovered by hand.
 */
export const UNREADABLE_SAVE_KEY = 'darlingblades.save.unreadable';

/**
 * What the load found, for the boot layer.
 *
 * - `ok`: a save loaded, or there was none (a first launch).
 * - `recovered`: a save was there but could not be read. It was copied to
 *   `UNREADABLE_SAVE_KEY` and play continues on a fresh save.
 * - `unavailable`: storage could not be read. The slot may contain a save.
 * - `backup-failed`: a copy of an unreadable save could not be verified.
 *   Leave the original in place and offer its raw contents for download.
 * - `newer`: the save was written by a newer build than this one (a rollback,
 *   an old cached tab, an older desktop install). Nothing may be written,
 *   because this build would replace the newer save with a fresh one; the boot
 *   layer stops and says so.
 */
export type SaveLoadStatus = 'ok' | 'recovered' | 'newer' | 'unavailable' | 'backup-failed';

type LoadResult = { data: SaveData; status: SaveLoadStatus; unbackedSave?: string; firstLaunch?: boolean };

/**
 * Single versioned JSON blob in localStorage; debounced writes. A missing save
 * starts fresh. An unreadable one starts fresh only after a copy is verified.
 * An unresolved load makes this manager read-only (see `SaveLoadStatus`).
 * Storage is injected so tests run headless with a plain object.
 */
/**
 * Top a save that owns a shop deck up to the cards the deck later gained. The
 * collection alone changes: the player's saved list may be one they edited.
 */
function grantToDeckOwners<T extends Record<string, unknown>>(save: T, deckId: string, adds: readonly string[]): T {
  if (!Array.isArray(save.decks) || !(save.decks as Array<{ id?: unknown }>).some((deck) => deck.id === deckId)) return save;
  const granted = {
    ...save,
    collection: { ...((save.collection ?? {}) as Record<string, number>) },
    collectionVariants: Object.fromEntries(
      Object.entries((save.collectionVariants ?? {}) as Record<string, Record<string, number>>)
        .map(([id, perCard]) => [id, { ...perCard }]),
    ),
  };
  grantDeckCards(granted as unknown as SaveData, CARD_DB, adds);
  return granted;
}

export class SaveManager {
  readonly data: SaveData;
  /** What the load found. Read once at boot. */
  readonly loadStatus: SaveLoadStatus;
  /** Available only when the original could not be safely set aside. */
  readonly unbackedSave: string | null;
  /** No save was in the slot: this device's first launch, so defaults may still follow the device. */
  readonly firstLaunch: boolean;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private writeFailure: 'none' | 'pending' | 'reported' = 'none';
  private writeFailureHandler: (() => void) | null = null;
  /**
   * Called once on a failed write. Settling an abandoned duel can write
   * before boot installs the handler, so deliver any pending failure then.
   */
  set onWriteFailure(handler: (() => void) | null) {
    this.writeFailureHandler = handler;
    if (this.writeFailure === 'pending') this.reportWriteFailure();
  }

  get onWriteFailure(): (() => void) | null {
    return this.writeFailureHandler;
  }

  constructor(
    private readonly storage: StorageLike,
    now = Date.now(),
  ) {
    const loaded = this.load(now);
    this.data = loaded.data;
    this.loadStatus = loaded.status;
    this.unbackedSave = loaded.unbackedSave ?? null;
    this.firstLaunch = loaded.firstLaunch ?? false;
  }

  /** Refuse every write until we know it is safe to replace the slot. */
  get readOnly(): boolean {
    return this.loadStatus !== 'ok' && this.loadStatus !== 'recovered';
  }

  private load(now: number): LoadResult {
    let raw: string | null;
    try {
      raw = this.storage.getItem(KEY) ?? this.storage.getItem(LEGACY_KEY);
    } catch {
      return { data: freshSave(now), status: 'unavailable' };
    }
    if (raw === null) return { data: freshSave(now), status: 'ok', firstLaunch: true };
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return this.recoverUnreadable(raw, now);
    }
    const version = isRecord(parsed) ? parsed.version : undefined;
    if (typeof version === 'number' && Number.isInteger(version) && version > CURRENT_SAVE_VERSION) {
      return { data: freshSave(now), status: 'newer' };
    }
    // migrate() starts fresh for any version it does not know, so only a
    // version it walks is handed to it; anything else is unreadable.
    if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
      return this.recoverUnreadable(raw, now);
    }
    try {
      const source = parsed as Record<string, unknown>;
      const data = this.migrate(source, now);
      if (!hasCompleteSaveShape(data, source)) return this.recoverUnreadable(raw, now);
      return { data, status: 'ok' };
    } catch {
      return this.recoverUnreadable(raw, now);
    }
  }

  /** Keep the unreadable blob in its own slot, then start fresh. */
  private recoverUnreadable(raw: string, now: number): LoadResult {
    try {
      this.storage.setItem(UNREADABLE_SAVE_KEY, raw);
      if (this.storage.getItem(UNREADABLE_SAVE_KEY) === raw) {
        return { data: freshSave(now), status: 'recovered' };
      }
    } catch {
      // A failed write or readback must leave the original slot protected.
    }
    return { data: freshSave(now), status: 'backup-failed', unbackedSave: raw };
  }

  /**
   * Forward-migrate an older blob to the current schema, stepwise so a v1
   * save walks the whole chain. v1 → v2 preserves gold / collection / decks /
   * stats / settings and spreads in the gauntlet defaults; v2 → v3 grows
   * `settings.musicOn` (defaulting on — music ships subtle, not silent);
   * v3 → v4 seeds `collectionVariants` (every pre-variant copy becomes the
   * PLAIN `white|none` variant) and rebuilds `settings` in the v4 shape
   * (volume/musicOn preserved, new toggles defaulted, the dead `animSpeed`
   * field dropped); v4 → v5 coerces the removed `renderScale: 'auto'` (and any
   * out-of-range value) to the hard-coded default; v5 → v6 adds `heroCardId`
   * (null = auto face) and, for a run already in progress, stamps it with a
   * seed derived from its `startedAt` so it stays reproducible; v6 → v7 adds
   * `settings.confirmDestructive` (default on — the shared two-tap guard on
   * concede / gauntlet-abandon / shard); v7 → v8 adds `settings.keywordReminders`
   * (default on); v8 → v9 adds `heroPortraitId` (null = no premium hero);
   * v9 → v10 adds `tutorialDone` (false for a fresh/zero-record save, true for
   * any player with a win/loss record); v10 → v11 adds achievements; v11 → v12
   * adds gauntlet clear-style counters; v12 -> v13 adds daily quests/streaks;
   * v13 -> v14 adds Limited runs/history; v14 -> v15 adds per-deck hero card
   * selections; v15 -> v16 seats deterministic personas into in-flight drafts;
   * v16 -> v17 adds persona familiarity counters (progressive reveal);
   * v17 -> v18 stamps the Premium Draft schema (all new fields are optional);
   * v18 -> v19 adds the Premium Draft weekly allowance, defaulting old saves
   * to zero entries so nobody inherits a partially spent week; v19 -> v20 adds
   * deterministic replays; v20 -> v21 canonicalizes two-part variant keys as
   * explicitly non-full-art three-part keys; v21 -> v22 stamps tower roster
   * identity and adds per-deck land-art selection; v22 -> v23 adds reserve
   * formats and positional variant pins; v23 -> v24 adds the empty-block
   * confirmation preference, defaulting to lethal-only protection; v24 -> v25
   * renames the Warchest format and adds collection-level variant display pins;
   * v25 -> v26 moves legacy in-deck Darlings into their command-zone identity
   * and adds the Darlings format explainer flag plus the free-Zhou-Yu claim
   * state; v26 -> v27 adds the acknowledged deck-repair id-set snapshot;
   * v27 -> v28 retires classic into Warchest; v28 -> v29 persists Limited
   * player and opponent Warchests. An older Limited run leaves those optional
   * fields absent and reconstructs its basics-only reserve until the builder
   * is opened. v29 -> v30 adds `settings.instantCast` (default off — carry-cast
   * is the shipped cast interaction; the toggle restores click-to-cast);
   * v30 -> v31 adds `achievements.pinned` (the Trophy Hall showcase, empty
   * for older saves, explicit pins preserved on current blobs); v31 -> v32
   * adds account-level card-back and playmat choices plus the future Courts
   * cosmetic ownership list; v32 -> v33 moves style onto the deck; v33 -> v34
   * adds `settings.confirmLandDrop` (default on); v34 -> v35 adds
   * `settings.shareAnonStats` (default ON everywhere) and
   * `settings.statsNoticeVersion` (0 for every save until the notice has been
   * shown, so every player is told first), and drops the two dead account-level
   * cosmetics fields that v33 superseded; v35 -> v36 adds `settings.textScale`
   * (default 1, snapped onto `TEXT_SCALES`), `settings.highContrast` (default
   * off) and `limited.premiumGrant` (the stored Premium draft note, absent
   * unless the active Premium run has one); v36 -> v37 adds no field: a save
   * that owns Hooves and Fire (`theme-first-dawn`) from before v37 is granted
   * the three cards the 1.9.1 list upgrade added (`HOOVES_AND_FIRE_1_9_1_ADDS`);
   * v37 -> v38 adds the optional `openDuel` record (absent for older saves)
   * and the Story Mode `story` record (fresh for older saves: only the first
   * character unlocked, no counts, no run; a v38 save without one, or with a
   * malformed one, normalizes to the same default) and `settings.soundStyle`
   * (Classic for older saves; a v38 save's own value, normalized); v38 -> v39
   * counts Practice's Expert and Master in `stats.byDifficulty`, from zero;
   * v39 -> v40 gives the music its own level (`settings.musicVolume`, from the
   * shared one) and adds `firstWinPack`, already spent on a save with a win;
   * v40 -> v41 adds `deckWins` (wins by Darling and by set), `cosmetics.finishes`,
   * `SavedDeck.cardBackFinish` and `story.act2Wins`, all empty on an older save;
   * v41 -> v42 adds no field: owners of the four shop decks changed in 2.2 are
   * granted the cards those decks gained (`SHOP_DECK_2_2_ADDS`).
   * An unknown/garbage version starts fresh rather than crash. (A load never
   * reaches that fallback: `load` keeps a copy of a blob it cannot walk and
   * refuses a newer one before calling this.)
   *
   * Public and this-free by design: SaveCode (the export/import codec) routes
   * decoded payloads through this exact method so a code import and a normal
   * load can never disagree. Construct with an in-memory Storage-like stub
   * when no real storage is involved.
   */
  migrate(old: { version?: number } & Record<string, unknown>, now: number): SaveData {
    let cur = old;
    /**
     * The version the blob ARRIVED at, captured before the chain rewrites it.
     *
     * Several steps below SEED a one-way field — a pin, an acknowledgement, a
     * claim, a per-deck style, a privacy preference — and each one needs to
     * know whether this save predates that field. "Is the field absent?" is not
     * a usable test, because normalization stamps defaults earlier in the chain
     * and the v1 step spreads a whole fresh shell; and the shared block below
     * rewinds an up-to-date save to v22 and re-walks everything, so each step
     * runs on every single load.
     *
     * The test is therefore `arrivedAtVersion >= N`, where N is the version
     * that introduced the field. It used to be `=== CURRENT_SAVE_VERSION`,
     * which is the same thing only until the NEXT bump: a save one version
     * behind also already owns every field added before it, so an `=== CURRENT`
     * test reset all of them on upgrade. Measured on the v34 -> v35 bump before
     * this changed: per-deck card back and playmat, collection display pins,
     * the deck-repair acknowledgement, and both Darlings flags were all wiped,
     * the last of which re-granted the one-time free Zhou Yu precon.
     */
    const arrivedAtVersion = typeof cur.version === 'number' && Number.isInteger(cur.version)
      ? cur.version
      : 0;
    if (cur.version === 1) {
      const base = freshSave(now);
      // Spread the v1 fields over a fresh shell, then force the v2 additions.
      cur = {
        ...base,
        ...(cur as unknown as Partial<SaveData>),
        version: 2,
        gauntlet: freshGauntlet(),
        stats: { ...base.stats, ...((cur.stats as SaveData['stats']) ?? {}) },
      } as unknown as typeof old;
    }
    if (cur.version === 2) {
      const s = (cur.settings ?? {}) as { volume?: number; musicOn?: boolean };
      cur = {
        ...cur,
        version: 3,
        settings: { ...(cur.settings as object), volume: s.volume ?? 0.8, musicOn: s.musicOn ?? true },
      };
    }
    if (cur.version === 3) {
      const oldCollection = (cur.collection ?? {}) as Record<string, number>;
      const collectionVariants: Record<string, Record<string, number>> = {};
      const plainKey = variantKey(PLAIN_VARIANT);
      for (const [id, n] of Object.entries(oldCollection)) {
        if (n > 0) collectionVariants[id] = { [plainKey]: n };
      }
      const s = (cur.settings ?? {}) as { volume?: number; musicOn?: boolean };
      cur = {
        ...cur,
        version: 4,
        collectionVariants,
        settings: {
          volume: s.volume ?? 0.8,
          sfxOn: true,
          musicOn: s.musicOn ?? true,
          animations: 'full',
          renderScale: 'auto',
          autoSkip: true,
        }, // v3's animSpeed is deliberately not carried over (dead field)
      };
    }
    if (cur.version === 4) {
      // 'auto' was removed — coerce it (and any non-1/1.5/2 value) to the
      // hard-coded default; explicit 720p/1080p/1440p choices are preserved.
      const s = (cur.settings ?? {}) as { renderScale?: unknown };
      const rs = s.renderScale;
      const renderScale = rs === 1 || rs === 1.5 || rs === 2 ? rs : DEFAULT_RENDER_SCALE;
      cur = {
        ...cur,
        version: 5,
        settings: { ...(cur.settings as object), renderScale },
      };
    }
    if (cur.version === 5) {
      // Add the player hero field (null = auto), and give any in-progress run a
      // reproducible seed derived from when it started (deterministic — the meta
      // layer avoids Math.random; fresh runs seed from the UI in GauntletScene).
      const g = (cur.gauntlet ?? freshGauntlet()) as GauntletState & {
        run: (GauntletState['run'] & { seed?: number }) | null;
      };
      const run = g.run
        ? { rung: g.run.rung, startedAt: g.run.startedAt, seed: g.run.seed ?? ((g.run.startedAt & 0x7fffffff) || 1) }
        : null;
      cur = {
        ...cur,
        version: 6,
        heroCardId: (cur.heroCardId as string | null | undefined) ?? null,
        gauntlet: { ...g, run },
      };
    }
    if (cur.version === 6) {
      // Add the shared confirm-destructive guard (default on) so an existing
      // save keeps the safer behavior; a boolean already present is preserved.
      const s = (cur.settings ?? {}) as { confirmDestructive?: unknown };
      cur = {
        ...cur,
        version: 7,
        settings: {
          ...(cur.settings as object),
          confirmDestructive: typeof s.confirmDestructive === 'boolean' ? s.confirmDestructive : true,
        },
      };
    }
    if (cur.version === 7) {
      // Add the keyword-reminder toggle (default on) so an existing save keeps
      // the teaching behavior; a boolean already present is preserved.
      const s = (cur.settings ?? {}) as { keywordReminders?: unknown };
      cur = {
        ...cur,
        version: 8,
        settings: {
          ...(cur.settings as object),
          keywordReminders: typeof s.keywordReminders === 'boolean' ? s.keywordReminders : true,
        },
      };
    }
    if (cur.version === 8) {
      // Add the premium hero-portrait selection (null = none); a value already
      // present is preserved.
      cur = {
        ...cur,
        version: 9,
        heroPortraitId: (cur.heroPortraitId as string | null | undefined) ?? null,
      };
    }
    if (cur.version === 9) {
      // Add the first-launch-tutorial flag, always derived from the win/loss
      // record: a player with ANY game played is a veteran (true → never shown
      // the tutorial, and no replay reward), a zero-record save gets false so a
      // returning brand-new player still sees it. A genuine v9 blob never
      // carries `tutorialDone`, so there is nothing to preserve — and deriving
      // it here is robust to the fresh-save default that the v1→v2 step spreads.
      const s = (cur.stats ?? {}) as { wins?: number; losses?: number };
      cur = {
        ...cur,
        version: 10,
        tutorialDone: (s.wins ?? 0) + (s.losses ?? 0) > 0,
      };
    }
    if (cur.version === 10) {
      cur = {
        ...cur,
        version: 11,
        achievements: freshAchievements(),
      };
    }
    if (cur.version === 11) {
      const g = (cur.gauntlet ?? freshGauntlet()) as Partial<GauntletState> & {
        clearStyles?: Partial<GauntletClearStyles>;
      };
      cur = {
        ...cur,
        version: 12,
        gauntlet: {
          ...g,
          run: g.run ?? null,
          bestRung: g.bestRung ?? 0,
          completions: g.completions ?? 0,
          clearStyles: { ...freshGauntletClearStyles(), ...(g.clearStyles ?? {}) },
        },
      };
    }
    if (cur.version === 12) {
      cur = {
        ...cur,
        version: 13,
        daily: freshDailyState(dayStringFromTimestamp(now)),
      };
    }
    if (cur.version === 13) {
      cur = {
        ...cur,
        version: 14,
        limited: freshLimitedState(),
      };
    }
    if (cur.version === 14) {
      const legacyHero = typeof cur.heroCardId === 'string' ? cur.heroCardId : null;
      cur = {
        ...cur,
        version: 15,
        decks: normalizeSavedDecks(cur.decks, legacyHero),
      };
    }
    if (cur.version === 15) {
      const limited = (cur.limited ?? freshLimitedState()) as LimitedState;
      const activeRun = limited.activeRun;
      const legacyDraft = activeRun?.draft as (NonNullable<typeof activeRun>['draft'] & {
        personaIds?: string[];
      }) | undefined;
      const migratedRun =
        activeRun?.mode === 'draft' && legacyDraft && !Array.isArray(legacyDraft.personaIds)
          ? {
              ...activeRun,
              draft: {
                ...legacyDraft,
                personaIds: assignDraftPersonas(
                  legacyDraft.seed,
                  DRAFT_PERSONAS.map((persona) => persona.id),
                ),
              },
            }
          : activeRun;
      cur = {
        ...cur,
        version: 16,
        limited: { ...limited, activeRun: migratedRun },
      };
    }
    if (cur.version === 16) {
      // v16 -> v17: persona familiarity counters (progressive identity reveal).
      const limited = (cur.limited ?? freshLimitedState()) as Omit<LimitedState, 'personaSeen'> &
        Partial<Pick<LimitedState, 'personaSeen'>>;
      cur = {
        ...cur,
        version: 17,
        limited: { ...limited, personaSeen: limited.personaSeen ?? {} },
      };
    }
    if (cur.version === 17) {
      // v17 -> v18: Premium Draft fields are optional, so existing state passes through intact.
      cur = { ...cur, version: 18 };
    }
    if (cur.version === 18) {
      // v18 -> v19: a prior save has no reliable Premium weekly ledger. Start
      // the new allowance empty; the first call to payPremiumDraftEntry stamps
      // the current UTC week into the state.
      const limited = (cur.limited ?? freshLimitedState()) as LimitedState;
      cur = {
        ...cur,
        version: 19,
        limited: { ...limited, premiumWeek: { week: 0, entries: 0 } },
      };
    }
    if (cur.version === 19) {
      // v19 -> v20: deterministic replays — a prior save has no recorded
      // duels, so the reel starts empty.
      cur = { ...cur, version: 20, replays: [] };
    }
    if (cur.version === 20) {
      // v20 -> v21: Full Art becomes a persisted fourth booster axis. Rewrite
      // every legacy two-part key into the canonical three-part format. The
      // parser defaults missing treatment segments to non-full-art, so old
      // saves retain every count without gaining Full Art copies.
      const oldVariants = (cur.collectionVariants ?? {}) as Record<string, Record<string, number>>;
      const collectionVariants: Record<string, Record<string, number>> = {};
      for (const [cardId, variants] of Object.entries(oldVariants)) {
        const migrated: Record<string, number> = {};
        for (const [key, count] of Object.entries(variants)) {
          const canonical = variantKey(parseVariantKey(key));
          migrated[canonical] = (migrated[canonical] ?? 0) + count;
        }
        if (Object.keys(migrated).length > 0) collectionVariants[cardId] = migrated;
      }
      cur = { ...cur, version: 21, collectionVariants };
    }
    if (cur.version === 21) {
      const decks = Array.isArray(cur.decks)
        ? (cur.decks as Array<Record<string, unknown>>).map((deck) => ({ ...deck, landStyle: null }))
        : [];
      const gauntlet = (cur.gauntlet ?? freshGauntlet()) as GauntletState & {
        run: (Omit<NonNullable<GauntletState['run']>, 'rosterDay' | 'rosterSeed'> & {
          rosterDay?: number;
          rosterSeed?: number;
        }) | null;
      };
      // The 0/0 sentinel keeps an in-flight legacy run on the fixed AVATARS-by-tier
      // roster so it finishes exactly as it started.
      const run = gauntlet.run ? { ...gauntlet.run, rosterDay: 0, rosterSeed: 0 } : null;
      cur = {
        ...cur,
        version: 22,
        decks,
        gauntlet: { ...gauntlet, run },
      };
    }
    // Every version from 22 upward is enumerated BY HAND, including the
    // outgoing current one. A bump that forgets to add the version it is
    // replacing makes every save sitting at it skip this whole block.
    if (cur.version === 22 || cur.version === 23 || cur.version === 24 || cur.version === 25 || cur.version === 26 || cur.version === 27 || cur.version === 28 || cur.version === 29 || cur.version === 30 || cur.version === 31 || cur.version === 32 || cur.version === 33 || cur.version === 34 || cur.version === 35 || cur.version === 36 || cur.version === 37 || cur.version === 38 || cur.version === 39 || cur.version === 40 || cur.version === 41 || cur.version === CURRENT_SAVE_VERSION) {
      const decks = Array.isArray(cur.decks)
        ? (cur.decks as Array<Record<string, unknown>>).map((deck) => ({
            ...deck,
            landStyle: typeof deck.landStyle === 'string' ? null : normalizeLandStyleMap(deck.landStyle),
          }))
        : [];
      const gauntlet = (cur.gauntlet ?? freshGauntlet()) as GauntletState;
      const activeRun = gauntlet.run;
      const hasRosterIdentity =
        typeof activeRun?.rosterDay === 'number' && typeof activeRun.rosterSeed === 'number';
      // Runs created during the headless-core/UI staging gap use the same fixed
      // roster sentinel as migrated v21 runs. Later UI-stamped runs pass through.
      const run = activeRun && !hasRosterIdentity
        ? { ...activeRun, rosterDay: 0, rosterSeed: 0 }
        : activeRun;
      const limited = (cur.limited ?? freshLimitedState()) as LimitedState & {
        premiumWeek?: Partial<PremiumWeekState>;
      };
      // Sealed was cancelled after v14 saves could persist it. Preserve legacy
      // history and bestSealedWins via the spread below, but an in-flight sealed
      // run cannot resume now that its meta and scene paths are gone.
      const limitedActiveRun = limited.activeRun?.mode === 'draft' ? limited.activeRun : null;
      const premiumWeek = limited.premiumWeek;
      const week = typeof premiumWeek?.week === 'number' && Number.isInteger(premiumWeek.week)
        ? premiumWeek.week
        : 0;
      const entries = typeof premiumWeek?.entries === 'number' && Number.isInteger(premiumWeek.entries)
        ? Math.max(0, premiumWeek.entries)
        : 0;
      const replays = Array.isArray(cur.replays)
        ? (cur.replays as unknown[]).filter(isReplayLog).slice(0, REPLAY_CAP)
        : [];
      cur = {
        ...cur,
        version: 22,
        decks,
        gauntlet: { ...gauntlet, run },
        limited: { ...limited, activeRun: limitedActiveRun, premiumWeek: { week, entries } },
        replays,
      } as unknown as typeof cur;
    }
    if (cur.version === 22) {
      const legacyHero = typeof cur.heroCardId === 'string' ? cur.heroCardId : null;
      cur = {
        ...cur,
        version: 23,
        decks: normalizeSavedDecks(cur.decks, legacyHero, cur.collection, cur.collectionVariants),
      };
    }
    if (cur.version === 23) {
      const s = (cur.settings ?? {}) as { confirmNoBlock?: unknown };
      const confirmNoBlock: ConfirmNoBlockSetting =
        s.confirmNoBlock === 'always' || s.confirmNoBlock === 'lethal' || s.confirmNoBlock === 'off'
          ? s.confirmNoBlock
          : 'lethal';
      cur = {
        ...cur,
        version: 24,
        settings: { ...(cur.settings as object), confirmNoBlock },
      };
    }
    if (cur.version === 24) {
      cur = {
        ...cur,
        version: 25,
        // A save older than v25 never had collection display pins. A blob that
        // already had them re-walks this step on every load, so it retains its
        // raw map for the final canonicalizer below.
        pinnedVariants: arrivedAtVersion >= 25 ? cur.pinnedVariants : {},
      };
    }
    if (cur.version === 25) {
      cur = {
        ...cur,
        version: 26,
        // Blobs from v26 on are re-run through the shared canonicalizer above;
        // retain their durable acknowledgement and claim while every real v25
        // migration starts the new tutorial unseen and the free deck unclaimed.
        darlingsTutorialSeen: arrivedAtVersion >= 26 && cur.darlingsTutorialSeen === true,
        darlingsFreeDeckClaimed: arrivedAtVersion >= 26 && cur.darlingsFreeDeckClaimed === true,
      };
    }
    if (cur.version === 26) {
      cur = {
        ...cur,
        version: 27,
        // A save older than v27 has never acknowledged this warning. One that
        // is v27 or later retains its durable snapshot through the canonicalizer.
        deckRepairNoticeAck: arrivedAtVersion >= 27
          ? normalizeDeckRepairNoticeAck(cur.deckRepairNoticeAck)
          : '[]',
      };
    }
    if (cur.version === 27) {
      // Classic retirement (1.6). A granted starter or theme deck the player
      // never edited becomes its shipped reserve build, so a free Crimson
      // Muster still works the morning after the migration. An edited deck
      // keeps every choice the player made and routes to the flag-and-fix
      // flow instead of being silently overwritten. Normalize first so the
      // converter always sees canonical decks; the final canonicalizer below
      // re-runs harmlessly, and the conversion itself is idempotent because a
      // converted deck is no longer `constructed`.
      const legacyHero = typeof cur.heroCardId === 'string' ? cur.heroCardId : null;
      const decks = normalizeSavedDecks(cur.decks, legacyHero, cur.collection, cur.collectionVariants);
      const converted = { ...cur, decks } as unknown as SaveData;
      for (const deck of decks) {
        if (!convertUnmodifiedStarter(deck, GRANTED_DECKS)) continue;
        // Grant what the reserve build needs but the classic grant never gave.
        // Without this the auto-convert delivers exactly the repair prompt the
        // owner's decision forbids: the reserve builds run cards at higher
        // counts than classic did (Crimson Muster wants 4 Ares where classic
        // ran 2) and theme reserve builds pull in cards from other sets
        // entirely. Measured on a real granted save 2026-08-10 - every
        // converted deck came out blocked on ownership before this.
        grantDeckCards(converted, CARD_DB, [...deck.cards, ...(deck.landReserve ?? [])]);
      }
      cur = { ...converted, version: 28 } as unknown as typeof cur;
    }
    if (cur.version === 28) {
      // v28 -> v29: Limited Warchest assignments are optional on the run so
      // old in-flight runs retain their old basics-only fallback until the
      // build step normalizes and persists the new reserve shape.
      cur = { ...cur, version: 29 };
    }
    if (cur.version === 29) {
      // Current v30 blobs walk this chain again via the shared canonicalizer
      // above, so an explicit choice must survive; only a truly absent field
      // takes the carry-cast default.
      const s = (cur.settings ?? {}) as { instantCast?: unknown };
      cur = {
        ...cur,
        version: 30,
        settings: { ...(cur.settings as object), instantCast: s.instantCast === true },
      };
    }
    if (cur.version === 30) {
      // Same preservation rule: a current v31 blob keeps its explicit pins.
      const a = (cur.achievements ?? freshAchievements()) as AchievementState & { pinned?: unknown };
      const pinned = Array.isArray(a.pinned)
        ? a.pinned.filter((id): id is string => typeof id === 'string').slice(0, 3)
        : [];
      cur = {
        ...cur,
        version: 31,
        achievements: { ...a, pinned },
      };
    }
    if (cur.version === 31) {
      cur = {
        ...cur,
        version: 32,
        cosmetics: normalizeCosmetics(cur.cosmetics),
      };
    }
    if (cur.version === 32) {
      // Style moved from the account onto the deck. Every deck STARTS on the
      // catalog default (Violet Standard and the house playmat) rather than
      // inheriting the account pick, so the per-deck choice begins from a
      // known baseline (owner ruling 2026-08-24).
      //
      // The seed must not run again on a save that already has per-deck style:
      // the shared block above rewinds one to v22 and re-walks the whole chain,
      // so an unconditional assignment here would reset a player's per-deck
      // style on every load. "Field absent" is not usable as the signal either,
      // because normalizeSavedDecks has already stamped null by now, which is
      // why the discriminator is the version the save arrived at.
      const decks = Array.isArray(cur.decks)
        ? (cur.decks as Array<Record<string, unknown>>).map((deck) => ({
            ...deck,
            cardBack: arrivedAtVersion >= 33 ? deck.cardBack : null,
            playmat: arrivedAtVersion >= 33 ? deck.playmat : null,
          }))
        : cur.decks;
      cur = { ...cur, version: 33, decks };
    }
    if (cur.version === 33) {
      // Same preservation rule as instantCast: a current blob re-walks this
      // chain, so an explicit opt-out must survive. Only a truly absent field
      // takes the on-by-default.
      const s = (cur.settings ?? {}) as { confirmLandDrop?: unknown };
      cur = {
        ...cur,
        version: 34,
        settings: { ...(cur.settings as object), confirmLandDrop: s.confirmLandDrop !== false },
      };
    }
    if (cur.version === 34) {
      // Telemetry preference. Sharing defaults ON everywhere (owner decision 1),
      // and the NOTICE version starts at 0, as it does for a fresh save: nobody
      // has been told until the UI shows the notice and stamps it.
      //
      // Both are keyed off `arrivedAtVersion` for the reason documented there:
      // the shared block above rewinds an up-to-date save to v22 and re-walks
      // the whole chain, so this step runs on every single load. Testing for an
      // absent field would not work either, because a v1 blob is spread over a
      // fresh shell that already carries both defaults. Only the version the
      // save ARRIVED at can tell a genuine v34 upgrade from a v35 reload, so a
      // player who turned sharing off, or who has already seen the notice, is
      // never reset by reopening the game — and, because the test is `>= 35`
      // rather than `=== CURRENT`, not by the next schema bump either. Getting
      // that wrong would silently re-enable collection for someone who opted
      // out. Garbage lands on the same defaults: non-false shares, and anything
      // that is not a non-negative integer reads as not yet notified.
      const s = (cur.settings ?? {}) as { shareAnonStats?: unknown; statsNoticeVersion?: unknown };
      cur = {
        ...cur,
        version: 35,
        settings: {
          ...(cur.settings as object),
          shareAnonStats: arrivedAtVersion >= 35 ? s.shareAnonStats !== false : true,
          statsNoticeVersion: arrivedAtVersion >= 35 ? normalizeStatsNoticeVersion(s.statsNoticeVersion) : 0,
        },
      };
    }
    if (cur.version === 35) {
      // Accessibility settings and the stored Premium grant note.
      //
      // The shared block above rewinds an up-to-date save to v22 and re-walks
      // the chain, so this step runs on every load, not once. It therefore
      // NORMALIZES the value present and never resets it: a player's 1.3 and
      // high contrast come through every reload, and only an absent or garbage
      // value takes the default. No `arrivedAtVersion` test is needed because
      // a save older than v36 has no value to keep, and the defaults the v1
      // step spreads from a fresh shell are the same defaults.
      const s = (cur.settings ?? {}) as { textScale?: unknown; highContrast?: unknown };
      // The Premium note is present only while there is one to show, so a
      // save without one keeps exactly the Limited block it had.
      const { premiumGrant: storedGrant, ...limited } = (cur.limited ?? freshLimitedState()) as LimitedState & {
        premiumGrant?: unknown;
      };
      const premiumGrant = normalizePremiumDraftGrant(storedGrant, limited.activeRun);
      cur = {
        ...cur,
        version: 36,
        settings: {
          ...(cur.settings as object),
          textScale: normalizeTextScale(s.textScale),
          highContrast: normalizeHighContrast(s.highContrast),
        },
        limited: premiumGrant ? { ...limited, premiumGrant } : limited,
      };
    }
    if (cur.version === 36) {
      // 1.9.1 (owner 2026-10-09): owners of Hooves and Fire from 1.9.0 get the
      // three cards the upgrade added. buyThemeDeck is idempotent by deck id,
      // so without this a 1.9.0 buyer could never receive them.
      //
      // Gated on `arrivedAtVersion < 37` because the shared block above
      // rewinds every current save to v22 and re-walks this step on every
      // load; an ungated grant would re-top-up a card the player had since
      // disenchanted. The grant goes through grantDeckCards, the helper
      // buyThemeDeck uses, so it tops up to one copy each exactly as a 1.9.1
      // purchase would (a copy already owned from packs is not duplicated).
      // The player's saved deck list is left alone: they may have edited it.
      cur = { ...cur, version: 37 };
      if (arrivedAtVersion < 37) cur = grantToDeckOwners(cur, HOOVES_AND_FIRE_DECK_ID, HOOVES_AND_FIRE_1_9_1_ADDS);
    }
    if (cur.version === 37) {
      // v38 adds the optional `openDuel` record. An older save cannot hold
      // one, so only a save that arrived at v38 keeps it, normalized.
      const { openDuel: rawOpenDuel, ...rest } = cur as Record<string, unknown>;
      const openDuel = arrivedAtVersion >= 38 ? normalizeOpenDuel(rawOpenDuel) : undefined;
      // Story Mode shares the step. An older save starts with the fresh record;
      // a v38 save keeps its own, normalized. Dev saves at v38 from before the
      // field existed have none, and normalization gives them the fresh one.
      const story = arrivedAtVersion >= 38 ? normalizeStoryState(rest.story) : freshStoryState();
      // The sound style shares the step too: an older save starts on Classic,
      // the sound it was already hearing.
      const s = (rest.settings ?? {}) as { soundStyle?: unknown };
      const soundStyle = arrivedAtVersion >= 38 ? normalizeSoundStyle(s.soundStyle) : DEFAULT_SOUND_STYLE;
      const settings = { ...(rest.settings as object), soundStyle };
      cur = { ...rest, version: 38, story, settings, ...(openDuel ? { openDuel } : {}) };
    }
    if (cur.version === 38) {
      // v39 records Practice's Expert and Master apart from Hard. No older
      // build offered them, so their counts start at zero and Hard keeps its own.
      const stats = cur.stats as SaveData['stats'];
      // A v39 save re-walks this step on every load and keeps its counts.
      const none = { w: 0, l: 0 };
      const byDifficulty = arrivedAtVersion >= 39
        ? stats.byDifficulty
        : { ...stats.byDifficulty, expert: { ...none }, master: { ...none } };
      cur = { ...cur, version: 39, stats: { ...stats, byDifficulty } } as unknown as typeof cur;
    }
    if (cur.version === 39) {
      // v40 splits the music's level from the effects', starting where both
      // were, and gives new players a pack for their first win. A save that
      // has a win is past it.
      const settings = cur.settings as SaveData['settings'];
      const save = cur as unknown as SaveData;
      cur = {
        ...cur,
        version: 40,
        settings: { ...settings, musicVolume: arrivedAtVersion >= 40 ? settings.musicVolume : settings.volume },
        firstWinPack: arrivedAtVersion >= 40 ? save.firstWinPack : save.stats.wins > 0 ? 'opened' : 'locked',
      } as unknown as typeof cur;
    }
    if (cur.version === 40) {
      // v41 counts wins by Darling and by set, and holds the card back finishes
      // bought with gold. No older save recorded either, so both start empty.
      // The story record gains Act 2 clears through its own normalization.
      cur = {
        ...cur,
        version: 41,
        deckWins: arrivedAtVersion >= 41 ? normalizeDeckWins(cur.deckWins) : freshDeckWins(),
      } as unknown as typeof cur;
    }
    if (cur.version === 41) {
      // v42 gives earlier buyers of the four shop decks changed in 2.2 the cards
      // those decks gained (owner 2026-12-30), on the same terms as v37 above.
      cur = { ...cur, version: 42 };
      if (arrivedAtVersion < 42) {
        for (const [deckId, adds] of Object.entries(SHOP_DECK_2_2_ADDS)) cur = grantToDeckOwners(cur, deckId, adds);
      }
    }
    if (cur.version === CURRENT_SAVE_VERSION) {
      const legacyHero = typeof cur.heroCardId === 'string' ? cur.heroCardId : null;
      return {
        ...cur,
        version: CURRENT_SAVE_VERSION,
        decks: normalizeSavedDecks(cur.decks, legacyHero, cur.collection, cur.collectionVariants),
        pinnedVariants: normalizePinnedVariants(cur.pinnedVariants, cur.collection, cur.collectionVariants),
        darlingsTutorialSeen: cur.darlingsTutorialSeen === true,
        darlingsFreeDeckClaimed: cur.darlingsFreeDeckClaimed === true,
        deckRepairNoticeAck: normalizeDeckRepairNoticeAck(cur.deckRepairNoticeAck),
        cosmetics: normalizeCosmetics(cur.cosmetics),
      } as unknown as SaveData;
    }
    return freshSave(now);
  }

  /** Mutate the save and schedule a debounced persist. */
  touch(): void {
    if (this.readOnly) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 250);
  }

  flush(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.readOnly) return;
    try {
      this.storage.setItem(KEY, JSON.stringify(this.data));
    } catch {
      // Storage full, blocked or gone: the game keeps running on the
      // in-memory save, and the player is told once.
      this.reportWriteFailure();
    }
  }

  private reportWriteFailure(): void {
    if (this.writeFailure === 'reported') return;
    if (!this.writeFailureHandler) {
      this.writeFailure = 'pending';
      return;
    }
    this.writeFailure = 'reported';
    try {
      this.writeFailureHandler();
    } catch {
      // A notice that throws must not break the save path.
    }
  }

  /**
   * Replace the profile as one service transaction. Storage is written before
   * the shared in-memory object changes, and both sides are restored if either
   * part fails. Keeping `data` in place refreshes every service consumer that
   * already holds the shared SaveData reference.
   *
   * This is the import boundary (a save code or a save card, through
   * `Services.replaceSave`), and the one part of the profile it does NOT take
   * wholesale is the anonymous-stats choice: see `withDeviceStatsChoice`.
   */
  replace(next: SaveData): boolean {
    if (this.readOnly || !hasCompleteSaveShape(next)) return false;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }

    let previousBlob: string;
    let nextBlob: string;
    try {
      previousBlob = JSON.stringify(this.data);
      nextBlob = JSON.stringify(withDeviceStatsChoice(next, this.data));
    } catch {
      return false;
    }

    try {
      this.storage.setItem(KEY, nextBlob);
      this.replaceDataInPlace(JSON.parse(nextBlob) as SaveData);
      return true;
    } catch {
      try {
        this.replaceDataInPlace(JSON.parse(previousBlob) as SaveData);
      } catch {
        // The current save is a known JSON object, so this is only a defensive
        // fallback for an unexpectedly hostile injected SaveData object.
      }
      try {
        this.storage.setItem(KEY, previousBlob);
      } catch {
        // A storage adapter that is still failing cannot accept the rollback.
        // The in-memory profile is nevertheless restored above.
      }
      return false;
    }
  }

  private replaceDataInPlace(next: SaveData): void {
    const current = this.data as unknown as Record<string, unknown>;
    const replacement = next as unknown as Record<string, unknown>;
    for (const key of Object.keys(current)) {
      if (!Object.prototype.hasOwnProperty.call(replacement, key)) delete current[key];
    }
    Object.assign(current, replacement);
  }

  /**
   * Wipe the account to a fresh slate: cancel any pending write, clear both
   * storage slots (current + legacy), and reset the in-memory blob in place —
   * the `data` reference is shared with every scene, so it is mutated, not
   * replaced. UI callers reload the page afterwards so scenes rebuild from the
   * fresh save (starter picker, zero gold, empty collection).
   */
  reset(now = Date.now()): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.readOnly) return;
    this.storage.removeItem(KEY);
    this.storage.removeItem(LEGACY_KEY);
    Object.assign(this.data, freshSave(now));
  }
}

/**
 * The imported profile, with the anonymous-stats settings reconciled against
 * the device's own, for `SaveManager.replace`.
 *
 * A save code carries the whole `settings` object, so taking it wholesale
 * would let a code made where sharing was ON switch sharing back on for a
 * player who turned it OFF on this device, silently: the notice was already
 * stamped here, so nothing would show. An import can therefore switch sharing
 * off but never on (it is on only when both sides have it on), and the notice
 * version is the higher of the two, so a player told on either device stays
 * told and a lower imported stamp never re-arms a notice this device already
 * showed. Every other setting travels with the save.
 */
export function withDeviceStatsChoice(imported: SaveData, device: SaveData): SaveData {
  const incoming: Partial<SaveData['settings']> = imported.settings ?? {};
  const current: Partial<SaveData['settings']> = device.settings ?? {};
  return {
    ...imported,
    settings: {
      ...imported.settings,
      shareAnonStats: incoming.shareAnonStats === true && current.shareAnonStats === true,
      statsNoticeVersion: Math.max(
        normalizeStatsNoticeVersion(incoming.statsNoticeVersion),
        normalizeStatsNoticeVersion(current.statsNoticeVersion),
      ),
    },
  };
}

/**
 * One id validated against a catalog, or null. Used by the v33 per-deck style
 * fields so an id retired from the catalog degrades to the default rather than
 * persisting as a dangling reference. It was shared with the account-level
 * cosmetics until v35 removed those.
 */
function normalizeCosmeticChoice(
  value: unknown,
  catalog: readonly { readonly id: string }[],
): string | null {
  return typeof value === 'string' && catalog.some((entry) => entry.id === value) ? value : null;
}

/**
 * Rebuilds the account cosmetics block from scratch rather than spreading it,
 * so the `cardBack` / `playmat` keys v35 removed are dropped from any older
 * blob that still carries them instead of riding along as junk.
 */
function normalizeCosmetics(value: unknown): CosmeticsSave {
  const raw = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const owned = Array.isArray(raw.owned)
    ? [...new Set(raw.owned.filter((id): id is string =>
        typeof id === 'string' && isKnownCosmeticId(id) && cosmeticById(id)?.unlock !== 'default'))]
    : [];
  const finishes = Array.isArray(raw.finishes)
    ? [...new Set(raw.finishes.filter((key): key is string => typeof key === 'string' && isKnownFinishKey(key)))]
    : [];
  return { owned, finishes };
}

/**
 * A stored Premium grant, kept only while it can still be shown: the active
 * run must be the Premium run it names, and the counts must be whole,
 * non-negative and add up (`added + converted === drafted`, at least one card
 * drafted). Anything else, including a grant left over from a run that has
 * ended, reads as none. Rebuilt field by field so stray keys never ride along.
 */
/**
 * The stored Premium draft note for the run in progress, or null. The one
 * reader of `limited.premiumGrant`: a grant naming any other run (one retired
 * or finished earlier this session) reads as absent.
 */
export function storedPremiumGrant(limited: Pick<SaveData['limited'], 'activeRun' | 'premiumGrant'>): PremiumDraftGrant | null {
  return normalizePremiumDraftGrant(limited.premiumGrant, limited.activeRun);
}

function normalizePremiumDraftGrant(value: unknown, activeRun: unknown): PremiumDraftGrant | null {
  if (!isRecord(value) || !isRecord(activeRun)) return null;
  if (activeRun.premium !== true || typeof value.runId !== 'string' || value.runId !== activeRun.id) return null;
  const { drafted, added, converted, gold } = value;
  if (![drafted, added, converted, gold].every((n) => typeof n === 'number' && Number.isInteger(n) && n >= 0)) {
    return null;
  }
  const grant: PremiumDraftGrant = {
    runId: value.runId,
    drafted: drafted as number,
    added: added as number,
    converted: converted as number,
    gold: gold as number,
  };
  if (grant.drafted === 0 || grant.added + grant.converted !== grant.drafted) return null;
  return grant;
}

function normalizeDeckRepairNoticeAck(value: unknown): string {
  if (typeof value !== 'string') return '[]';
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed) || parsed.some((id) => typeof id !== 'string')) return '[]';
    const ids = [...new Set(parsed)].sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
    return JSON.stringify(ids);
  } catch {
    return '[]';
  }
}

function normalizeLandStyleMap(value: unknown): LandStyleMap | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const normalized: LandStyleMap = {};
  for (const basicId of BASIC_LAND_IDS) {
    const style = raw[basicId];
    if (LAND_STYLE_IDS.some((candidate) => candidate === style)) normalized[basicId] = style as LandStyleId;
  }
  return Object.keys(normalized).length > 0 ? normalized : null;
}

const FRAME_STYLES = ['white', 'blue', 'red', 'gold', 'rainbow', 'black'] as const;
const HOLO_FINISHES = ['none', 'shiny', 'rainbow', 'pearlescent', 'fractal', 'void'] as const;
const KNOWN_VARIANT_TREATMENTS = new Set(['standard', 'full-art', 'false']);

function normalizeSavedDecks(
  value: unknown,
  defaultHeroCardId: string | null,
  collection: unknown = {},
  collectionVariants: unknown = {},
): SavedDeck[] {
  if (!Array.isArray(value)) return [];
  const aggregate = isRecord(collection) ? collection : {};
  const variants = isRecord(collectionVariants) ? collectionVariants : {};
  return value
    .map((raw): SavedDeck | null => {
      if (!raw || typeof raw !== 'object') return null;
      const deck = raw as {
        id?: unknown;
        name?: unknown;
        cards?: unknown;
        heroCardId?: unknown;
        landStyle?: unknown;
        format?: unknown;
        darlingId?: unknown;
        landReserve?: unknown;
        variantPins?: unknown;
        cardBack?: unknown;
        cardBackFinish?: unknown;
        playmat?: unknown;
      };
      if (typeof deck.id !== 'string' || typeof deck.name !== 'string' || !Array.isArray(deck.cards)) return null;
      const rawCards = deck.cards.filter((id): id is string => typeof id === 'string');
      const format = deck.format === LEGACY_WARCHEST_FORMAT ? 'warchest' : deck.format;
      const rawDarlingId = typeof deck.darlingId === 'string' ? deck.darlingId : null;
      // v25 stored the Darling in `cards`. Strip every legacy copy together
      // with its positional treatment pin so the remaining spell slots stay
      // aligned. New v26 decks already pass through unchanged.
      const strippedSlots = format === 'darlings' && rawDarlingId
        ? rawCards
            .map((cardId, index) => ({ cardId, pin: Array.isArray(deck.variantPins) ? deck.variantPins[index] : null }))
            .filter((slot) => slot.cardId !== rawDarlingId)
        : rawCards.map((cardId, index) => ({ cardId, pin: Array.isArray(deck.variantPins) ? deck.variantPins[index] : null }));
      const cards = strippedSlots.map((slot) => slot.cardId);
      const explicitHero = typeof deck.heroCardId === 'string' ? deck.heroCardId : null;
      const migratedHero = explicitHero ?? (defaultHeroCardId && cards.includes(defaultHeroCardId) ? defaultHeroCardId : null);
      const darlings = normalizeDarlingsFields(CARD_DB, format, deck.darlingId, cards, deck.landReserve);
      return {
        id: deck.id,
        name: deck.name,
        cards,
        heroCardId: migratedHero && cards.includes(migratedHero) ? migratedHero : null,
        landStyle: normalizeLandStyleMap(deck.landStyle),
        cardBack: normalizeCosmeticChoice(deck.cardBack, CARD_BACKS),
        cardBackFinish: isCardBackFinish(deck.cardBackFinish) ? deck.cardBackFinish : null,
        playmat: normalizeCosmeticChoice(deck.playmat, PLAYMATS),
        ...darlings,
        variantPins: normalizeVariantPins(cards, strippedSlots.map((slot) => slot.pin), aggregate, variants),
      };
    })
    .filter((deck): deck is SavedDeck => deck !== null);
}

function normalizePinnedVariants(
  value: unknown,
  collection: unknown,
  collectionVariants: unknown,
): Record<string, string> {
  if (!isRecord(value)) return {};
  const aggregate = isRecord(collection) ? collection : {};
  const variants = isRecord(collectionVariants) ? collectionVariants : {};
  const pins: Record<string, string> = {};
  for (const [cardId, rawKey] of Object.entries(value)) {
    if (!CARD_DB[cardId]) continue;
    const key = canonicalVariantPin(rawKey);
    if (key !== null && ownedVariantCount(aggregate, variants, cardId, key) > 0) pins[cardId] = key;
  }
  return pins;
}

function normalizeVariantPins(
  cards: readonly string[],
  value: unknown,
  collection: Record<string, unknown>,
  collectionVariants: Record<string, unknown>,
): Array<string | null> {
  const rawPins = Array.isArray(value) ? value : [];
  const used = new Map<string, number>();
  return cards.map((cardId, index) => {
    const canonical = canonicalVariantPin(rawPins[index]);
    if (canonical === null) return null;
    const available = ownedVariantCount(collection, collectionVariants, cardId, canonical);
    const alreadyPinned = used.get(`${cardId}\u0000${canonical}`) ?? 0;
    if (alreadyPinned >= available) return null;
    used.set(`${cardId}\u0000${canonical}`, alreadyPinned + 1);
    return canonical;
  });
}

function canonicalVariantPin(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const segments = value.split('|');
  if (segments.length > 3) return null;
  if (segments.length === 3 && !KNOWN_VARIANT_TREATMENTS.has(segments[2])) return null;
  const parsed = parseVariantKey(value);
  if (!FRAME_STYLES.includes(parsed.frame as (typeof FRAME_STYLES)[number])) return null;
  if (!HOLO_FINISHES.includes(parsed.holo as (typeof HOLO_FINISHES)[number])) return null;
  return variantKey(parsed);
}

function ownedVariantCount(
  collection: Record<string, unknown>,
  collectionVariants: Record<string, unknown>,
  cardId: string,
  pin: string,
): number {
  const record = collectionVariants[cardId];
  if (isRecord(record) && Object.keys(record).length > 0) {
    let total = 0;
    for (const [rawKey, rawCount] of Object.entries(record)) {
      if (canonicalVariantPin(rawKey) !== pin) continue;
      if (typeof rawCount === 'number' && Number.isFinite(rawCount) && rawCount > 0) total += Math.floor(rawCount);
    }
    return total;
  }
  return pin === variantKey(PLAIN_VARIANT) && typeof collection[cardId] === 'number'
    ? Math.max(0, Math.floor(collection[cardId] as number))
    : 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}
