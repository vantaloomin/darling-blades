import Phaser from 'phaser';
import { formatGold } from '../ui/goldFormat';
import type { DuelA11yFixtureName, DuelA11yFixture } from '../dev/duelA11yFixtures';
import type { AIPlayer } from '../ai/AIPlayer';
import { buildDialAI, buildTierAI, floorTier } from '../ai/tiers';
import { Music } from '../audio/music';
import { selectDuelMood } from '../audio/musicPatterns';
import { Sfx } from '../audio/sfx';
import { buildAI } from '../ai/personality';
import { buildLadderAI, LADDER_SEARCH } from '../ai/ladder';
import { ECONOMY, RULES, type ReserveFormat } from '../config/rules';
import { FEATURES } from '../config/features';
import { CARD_DB } from '../data/catalog';
import { deckCodeOpponent, deckCodeSeatIssue, type DeckCodeLevel, type DeckCodeOpponent } from '../meta/deckCodeDuel';
import { TUTORIAL_OPPONENT_NAME, TUTORIAL_OPPONENT_PORTRAIT, tutorialCue, type TutorialCueInput, type TutorialCueKind } from '../data/tutorial';
import { avatarById, avatarForRung, AVATARS, type Avatar } from '../data/opponents';
import { storyAvatarById } from '../data/story/opponents';
import { draftPersonaById, type DraftPersona } from '../data/draftPersonas';
import { heroById } from '../data/heroes';
import type {
  BasicLandId,
  LandStyleId,
  LandStyleMap,
  SavedDeck,
  SaveData,
} from '../meta/SaveManager';
import {
  PLAYMATS,
  cardBackTextureKey,
  playmatForId,
  resolveDeckPlaymatId,
  type PlaymatDefinition,
} from '../meta/cosmetics';
import { deckCardBack, gauntletCardBackFinish, opponentCardBack, ownDeckCardBack, type WornCardBack } from '../meta/duelCardBacks';
import { STARTER_DECKS } from '../data/starterDecks';
import { addCardBackFinish } from '../ui/fx/cardBackFinish';
import {
  applyGauntletResult,
  applyLimitedMatchResult,
  applyMatchResult,
  markDuelOpen,
  todayString,
  type Difficulty,
} from '../meta/Economy';
import { displayVariantFor } from '../meta/Collection';
import {
  buildAiLandReserve,
  firstDuelLaunchIssue,
  firstReserveConfigIssue,
  avatarReserveSide,
  PRACTICE_LEVEL_LABELS,
  type PracticeSearchLevel,
  resolveDuelDifficulty,
  resolveDuelStartingHandSize,
} from '../meta/duelSetup';
import type { CardVariant } from '../meta/variants';
import { localDateKey, resolveGauntletRoster, rungSeed } from '../meta/gauntletSeed';
import { LIMITED_MATCHES, limitedDuelData, limitedLandReserve, personaRevealTier, type LimitedDuelData } from '../meta/Limited';
import { firstWinPackLine } from '../meta/firstWinPack';
import { applyDailyQuestProgress, dailyQuestStatuses, dailyQuestsMovedSince, recordDailyWin } from '../meta/Quests';
import {
  finishReplay,
  pushReplay,
  recordReplayAction,
  replayDbStamp,
  replayPlayDrawChoice,
  replayStartingLife,
  startReplayDraft,
  undoReplayAction,
  type ReplayDraft,
  type ReplayLog,
  type StoryReplayContext,
} from '../meta/Replay';
import { rebuildSavedDuel, restoreAiStreams, saveDuelRecord, type SavedDuel, type SavedDuelLaunch } from '../meta/savedDuel';
import { Services } from '../meta/services';
import { applyStoryDuelResult, storyDuelSetupFor, type StoryDuelRef, type StoryDuelSetup } from '../meta/story/StoryProgress';
import { uncountedRunFights } from '../meta/story/storyFlow';
import { storyCharacterById } from '../data/story/characters';
import { checkpointAchievements } from '../meta/achievementCheckpoint';
import { recordDarlingWin, recordSetWin } from '../meta/deckWins';
import { deckColorStyle, type DeckColorStyle } from '../meta/deckColorIdentity';
import { signals, type DuelSignalDeck } from '../net/signals';
import { activatedBlockers, forcedAction, modalTargetSpecs, reasonUncastable, validateAction, type Action } from '../engine/actions';
import { castTargetSpecsFor } from '../engine/resolve';
import { previewCombat } from '../engine/combat/damage';
import { compelledAttackers, eligibleAttackers, blockOptions, minimumBlockersForAttacker } from '../engine/combat/legality';
import type { GameEvent } from '../engine/events';
import { Game } from '../engine/Game';
import { combineManaCosts, manaSources, solveMana } from '../engine/mana';
import { keepingManaPlan } from '../engine/manaKeep';
import { isPearl, PEARL_KINDS, pearlKindOf } from '../engine/pearls';
import { ensureSplitPip } from '../ui/ManaSymbols';
import { ensureNumeralBadgeInk, INTER_FIGURE_HEIGHT } from '../ui/NumeralGlyphs';
import { getEffectiveStats, isSummoningSick, isSwornActive } from '../engine/statics';
import type { CardDef, Color, GameState, ManaColor, ManaCost, PlayerId, Permanent, TargetRef } from '../engine/types';
import { isWornRig } from '../engine/battlefield';
import { activatedAbilitiesOf, cardIdOf, def, isType, manaValue, markCostOf, printedCardId } from '../engine/types';
import { graveRefCard, sameGraveCard } from '../engine/graveyard';
import {
  attachTouchGestures,
  bindTapButton,
  inflateHitArea,
  isTouchDevice,
  pressVerb,
  setStickyHost,
} from '../platform/gestures';
import { darlingFaceCardFor, faceCardFor } from '../meta/deckFace';
import { BoardCardView, TILE_W, TILE_H, } from '../ui/BoardCardView';
import { CardZoomPreview, rarityLine } from '../ui/CardZoomPreview';
import { CardView, CARD_W, CARD_H } from '../ui/CardView';
import { compactButton, compactDialog } from '../ui/compactWidgets';
import { ellipsizeText, shortCardName } from '../ui/textFit';
import { bakeUiIcon } from '../ui/uiIcons';
import { COMPACT } from '../ui/compactLayout';
import { CoachMark } from '../ui/CoachMark';
import { keyboardInUse, setFocusSceneTraits, setFocusTraits } from '../ui/focusTargets';
import { CombatFx } from '../ui/CombatFx';
import { planCombat, sequencedBatchRoutes, type CombatHit, type CombatStep } from '../ui/combatSequence';
import { BLOCK_CHIP_LABEL, PROVOKED_SPENT_NOTE, provokedSpent, pickBadgeLabel, type CueContext } from '../ui/boardCuePresentation';
import {
  huntDrawnDamage,
  huntExchangeDraw,
  huntFloatText,
  huntStepPrompt,
  huntTrade,
  isHuntSpell,
  planHunts,
  targetStepTitle,
  tookPartInHunt,
  type HuntCreature,
  type HuntedEvent,
  type HuntSide,
  type HuntStep,
  type HuntTargetSource,
} from '../ui/huntPresentation';
import {
  PUMP_TICKER_CANCEL,
  PUMP_TICKER_TITLE,
  manaActivatedEffectText,
  pumpActionsFor,
  pumpBoost,
  pumpBoostText,
  pumpConfirmLabel,
  pumpSubmission,
  pumpSummaryText,
  pumpTicker,
  pumpTickerLimitText,
  stepPumpTicker,
  type ManaPumpAction,
  type PumpTicker,
} from '../ui/manaPumpPresentation';
import {
  COIN_FLIP_ACTION_CENTERS,
  COIN_FLIP_ACTION_WIDTH,
  COIN_FLIP_CALL_Y,
  COIN_FLIP_CHOICE_CENTERS,
  COIN_FLIP_FACE_TEXTURES,
  COIN_FLIP_RESULT_Y,
  type CoinFlipSide,
} from '../ui/coinFlipLayout';
import { CommanderPortrait } from '../ui/CommanderPortrait';
import { MandateSeal } from '../ui/MandateSeal';
import { swornChip } from '../ui/swornPresentation';
import { conditionChip, type HandConditionChip } from '../ui/conditionPresentation';
import { CARD_FACE } from '../config/cardFaceGeometry';
import { castsForModes, modeChooserTitle, modeRows, toggleMode } from '../ui/modeChoice';
import { MANDATE_REMINDER, MANDATE_SEAL_PHONE_SIZE, mandateCareRows, mandateClaimCards, mandateClaimDetail, mandateSealCenter, mandateSpot, type MandateClaim, type MandateSpot } from '../ui/mandatePresentation';
import { addPortraitArt } from '../ui/portraitArt';
import { fanLayout } from '../ui/handFan';
import { handDisplayOrder } from '../ui/handSort';
import { HistoryPanel } from '../ui/HistoryPanel';
import { addKeywordGlossaryPanel } from '../ui/KeywordGlossaryPanel';
import { queueAchievementUnlockToasts } from '../ui/achievementToast';
import { queueToast, Toast } from '../ui/Toast';
import { VersusBumper } from '../ui/VersusBumper';
import {
  combatForecastCopy,
  concedeConfirmLabel,
  concededCopy,
  defeatReasonCopy,
  duelOutcome,
  duelCalledOffNotice,
  practiceResultHeadline,
  resultMatchupCopy,
  resultReasonCopy,
  rewardBreakdown,
  type RewardBreakdownRow,
  storyDuelUnavailableNotice,
  storyResultCopy,
} from '../ui/duelCopy';
import {
  attackButtonLabel,
  attackDeclaration,
  blockPrompt,
  CARD_TRAVEL_MOTION,
  CONCEDE_ARM_MS,
  DUEL_KEYS,
  DUTY_ACTION_LABEL,
  dutyActionLabel,
  DUTY_CANCEL_LABEL,
  DUTY_PLAYER_LABELS,
  dutyBlockedCopy,
  dutyBlockedLabel,
  dutyEffectText,
  dutyNarration,
  dutyTargetsNeedPicker,
  dutyWindowReason,
  type DutyAction,
  departedInBatch,
  eventHistoryLine,
  type EventLineLookup,
  firstMarkedTarget,
  forcedAttackNotice,
  permanentActionLabel,
  phaseSkippedNotice,
  duelTilePresentation,
  rageMustAttackNotice,
  refusedMoveLine,
  responseButtonLabel,
  sacrificeCastChoices,
  type SacrificeCastChoice,
  TARGET_ARROW_HEAD_LENGTH,
  undoBlockedReason,
  linkActionLabel,
  graveActionChoice,
  hauntlinkOverlap,
  landDropGuardApplies,
  LAND_DROP_CONFIRM_LABEL,
  LAND_DROP_NOTICE,
  isFreshConfirmPress,
  opponentCardHoldMs,
  orderedGraveyardSlots,
  shouldArmLandDrop,
  targetArrowShaftEnd,
  TARGET_PROMPT_LAYOUT,
  promoteStepPrompt,
  targetPromptTitle,
  underNote,
  type LandDropGuardInput,
  targetRingTone,
  toggleAttacker,
  unblockedDamage,
} from '../ui/duelPresentation';
import { fitDuelModal } from '../ui/duelModal';
import { duelResultScreen, phoneResultPicture, type PhoneResultPictureOptions, type ResultOutcome, type ResultPortrait } from '../ui/DuelResultScreen';
import { duelButtonPairCenters, duelModalLayout } from '../ui/duelModalPresentation';
import type { Rect } from '../ui/layout';
import { duelRecapLayout } from '../ui/duelRecapPresentation';
import { currentAccessibility } from '../ui/accessibility';
import { backGuard } from '../platform/backGuard';
import { isTauri } from '../platform/desktopWindow';
import { compactSceneMetrics } from '../platform/compactScenes';
import { readingHoldDelay } from '../platform/animPolicy';
import { CLUSTER_BUTTON, clusterControlX, DUEL_LAYOUT, duelHudType, foeLifeBadgeCenter, LIFE_BADGE_SIZE, LIFE_TARGET_RING, manaStripPitch, MY_CREATURES_OVER_BAND, myCreatureBand, PEARL_PILE, pickerGrid, SEVERED_PILE_HIT, UNDO_HIT } from '../ui/duelLayout';
import { shouldPlayVersusBumper, versusLeitmotifPitch } from '../ui/versusBumperPresentation';
import { activeVisibleSavedDeck } from '../ui/deckBuilderHelpers';
import { ModalGuard } from '../ui/Modal';
import { castActionCost, handCastChoices, sacrificeCandidates, sacrificeSelection, toggleSacrifice, whispersDeadline, type HandCastAction } from '../ui/castSacrifice';
import { confirmDeferredTarget, deferredTargetPrompt, dutyChoices, edictSacrificeSelection, lootDiscardSelection, toggleLootDiscard } from '../ui/drownedDeepChoices';
import { actionPicks, confirmedTargetSelection, removeLastTargetSelection, targetSelectionStep, toggleTargetSelection, type TargetSelectionAction } from '../ui/targetSelection';
import { showDutyPicker, showLootPicker, type ChoiceOverlay } from '../ui/choiceOverlays';
import { renderManaText } from '../ui/ManaText';
import { PHASE_TRACK_ROWS, phaseTrackRowForStep, type PhaseTrackRow } from '../ui/phaseTrack';
import { activatedText, cardGlossaryEntries, empowerText, KEYWORD_NAMES, manaCostText, promoteText, rigText, romanNumeral, rulesText, typeLine } from '../ui/rulesText';
import { PileView } from '../ui/PileView';
import { bakeKeywordIcons } from '../ui/KeywordIcons';
import {
  carryCastEligible,
  carryDropAccepted,
  carryTiltDeg,
  stepCarryFollow,
  type CarryFollowPose,
} from '../ui/castIntentPresentation';
import {
  bottomingNote,
  bottomingTitle,
  cardsLabel,
  coinFlipNote,
  discardNote,
  discardTitle,
  dragMoved,
  libraryStackPlates,
  mulliganNote,
  mulliganTitle,
  riffleShuffleMotion,
  stagedDropAccepted,
  stagedSlots,
  type StackRect,
} from '../ui/mulliganRitualPresentation';
import { groupReserveSlots, landFanSlots } from '../ui/reserveModalPresentation';
import { packRow, type RowPacking } from '../ui/rowPacking';
import { PearlWheel } from '../ui/PearlWheel';
import { cardMechanics } from '../data/glossary';
import { PEARLS } from '../data/cards/pearls';
import { gateOnArt } from '../ui/artGate';
import { loadPlaymatPicture, playmatPictureKey } from '../ui/playmatPicture';
import { qualityTier } from '../platform/quality';
import { duelArtIds, nextDuelArt, prefetchDuelArt } from '../ui/duelArt';
import { applyBackdrop, sceneStage } from '../ui/SceneBackdrop';
import { blockForecastLine, castLeavesLine, combatRecap, DUEL_PHONE, duelPhoneLayout, duelSheet, foreseeRank, duelPhoneReadback, focusCard, handRowLook, lifePlate, markAbilityBlockedReason, phoneSealCenter, phoneTriggerTitle, plainHistoryLine, shortReason, sideBoard, turnLineLabel, undoToastDetail, type DuelLayoutShape, type DuelPhoneLayout } from '../ui/duelCompact';
import { drawDuelSheet, type SheetArtTile } from '../ui/DuelPhoneSheet';
import { DuelPhoneChrome, type PhoneCombatRow, type PhoneFocusPanel, type PhoneFoot, type PhoneHandRow, type PhoneInspectPanel, type PhoneManaSlot, type PhonePanel, type PhonePinnedRow, type PhoneRecapPanel, type PhoneChoiceOption, type PhoneChoicePanel, type PhoneClaimsPanel, type PhoneCoinPanel, type PhoneMenuPanel, type PhoneResultPanel, type PhoneTargetPanel, type PhoneZonePanel } from '../ui/DuelPhoneChrome';
import { drawFocusBrackets, StackDisplay } from '../ui/StackDisplay';
import { colorInt, theme } from '../ui/theme';
import { backButton, modalShell, pager, panel, themedButton, type ModalShell, type ThemedButton } from '../ui/themeWidgets';
import { duelPanelAlpha } from '../ui/duelPanelPresentation';
import { pileTip, type PileZone } from '../ui/zoneContentsPresentation';
import { showZoneContents, type ZoneContentsAction, type ZoneContentsEntry, type ZoneContentsModal } from '../ui/ZoneContentsModal';
import { noteStoryDuel } from './StoryScene';

const HUMAN: PlayerId = 0;
const AI: PlayerId = 1;
/** Every card id this build reads, for decoding a Duel Deck Codes launch. */
const DUEL_CARD_IDS: readonly string[] = Object.keys(CARD_DB);
/** The AI seat's name in a Duel Deck Codes duel: the code carries no deck name. */
const DECK_CODE_OPPONENT_NAME = 'Shared deck';

/** Duel launch contract — see `DuelScene.create` / `DuelScene.build`. */
export interface DuelSceneData {
  /** Dev-only, presentation fixtures never start a live or recorded game. */
  a11yFixture?: DuelA11yFixtureName;
  a11yPage?: number;
  a11yCommitPick?: boolean;
  a11yOverlay?: 'pause' | 'replay-complete' | 'replay-unavailable' | 'recap' | 'coin' | 'result'
    | 'tutorial-pause' | 'tutorial-complete' | 'tutorial-ended';
  /** Dev-only, with `a11yFixture`: open the full-card inspect on this card. */
  a11yInspectCardId?: string;
  difficulty?: Difficulty;
  /** Practice above Hard: the Hard brain with this level's wider search. `difficulty` stays 'hard'. */
  practiceLevel?: PracticeSearchLevel;
  opponentId?: string;
  gauntletRung?: number;
  // Tutorial overrides (src/data/tutorial.ts): a fixed scripted duel. Absent
  // fields fall back to the normal save-/gauntlet-derived resolution.
  deckOverride?: string[];
  oppDeckOverride?: string[];
  /** Both seats' Warchests: the tutorial is reserve-native since classic retired. */
  landReserveOverride?: [string[], string[]];
  seedOverride?: number;
  aiOverride?: AIPlayer;
  tutorial?: boolean;
  limited?: LimitedDuelData['limited'];
  /** Story Mode (docs/plan-story-mode.md): the duel at this node of the active run, resolved through `storyDuelSetup`. */
  story?: { runId: string; nodeId: string };
  /** Duel Deck Codes: the AI pilots the pasted code's deck at this level, against the active deck. */
  /** A Duel any Deck duel; `name` is set when the player picked one of their own decks. */
  deckCode?: { code: string; level: DeckCodeLevel; name?: string };
  replay?: ReplayLog;
  /** Pick up the duel in progress (src/meta/savedDuel.ts); its launch comes from the save, so nothing else is read. */
  resume?: true;
  /** Dev-only, with `replay`: trailer footage, no replay chrome (src/dev/showcase.ts). */
  showcase?: { speed: number; deckName: string };
}

/** A saved duel played back to where it was left. */
interface ResumedDuel {
  saved: SavedDuel;
  game: Game;
  log: ReplayDraft;
  /** The end of a duel the game closed on before it could show the result. */
  ending: GameEvent | null;
}

/**
 * MouseManager.disableContextMenu() adds a DOM listener with no dedupe and
 * lives for the whole game, while DuelScene restarts per gauntlet rung —
 * calling it per create() leaks one listener per rung. Module flag = once
 * per game lifetime (an HMR reload resets both the flag and the game).
 */
let contextMenuDisabled = false;

/**
 * After an auto-skip hop advances the game state it retargets the single
 * smart button to the NEXT decision. A smart-button click already in flight
 * for the PREVIOUS decision would then be applied to the new one — and an
 * empty `declareAttackers` means "skip combat entirely", so a reflexive click
 * during a chain of skips could silently throw away a real attack. Swallow
 * smart-button presses for a brief window straddling any auto-skip transition
 * (comfortably under the 300 ms hop cadence). A deliberate click a beat later
 * still works.
 */
const AUTOSKIP_INPUT_LOCK_MS = 280;

const SEVER_ENABLED = true;
/** The Warchest's land drop in a sentence, under the Reserves (W-Reserves). */
const WARCHEST_NOTE = 'Each turn, move one land from your Warchest Reserves into your Active Warchest. Dual lands arrive tapped.';
const BOARD_CENTER_X = 640;

/**
 * Where the scene's travel animations, banners and prompts sit: the desktop
 * board's spots, or the phone's (src/ui/duelCompact.ts) when the Duel lays
 * itself out in the compact space.
 */
interface DuelStageFx {
  centerX: number;
  /** Last-resort targeting origin when a live source view has already disappeared. */
  arrowSource: { x: number; y: number };
  /** The readable stations a played card pauses at, and its scale there. */
  oppStation: { y: number; scale: number };
  myStation: { y: number; scale: number };
  /** Where your card leaves from when its hand position is unknown. */
  handSource: { x: number; y: number; scale: number };
  /** Opponent's casts and turn banners. */
  oppCast: { y: number; scale: number; labelDy: number };
  bannerY: number;
  /** The widest the turn banner's frame may grow: the board it sits over. */
  bannerMaxW: number;
}

/** The foe's portrait rim on the phone (T-03a); yours is gold. */
const PHONE_OPP_RIM = '#8a78c8';
/** Diameter of a Hauntlink disc riding a phone medallion. */
const PHONE_LINK_DISC = 24;
/** Height of the Darling zone's card on the phone board. */
const PHONE_DARLING_H = DUEL_PHONE.stripD + 4;

const DESKTOP_FX: DuelStageFx = {
  centerX: BOARD_CENTER_X,
  arrowSource: { x: BOARD_CENTER_X, y: 700 },
  oppStation: { y: 250, scale: 0.72 },
  myStation: { y: 430, scale: 0.6 },
  handSource: { x: BOARD_CENTER_X, y: 680, scale: 0.35 },
  oppCast: { y: 250, scale: 0.8, labelDy: -182 },
  bannerY: 74,
  bannerMaxW: 560,
};
const TARGET_SNAP_R = 60;
/** How long the board shows the spell or Duty that ended the duel before the result opens. */
const RESULT_HOLD_MS = 700;
/** The result opens where the duel's main button was. A press this soon after it shows was meant for that one, and is let go. */
const RESULT_BUTTONS_DEAF_MS = 400;
/** A pasted deck without a name, as the result calls it. */
const SHARED_DECK_RIVAL = 'the shared deck';
const CHOOSE_TARGET_FIRST = 'Choose a target first.';
const LEAVING_COUNTS_AS_LOSS = 'Closing the game counts as a loss.';
const LEAVE_DUEL_LABEL = 'Save and quit';
const DUEL_NOT_SAVED = 'Your browser refused to save this duel, so it stays open.';
const CARRY_HINT = 'Click the board to play this card. Click your hand to put it back.';
/** The tutorial steps that teach the main button, where Space and Enter may press it. */
const TUTORIAL_BUTTON_CUES: ReadonlySet<TutorialCueKind> = new Set(['advance', 'confirmAttack', 'confirmBlock']);
/** How long the phone's combat recap (T-09) stays after the last strike lands. */
const PHONE_RECAP_HOLD_MS = 2500;
const TARGET_ARROW_COLOR = 0xffd166;
/** Releasing a carried cast below this line returns it to the hand instead of casting. */
const CARRY_HAND_TOP_Y = 560;
/** Mulligan-ritual library stack anchor and its forgiving drop zone. */
const STACK_X = 1150;
const STACK_Y = 372;
const STACK_DROP: StackRect = { x: STACK_X, y: STACK_Y, halfW: 95, halfH: 125 };
/** Where the opening hand's cards stand beside that stack, and a hand decision with no stack. */
const OPENING_HAND_AREA = { x: 64, y: 200, width: 1000, height: 330 };
const HAND_DECISION_AREA = { x: 64, y: 200, width: 1152, height: 330 };
const DECISION_BUTTON_Y = 592;
const COLOR_SORT: readonly ManaColor[] = ['W', 'U', 'B', 'R', 'G', 'C'];
const ROW_GUTTER = 6;
const PERMANENT_BAND_SCALE = 0.55;
const PERMANENT_BAND_TILE_W = TILE_W * PERMANENT_BAND_SCALE;
const PERMANENT_BAND_MAX_SPACING = 98;
const PLAIN_CARD_BACK: WornCardBack = { id: null, finish: null };

/** A card of the library stack; the top one is a container when its back has a finish. */
type LibraryPlate = Phaser.GameObjects.Image | Phaser.GameObjects.Container;

type ViewableZone = 'deck' | 'graveyard' | 'severed';
/** The phone's zone sheet tabs: a graveyard beside its severed pile, the Active Warchest beside its Reserves. */
type PhoneZoneTab = ViewableZone | 'lands' | 'reserves' | 'hand' | 'pearls';
type DarlingCastAction = Extract<Action, { type: 'castDarling' }>;
type PendingCastAction = Extract<Action, { type: 'castSpell' }> | DarlingCastAction;
/** Putting a permanent on one of your creatures: a Hauntlink's link, or a rig (2.2). */
type LinkAction = Extract<Action, { type: 'linkHaunt' | 'attachRig' }>;
const isLinkAction = (action: Action | undefined): action is LinkAction =>
  action?.type === 'linkHaunt' || action?.type === 'attachRig';
type PendingTargetAction = PendingCastAction | LinkAction | DutyAction;
type PermanentRowLayoutBase = {
  cy: number;
  usable: number;
  tileWidth: number;
  maxSpacing: number;
  baseScale: number;
  depth: number;
  liftSelected: boolean;
};
type PermanentRowLayout = PermanentRowLayoutBase & (
  | { align: 'center'; x: number }
  | { align: 'left'; x0: number }
  | { align: 'right'; x1: number }
);
/** The phone's medallions: each permanent at its own spot, drawn round at one diameter. */
type PhoneRowLayout = {
  align: 'spots';
  spots: readonly { x: number; y: number }[];
  round: number;
  depth: number;
  liftSelected: boolean;
};
/**
 * Max total width of the hand fan. Narrower than the old flat row: fanned
 * cards overlap more, and the span must clear the commander portrait (left,
 * ends x214) and the smart-button cluster (right, starts x1062).
 *
 * On TOUCH devices the fan widens to keep the audited tap-pitch guarantee
 * (mobile-lan-plan §1.4: adjacent target centers ≥90px for hands ≤9 —
 * (900−300·0.6)/8 = 90 exactly at 9 cards). The wider fan's edges overlap
 * the portrait (non-interactive) and cede the rightmost card's outer ~30px
 * to the End turn chip's higher-depth rect — both harmless, and screen
 * space beats the tighter desktop aesthetic on a phone.
 */
const HAND_SPAN_MOUSE = 760;
const HAND_SPAN_TOUCH = 900;
/** The canvas line the hand's middle card stands on; every card's cost strip stays above the floor. */
const HAND_FLOOR_Y = 712;

/** The opponent's card on screen: `leave` moves it off, and `kept` says the player opened it to read. */
interface ShownOpponentCard {
  cardId: string;
  view: CardView;
  leave: () => void;
  kept: boolean;
  timer: Phaser.Time.TimerEvent;
}

interface PlayReveal {
  cardId: string;
  controller: PlayerId;
  permanentIid?: number;
  source?: { x: number; y: number; scale: number; angle: number };
}

/**
 * The duel scene: full match vs the AI, mouse only. Declarative re-render
 * after every action batch, with floating damage/life numbers driven by
 * events. Battlefield permanents render as compact BoardCardView tiles;
 * full card text is one hover (CardZoomPreview) or right-click (inspect
 * overlay) away.
 */
export class DuelScene extends Phaser.Scene {
  private a11yFixture: DuelA11yFixture | null = null;
  private duel!: Game;
  /** One-deep pre-action snapshot for local Undo; null when undo is unavailable. */
  private undoSnapshot: Game | null = null;
  /**
   * Why Undo is off after your last action: it showed you a card that was
   * hidden before it (undoBlockedReason). Null whenever that action could be
   * taken back, and cleared wherever the snapshot itself dies.
   */
  private undoBlocked: string | null = null;
  /** Replay recording for this duel (src/meta/Replay.ts); null = not recorded (tutorial). */
  private replayDraft: ReplayDraft | null = null;
  /** The launch this duel can be saved and restarted with. */
  private launch: SavedDuelLaunch = {};
  /** The saved deck this duel was launched with; null where the mode supplies the deck. */
  private launchDeck: SavedDeck | null = null;
  /** The duel being picked up, until `beginDuel` has put it on the table. */
  private resumed: ResumedDuel | null = null;
  /** The last save reached storage, so closing the game loses nothing. */
  private duelSaved = false;
  /** Read-only playback state. A replay never shares the recorder draft. */
  private replayLog: ReplayLog | null = null;
  private replayMode = false;
  /** Daily quest progress when this duel began, for the result's quest rows. */
  private questsBefore: ReadonlyMap<string, number> = new Map();
  private replayCursor = 0;
  private replayPlaying = false;
  private replaySpeed: 1 | 2 | 4 = 1;
  /** Dev-only showcase playback: the replay plays itself with no chrome. */
  private showcase: { speed: number; deckName: string } | null = null;
  private replayTimer: Phaser.Time.TimerEvent | null = null;
  private replayGuard = new ModalGuard();
  private replayControls: Phaser.GameObjects.Container | null = null;
  private replayPlayButton: ThemedButton | null = null;
  private replaySpeedButton: ThemedButton | null = null;
  private replayOutcome: Phaser.GameObjects.Container | null = null;
  private reserveFormatsEnabled = false;
  private replayOutcomeShell: ModalShell | null = null;
  private undoBtn!: Phaser.GameObjects.Text;
  /** Always-on combat ledger shown while you assign blocks. */
  private combatPreviewText!: Phaser.GameObjects.Text;
  /** What to do now, in the strip between the boards (`stripLine`). */
  private promptText!: Phaser.GameObjects.Text;
  /** The duel is over and the result waits for the board (`holdResult`). */
  private resultHeld = false;
  /** The targeting line the strip shows, set with the target prompt. */
  private targetLine: string | null = null;
  /** Undo target, beside that line. */
  private stripUndo: ThemedButton | null = null;
  /** How to play a lifted card, shown for the first lift while no duel is on record yet. */
  private carryHint: 'unused' | 'showing' | 'done' = 'unused';
  private ai!: AIPlayer;
  private difficulty: Difficulty = 'easy';
  /** Practice's Expert or Master, else null. Rewards count it as Hard; the record keeps its own count. */
  private practiceLevel: PracticeSearchLevel | null = null;
  private opponent: Avatar | null = null; // set in gauntlet mode
  private gauntletRung: number | null = null;
  /** Live run roster cached before results can clear the run from the save. */
  private gauntletRosterOrder: readonly number[] | null = null;
  private views = new Map<number, BoardCardView>(); // battlefield iid → tile
  /** Whose each tile was at the last sync, so a line can still name a permanent that has left. */
  private viewSides = new Map<number, PlayerId>();
  private handViews: CardView[] = [];
  /** Last rendered hand, retained briefly only so rebuild exits can read as motion. */
  private renderedHand: { cardId: string; view: CardView; playable: boolean }[] = [];
  /** Previous canonical hand snapshot; reset on every DuelScene create/restart. */
  private previousHand: string[] | null = null;
  /** Last fan poses indexed by canonical hand slot, used if a live origin is unavailable. */
  private handPoses = new Map<number, { x: number; y: number; scale: number; angle: number }>();
  private handDecor: Phaser.GameObjects.GameObject[] = [];
  private landPositions = new Map<string, { x: number; y: number }>();
  private boardTargets = new Map<number, { x: number; y: number; scale: number }>();
  private reservePositions = new Map<string, { x: number; y: number; scale: number; angle: number }>();
  /** Public Darlings command-zone cards, rebuilt from the redacted public view. */
  private darlingZoneViews: CardView[] = [];
  private darlingZoneDecor: Phaser.GameObjects.GameObject[] = [];
  private darlingZoneControls: Phaser.GameObjects.GameObject[] = [];
  private darlingZonePositions = new Map<PlayerId, { x: number; y: number; scale: number; angle: number }>();
  private manaPips: (Phaser.GameObjects.Image | Phaser.GameObjects.Text)[] = [];
  private manaStripZones: Phaser.GameObjects.Zone[] = [];
  /** Your mana strip's live pitch (wider than the tuned step at large text). */
  private myManaPitch: number = DUEL_LAYOUT.myManaStrip.step;
  /**
   * The board and HUD geometry the scene reads: the desktop's "immersive fan"
   * (wireframe 1a, src/ui/duelLayout.ts), or the phone's places restated in
   * that shape (src/ui/duelCompact.ts) when the Duel draws its compact layout.
   */
  private L: DuelLayoutShape = DUEL_LAYOUT;
  /** The phone layout (docs/plan-mobile-overhaul.md C4), or null on the desktop board. */
  private phone: DuelPhoneLayout | null = null;
  private phoneChrome: DuelPhoneChrome | null = null;
  private fx: DuelStageFx = DESKTOP_FX;
  /** The smart button's last danger state, which the phone's primary mirrors. */
  private smartDanger = false;
  /** The phone's command column shows the history instead of the hand. */
  private phoneHistoryOpen = false;
  /** A hand card opened on the phone (T-04, M17): Cast, Empower or Cancel. */
  private phoneFocus: { handIndex: number; cardId: string } | null = null;
  /** A card read in full on the phone (T-05): the column's keyword guide. */
  private phoneInspect: PhoneInspectPanel | null = null;
  /** What the phone's Undo toast takes back (M20). */
  /** The phone's combat damage recap (T-09), shown through the strikes and a moment after. */
  private phoneRecap: PhoneRecapPanel | null = null;
  /** A zone open on the phone (W-GraveYours, W-Reserves): whose, which tab, and the card the column shows. */
  private phoneZone: { player: PlayerId; tab: PhoneZoneTab; pick: number; scroll?: number } | null = null;
  /** A cast or Duty question in the phone's column (W-TitheHow, W-Empower, W-DutyPick), in place of the desktop chooser. */
  private phoneChoice: { panel: PhoneChoicePanel; foot: PhoneFoot } | null = null;
  /** The coin flip while it asks in the phone's column (T-01a, T-01b). */
  private phoneCoin: { panel: PhoneCoinPanel; foot: PhoneFoot } | null = null;
  /** The opening hand on the phone (T-02a, T-02b): the card shown large, and which decision it is. */
  private phoneMullFocus: number | null = null;
  private phoneMullStage: string | null = null;
  private phoneConcedeArmed = false;
  /** The duel's menu is open in the phone's column (T-12a). */
  private phoneMenu = false;
  /** A finished duel's rewards and way on in the phone's column (T-11a, T-11b). */
  private phoneResult: { panel: PhoneResultPanel; foot: PhoneFoot } | null = null;
  private phoneResultBand: Phaser.GameObjects.Container | null = null;
  /** "Board full" on each side's strip (N-09), made on first need. */
  private phoneBoardFull: Record<PlayerId, Phaser.GameObjects.Container | null> = { 0: null, 1: null };
  /** Each side's Pearls (2.1): the circle in the pile columns, or on the phone at the strip's far end. */
  private pearlPiles!: Record<PlayerId, PileView>;
  private phonePearls: Record<PlayerId, { wheel: PearlWheel; zone: Phaser.GameObjects.Zone } | null> = { 0: null, 1: null };
  /** Whether that side's Pearls are drawn: yours from the start if your deck reads them, the foe's from their first Pearl. */
  private pearlsShown: Record<PlayerId, boolean> = { 0: false, 1: false };
  /** What each side held at the last sync, so an arrival is announced once; null before the first. */
  private pearlsHeld: Record<PlayerId, readonly string[] | null> = { 0: null, 1: null };
  /** The Mandate's sheet is open on the phone (N-04). */
  private phoneMandate = false;
  /** This duel's Mandate claims, oldest first, for that sheet's column. */
  private mandateClaims: MandateClaim[] = [];
  /** Life each player has gained this turn, summed from `lifeChanged` (the engine keeps only whether they did). */
  private lifeGainedThisTurn: [number, number] = [0, 0];
  /** Each spell's card by its stack id, so a claim can name the spell that made it. */
  private spellCards = new Map<number, string>();
  private undoDetail = '';
  /** Desktop-only hover preview markers for the exact auto-tap mana plan. */
  private manaPlanMarks: Phaser.GameObjects.GameObject[] = [];
  private previousManaSignature: string | null = null;
  private previousDarlingZoneSignature: string | null = null;
  private hud!: {
    myLife: Phaser.GameObjects.Text;
    oppLife: Phaser.GameObjects.Text;
    /** Left-rail turn pill plus right-side display-only phase rows. */
    turnPill: { fill: Phaser.GameObjects.Graphics; label: Phaser.GameObjects.Text };
    phaseRows: { fill: Phaser.GameObjects.Graphics; label: Phaser.GameObjects.Text }[];
    /** Smart-button label; input lives on `passArc` (the circle is the button). */
    button: Phaser.GameObjects.Text;
  };
  /** The circular smart button (wireframe 1a "PASS"); relabeled per decision. */
  private passArc!: Phaser.GameObjects.Arc;
  /** Public stack cards shown only while a response decision is live. */
  private stackDisplay!: StackDisplay;
  /** Deck/grave/hand pile indicators. Severed slots are reserved behind SEVER_ENABLED. */
  private oppDeckPile!: PileView;
  private oppGravePile!: PileView;
  private oppHandPile!: PileView;
  private oppSeveredPile!: PileView;
  private oppReservePile!: PileView;
  private myDeckPile!: PileView;
  private myGravePile!: PileView;
  private mySeveredPile!: PileView;
  private myReservePile!: PileView;
  /** Bottom-left commander portrait — the player's deck face card, reactive. */
  private portrait!: CommanderPortrait;
  /** Top-right mirror of the player portrait — the opponent's deck face, reactive. */
  private oppPortrait!: CommanderPortrait;
  /** Derived identity (create()): portraits cost zero new art (opponents.ts idiom). */
  private myDeckName = '';
  private myDeckColorStyle: DeckColorStyle = 'other';
  /** Active saved-deck cosmetics for the human side; replay/override decks stay default. */
  private humanLandStyle: LandStyleMap | null = null;
  /** Account playmat snapshot for this duel instance, including gauntlet restarts. */
  private playmat: PlaymatDefinition = PLAYMATS[0];
  private myFaceCardId: string | null = null;
  /** Premium hero portrait texture (a bought theme deck's exclusive art), or null. */
  private myHeroTextureKey: string | null = null;
  private oppFaceCardId: string | null = null;
  /** Entry-only overlay. Internal scene restarts consume the one-shot skip marker. */
  private versusBumper: VersusBumper | null = null;
  private versusBumperActive = false;
  private internalRestartPending = false;
  private selectedAttackers = new Set<number>();
  private blockAssignments: { blocker: number; attacker: number }[] = [];
  private pendingBlocker: number | null = null;
  private pendingCasts: PendingTargetAction[] | null = null;
  /** Visual choice only; pendingCasts keeps the existing targeting input guards active. */
  private pendingSacrifice: { casts: HandCastAction[]; selected: number[] } | null = null;
  private targetPicks: TargetRef[] = [];
  /** A submitted pick remains readable during the cast presentation, never as an input candidate. */
  private committedPicks: TargetRef[] = [];
  private committedPickTimer: Phaser.Time.TimerEvent | null = null;
  private committedGraveReadout: Phaser.GameObjects.Container | null = null;
  private targetPicksUnordered = false;
  private targetsExact = false;
  private edictPicks: number[] = [];
  private choiceState: Game['state'] | null = null;
  /** The target Space and Enter would pick; null until a key marks one. */
  private keyboardTarget: TargetRef | null = null;
  private lootPicker: ChoiceOverlay | null = null;
  private dutyPicker: ChoiceOverlay | null = null;
  private dutyConfirm: (() => void) | null = null;
  private dutyFinishButton: ThemedButton | null = null;
  private dutyHighlights = new Set<number>();
  private dutyActionsBySource = new Map<number, DutyAction[]>();
  /** Your repeatable mana abilities usable now (1.9 A1.5's pump), by creature; enumerated with the Duties. */
  private pumpActionsBySource = new Map<number, ManaPumpAction[]>();
  private dutyActionsState: Game['state'] | null = null;
  /** The open pump ticker's step (-1, +1), for the arrow keys; null when no ticker is open. */
  private pumpTickerStep: ((delta: number) => void) | null = null;
  /** This batch's `damageMarked` events a Hunt's exchange draws itself (`huntDrawnDamage`). */
  private huntDrawn: ReadonlySet<GameEvent> = new Set();
  /**
   * Hunt exchanges drawn once the board has synced: every Hunt outside a
   * full-motion sequence, and one whose hunter has no tile yet (an arrival or
   * Empower hunter, cast this batch). Positions are captured at narration for
   * the tiles that exist then, so a creature the Hunt killed is still struck
   * where it stood; each creature's card and side are kept too, so one that
   * never had a tile (a hunter that died in its own Hunt) still strikes.
   */
  private pendingHuntFx: { hunt: HuntedEvent; at: Map<number, { x: number; y: number }>; creatures: Map<number, HuntCreature> }[] = [];
  /** The pump notice has been shown in this combat (`offerCombatPump`). */
  private combatPumpOffered = false;
  /** CastIntent carry: a lifted untargeted spell or Reserves land awaiting its placing click. */
  private carry: {
    action: Extract<Action, { type: 'castSpell' | 'playLand' }>;
    proxy: CardView;
    ghost: Phaser.GameObjects.GameObject | null;
    curtain: Phaser.GameObjects.Rectangle;
    pose: CarryFollowPose;
    home: { x: number; y: number; scale: number; angle: number };
    /** Hand casts hide their fan card while carried; a land carry has none. */
    handView: CardView | null;
  } | null = null;
  /** Land-carry R2: the playable reserve kinds fanned above the pile. */
  private landFan: { root: Phaser.GameObjects.Container; curtain: Phaser.GameObjects.Rectangle } | null = null;
  /** Right edge of your mana bead row — where the land-carry ghost bead sits. */
  private myManaRowEndX: number | null = null;
  private arrows!: Phaser.GameObjects.Graphics;
  /** Per-face legal-target outlines; portrait rings live on CommanderPortrait itself. */
  private lifeTargetRings!: { my: Phaser.GameObjects.Graphics; opp: Phaser.GameObjects.Graphics };
  private overlay: Phaser.GameObjects.Container | null = null;
  /** Display-only source card and relevant ability text for mandatory arrival targets. */
  private targetPrompt: Phaser.GameObjects.Container | null = null;
  private guard = new ModalGuard();
  private toasts: Toast | null = null;
  private toastHeldForTurnBoundary = false;
  private inspect: Phaser.GameObjects.Container | null = null;
  private inspectGuard = new ModalGuard();
  private inspectMove: ((p: Phaser.Input.Pointer) => void) | null = null;
  private zoom!: CardZoomPreview;
  private menuBtn!: Phaser.GameObjects.Text;
  /** In-game pause/menu overlay (Resume · quick toggles · Concede) + its guard. */
  private pauseOverlay: Phaser.GameObjects.Container | null = null;
  private pauseGuard = new ModalGuard();
  /** Public zone browser: graveyards, public severed piles, player deck, and land stacks. */
  private zoneModal: ZoneContentsModal | null = null;
  private zoneGuard = new ModalGuard();
  /** Set when inspect was opened FROM a zone modal: closing inspect returns there. */
  private zoneModalReturn: (() => void) | null = null;
  /** Graveyard-target chooser (Summon the Dead etc.): pick which creature to return. */
  private gravePicker: Phaser.GameObjects.Container | null = null;
  /** Where the open picker drew each option, for the keyboard's mark. */
  private gravePickerSpots: { ref: TargetRef; x: number; y: number; halfW: number; halfH: number }[] = [];
  private gravePickerGuard = new ModalGuard();
  private empowerChooser: Phaser.GameObjects.Container | null = null;
  private empowerChooserGuard = new ModalGuard();
  /** Two-tap concede guard (settings.confirmDestructive); armed by the first tap. */
  private concedeArmed = false;
  private discardPicks = new Set<number>();
  private foreseeBottomPicks = new Set<number>();
  /** Texture key for the deck's card back; the library renders face-down with it. */
  private humanCardBackKey = 'cardback';
  /** What each side's face-down cards wear, yours first. */
  private cardBacks: [WornCardBack, WornCardBack] = [PLAIN_CARD_BACK, PLAIN_CARD_BACK];
  /**
   * Optional first-launch tutorial mode (src/data/tutorial.ts). When set, this
   * duel runs a scripted line (fixed decks + seed + `ScriptAI`) under a
   * coach-mark guide; auto-skip is off and results route to `tutorialComplete`
   * instead of the ranked win/loss path.
   */
  private tutorial = false;
  /**
   * The human deck exactly as this duel was launched, held only so the
   * end-of-duel anonymous digest can derive colours, curve and precon-ness from
   * it (src/net/signals.ts). Nothing on it is ever emitted, and it is replaced
   * on every create().
   */
  private signalDeck: DuelSignalDeck | null = null;
  private limited: LimitedDuelData['limited'] | null = null;
  /**
   * Draft-mode Limited matches are played against the persona seated at
   * `matchIndex + 1` of the bot draft. Like the gauntlet `opponent`, it only
   * skins identity (name/portrait) and Personality knobs onto the brain the
   * difficulty ladder picks — never the deck (that's `oppDeckOverride`).
   */
  private limitedPersona: DraftPersona | null = null;
  /**
   * Story Mode: the run and node this duel was launched for, and the setup
   * `storyDuelSetupFor` resolved for it (decks, reserves, Darlings, seed, avatar).
   */
  private story: StoryDuelRef | null = null;
  private storySetup: StoryDuelSetup | null = null;
  /** A Duel Deck Codes duel: the code (for the way back) and the deck it fields for the AI. */
  private codeDuel: { code: string; deck: DeckCodeOpponent; name: string; level: DeckCodeLevel } | null = null;
  private coach: CoachMark | null = null;
  /**
   * Hard-constrains input to the one control the current coach mark points at:
   * every sync it deadens `overlayGuardTargets()` minus the spotlighted target,
   * so the player can only take the taught action (and can't, e.g., cast the
   * Charm early and end the tutorial before its beat).
   */
  private tutorialGuard = new ModalGuard();
  /** The one control the tutorial leaves live, where the keyboard's mark belongs. */
  private tutorialSpot: Phaser.GameObjects.GameObject | null = null;
  private tutGoalShown = false;
  private tutWarchestInfoShown = false;
  private tutManaInfoShown = false;
  private tutSicknessShown = false;
  private tutInspectShown = false;
  private tutHealInfoShown = false;
  private tutAttacked = false;
  private tutAttackInfoShown = false;
  private tutBlocked = false;
  /** Ritual (sorcery-timing) + Charm (instant-timing) lesson progress. */
  private tutRitualCast = false;
  private tutRitualInfoShown = false;
  private tutCharmCast = false;
  private tutCharmInfoShown = false;
  private tutCompleted = false;
  /**
   * Dev-only: draw the tutorial's own chrome (the pause menu's Leave tutorial
   * row and its "Tutorial" matchup line) over a fixture board without turning
   * on the live tutorial, so no coach ticks and Leave tutorial stays inert
   * (`leaveTutorial` still requires `tutorial`); nothing writes the save.
   */
  private a11yTutorialChrome = false;
  /** A tap-to-continue info card is up; the guide waits for its dismissal. */
  private coachInfoActive = false;
  private aiTimer: Phaser.Time.TimerEvent | null = null;
  private coinChoiceTimer: Phaser.Time.TimerEvent | null = null;
  private autoSkipTimer: Phaser.Time.TimerEvent | null = null;
  /** Scene-clock time of the last auto-skip transition; guards the smart-button race. */
  private lastAutoSkipAt = -Infinity;
  private skipText!: Phaser.GameObjects.Text;
  private ended = false;
  /** The engine ended this duel in a draw (`winner: 'draw'`). Scored as a loss; only the result copy names it. */
  private drawnResult = false;
  /** Device-level touch profile (copy text only — behavior gates per-pointer). */
  private touch = false;
  /** Right-edge move-history slide-out (mirrors the log feed). */
  private history!: HistoryPanel;
  /** Themed attack-animation renderer (lunges + per-archetype impact FX). */
  private combatFx!: CombatFx;
  /**
   * Sequenced-combat mode (feature: "slower combat"): while a combat-damage
   * batch plays back attacker-by-attacker (planCombat → renderCombatStep), the
   * board sync + AI/auto-skip/end-turn follow-ups are DEFERRED to the sequence's
   * finish, so the pre-combat board stays on screen and each strike reads. Only
   * engages at `animations: 'full'`; reduced/off keep the instant path.
   */
  private animatingCombat = false;
  private combatTimers: Phaser.Time.TimerEvent[] = [];
  /**
   * End-turn fast-forward MODE (feature 2): auto-passes your trivial phases but
   * pauses at a declare-attackers where you have eligible attackers (your chosen
   * "stop if I can attack" behavior) and at mandatory picks, resuming after.
   * Supersedes maybeAutoSkip while active; clears when the turn flips to the AI.
   */
  private endingTurn = false;
  private endTurnTimer: Phaser.Time.TimerEvent | null = null;
  private endTurnBtn!: Phaser.GameObjects.Text;
  /** transient center banner shown on each turn change (self-destroys). */
  private turnBanner?: Phaser.GameObjects.Container;
  private previousLife: [number, number] | null = null;
  /** The Mandate's seal (2.0 lane B4); null until the board is built. */
  private mandateSeal: MandateSeal | null = null;
  private previousPhaseRow: PhaseTrackRow | null = null;
  private forecastWasLethal = false;
  /** Underlying life-driven tension survives a temporary lethal-visible bed. */
  private duelTensionActive = false;
  /** Empty-block confirmation is scene-local and never changes the submitted action. */
  private noBlockArmed = false;
  private landDropArmed = false;
  private landDropArmTimer: Phaser.Time.TimerEvent | null = null;
  private noBlockArmTimer: Phaser.Time.TimerEvent | null = null;
  /** Clear the no-block arm when a decision kind changes, before stale input can land. */
  private lastAwaitingKind: string | null = null;
  /** The opponent's card on screen. The AI, the auto-passes and a replay wait until it leaves. */
  private shownCard: ShownOpponentCard | null = null;
  private pendingPlayReveals: PlayReveal[] = [];
  private humanPlayOrigin: { cardId: string; source: { x: number; y: number; scale: number; angle: number } } | null = null;
  private playRevealGhosts = new Set<CardView>();
  /** Retell action ids stay available until their graveyard exit is narrated. */
  private retellSpellIds = new Set<number>();
  private retellCardsInFlight = new Set<string>();
  private whispersSpellIds = new Set<number>();
  /** Link ids announced by the engine before their host-linked death event. */
  private brokenHauntlinks = new Set<number>();

  constructor() {
    super('Duel');
  }

  /**
   * The card-art gate (1.8, `src/ui/artGate.ts`). Card art streams in behind
   * the menu now, so a duel launched in the first seconds of a session waits
   * for its own cards and nothing else — the tutorial duel is four art files.
   * While art streams through the art store (1.9 lane D) the gate's lease
   * holds the duel's set until SHUTDOWN, and a Tower rung's restart keeps what
   * the next rung shares (`src/ui/duelArt.ts`).
   *
   * The body below is unchanged, wrapped as-is as `build`.
   */
  create(data: DuelSceneData = {}): void {
    this.a11yFixture = null;
    this.a11yTutorialChrome = false;
    this.data.set('a11yReady', false);
    if (import.meta.env.DEV && data.a11yFixture) {
      void import('../dev/duelA11yFixtures').then(({ wave2DDuelFixture }) => {
        if (!this.sys.isActive()) return;
        const fixture = wave2DDuelFixture(data.a11yFixture!);
        this.a11yFixture = fixture;
        const ids = [...new Set([
          ...fixture.state.battlefield.map(p => p.cardId), ...fixture.state.stack.map(p => p.cardId),
          ...fixture.state.players.flatMap(p => [...p.hand, ...p.graveyard, ...p.deck].map(cardIdOf)),
        ])];
        gateOnArt(this, ids, () => this.build({ ...data, deckOverride: STARTER_DECKS[0].cards,
          oppDeckOverride: STARTER_DECKS[1].cards, seedOverride: 19 }));
      });
      return;
    }
    this.resumed = null;
    if (data.resume) {
      const resumed = this.openSavedDuel();
      if (!resumed) {
        this.scene.start('MainMenu');
        return;
      }
      this.resumed = resumed;
      data = { ...resumed.saved.launch };
    }
    this.launch = {
      difficulty: data.difficulty, practiceLevel: data.practiceLevel, opponentId: data.opponentId, gauntletRung: data.gauntletRung,
      deckOverride: data.deckOverride, oppDeckOverride: data.oppDeckOverride, landReserveOverride: data.landReserveOverride,
      seedOverride: data.seedOverride, limited: data.limited, story: data.story, deckCode: data.deckCode,
    };
    // The gate's lease takes over the prefetch made when this opponent was chosen.
    nextDuelArt.handOver(() =>
      gateOnArt(this, this.duelArtFor(data), () => this.build(data)),
    );
  }

  /**
   * Play the saved duel back to where it was left. When this version of the
   * game can't, the duel is called off: no loss, and its rung, match or story
   * stop is still to play.
   */
  private openSavedDuel(): ResumedDuel | null {
    const saved = Services.savedDuel.current;
    if (!saved) return null;
    const { story, deckCode, opponentId } = saved.launch;
    const known = (!opponentId || AVATARS.some((avatar) => avatar.id === opponentId))
      && (!story || storyDuelSetupFor(Services.save.data.story, CARD_DB, story).ok)
      && (!deckCode || deckCodeOpponent(deckCode.code, CARD_DB, DUEL_CARD_IDS).ok);
    const rebuilt = known ? rebuildSavedDuel(saved, CARD_DB) : null;
    if (!rebuilt) {
      Services.savedDuel.callOff();
      Services.save.flush();
      queueToast(duelCalledOffNotice());
      return null;
    }
    const { game, log, eventLog } = rebuilt;
    return { saved, game, log, ending: eventLog.find((e) => e.e === 'gameEnded') ?? null };
  }

  /**
   * Save the duel as it stands. Called after every action and again once its
   * events are on the board, so closing the game at any moment loses nothing.
   */
  private saveDuel(): boolean {
    if (!this.replayDraft || this.ended) return false;
    this.duelSaved = Services.savedDuel.write(saveDuelRecord({
      launch: this.launch,
      deck: this.launchDeck,
      log: this.replayDraft,
      ai: this.ai,
      game: this.duel,
      told: {
        history: this.history.lines.map(({ text, cardId, heading }) => ({ text, cardId, heading })),
        claims: this.mandateClaims,
        lifeGained: this.lifeGainedThisTurn,
      },
    }));
    return this.duelSaved;
  }

  /** Save and quit, from the Duel menu. */
  private leaveDuel(): void {
    if (!this.saveDuel()) {
      if (this.phoneMenu) this.closePhoneMenu();
      else {
        this.tearDownPauseMenu();
        this.maybeAutoSkip();
      }
      this.showTransientNotice(DUEL_NOT_SAVED);
      return;
    }
    Services.save.flush();
    this.scene.start('MainMenu');
  }

  /**
   * The art a launch needs. A story duel's decks come from the run, not the
   * saved deck `duelArtIds` reads, so it is described to it as overrides.
   */
  private duelArtFor(data: DuelSceneData): string[] {
    const save = Services.save.data;
    if (this.resumed) {
      // The decks as they were dealt, whatever has happened to the saved deck since.
      const { decks, landReserves, darlings } = this.resumed.log;
      const ids = duelArtIds({
        ...data, deckOverride: decks[0], oppDeckOverride: decks[1], ...(landReserves ? { landReserveOverride: landReserves } : {}),
      }, save, FEATURES.reserveFormats);
      for (const darling of darlings ?? []) if (darling) ids.push(darling);
      return ids;
    }
    const code = data.deckCode && !data.replay ? deckCodeOpponent(data.deckCode.code, CARD_DB, DUEL_CARD_IDS) : null;
    if (code?.ok) {
      const ids = duelArtIds({ ...data, oppDeckOverride: code.deck.cards }, save, FEATURES.reserveFormats);
      ids.push(...code.deck.landReserve);
      if (code.deck.darlingId) ids.push(code.deck.darlingId);
      return ids;
    }
    const resolved = data.story && !data.replay ? storyDuelSetupFor(save.story, CARD_DB, data.story) : null;
    if (!resolved?.ok) return duelArtIds(data, save, FEATURES.reserveFormats);
    const { config, avatarId } = resolved.setup;
    const ids = duelArtIds({
      deckOverride: config.decks[0] as string[],
      oppDeckOverride: config.decks[1] as string[],
      opponentId: avatarId,
      landReserveOverride: config.landReserves as [string[], string[]],
    }, save, FEATURES.reserveFormats);
    for (const darling of config.darlings ?? []) if (darling) ids.push(darling);
    return ids;
  }

  /**
   * Resolve a story launch through meta before anything is built. Refused (the
   * run moved on, or the flag is off): a notice, and back to the Story screen.
   */
  private resolveStoryLaunch(data: DuelSceneData): boolean {
    this.story = null;
    this.storySetup = null;
    if (!data.story || data.replay) return true;
    const resolved = FEATURES.storyLive
      ? storyDuelSetupFor(Services.save.data.story, CARD_DB, data.story)
      : null;
    if (!resolved?.ok) {
      if (resolved) queueToast(storyDuelUnavailableNotice(resolved.reason));
      this.scene.start(FEATURES.storyLive ? 'Story' : 'MainMenu');
      return false;
    }
    this.story = { runId: data.story.runId, nodeId: data.story.nodeId };
    this.storySetup = resolved.setup;
    noteStoryDuel(Services.save.data.story, Services.save.data.story.activeRun!);
    return true;
  }

  /**
   * Resolve a Duel Deck Codes launch before anything is built. A code that no
   * longer reads (a restart after the card list changed cannot happen, but a
   * hand-made launch can) goes back to the code screen with the reason.
   */
  private resolveCodeLaunch(data: DuelSceneData): boolean {
    this.codeDuel = null;
    if (!data.deckCode || data.replay) return true;
    const resolved = deckCodeOpponent(data.deckCode.code, CARD_DB, DUEL_CARD_IDS);
    if (!resolved.ok) {
      this.scene.start('DeckCode', { code: data.deckCode.code, notice: resolved.message });
      return false;
    }
    this.codeDuel = { code: data.deckCode.code, deck: resolved.deck, name: data.deckCode.name?.trim() || DECK_CODE_OPPONENT_NAME, level: data.deckCode.level };
    return true;
  }

  /** The replay's story labels, the same fields the headless runner records. */
  private storyReplayLabels(setup: StoryDuelSetup): StoryReplayContext {
    const run = Services.save.data.story.activeRun!;
    return {
      runId: run.runId,
      characterId: run.characterId,
      act: run.act,
      nodeId: setup.nodeId,
      nodeKind: setup.nodeKind as StoryReplayContext['nodeKind'],
      endlessLoop: run.endlessLoop,
    };
  }

  private build(data: DuelSceneData): void {
    const internalRestart = this.internalRestartPending;
    this.internalRestartPending = false;
    this.versusBumper?.destroy();
    this.versusBumper = null;
    this.versusBumperActive = false;
    // A restart already destroyed the display objects; only the state survives.
    this.carry = null;
    this.landFan = null;
    this.myManaRowEndX = null;
    this.myManaPitch = DUEL_LAYOUT.myManaStrip.step;
    this.reserveFormatsEnabled = FEATURES.reserveFormats;
    if (!this.reserveFormatsEnabled && data.replay?.format) {
      this.scene.start('Profile');
      return;
    }
    // When present, an avatar drives the deck and personality. Gauntlet
    // inherits that avatar's tuned difficulty; Practice may explicitly
    // override the brain tier while keeping the real deck and temperament.
    this.replayLog = data.replay ?? null;
    this.replayMode = this.replayLog !== null;
    this.questsBefore = new Map(dailyQuestStatuses(Services.save.data, todayString()).map((quest) => [quest.id, quest.progress]));
    if (!this.resolveStoryLaunch(data)) return;
    const story = this.storySetup;
    if (!this.resolveCodeLaunch(data)) return;
    const resumed = this.resumed;
    const codeDuel = this.codeDuel;
    // storyDuelSetup builds plain card-id lists (GameConfig types them wider).
    const storyDecks = story ? [story.config.decks[0] as string[], story.config.decks[1] as string[]] : null;
    this.showcase = import.meta.env.DEV && this.replayMode && data.showcase ? data.showcase : null;
    this.replayCursor = 0;
    this.replayPlaying = false;
    this.replaySpeed = 1;
    this.replayTimer = null;
    this.replayControls = null;
    this.replayPlayButton = null;
    this.replaySpeedButton = null;
    this.replayOutcome = null;
    this.replayOutcomeShell = null;
    this.replayGuard = new ModalGuard();
    // A story duel faces its node's avatar with its personality and the brain
    // storyDuelSetup names (the avatar's own, capped on early endless loops), and is never a rung, Limited match or
    // tutorial.
    this.opponent = data.replay?.context.opponentId
      ? this.avatarForReplay(data.replay.context.opponentId)
      : story
        ? storyAvatarById(story.avatarId)
        : data.opponentId
          ? avatarById(data.opponentId)
          : null;
    this.gauntletRung = story ? null : data.replay?.context.gauntletRung ?? data.gauntletRung ?? null;
    this.gauntletRosterOrder = null;
    this.difficulty = resolveDuelDifficulty(
      data.replay?.context.difficulty,
      story ? story.difficulty : codeDuel ? 'hard' : data.difficulty,
      this.opponent?.difficulty,
      this.gauntletRung,
    );
    this.tutorial = story ? false : data.tutorial ?? false;
    this.limited = story ? null : data.limited ?? null;
    this.practiceLevel = !story && !codeDuel && !this.replayMode && !this.tutorial && !this.limited
      && this.gauntletRung === null && this.difficulty === 'hard' ? data.practiceLevel ?? null : null;
    this.limitedPersona = !this.replayMode && this.limited?.opponentPersonaId
      ? draftPersonaById(this.limited.opponentPersonaId)
      : null;
    this.tutGoalShown = false;
    this.tutWarchestInfoShown = false;
    this.tutManaInfoShown = false;
    this.tutSicknessShown = false;
    this.tutInspectShown = false;
    this.tutHealInfoShown = false;
    this.tutAttacked = false;
    this.tutAttackInfoShown = false;
    this.tutBlocked = false;
    this.tutRitualCast = false;
    this.tutRitualInfoShown = false;
    this.tutCharmCast = false;
    this.tutCharmInfoShown = false;
    this.tutCompleted = false;
    this.coachInfoActive = false;
    this.coach = null;
    this.tutorialGuard = new ModalGuard();
    this.tutorialSpot = null;
    this.views = new Map();
    this.viewSides = new Map();
    this.handViews = [];
    this.renderedHand = [];
    this.previousHand = null;
    this.handPoses = new Map();
    this.handDecor = [];
    this.landPositions = new Map();
    this.boardTargets = new Map();
    this.reservePositions = new Map();
    this.pendingPlayReveals = [];
    this.shownCard = null;
    this.humanPlayOrigin = null;
    this.humanLandStyle = null;
    this.playRevealGhosts = new Set();
    this.retellSpellIds = new Set();
    this.retellCardsInFlight = new Set();
    this.whispersSpellIds = new Set();
    this.brokenHauntlinks = new Set();
    this.manaPips = [];
    this.manaStripZones = [];
    this.manaPlanMarks = [];
    this.previousManaSignature = null;
    this.previousLife = null;
    this.previousPhaseRow = null;
    this.forecastWasLethal = false;
    this.duelTensionActive = false;
    this.noBlockArmTimer?.remove();
    this.noBlockArmTimer = null;
    this.noBlockArmed = false;
    this.landDropArmTimer?.remove();
    this.landDropArmTimer = null;
    this.landDropArmed = false;
    this.lastAwaitingKind = null;
    this.selectedAttackers = new Set();
    this.blockAssignments = [];
    this.pendingBlocker = null;
    this.undoSnapshot = null;
    this.undoBlocked = null;
    this.replayDraft = null;
    // Scene instances are REUSED on restart: a stale aiTimer reference from an
    // abandoned duel (left mid-AI-decision) points at the dead clock and its
    // `if (this.aiTimer) return` guard would mute the AI forever (found live
    // 2026-07-16; the restart-hygiene trap class from playbook §11).
    this.aiTimer = null;
    this.pendingCasts = null;
    this.pendingSacrifice = null;
    this.targetPicks = [];
    this.committedPicks = [];
    this.committedPickTimer = null;
    this.committedGraveReadout = null;
    this.targetPicksUnordered = false;
    this.edictPicks = [];
    this.choiceState = null;
    this.keyboardTarget = null;
    this.targetLine = null;
    this.stripUndo = null;
    this.resultHeld = false;
    this.carryHint = 'unused';
    this.lootPicker = null;
    this.dutyPicker = null;
    this.dutyConfirm = null;
    this.dutyFinishButton = null;
    this.dutyHighlights = new Set();
    this.dutyActionsBySource = new Map();
    this.pumpActionsBySource = new Map();
    this.dutyActionsState = null;
    this.pumpTickerStep = null;
    this.huntDrawn = new Set();
    this.pendingHuntFx = [];
    this.combatPumpOffered = false;
    this.empowerChooser = null;
    this.empowerChooserGuard = new ModalGuard();
    this.gravePicker = null;
    this.gravePickerGuard = new ModalGuard();
    this.overlay = null;
    this.targetPrompt = null;
    this.guard = new ModalGuard();
    this.toastHeldForTurnBoundary = !this.replayMode;
    this.toasts = this.replayMode
      ? null
      : new Toast(this, {
          modalGuard: this.guard,
          // A notice's scene action ("open the Tower") would leave a live duel
          // with no result recorded, so the same deal could be dealt again.
          allowActions: () => this.ended && !this.resultHeld,
          isBlocked: () =>
            this.overlay !== null ||
            this.inspect !== null ||
            this.pauseOverlay !== null ||
            this.zoneModal !== null ||
            this.isHumanTurnDecision(),
          held: true,
        });
    this.inspect = null;
    this.inspectGuard = new ModalGuard();
    this.inspectMove = null;
    this.pauseOverlay = null;
    this.pauseGuard = new ModalGuard();
    this.zoneModal = null;
    this.zoneGuard = new ModalGuard();
    this.zoneModalReturn = null;
    this.darlingZoneViews = [];
    this.darlingZoneDecor = [];
    this.darlingZoneControls = [];
    this.darlingZonePositions = new Map();
    this.previousDarlingZoneSignature = null;
    this.discardPicks = new Set();
    this.foreseeBottomPicks = new Set();
    // Stale on gauntlet/rematch restarts: the scene clock died with the old
    // run, so a still-set handle would block auto-skip forever. The clock also
    // resets to 0 on restart, so clear the guard timestamp with it.
    this.autoSkipTimer = null;
    this.coinChoiceTimer = null;
    this.lastAutoSkipAt = -Infinity;
    this.ended = false;
    this.drawnResult = false;
    // End-turn mode is per-match; clear it (and its stale timer handle) on every
    // create()/gauntlet restart — the old scene clock died with the run.
    this.endingTurn = false;
    this.endTurnTimer = null;
    // Sequenced-combat state resets per match (the old scene clock/timers died).
    this.animatingCombat = false;
    this.combatTimers = [];

    // Right-click is the inspect gesture; the browser menu must never appear.
    if (!contextMenuDisabled) {
      this.input.mouse?.disableContextMenu();
      contextMenuDisabled = true;
    }
    this.touch = isTouchDevice();
    const save = Services.save.data;
    if (!this.replayMode && this.gauntletRung !== null && save.gauntlet.run) {
      this.gauntletRosterOrder = resolveGauntletRoster(
        save.gauntlet.run,
        localDateKey(Date.now()),
        AVATARS.length,
      ).order;
    }
    // Tower (gauntlet) duels derive their seed from the run's fixed seed, so the
    // whole run is one reproducible playthrough (src/meta/gauntletSeed.ts);
    // practice duels stay freshly random each time.
    // A story duel plays its node's seed (storyDuelSetup), the seed the
    // headless runner plays.
    const seed =
      data.replay?.seed ??
      resumed?.log.seed ??
      story?.config.seed ??
      data.seedOverride ??
      (this.gauntletRung != null && save.gauntlet.run
        ? rungSeed(save.gauntlet.run.seed, this.gauntletRung)
        : Math.floor(Math.random() * 2 ** 31));
    // A story duel plays the run deck, never a saved deck, so no saved-deck
    // style, format, hero or legality gate applies to it.
    // A resumed duel keeps the deck it was launched with, name and style too.
    const myDeckEntry = resumed
      ? resumed.saved.deck
      : story
      ? null
      : activeVisibleSavedDeck(save.decks, save.activeDeckId, this.reserveFormatsEnabled);
    this.launchDeck = myDeckEntry ?? null;
    // Style follows the deck you brought (v33), falling back to the account
    // pick for decks that never chose. A replay or an overridden deck is not
    // "your deck", so those use the account values.
    const styleDeck = this.replayMode || data.deckOverride !== undefined ? null : myDeckEntry;
    this.playmat = playmatForId(resolveDeckPlaymatId(styleDeck));
    const myBack = deckCardBack(styleDeck);
    this.humanCardBackKey = cardBackTextureKey(myBack.id);
    this.humanLandStyle = !this.replayMode && data.deckOverride === undefined && myDeckEntry?.landStyle
      ? { ...myDeckEntry.landStyle }
      : null;
    const myDeck = data.replay?.decks[0].slice() ??
      resumed?.log.decks[0].slice() ??
      storyDecks?.[0].slice() ??
      data.deckOverride ?? myDeckEntry?.cards ?? STARTER_DECKS[0].cards;
    this.myDeckColorStyle = deckColorStyle(myDeck, CARD_DB);
    // Gauntlet and Practice: the avatar pilots its themed deck. Tutorial: a
    // fixed deck. Since classic retired (1.6) the Tower is a reserve field
    // too, so the gauntlet rung no longer excludes itself here; PlayScene is
    // the gate that decides WHICH reserve format may enter the Tower.
    const savedReserveFormat: ReserveFormat | undefined =
      !this.replayMode && !this.tutorial && !this.limited && data.deckOverride === undefined &&
      (myDeckEntry?.format === 'darlings' || myDeckEntry?.format === 'warchest')
        ? myDeckEntry.format
        : undefined;
    // Limited is reserve-native: a drafted deck is 25 spells and both seats
    // receive a ten-land Warchest. The draft run supplies the chosen player
    // reserve and the matching opponent reserve when available.
    const limitedReserveFormat: ReserveFormat | undefined =
      this.limited && !this.replayMode ? 'warchest' : undefined;
    // The tutorial teaches the format the game actually plays (1.6). It carries
    // deckOverride, which excludes it from savedReserveFormat above, so it
    // names its own format and brings its own two Warchests.
    const tutorialReserveFormat: ReserveFormat | undefined =
      this.tutorial && !this.replayMode && data.landReserveOverride ? 'warchest' : undefined;
    // Story duels are Darlings duels: both seats' Darlings and Warchests come
    // from the setup.
    const storyReserveFormat: ReserveFormat | undefined = story && !this.replayMode ? 'darlings' : undefined;
    const reserveFormat: ReserveFormat | undefined =
      data.replay?.format ?? resumed?.log.format ?? savedReserveFormat ?? limitedReserveFormat ?? tutorialReserveFormat ?? storyReserveFormat;
    // Stage 3 of the 1.6 migration, extended to the Tower by classic
    // retirement: a reserve-format duel fields the selected avatar's own
    // designed deck (Warchest) or Darlings variant. The old player-deck
    // mirror survives only when no avatar is selected (dev overrides);
    // replays keep their recorded seats.
    const aiReserveSide =
      reserveFormat && !this.replayMode && !resumed && !data.oppDeckOverride && !story && !codeDuel
        ? avatarReserveSide(
            this.opponent ?? null,
            reserveFormat,
            myDeck,
            myDeckEntry?.darlingId ?? null,
            CARD_DB,
          )
        : null;
    const aiDeck =
      data.replay?.decks[1].slice() ??
      resumed?.log.decks[1].slice() ??
      storyDecks?.[1].slice() ??
      codeDuel?.deck.cards.slice() ??
      data.oppDeckOverride ??
      (aiReserveSide
        ? aiReserveSide.deck
        : this.opponent
        ? this.opponent.deck
        : (STARTER_DECKS.find((d) => d.id !== save.activeDeckId)?.cards ?? STARTER_DECKS[1].cards));
    const storyReserves = story?.config.landReserves as [string[], string[]] | undefined;
    const landReserves: [string[], string[]] | undefined = resumed
      ? resumed.log.landReserves
      : storyReserveFormat && storyReserves
      ? [[...storyReserves[0]], [...storyReserves[1]]]
      : reserveFormat
      ? [
          this.replayMode
            ? this.replayReserveAt(data.replay?.landReserves, 0)
            : limitedReserveFormat
              ? data.landReserveOverride?.[0]?.slice() ?? limitedLandReserve(CARD_DB, myDeck)
              : tutorialReserveFormat
                ? data.landReserveOverride![0].slice()
                : Array.isArray(myDeckEntry?.landReserve)
                  ? myDeckEntry.landReserve.slice()
                  : [],
          this.replayMode
            ? this.replayReserveAt(data.replay?.landReserves, 1)
            : limitedReserveFormat
              ? data.landReserveOverride?.[1]?.slice() ?? buildAiLandReserve(aiDeck, CARD_DB)
              : tutorialReserveFormat
                ? data.landReserveOverride![1].slice()
                : codeDuel?.deck.landReserve.slice() ?? aiReserveSide?.reserve ?? buildAiLandReserve(aiDeck, CARD_DB),
        ]
      : undefined;
    const darlings: [string | null, string | null] | undefined = resumed
      ? resumed.log.darlings
      : storyReserveFormat && story?.config.darlings
      ? [story.config.darlings[0], story.config.darlings[1]]
      : reserveFormat === 'darlings'
      ? this.replayMode
        ? [this.replayDarlingAt(data.replay?.darlings, 0), this.replayDarlingAt(data.replay?.darlings, 1)]
        : [myDeckEntry?.darlingId ?? null, codeDuel ? codeDuel.deck.darlingId : aiReserveSide?.darlingId ?? myDeckEntry?.darlingId ?? null]
      : undefined;
    // Limited and the tutorial play fixed lists, not a SavedDeck, so the
    // saved-deck legality gate does not apply to them; both reserve payloads
    // are still validated.
    const launchIssue = resumed ? null : (codeDuel ? deckCodeSeatIssue(codeDuel.deck, myDeckEntry ?? null) : null) ?? (reserveFormat
      ? (this.replayMode || limitedReserveFormat || tutorialReserveFormat || storyReserveFormat
          ? null
          : firstDuelLaunchIssue(CARD_DB, save, myDeckEntry ?? null)) ??
        firstReserveConfigIssue(CARD_DB, landReserves)
      : null);
    if (launchIssue) {
      if (codeDuel) {
        this.scene.start('DeckCode', { code: codeDuel.code, notice: launchIssue });
        return;
      }
      if (story) {
        queueToast(storyDuelUnavailableNotice(launchIssue));
        this.scene.start('Story');
        return;
      }
      this.scene.start('Play', { launchNotice: `Duel unavailable: ${launchIssue}` });
      return;
    }

    // Old instance (gauntlet restarts) tears itself down on scene shutdown.
    // Touch: long-press docks the preview STICKY; tapping the preview is the
    // touch equivalent of right-click inspect (mobile-lan-plan §1.3). During
    // targeting inspect stays blocked (right-click cancels there on desktop).
    // On a phone the preview docks over the board's centre at most of the screen's height.
    const phoneScreen = compactSceneMetrics(this.sys.settings.key);
    const phoneDock = phoneScreen
      ? duelPhoneLayout(phoneScreen.content, { largeText: currentAccessibility().textScale >= 1.3, short: phoneScreen.variant === 'short' }).main
      : null;
    this.zoom = new CardZoomPreview(this, {
      // Keep the docked card above the player mana-plan strip. At 1.1x the
      // preview is 462px tall, so this center leaves its lower edge at 461.
      scale: phoneDock ? (phoneDock.height * 0.9) / CARD_H : 1.1,
      dockY: phoneDock ? phoneDock.y + phoneDock.height / 2 : 230,
      ...(phoneDock ? { leftX: phoneDock.x + phoneDock.width / 2, rightX: phoneDock.x + phoneDock.width / 2 } : {}),
      onStickyTap: (card, variant, landStyle) => {
        if (this.pendingCasts) this.zoom.dismissSticky();
        else this.showInspect(card, variant, landStyle);
      },
    });
    setStickyHost(this, this.zoom);

    this.buildZones();
    bakeKeywordIcons(this);
    this.arrows = this.add.graphics().setDepth(50);
    // Duel identities, the opponents.ts "portraits cost zero new art" idiom:
    // your commander portrait is your deck's face card; the opponent's strip
    // avatar is their curated portraitCardId (gauntlet), the draft persona's,
    // the tutorial's own pick (its deck's face is the player's face too), or
    // their deck's face.
    this.myDeckName = this.showcase
      ? this.showcase.deckName
      : this.replayMode
      ? 'Replay deck'
      : this.tutorial
      ? 'Tutorial deck'
      : this.limited
        ? 'Draft deck'
        : story
          ? 'Run deck'
          : myDeckEntry?.name ?? STARTER_DECKS[0].name;
    // A deck-builder star is this specific deck's hero image. Limited/tutorial
    // deck overrides ignore saved-deck art; otherwise fall back to the old
    // premium/default hero behavior, then the active deck's derived face.
    const darlingHero =
      !data.deckOverride && myDeckEntry?.format === 'darlings'
        ? darlingFaceCardFor({ ...myDeckEntry, cards: myDeck }, CARD_DB)
        : null;
    // A story duel's face is the character's Darling.
    const storyHero = story?.config.darlings?.[0] ?? null;
    const deckHero =
      darlingHero ??
      (storyHero && CARD_DB[storyHero] ? storyHero : null) ??
      (!data.deckOverride && myDeckEntry?.heroCardId && CARD_DB[myDeckEntry.heroCardId] && myDeck.includes(myDeckEntry.heroCardId)
        ? myDeckEntry.heroCardId
        : null);
    const defaultHero = !deckHero && save.heroCardId && CARD_DB[save.heroCardId] ? save.heroCardId : null;
    this.myHeroTextureKey = deckHero ? null : this.resolveHeroPortrait(save);
    this.myFaceCardId = deckHero ?? defaultHero ?? faceCardFor(myDeck, CARD_DB);
    this.oppFaceCardId =
      this.opponent?.portraitCardId ??
      this.limitedPersona?.portraitCardId ??
      (this.tutorial ? TUTORIAL_OPPONENT_PORTRAIT : null) ??
      codeDuel?.deck.darlingId ??
      faceCardFor(aiDeck, CARD_DB);
    // A duel against one of your own decks wears that deck's back.
    const theirBack = (codeDuel && ownDeckCardBack(codeDuel.code, save.decks)) ?? opponentCardBack(this.oppFaceCardId, CARD_DB);
    this.cardBacks = [
      myBack,
      this.gauntletRung === null ? theirBack : { ...theirBack, finish: gauntletCardBackFinish(this.gauntletRung, AVATARS.length) },
    ];
    // Warchest deals a 5-card opener (2026-08-07 ratification); classic and
    // Darlings keep 7. Replays always defer to their recorded value, so
    // pre-flip logs (absent field) reconstruct their original 7-card deals.
    const startingHandSize = story && !this.replayMode
      ? story.config.startingHandSize
      : resolveDuelStartingHandSize(
          reserveFormat,
          this.replayMode ? data.replay ?? null : null,
        );
    // Story endless claimants may start with extra life or holding the Mandate
    // (game setup from storyDuelSetup); a replay restores what it recorded.
    const lifeBonus = this.replayLog ? this.replayLog.lifeBonus : story?.config.lifeBonus;
    const startingMandateHolder = this.replayLog ? this.replayLog.mandateHolder : story?.config.startingMandateHolder;
    this.duel = resumed ? resumed.game : new Game({
      decks: [myDeck, aiDeck],
      seed,
      db: CARD_DB,
      ...(startingHandSize === undefined ? {} : { startingHandSize }),
      // A replay plays at the life its game was recorded at.
      ...(this.replayLog ? { startingLife: replayStartingLife(this.replayLog) } : {}),
      ...(lifeBonus === undefined ? {} : { lifeBonus }),
      ...(startingMandateHolder === undefined ? {} : { startingMandateHolder }),
      ...(reserveFormat === 'darlings' && landReserves && darlings
        ? { format: reserveFormat, landReserves, darlings }
        : reserveFormat === 'warchest' && landReserves
          ? { format: reserveFormat, landReserves }
        : {}),
      // The fixed tutorial scripts its opening and auto-keeps both hands.
      // Every normal duel path, including Limited and gauntlet, opts in.
      // A replay opens the way its game did (the duel screen's logs start
      // with the choice; the headless runners' logs do not).
      playDrawChoice: this.replayLog ? replayPlayDrawChoice(this.replayLog) : !this.tutorial,
      ...(this.tutorial ? { rulesRev: 1 as const } : {}),
    });
    // Anonymous duel digest (src/net/signals.ts): the launched human list, kept
    // because the results path can no longer reconstruct it. Read only to
    // derive colours, curve and precon-ness; no card id from it is ever sent.
    // Tower rungs and Limited matches deal a fixed seed, so from here the
    // player has seen a deal they could replay. Mark the duel open: the saved
    // duel below is what resumes it, and a marked duel that was never saved
    // counts as a loss on the next launch rather than a free retry of the same
    // deal (SavedDuelSlot.openSession). The result clears it.
    if (!this.replayMode && !this.a11yFixture && !data.a11yOverlay) {
      const save = Services.save.data;
      if (this.opponent && this.gauntletRung !== null) {
        markDuelOpen(save, { mode: 'gauntlet', rung: this.gauntletRung, difficulty: this.difficulty });
        Services.save.flush();
      } else if (this.limited) {
        markDuelOpen(save, {
          mode: 'limited',
          runId: this.limited.runId,
          matchIndex: this.limited.matchIndex,
          difficulty: this.difficulty,
          deckStyle: this.myDeckColorStyle,
        });
        Services.save.flush();
      } else if (this.story) {
        markDuelOpen(save, {
          mode: 'story',
          runId: this.story.runId,
          nodeId: this.story.nodeId,
          difficulty: this.difficulty,
        });
        Services.save.flush();
      }
    }
    // A story duel reports the run deck under its own `story` format, so its
    // savedFormat is null (there is no saved deck behind it).
    // A code duel's opposing deck is no avatar the stats know, so it sends no digest.
    this.signalDeck = codeDuel ? null : {
      cards: myDeck.slice(),
      landReserve: landReserves?.[0] ?? null,
      darlingId: darlings?.[0] ?? null,
      savedFormat: myDeckEntry?.format ?? null,
    };
    // A story duel seeds its brain with the duel seed itself, exactly as the
    // headless runner does (headlessRun.ts playStoryDuel), so the same seed and
    // choices play the same duel in both. Other modes keep their salted seed.
    const aiSeed = story ? seed : seed ^ 0x5eed;
    const personality = this.opponent?.personality ?? this.limitedPersona?.personality;
    this.ai = data.aiOverride ?? (this.gauntletRung !== null
      ? buildTierAI(floorTier(this.gauntletRung), CARD_DB, aiSeed, personality)
      : codeDuel
        // Duel any Deck: Hard, Expert or Master, piloting the code's deck (src/ai/ladder.ts).
        ? buildLadderAI(codeDuel.level, CARD_DB, codeDuel.deck.cards)
        : this.practiceLevel
          // Practice's Expert and Master: the rival's own temperament on the wider search.
          ? buildDialAI('hard', 0, CARD_DB, aiSeed, personality, LADDER_SEARCH[this.practiceLevel])
          : buildAI(this.difficulty, CARD_DB, aiSeed, personality));
    if (resumed) restoreAiStreams(this.ai, resumed.saved.ai);
    // Deterministic replay recording (1.2): every non-tutorial duel records
    // its inputs (seed + decks + every successful submit); the log persists
    // only when the duel completes (showResults). The tutorial is scripted
    // teaching, not a game worth reliving.
    this.duelSaved = false;
    this.replayDraft = this.replayMode || data.tutorial
      ? null
      : resumed
      ? resumed.log
      : startReplayDraft({
          dbStamp: replayDbStamp(CARD_DB),
          seed,
          decks: [myDeck.slice(), aiDeck.slice()],
          ...(startingHandSize === undefined ? {} : { startingHandSize }),
          ...(lifeBonus === undefined ? {} : { lifeBonus }),
          ...(startingMandateHolder === undefined ? {} : { mandateHolder: startingMandateHolder }),
          context: {
            mode: story ? 'story' : this.limited ? 'limited' : this.gauntletRung != null ? 'gauntlet' : 'practice',
            difficulty: this.difficulty,
            opponentId: this.opponent?.id ?? null,
            opponentName: this.opponent?.name ?? this.limitedPersona?.name ??
              (codeDuel ? codeDuel.name : `Practice AI (${this.difficulty})`),
            gauntletRung: this.gauntletRung,
            ...(story ? { story: this.storyReplayLabels(story) } : {}),
          },
          ...(reserveFormat === 'darlings' && landReserves && darlings
            ? { format: reserveFormat, landReserves, darlings }
            : reserveFormat === 'warchest' && landReserves
              ? { format: reserveFormat, landReserves }
              : {}),
        });

    if (this.a11yFixture) {
      this.duel = Game.restore(this.a11yFixture.state, CARD_DB);
      this.replayDraft = null;
      this.signalDeck = null;
    }
    if (this.a11yFixture) {
      this.myDeckName = this.a11yFixture.humanName;
      this.myFaceCardId = this.a11yFixture.humanFaceCardId;
      this.oppFaceCardId = this.a11yFixture.opponentFaceCardId;
    }
    this.buildHud();
    this.bindHotkeys();
    if (this.replayMode && !this.showcase) this.buildReplayControls();
    if (this.showcase) window.__showcase = { state: 'playing' };
    // Right-edge history slide-out + attack-FX renderer. Both are fresh per
    // create(); the old history auto-destroys on the scene SHUTDOWN it hooks,
    // and the old combatFx's objects/timers died with the previous scene. Built
    // BEFORE processEvents so the opening turnBegan lines land in the history.
    // A cardId'd history row taps through to the full-card inspect overlay.
    this.history = new HistoryPanel(this, (cardId) => this.showInspect(def(CARD_DB, cardId)));
    this.combatFx = new CombatFx(this);
    // From here the player has seen the deal, so it is saved before the versus card plays.
    if (!resumed) this.saveDuel();
    // No-op on gauntlet rung-to-rung restarts — the duel bed keeps flowing.
    Music.setMood('duel');
    // Soft click on any interactive object — cards, buttons, targets alike.
    this.input.on('gameobjectup', () => Sfx.play('click'));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.empowerChooserGuard.close();
      this.gravePickerGuard.close();
      for (const ghost of this.playRevealGhosts) {
        this.tweens.killTweensOf(ghost);
        if (ghost.active) ghost.destroy();
      }
      this.playRevealGhosts.clear();
      this.versusBumper?.destroy();
      this.versusBumper = null;
      this.versusBumperActive = false;
    });
    if (this.tutorial) {
      // The coach-mark guide layer is display-only until its scripted beat
      // opens each target; the HUD no longer exposes an auto-skip control.
      // On the phone an open card or zone covers the board, bubble included, so
      // the bubble keeps to the command column then.
      this.coach = new CoachMark(this, () => (this.phoneFocus || this.phoneZone ? this.phone?.column : this.phone?.content) ?? null);
    }
    if (this.a11yFixture) {
      const fixture = this.a11yFixture;
      this.selectedAttackers = new Set(fixture.selectedAttackers);
      this.blockAssignments = fixture.blockAssignments;
      this.pendingCasts = fixture.pendingCasts;
      this.targetPicks = data.a11yCommitPick ? [] : fixture.targetPicks;
      this.targetPicksUnordered = fixture.targetPicksUnordered;
      this.choiceState = this.duel.state;
      this.sync();
      if (data.a11yCommitPick && fixture.targetPicks[0]) this.tryTarget(fixture.targetPicks[0]);
      this.showA11yPanel(fixture, data.a11yPage ?? 0);
      if (data.a11yOverlay === 'pause') this.showPauseMenu();
      if (data.a11yOverlay === 'result') {
        this.showPracticeResultPanel(true, 'life', this.rewardLine(9999999, true, 7, true),
          rewardBreakdown({ label: this.practiceRewardLabel(true), gold: 9999999, firstWinBonus: ECONOMY.firstWinOfDayBonus, streak: { count: 7, gold: 125 } }));
      }
      if (data.a11yOverlay === 'recap') this.showGauntletRunRecap(false, 28, 'concede', this.rewardLine(9999999, true, 7), data.a11yPage);
      if (data.a11yOverlay === 'coin') this.buildCoinFlipOverlay(HUMAN);
      if (data.a11yOverlay === 'tutorial-pause') {
        this.a11yTutorialChrome = true;
        this.showPauseMenu();
      }
      // The overlay alone: the real path's grant (which writes the save) never runs.
      if (data.a11yOverlay === 'tutorial-complete') this.showTutorialCompleteOverlay(true, true, false);
      if (data.a11yOverlay === 'tutorial-ended') this.showTutorialCompleteOverlay(false, false, true);
      if (data.a11yOverlay?.startsWith('replay-')) {
        this.replayMode = true;
        this.finishReplayPlayback(data.a11yOverlay === 'replay-complete' ? 'Replay complete' : 'Replay unavailable');
      }
      if (data.a11yInspectCardId) this.showInspect(def(CARD_DB, data.a11yInspectCardId));
      this.data.set('a11yReady', true);
      return;
    }
    const showVersusBumper = shouldPlayVersusBumper({
      animations: this.motionLevel(),
      tutorial: this.tutorial,
      replay: this.replayMode,
      internalRestart: internalRestart || resumed !== null,
    });
    if (showVersusBumper) {
      const opponentName = this.opponentName() ?? `${this.difficulty} AI`;
      this.versusBumperActive = true;
      Sfx.play('versus', {
        pitch: versusLeitmotifPitch(this.opponent?.id ?? this.oppFaceCardId ?? opponentName),
      });
      this.versusBumper = new VersusBumper(this, {
        animations: this.motionLevel() === 'reduced' ? 'reduced' : 'full',
        player: {
          cardId: this.myFaceCardId,
          ...(this.myHeroTextureKey ? { textureKey: this.myHeroTextureKey } : {}),
          label: this.myDeckName,
        },
        opponent: { cardId: this.oppFaceCardId, label: opponentName },
        ...(sceneStage(this).compact ? { stage: sceneStage(this) } : {}),
        onComplete: () => {
          if (!this.sys.isActive()) return;
          this.versusBumper = null;
          this.versusBumperActive = false;
          this.beginDuel();
        },
      });
      return;
    }
    this.beginDuel();
  }

  private showA11yPanel(fixture: DuelA11yFixture, page: number): void {
    switch (fixture.panel) {
      case 'history':
        for (const entry of fixture.history) this.history.push(entry.text, entry.cardId);
        this.history.showPage(page);
        break;
      case 'graveyard': this.showZoneModal(HUMAN, 'graveyard'); this.zoneModal?.showPage(page); break;
      case 'grave-picker': this.showGravePicker(fixture.pendingCasts ?? []); break;
      case 'duty': {
        const card = def(CARD_DB, fixture.dutyCardId!);
        if (this.phoneChrome) {
          // The phone's Duty choice is W-DutyPick in the column, as beginActivate opens it.
          this.showPhoneDutyPick(card, this.duel.state.battlefield.find(p => p.cardId === card.id)!.iid, null, false);
          break;
        }
        this.dutyPicker = showDutyPicker(this, { card, touch: false,
          choices: () => dutyChoices(card,
            this.duel.state.battlefield.find(p => p.cardId === card.id)!.iid, this.duel.legalActions(HUMAN)),
          choose: () => {}, cancel: () => { this.dutyPicker?.container.destroy(); this.dutyPicker = null; } });
        break;
      }
      case 'coach-cue': case 'coach-info':
        this.coach = new CoachMark(this, () => this.phone?.content ?? null);
        if (fixture.panel === 'coach-info') this.coach.showInfoCard(fixture.coachText!, () => {});
        else this.coach.showCue(this.phoneChrome?.primaryTarget() ?? this.passArc, fixture.coachText!);
        break;
    }
    this.stackDisplay.showPage(page);
  }

  /** Keep the deterministic game idle until the entry presentation releases it. */
  private beginDuel(): void {
    if (this.resumed) {
      this.rejoinDuel(this.resumed);
      return;
    }
    this.processEvents(this.duel.initialEvents);
    this.saveDuel();
    if (this.tutorial) this.autoKeepTutorialMulligans();
    this.sync();
    this.maybeRunAI();
    this.maybeAutoSkip();
    if (this.replayMode) this.startReplayPlayback();
  }

  /** Put a resumed duel on the table: its History and board, then whoever was to act. */
  private rejoinDuel({ saved, ending }: ResumedDuel): void {
    this.resumed = null;
    this.lifeGainedThisTurn = [...saved.told.lifeGained];
    this.mandateClaims = [...saved.told.claims];
    for (const line of [...saved.told.history].reverse()) this.history.push(line.text, line.cardId, line.heading);
    this.whispersSpellIds = new Set(this.duel.state.stack.filter((item) => item.whispered).map((item) => item.sid));
    this.duelSaved = true;
    this.finishStep(ending ?? undefined);
  }

  private replayReserveAt(payload: unknown, player: 0 | 1): string[] {
    if (!Array.isArray(payload) || !Array.isArray(payload[player])) return [];
    const reserve = payload[player];
    return reserve.every((id): id is string => typeof id === 'string') ? reserve.slice() : [];
  }

  private replayDarlingAt(payload: unknown, player: 0 | 1): string | null {
    if (!Array.isArray(payload)) return null;
    const darling = payload[player];
    return typeof darling === 'string' ? darling : null;
  }

  private humanLandStyleFor(cardId: string): LandStyleId | undefined {
    return this.humanLandStyle?.[cardId as BasicLandId];
  }

  /**
   * Skip the opening-hand mulligan overlay in tutorial mode: keep both hands so
   * the duel starts at Morning (the mulligan is not one of the six
   * taught beats). Deterministic — the fixed seed already gave a keepable hand.
   */
  private autoKeepTutorialMulligans(): void {
    let guard = 0;
    while (this.duel.awaiting.kind === 'mulligan' && guard++ < 4) {
      const p = this.duel.awaiting.player;
      this.processEvents(this.duel.submit(p, { type: 'keepHand' }));
    }
  }

  // ---------------------------------------------------------------------
  // Tutorial coach-mark guide (src/data/tutorial.ts `tutorialCue`)
  // ---------------------------------------------------------------------

  /**
   * Advance the coach-mark guide off engine + selection state (never timers).
   * Called at the end of every `sync()`, so selection toggles, phase changes,
   * and AI moves all re-evaluate it. Info beats (goal / sickness / Ritual timing /
   * Charm timing) pause the guide on a tap-to-continue card; action beats
   * spotlight a live control.
   */
  private tutorialTick(): void {
    if (!this.tutorial || this.ended || this.tutCompleted || !this.coach) return;
    if (this.coachInfoActive) return; // waiting on a tap-to-continue info card
    const cue = tutorialCue(this.buildTutorialInput());
    switch (cue.kind) {
      case 'done':
        this.tutorialComplete(true);
        return;
      case 'wait':
        this.coach.hide();
        this.lockTutorialInput(null); // opponent acting — nothing is tappable
        return;
      case 'goal':
      case 'warchestInfo':
      case 'manaInfo':
      case 'attackInfo':
      case 'sickness':
      case 'inspectInfo':
      case 'healInfo':
      case 'ritualInfo':
      case 'charmInfo': {
        const kind = cue.kind;
        this.coachInfoActive = true;
        this.coach.hide();
        this.lockTutorialInput(null); // the info card owns the screen
        this.coach.showInfoCard(cue.text, () => {
          this.coachInfoActive = false;
          if (kind === 'goal') this.tutGoalShown = true;
          else if (kind === 'warchestInfo') this.tutWarchestInfoShown = true;
          else if (kind === 'manaInfo') this.tutManaInfoShown = true;
          else if (kind === 'attackInfo') this.tutAttackInfoShown = true;
          else if (kind === 'sickness') this.tutSicknessShown = true;
          else if (kind === 'inspectInfo') this.tutInspectShown = true;
          else if (kind === 'healInfo') this.tutHealInfoShown = true;
          else if (kind === 'ritualInfo') this.tutRitualInfoShown = true;
          else this.tutCharmInfoShown = true;
          this.tutorialTick();
        });
        return;
      }
      default: {
        const target = this.tutorialTarget(cue.kind);
        if (target) this.coach.showCue(target, cue.text);
        else this.coach.hide();
        this.lockTutorialInput(target); // only the spotlighted control stays live
      }
    }
  }

  /**
   * Deaden every duel control except `target` (the coach mark's spotlight), so
   * the player can only take the taught action. A board tile carries its input
   * on the tile's `inputZone`, not the tile object itself; a hand card / the
   * smart button ARE their own interactive object. `null` deadens everything
   * but ⚙ Menu, which always stays live so the player can leave the tutorial.
   */
  private lockTutorialInput(target: Phaser.GameObjects.GameObject | null): void {
    const exempt = target instanceof BoardCardView ? (target.inputZone ?? null) : target;
    this.tutorialSpot = exempt;
    // Disabling a hovered object's input zone makes Phaser drop it from the
    // over-list WITHOUT firing pointerout, so any live hover-zoom preview would
    // stay stuck on screen. Clear it as we re-lock (the player can re-hover the
    // one live target); this runs on every beat change, never mid-read.
    this.zoom.cancel();
    this.tutorialGuard.close();
    const phoneMenu = this.phoneChrome?.menu.inputZone;
    const recap = this.phoneChrome?.columnZone('recap:dismiss');
    this.tutorialGuard.open(this.overlayGuardTargets().filter((o) => o !== exempt && o !== this.menuBtn && o !== phoneMenu && o !== recap));
  }

  private buildTutorialInput(): TutorialCueInput {
    const st = this.duel.state;
    const a = this.duel.awaiting;
    const isHumanTurn = 'player' in a && a.player === HUMAN;
    const you = st.players[HUMAN];
    const legal = isHumanTurn ? this.duel.legalActions(HUMAN) : [];
    // Reserve formats never hold lands in hand, so read the legal-action list:
    // it covers the classic hand drop and the Warchest reserve drop alike.
    const canPlayLand = legal.some((l) => l.type === 'playLand');
    const castableOfType = (t: import('../engine/types').CardType): boolean =>
      legal.some((action) => {
        if (action.type !== 'castSpell') return false;
        const cardId = this.actionCardId(action);
        return cardId !== undefined && isType(def(CARD_DB, cardId), t);
      });
    const hasCastableCreature = castableOfType('creature');
    const hasCastableRitual = castableOfType('ritual');
    const hasCastableCharm = castableOfType('charm');
    const handHasCharm = you.hand.some((id) => isType(def(CARD_DB, id), 'charm'));
    const myCreatureCount = st.battlefield.filter(
      (p) => p.controller === HUMAN && isType(def(CARD_DB, p.cardId), 'creature'),
    ).length;
    const eligibleAttackerCount =
      isHumanTurn && a.kind === 'declareAttackers'
        ? eligibleAttackers(st, CARD_DB, HUMAN).length
        : 0;
    const hasLegalBlocker =
      isHumanTurn && a.kind === 'declareBlockers' && st.combat
        ? blockOptions(st, CARD_DB, HUMAN, st.combat).length > 0
        : false;
    return {
      isHumanTurn,
      awaitingKind: a.kind,
      step: st.step,
      canPlayLand,
      hasCastableCreature,
      myCreatureCount,
      eligibleAttackerCount,
      attackerSelected: this.selectedAttackers.size > 0,
      pendingBlocker: this.pendingBlocker !== null,
      hasLegalBlocker,
      blockAssigned: this.blockAssignments.length > 0,
      isTouch: this.touch,
      buttonLabel: this.phoneChrome?.primaryLabel() ?? this.hud.button.text.split('\n')[0],
      moveOpen: this.phoneFocus !== null || this.phoneZone !== null,
      hasCastableRitual,
      hasCastableCharm,
      handHasCharm,
      goalShown: this.tutGoalShown,
      warchestInfoShown: this.tutWarchestInfoShown,
      manaInfoShown: this.tutManaInfoShown,
      sicknessShown: this.tutSicknessShown,
      inspectShown: this.tutInspectShown,
      healInfoShown: this.tutHealInfoShown,
      attacked: this.tutAttacked,
      attackInfoShown: this.tutAttackInfoShown,
      blocked: this.tutBlocked,
      ritualCast: this.tutRitualCast,
      ritualInfoShown: this.tutRitualInfoShown,
      charmCast: this.tutCharmCast,
      charmInfoShown: this.tutCharmInfoShown,
      safetyDone: st.turn >= 12,
    };
  }

  /** Resolve a cue to the live UI object it should spotlight (null = not ready). */
  private tutorialTarget(
    kind: TutorialCueKind,
  ): (Phaser.GameObjects.GameObject & { getBounds(): Phaser.Geom.Rectangle }) | null {
    const st = this.duel.state;
    if (this.phoneChrome) {
      const phone = this.phoneTutorialTarget(kind, this.phoneChrome);
      if (phone !== undefined) return phone;
    }
    switch (kind) {
      case 'playLand':
        // Warchest: the land drop starts at the Reserves pile, which opens the
        // picker. Its inflated inputZone is both the spotlight bounds and the
        // one control lockTutorialInput leaves live.
        return this.myReservePile.inputZone ?? this.handTarget((d) => isType(d, 'land'));
      case 'playCreature':
        return this.castableHandTarget('creature');
      case 'castRitual':
        return this.castableHandTarget('ritual');
      case 'castCharm':
        return this.castableHandTarget('charm');
      case 'advance':
      case 'confirmAttack':
      case 'confirmBlock':
        return this.passArc;
      case 'selectAttacker': {
        const iid = eligibleAttackers(st, CARD_DB, HUMAN)[0];
        return this.tutorialTile(iid);
      }
      case 'selectBlocker': {
        if (!st.combat) return null;
        const iid = blockOptions(st, CARD_DB, HUMAN, st.combat)[0]?.blocker;
        return this.tutorialTile(iid);
      }
      case 'selectAttackerToBlock': {
        const iid = st.combat?.attackers[0];
        return this.tutorialTile(iid);
      }
      default:
        return null;
    }
  }

  /** The board tile a cue points at. A phone tile is small inside its container, so its tap zone gives the ring. */
  private tutorialTile(iid: number | undefined): BoardCardView | Phaser.GameObjects.Zone | null {
    const view = iid === undefined ? undefined : this.views.get(iid);
    return (this.phoneChrome && view?.inputZone) || (view ?? null);
  }

  /**
   * The phone's spotlight for a cue that names the hand or the smart button:
   * the hand's row (or "N more in hand" for a folded card), the Warchest
   * Reserves row, or the foot, which also finishes a move once its card or
   * sheet is open ("Cast", "Play land"). Board picks fall through to the tiles.
   */
  private phoneTutorialTarget(kind: TutorialCueKind, chrome: DuelPhoneChrome): Phaser.GameObjects.Zone | null | undefined {
    const handRow = (handIdx: number | null): Phaser.GameObjects.Zone | null => {
      if (handIdx === null) return null;
      return chrome.columnZone(`hand-row:${this.duel.state.players[HUMAN].hand[handIdx]}`) ?? chrome.columnZone('hand-more');
    };
    switch (kind) {
      case 'playLand':
      case 'playCreature':
      case 'castRitual':
      case 'castCharm':
        if (this.phoneFocus || this.phoneZone) return chrome.primaryTarget();
        if (kind === 'playLand') return chrome.columnZone('hand-row:deck') ?? handRow(this.handIndexWhere((d) => isType(d, 'land')));
        return handRow(this.tutorialHandIndex(kind));
      case 'advance':
      case 'confirmAttack':
      case 'confirmBlock':
        return chrome.primaryTarget();
      default:
        return undefined;
    }
  }

  /** The hand card a cue asks for, if it asks for one. */
  private tutorialHandIndex(kind: TutorialCueKind): number | null {
    const type = kind === 'playCreature' ? 'creature' : kind === 'castRitual' ? 'ritual' : kind === 'castCharm' ? 'charm' : null;
    return type && this.castableHandIndex(type);
  }

  /** First castable card of a given type in hand, in display order → its hand index. */
  private castableHandIndex(t: import('../engine/types').CardType): number | null {
    const castable = new Set(
      this.duel
        .legalActions(HUMAN)
        .filter((l): l is Extract<Action, { type: 'castSpell' }> => l.type === 'castSpell')
        .map((l) => l.handIndex),
    );
    return this.handIndexWhere((d, handIdx) => castable.has(handIdx) && isType(d, t));
  }

  /** First hand card (in display order) matching a predicate → its hand index. */
  private handIndexWhere(pred: (d: CardDef, handIdx: number) => boolean): number | null {
    const hand = this.duel.state.players[HUMAN].hand;
    return handDisplayOrder(hand, CARD_DB).find((handIdx) => pred(def(CARD_DB, hand[handIdx]), handIdx)) ?? null;
  }

  /** First castable card of a given type in hand → its CardView. */
  private castableHandTarget(t: import('../engine/types').CardType): CardView | null {
    const castable = new Set(
      this.duel
        .legalActions(HUMAN)
        .filter((l): l is Extract<Action, { type: 'castSpell' }> => l.type === 'castSpell')
        .map((l) => l.handIndex),
    );
    return this.handTarget((d, handIdx) => castable.has(handIdx) && isType(d, t));
  }

  /** First hand card (in display order) matching a predicate → its CardView. */
  private handTarget(pred: (d: CardDef, handIdx: number) => boolean): CardView | null {
    const hand = this.duel.state.players[HUMAN].hand;
    const order = handDisplayOrder(hand, CARD_DB); // display pos → true hand index
    for (let pos = 0; pos < order.length; pos++) {
      const handIdx = order[pos];
      if (pred(def(CARD_DB, hand[handIdx]), handIdx)) return this.handViews[pos] ?? null;
    }
    return null;
  }

  /** Grant the reward (once), then route into the core loop. */
  private tutorialComplete(success: boolean): void {
    if (this.tutCompleted) return;
    this.tutCompleted = true;
    this.ended = true;
    this.tutorialGuard.close(); // hand the board back before the results overlay guards it
    this.coach?.destroy();
    this.coach = null;
    this.closeInspect();
    const firstTime = this.grantTutorialOnboarding();
    Music.duck(1.8);
    Sfx.play(success ? 'win' : 'click');
    this.showTutorialCompleteOverlay(success, firstTime, Services.save.data.decks.length > 0);
  }

  /**
   * The lesson's closing overlay: a full-stage dim with the headline, the
   * next step, the first-time gold and two actions. Presentation only (the
   * grant happened before), so the a11y fixture can draw it without a save.
   * Release anchors hold at 100% text; larger text pushes a colliding row down
   * and the two actions apart, never shrinking or clipping a line. The phone
   * draws the same words in its own result band.
   */
  private showTutorialCompleteOverlay(success: boolean, firstTime: boolean, ownsDeck: boolean): void {
    const headline = success ? 'Tutorial complete' : 'Tutorial ended';
    // The free deck waits in the Shop; a player who has a deck goes on to a duel.
    const next = ownsDeck
      ? { line: 'You know the basics. Pick a rival in Practice.', label: 'Play', go: () => this.scene.start('Play') }
      : { line: 'You know the basics. Now claim your free deck in the Shop.', label: 'To the Shop', go: () => this.scene.start('Shop', { tab: 'decks' }) };
    const toMenu = (): void => { this.scene.start('MainMenu'); };
    if (this.phoneChrome) {
      this.showPhoneResults({
        won: true,
        headline,
        lines: [next.line],
        gold: firstTime ? `+${formatGold(ECONOMY.startingGold)}` : null,
        breakdown: null,
        notes: [],
        left: { label: 'Menu', onTap: toMenu },
        primary: { label: next.label, onTap: next.go },
        leave: toMenu,
      });
      return;
    }
    const width = theme.design.width;
    const height = theme.design.height;
    const cx = theme.design.centerX;
    // Wide enough for the title and the one-line message at 130% text; every
    // line wraps inside the panel's 24px inset.
    const TUTORIAL_PANEL_WIDTH = 760;
    const c = this.add.container(0, 0).setDepth(120);
    c.add(this.add.rectangle(width / 2, height / 2, width, height, theme.graphics.dim, 0.8).setInteractive());
    type RowObject = Phaser.GameObjects.Text | Phaser.GameObjects.Container;
    const rows: { y: number; objects: RowObject[] }[] = [];
    const row = (y: number, ...objects: RowObject[]): void => {
      for (const object of objects) {
        c.add(object);
        if (object instanceof Phaser.GameObjects.Text) {
          object.setData('a11yKeepVisible', true).setData('a11yFullText', object.text);
        }
      }
      rows.push({ y, objects });
    };
    row(244, this.add
      .text(cx, 244, headline, {
        fontFamily: theme.fonts.display, fontSize: `${duelHudType(52, 'display')}px`, fontStyle: 'bold', color: theme.colors.goldHover,
        align: 'center', wordWrap: { width: TUTORIAL_PANEL_WIDTH - 48, useAdvancedWrap: true },
      })
      .setOrigin(0.5));
    row(312, this.add
      .text(cx, 312, next.line, {
        fontFamily: theme.fonts.ui, fontSize: `${duelHudType(18, 'label')}px`, color: theme.colors.body,
        align: 'center', wordWrap: { width: TUTORIAL_PANEL_WIDTH - 48 },
      })
      .setOrigin(0.5));
    if (firstTime) {
      row(356, this.add
        .text(cx, 356, `+${formatGold(ECONOMY.startingGold)}`, {
          fontFamily: theme.fonts.ui, fontSize: `${theme.type.h2}px`, fontStyle: '600', color: theme.colors.gold,
        })
        .setOrigin(0.5));
    }
    // The same buttons as every other result panel: the next step is the one
    // gold action, on the right, and the menu the quiet way out. They were
    // display-font text plates until 2026-10-08, unlike any other modal.
    const menu = themedButton(this, cx, 440, 'Menu', { variant: 'ghost', minWidth: 200, onTap: toMenu });
    const onward = themedButton(this, cx, 440, next.label, { variant: 'primary', minWidth: 200, onTap: next.go });
    const textScale = currentAccessibility().textScale;
    const [menuX, onwardX] = duelButtonPairCenters(cx, 120,
      [menu.getMeasuredSize().hit.width, onward.getMeasuredSize().hit.width], textScale);
    menu.container.setX(menuX);
    onward.container.setX(onwardX);
    row(440, menu.container, onward.container);
    const union = (objects: readonly RowObject[]): Rect => {
      const b = objects.map((o) => o.getBounds());
      const x = Math.min(...b.map((r) => r.x)), y = Math.min(...b.map((r) => r.y));
      return { x, y, width: Math.max(...b.map((r) => r.right)) - x, height: Math.max(...b.map((r) => r.bottom)) - y };
    };
    const layout = duelModalLayout(
      { x: cx - TUTORIAL_PANEL_WIDTH / 2, y: 180, width: TUTORIAL_PANEL_WIDTH, height: 310 },
      rows.map(({ y, objects }) => ({ y, bounds: union(objects) })),
      textScale,
      { safe: { x: theme.design.safeLeft, y: theme.design.titleSafe.top, width: theme.design.safeWidth, height: theme.design.safeHeight } },
    );
    rows.forEach(({ objects }, index) => {
      for (const object of objects) object.setY(object.y + layout.rows[index].offsetY);
    });
    // An opaque panel like the other result modals, sized by the layout and
    // drawn behind the rows (just above the dim).
    const plate = panel(this, layout.panel.x, layout.panel.y, layout.panel.width, layout.panel.height, { alpha: 1 });
    c.addAt(plate, 1);
    this.guard.open(this.overlayGuardTargets());
  }

  /** Mark the tutorial seen and pay the onboarding bonus once, exactly as Skip does. */
  private grantTutorialOnboarding(): boolean {
    const save = Services.save.data;
    const firstTime = !save.tutorialDone;
    save.tutorialDone = true;
    if (firstTime) save.gold += ECONOMY.startingGold; // onboarding bonus (same on skip)
    Services.save.flush();
    return firstTime;
  }

  /**
   * ⚙ Menu → Leave tutorial, the mid-lesson counterpart of the first-run Skip
   * (MainMenuScene.skipTutorial). It is not an engine concede, so no result
   * screen runs and nothing reaches profile stats, streaks or quests. A
   * first-timer gets Skip's bonus and lands on the Shop's Decks tab to claim
   * the free starter; a replay from How to Play returns to the menu it came
   * from. Either way the lesson stays replayable from How to Play.
   */
  private leaveTutorial(): void {
    if (!this.tutorial || this.tutCompleted) return;
    this.tutCompleted = true;
    this.ended = true;
    this.tearDownPauseMenu();
    this.tutorialGuard.close();
    this.coach?.destroy();
    this.coach = null;
    if (this.grantTutorialOnboarding()) this.scene.start('Shop', { tab: 'decks' });
    else this.scene.start('MainMenu');
  }

  /** Stage dressing: the mirrored opponent and unchanged player zone plates. */
  private buildZones(): void {
    // Design-space constants, NOT this.scale (= game size = 1280k×720k under
    // render scale; the camera shows the 1280×720 design window — see
    // src/platform/renderScale.ts). Identical at k=1.
    const width = 1280;
    const height = 720;
    this.phone = null;
    this.phoneChrome = null;
    this.phoneHistoryOpen = false;
    this.phoneFocus = null;
    this.phoneInspect = null;
    this.phoneRecap = null;
    this.phoneZone = null;
    this.phoneChoice = null;
    this.phoneCoin = null;
    this.phoneMullFocus = null;
    this.phoneMullStage = null;
    this.phoneConcedeArmed = false;
    this.phoneMenu = false;
    this.phoneResult = null;
    this.phoneResultBand = null;
    this.phoneMandate = false;
    this.phoneBoardFull = { 0: null, 1: null };
    this.phonePearls = { 0: null, 1: null };
    this.pearlsShown = { 0: false, 1: false };
    this.pearlsHeld = { 0: null, 1: null };
    this.mandateClaims = [];
    this.lifeGainedThisTurn = [0, 0];
    this.spellCards = new Map();
    this.L = DUEL_LAYOUT;
    this.fx = DESKTOP_FX;

    // Backdrop first (docs/scene-art.md §3, strictest dim): the base gradient
    // is the fallback; every band plate/hairline/label below draws over the
    // backdrop unchanged. Added before the plate graphics, so display-list
    // order keeps the art under all of them — no setDepth needed.
    const colors = this.playmat.colors;
    const backdrop = applyBackdrop(this, 'duel', {
      textureKey: playmatPictureKey(this, this.playmat, qualityTier()) ?? undefined,
      dim: colors.backdrop.tint,
      dimAlpha: colors.backdrop.alpha,
      fallback: () => {
        const base = this.add.graphics();
        base.fillGradientStyle(
          colors.backdrop.fallbackTop,
          colors.backdrop.fallbackTop,
          colors.backdrop.fallbackBottom,
          colors.backdrop.fallbackBottom,
          1,
        );
        base.fillRect(0, 0, width, height);
      },
    });

    this.showPlaymatPicture(backdrop[0]);

    // The phone layout (Version C): the scene's stage is known once the
    // backdrop has applied the scene settings.
    const stage = sceneStage(this);
    if (stage.compact) {
      this.buildPhoneZones(stage.content);
      return;
    }

    // A restrained stage light keeps the midfield from reading as a flat dim.
    // It is inserted after the backdrop but before the zone plates, so no
    // geometry or display-depth contract changes. It centers on the plates,
    // like the creature rows, not on the screen: the right sidebar pushes the
    // two apart.
    const matCenterX = (this.L.myZone.x0 + this.L.myZone.x1) / 2;
    this.add
      .ellipse(matCenterX, 300, 760, 430, colors.stageLight, colors.stageLightAlpha)
      .setBlendMode(Phaser.BlendModes.SCREEN);

    const g = this.add.graphics();

    // Two inset battlefield zone plates: both stop at x1046 to leave a clean
    // right sidebar for phase and command controls. Yours a touch brighter.
    const plate = (x0: number, x1: number, y0: number, y1: number, fill: number, alpha: number): void => {
      // Over a picture the stroke color would whiten the art, so the plate is one shade.
      const top = this.playmat.picture ? fill : colors.zoneStroke;
      g.fillGradientStyle(top, top, fill, fill, alpha);
      g.fillRoundedRect(x0, y0, x1 - x0, y1 - y0, 10);
      g.lineStyle(1, colors.zoneStroke, colors.zoneStrokeAlpha);
      g.strokeRoundedRect(x0, y0, x1 - x0, y1 - y0, 10);
    };
    plate(
      this.L.oppZone.x0,
      this.L.oppZone.x1,
      this.L.oppZone.y0,
      this.L.oppZone.y1,
      colors.opponentZone.fill,
      colors.opponentZone.alpha,
    );
    plate(
      this.L.myZone.x0,
      this.L.myZone.x1,
      this.L.myZone.y0,
      this.L.myZone.y1,
      colors.playerZone.fill,
      colors.playerZone.alpha,
    );
  }

  /** A playmat with a picture that is still loading takes the backdrop's place when it lands. */
  private showPlaymatPicture(backdrop: Phaser.GameObjects.GameObject | undefined): void {
    if (!(backdrop instanceof Phaser.GameObjects.Image) || !this.playmat.picture) return;
    void loadPlaymatPicture(this, this.playmat, qualityTier()).then((key) => {
      if (!key || !backdrop.active || backdrop.texture.key === key) return;
      const { width, height } = sceneStage(this);
      backdrop.setTexture(key);
      backdrop.setScale(Math.max(width / backdrop.width, height / backdrop.height));
    });
  }

  /** The phone board: its layout, read-backs, animation spots and chrome. */
  private buildPhoneZones(content: Rect): void {
    const phone = duelPhoneLayout(content, {
      largeText: currentAccessibility().textScale >= 1.3,
      short: compactSceneMetrics(this.sys.settings.key)?.variant === 'short',
    });
    this.phone = phone;
    this.L = duelPhoneReadback(phone);
    const mainCx = phone.main.x + phone.main.width / 2;
    // A played card pauses at a readable station over its own half.
    const stationScale = Math.min(0.42, (phone.oppHalf.height * 0.92) / CARD_H);
    this.fx = {
      centerX: mainCx,
      arrowSource: { x: phone.hand.x + phone.hand.width / 2, y: phone.hand.y + 20 },
      oppStation: { y: phone.oppHalf.y + phone.oppHalf.height / 2, scale: stationScale },
      myStation: { y: phone.myHalf.y + phone.myHalf.height / 2, scale: stationScale },
      handSource: { x: phone.hand.x + phone.hand.width / 2, y: phone.hand.y + 20, scale: 0.08 },
      oppCast: {
        y: phone.main.y + phone.main.height / 2,
        scale: (phone.main.height * 0.62) / CARD_H,
        labelDy: -(phone.main.height * 0.31) - 14,
      },
      bannerY: phone.line.y + phone.line.height / 2,
      // The board, not the 340 desktop floor: on an iPhone SE the board is narrower than that.
      bannerMaxW: phone.main.width - 8,
    };
    this.phoneChrome = new DuelPhoneChrome(this, phone, {
      onHistory: () => this.togglePhoneHistory(),
      onMenu: () => {
        if (this.replayMode) this.openPhoneReplayMenu();
        else if (!this.ended) this.showPauseMenu();
      },
      onBlock: (side) => this.onPhoneBlock(side === 'opp' ? AI : HUMAN),
    });
  }

  /**
   * The premium hero portrait texture to use, or null. Only when a hero is
   * selected AND its unlock deck is owned AND the bespoke art actually loaded —
   * any miss falls through to the card-based hero/face (never crashes the duel).
   */
  private resolveHeroPortrait(save: SaveData): string | null {
    const id = save.heroPortraitId;
    if (!id) return null;
    const h = heroById(id);
    if (!h) return null;
    if (!save.decks.some((d) => d.id === h.unlockDeckId)) return null;
    return this.textures.exists(h.textureKey) ? h.textureKey : null;
  }

  /**
   * The opponent's display name when she has one: the gauntlet or Tower
   * opponent, the draft persona, or the tutorial's Alder. Undefined for an
   * unnamed practice AI, whose callers pick their own fallback.
   */
  private opponentName(): string | undefined {
    return this.a11yFixture?.opponentName ?? this.opponent?.name ?? this.limitedPersona?.name ??
      (this.tutorial ? TUTORIAL_OPPONENT_NAME : this.codeDuel ? this.codeDuel.name : undefined);
  }

  private matchupLabel(): string {
    if (this.tutorial || this.a11yTutorialChrome) return 'Tutorial';
    if (this.replayMode && this.replayLog) {
      return `${this.showcase ? '' : 'Replay · '}vs ${this.replayLog.context.opponentName}`;
    }
    if (this.story && this.opponent) return `Story · vs ${this.opponent.name}`;
    if (this.codeDuel) return `Duel any Deck · ${this.codeDuel.level[0].toUpperCase()}${this.codeDuel.level.slice(1)} AI`;
    if (this.opponent) {
      return `${this.gauntletRung ? `Rung ${this.gauntletRung} · ` : ''}vs ${this.opponent.name}`;
    }
    if (this.limited && this.limitedPersona) {
      return `Draft · Match ${this.limited.matchIndex + 1}/${LIMITED_MATCHES} · vs ${this.limitedPersona.name}`;
    }
    return `Practice · vs ${this.difficulty} AI`;
  }

  /**
   * Replay context keeps its recorded display name even if the roster moves.
   * A story replay may name a Story-only opponent, so this resolves through
   * the story resolver, which falls back to the Tower roster.
   */
  private avatarForReplay(id: string): Avatar | null {
    try {
      return storyAvatarById(id);
    } catch {
      return null;
    }
  }

  private avatarForGauntletFloor(floor: number): Avatar {
    const rosterIndex = this.gauntletRosterOrder?.[floor - 1];
    return rosterIndex === undefined ? avatarForRung(floor) : (AVATARS[rosterIndex] ?? avatarForRung(floor));
  }

  private addLifeBadgePlate(x: number, y: number): void {
    const half = LIFE_BADGE_SIZE / 2;
    this.add
      .graphics()
      .fillStyle(theme.graphics.panelFill, 0.92)
      .fillRoundedRect(x - half, y - half, LIFE_BADGE_SIZE, LIFE_BADGE_SIZE, theme.radius.control)
      .lineStyle(1.5, colorInt(theme.colors.gold), theme.alpha.chrome)
      .strokeRoundedRect(x - half, y - half, LIFE_BADGE_SIZE, LIFE_BADGE_SIZE, theme.radius.control)
      .setDepth(theme.depth.hud);
  }

  /** Legal face targeting follows the same first-target contract as tryTarget(). */
  private isPlayerTargetable(player: PlayerId): boolean {
    return this.targetRefsForInput().some(
      (target) => target.kind === 'player' && target.player === player,
    );
  }

  /** Legal target rings describe the target controller, never the spell's colour or class. */
  private targetRingColor(player: PlayerId): string {
    return targetRingTone(player === HUMAN ? 'you' : 'opponent') === 'hostile'
      ? theme.colors.dangerArmed
      : theme.colors.success;
  }

  private drawLifeTargetRing(
    ring: Phaser.GameObjects.Graphics,
    pos: { x: number; y: number },
    targetable: boolean,
    color: string,
  ): void {
    ring.clear();
    if (!targetable) return;
    if (this.phone) {
      // The phone's life is a pill on the portrait, so the ring is that pill's outline.
      const pill = lifePlate(pos === this.L.myLife ? this.phone.myPortrait : this.phone.oppPortrait);
      ring.lineStyle(theme.outline.state, colorInt(color), 0.98).strokeRoundedRect(pill.x, pill.y, pill.width, pill.height, pill.height / 2);
      return;
    }
    const half = LIFE_BADGE_SIZE / 2 + LIFE_TARGET_RING.inset;
    ring.lineStyle(theme.outline.state, colorInt(color), 0.98);
    ring.strokeRoundedRect(pos.x - half, pos.y - half, half * 2, half * 2, theme.radius.control + 2);
  }

  /**
   * Snap the Mandate's seal to its holder's life; nothing while unclaimed
   * (owner's call M2). A claim in flight finishes first (`flyMandateSeal`).
   */
  private syncMandateSeal(): void {
    const seal = this.mandateSeal;
    if (!seal || seal.flying) return;
    const spot = mandateSpot(this.duel.state.mandateHolder, HUMAN);
    seal.place(spot, spot && this.sealCenter(spot));
  }

  /** Beside the holder's life: the desktop badge, or the phone's life pill (N-02). */
  private sealCenter(spot: MandateSpot): { x: number; y: number } {
    if (!this.phone) return mandateSealCenter(spot, spot === 'you' ? this.L.myLife : this.L.oppLife);
    return phoneSealCenter(spot === 'you' ? this.phone.myPortrait : this.phone.oppPortrait, MANDATE_SEAL_PHONE_SIZE);
  }

  /** A claim: the seal flies from its old holder to the new one, or grows in place on a first claim (instant unless motion is full). */
  private flyMandateSeal(from: PlayerId | null, to: PlayerId): void {
    const seal = this.mandateSeal;
    const spot = mandateSpot(to, HUMAN);
    if (!seal || !spot) return;
    const origin = mandateSpot(from, HUMAN);
    seal.fly(
      origin && this.sealCenter(origin),
      this.sealCenter(spot),
      spot,
      Services.save.data.settings.animations === 'full',
      () => this.syncMandateSeal(),
    );
  }

  /** While a face is legal, its badge and whole portrait resolve to the same target. */
  private syncFaceTargeting(): void {
    const myTargetable = this.isPlayerTargetable(HUMAN);
    const oppTargetable = this.isPlayerTargetable(AI);
    this.mandateSeal?.setInputAllowed(!myTargetable && !oppTargetable);
    const myColor = this.targetRingColor(HUMAN);
    const oppColor = this.targetRingColor(AI);
    this.portrait.setFaceTargetable(myTargetable, myColor);
    this.oppPortrait.setFaceTargetable(oppTargetable, oppColor);
    const myPick = this.pickIndices({ kind: 'player', player: HUMAN });
    const oppPick = this.pickIndices({ kind: 'player', player: AI });
    this.portrait.setPickBadge(myPick);
    this.oppPortrait.setPickBadge(oppPick);
    this.drawLifeTargetRing(this.lifeTargetRings.my, this.L.myLife, myTargetable, myColor);
    this.drawLifeTargetRing(this.lifeTargetRings.opp, this.L.oppLife, oppTargetable, oppColor);
    this.playerMark.clear();
    const mark = this.keyboardTarget;
    if (mark?.kind === 'player' && this.isPlayerTargetable(mark.player)) {
      const { centerX, centerY, width, height } = (mark.player === HUMAN ? this.portrait : this.oppPortrait).targetZone.getBounds();
      drawFocusBrackets(this.playerMark, centerX, centerY, width / 2 + 6, height / 2 + 6);
    }
  }

  /** The keyboard's mark on a player, the brackets a marked tile wears. */
  private playerMark!: Phaser.GameObjects.Graphics;

  /** Same numbered, opaque badge on grave cards as on tiles. */
  private addPickBadge(parent: Phaser.GameObjects.Container, x: number, y: number, index: number | readonly number[]): void {
    const label = pickBadgeLabel(index);
    if (label === null) return;
    const badge = this.add.container(x, y);
    // Vector numerals ("1", repeated picks "1, 2") centred on their ink.
    const ink = ensureNumeralBadgeInk(this, label, theme.colors.heading, theme.typeBase.label * INTER_FIGURE_HEIGHT, 24);
    const radius = ink.diameter / 2;
    const numeral = this.add.image(0, 0, ink.texture).setDisplaySize(ink.diameter, ink.diameter).setData('a11yNumeral', label);
    badge.add(this.add.circle(0, 0, radius, theme.graphics.panelFill).setStrokeStyle(theme.outline.state, colorInt(theme.colors.gold)));
    badge.add(numeral);
    badge.setData('a11yPickBadge', label);
    badge.setData('a11ySurface', { x: x - radius, y: y - radius, width: radius * 2, height: radius * 2 });
    badge.setName('duel-pick-badge');
    parent.add(badge);
  }

  private buildHud(): void {
    this.phoneChrome?.setDeckBack('opp', this.cardBacks[AI]);
    this.phoneChrome?.setDeckBack('mine', this.cardBacks[HUMAN]);
    // --- Opponent mirror: pile-column hand/grave/deck, portrait, life, mana ---
    this.oppHandPile = new PileView(this, this.L.oppPiles.x, this.L.oppPiles.handY, 'hand', { back: this.cardBacks[AI], tip: () => this.pileTipText(AI, 'hand') });
    this.oppGravePile = new PileView(this, this.L.oppPiles.x, this.L.oppPiles.graveY, 'grave', {
      onTap: () => this.onPileTap(this.oppGravePile, () => this.showZoneModal(AI, 'graveyard')),
      tip: () => this.pileTipText(AI, 'graveyard'),
    });
    this.oppDeckPile = new PileView(this, this.L.oppPiles.x, this.L.oppPiles.deckY, 'deck', { back: this.cardBacks[AI], tip: () => this.pileTipText(AI, 'deck') });
    this.oppSeveredPile = new PileView(this, this.L.oppPiles.x, this.L.oppPiles.severedY, 'severed', {
      onTap: (p) => {
        if (!p.rightButtonReleased()) this.onPileTap(this.oppSeveredPile, () => this.showZoneModal(AI, 'severed'));
      },
      tip: () => this.pileTipText(AI, 'severed'),
    }).setVisible(SEVER_ENABLED);
    // Both severed piles sit on the frame line; their wide touch target leans
    // outward so it never reaches over the battlefield plate or the smart button.
    if (this.oppSeveredPile.inputZone) {
      inflateHitArea(this.oppSeveredPile.inputZone, SEVERED_PILE_HIT.size, SEVERED_PILE_HIT.size, {
        biasX: -SEVERED_PILE_HIT.outwardBias,
      });
    }
    this.oppReservePile = new PileView(
      this,
      this.L.reservePiles.opponent.x,
      this.L.reservePiles.opponent.y,
      'reserve',
      { iconSize: 36, onTap: () => this.onPileTap(this.oppReservePile, () => this.showReserveModal(AI)), tip: () => this.pileTipText(AI, 'warchest') },
    ).setVisible(false);
    if (this.oppReservePile.inputZone) inflateHitArea(this.oppReservePile.inputZone, 64, 64);
    // --- Your piles: right column above Concede ---
    this.mySeveredPile = new PileView(this, this.L.piles.x, this.L.piles.severedY, 'severed', {
      onTap: (p) => {
        if (!p.rightButtonReleased()) this.onPileTap(this.mySeveredPile, () => this.showZoneModal(HUMAN, 'severed'));
      },
      tip: () => this.pileTipText(HUMAN, 'severed'),
    }).setVisible(SEVER_ENABLED);
    if (this.mySeveredPile.inputZone) {
      inflateHitArea(this.mySeveredPile.inputZone, SEVERED_PILE_HIT.size, SEVERED_PILE_HIT.size, {
        biasX: SEVERED_PILE_HIT.outwardBias,
      });
    }
    this.myDeckPile = new PileView(this, this.L.piles.x, this.L.piles.deckY, 'deck', {
      back: this.cardBacks[HUMAN],
      onTap: (p) => {
        if (!p.rightButtonReleased()) this.onPileTap(this.myDeckPile, () => this.showZoneModal(HUMAN, 'deck'));
      },
      tip: () => this.pileTipText(HUMAN, 'deck'),
    });
    this.myGravePile = new PileView(this, this.L.piles.x, this.L.piles.graveY, 'grave', {
      onTap: () => this.onPileTap(this.myGravePile, () => this.showZoneModal(HUMAN, 'graveyard')),
      tip: () => this.pileTipText(HUMAN, 'graveyard'),
    });
    this.myReservePile = new PileView(
      this,
      this.L.reservePiles.human.x,
      this.L.reservePiles.human.y,
      'reserve',
      { iconSize: 36, onTap: () => this.onPileTap(this.myReservePile, () => this.onReservePileTap()), tip: () => this.pileTipText(HUMAN, 'warchest') },
    ).setVisible(false);
    if (this.myReservePile.inputZone) {
      inflateHitArea(this.myReservePile.inputZone, 64, 64);
      // Right-click always reads the full reserve, fan or no fan.
      this.myReservePile.inputZone.on('pointerdown', (p: Phaser.Input.Pointer) => {
        if (p.button === 2 && !this.carry && !this.landFan) this.showReserveModal(HUMAN);
      });
    }
    const pearlPile = (player: PlayerId): PileView => {
      const { x, y } = player === HUMAN ? this.L.pearls.human : this.L.pearls.opponent;
      const pile: PileView = new PileView(this, x, y, 'pearls', {
        iconSize: PEARL_PILE.icon,
        onTap: (p) => { if (!p.rightButtonReleased()) this.onPileTap(pile, () => this.showPearlModal(player)); },
        tip: () => this.pileTipText(player, 'pearls'),
      });
      return pile.setVisible(false);
    };
    this.pearlPiles = { [HUMAN]: pearlPile(HUMAN), [AI]: pearlPile(AI) } as Record<PlayerId, PileView>;
    // --- Commander portrait (1a): your deck's face card, reacts to the game ---
    this.portrait = new CommanderPortrait(this, this.L.portrait.x, this.L.portrait.y, {
      width: this.L.portrait.w,
      height: this.L.portrait.h,
      ...(this.phone ? { phoneRim: theme.colors.gold } : {}),
      cardId: this.myFaceCardId,
      ...(this.myHeroTextureKey ? { textureKey: this.myHeroTextureKey } : {}),
      label: this.myDeckName,
    });
    this.oppPortrait = new CommanderPortrait(this, this.L.oppPortrait.x, this.L.oppPortrait.y, {
      width: this.L.oppPortrait.w,
      height: this.L.oppPortrait.h,
      ...(this.phone ? { phoneRim: PHONE_OPP_RIM } : {}),
      edge: 'top',
      cardId: this.oppFaceCardId,
      label: this.replayLog?.context.opponentName ?? this.opponentName() ?? `${this.difficulty} AI`,
    });
    if (!this.phone) {
      // The foe's badge sits on top of its name plate, which is taller for a two-line name.
      this.L = { ...this.L, oppLife: foeLifeBadgeCenter(this.oppPortrait.namePlateH) };
      this.addLifeBadgePlate(this.L.myLife.x, this.L.myLife.y);
      this.addLifeBadgePlate(this.L.oppLife.x, this.L.oppLife.y);
    }
    this.mandateSeal = this.phone
      ? new MandateSeal(this, { size: MANDATE_SEAL_PHONE_SIZE, onOpen: () => this.openPhoneMandate() })
      : new MandateSeal(this);
    this.lifeTargetRings = {
      my: this.add.graphics().setDepth(theme.depth.hudLabel),
      opp: this.add.graphics().setDepth(theme.depth.hudLabel),
    };
    this.playerMark = this.add.graphics().setDepth(theme.depth.hudLabel);

    const phaseRows = PHASE_TRACK_ROWS.map((row, i) => {
      const y = this.L.phaseTrack.firstRowY + i * this.L.phaseTrack.rowStep;
      const fill = this.add.graphics().setDepth(theme.depth.hud);
      const label = this.add
        .text(this.L.phaseTrack.x, y, row, {
          fontFamily: theme.fonts.ui,
          fontSize: `${theme.type.label}px`,
          fontStyle: theme.weight.w700,
          color: theme.colors.muted,
          resolution: 2,
        })
        .setOrigin(0.5)
        .setDepth(theme.depth.hudLabel);
      return { fill, label };
    });
    const turnPill = {
      fill: this.add.graphics().setDepth(theme.depth.hud),
      label: this.add
        .text(this.L.turnPill.x, this.L.turnPill.y, '', {
          fontFamily: theme.fonts.ui,
          fontSize: `${theme.type.label}px`,
          fontStyle: theme.weight.w700,
          color: theme.colors.gold,
          resolution: 2,
        })
        .setOrigin(0.5)
        .setDepth(theme.depth.hudLabel),
    };

    this.hud = {
      // Life totals are BURN TARGETS: depth 56 makes them win Phaser's
      // depth-first input sort over the portrait chrome below them.
      oppLife: this.add
        .text(this.L.oppLife.x, this.L.oppLife.y, '', {
          fontFamily: theme.fonts.display,
          fontSize: `${duelHudType(22, 'label')}px`,
          fontStyle: 'bold',
          color: theme.colors.dangerArmed,
          resolution: 2,
        })
        .setOrigin(0.5)
        .setDepth(theme.depth.hud),
      myLife: this.add
        .text(this.L.myLife.x, this.L.myLife.y, '', {
          fontFamily: theme.fonts.display,
          fontSize: `${duelHudType(22, 'label')}px`,
          fontStyle: 'bold',
          color: theme.colors.success,
          resolution: 2,
        })
        .setOrigin(0.5)
        .setDepth(theme.depth.hud),
      // --- Turn pill + phase track share the right sidebar column (all turn
      // info in one spot); the left rail retains only Undo. Decision guidance
      // lives in the smart button and CoachMark.
      turnPill,
      phaseRows,
      // --- Smart-button label (input is on passArc below). Depth 57: the
      // arc is created AFTER this Text at depth 56, and Phaser breaks depth
      // ties by insertion order — at equal depth the near-opaque disc would
      // paint OVER its own caption (adversarial-review major, 2026-07-04).
      button: this.add
        .text(this.L.cluster.x, this.L.cluster.passY, '', {
          fontFamily: theme.fonts.display,
          fontSize: `${duelHudType(15, 'label')}px`,
          fontStyle: '600',
          color: theme.colors.gold,
          align: 'center',
          resolution: 2,
          wordWrap: { width: 84 },
        })
        .setOrigin(0.5)
        .setDepth(57),
    };
    const phone = this.phone;
    this.stackDisplay = new StackDisplay(this, {
      x: phone ? 0 : this.L.gap.stackX,
      y: phone ? 0 : this.L.gap.stackY,
      phone: phone ? {
        rect: phone.oppHalf,
        largeText: currentAccessibility().textScale >= 1.3,
        targetName: (ref) => this.phoneTargetName(ref),
      } : undefined,
      cardFor: (cardId) => def(CARD_DB, cardId),
      casterLabel: (controller) => (controller === HUMAN ? 'You' : 'Opponent'),
      isTargetable: (sid) => this.targetRefsForInput().some(
        (target) => target.kind === 'stackItem' && target.sid === sid,
      ),
      isMarked: (sid) => this.keyboardTarget?.kind === 'stackItem' && this.keyboardTarget.sid === sid,
      onTarget: (sid) => this.tryTarget({ kind: 'stackItem', sid }),
      attachZoom: (view, card) => this.zoom.attach(view, card),
      // Same guard as the sticky-tap route: while the player is mid-target
      // for their own cast, inspect stays blocked (right-click cancels).
      onInspect: (card) => {
        if (!this.pendingCasts) this.showInspect(card);
      },
    });
    // The circular smart button (1a "PASS"): the Arc carries the input, the
    // label Text above it never does — so relabeling via setText can't hit the
    // Text.updateText hit-area trap, and the circle's default 92×92 hit rect
    // already meets the 90px touch floor without inflation.
    this.passArc = this.add
      .circle(this.L.cluster.x, this.L.cluster.passY, this.L.cluster.passR, colorInt(theme.colors.btnEmphasisBg), 0.95)
      .setStrokeStyle(2.5, colorInt(theme.colors.gold), 0.9)
      // With the End turn chip and skip toast family: above arrows (50) and
      // the stack cards (55) are separate from this control, but keeping the control
      // cluster's established depth (56) keeps the ladder simple.
      .setDepth(56)
      .setInteractive({ useHandCursor: true });
    // Right-release must never trigger the smart-button action: during
    // targeting the scene-level pointerdown below has ALREADY cancelled by
    // release time, so an ungated pointerup would fall through to
    // passStep/passResponse. (Touch pointers report button 0, so the gate
    // passes for taps.)
    bindTapButton(this, this.passArc, (p) => {
      if (p.rightButtonReleased()) return;
      this.onButton();
    });
    // life totals are targetable (burn to the face)
    for (const [text, player] of [
      [this.hud.myLife, HUMAN],
      [this.hud.oppLife, AI],
    ] as const) {
      text.setInteractive({ useHandCursor: true });
      bindTapButton(this, text, () => this.tryTarget({ kind: 'player', player }));
    }
    // Face targeting is deliberately a child Zone on the whole portrait, not
    // an interactive Container. The zone sleeps outside an active targeting
    // flow, preserving all ordinary portrait interactions.
    for (const [portrait, player] of [
      [this.portrait, HUMAN],
      [this.oppPortrait, AI],
    ] as const) {
      bindTapButton(this, portrait.targetZone, (p) => {
        if (!p.rightButtonReleased()) this.tryTarget({ kind: 'player', player });
      });
    }
    // Hit inflation (mobile-lan-plan §1.4). Life totals meet the 44px floor; the
    // Stack cards use CardView's child Zone and never make a scaled Container
    // interactive. Life totals use inflated text hit areas. The smart button
    // needs none: the Arc's hit rect is static.
    inflateHitArea(this.hud.myLife, 44, 44);
    inflateHitArea(this.hud.oppLife, 44, 44);
    this.syncFaceTargeting();
    // Right-click cancels targeting. Test the INITIATING button (p.button),
    // not rightButtonDown() — that's a live bitmask, true for a chorded LEFT
    // press while the right button happens to be held.
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (p.button === 2 && this.pendingCasts) {
        this.cancelPendingTargeting();
      }
    });

    // ⚙ Menu: opens the in-game pause overlay (Resume · quick toggles ·
    // Concede). Replaces the always-on corner Concede text — concede now lives
    // one tap deeper in the menu, decluttering the board HUD (playtest
    // feedback). Same inboard corner spot (audited off the edge-gesture zone).
    this.menuBtn = this.add
      .text(this.L.menu.x, this.L.menu.y, '⚙ Menu', { fontFamily: theme.fonts.ui, fontSize: `${theme.type.caption}px`, color: theme.colors.body })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    // Release's edge-mounted menu is intentionally outside title-safe; keep
    // its anchor while still proving the complete label is inside the canvas.
    setFocusTraits(this.menuBtn, { back: true });
    this.menuBtn.setData('a11yArea', { x: 1150, y: 660, width: 130, height: 60 });
    bindTapButton(this, this.menuBtn, (p) => {
      if (p.rightButtonReleased()) return; // right-click is inspect/cancel
      this.showPauseMenu();
    });
    // The 90px target leans 20px down (toward the screen edge) so its top
    // stays clear of your grave pile directly above it.
    inflateHitArea(this.menuBtn, 90, 90, { biasY: 20 });

    // Auto-skip notice: floats in the gap between the two zone plates.
    // Strictly NON-interactive — never setInteractive'd, so there is no Text
    // hit-area bookkeeping to go stale on setText. Chained skips replace it
    // in place.
    this.skipText = this.add
      .text(this.fx.centerX, this.L.gap.cy, '', {
        fontFamily: theme.fonts.ui,
        fontSize: `${duelHudType(13, 'label')}px`,
        fontStyle: '600',
        color: theme.colors.gold,
        backgroundColor: theme.colors.panelFill,
        padding: { x: 10, y: 5 },
        resolution: 2,
      })
      .setOrigin(0.5)
      .setDepth(theme.depth.toast)
      .setAlpha(0);

    // Feature 2 — "⏭ End turn" quick button: fast-forwards the rest of your turn
    // (see startEndTurn). Sits in the right cluster below the smart button
    // (smart rect ends 582 / End turn starts 594 — the 12px compact-cluster
    // gap from design-system.md interactive isolation, and the inflated
    // target bottoms out exactly on the 684 title-safe line); only
    // shown during your own Morning or Afternoon (syncButton toggles it).
    this.endTurnBtn = this.add
      .text(this.L.cluster.x, this.L.cluster.endTurnY, '⏭ End turn', {
        fontFamily: theme.fonts.display,
        fontSize: `${theme.type.label}px`,
        color: theme.colors.heading,
        backgroundColor: theme.colors.btnGhostBg,
        padding: { x: 10, y: 5 },
      })
      .setOrigin(0.5)
      .setVisible(false)
      // Above targeting/block arrows (50) and the stack readout (55), below the
      // skip toast (80) and modal overlays (>=100).
      .setDepth(56)
      .setInteractive({ useHandCursor: true });
    bindTapButton(this, this.endTurnBtn, (p) => {
      if (p.rightButtonReleased()) return;
      this.startEndTurn();
    });
    inflateHitArea(this.endTurnBtn, 90, 90);
    this.endTurnBtn.setX(clusterControlX(this.endTurnBtn.width));

    // Undo: take back your last committed action while it's still your
    // decision — before priority passes to the AI or combat animates. It is
    // the left rail's only control besides the turn pill. After an action
    // that showed you a hidden card it stays in place, dimmed, and a tap (or
    // a mouse hover) says why; alpha only, so the Text hit area never resets.
    this.undoBtn = this.add
      .text(this.L.undo.x, this.L.undo.y, '↶ Undo', {
        fontFamily: theme.fonts.display,
        fontSize: `${theme.type.label}px`,
        color: theme.colors.heading,
        backgroundColor: theme.colors.btnGhostBg,
        padding: { x: 10, y: 5 },
      })
      .setOrigin(0.5)
      .setDepth(56)
      .setVisible(false)
      .setInteractive({ useHandCursor: true });
    // Release's left-rail anchor is outside the menu title-safe inset.
    this.undoBtn.setData('a11yArea', { x: 0, y: this.L.undo.y - 45, width: 104, height: 90 });
    setFocusTraits(this.undoBtn, { back: true });
    bindTapButton(this, this.undoBtn, (p) => {
      if (p.rightButtonReleased()) return;
      if (this.undoBlocked) {
        this.showTransientNotice(this.undoBlocked);
        return;
      }
      this.undoLastAction();
    });
    this.undoBtn.on('pointerover', (p: Phaser.Input.Pointer) => {
      if (!p.wasTouch && this.undoBlocked && this.undoBtn.visible) this.showTransientNotice(this.undoBlocked);
    });
    inflateHitArea(this.undoBtn, UNDO_HIT.width, UNDO_HIT.height);

    // Always-on combat ledger: the 12px caption plus 4px total vertical
    // padding is centered in the 34px gap between the creature tile bounds.
    // Even the 1.1x lethal pulse stays between opponent y=285 and player y=319.
    this.combatPreviewText = this.add
      .text(this.fx.centerX, this.L.gap.cy, '', {
        fontFamily: theme.fonts.ui,
        fontSize: `${theme.type.caption}px`,
        fontStyle: '600',
        color: theme.colors.body,
        backgroundColor: theme.colors.panelFill,
        padding: { x: 10, y: 2 },
        align: 'center',
      })
      .setOrigin(0.5)
      .setDepth(theme.depth.hud)
      .setVisible(false);
    // The prompt beside it, on the same plate. Capped so large text still fits the gap.
    this.promptText = this.add
      .text(this.fx.centerX, this.L.gap.cy, '', {
        fontFamily: theme.fonts.ui,
        fontSize: `${Math.min(19, theme.type.body)}px`,
        fontStyle: '600',
        color: theme.colors.gold,
        backgroundColor: theme.colors.panelFill,
        padding: { x: 10, y: 2 },
        align: 'center',
        resolution: 2,
      })
      .setOrigin(0.5)
      .setDepth(theme.depth.hud)
      .setVisible(false);

    if (this.phone) this.adaptHudForPhone();
  }

  /**
   * The phone draws its own resource blocks, turn line and foot
   * (DuelPhoneChrome), so the desktop's piles, phase track, smart button and
   * corner controls stay built (the sync paths and guards still address
   * them) but hidden and deaf. The life totals move onto the portraits'
   * plates.
   */
  private adaptHudForPhone(): void {
    for (const pile of [
      this.oppHandPile, this.oppGravePile, this.oppDeckPile, this.oppSeveredPile, this.oppReservePile,
      this.mySeveredPile, this.myDeckPile, this.myGravePile, this.myReservePile,
      this.pearlPiles[HUMAN], this.pearlPiles[AI],
    ]) {
      pile.setVisible(false);
      pile.inputZone?.disableInteractive();
    }
    for (const row of this.hud.phaseRows) {
      row.fill.setVisible(false);
      row.label.setVisible(false);
    }
    this.hud.turnPill.fill.setVisible(false);
    this.hud.turnPill.label.setVisible(false);
    for (const control of [this.passArc, this.hud.button, this.menuBtn, this.endTurnBtn, this.undoBtn]) {
      control.setVisible(false).disableInteractive();
    }
    for (const life of [this.hud.myLife, this.hud.oppLife]) {
      life.setFontFamily(theme.fonts.ui).setFontSize(theme.compactType.h1).setColor(theme.colors.heading);
    }
  }

  // ---------------------------------------------------------------------
  // Read-only replay viewer
  // ---------------------------------------------------------------------

  private buildReplayControls(): void {
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.replayTimer?.remove(false);
      this.replayTimer = null;
      this.replayPlaying = false;
      this.replayGuard.close();
    });
    // The phone's replay controls are its foot (Pause or Play, Step or Speed) and its menu (Leave replay).
    if (this.phoneChrome) return;
    const bar = this.add.container(0, 0).setDepth(theme.depth.results + 10);
    bar.add(
      this.add
        .graphics()
        .fillStyle(theme.graphics.panelFill, theme.alpha.panel)
        .fillRoundedRect(332, 36, 616, 50, theme.radius.panel)
        .lineStyle(theme.control.borderWidth, theme.graphics.panelStroke, theme.alpha.chrome)
        .strokeRoundedRect(332, 36, 616, 50, theme.radius.panel),
    );
    bar.add(
      this.add
        .text(366, 61, 'Replay', {
          fontFamily: theme.fonts.display,
          fontSize: `${theme.type.label}px`,
          color: theme.colors.gold,
        })
        .setOrigin(0, 0.5),
    );
    this.replayPlayButton = themedButton(this, 0, 61, 'Pause', {
      variant: 'primary',
      size: 'sm',
      minWidth: 92,
      onTap: (p) => {
        if (!p.rightButtonReleased()) this.setReplayPlaying(!this.replayPlaying);
      },
    });
    const step = themedButton(this, 0, 61, 'Step', {
      variant: 'ghost',
      size: 'sm',
      minWidth: 64,
      onTap: (p) => {
        if (!p.rightButtonReleased()) this.stepReplayAction();
      },
    });
    this.replaySpeedButton = themedButton(this, 0, 61, 'Speed x1', {
      variant: 'ghost',
      size: 'sm',
      minWidth: 104,
      onTap: (p) => {
        if (!p.rightButtonReleased()) this.cycleReplaySpeed();
      },
    });
    // Side by side at their measured widths: fixed centres let the 40 px desktop
    // controls run into each other (Speed over Step).
    let x = 446;
    for (const button of [this.replayPlayButton, step, this.replaySpeedButton]) {
      const { width } = button.getMeasuredSize().visual;
      button.container.setX(x + width / 2);
      x += width + 10;
    }
    // The way out sits in the bar's right end, clear of the hand pile in the top-left corner.
    const exit = backButton(this, 'Profile', (p) => {
      if (!p.rightButtonReleased()) this.exitReplayViewer();
    });
    exit.setPosition(948 - 18 - exit.width, 61).setDepth(theme.depth.results + 10);
    bar.add([this.replayPlayButton.container, step.container, this.replaySpeedButton.container]);
    this.replayControls = bar;
  }

  private startReplayPlayback(): void {
    if (!this.replayMode || !this.replayLog) return;
    this.setReplayPlaying(true);
  }

  private setReplayPlaying(playing: boolean): void {
    if (!this.replayMode || this.replayOutcome) return;
    this.replayPlaying = playing;
    if (!playing) {
      this.replayTimer?.remove(false);
      this.replayTimer = null;
    } else {
      this.scheduleReplayAction(450);
    }
    this.replayPlayButton?.setLabel(playing ? 'Pause' : 'Play');
    if (this.phoneChrome) this.syncButton();
  }

  private cycleReplaySpeed(): void {
    this.replaySpeed = this.replaySpeed === 1 ? 2 : this.replaySpeed === 2 ? 4 : 1;
    this.replaySpeedButton?.setLabel(`Speed x${this.replaySpeed}`);
    if (this.phoneChrome) this.syncButton();
  }

  private stepReplayAction(): void {
    if (!this.replayMode || this.replayOutcome) return;
    this.setReplayPlaying(false);
    this.closeInspect();
    this.replayAdvance();
  }

  private replayDelay(): number {
    return 850 / this.playbackSpeed();
  }

  /** How many times faster than a live duel this one plays. */
  private playbackSpeed(): number {
    return this.showcase?.speed ?? (this.replayMode ? this.replaySpeed : 1);
  }

  private scheduleReplayAction(delay = this.replayDelay()): void {
    if (!this.replayMode || !this.replayPlaying || this.replayOutcome || this.ended || this.animatingCombat) return;
    if (this.replayTimer) return;
    this.replayTimer = this.time.delayedCall(delay, () => {
      this.replayTimer = null;
      if (this.shownCard) this.scheduleReplayAction(100);
      else this.replayAdvance();
    });
  }

  /** Submit exactly the next recorded action, preserving the normal event path. */
  private replayAdvance(): void {
    if (!this.replayMode || !this.replayLog || this.replayOutcome || this.ended || this.animatingCombat) return;
    const step = this.replayLog.actions[this.replayCursor];
    if (!step) {
      this.completeReplayPlayback();
      return;
    }
    this.replayCursor += 1;
    try {
      this.humanPlayOrigin = null;
      if (step.p === HUMAN) {
        const playedCardId = this.actionCardId(step.a);
        const playedSource = this.actionOrigin(step.a);
        if (playedCardId && playedSource) {
          this.humanPlayOrigin = { cardId: playedCardId, source: playedSource };
        }
      }
      const events = this.duel.submit(step.p, step.a);
      this.rememberRetellAction(step.a, events);
      this.undoSnapshot = null;
      this.undoBlocked = null;
      this.selectedAttackers.clear();
      this.blockAssignments = [];
      this.pendingBlocker = null;
      this.pendingCasts = null;
      this.pendingSacrifice = null;
      this.processEvents(events);
      this.afterEvents();
    } catch (error) {
      if (this.showcase) console.error('[showcase] replay stopped', error);
      this.failReplayPlayback();
    }
  }

  private finishReplayPlayback(message: string): void {
    if (!this.replayMode || this.replayOutcome) return;
    this.stopReplayPlayback();
    this.ended = true;
    this.closeInspect();
    this.zoom.setSuppressed(true);
    this.sync();
    if (this.phoneChrome) {
      // The phone's end of a replay is the result band and column, with Exit in the foot.
      this.showPhoneResults({
        won: true, headline: message,
        lines: message === 'Replay complete' ? [] : ['This replay was recorded on an older version.'],
        gold: null, breakdown: null, notes: [], left: null,
        primary: { label: 'Exit', onTap: () => this.exitReplayViewer() },
        leave: () => this.exitReplayViewer(),
        replay: true,
      });
      this.replayOutcome = this.phoneResultBand;
      return;
    }
    const shell = modalShell(this, {
      width: 460,
      height: message === 'Replay complete' ? 170 : 220,
      dimAlpha: 0.78,
      dismissal: 'esc-only',
      depth: theme.depth.results,
      onClose: () => {
        this.replayOutcome = null;
        this.replayOutcomeShell = null;
        this.zoom.setSuppressed(false);
      },
    });
    const c = shell.container;
    c.add(
      this.add
        .text(640, message === 'Replay complete' ? 320 : 300, message, {
          fontFamily: theme.fonts.display,
          fontSize: `${theme.type.h1}px`,
          color: theme.colors.gold,
        })
        .setOrigin(0.5),
    );
    if (message !== 'Replay complete') {
      c.add(
        this.add
          .text(640, 350, 'This replay was recorded on an older version.', {
            fontFamily: theme.fonts.ui,
            fontSize: `${theme.type.body}px`,
            color: theme.colors.muted,
            align: 'center',
            wordWrap: { width: 390 },
          })
          .setOrigin(0.5),
      );
    }
    const exit = themedButton(this, 640, message === 'Replay complete' ? 390 : 420, 'Exit', {
      variant: 'primary',
      minWidth: 140,
      onTap: (p) => {
        if (!p.rightButtonReleased()) {
          shell.close();
          this.exitReplayViewer();
        }
      },
    });
    c.add(exit.container);
    fitDuelModal(this, shell, { width: 460, height: message === 'Replay complete' ? 170 : 220,
      rows: [{ y: message === 'Replay complete' ? 320 : 300, wrapWidth: 390 }, { y: 350, wrapWidth: 390 },
        { y: message === 'Replay complete' ? 390 : 420 }] });
    this.replayOutcome = c;
    this.replayOutcomeShell = shell;
  }

  private completeReplayPlayback(): void {
    if (this.showcase) this.finishShowcase('done');
    else this.finishReplayPlayback('Replay complete');
  }

  private failReplayPlayback(): void {
    if (this.showcase) this.finishShowcase('failed');
    else this.finishReplayPlayback('Replay unavailable');
  }

  /** A showcase holds its final board for the camera and tells the capture script. */
  private finishShowcase(state: 'done' | 'failed'): void {
    this.stopReplayPlayback();
    this.ended = true;
    window.__showcase = { state };
  }

  private stopReplayPlayback(): void {
    this.replayPlaying = false;
    this.replayTimer?.remove(false);
    this.replayTimer = null;
    this.replayGuard.close();
    this.replayPlayButton?.setLabel('Play');
  }

  private exitReplayViewer(): void {
    if (!this.replayMode) return;
    this.stopReplayPlayback();
    this.replayOutcomeShell?.close();
    this.replayOutcomeShell = null;
    this.replayOutcome?.destroy();
    this.replayOutcome = null;
    this.scene.start('Profile');
  }

  // ---------------------------------------------------------------------
  // Action submission + AI loop
  // ---------------------------------------------------------------------

  /** Your able attackers that Rage compels right now; empty without Rage. */
  private rageAttackers(): number[] {
    return compelledAttackers(this.duel.state, CARD_DB, HUMAN);
  }

  private isHumanTurnDecision(): boolean {
    const a = this.duel.awaiting;
    return 'player' in a && a.player === HUMAN;
  }

  /**
   * The payment that keeps the most of the player's other cards castable
   * (engine/manaKeep.ts), sent as the action's explicit plan. Undefined
   * leaves the action alone, which is the default auto-tap.
   */
  private keepingPlanFor(action: Action): number[] | undefined {
    const plan = keepingManaPlan(this.duel.instanceState, CARD_DB, HUMAN, action);
    if (!plan) return undefined;
    // The engine has the last word: a plan it would refuse is dropped.
    return validateAction(this.duel.instanceState, CARD_DB, HUMAN, { ...action, manaPlan: plan } as Action) === null
      ? plan : undefined;
  }

  private act(action: Action): void {
    if (this.versusBumperActive || this.replayMode || this.ended) return;
    if (this.animatingCombat) return; // swallow input while a combat sequence plays
    const keeping = this.keepingPlanFor(action);
    if (keeping) action = { ...action, manaPlan: keeping } as Action;
    let submitted = false;
    try {
      const playedCardId = this.actionCardId(action);
      const playedSource = this.actionOrigin(action);
      this.humanPlayOrigin = playedCardId && playedSource
        ? { cardId: playedCardId, source: playedSource }
        : null;
      const snapshot = this.duel.clone(); // pre-action state; kept for Undo iff still local
      // Tutorial: note which taught spell/beat this action is BEFORE it resolves
      // (a cast card leaves the hand on submit), so the guide can advance.
      if (this.tutorial && action.type === 'castSpell' && playedCardId) {
        const types = def(CARD_DB, playedCardId).types;
        if (types.includes('ritual')) this.tutRitualCast = true;
        if (types.includes('charm')) this.tutCharmCast = true;
      }
      const events = this.duel.submit(HUMAN, action);
      submitted = true;
      // Anonymous card tally (src/net/signals.ts), after the submit so a
      // rejected action never counts. Only real plays: `skim` discards the card
      // rather than playing it, and the tutorial's scripted line would bias the
      // corpus with a fixed deck no duel digest ever accompanies.
      if (playedCardId && action.type !== 'skim' && !this.tutorial && !this.a11yFixture) signals.cardsPlayed([playedCardId]);
      this.rememberRetellAction(action, events);
      if (this.replayDraft) recordReplayAction(this.replayDraft, HUMAN, action);
      this.saveDuel();
      if (this.tutorial && action.type === 'declareBlockers' && action.blocks.length > 0) {
        this.tutBlocked = true;
      }
      if (this.tutorial && action.type === 'declareAttackers' && action.attackers.length > 0) this.tutAttacked = true;
      // An action that showed you a card hidden before it (a draw, a look at
      // your deck, a card leaving a deck or the foe's hand) cannot be taken
      // back: Undo would replay the decision knowing that card.
      const awaiting = this.duel.awaiting;
      this.undoBlocked = undoBlockedReason({
        events,
        player: HUMAN,
        deckBefore: snapshot.state.players[HUMAN].deck.length,
        deckAfter: this.duel.state.players[HUMAN].deck.length,
        lookingAtHiddenCards: awaiting.kind === 'foresee' && awaiting.player === HUMAN,
      });
      this.undoSnapshot = this.undoBlocked ? null : snapshot;
      this.undoDetail = undoToastDetail(action.type, playedCardId ? def(CARD_DB, playedCardId).name : null);
      this.selectedAttackers.clear();
      this.blockAssignments = [];
      this.pendingBlocker = null;
      this.pendingCasts = null;
      this.pendingSacrifice = null;
      this.processEvents(events);
      this.afterEvents();
    } catch (err) {
      // The engine's message ("Illegal action … by P0: …") is a diagnostic:
      // it goes to the console, in dev and prod, never into History. A move
      // the rules refused (the engine validates before it mutates anything)
      // gets one plain line there instead. Any other failure is a fault, not
      // the player's move: a console error only, nothing in History.
      const raw = String((err as Error).message);
      if (!submitted && validateAction(this.duel.instanceState, CARD_DB, HUMAN, action) !== null) {
        console.warn(`[duel] move refused: ${raw}`);
        this.log(refusedMoveLine(this.duel.state, CARD_DB, HUMAN, action));
      } else {
        console.error(`[duel] ${submitted ? 'after an accepted move' : 'while submitting a move'}: ${raw}`, err);
      }
    }
  }

  /** New Wave-1 motion obeys the same save setting as combat sequencing. */
  private motionLevel(): 'full' | 'reduced' | 'off' {
    return Services.save.data.settings.animations;
  }

  /**
   * The fan view for an ENGINE hand index. handViews is pushed in DISPLAY
   * order (handDisplayOrder's readability sort), so indexing it with an
   * engine index silently grabs whichever card sits at that fan position -
   * the carry-cast bug that lifted the wrong card (owner finding 2026-08-18).
   */
  private handViewFor(handIndex: number): CardView | undefined {
    const displayIndex = handDisplayOrder(this.duel.state.players[HUMAN].hand, CARD_DB).indexOf(handIndex);
    return displayIndex < 0 ? undefined : this.handViews[displayIndex];
  }

  /** Capture the displayed fan card before syncHand destroys it; hover transforms count. */
  private handOrigin(handIndex: number): { x: number; y: number; scale: number; angle: number } | undefined {
    const view = this.handViewFor(handIndex);
    if (view?.active) return { x: view.x, y: view.y, scale: view.scaleX, angle: view.angle };
    return this.handPoses.get(handIndex);
  }

  private graveOrigin(player: PlayerId): { x: number; y: number; scale: number; angle: number } {
    return player === HUMAN
      ? { x: this.L.piles.x, y: this.L.piles.graveY, scale: 0.25, angle: 0 }
      : { x: this.L.oppPiles.x, y: this.L.oppPiles.graveY, scale: 0.25, angle: 0 };
  }

  private actionCardId(action: Action): string | undefined {
    const player = this.duel.state.players[HUMAN];
    if (action.type === 'playLand') {
      const entry = action.reserveIndex !== undefined
        ? player.landReserve?.[action.reserveIndex]
        : player.hand[action.handIndex];
      return entry === undefined ? undefined : cardIdOf(entry);
    }
    if (action.type === 'skim') {
      const entry = player.hand[action.handIndex];
      return entry === undefined ? undefined : cardIdOf(entry);
    }
    if (action.type === 'castSpell') {
      const entry = action.retell === true || action.whispers === true
        ? player.graveyard[action.graveIndex ?? action.handIndex]
        : player.hand[action.handIndex];
      return entry === undefined ? undefined : cardIdOf(entry);
    }
    if (action.type === 'castDarling') {
      const entry = player.darlingZone;
      return entry === undefined || entry === null ? undefined : cardIdOf(entry);
    }
    return undefined;
  }

  private actionOrigin(action: Action): { x: number; y: number; scale: number; angle: number } | undefined {
    if (action.type === 'playLand') {
      if (action.reserveIndex !== undefined) return this.reservePositions.get(`${HUMAN}:${action.reserveIndex}`);
      return this.handOrigin(action.handIndex);
    }
    if (action.type === 'skim') return this.handOrigin(action.handIndex);
    if (action.type === 'castSpell') {
      return action.retell === true || action.whispers === true
        ? this.graveOrigin(HUMAN)
        : this.handOrigin(action.handIndex);
    }
    if (action.type === 'castDarling') return this.darlingZonePositions.get(HUMAN);
    if (isLinkAction(action) || action.type === 'activate') {
      const view = this.views.get(action.iid);
      if (view) return { x: view.x, y: view.y, scale: view.scaleX, angle: view.angle };
      const target = this.boardTargets.get(action.iid);
      return target ? { ...target, angle: 0 } : undefined;
    }
    return undefined;
  }

  private pendingActionTarget(action: PendingTargetAction): TargetRef | undefined {
    return isLinkAction(action)
      ? { kind: 'permanent', iid: action.hostIid }
      : targetSelectionStep([action], this.targetPicks, this.targetPicksUnordered).targets[0];
  }

  private isHumanChooseTarget(): boolean {
    const a = this.duel.awaiting;
    return a.kind === 'chooseTarget' && a.player === HUMAN;
  }

  private isMandatoryChoice(): boolean {
    const a = this.duel.awaiting;
    return this.isHumanChooseTarget() || (a.kind === 'discardToHandSize' && a.player === HUMAN);
  }

  /** All currently clickable target refs, whether cast-time or trigger-time. */
  private targetRefsForInput(): TargetRef[] {
    const awaiting = this.duel.awaiting;
    if (this.pendingSacrifice) return sacrificeCandidates(this.duel.instanceState, CARD_DB, HUMAN)
      .map((iid) => ({ kind: 'permanent', iid }));
    if (this.pendingCasts && !isLinkAction(this.pendingCasts[0])) {
      const step = this.pendingTargetStep();
      // A phone's one-target pick waits for Cast, so every target stays tappable to change it (T-06).
      if (this.phoneRepick(step)) return this.phoneSlotTargets();
      return this.targetPicksUnordered ? [...step.targets, ...this.targetPicks] : step.targets;
    }
    const refs = (this.pendingCasts ?? [])
      .map((action) => this.pendingActionTarget(action))
      .filter((target): target is TargetRef => target !== undefined);
    if (awaiting.kind === 'chooseTarget' && awaiting.player === HUMAN) refs.push(...awaiting.targets);
    return refs;
  }

  private targetRefEquals(a: TargetRef, b: TargetRef): boolean {
    if (a.kind !== b.kind) return false;
    if (a.kind === 'permanent' && b.kind === 'permanent') return a.iid === b.iid;
    if (a.kind === 'player' && b.kind === 'player') return a.player === b.player;
    if (a.kind === 'stackItem' && b.kind === 'stackItem') return a.sid === b.sid;
    return a.kind === 'grave' && b.kind === 'grave' && sameGraveCard(a, b);
  }

  /** A graveyard target's card, found by its identity when the ref carries one. */
  private graveTargetCardId(ref: Extract<TargetRef, { kind: 'grave' }>): string | undefined {
    const card = graveRefCard(this.duel.instanceState, ref);
    return card === undefined ? undefined : cardIdOf(card);
  }

  private targetChoiceOrigin(): { x: number; y: number; scale: number; angle: number } | undefined {
    const awaiting = this.duel.awaiting;
    if (awaiting.kind !== 'chooseTarget' || awaiting.player !== HUMAN) return undefined;
    const source = this.views.get(awaiting.sourceIid);
    if (source?.active) {
      return { x: source.x, y: source.y, scale: source.scaleX, angle: source.angle };
    }
    const target = this.boardTargets.get(awaiting.sourceIid);
    return target ? { ...target, angle: 0 } : undefined;
  }

  private syncTargetPrompt(): void {
    if (this.targetPrompt?.active) this.targetPrompt.destroy();
    this.targetPrompt = null;
    this.dutyFinishButton = null;
    this.stripUndo = null;
    this.targetLine = null;
    if (this.pendingSacrifice || edictSacrificeSelection(this.duel.instanceState, CARD_DB, HUMAN, this.edictPicks)) {
      this.syncSacrificePrompt();
      return;
    }
    // The phone asks in its command column (syncPhoneHand); the board keeps its rings.
    if (this.phone) return;
    const duty = this.pendingCasts?.[0];
    const mark = this.markedTargetLine();
    if (isLinkAction(duty)) {
      const source = this.duel.state.battlefield.find((perm) => perm.iid === duty.iid);
      this.targetLine = mark ?? (source ? targetPromptTitle(def(CARD_DB, source.cardId).name) : null);
      return;
    }
    if (duty) {
      const cardId = duty.type === 'activate'
        ? this.duel.state.battlefield.find((perm) => perm.iid === duty.iid)?.cardId
        : this.actionCardId(duty);
      if (!cardId) return;
      const step = this.pendingTargetStep();
      const card = def(CARD_DB, cardId);
      // A Hunt asks for its hunter, then its prey (1.9 A2.a); anything else keeps its title.
      const huntPrompt = this.stepPrompt(card, duty, step.selected.length);
      // A spell with one target goes on the pick itself: nothing to count, confirm or undo.
      const oneTarget = this.pickIsTheCast();
      this.targetLine = mark ?? this.targetTitle(card, huntPrompt);
      const prompt = this.add.container(0, 0).setDepth(theme.depth.toast);
      if (!this.targetPicksUnordered && step.count > 1 && this.targetPicks.length > 0) {
        this.stripUndo = themedButton(this, 0, this.L.gap.cy, 'Undo target', {
          size: 'sm', minWidth: 120,
          onTap: pointer => { if (!pointer.rightButtonReleased()) this.undoTargetSelection(); },
        });
        prompt.add(this.stripUndo.container);
      }
      const stripLeft = this.layoutStrip();
      // An ordered grave pick stays readable while the next slot is chosen
      // on the board. This readout never adds a legal target or input handler.
      this.targetPicks.forEach((ref, index) => {
        if (ref.kind !== 'grave' || this.targetPicks.slice(0, index).some(pick => this.targetRefEquals(pick, ref))) return;
        const pickedCard = this.graveTargetCardId(ref);
        if (!pickedCard) return;
        const x = stripLeft - 38 - index * 64;
        const picked = new CardView(this, x, this.L.gap.cy).setScale(0.18);
        picked.setCard(def(CARD_DB, pickedCard), { fx: 'none' });
        const indices = this.pickIndices(ref, this.targetPicks);
        picked.setData('a11yPickBadge', pickBadgeLabel(indices));
        prompt.add(picked);
        this.addPickBadge(prompt, x, this.L.gap.cy, indices);
      });
      if (!oneTarget) {
        this.dutyFinishButton = themedButton(this, this.L.cluster.x, this.L.cluster.endTurnY,
          duty.type === 'activate' ? this.dutyLabelOf(duty) : 'Confirm targets', {
            variant: 'primary', ...CLUSTER_BUTTON, enabled: step.complete !== null,
            onTap: (pointer) => { if (!pointer.rightButtonReleased()) this.confirmPendingTargets(); },
          });
        this.dutyFinishButton.container.setX(clusterControlX(this.dutyFinishButton.getMeasuredBounds().hit.width));
        prompt.add(this.dutyFinishButton.container);
      }
      this.targetPrompt = prompt;
      return;
    }
    const deferred = deferredTargetPrompt(this.duel.instanceState, CARD_DB, HUMAN);
    if (!deferred) return;
    const card = def(CARD_DB, deferred.sourceCardId);
    const layout = TARGET_PROMPT_LAYOUT;
    const prompt = this.add.container(0, 0).setDepth(theme.depth.toast);
    const sourceCard = new CardView(this, layout.cardX, layout.cardY);
    sourceCard.setCard(card, { fx: 'none' }).setScale(layout.cardScale);
    prompt.add(sourceCard);
    prompt.add(
      this.add
        .text(layout.titleX, layout.titleY, deferred.title, {
          fontFamily: theme.fonts.display,
          fontSize: `${theme.type.label}px`,
          fontStyle: theme.weight.w700,
          color: theme.colors.gold,
          wordWrap: { width: layout.textWidth },
          resolution: 2,
        })
        .setOrigin(0, 0.5),
    );
    prompt.add(
      this.add
        .text(layout.textX, layout.textY, mark ? `${deferred.text}\n${mark}` : deferred.text, {
          fontFamily: theme.fonts.ui,
          fontSize: `${theme.type.caption}px`,
          color: theme.colors.body,
          wordWrap: { width: layout.textWidth },
          lineSpacing: 3,
          resolution: 2,
        })
        .setOrigin(0, 0),
    );
    this.targetPrompt = prompt;
  }

  /** Whether the pending spell or Duty takes exactly one target, so the pick itself casts it. */
  private pickIsTheCast(): boolean {
    return this.pendingTargetStep().count === 1 && !this.targetPicksUnordered;
  }

  /** What the pending spell asks for, with a count only while there is more than one pick to make. */
  private targetTitle(card: CardDef, huntPrompt: string | null): string {
    const title = targetPromptTitle(card.name);
    if (!this.pickIsTheCast()) return targetStepTitle(card.name, huntPrompt, title, this.pendingTargetStep().countText);
    return huntPrompt === null ? title : `${card.name}: ${huntPrompt}`;
  }

  /** What the strip between the boards says right now, or null for nothing. */
  private stripLine(): string | null {
    if (this.phone || this.replayMode || this.ended || this.animatingCombat) return null;
    if (this.carryHint === 'showing') return CARRY_HINT;
    if (this.targetLine) return this.targetLine;
    if (this.targetPrompt?.active) return null; // an arrival or sacrifice prompt shows its card there
    const a = this.duel.awaiting;
    const combat = this.duel.state.combat;
    if (a.kind === 'declareBlockers' && a.player === HUMAN && combat) {
      if (this.tutorial) return null; // the lesson says it
      if (this.pendingBlocker !== null) return blockPrompt(pressVerb(this.touch), true);
      const free = blockOptions(this.duel.state, CARD_DB, HUMAN, combat)
        .some((option) => !this.blockAssignments.some((block) => block.blocker === option.blocker));
      return free ? blockPrompt(pressVerb(this.touch), false) : null;
    }
    return this.phoneWindowCaption();
  }

  /** Draw the eye to the prompt when a click did not follow it. */
  private pulsePrompt(): void {
    const t = this.promptText;
    if (!t.visible || this.motionLevel() === 'off') return;
    this.tweens.killTweensOf(t);
    t.setScale(1);
    this.tweens.add({
      targets: t, scale: 1.12, duration: 150, yoyo: true, ease: 'Quad.easeOut',
      onComplete: () => { if (t.active) t.setScale(1); },
    });
  }

  /**
   * One row of plates between the boards: a passing notice or the prompt, then
   * the block forecast and Undo target. Centred on the board, and moved right
   * of the stack readout or an arrival prompt while one covers the strip.
   * Returns the row's left edge.
   */
  private layoutStrip(): number {
    const cx = this.fx.centerX;
    if (this.phone) return cx;
    const line = this.stripLine();
    const notice = this.skipText.alpha > 0 && this.skipText.text !== '';
    this.promptText.setWordWrapWidth(null).setText(line ?? '').setVisible(line !== null && !notice)
      // The lifted card must not cover the line that says how to put it down.
      .setDepth(this.carryHint === 'showing' ? theme.depth.floats + 3 : theme.depth.hud);
    const lead = notice ? this.skipText : line !== null ? this.promptText : null;
    // Your blockers carry their chip across the tile's top edge, 5px below the strip's middle: end there.
    const y = this.duel.awaiting.kind === 'declareBlockers' ? this.L.gap.cy + 5 - (lead?.height ?? 24) / 2 : this.L.gap.cy - 2;
    const forecast = this.combatPreviewText.visible ? this.combatPreviewText : null;
    const undo = this.stripUndo?.container ?? null;
    const undoW = this.stripUndo?.getMeasuredBounds().hit.width ?? 0;
    const gap = theme.space(2);
    const zone = this.L.myZone;
    const stack = this.stackDisplay.bounds();
    const stackCovers = stack !== null && stack.y < y + 16 && stack.y + stack.height > y - 16;
    const cardPrompt = !this.targetLine && this.targetPrompt?.active === true;
    const left = Math.max(zone.x0 + gap, stackCovers ? stack.x + stack.width + gap : 0,
      cardPrompt ? TARGET_PROMPT_LAYOUT.textX + TARGET_PROMPT_LAYOUT.textWidth + gap : 0);
    const right = zone.x1 - gap;
    const rest = (forecast ? forecast.width + gap : 0) + (undo ? undoW + gap : 0);
    if (lead === this.promptText && lead.width > right - left - rest) lead.setWordWrapWidth(right - left - rest);
    const width = (lead ? lead.width : -gap) + rest;
    const start = Phaser.Math.Clamp(cx - width / 2, left, Math.max(left, right - width));
    let x = start;
    for (const [part, w] of [[lead, lead?.width ?? 0], [forecast, forecast?.width ?? 0], [undo, undoW]] as const) {
      if (!part) continue;
      part.setPosition(x + w / 2, y);
      x += w + gap;
    }
    return start;
  }

  private rememberRetellAction(action: Action, events: readonly GameEvent[]): void {
    if (action.type !== 'castSpell' || (action.retell !== true && action.whispers !== true)) return;
    for (const event of events) {
      if (event.e !== 'spellCast') continue;
      if (action.whispers) this.whispersSpellIds.add(event.sid);
      else {
        this.retellSpellIds.add(event.sid);
        this.retellCardsInFlight.add(event.cardId);
      }
    }
  }

  /** The existing board target prompt also hosts the purely visual sacrifice choice. */
  private syncSacrificePrompt(): void {
    // The phone asks in its command column (phoneSacrificePrompt); the board keeps its rings.
    if (this.phone) return;
    const pick = this.pendingSacrifice;
    const edict = edictSacrificeSelection(this.duel.instanceState, CARD_DB, HUMAN, this.edictPicks);
    if (!pick && !edict) return;
    const cardId = edict?.sourceCardId ?? (pick && this.actionCardId(pick.casts[0]));
    if (!cardId) return;
    const card = def(CARD_DB, cardId);
    const selection = pick ? sacrificeSelection(this.duel.instanceState, CARD_DB, HUMAN, pick.casts, pick.selected) : null;
    const layout = TARGET_PROMPT_LAYOUT;
    const prompt = this.add.container(0, 0).setDepth(theme.depth.toast);
    const source = new CardView(this, layout.cardX, layout.cardY).setScale(layout.cardScale);
    source.setCard(card, { fx: 'none' });
    prompt.add(source);
    const riteCount = card.rite?.n;
    prompt.add(this.add.text(layout.titleX, layout.titleY,
      edict?.prompt ?? (riteCount !== undefined
        ? `Rite: choose ${riteCount} ${riteCount === 1 ? 'creature' : 'creatures'}`
        : 'Tithe: choose creatures'), {
        fontFamily: theme.fonts.display, fontSize: `${theme.type.label}px`, color: theme.colors.gold,
        wordWrap: { width: layout.textWidth }, resolution: 2,
      }).setOrigin(0, 0.5));
    const removeHint = `${this.touch ? 'Tap' : 'Click'} again to remove.`;
    prompt.add(this.add.text(layout.textX, layout.textY,
      edict ? `${this.edictPicks.length} of ${edict.count} selected\n${removeHint}` :
        `${pick!.selected.length}${card.rite ? `/${card.rite.n}` : ''} selected${card.tithe ? ` · ${selection!.defense} Defense` : ''}\n${removeHint}`, {
        fontFamily: theme.fonts.ui, fontSize: `${theme.type.caption}px`, color: theme.colors.body,
        wordWrap: { width: layout.textWidth }, lineSpacing: 3, resolution: 2,
      }));
    if (selection?.cost) {
      renderManaText(this, prompt, layout.textX, layout.textY + 48, `Cast for ${manaCostText(selection.cost)}`, {
        fontFamily: theme.fonts.ui, fontSize: `${theme.type.label}px`, color: theme.colors.gold, resolution: 2,
      });
    }
    this.dutyFinishButton = themedButton(this, this.L.cluster.x, this.L.cluster.endTurnY, edict ? 'Confirm sacrifice' : 'Confirm cast', {
      variant: 'primary', ...CLUSTER_BUTTON, enabled: edict ? edict.action !== null : selection!.actions.length > 0,
      onTap: (pointer) => {
        if (!pointer.rightButtonReleased()) this.confirmSacrificeSelection();
      },
    });
    this.dutyFinishButton.container.setX(clusterControlX(this.dutyFinishButton.getMeasuredBounds().hit.width));
    prompt.add(this.dutyFinishButton.container);
    this.targetPrompt = prompt;
  }

  private confirmSacrificeSelection(): void {
    if (this.ended || this.animatingCombat) return;
    const edict = edictSacrificeSelection(this.duel.instanceState, CARD_DB, HUMAN, this.edictPicks);
    if (edict) {
      if (edict.action) {
        this.closeGravePicker(false);
        this.act(edict.action);
      }
      return;
    }
    const current = this.pendingSacrifice;
    if (!current || this.ended || this.animatingCombat) return;
    const ready = sacrificeSelection(this.duel.instanceState, CARD_DB, HUMAN, current.casts, current.selected).actions;
    if (ready.length === 0) return;
    this.pendingSacrifice = null;
    this.pendingCasts = null;
    this.sync();
    this.continueCast(ready, true);
  }

  /** Restore the pre-action snapshot and reset scene-side selection state. */
  private undoLastAction(): void {
    if (!this.undoSnapshot || this.ended || this.animatingCombat || this.isMandatoryChoice()) return;
    this.duel = this.undoSnapshot;
    this.undoSnapshot = null;
    this.whispersSpellIds = new Set(this.duel.state.stack.filter((item) => item.whispered).map((item) => item.sid));
    // The undone submit must leave the replay too — the tail is that action
    // by contract (undo dies the moment priority reaches the AI).
    if (this.replayDraft) undoReplayAction(this.replayDraft, HUMAN);
    this.saveDuel();
    // Mirror the scene-side state act() clears, so no stale selection survives.
    this.selectedAttackers.clear();
    this.blockAssignments = [];
    this.pendingBlocker = null;
    this.pendingCasts = null;
    this.pendingSacrifice = null;
    this.sync();
  }

  /**
   * Undo is offered only while the snapshot is valid and it is your decision.
   * When your last action revealed a card, the button keeps its place, dimmed
   * like any disabled control, so its absence never reads as a glitch.
   */
  private syncUndoButton(): void {
    // The phone Duel takes Undo as a toast (M20, PR 2); its button stays hidden.
    const decision = !this.phone && !this.ended && !this.animatingCombat && !this.isMandatoryChoice() && this.isHumanTurnDecision();
    this.undoBtn
      .setVisible(decision && (this.undoSnapshot !== null || this.undoBlocked !== null))
      .setAlpha(this.undoBlocked ? theme.alpha.subtle : 1);
  }

  /** Live combat ledger while you assign blocks (you are defending). */
  private syncCombatPreview(): void {
    const st = this.duel.state;
    const a = this.duel.awaiting;
    if (a.kind !== 'declareBlockers' || !('player' in a) || a.player !== HUMAN || !st.combat) {
      this.combatPreviewText.setVisible(false);
      this.forecastWasLethal = false;
      this.syncDuelMusicMood(false);
      return;
    }
    const preview = previewCombat(st, CARD_DB, this.blockAssignments);
    const dmg = -preview.lifeDelta[HUMAN];
    const lethal = preview.defenderLethal;
    this.combatPreviewText
      .setText(combatForecastCopy({
        attackers: st.combat.attackers.filter((iid) => st.battlefield.some((perm) => perm.iid === iid)).length,
        damage: dmg,
        lifeBefore: st.players[HUMAN].life,
        lifeAfter: st.players[HUMAN].life - dmg,
        lethal,
      }))
      .setColor(lethal ? theme.colors.dangerArmed : theme.colors.body)
      // The phone puts the forecast in the command column (T-08).
      .setVisible(!this.phone);
    if (lethal && !this.forecastWasLethal && this.motionLevel() !== 'off') {
      this.tweens.killTweensOf(this.combatPreviewText);
      this.combatPreviewText.setScale(1);
      this.tweens.add({
        targets: this.combatPreviewText,
        scaleX: 1.1,
        scaleY: 1.1,
        duration: 150,
        yoyo: true,
        ease: 'Quad.easeOut',
        onComplete: () => {
          if (this.combatPreviewText.active) this.combatPreviewText.setScale(1);
        },
      });
    }
    this.forecastWasLethal = lethal;
    this.syncDuelMusicMood(lethal);
  }

  /**
   * The existing declarative board sync is the music trigger seam: no polling
   * loop, and no engine state change. The forecast's lethal result overrides
   * the life mood only while declareBlockers exposes it.
   */
  private syncDuelMusicMood(lethalVisible: boolean): void {
    if (this.ended) return;
    const st = this.duel.state;
    const selection = selectDuelMood({
      humanLife: st.players[HUMAN].life,
      opponentLife: st.players[AI].life,
      startingLife: this.duel.startingLife,
      tensionActive: this.duelTensionActive,
      lethalVisible,
    });
    this.duelTensionActive = selection.tensionActive;
    Music.setMood(selection.mood);
  }

  private pulseLife(text: Phaser.GameObjects.Text, delta: number, baseColor: string): void {
    if (delta === 0 || this.motionLevel() === 'off') return;
    this.tweens.killTweensOf(text);
    text.setScale(1).setColor(delta > 0 ? theme.colors.success : theme.colors.danger);
    this.tweens.add({
      targets: text,
      scaleX: 1.25,
      scaleY: 1.25,
      duration: 110,
      yoyo: true,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (text.active) text.setScale(1).setColor(baseColor);
      },
    });
  }

  private syncTurnPill(turn: number, yours: boolean): void {
    const label = this.hud.turnPill.label;
    const fill = this.hud.turnPill.fill;
    label.setText(turn === 0 ? '' : `${yours ? 'Your' : 'Their'} turn \u00b7 ${turn}`);
    label.setColor(yours ? theme.colors.gold : theme.colors.body);
    const w = Math.max(52, label.width + 16);
    fill.clear();
    fill.fillStyle(theme.graphics.rowFillActive, 1);
    fill.fillRoundedRect(this.L.turnPill.x - w / 2, this.L.turnPill.y - 14, w, 28, theme.radius.control);
    fill.lineStyle(1, colorInt(yours ? theme.colors.gold : theme.colors.muted), 0.9);
    fill.strokeRoundedRect(this.L.turnPill.x - w / 2, this.L.turnPill.y - 14, w, 28, theme.radius.control);
  }

  private syncPhaseTrack(row: PhaseTrackRow | null, yours: boolean): void {
    for (const entry of this.hud.phaseRows) {
      const active = entry.label.text === row;
      entry.fill.clear();
      if (active) {
        entry.fill.fillStyle(theme.graphics.rowFillActive, 1);
        entry.fill.fillRoundedRect(this.L.phaseTrack.x - 54, entry.label.y - 12, 108, 24, theme.radius.control);
        entry.fill.lineStyle(1, colorInt(yours ? theme.colors.gold : theme.colors.muted), 0.9);
        entry.fill.strokeRoundedRect(this.L.phaseTrack.x - 54, entry.label.y - 12, 108, 24, theme.radius.control);
      }
      entry.label.setColor(active ? theme.colors.gold : theme.colors.muted);
    }
    const changed = this.previousPhaseRow !== null && this.previousPhaseRow !== row;
    this.previousPhaseRow = row;
    if (!changed || !row || this.motionLevel() === 'off') return;
    const active = this.hud.phaseRows.find((entry) => entry.label.text === row)?.label;
    if (!active) return;
    this.tweens.killTweensOf(active);
    active.setX(this.L.phaseTrack.x + 8).setAlpha(0);
    this.tweens.add({
      targets: active,
      x: this.L.phaseTrack.x,
      alpha: 1,
      duration: 120,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (active.active) active.setX(this.L.phaseTrack.x).setAlpha(1);
      },
    });
  }

  /**
   * Run the post-batch board sync + follow-ups — UNLESS a combat sequence is
   * animating, in which case the sequence's finish runs them (finishStep) once
   * every attacker has struck. This is the single seam that lets sequenced
   * combat defer the board update without the act loop knowing the details.
   */
  private afterEvents(): void {
    if (this.animatingCombat) return;
    this.finishStep();
  }

  /** Board sync + AI/auto-skip/end-turn; `ended` narrates a combat-deferred game end. */
  private finishStep(ended?: GameEvent): void {
    this.sync();
    this.flushHuntFx();
    this.flushPlayReveals();
    if (ended) this.narrateEvent(ended);
    this.saveDuel();
    if (this.replayMode) {
      this.scheduleReplayAction();
      return;
    }
    this.maybeRunAI();
    this.maybeAutoSkip();
    this.endTurnTick();
  }

  /** In targeting mode: try to complete the pending cast with this target. */
  private tryTarget(ref: import('../engine/types').TargetRef): void {
    if (!this.targetRefsForInput().some(candidate => this.targetRefEquals(candidate, ref))) return;
    // Both keyboard and pointer leave the old modal before advancing to the next slot.
    this.closeGravePicker(false);
    // The mark ends with the pick it made, unless the same press could take that pick back.
    const toggles = this.pendingSacrifice !== null || this.targetPicksUnordered || this.isHumanChooseTarget();
    if (!toggles || !this.keyboardTarget || !this.targetRefEquals(this.keyboardTarget, ref)) this.keyboardTarget = null;
    if (this.pendingSacrifice) {
      if (ref.kind !== 'permanent') return;
      const { casts, selected } = this.pendingSacrifice;
      const cardId = this.actionCardId(casts[0]);
      if (!cardId) return;
      this.pendingSacrifice.selected = toggleSacrifice(selected, ref.iid,
        sacrificeCandidates(this.duel.instanceState, CARD_DB, HUMAN), def(CARD_DB, cardId).rite?.n);
      this.sync();
      return;
    }
    const awaiting = this.duel.awaiting;
    if (awaiting.kind === 'chooseTarget' && awaiting.player === HUMAN) {
      const edict = edictSacrificeSelection(this.duel.instanceState, CARD_DB, HUMAN, this.edictPicks);
      if (edict && ref.kind === 'permanent') {
        this.edictPicks = toggleSacrifice(this.edictPicks, ref.iid, edict.candidates, edict.count);
        this.sync();
      } else if (!edict) this.confirmTriggerTarget(ref);
      return;
    }
    if (!this.pendingCasts) return;
    if (!isLinkAction(this.pendingCasts[0])) {
      const actions = this.pendingCasts.filter((a): a is TargetSelectionAction => !isLinkAction(a));
      if (this.phoneRepick(this.pendingTargetStep())) {
        // The picked target again clears it; another takes its place.
        this.targetPicks = this.targetRefEquals(this.targetPicks[0], ref) ? [] : [ref];
        this.sync();
        return;
      }
      this.targetPicks = toggleTargetSelection(actions, this.targetPicks, ref, this.targetPicksUnordered);
      const next = this.pendingTargetStep();
      // On a phone a target tap selects and Cast confirms (T-06, M17).
      if (next.complete && ((!this.phone && next.count === 1 && !this.targetPicksUnordered) ||
        (actions[0].type === 'activate' && !this.targetsExact && next.targets.length === 0))) this.confirmPendingTargets();
      else {
        this.sync();
        if (this.targetsNeedPicker()) this.showGravePicker(actions);
      }
      return;
    }
    const matches = this.pendingCasts.filter((c): c is PendingCastAction | LinkAction => {
      if (c.type === 'activate') return false;
      const t = this.pendingActionTarget(c);
      return t !== undefined && this.targetRefEquals(t, ref);
    });
    if (matches.length === 0) return;
    if (this.phone && isLinkAction(matches[0])) {
      // W-HauntHost: a tap picks the new host and the foot links; the picked one again clears it.
      this.targetPicks = this.targetPicks[0] && this.targetRefEquals(this.targetPicks[0], ref) ? [] : [ref];
      this.sync();
      return;
    }
    // For X spells pick the biggest X the mana allows.
    const best = isLinkAction(matches[0])
      ? matches[0]
      : matches.reduce((a, b) => {
        const ax = isLinkAction(a) ? 0 : a.x ?? 0;
        const bx = isLinkAction(b) ? 0 : b.x ?? 0;
        return ax >= bx ? a : b;
      });
    this.act(best);
  }

  private maybeRunAI(delay = 400): void {
    if (this.a11yFixture) return;
    if (this.replayMode || this.ended) return;
    if (this.animatingCombat) return; // wait out a combat sequence; finishStep resumes us
    const a = this.duel.awaiting;
    if (!('player' in a) || a.player !== AI) return;
    // The opening modal owns the reveal/result cadence, then submits the AI's
    // choice. Normal AI pacing resumes at the first mulligan decision.
    if (a.kind === 'choosePlayDraw') return;
    this.undoSnapshot = null; // priority has left you — the local Undo is no longer valid
    this.undoBlocked = null;
    if (this.aiTimer) return;
    this.aiTimer = this.time.delayedCall(delay, () => {
      this.aiTimer = null;
      if (this.ended || this.animatingCombat) return;
      // The Mandate's seal lands before the AI acts again (owner, 2.0.1), so
      // a claim isn't lost under the next spell, and the last card it played
      // leaves the screen first. Check again shortly.
      if (this.mandateSeal?.flying || this.shownCard) {
        this.maybeRunAI(100);
        return;
      }
      const aw = this.duel.awaiting;
      if (!('player' in aw) || aw.player !== AI) return;
      const action = this.ai.chooseAction(this.duel.viewFor(AI), this.duel.legalActions(AI));
      const events = this.duel.submit(AI, action);
      if (this.replayDraft) recordReplayAction(this.replayDraft, AI, action);
      this.saveDuel();
      this.rememberRetellAction(action, events);
      this.processEvents(events);
      // Deferred through afterEvents so the AI's combat damage animates before
      // its next decision (its declareAttackers still drives your blockers).
      this.afterEvents();
    });
  }

  /**
   * Auto-skip a decision that offers the human no real choice (engine
   * forcedAction): an action phase with nothing playable, declare-attackers with
   * no able attacker, declare-blockers with no legal blocker. Runs at every
   * point maybeRunAI does. Chains (skip main1 → skip combat → skip main2)
   * pace themselves one hop per delayedCall so the player can read the phases
   * ticking by; each hop re-reads the awaiting decision fresh and terminates
   * at the next real decision naturally.
   */
  private maybeAutoSkip(): void {
    if (this.a11yFixture) return;
    if (this.replayMode || this.tutorial) return; // the coach-mark guide drives pacing explicitly
    if (this.empowerChooser || this.gravePicker) return;
    if (this.endingTurn) return; // end-turn mode drives its own hops (endTurnTick)
    if (!Services.save.data.settings.autoSkip) return; // settings toggle (SettingsScene)
    if (this.ended) return;
    if (this.animatingCombat) return; // hold until the combat sequence finishes
    if (this.autoSkipTimer) return; // a hop is already scheduled
    if (this.shownCard) return; // resumes when the card leaves
    if (this.overlay || this.inspect || this.pendingCasts || this.carry || this.landFan || this.pauseOverlay || this.zoneModal) return;
    const a = this.duel.awaiting;
    if (!('player' in a) || a.player !== HUMAN) return;
    if (a.kind === 'foresee') return; // mandatory revealed-card pick; never auto-skip
    if (!forcedAction(this.duel.instanceState, CARD_DB, HUMAN)) return;
    this.autoSkipTimer = this.time.delayedCall(300, () => {
      this.autoSkipTimer = null;
      if (this.ended || this.shownCard) return;
      if (this.empowerChooser || this.gravePicker) return;
      if (this.overlay || this.inspect || this.pendingCasts || this.carry || this.landFan || this.pauseOverlay || this.zoneModal) return;
      const awaiting = this.duel.awaiting;
      if (!('player' in awaiting) || awaiting.player !== HUMAN) return;
      if (awaiting.kind === 'foresee') return; // re-check after the delay
      // Re-evaluate fresh — the state may have moved while we waited (e.g.
      // the player clicked the smart button during the delay).
      const forced = forcedAction(this.duel.instanceState, CARD_DB, HUMAN);
      if (!forced) return;
      this.showSkipNotice(this.skipMessage(forced));
      // Mark the transition so a near-simultaneous smart-button click (already in
      // flight for the pre-hop decision) is swallowed rather than applied to
      // the decision this skip is about to advance into.
      this.lastAutoSkipAt = this.time.now;
      this.clearNoBlockArm();
      this.act(forced); // act() re-runs maybeAutoSkip: chains continue hop by hop
    });
  }

  private skipMessage(forced: Action): string {
    switch (forced.type) {
      case 'passStep':
        return phaseSkippedNotice(this.duel.state.step === 'main1' ? 'main1' : 'main2');
      case 'declareAttackers':
        return forcedAttackNotice(forced.attackers.length);
      case 'declareBlockers':
        return 'No blockers available';
      default:
        return 'Phase skipped';
    }
  }

  /** Transient auto-skip toast in the zone-plate gap + a mirrored log line. */
  private showSkipNotice(msg: string): void {
    this.log(msg);
    this.showTransientNotice(msg);
  }

  /** Board feedback that fades without adding an entry to match history. */
  private showTransientNotice(msg: string): void {
    const t = this.skipText;
    if (!t.active) return; // scene teardown raced the timer
    this.tweens.killTweensOf(t);
    t.setText(msg).setAlpha(1);
    this.layoutStrip();
    this.tweens.add({
      targets: t, alpha: 0, delay: readingHoldDelay(1000, this.tweens.timeScale), duration: 400, ease: 'Cubic.easeIn',
      onComplete: () => { if (t.active) this.layoutStrip(); },
    });
  }

  // ---------------------------------------------------------------------
  // End-turn fast-forward (feature 2, "⏭ End turn")
  // ---------------------------------------------------------------------

  /** Enter end-turn mode: fast-forward the rest of your turn (see endTurnTick). */
  private startEndTurn(): void {
    if (this.ended || !this.isHumanTurnDecision() || this.isHumanChooseTarget()) return;
    if (this.empowerChooser || this.gravePicker) return;
    if (this.pendingCasts || this.carry || this.landFan || this.overlay || this.inspect || this.pauseOverlay || this.zoneModal) return;
    // End turn skips the rest of the turn outright, so the guard applies from
    // either action phase. This button has no label of its own to re-colour, so
    // the notice toast carries the warning instead.
    if (shouldArmLandDrop(this.landDropGuardInput(true))) {
      this.armLandDrop();
      this.showSkipNotice(LAND_DROP_NOTICE);
      this.syncButton();
      return;
    }
    this.clearLandDropArm();
    this.endingTurn = true;
    this.log('Ending turn…');
    this.endTurnTick();
  }

  /**
   * Drive the end-turn mode one hop at a time. Auto-passes every trivial human
   * decision on your turn, but PAUSES (leaving the mode ARMED) at a
   * declare-attackers where you still have eligible attackers — your chosen
   * "stop if I can attack" behavior — and at any mandatory pick. It resumes
   * automatically because it runs at every point maybeAutoSkip does (act,
   * maybeRunAI, closeInspect). Clears the mode when the turn flips to the AI,
   * the game ends, or there is genuinely no pass action left.
   */
  private endTurnTick(): void {
    if (!this.endingTurn) return;
    if (this.empowerChooser || this.gravePicker) return;
    if (this.ended) {
      this.endingTurn = false;
      return;
    }
    if (this.animatingCombat) return; // paused during a combat sequence; finishStep resumes
    if (this.endTurnTimer || this.shownCard) return; // a hop is already scheduled, or waits for the card to leave
    // Turn handed to the opponent — end-turn is complete.
    if (this.duel.state.activePlayer !== HUMAN) {
      this.endingTurn = false;
      return;
    }
    // Overlays / targeting / an opponent sub-decision: wait, stay armed, resume.
    if (this.overlay || this.inspect || this.pendingCasts || this.carry || this.landFan || this.pauseOverlay || this.zoneModal || this.isHumanChooseTarget()) return;
    if (!this.isHumanTurnDecision()) return;
    if (!this.endTurnPassAction()) return; // pause at a decision needing real input
    this.endTurnTimer = this.time.delayedCall(180, () => {
      this.endTurnTimer = null;
      if (this.empowerChooser || this.gravePicker || this.shownCard) return;
      if (!this.endingTurn || this.ended) {
        this.endingTurn = false;
        return;
      }
      // Re-check fresh — the player may have opened an overlay during the wait.
      if (this.overlay || this.inspect || this.pendingCasts || this.carry || this.landFan || this.pauseOverlay || this.zoneModal || this.isHumanChooseTarget()) return;
      if (!this.isHumanTurnDecision()) return;
      const action = this.endTurnPassAction();
      if (!action) return;
      this.act(action); // act() re-runs endTurnTick: the chain continues hop by hop
    });
  }

  /**
   * The pass action for the current human decision while ending the turn, or
   * null to STOP-AND-WAIT (a declare-attackers you could act on, or a mandatory
   * pick like foresee/discard/bottom/mulligan). Blockers never arise on your own turn.
   */
  private endTurnPassAction(): Action | null {
    const a = this.duel.awaiting;
    if (!('player' in a) || a.player !== HUMAN) return null;
    switch (a.kind) {
      case 'main':
        return { type: 'passStep' };
      case 'declareAttackers': {
        // End turn is an explicit "skip the rest of my turn" — decline combat
        // outright (user-directed 2026-07-10; the old stop-if-I-can-attack
        // pause made End turn strand at the combat decision). Rage cannot be
        // declined, so the minimum legal declaration is the compelled set,
        // which is empty on any board with no Rage creature able to attack.
        this.selectedAttackers.clear();
        return {
          type: 'declareAttackers',
          attackers: compelledAttackers(this.duel.state, CARD_DB, HUMAN),
        };
      }
      case 'respond':
      case 'endStepWindow':
      case 'hauntlinkWindow':
        return { type: 'passResponse' };
      default:
        return null; // mulligan / bottomCards / foresee / discardToHandSize → stop for input
    }
  }

  // ---------------------------------------------------------------------
  // Event narration: floats + log line
  // ---------------------------------------------------------------------

  /**
   * Play back one event batch. A batch that lands combat damage is choreographed
   * attacker-by-attacker (playCombatSequence) at `animations: 'full'`, and so is
   * a Hunt whose two creatures are both on the board (1.9 A2.a); every other
   * batch (and reduced/off motion) narrates instantly, one event at a time
   * (the pre-sequencing behavior), and draws its Hunts once the board syncs.
   */
  private processEvents(events: GameEvent[]): void {
    if (!this.replayMode && !this.tutorial && !this.a11yFixture && events.length > 0) {
      const progress = applyDailyQuestProgress(Services.save.data, CARD_DB, events, todayString());
      if (progress.changed) Services.save.touch();
    }
    this.huntDrawn = huntDrawnDamage(events, (iid) => this.huntPlaced(iid));
    if (this.phoneChrome) this.openPhoneRecap(events);
    const sequence =
      Services.save.data.settings.animations === 'full' &&
      !this.animatingCombat &&
      events.some((e) => (e.e === 'combatDamage' && e.hits.length > 0) || (e.e === 'hunted' && this.huntShownOnBoard(e)));
    if (sequence) {
      this.playCombatSequence(events);
      return;
    }
    for (const e of events) this.narrateEvent(e, events);
  }

  /** Narrate a single event: SFX, floats, log, portrait reactions, attack FX. */
  private narrateEvent(e: GameEvent, batch: readonly GameEvent[] = []): void {
    switch (e.e) {
      case 'coinFlipped':
        // The seeded winner is known to the engine, but the player has not
        // called a side yet. The overlay logs the result only after reveal.
        break;
      case 'playDrawChosen':
        this.log(
          `${e.player === HUMAN ? 'You' : 'Opponent'} won the flip and chose to ${e.play ? 'play' : 'draw'} first`,
        );
        break;
      case 'lifeChanged': {
        if (e.delta < 0) Sfx.play('lifeLoss');
        else this.lifeGainedThisTurn[e.player] += e.delta;
        // Spawn near the owner's life total (floats draw at depth 90, so
        // they read over the strip/portrait as they drift up and fade).
        const pos = e.player === HUMAN
          ? { x: this.L.myLife.x, y: this.L.myLife.y - 32 }
          : { x: this.L.oppLife.x, y: this.L.oppLife.y - 32 };
        this.float(
          pos.x,
          pos.y,
          `${e.delta > 0 ? '+' : ''}${e.delta}`,
          e.delta > 0 ? theme.colors.success : theme.colors.dangerArmed,
        );
        // Both mirrored commander frames react to their controller's pain.
        if (e.player === HUMAN && e.delta < 0) this.portrait.reactDamage(this.motionLevel() === 'full');
        if (e.player === AI && e.delta < 0) this.oppPortrait.reactDamage(this.motionLevel() === 'full');
        break;
      }
      case 'damageMarked': {
        // A blow a Hunt's exchange lands is drawn there (renderHuntExchange).
        if (this.huntDrawn.has(e)) break;
        Sfx.play('hit');
        const v = this.views.get(e.iid);
        if (v) this.float(v.x, v.y - 56, `-${e.amount}`, '#ffb04a');
        break;
      }
      case 'hunted': {
        // Outside a full-motion sequence the exchange is drawn once the board
        // has synced, so an arrival hunter cast this batch has its tile.
        const line = eventHistoryLine(e, this.eventLineLookup(batch));
        if (line) this.log(line);
        this.queueHuntFx(e, batch);
        break;
      }
      case 'triggerFired': {
        // Only a Provoked trigger has a line (1.9); the rest stay silent, as before.
        const line = eventHistoryLine(e, this.eventLineLookup(batch));
        const source = this.duel.state.battlefield.find((perm) => perm.iid === e.iid);
        if (line) this.log(line, source?.cardId);
        break;
      }
      case 'manaActivated': {
        const line = eventHistoryLine(e, this.eventLineLookup(batch));
        if (line) this.log(line, e.cardId);
        this.showManaActivated(e);
        break;
      }
      case 'died': {
        Sfx.play('death');
        const v = this.views.get(e.iid);
        const who = e.owner === HUMAN ? 'Your' : "Opponent's";
        if (this.brokenHauntlinks.has(e.iid)) {
          // Keep the flag through the immediate post-event sync so the
          // departing underlap can visibly sever instead of using the normal
          // generic board-card fade.
          this.log(`${who} ${this.cardRef(e.cardId)} lost its host and went to its owner's graveyard`, e.cardId);
        } else if (v || tookPartInHunt(batch, e.iid) || isPearl(def(CARD_DB, e.cardId))) {
          // A hunter that died in its own arrival Hunt never had a tile; its death is still said.
          this.log(`${who} ${this.cardRef(e.cardId)} died`, e.cardId);
        }
        break;
      }
      case 'recalled': {
        // A return to hand is not a death: no death sound, and the line says
        // where the card went (a token ceases to exist instead).
        const who = e.owner === HUMAN ? 'Your' : "Opponent's";
        this.log(
          e.token ? `${who} ${this.cardRef(e.cardId)} left play` : `${who} ${this.cardRef(e.cardId)} returned to its owner's hand`,
          e.cardId,
        );
        break;
      }
      case 'discarded':
        this.log(`${e.player === HUMAN ? 'You discard' : 'Opponent discards'} ${this.cardRef(e.cardId)}.`, e.cardId);
        break;
      case 'hauntlinkFormed': {
        const host = this.duel.state.battlefield.find((perm) => perm.iid === e.hostIid);
        const hostName = host ? def(CARD_DB, host.cardId).name : 'a creature';
        this.log(
          `${e.controller === HUMAN ? 'Your' : "Opponent's"} ${this.cardRef(e.cardId)} linked to ${hostName}`,
          e.cardId,
        );
        break;
      }
      case 'rigAttached':
      case 'rigReleased': {
        const whose = e.controller === HUMAN ? 'Your' : "Opponent's";
        const host = this.duel.state.battlefield.find((perm) => perm.iid === e.hostIid);
        this.log(e.e === 'rigReleased'
          ? `${whose} ${this.cardRef(e.cardId)} is a creature again`
          : `${whose} ${this.cardRef(e.cardId)} is worn by ${host ? def(CARD_DB, host.cardId).name : 'a creature'}`, e.cardId);
        break;
      }
      case 'activated': {
        this.log(dutyNarration(
          this.cardRef(e.cardId),
          e.player === HUMAN ? 'you' : 'opponent',
          dutyEffectText(def(CARD_DB, e.cardId), e.abilityIndex),
          e.marksSpent,
        ), e.cardId);
        const view = this.views.get(e.iid);
        if (e.player !== HUMAN) {
          // The gold 'eligible' ring means "you can act with this", which reads
          // as an invitation on the foe's tile. A neutral ring rides the tile
          // itself (so it turns with the tap) for the same beat instead.
          if (view?.active && this.cueContext() !== 'targeting') {
            const ring = this.add.rectangle(0, 0, TILE_W + 6, TILE_H + 6, 0x000000, 0)
              .setStrokeStyle(theme.outline.state, colorInt(theme.colors.heading), 1).setName('duel-duty-flash');
            view.add(ring);
            this.time.delayedCall(350, () => {
              if (ring.active) ring.destroy();
            });
          }
          break;
        }
        this.dutyHighlights.add(e.iid);
        if (view?.active && this.cueContext() !== 'targeting') view.setHighlight('eligible');
        this.time.delayedCall(350, () => {
          this.dutyHighlights.delete(e.iid);
          const current = this.views.get(e.iid);
          const source = this.duel.state.battlefield.find((perm) => perm.iid === e.iid);
          if (current?.active && source) this.syncTileCue(current, source, current.scaleX);
        });
        break;
      }
      case 'hauntlinkBroken':
        if (e.unlinked) {
          const moved = batch.some(
            (candidate) => candidate.e === 'hauntlinkFormed' && candidate.linkIid === e.linkIid,
          );
          if (!moved) {
            this.log(
              `${e.owner === HUMAN ? 'Your' : "Opponent's"} ${this.cardRef(e.cardId)} became unlinked`,
              e.cardId,
            );
          }
          const view = this.views.get(e.linkIid);
          view?.setHauntlinkBroken(true);
          this.time.delayedCall(240, () => this.views.get(e.linkIid)?.setHauntlinkBroken(false));
          break;
        }
        // The engine emits this before the linked permanent's ordinary died
        // event. Hold the relationship here so the later line describes the
        // actual graveyard exit instead of guessing from cast history.
        this.brokenHauntlinks.add(e.linkIid);
        this.views.get(e.linkIid)?.setHauntlinkBroken(true);
        break;
      case 'skimmed':
        this.log(`${e.player === HUMAN ? 'Skimmed' : 'Opponent skimmed'} ${this.cardRef(e.cardId)}`, e.cardId);
        this.showSkimTravel(e);
        break;
      case 'whispered': {
        const cast = batch.find((event): event is Extract<GameEvent, { e: 'spellCast' }> =>
          event.e === 'spellCast' && event.cardId === e.cardId && event.controller === e.player);
        const at = cast ? this.spellTargetsText(cast.targets, batch, e.player) : '';
        this.log(`${e.player === HUMAN ? 'You whispered' : 'Opponent whispered'} ${this.cardRef(e.cardId)}${at}`, e.cardId);
        break;
      }
      case 'spellCast': {
        this.spellCards.set(e.sid, e.cardId);
        Sfx.play('cast');
        // Targeted casts name their targets; the row's tappable card stays the
        // CAST card (the target names are informational, not extra links).
        const at = this.spellTargetsText(e.targets, batch, e.controller);
        const prefix = this.retellSpellIds.has(e.sid)
          ? 'Retold'
          : e.controller === HUMAN
            ? 'You cast'
            : 'Opponent casts';
        if (!this.whispersSpellIds.has(e.sid)) this.log(`${prefix} ${this.cardRef(e.cardId)}${at}`, e.cardId);
        const entered = batch.find(
          (candidate): candidate is Extract<GameEvent, { e: 'permanentEntered' }> =>
            candidate.e === 'permanentEntered' &&
            candidate.perm.cardId === e.cardId &&
            candidate.perm.controller === e.controller,
        );
        this.queuePlayReveal(e.cardId, e.controller, entered?.perm.iid,
          this.whispersSpellIds.has(e.sid) ? this.graveOrigin(e.controller) : undefined);
        if (e.controller === HUMAN) this.portrait.reactCast();
        else this.oppPortrait.reactCast();
        break;
      }
      case 'spellResolved':
        this.whispersSpellIds.delete(e.sid);
        break;
      case 'spellCountered':
        this.whispersSpellIds.delete(e.sid);
        this.log('Spell cancelled!');
        break;
      case 'stepChanged':
        this.combatPumpOffered = false; // a new step: the next combat says it again
        break;
      case 'responseWindowOpened':
        if (e.reopened && e.player === HUMAN) this.showSkipNotice('Respond again');
        else if (e.player === HUMAN) this.offerCombatPump();
        break;
      case 'targetsFizzled':
        this.whispersSpellIds.delete(e.sid);
        this.log('The spell had no effect. Its target is gone.');
        break;
      case 'landPlayed':
        Sfx.play('land');
        this.queuePlayReveal(e.cardId, e.player, e.iid);
        if (e.player === AI) this.log(`Opponent plays ${this.cardRef(e.cardId)}`, e.cardId);
        break;
      case 'manaTapped':
        // Event-time rotation makes mana-creature payment visible immediately,
        // including on touch where there was no hover plan. The following sync
        // sees the same tapped state and early-outs instead of restarting it.
        this.clearManaPlanPreview();
        for (const iid of e.iids) this.views.get(iid)?.setTapped(true);
        break;
      case 'attackersDeclared': {
        if (e.iids.length > 0) Sfx.play('attack');
        this.log(`${this.duel.state.activePlayer === HUMAN ? 'You attack' : 'Opponent attacks'} with ${e.iids.length}`);
        // Lunge each attacker toward the enemy side (up for you, down for AI).
        const dir: -1 | 1 = this.duel.state.activePlayer === HUMAN ? -1 : 1;
        for (const iid of e.iids) {
          const v = this.views.get(iid);
          if (v) this.combatFx.lunge(v, dir);
        }
        break;
      }
      case 'combatDamage': {
        // Instant path (reduced/off motion): themed impact FX per hit, all at
        // once. Source card comes from the tile view (still in this.views this
        // batch, even if the attacker dies next), so a creature that dies
        // dealing damage still gets its flourish.
        for (const hit of e.hits) {
          const srcView = this.views.get(hit.source);
          if (!srcView) continue;
          this.combatFx.strike({ x: srcView.x, y: srcView.y }, this.hitTargetPos(hit.target), srcView.card);
        }
        break;
      }
      case 'severed': {
        // All sever destinations are public (the card lands in the on-board
        // severed pile), so naming the card is safe for either player. A
        // deck sever reveals the top card by moving it there; say so.
        const whose = e.player === HUMAN ? 'your' : "the opponent's";
        const retold = e.from === 'graveyard' && this.retellCardsInFlight.has(e.cardId);
        // A Preserve emits `severed` then `preserved` in one batch. Without
        // this the log read as a bare sever and never said a copy was made.
        const preserved = e.from === 'graveyard' && batch.some(
          (other) => other.e === 'preserved' && other.player === e.player && other.cardId === e.cardId,
        );
        if (preserved) {
          this.log(`Preserved ${this.cardRef(e.cardId)} from ${whose} graveyard; a token copy enters play`, e.cardId);
        } else if (retold) {
          this.retellCardsInFlight.delete(e.cardId);
          this.log(`Retold ${this.cardRef(e.cardId)} severed from ${whose} graveyard`, e.cardId);
        } else if (e.from === 'graveyard') {
          this.log(`${this.cardRef(e.cardId)} severed from ${whose} graveyard`, e.cardId);
        } else if (e.from === 'deck') {
          this.log(`${this.cardRef(e.cardId)} severed from the top of ${whose} deck`, e.cardId);
        } else {
          this.log(`${e.player === HUMAN ? 'Your' : "Opponent's"} ${this.cardRef(e.cardId)} was severed`, e.cardId);
        }
        this.showSeverTravel(e);
        break;
      }
      case 'foresaw': {
        // Visible-information rule: the human saw their own foreseen cards in
        // the overlay, so their lines may name cards; the opponent's foresee
        // logs counts only. The event carries identities for both players
        // (events.ts contract: the presenter redacts), so this branch is the
        // wall that keeps the CPU's card names out of the history text.
        if (e.player === HUMAN) {
          for (const cardId of e.kept) this.log(`Foresee: ${this.cardRef(cardId)} stays on top`, cardId);
          for (const cardId of e.bottomed) this.log(`Foresee: ${this.cardRef(cardId)} goes to the bottom`, cardId);
        } else {
          const total = e.kept.length + e.bottomed.length;
          const tail = e.bottomed.length === 0
            ? 'kept all on top'
            : `put ${e.bottomed.length} on the bottom`;
          this.log(`Opponent foresaw ${total}, ${tail}`);
        }
        break;
      }
      case 'chapterAdvanced':
        this.log(`${this.cardRef(e.cardId)}: Chapter ${romanNumeral(e.chapter)}`, e.cardId);
        break;
      case 'awakened':
        this.log(`${this.cardRef(e.cardId)} awakens`, e.cardId);
        break;
      case 'promoted':
      case 'underReleased':
      case 'downfallPaid': {
        const line = eventHistoryLine(e, this.eventLineLookup(batch));
        if (line) this.log(line, e.cardId);
        break;
      }
      case 'overcharged': {
        // A token refused at the creature cap powered up its namesake (1.9
        // A1.7). Said aloud, or the missing token reads as a bug, the lesson
        // of the silent blocker cap (src/config/rules.ts).
        const line = eventHistoryLine(e, this.eventLineLookup(batch));
        if (line) this.log(line, e.cardId);
        break;
      }
      case 'pearlSold':
      case 'tokenRefused': {
        const line = eventHistoryLine(e, this.eventLineLookup(batch));
        if (line) this.log(line, e.tokenCardId);
        if (e.e === 'pearlSold') {
          this.sayAtPearls(e.player, `${def(CARD_DB, e.tokenCardId).name} sold`);
        }
        break;
      }
      case 'mandateDraw': {
        const line = eventHistoryLine(e, this.eventLineLookup(batch));
        if (line) this.log(line);
        break;
      }
      case 'mandateChanged': {
        const line = eventHistoryLine(e, this.eventLineLookup(batch));
        if (line) this.log(line);
        this.recordMandateClaim(e, batch);
        this.flyMandateSeal(e.from, e.to);
        break;
      }
      case 'turnBegan':
        this.lifeGainedThisTurn = [0, 0];
        this.log(`Turn ${e.turn}: ${e.player === HUMAN ? 'your' : "opponent's"} turn`, undefined, true);
        this.showTurnBanner(e.turn, e.player === HUMAN);
        if (this.toastHeldForTurnBoundary && !this.replayMode) {
          this.toastHeldForTurnBoundary = false;
          this.toasts?.release();
        }
        // A human who starts is already looking at their opening board while it
        // settles on turn 1. Skip that redundant cue; turn 2+ handoffs chime.
        if (!this.replayMode && e.player === HUMAN && e.turn > 1) Sfx.play('yourTurn');
        break;
      case 'mulliganTaken':
        if (e.player === AI) this.log('Opponent takes a mulligan');
        break;
      case 'drew':
        // New sound style only; a batch of draws collapses to one slide.
        if (!this.replayMode && e.player === HUMAN) Sfx.playTexture('draw');
        break;
      case 'gameEnded': {
        this.ended = true;
        const outcome = duelOutcome(e.winner, HUMAN);
        this.drawnResult = outcome.drawn;
        if (this.replayMode) this.completeReplayPlayback();
        else if (batch.length > 0 && e.reason !== 'concede' && (this.motionLevel() !== 'off' || this.shownCard)) {
          // A spell or Duty ended it: the board shows the hit first, and the
          // opponent's card is read out even with motion off. After a combat
          // sequence the strikes have already played, and the end comes with no batch.
          this.holdResult(() => this.showResults(outcome.won, e.reason));
        } else this.showResults(outcome.won, e.reason);
        break;
      }
      default:
        break;
    }
  }

  /**
   * Choreograph a combat-damage batch attacker-by-attacker (feature: "slower
   * combat"). The engine already resolved everything and handed us all the
   * hits at once; planCombat (pure) orders them per attacker, and each step
   * lunges + strikes + floats damage on a stagger. The board sync and the
   * AI/auto-skip/end-turn follow-ups are held back (animatingCombat) until the
   * last strike lands, so the pre-combat board stays up while it plays out and
   * a deferred game-end shows only once the dust settles.
   */
  private playCombatSequence(events: GameEvent[]): void {
    const rounds: { hits: CombatHit[] }[] = [];
    const hunts: HuntedEvent[] = [];
    const diedInfo = new Map<number, Extract<GameEvent, { e: 'died' }>>();
    const heals: Extract<GameEvent, { e: 'lifeChanged' }>[] = [];
    const afterStrikes: GameEvent[] = [];
    let ended: Extract<GameEvent, { e: 'gameEnded' }> | undefined;
    const batch = {
      combat: events.some((e) => e.e === 'combatDamage' && e.hits.length > 0),
      huntDrawn: this.huntDrawn,
    };

    // sequencedBatchRoutes (combatSequence.ts) decides, per event, what the
    // strikes draw, what waits for them, and what is narrated at once.
    const routes = sequencedBatchRoutes(events, batch);
    events.forEach((e, index) => {
      switch (routes[index]) {
        case 'combatRound':
          if (e.e === 'combatDamage') rounds.push({ hits: e.hits });
          break;
        case 'hunt':
          // A Hunt whose hunter has no tile yet is drawn after the sync.
          if (e.e === 'hunted') {
            if (this.huntShownOnBoard(e)) hunts.push(e);
            else this.narrateEvent(e, events);
          }
          break;
        case 'died':
          if (e.e === 'died') diedInfo.set(e.iid, e);
          break;
        case 'heal':
          // Player DAMAGE is drawn per-hit (sequenced); keep only lifelink/heal
          // (+delta) to pop once the sequence settles.
          if (e.e === 'lifeChanged') heals.push(e);
          break;
        case 'afterStrikes':
          afterStrikes.push(e); // a Provoked trigger, then what it did: said once the blow lands
          break;
        case 'drawn':
          break; // creature and player damage floats are derived from the strikes
        case 'gameEnded':
          if (e.e === 'gameEnded') ended = e;
          break;
        case 'narrate':
          this.narrateEvent(e, events); // combat triggers etc. — narrate immediately
          break;
      }
    });

    // Hunts play after the batch's combat strikes (a batch rarely holds both);
    // each death lands with the blow that caused it.
    const died = [...diedInfo.keys()];
    const claimed = planHunts(hunts, died);
    const plan = planCombat(rounds, rounds.length > 0 ? claimed.unclaimed : []);
    const huntPlan = planHunts(hunts, died, plan.steps.length > 0 ? plan.totalMs : 0);
    const lastHunt = huntPlan.steps[huntPlan.steps.length - 1];
    if (plan.steps.length === 0 && lastHunt) lastHunt.deaths.push(...huntPlan.unclaimed);
    const settle = (): void => {
      heals.forEach((h) => this.narrateEvent(h)); // lifelink pops as combat settles
      afterStrikes.forEach((e) => this.narrateEvent(e, events));
    };
    if (plan.steps.length === 0 && huntPlan.steps.length === 0) {
      settle();
      this.finishStep(ended);
      return;
    }

    this.animatingCombat = true;
    // A Hunt-only sequence hands its Undo back when it settles, so a Hunt
    // spell can be taken back at full motion exactly as at reduced motion.
    const heldUndo = plan.steps.length === 0 ? { snapshot: this.undoSnapshot, blocked: this.undoBlocked } : null;
    this.undoSnapshot = null; // combat is resolving — no take-backs mid-sequence
    this.undoBlocked = null;
    this.promptText.setVisible(false); // it asked for the choice this sequence answers
    // A Hunt spell's own targeting (its prompt, arrow and Confirm) ended with
    // the cast; clear it now rather than after the held board's sync.
    if (huntPlan.steps.length > 0) {
      this.syncTargetPrompt();
      this.syncButton();
      this.drawArrows();
    }
    const dir: -1 | 1 = this.duel.state.activePlayer === HUMAN ? -1 : 1;
    for (const step of plan.steps) {
      this.combatTimers.push(
        this.time.delayedCall(step.atMs, () => {
          if (!this.ended) this.renderCombatStep(step, dir, diedInfo);
        }),
      );
    }
    for (const step of huntPlan.steps) {
      this.combatTimers.push(
        this.time.delayedCall(step.atMs, () => {
          if (!this.ended) this.renderHuntStep(step, diedInfo, events);
        }),
      );
    }
    this.combatTimers.push(
      this.time.delayedCall(Math.max(plan.totalMs, huntPlan.totalMs), () => {
        this.combatTimers = [];
        this.animatingCombat = false;
        if (this.ended) return;
        if (heldUndo) {
          this.undoSnapshot = heldUndo.snapshot;
          this.undoBlocked = heldUndo.blocked;
        }
        settle();
        this.finishStep(ended);
      }),
    );
  }

  /** A Hunt's moment in a full-motion sequence: the exchange on the held board, then its deaths. */
  private renderHuntStep(
    step: HuntStep,
    diedInfo: Map<number, Extract<GameEvent, { e: 'died' }>>,
    batch: readonly GameEvent[],
  ): void {
    const { at, creatures } = this.huntTiles(step.hunt, batch);
    // The whole batch, so a creature that died, returned or was severed in it is still named.
    const line = eventHistoryLine(step.hunt, this.eventLineLookup(batch));
    if (line) this.log(line);
    this.renderHuntExchange(step.hunt, at, creatures, true);
    for (const iid of step.deaths) this.logSequencedDeath(iid, diedInfo);
  }

  /** Render one attacker's moment: lunge, per-hit strike + damage float, deaths. */
  private renderCombatStep(
    step: CombatStep,
    dir: -1 | 1,
    diedInfo: Map<number, Extract<GameEvent, { e: 'died' }>>,
  ): void {
    const attackerView = this.views.get(step.attacker);
    if (attackerView) this.combatFx.lunge(attackerView, dir);
    for (const hit of step.hits) {
      const targetPos = this.hitTargetPos(hit.target);
      if (attackerView) {
        this.combatFx.strike({ x: attackerView.x, y: attackerView.y }, targetPos, attackerView.card);
      }
      if (hit.target.kind === 'player') {
        Sfx.play('lifeLoss');
        this.float(targetPos.x, targetPos.y, `-${hit.amount}`, theme.colors.dangerArmed);
        if (hit.target.player === HUMAN) this.portrait.reactDamage(this.motionLevel() === 'full');
        else this.oppPortrait.reactDamage(this.motionLevel() === 'full');
      } else {
        Sfx.play('hit');
        this.float(targetPos.x, targetPos.y - 40, `-${hit.amount}`, '#ffb04a');
      }
    }
    for (const iid of step.deaths) this.logSequencedDeath(iid, diedInfo);
  }

  /** A death in a full-motion sequence, said when the blow that caused it lands. */
  private logSequencedDeath(iid: number, diedInfo: Map<number, Extract<GameEvent, { e: 'died' }>>): void {
    Sfx.play('death');
    const info = diedInfo.get(iid);
    if (!info) return;
    const who = info.owner === HUMAN ? 'Your' : "Opponent's";
    if (this.brokenHauntlinks.delete(iid)) {
      this.log(`${who} ${this.cardRef(info.cardId)} lost its host and went to its owner's graveyard`, info.cardId);
    } else {
      this.log(`${who} ${this.cardRef(info.cardId)} died`, info.cardId);
    }
  }

  /** A Hunt's two tiles are on the board now, so a full-motion sequence can hold them while it plays. */
  private huntShownOnBoard(e: HuntedEvent): boolean {
    return [e.hunter, e.prey].every((iid) => this.views.get(iid)?.active === true);
  }

  /**
   * A Hunt's creature has a spot its exchange can draw on: a tile now, or, on
   * the battlefield after the batch, the tile the next sync gives it.
   */
  private huntPlaced(iid: number): boolean {
    return this.views.get(iid)?.active === true || this.duel.state.battlefield.some((perm) => perm.iid === iid);
  }

  /**
   * A Hunt's two creatures as they stand: where each tile is, and each one's
   * card and side, read from its tile, the battlefield, or the batch it
   * entered or left in.
   */
  private huntTiles(
    e: HuntedEvent,
    batch: readonly GameEvent[],
  ): { at: Map<number, { x: number; y: number }>; creatures: Map<number, HuntCreature> } {
    const at = new Map<number, { x: number; y: number }>();
    const creatures = new Map<number, HuntCreature>();
    for (const iid of [e.hunter, e.prey]) {
      const view = this.views.get(iid);
      if (view?.active) at.set(iid, { x: view.x, y: view.y });
      const perm = this.duel.state.battlefield.find((p) => p.iid === iid)
        ?? batch.find((ev): ev is Extract<GameEvent, { e: 'permanentEntered' | 'tokenCreated' }> =>
          (ev.e === 'permanentEntered' || ev.e === 'tokenCreated') && ev.perm.iid === iid)?.perm;
      const left = departedInBatch(batch, iid);
      const card = view?.active ? view.card : perm ? def(CARD_DB, perm.cardId) : left ? def(CARD_DB, left.cardId) : null;
      const side = perm?.controller ?? this.viewSides.get(iid) ?? left?.player;
      if (card && side !== undefined) creatures.set(iid, { card, side });
    }
    return { at, creatures };
  }

  /** Capture a Hunt's tiles as they stand, to draw its exchange once the board has synced (flushHuntFx). */
  private queueHuntFx(e: HuntedEvent, batch: readonly GameEvent[]): void {
    this.pendingHuntFx.push({ hunt: e, ...this.huntTiles(e, batch) });
  }

  /**
   * Draw the queued Hunt exchanges after a sync: a creature still on the board
   * is struck at its tile's settled spot (`boardTargets`, where an arriving
   * hunter now has a tile), one the Hunt killed where it stood. No lunge: the
   * sync's own tile tweens are moving the tiles.
   */
  private flushHuntFx(): void {
    const queued = this.pendingHuntFx.splice(0);
    for (const { hunt, at, creatures } of queued) {
      for (const iid of [hunt.hunter, hunt.prey]) {
        const settled = this.boardTargets.get(iid);
        if (settled && this.duel.state.battlefield.some((p) => p.iid === iid)) at.set(iid, { x: settled.x, y: settled.y });
      }
      this.renderHuntExchange(hunt, at, creatures, false);
    }
  }

  /**
   * One Hunt's exchange (1.9 A2.a): both creatures strike at the same instant,
   * each blow with the striker's own attack effect, and each creature's number
   * lands on it: the damage it took, or a muted 0 when the other dealt none,
   * so an exchange with no Attack on either side still reads. `lunge` only on
   * a held board (a full-motion sequence). What is drawn when a creature has
   * no spot is `huntExchangeDraw`'s: the other one still takes its blow and
   * its number, struck from the missing creature's side of the board.
   */
  private renderHuntExchange(
    hunt: HuntedEvent,
    at: ReadonlyMap<number, { x: number; y: number }>,
    creatures: ReadonlyMap<number, HuntCreature>,
    lunge: boolean,
  ): void {
    const draw = huntExchangeDraw(hunt, (iid) => at.has(iid));
    const hunterAt = at.get(hunt.hunter);
    const preyAt = at.get(hunt.prey);
    if (draw.tether && hunterAt && preyAt) {
      const tile = (iid: number) => (lunge ? this.views.get(iid) ?? null : null);
      this.combatFx.exchange(tile(hunt.hunter), hunterAt, tile(hunt.prey), preyAt, colorInt(theme.colors.heading));
    }
    let dealt = false;
    for (const { blow, strikerPlaced } of draw.landings) {
      const to = at.get(blow.target);
      if (!to) continue;
      const striker = creatures.get(blow.source);
      if (blow.amount > 0) {
        dealt = true;
        const from = strikerPlaced ? at.get(blow.source) : striker && this.creatureRowSpot(striker.side, to.x);
        if (striker && from) this.combatFx.strike(from, to, striker.card);
      }
      this.float(to.x, to.y - 40, huntFloatText(blow.amount), blow.amount > 0 ? '#ffb04a' : theme.colors.muted);
    }
    if (dealt) Sfx.play('hit');
  }

  /** A spot on a side's creature row, for a blow from a creature with no tile. */
  private creatureRowSpot(side: PlayerId, x: number): { x: number; y: number } {
    return { x, y: side === HUMAN ? this.myCreatureRowLayout(1).cy : this.L.oppCreatures.cy };
  }

  /**
   * The history lines' view of the board: a permanent on the battlefield, one
   * that died, returned or was severed in this batch, or, failing both, one
   * whose tile is still up from the last sync, named with its [card] and its
   * side, so a Hunt or Provoked line is not dropped for want of a name.
   */
  private eventLineLookup(batch: readonly GameEvent[]): EventLineLookup {
    const side = (player: PlayerId): 'you' | 'opponent' => (player === HUMAN ? 'you' : 'opponent');
    return {
      permanent: (iid) => {
        const perm = this.duel.state.battlefield.find((p) => p.iid === iid);
        if (perm) return { ref: this.cardRef(perm.cardId), side: side(perm.controller) };
        const left = departedInBatch(batch, iid);
        if (left) return { ref: this.cardRef(left.cardId), side: side(left.player) };
        const tile = this.views.get(iid);
        const tileSide = this.viewSides.get(iid);
        return tile && tileSide !== undefined ? { ref: this.cardRef(tile.card.id), side: side(tileSide) } : null;
      },
      cardRef: (cardId) => this.cardRef(cardId),
      card: (cardId) => def(CARD_DB, cardId),
      sideOf: side,
      overchargeLimit: RULES.overchargeLimit,
    };
  }

  private log(msg: string, cardId?: string, heading = false): void {
    // HistoryPanel is the sole log surface; card-linked rows remain tappable.
    this.history?.push(msg, cardId, heading);
    // T-10: on the foe's turn the phone banner carries the latest line.
    // The opening (coin flip, mulligans) is nobody's turn yet.
    const opening = ['choosePlayDraw', 'mulligan', 'bottomCards'].includes(this.duel.awaiting.kind);
    if (this.phoneChrome && !this.ended && !opening && this.duel.state.activePlayer === AI) {
      this.phoneChrome.setBanner(`${this.opponentShortName()}'s turn`, plainHistoryLine(msg));
    }
  }

  /** History-line card mention. [Brackets] mark the name as tappable (the row
   *  inspects the card); use this at every line-construction site so the cue
   *  stays consistent across plays, deaths, severs, and foresees. */
  private cardRef(cardId: string): string {
    return `[${def(CARD_DB, cardId).name}]`;
  }

  /**
   * " at [A], [B]" suffix for a targeted cast; '' when untargeted. Permanent
   * iids resolve to names at NARRATE time: battlefield first, then the event
   * batch's `died` records (the target may die during resolution). An iid we
   * can no longer name is omitted rather than misnamed. Player targets read
   * plainly ("you" / "the opponent") because [brackets] mark tappable card
   * names only. Stack/graveyard targets carry no reliable identity here, so
   * they are omitted too.
   */
  private spellTargetsText(
    targets: readonly TargetRef[],
    batch: readonly GameEvent[],
    caster?: PlayerId,
  ): string {
    const parts: string[] = [];
    for (const t of targets) {
      if (t.kind === 'player') {
        // A caster hitting their own seat reads reflexively; "Opponent casts
        // X at the opponent" is technically true and terrible (user report
        // 2026-08-01).
        if (caster !== undefined && t.player === caster) {
          parts.push(caster === HUMAN ? 'yourself' : 'themselves');
        } else {
          parts.push(t.player === HUMAN ? 'you' : 'the opponent');
        }
      } else if (t.kind === 'permanent') {
        const cardId =
          this.duel.state.battlefield.find((p) => p.iid === t.iid)?.cardId ??
          batch.find(
            (ev): ev is Extract<GameEvent, { e: 'died' | 'recalled' }> =>
              (ev.e === 'died' || ev.e === 'recalled') && ev.iid === t.iid,
          )?.cardId;
        if (cardId !== undefined) parts.push(this.cardRef(cardId));
      }
    }
    return parts.length > 0 ? ` at ${parts.join(', ')}` : '';
  }

  private float(x: number, y: number, text: string, color: string): void {
    const t = this.add
      .text(x, y, text, {
        fontFamily: theme.fonts.display,
        fontSize: `${duelHudType(26, 'h1')}px`,
        fontStyle: 'bold',
        color,
        stroke: theme.colors.dim,
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(90);
    this.tweens.add({
      targets: t,
      y: y - 48,
      alpha: 0,
      duration: 1100,
      ease: 'Cubic.easeOut',
      onComplete: () => t.destroy(),
    });
  }

  /** Queue a state-driven reveal; its destination is read only after the immediate sync. */
  private queuePlayReveal(cardId: string, controller: PlayerId, permanentIid?: number,
    source?: { x: number; y: number; scale: number; angle: number }): void {
    const humanSource =
      controller === HUMAN && this.humanPlayOrigin?.cardId === cardId
        ? this.humanPlayOrigin.source
        : undefined;
    this.pendingPlayReveals.push({ cardId, controller, permanentIid, source: humanSource ?? source });
    if (humanSource) this.humanPlayOrigin = null;
  }

  /** Start every reveal after the state has rendered its real tile/land stack underneath it. */
  private flushPlayReveals(): void {
    const reveals = this.pendingPlayReveals.splice(0);
    const motion = this.motionLevel();
    if (motion === 'off') {
      for (const reveal of reveals) if (reveal.controller === AI) this.showOpponentCast(reveal.cardId);
      return;
    }
    if (motion === 'reduced') {
      for (const reveal of reveals) if (reveal.controller === AI) this.showReducedOpponentReveal(reveal.cardId);
      return;
    }
    // A spell storm must not turn the longer visual journey into a longer
    // turn. Cap the simultaneous ghosts at three and start them a beat apart;
    // every real state change is already synced and remains actionable.
    for (const [index, reveal] of reveals
      .slice(0, CARD_TRAVEL_MOTION.batch.maxAnimatedCards)
      .entries()) {
      const delay = index * CARD_TRAVEL_MOTION.batch.staggerMs;
      if (delay === 0) this.showPlayReveal(reveal);
      else {
        this.time.delayedCall(delay, () => {
          if (this.sys.isActive()) this.showPlayReveal(reveal);
        });
      }
    }
  }

  private revealDestination(reveal: PlayReveal): { x: number; y: number; scale: number } {
    const tile = reveal.permanentIid == null ? undefined : this.views.get(reveal.permanentIid);
    if (tile) return { x: tile.x, y: tile.y, scale: tile.scaleX * (TILE_H / CARD_H) };
    const card = def(CARD_DB, reveal.cardId);
    if (isType(card, 'land')) {
      const land = this.landPositions.get(`${reveal.controller}:${card.id}`);
      if (land) return { ...land, scale: 0.32 };
    }
    return reveal.controller === HUMAN
      ? { x: this.L.piles.x, y: this.L.piles.graveY, scale: 0.25 }
      : { x: this.L.oppPiles.x, y: this.L.oppPiles.graveY, scale: 0.25 };
  }

  /** Full motion: hand origin → readable station → the already-rendered destination footprint. */
  private showPlayReveal(reveal: PlayReveal): void {
    const opponent = reveal.controller === AI;
    const variant = reveal.controller === HUMAN ? displayVariantFor(Services.save.data, reveal.cardId) : undefined;
    const source =
      reveal.source ??
      (opponent
        ? { x: this.L.oppPiles.x, y: this.L.oppPiles.handY, scale: 0.25, angle: 0 }
        : { x: this.fx.handSource.x, y: this.phone ? this.fx.handSource.y : 24, scale: this.fx.handSource.scale, angle: 0 });
    const station = { x: this.fx.centerX, ...(opponent ? this.fx.oppStation : this.fx.myStation) };
    const destination = this.revealDestination(reveal);
    const ghost = new CardView(this, source.x, source.y)
      .setScale(source.scale)
      .setAngle(source.angle)
      .setDepth(theme.depth.floats)
      .setAlpha(0.96);
    ghost.setCard(def(CARD_DB, reveal.cardId), {
      fx: 'none',
      variant,
      fullArt: variant?.fullArt === true,
      landStyle: reveal.controller === HUMAN ? this.humanLandStyleFor(reveal.cardId) : undefined,
    });
    this.playRevealGhosts.add(ghost);
    const cleanUp = (): void => {
      this.playRevealGhosts.delete(ghost);
      if (ghost.active) ghost.destroy();
    };
    const fadeOut = (): void => {
      if (!ghost.active) return;
      this.tweens.add({
        targets: ghost,
        alpha: 0,
        duration: CARD_TRAVEL_MOTION.arrivalFade.duration,
        ease: CARD_TRAVEL_MOTION.arrivalFade.ease,
        onComplete: () => { if (ghost.active) cleanUp(); },
        onStop: () => { if (ghost.active) cleanUp(); },
      });
    };
    const morph = (): void => {
      if (!ghost.active) return;
      this.tweens.killTweensOf(ghost);
      this.tweens.add({
        targets: ghost,
        x: destination.x,
        y: destination.y,
        scaleX: destination.scale,
        scaleY: destination.scale,
        angle: 0,
        duration: CARD_TRAVEL_MOTION.stationToBattlefield.duration,
        ease: CARD_TRAVEL_MOTION.stationToBattlefield.ease,
        onComplete: () => { if (ghost.active) fadeOut(); },
        onStop: () => { if (ghost.active) cleanUp(); },
      });
    };
    const travelMs = CARD_TRAVEL_MOTION.playToStation.duration / (opponent ? this.playbackSpeed() : 1);
    if (opponent) this.raiseOpponentCard(reveal.cardId, ghost, travelMs, morph);
    const hold = (): void => {
      if (!ghost.active || opponent) return; // the opponent's card leaves when its time is up
      this.tweens.add({
        targets: ghost,
        alpha: 0.96,
        duration: CARD_TRAVEL_MOTION.playerStationHold,
        onComplete: () => { if (ghost.active) morph(); },
        onStop: () => { if (ghost.active) cleanUp(); },
      });
    };
    this.tweens.add({
      targets: ghost,
      x: station.x,
      y: station.y,
      scaleX: station.scale,
      scaleY: station.scale,
      angle: 0,
      duration: travelMs,
      ease: CARD_TRAVEL_MOTION.playToStation.ease,
      onComplete: () => { if (ghost.active) hold(); },
      onStop: () => { if (ghost.active) cleanUp(); },
    });
  }

  /** Reduced motion preserves hidden-opponent card readability without travel or morphing. */
  private showReducedOpponentReveal(cardId: string): void {
    const ghost = new CardView(this, this.fx.centerX, this.fx.oppStation.y)
      .setScale(this.fx.oppStation.scale)
      .setDepth(theme.depth.floats)
      .setAlpha(0);
    ghost.setCard(def(CARD_DB, cardId), { fx: 'none' });
    this.playRevealGhosts.add(ghost);
    const cleanUp = (): void => {
      this.playRevealGhosts.delete(ghost);
      if (ghost.active) ghost.destroy();
    };
    this.raiseOpponentCard(cardId, ghost, 0, () => {
      this.tweens.killTweensOf(ghost);
      this.tweens.add({ targets: ghost, alpha: 0, duration: 160, ease: 'Quad.easeIn', onComplete: cleanUp, onStop: cleanUp });
    });
    this.tweens.add({
      targets: ghost,
      alpha: 0.96,
      duration: 120,
      ease: 'Quad.easeOut',
      onStop: () => { if (ghost.active) cleanUp(); },
    });
  }

  private severedPilePos(player: PlayerId): { x: number; y: number } {
    return player === HUMAN
      ? { x: this.L.piles.x, y: this.L.piles.severedY }
      : { x: this.L.oppPiles.x, y: this.L.oppPiles.severedY };
  }

  /** Full-motion Skim read: the hand card travels to its new graveyard slot. */
  private showSkimTravel(e: Extract<GameEvent, { e: 'skimmed' }>): void {
    const variant = e.player === HUMAN ? displayVariantFor(Services.save.data, e.cardId) : undefined;
    const handSource = e.player === HUMAN && this.humanPlayOrigin?.cardId === e.cardId
      ? this.humanPlayOrigin.source
      : undefined;
    if (e.player === HUMAN && handSource) this.humanPlayOrigin = null;
    if (this.motionLevel() !== 'full') return;
    const source =
      handSource
        ? handSource
        : e.player === HUMAN
          ? { x: this.fx.handSource.x, y: this.fx.handSource.y, scale: this.fx.handSource.scale, angle: 0 }
          : { x: this.L.oppPiles.x, y: this.L.oppPiles.handY, scale: 0.25, angle: 0 };
    const destination = e.player === HUMAN
      ? { x: this.L.piles.x, y: this.L.piles.graveY }
      : { x: this.L.oppPiles.x, y: this.L.oppPiles.graveY };
    const ghost = new CardView(this, source.x, source.y)
      .setScale(source.scale)
      .setAngle(source.angle)
      .setDepth(theme.depth.floats)
      .setAlpha(0.9);
    ghost.setCard(def(CARD_DB, e.cardId), {
      fx: 'none',
      variant,
      fullArt: variant?.fullArt === true,
      landStyle: e.player === HUMAN ? this.humanLandStyleFor(e.cardId) : undefined,
    });
    this.playRevealGhosts.add(ghost);
    const cleanUp = (): void => {
      this.playRevealGhosts.delete(ghost);
      if (ghost.active) ghost.destroy();
    };
    this.tweens.add({
      targets: ghost,
      x: destination.x,
      y: destination.y,
      scaleX: 0.18,
      scaleY: 0.18,
      angle: 0,
      alpha: 0,
      duration: CARD_TRAVEL_MOTION.skimToGraveyard.duration,
      ease: CARD_TRAVEL_MOTION.skimToGraveyard.ease,
      onComplete: cleanUp,
      onStop: cleanUp,
    });
  }

  private severSource(e: Extract<GameEvent, { e: 'severed' }>): { x: number; y: number; scale: number } {
    if (e.from === 'battlefield' && e.iid !== undefined) {
      const tile = this.views.get(e.iid);
      if (tile) return { x: tile.x, y: tile.y, scale: tile.scaleX * (TILE_H / CARD_H) };
    }
    if (e.from === 'deck') {
      return e.player === HUMAN
        ? { x: this.L.piles.x, y: this.L.piles.deckY, scale: 0.25 }
        : { x: this.L.oppPiles.x, y: this.L.oppPiles.deckY, scale: 0.25 };
    }
    return e.player === HUMAN
      ? { x: this.L.piles.x, y: this.L.piles.graveY, scale: 0.25 }
      : { x: this.L.oppPiles.x, y: this.L.oppPiles.graveY, scale: 0.25 };
  }

  /** Full-motion sever read: source pile/tile to the public severed pile; reduced/off stay instant. */
  private showSeverTravel(e: Extract<GameEvent, { e: 'severed' }>): void {
    if (this.motionLevel() !== 'full') return;
    const variant = e.player === HUMAN ? displayVariantFor(Services.save.data, e.cardId) : undefined;
    const source = this.severSource(e);
    const destination = this.severedPilePos(e.player);
    const ghost = new CardView(this, source.x, source.y)
      .setScale(source.scale)
      .setDepth(theme.depth.floats)
      .setAlpha(0.9);
    ghost.setCard(def(CARD_DB, e.cardId), {
      fx: 'none',
      variant,
      fullArt: variant?.fullArt === true,
      landStyle: e.player === HUMAN ? this.humanLandStyleFor(e.cardId) : undefined,
    });
    this.playRevealGhosts.add(ghost);
    const cleanUp = (): void => {
      this.playRevealGhosts.delete(ghost);
      if (ghost.active) ghost.destroy();
    };
    this.tweens.add({
      targets: ghost,
      x: destination.x,
      y: destination.y - 10,
      scaleX: 0.18,
      scaleY: 0.18,
      alpha: 0,
      duration: CARD_TRAVEL_MOTION.severToPile.duration,
      ease: CARD_TRAVEL_MOTION.severToPile.ease,
      onComplete: cleanUp,
      onStop: cleanUp,
    });
  }

  /**
   * Transient center banner announcing a turn change ("Your turn" / "<Name>'s
   * turn" + the turn number). Turn 1's caption also says who goes first: the
   * coin flip settles under the mulligan screen, so nothing else on the board
   * says it. Fades in, holds, fades out and self-destroys;
   * a new one supersedes any still on screen so they can't stack. Non-
   * interactive, so taps pass straight through to the board below.
   */
  private showTurnBanner(turn: number, isYou: boolean): void {
    if (this.turnBanner?.active) {
      this.tweens.killTweensOf(this.turnBanner);
      this.turnBanner.destroy();
    }
    // The phone's board is too narrow for a full title ("Guan Xing, Heir of the Green Dragon Blade"): its short name.
    const name = this.phone ? this.opponentShortName() : this.opponentName() ?? 'Opponent';
    const who = isYou ? 'Your turn' : `${name}'s turn`;
    const accent = isYou ? theme.colors.gold : theme.colors.body;
    const bannerY = this.fx.bannerY;
    const banner = this.add.container(this.fx.centerX, bannerY).setDepth(theme.depth.banner).setAlpha(0);
    const sub = this.add
      .text(0, -16, turn === 1 ? `TURN 1  \u00b7  ${isYou ? 'YOU GO FIRST' : 'THEY GO FIRST'}` : `TURN ${turn}`, {
        fontFamily: theme.fonts.ui,
        fontSize: `${theme.type.caption}px`,
        fontStyle: '700',
        color: theme.colors.muted,
      })
      .setOrigin(0.5);
    const title = this.add
      .text(0, 10, who, { fontFamily: theme.fonts.display, fontSize: `${duelHudType(26, 'h1')}px`, color: accent })
      .setOrigin(0.5);
    // The frame fits the name, never the reverse: a hardcoded 340 put
    // "Carmilla, Crimson Host's Turn" outside its own border (user playtest
    // 2026-07-30). Glyph widths are font-fallback-dependent on Windows, so
    // measure the rendered Text — grow the frame up to a cap, and only past
    // the cap shrink the type to fit.
    const framePad = 28;
    const frameMaxW = this.fx.bannerMaxW;
    if (title.width + framePad * 2 > frameMaxW) {
      title.setFontSize(Math.max(duelHudType(17, 'h1'), Math.floor((duelHudType(26, 'h1') * (frameMaxW - framePad * 2)) / title.width)));
      title.setData('a11yFitToBox', true);
      ellipsizeText(title, frameMaxW - framePad * 2);
    }
    const frameW = Math.max(Math.min(340, frameMaxW), Math.min(frameMaxW, Math.ceil(Math.max(title.width, sub.width)) + framePad * 2));
    const bg = this.add
      .rectangle(0, 0, frameW, 66, colorInt(theme.colors.panelFill), 0.82)
      .setStrokeStyle(1.5, colorInt(accent));
    banner.add([bg, sub, title]);
    banner.bringToTop(sub);
    banner.bringToTop(title);
    this.turnBanner = banner;
    if (this.motionLevel() === 'full') banner.setX(this.fx.centerX + 14).setScale(0.96);
    this.tweens.add({
      targets: banner,
      alpha: 1,
      ...(this.motionLevel() === 'full' ? { x: this.fx.centerX, scaleX: 1, scaleY: 1 } : {}),
      duration: 220,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        if (!banner.active) return;
        this.tweens.add({
          targets: banner,
          alpha: 0,
          delay: readingHoldDelay(720, this.tweens.timeScale),
          duration: 340,
          ease: 'Cubic.easeIn',
          onComplete: () => {
            if (banner.active) banner.destroy();
            if (this.turnBanner === banner) this.turnBanner = undefined;
          },
        });
      },
    });
  }

  /** With animations off the opponent's card appears in place under a line that says what it is, and goes. */
  private showOpponentCast(cardId: string): void {
    const card = def(CARD_DB, cardId);
    const reveal = this.add.container(this.fx.centerX, this.fx.oppCast.y).setDepth(theme.depth.reveal);
    const label = this.add
      .text(0, this.fx.oppCast.labelDy, isType(card, 'land') ? 'Opponent plays' : 'Opponent casts', {
        fontFamily: theme.fonts.ui,
        fontSize: `${theme.type.label}px`,
        fontStyle: '700',
        color: theme.colors.danger,
        stroke: theme.colors.dim,
        strokeThickness: 3,
      })
      .setOrigin(0.5);
    const view = new CardView(this, 0, 0).setScale(this.fx.oppCast.scale);
    view.setCard(card, { fx: 'static' });
    reveal.add([label, view]);
    this.raiseOpponentCard(cardId, view, 0, () => reveal.destroy());
  }

  /**
   * Put the opponent's card up. The game waits until it has left, by itself
   * (`opponentCardHoldMs`, after `travelMs` on its way) or, after a press
   * that opens it, when the player closes it.
   */
  private raiseOpponentCard(cardId: string, view: CardView, travelMs: number, leave: () => void): void {
    this.releaseOpponentCard();
    const speed = this.playbackSpeed();
    const holdMs = opponentCardHoldMs(rulesText(def(CARD_DB, cardId)), travelMs > 0) / speed;
    const timer = this.time.delayedCall(travelMs + holdMs, () => this.releaseOpponentCard());
    this.shownCard = { cardId, view, leave, kept: false, timer };
    view.enableInput();
    bindTapButton(this, view.inputZone!, () => this.keepOpponentCard());
  }

  /** The player asked to read the opponent's card: it opens in the inspect view until they close it. */
  private keepOpponentCard(): boolean {
    const shown = this.shownCard;
    if (!shown || shown.kept || this.ended || this.inspect || this.overlay || this.zoneModal || this.pauseOverlay) return false;
    shown.timer.remove();
    this.showInspect(def(CARD_DB, shown.cardId));
    shown.kept = true;
    return true;
  }

  private releaseOpponentCard(): void {
    const shown = this.shownCard;
    if (!shown) return;
    this.shownCard = null;
    shown.timer.remove();
    if (shown.view.active) {
      shown.view.disableInput();
      shown.leave();
    }
    this.maybeAutoSkip();
    this.endTurnTick();
  }

  /** Scene-space point for a combat-damage target (tile, else the life total). */
  private hitTargetPos(ref: TargetRef): { x: number; y: number } {
    if (ref.kind === 'permanent') {
      const v = this.views.get(ref.iid);
      if (v) return { x: v.x, y: v.y };
      const pearl = this.duel.state.battlefield.find((perm) => perm.iid === ref.iid);
      if (pearl && isPearl(def(CARD_DB, pearl.cardId))) return this.pearlSpot(pearl.controller);
    }
    if (ref.kind === 'player') {
      // Face damage detonates ON the targetable portrait-corner life total.
      return ref.player === HUMAN
        ? { x: this.L.myLife.x, y: this.L.myLife.y }
        : { x: this.L.oppLife.x, y: this.L.oppLife.y };
    }
    return { x: this.fx.centerX, y: this.L.gap.cy };
  }

  // ---------------------------------------------------------------------
  // Declarative sync of the whole board
  // ---------------------------------------------------------------------

  private sync(): void {
    // Engine state moved underneath a lifted card (never our own drop — that
    // path tears down first). The rebuild below invalidates every carried
    // reference, so the carry ends instantly rather than dangling.
    if (this.carry) this.teardownCarry();
    this.closeLandFan();
    if (this.replayMode) this.replayGuard.close();
    const awaitingKind = this.duel.awaiting.kind;
    if (this.lastAwaitingKind !== null && this.lastAwaitingKind !== awaitingKind) {
      this.clearNoBlockArm();
      this.clearLandDropArm();
    }
    this.lastAwaitingKind = awaitingKind;
    // A board rebuild invalidates every source position from a hover plan.
    this.clearManaPlanPreview();
    const st = this.duel.state;
    if (this.choiceState !== st) {
      if (!this.pendingCasts && this.targetPicks.length > 0) this.holdCommittedPicks();
      this.choiceState = st;
      this.edictPicks = [];
      this.targetPicks = [];
      this.keyboardTarget = null;
    }
    const view = this.duel.viewFor(HUMAN);
    this.refreshDutyActions();
    this.boardTargets.clear();
    // Rage: the creatures that must attack enter your declaration already
    // chosen (ring and lift), so the button never offers a skip the engine
    // would refuse. The engine's compelled list is empty without Rage.
    const decision = this.duel.awaiting;
    if (!this.replayMode && decision.kind === 'declareAttackers' && decision.player === HUMAN) {
      this.selectedAttackers = new Set(attackDeclaration(this.selectedAttackers, this.rageAttackers()));
    }

    // HUD numbers
    this.hud.myLife.setText(`${st.players[HUMAN].life}`);
    this.hud.oppLife.setText(`${st.players[AI].life}`);
    if (this.previousLife) {
      this.pulseLife(this.hud.myLife, st.players[HUMAN].life - this.previousLife[HUMAN], this.phone ? theme.colors.heading : theme.colors.success);
      this.pulseLife(this.hud.oppLife, st.players[AI].life - this.previousLife[AI], this.phone ? theme.colors.heading : theme.colors.dangerArmed);
    }
    this.previousLife = [st.players[HUMAN].life, st.players[AI].life];
    this.oppHandPile.setCount(st.players[AI].hand.length);
    this.oppDeckPile.setCount(st.players[AI].deck.length);
    this.oppGravePile.setCount(st.players[AI].graveyard.length);
    this.myDeckPile.setCount(st.players[HUMAN].deck.length);
    this.myGravePile.setCount(st.players[HUMAN].graveyard.length);
    // Graveyard affordance: pulse the grave pile with the count of graveyard
    // slots with Retell/Preserve actions or a live Whispers deadline. Whispers
    // stays visible while unaffordable, matching its disabled modal row.
    this.myGravePile.setAlert(this.graveActionSlots(HUMAN).size);
    if (SEVER_ENABLED) {
      this.oppSeveredPile.setCount(view.opp.severed.length);
      this.mySeveredPile.setCount(view.you.severed.length);
    }
    for (const player of [AI, HUMAN] as const) {
      this.phoneChrome?.setCounts(player === AI ? 'opp' : 'mine', {
        hand: st.players[player].hand.length,
        deck: st.players[player].deck.length,
        grave: st.players[player].graveyard.length,
      });
    }
    // setText resizes a Text but Phaser never refreshes its hit area — keep
    // the inflated burn-target rects (plan §1.4) tracking the new glyphs.
    inflateHitArea(this.hud.myLife, 44, 44);
    inflateHitArea(this.hud.oppLife, 44, 44);

    const yours = st.turn !== 0 && st.activePlayer === HUMAN;
    if (this.phoneChrome) {
      const row = st.turn === 0 ? null : phaseTrackRowForStep(st.step);
      this.phoneChrome.setTurnLine(
        turnLineLabel(st.turn, row, yours ? null : this.opponentShortName()),
        row === null ? null : PHASE_TRACK_ROWS.indexOf(row),
        yours,
      );
      this.phoneChrome.setTurnLineVisible(this.phoneResult === null && !this.phoneOpening());
      // A waiting spell's own strip covers the foe's half and already says who cast what.
      if (yours || this.ended || st.stack.length > 0) this.phoneChrome.setBanner(null, '');
    }
    this.syncTurnPill(st.turn, yours);
    this.syncMandateSeal();
    this.syncPhaseTrack(st.turn === 0 ? null : phaseTrackRowForStep(st.step), yours);
    this.syncUndoButton();
    this.syncCombatPreview();

    // Battlefield tiles: attached auras without Duty stay badges on their hosts; lands move
    // to the clickable mana-strip summary; non-creature permanents get their
    // own lower-depth band so the creature rows keep room to breathe.
    const seen = new Set<number>();
    const visiblePermanents = st.battlefield.filter(
      (p) => (p.attachedTo === undefined || def(CARD_DB, p.cardId).activated !== undefined) &&
        !isType(def(CARD_DB, p.cardId), 'land'),
    );
    for (const player of [AI, HUMAN] as const) {
      const playerPermanents = visiblePermanents.filter((p) => p.controller === player);
      const creatures = playerPermanents.filter((p) => isType(def(CARD_DB, p.cardId), 'creature'));
      const nonCreatures = playerPermanents.filter((p) => this.inPermanentBand(p));
      this.syncPearls(player, playerPermanents.filter((p) => isPearl(def(CARD_DB, p.cardId))));

      if (this.phone) {
        // Two rows of medallions and the outer strip (src/ui/duelCompact.ts).
        const board = sideBoard(player === AI ? this.phone.oppHalf : this.phone.myHalf,
          player === AI ? 'opp' : 'mine', creatures.length, nonCreatures.length, this.phone.short,
          this.phoneStripReserve(player, creatures.length >= RULES.maxCreatures));
        this.syncPermanentRow(creatures, seen, { align: 'spots', spots: board.creatures, round: board.d, depth: 5, liftSelected: true });
        this.syncPermanentRow(nonCreatures, seen, { align: 'spots', spots: board.strip, round: board.stripD, depth: 4, liftSelected: false });
        this.syncBoardFullChip(player, creatures.length >= RULES.maxCreatures, board);
        continue;
      }

      this.syncPermanentRow(creatures, seen, player === AI
        ? {
          align: 'center',
          x: this.L.oppCreatures.x,
          cy: this.L.oppCreatures.cy,
          usable: this.L.oppCreatures.usable,
          tileWidth: TILE_W,
          maxSpacing: TILE_H + 4,
          baseScale: 1,
          depth: 5,
          liftSelected: true,
        }
        : this.myCreatureRowLayout(creatures.length));

      const permanentBandLayout: PermanentRowLayout = player === AI
        ? {
          align: 'left',
          x0: this.L.oppPermanentBand.x0,
          cy: this.L.oppPermanentBand.cy,
          usable: this.L.oppPermanentBand.usable,
          tileWidth: PERMANENT_BAND_TILE_W,
          maxSpacing: PERMANENT_BAND_MAX_SPACING,
          baseScale: PERMANENT_BAND_SCALE,
          depth: 4,
          liftSelected: false,
        }
        : {
          align: 'right',
          x1: this.L.myPermanentBand.x1,
          cy: this.L.myPermanentBand.cy,
          usable: this.L.myPermanentBand.usable,
          tileWidth: PERMANENT_BAND_TILE_W,
          maxSpacing: PERMANENT_BAND_MAX_SPACING,
          baseScale: PERMANENT_BAND_SCALE,
          depth: 4,
          liftSelected: false,
        };
      this.syncPermanentRow(nonCreatures, seen, permanentBandLayout);
    }
    this.syncLinkedPermanents(seen);
    for (const [iid, view] of [...this.views]) {
      if (!seen.has(iid)) {
        const picks = this.pickIndices({ kind: 'permanent', iid }, this.committedPicks);
        if (picks.length > 0) {
          // Submission can remove the target before its first picked frame.
          // Its departing view confirms the pick without remaining clickable.
          this.tweens.killTweensOf(view);
          view.disableInput().setAlpha(1).setData('a11yDeparting', true);
          view.setCue(null, 'targeting').setActionLabel(null).setKeyboardFocus(false).setPickBadge(picks, view.scaleX);
        }
        this.views.delete(iid);
        this.viewSides.delete(iid);
        const brokenHauntlink = this.brokenHauntlinks.delete(iid);
        if (brokenHauntlink) view.setHauntlinkBroken(true);
        this.tweens.add({
          targets: view,
          alpha: 0,
          scale: brokenHauntlink ? view.scaleX * 0.82 : 0.2,
          y: brokenHauntlink ? view.y - 18 : view.y,
          delay: picks.length > 0 ? 640 : 0,
          duration: 260,
          onComplete: () => {
            if (view.active) view.destroy();
          },
        });
      }
    }

    this.syncLandPositions(st.battlefield);
    this.syncManaPips();
    if (this.isReserveDuel()) this.syncReservePiles();
    this.syncDarlingZones();
    this.syncHand();
    // Target legality is reactive state. Re-arm both portrait Zones after the
    // later-created board/hand input surfaces so a legal face wins hit tests.
    this.syncFaceTargeting();
    this.syncTargetPrompt();
    this.syncButton();
    this.layoutStrip();
    this.drawArrows();
    this.syncOverlay();
    if (this.isHumanChooseTarget() && !this.gravePicker && this.targetsNeedPicker()) this.showGravePicker([]);
    if (this.tutorial) this.tutorialTick();
  }

  /** Whether a shown permanent stands in the row of others: not a creature, and not a Pearl, which its own circle holds. */
  private inPermanentBand(perm: Permanent): boolean {
    const d = def(CARD_DB, perm.cardId);
    return !isType(d, 'creature') && !isPearl(d);
  }

  /** What the phone strip's other permanents leave free for that side's Pearls, its Darling and "Board full". */
  private phoneStripReserve(player: PlayerId, boardFull: boolean): number {
    if (!this.pearlsShown[player]) return 0;
    return DUEL_PHONE.pearlSlot + this.darlingSlot(player) + (boardFull ? DUEL_PHONE.boardFullSlot : 0);
  }

  private darlingSlot(player: PlayerId): number {
    return this.duel.state.players[player].darlingZone === undefined ? 0 : DUEL_PHONE.darlingSlot;
  }

  /** Where that side's Pearls stand on screen. */
  private pearlSpot(player: PlayerId): { x: number; y: number } {
    const { x, y } = player === HUMAN ? this.L.pearls.human : this.L.pearls.opponent;
    return this.phone ? { x: x - this.darlingSlot(player), y } : { x, y: y - 10 };
  }

  /** A few words beside that side's Pearls: one arrived, or a second of its kind was sold. */
  private sayAtPearls(player: PlayerId, message: string): void {
    if (!this.pearlsShown[player]) return;
    if (!this.phone) {
      this.pearlPiles[player].say(message);
      return;
    }
    const { x, y } = this.pearlSpot(player);
    this.float(x - 60, y, message, theme.colors.gold);
  }

  private pearlWheel(player: PlayerId): PearlWheel | null {
    return this.phone ? this.phonePearls[player]?.wheel ?? null : this.pearlPiles[player].wheel;
  }

  /**
   * One side's Pearls (2.1; the owner's design, 2026-12-25): never tiles on
   * the board, but a five-colour circle that opens a window, as the graveyard
   * does. A Pearl still has a place for whatever aims at it: the circle.
   */
  private syncPearls(player: PlayerId, held: readonly Permanent[]): void {
    const spot = this.pearlSpot(player);
    for (const perm of held) this.boardTargets.set(perm.iid, { ...spot, scale: PERMANENT_BAND_SCALE });
    const reads = (cardId: string): boolean => cardMechanics(def(CARD_DB, cardId)).includes('pearl');
    const { hand, deck } = this.duel.state.players[HUMAN];
    this.pearlsShown[player] ||= held.length > 0 ||
      (player === HUMAN && this.pearlsHeld[player] === null && [...hand, ...deck].some(reads));
    const before = this.pearlsHeld[player];
    this.pearlsHeld[player] = held.map((perm) => perm.cardId);
    if (!this.pearlsShown[player]) return;
    if (!this.phone && player === AI) {
      const { height, biasY } = UNDO_HIT.besidePearls;
      inflateHitArea(this.undoBtn, UNDO_HIT.width, height, { biasY });
    }
    if (this.phone && !this.phonePearls[player]) {
      const d = DUEL_PHONE.stripD;
      const wheel = this.add.existing(new PearlWheel(this, spot.x, spot.y, d)).setDepth(4);
      const zone = this.add.zone(spot.x, spot.y, 44, 44).setDepth(4).setInteractive();
      bindTapButton(this, zone, () => this.showPearlModal(player));
      this.phonePearls[player] = { wheel, zone };
    }
    const cards = held.map((perm) => def(CARD_DB, perm.cardId));
    const kinds = new Set(PEARL_KINDS.filter((kind) => cards.some((card) => pearlKindOf(card) === kind)));
    const wheel = this.pearlWheel(player);
    wheel?.setHeld(kinds, player === HUMAN && held.some((perm) => this.activateActionsFor(perm.iid).length > 0));
    if (!this.phone) this.pearlPiles[player].setCount(held.length).setVisible(true);
    if (!before) return;
    const came = cards.filter((card) => !before.includes(card.id));
    if (came.length > 0) this.sayAtPearls(player, came.map((card) => card.name).join(', '));
    if (came.length > 0 && this.motionLevel() === 'full') wheel?.pop();
  }

  /**
   * Your creature row for `count` tiles: centred, or kept off your Warchest
   * when long, and a little smaller while the row below it is in use.
   */
  private myCreatureRowLayout(count: number): PermanentRowLayout {
    const bandInUse = !this.phone && this.duel.state.battlefield.some((perm) => {
      const d = def(CARD_DB, perm.cardId);
      return perm.controller === HUMAN && this.inPermanentBand(perm) && !isType(d, 'land') &&
        (perm.attachedTo === undefined || d.activated !== undefined);
    });
    const { cy, scale } = bandInUse ? MY_CREATURES_OVER_BAND : { cy: this.L.myCreatures.cy, scale: 1 };
    const tileWidth = TILE_W * scale, maxSpacing = (TILE_H + 4) * scale;
    const band = myCreatureBand(count, tileWidth, maxSpacing, ROW_GUTTER);
    return {
      align: 'center',
      x: band.x,
      cy,
      usable: band.usable,
      tileWidth,
      maxSpacing,
      baseScale: scale,
      depth: 5,
      liftSelected: true,
    };
  }

  private syncPermanentRow(
    row: readonly Permanent[],
    seen: Set<number>,
    layout: PermanentRowLayout | PhoneRowLayout,
  ): void {
    const phoneRow = layout.align === 'spots' ? layout : null;
    const tileRow = layout.align === 'spots' ? null : layout;
    const packed = tileRow ? packRow(row.length, tileRow.usable, tileRow.tileWidth, tileRow.maxSpacing, ROW_GUTTER) : null;
    row.forEach((perm, i) => {
      seen.add(perm.iid);
      const scale = tileRow && packed ? tileRow.baseScale * packed.scale : 1;
      const spot = phoneRow?.spots[i];
      const x = spot ? spot.x : this.permanentRowX(tileRow!, packed!, i, row.length, scale);
      const baseY = spot ? spot.y : tileRow!.cy;
      const y = layout.liftSelected ? this.creatureY(perm.iid, baseY) : baseY;
      this.boardTargets.set(perm.iid, { x, y, scale });
      this.viewSides.set(perm.iid, perm.controller);
      const d = def(CARD_DB, perm.cardId);
      // The short variant's upper row draws over the lower, so a stat pill tucked into the row below stays
      // readable (M21).
      const depth = spot && this.phone?.short ? layout.depth + 0.5 - spot.y / 10000 : layout.depth;
      let view = this.boardView(perm.iid, d);
      // A medallion's art is baked at its diameter: a crowded row that
      // shrinks the discs draws them again rather than scaling.
      const redraw = view !== undefined && phoneRow !== null && view.round !== phoneRow.round;
      if (view && redraw) {
        this.tweens.killTweensOf(view);
        view.destroy();
        this.views.delete(perm.iid);
        view = undefined;
      }
      if (!view) {
        view = new BoardCardView(this, x, y, d, phoneRow ? { round: phoneRow.round } : {});
        view.setDepth(depth);
        view.setScale(scale);
        view.setTapped(perm.tapped, false);
        // Show YOUR own special-variant cards with their holo finish in play
        // (the board doesn't track per-copy cosmetics, so use your best owned
        // variant of the card; opponents stay plain). Applied once at create;
        // a no-op for plain finishes, fxPolicy-gated inside setVariant.
        const ownedVariant = perm.controller === HUMAN
          ? displayVariantFor(Services.save.data, perm.cardId)
          : undefined;
        if (perm.controller === HUMAN) view.setVariant(ownedVariant ?? null);
        view.enableInput();
        const iid = perm.iid;
        view.on('pointerup', (p: Phaser.Input.Pointer) => {
          if (p.wasTouch) return; // touch activates via the tap classifier
          if (!p.rightButtonReleased()) this.onBattlefieldClick(iid);
        });
        view.on('pointerdown', (p: Phaser.Input.Pointer) => {
          // p.button (initiating button of THIS press), not the live
          // rightButtonDown() bitmask -- a chorded left press while the right
          // button is held must act as a left click, not open inspect.
          if (p.button === 2 && !this.pendingCasts) this.showInspect(d, ownedVariant, undefined, this.permanentNote(iid), iid);
        });
        if (d.activated) {
          view.on('pointerover', (p: Phaser.Input.Pointer) => {
            if (!p.wasTouch) this.previewDuty(iid);
          });
          view.on('pointerout', () => this.clearManaPlanPreview());
        }
        attachTouchGestures(this, view, {
          card: d, // long-press: sticky zoom preview
          variant: ownedVariant,
          onTap: () => this.onBattlefieldTap(iid, d),
        });
        this.zoom.attach(view, d, ownedVariant, undefined, () => this.permanentNote(iid));
        this.views.set(perm.iid, view);
        if (!redraw) {
          view.setAlpha(0);
          this.tweens.add({ targets: view, alpha: 1, duration: 200 });
        }
      } else {
        view.setDepth(depth);
        this.tweens.add({
          targets: view,
          x,
          y,
          scale,
          duration: 200,
          ease: 'Cubic.easeOut',
        });
        view.setTapped(perm.tapped);
      }
      const stats = getEffectiveStats(this.duel.state, CARD_DB, perm.iid);
      if (isType(d, 'creature')) {
        view.setStats(stats.attack, stats.defense - perm.damage, {
          damage: perm.damage,
          attackDelta: stats.attack - (d.attack ?? 0),
          defenseDelta: stats.defense - (d.defense ?? 0),
          marks: perm.plusOneCounters ?? 0,
        }, scale);
      }
      view.setKeywords(stats.keywords, scale);
      view.setAuraCount(perm.attachments.length);
      view.setUnderCount(perm.under?.length ?? 0);
      view.setOvercharge(perm.overcharge ?? 0, scale);
      view.setProvokedSpent(provokedSpent(d.abilities, perm.firedThisTurn), scale);
      this.syncTileCue(view, perm, scale);
      // Summoning-sickness affordance (engine is source of truth: entered
      // this turn + no haste). Only creatures can be sick; the call resets
      // itself when sickness wears off at the controller's untap.
      view.setSummoningSick(
        isType(d, 'creature') && isSummoningSick(this.duel.state, CARD_DB, perm),
      );
      // Quest chapter badge + Champion Awakening ring (1.2). The engine's
      // Permanent fields are the source of truth; non-Quests hide the badge.
      view.setChapter(d.chapters ? perm.chapter ?? 0 : null, d.chapters ? d.chapters.length : null, scale);
      view.setAwakened(perm.awakened === true && d.awakening !== undefined);
    });
  }

  /** Render Hauntlink permanents and worn rigs as physical card underlaps with exposed headers. */
  private syncLinkedPermanents(seen: Set<number>): void {
    const links = this.duel.state.battlefield.filter((perm) => {
      return perm.attachedTo !== undefined && (def(CARD_DB, perm.cardId).hauntlink !== undefined || isWornRig(perm));
    });
    const perHost = new Map<number, Permanent[]>();
    for (const link of links) {
      const hostIid = link.attachedTo!;
      const list = perHost.get(hostIid);
      if (list) list.push(link);
      else perHost.set(hostIid, [link]);
    }

    for (const [hostIid, hostLinks] of perHost) {
      const host = this.duel.state.battlefield.find((perm) => perm.iid === hostIid);
      const hostView = this.views.get(hostIid);
      if (!host || !hostView) continue;
      const target = this.boardTargets.get(hostIid) ?? {
        x: hostView.x,
        y: hostView.y,
        scale: hostView.scaleX,
      };
      hostLinks.sort((a, b) => a.iid - b.iid);
      hostLinks.forEach((link, slot) => {
        const d = def(CARD_DB, link.cardId);
        // Phone: a small disc on the host medallion's left-middle (M28), stacked down per slot.
        const linkRound = hostView.round ? PHONE_LINK_DISC : 0;
        const overlap = linkRound
          ? { x: -(hostView.round ?? 0) / 2, y: slot * (linkRound * 0.6), scale: 1 }
          : hauntlinkOverlap(link.controller === HUMAN ? 'you' : 'opponent', slot);
        const scale = linkRound ? 1 : target.scale * overlap.scale;
        const x = target.x + overlap.x;
        const y = target.y + overlap.y;
        seen.add(link.iid);
        this.viewSides.set(link.iid, link.controller);
        // Inspect and zoom show the card as printed; a worn rig's own tile has no stats.
        const face = def(CARD_DB, printedCardId(link.cardId));
        let view = this.boardView(link.iid, d);
        if (!view) {
          view = new BoardCardView(this, x, y, d, linkRound ? { round: linkRound } : {});
          view.setDepth(linkRound ? 6 : 3).setScale(scale);
          view.setTapped(link.tapped, false);
          const ownedVariant = link.controller === HUMAN
            ? displayVariantFor(Services.save.data, face.id)
            : undefined;
          if (ownedVariant) view.setVariant(ownedVariant);
          view.enableInput();
          view.on('pointerup', (p: Phaser.Input.Pointer) => {
            if (p.wasTouch || p.rightButtonReleased()) return;
            if (this.pendingCasts || this.isHumanChooseTarget()) this.onBattlefieldClick(link.iid);
            else if (!this.beginLinkTargeting(link.iid)) this.showInspect(face, ownedVariant);
          });
          view.on('pointerdown', (p: Phaser.Input.Pointer) => {
            if (p.button === 2 && !this.pendingCasts) this.showInspect(face, ownedVariant);
          });
          attachTouchGestures(this, view, {
            card: face,
            variant: ownedVariant,
            onTap: () => {
              if (this.pendingCasts || this.isHumanChooseTarget()) this.onBattlefieldClick(link.iid);
              else if (!this.beginLinkTargeting(link.iid)) this.showInspect(face, ownedVariant);
            },
          });
          this.zoom.attach(view, face, ownedVariant);
          this.views.set(link.iid, view);
          view.setAlpha(0);
          this.tweens.add({ targets: view, alpha: 1, duration: 180 });
        } else {
          view.setDepth(linkRound ? 6 : 3);
          this.tweens.add({ targets: view, x, y, scale, duration: 200, ease: 'Cubic.easeOut' });
          view.setTapped(link.tapped);
        }
        view.setHauntlinkBroken(this.brokenHauntlinks.has(link.iid));
        const linkActions = this.linkActionsFor(link.iid);
        view.setActionLabel(permanentActionLabel(
          linkActionLabel(linkActions[0], true),
          this.activateActionsFor(link.iid).length > 0,
        ), scale);
        this.syncTileCue(view, link, scale);
      });
    }
  }

  /** A permanent's tile, or none when a rig was put on or came off since it was drawn: it is a creature tile only while it stands alone. */
  private boardView(iid: number, card: CardDef): BoardCardView | undefined {
    const view = this.views.get(iid);
    if (!view || view.card.id === card.id) return view;
    this.tweens.killTweensOf(view);
    view.destroy();
    this.views.delete(iid);
    return undefined;
  }

  private permanentRowX(
    layout: PermanentRowLayout,
    packed: RowPacking,
    index: number,
    count: number,
    scale: number,
  ): number {
    if (layout.align === 'center') return layout.x + packed.offsets[index];

    const scaledTileWidth = TILE_W * scale;
    if (layout.align === 'left') return layout.x0 + scaledTileWidth / 2 + index * packed.spacing;

    return layout.x1 - scaledTileWidth / 2 - (count - 1 - index) * packed.spacing;
  }

  private cueContext(): CueContext {
    if (this.pendingCasts || this.pendingSacrifice || this.isHumanChooseTarget()) return 'targeting';
    const kind = this.duel.awaiting.kind;
    if (kind === 'declareBlockers' && this.pendingBlocker !== null) return 'assignBlock';
    return kind === 'declareAttackers' || kind === 'declareBlockers' ? kind : 'idle';
  }

  private tilePresentation(perm: Permanent): ReturnType<typeof duelTilePresentation> {
    const context = this.cueContext();
    const link = linkActionLabel(this.linkActionsFor(perm.iid)[0], perm.attachedTo !== undefined);
    const { combat } = this.duel.state;
    const blocks = combat && (context === 'declareBlockers' || context === 'assignBlock') && this.isHumanTurnDecision()
      ? blockOptions(this.duel.state, CARD_DB, HUMAN, combat) : [];
    const assignedBlocker = this.blockAssignments.some(b => b.blocker === perm.iid);
    return duelTilePresentation({
      context, opponent: perm.controller !== HUMAN,
      legal: this.targetRefsForInput().some(ref => ref.kind === 'permanent' && ref.iid === perm.iid),
      picked: this.targetPicks.some(ref => ref.kind === 'permanent' && ref.iid === perm.iid),
      sacrifice: Boolean(this.pendingSacrifice?.selected.includes(perm.iid)) ||
        (this.isHumanChooseTarget() && this.edictPicks.includes(perm.iid)),
      selectedAttacker: this.selectedAttackers.has(perm.iid),
      attacking: this.duel.state.combat?.attackers.includes(perm.iid) ?? false,
      pendingBlocker: this.pendingBlocker === perm.iid,
      assignedBlocker,
      canBlock: !assignedBlocker && this.pendingBlocker !== perm.iid && blocks.some(option => option.blocker === perm.iid),
      blockable: blocks.some(option => option.blocker === this.pendingBlocker && option.canBlock.includes(perm.iid)) &&
        this.blockAssignments.filter(b => b.attacker === perm.iid).length < RULES.maxBlockersPerAttacker,
      canAttack: context === 'declareAttackers' && this.isHumanTurnDecision() &&
        eligibleAttackers(this.duel.state, CARD_DB, HUMAN).includes(perm.iid),
      link, dutyUsable: this.activateActionsFor(perm.iid).length > 0,
      boostUsable: this.boostActionsFor(perm.iid).length > 0, actionFlash: this.dutyHighlights.has(perm.iid),
    });
  }

  private creatureY(iid: number, base: number): number {
    const perm = this.duel.state.battlefield.find(p => p.iid === iid);
    // The phone's front row sits against the turn line; its sword and shield badges mark the role instead.
    return perm && !this.phone && this.tilePresentation(perm).lifted ? base - 12 : base;
  }

  private syncTileCue(view: BoardCardView, perm: Permanent, scale: number): void {
    view.setData('a11yIid', perm.iid);
    const cue = this.tilePresentation(perm);
    view.setCue(cue.state, this.cueContext());
    if (this.cueContext() === 'targeting') view.list.filter(child => child.name === 'duel-duty-flash').forEach(child => child.destroy());
    // The phone's sword disc stands in for the desktop's lift, so an attacker keeps it while a
    // target is picked, when the word chips step aside.
    const keepsSword = this.phone !== null && cue.chip === null && cue.lifted
      && (this.duel.state.combat?.attackers.includes(perm.iid) ?? false);
    // On the phone the gold ring marks a possible blocker by itself: the word would cover the turn line.
    const chip = this.phone && cue.chip === BLOCK_CHIP_LABEL ? null : cue.chip;
    view.setActionLabel(keepsSword ? 'Attack' : chip, scale);
    const sacrifice = this.pendingSacrifice?.selected ?? this.edictPicks;
    // The phone counts sacrifice picks in the command column; its medallions carry a dashed ring, no number.
    const picked = cue.state === 'selectedSacrifice' ? (this.phone ? null : [sacrifice.indexOf(perm.iid)])
      : this.pickIndices({ kind: 'permanent', iid: perm.iid });
    view.setPickBadge(picked, scale);
    view.setKeyboardFocus(this.keyboardTarget?.kind === 'permanent' && this.keyboardTarget.iid === perm.iid &&
      this.targetRefsForInput().some(ref => this.targetRefEquals(ref, this.keyboardTarget!)));
  }

  private visiblePicks(): readonly TargetRef[] {
    return this.cueContext() === 'targeting' ? this.targetPicks : this.committedPicks;
  }

  private pickIndices(ref: TargetRef, picks: readonly TargetRef[] = this.visiblePicks()): number[] {
    return picks.flatMap((pick, index) => this.targetRefEquals(pick, ref) ? [index] : []);
  }

  /** Keep automatic single-target submission unchanged, but let its badge render. */
  private holdCommittedPicks(): void {
    this.committedPicks = [...this.targetPicks];
    this.committedGraveReadout?.destroy();
    this.committedGraveReadout = null;
    // choiceState is the pre-submit snapshot. The chosen card may already
    // have left its graveyard when this sync sees the accepted action.
    this.committedPicks.forEach((ref, index) => {
      if (ref.kind !== 'grave' || this.committedPicks.slice(0, index).some(pick => this.targetRefEquals(pick, ref))) return;
      const cardId = this.choiceState?.players[ref.player].graveyard[ref.index];
      if (!cardId) return;
      const readout = this.committedGraveReadout ??= this.add.container(0, 0)
        .setDepth(theme.depth.modal + 1).setName('duel-committed-grave-picks');
      const x = 120 + index * 70, y = 125;
      const picked = new CardView(this, x, y).setScale(0.18);
      const indices = this.pickIndices(ref, this.committedPicks);
      picked.setCard(def(CARD_DB, cardId), { fx: 'none' });
      picked.setData('a11yPickBadge', pickBadgeLabel(indices)).setData('a11yCommittedGravePick', true);
      readout.add(picked);
      this.addPickBadge(readout, x, y, indices);
    });
    this.committedPickTimer?.remove();
    this.committedPickTimer = this.time.delayedCall(900, () => {
      this.committedPickTimer = null;
      this.committedPicks = [];
      this.committedGraveReadout?.destroy();
      this.committedGraveReadout = null;
      if (!this.sys.isActive()) return;
      for (const perm of this.duel.state.battlefield) {
        const view = this.views.get(perm.iid);
        if (view?.active) this.syncTileCue(view, perm, view.scaleX);
      }
      this.syncFaceTargeting();
    });
  }

  private linkActionsFor(iid: number): LinkAction[] {
    if (this.pendingCasts || this.ended || this.replayMode) return [];
    return this.duel.legalActions(HUMAN).filter(
      (action): action is LinkAction => isLinkAction(action) && action.iid === iid,
    );
  }

  private beginLinkTargeting(iid: number): boolean {
    const actions = this.linkActionsFor(iid);
    if (actions.length === 0) return false;
    this.targetPicks = [];
    this.keyboardTarget = null;
    this.pendingCasts = actions;
    this.sync();
    return true;
  }

  /** Enumerate once per sync, rather than rebuilding the menu for each tile. */
  private refreshDutyActions(): void {
    this.dutyActionsBySource.clear();
    this.pumpActionsBySource.clear();
    this.dutyActionsState = this.duel.state;
    if (this.pendingCasts || this.ended || this.replayMode || !this.dutyActionsState.battlefield.some((source) => {
      if (source.controller !== HUMAN) return false;
      const card = def(CARD_DB, source.cardId);
      return card.activated !== undefined || (card.manaActivated?.length ?? 0) > 0;
    })) return;
    for (const action of this.duel.legalActions(HUMAN)) {
      if (action.type === 'activateMana') {
        const pumps = this.pumpActionsBySource.get(action.iid);
        if (pumps) pumps.push(action);
        else this.pumpActionsBySource.set(action.iid, [action]);
        continue;
      }
      if (action.type !== 'activate') continue;
      const actions = this.dutyActionsBySource.get(action.iid);
      if (actions) actions.push(action);
      else this.dutyActionsBySource.set(action.iid, [action]);
    }
  }

  /** Your pump actions on this creature right now (the Duty menu's rules: none while targeting, ended or replaying). */
  private boostActionsFor(iid: number): ManaPumpAction[] {
    if (this.pendingCasts || this.ended || this.replayMode) return [];
    if (this.dutyActionsState !== this.duel.state) return [];
    return this.pumpActionsBySource.get(iid) ?? [];
  }

  /** The line a tile's tooltip and inspect add about its state now: a Quest's chapter, a spent Provoked (1.9 A2.a). */
  private permanentNote(iid: number): string | null {
    const perm = this.duel.state.battlefield.find((p) => p.iid === iid);
    if (!perm) return null;
    const under = underNote((perm.under ?? []).map((card) => def(CARD_DB, card.cardId).name));
    if (under) return under;
    const { chapters } = def(CARD_DB, perm.cardId);
    if (chapters && perm.chapter) return `Chapter ${perm.chapter} of ${chapters.length}.`;
    return provokedSpent(def(CARD_DB, perm.cardId).abilities, perm.firedThisTurn) ? PROVOKED_SPENT_NOTE : null;
  }

  private activateActionsFor(iid: number): DutyAction[] {
    if (this.pendingCasts || this.ended || this.replayMode) return [];
    // Game.submit replaces its public state snapshot. Reject a menu from the
    // previous state while event animation defers sync; Undo also changes it.
    if (this.dutyActionsState !== this.duel.state) return [];
    return this.dutyActionsBySource.get(iid) ?? [];
  }

  private beginActivate(iid: number): boolean {
    const source = this.duel.state.battlefield.find((perm) => perm.iid === iid);
    if (!source || source.controller !== HUMAN || this.ended || this.replayMode) return false;
    const card = def(CARD_DB, source.cardId);
    const awaiting = this.duel.awaiting;
    if (activatedAbilitiesOf(card).length > 1 && awaiting.kind === 'main' && awaiting.player === HUMAN) {
      // A picker of greyed rows explains nothing: with no usable Duty, fall
      // through to the same blocked-reason notice a single-Duty permanent gets.
      if (!dutyChoices(card, iid, this.duel.legalActions(HUMAN)).some((choice) => choice.enabled)) return false;
      if (this.phoneChrome) {
        if (activatedAbilitiesOf(card).every((ability) => 'removeMarks' in ability.cost)) this.showPhoneMarkPick(card, iid);
        else this.showPhoneDutyPick(card, iid, null, false);
        return true;
      }
      this.dutyPicker = showDutyPicker(this, {
        card, touch: this.touch, choices: () => dutyChoices(card, iid, this.duel.legalActions(HUMAN)),
        choose: abilityIndex => {
          const choice = dutyChoices(card, iid, this.duel.legalActions(HUMAN))[abilityIndex];
          if (!choice?.enabled) return;
          this.closeEmpowerChooser();
          this.beginDutyActions(card, choice.actions);
        },
        cancel: () => this.closeEmpowerChooser(),
      });
      this.empowerChooser = this.dutyPicker.container;
      this.empowerChooserGuard.open([...this.overlayGuardTargets(), this.undoBtn]);
      return true;
    }
    const actions = this.activateActionsFor(iid);
    if (actions.length === 0) return false;
    this.beginDutyActions(card, actions);
    return true;
  }

  /** W-DutyPick: each Duty as a radio row under the card; the foot performs the picked one. */
  private showPhoneDutyPick(card: CardDef, iid: number, picked: number | null, redraw: boolean): void {
    const choices = dutyChoices(card, iid, this.duel.legalActions(HUMAN));
    const index = picked ?? choices.find((choice) => choice.enabled)?.abilityIndex ?? 0;
    const perform = () => {
      const choice = dutyChoices(card, iid, this.duel.legalActions(HUMAN))[index];
      if (!choice?.enabled) return;
      this.closeEmpowerChooser();
      this.beginDutyActions(card, choice.actions);
    };
    this.phoneChoice = {
      panel: {
        kind: 'choice', heading: 'Choose a Duty', source: this.phoneChoiceSource(card), text: null, box: null,
        caption: null, count: null, price: null, hint: null,
        options: choices.map((choice) => ({
          label: choice.line, cost: null, note: null, enabled: choice.enabled,
          mark: { kind: 'radio' as const, on: choice.abilityIndex === index },
          onTap: () => this.showPhoneDutyPick(card, iid, choice.abilityIndex, true),
        })),
      },
      foot: {
        left: { label: DUTY_CANCEL_LABEL, onTap: () => this.closeEmpowerChooser() },
        primary: { label: dutyActionLabel(activatedAbilitiesOf(card)[index]), enabled: choices[index]?.enabled ?? false, onTap: perform },
      },
    };
    this.showPhoneChoice(redraw);
    // Enter performs the picked Duty, as it confirms the desktop picker.
    this.dutyConfirm = perform;
  }

  /**
   * N-21: a creature whose abilities each spend a mark (Nüwa) lists them one
   * row each, with the mana it costs; a row goes straight to its targets or
   * confirm, and one it can't use now says why.
   */
  private showPhoneMarkPick(card: CardDef, iid: number): void {
    const perm = this.duel.state.battlefield.find((entry) => entry.iid === iid);
    const marks = perm?.plusOneCounters ?? 0;
    const choices = dutyChoices(card, iid, this.duel.legalActions(HUMAN));
    const pick = (index: number) => () => {
      const choice = dutyChoices(card, iid, this.duel.legalActions(HUMAN))[index];
      if (!choice?.enabled) return;
      this.closeEmpowerChooser();
      this.beginDutyActions(card, choice.actions);
    };
    const abilities = activatedAbilitiesOf(card);
    this.phoneChoice = {
      panel: {
        kind: 'choice', heading: null, source: null, text: null, box: null, caption: null,
        count: `${shortCardName(card.name)} · ${marks === 1 ? '1 mark' : `${marks} marks`}`,
        price: null, hint: null,
        options: choices.map((choice) => {
          const ability = abilities[choice.abilityIndex];
          const effect = choice.line.slice(choice.line.indexOf(': ') + 2);
          return {
            label: effect.replace(/\.$/, ''), cost: ability.cost.mana ?? null, enabled: choice.enabled, note: null,
            card: {
              def: card, detail: choice.enabled ? 'Remove a mark' : markAbilityBlockedReason(marks, ability.cost.mana),
              muted: !choice.enabled, dim: !choice.enabled, costLead: true,
            },
            onTap: pick(choice.abilityIndex),
          };
        }),
      },
      foot: { left: null, primary: { label: DUTY_CANCEL_LABEL, ghost: true, onTap: () => this.closeEmpowerChooser() }, wide: true },
    };
    this.showPhoneChoice(false);
  }

  private beginDutyActions(card: CardDef, actions: DutyAction[]): void {
    const ability = activatedAbilitiesOf(card)[actions[0].abilityIndex ?? 0];
    this.clearManaPlanPreview();
    if (!ability.targets?.length) this.showDutyConfirm(card, actions[0]);
    else this.beginTargetSelection(actions);
  }

  /** A phone's single-target pick is made and waiting on Cast. */
  private phoneRepick(step: { count: number }): boolean {
    return this.phone !== null && !this.targetPicksUnordered && step.count === 1 && this.targetPicks.length === 1;
  }

  /** Every target the first slot allows, whatever is picked. */
  private phoneSlotTargets(): TargetRef[] {
    const actions = (this.pendingCasts ?? []).filter((action): action is TargetSelectionAction => !isLinkAction(action));
    return targetSelectionStep(actions, [], false).targets;
  }

  private pendingTargetStep() {
    const actions = (this.pendingCasts ?? []).filter((action): action is TargetSelectionAction => !isLinkAction(action));
    return targetSelectionStep(actions, this.targetPicks, this.targetPicksUnordered);
  }

  private targetsNeedPicker(): boolean {
    const visible = new Set([...this.views].filter(([, view]) => view.active).map(([iid]) => iid));
    return dutyTargetsNeedPicker(this.targetRefsForInput(), visible);
  }

  private beginTargetSelection(actions: TargetSelectionAction[]): void {
    const action = actions[0];
    const cardId = action.type === 'activate'
      ? this.duel.state.battlefield.find(perm => perm.iid === action.iid)?.cardId : this.actionCardId(action);
    if (!cardId) return;
    const card = def(CARD_DB, cardId);
    const specs = action.type === 'activate' ? activatedAbilitiesOf(card)[action.abilityIndex ?? 0].targets ?? []
      : action.type === 'castSpell' && action.modes && card.modal ? modalTargetSpecs(card.modal, action.modes)
      : castTargetSpecsFor(card, action.type === 'castSpell' && action.retell === true,
        action.type === 'castSpell' && action.hauntlinked === true, action.type === 'castSpell' && action.empowered === true);
    this.targetPicks = [];
    this.keyboardTarget = null;
    const promoting = action.type === 'castSpell' && action.promoteFrom !== undefined;
    this.targetPicksUnordered = !promoting && specs.length === 1 && (specs[0].upTo !== undefined || specs[0].exactly !== undefined);
    this.targetsExact = !promoting && specs.length === 1 && specs[0].exactly !== undefined;
    this.pendingCasts = actions;
    this.sync();
    if (this.targetsNeedPicker()) this.showGravePicker(actions);
  }

  private confirmPendingTargets(): void {
    const actions = (this.pendingCasts ?? []).filter((action): action is TargetSelectionAction => !isLinkAction(action));
    const action = confirmedTargetSelection(this.duel.instanceState, CARD_DB, HUMAN, actions, this.targetPicks, this.targetPicksUnordered);
    if (!action) return;
    this.closeGravePicker(false);
    this.act(action);
  }

  private undoTargetSelection(): void {
    if (!this.pendingCasts || this.pendingSacrifice) return;
    this.targetPicks = removeLastTargetSelection(this.targetPicks);
    this.closeGravePicker(false);
    this.sync();
    if (this.targetsNeedPicker()) this.showGravePicker(this.pendingCasts.filter((a): a is TargetSelectionAction => !isLinkAction(a)));
  }

  private confirmTriggerTarget(ref: TargetRef): void {
    const action = confirmDeferredTarget(this.duel.instanceState, CARD_DB, HUMAN, ref);
    if (!action) return;
    this.closeGravePicker(false);
    this.act(action);
  }

  private cancelPendingTargeting(): void {
    const sacrifice = this.pendingSacrifice;
    this.pendingSacrifice = null;
    this.pendingCasts = null;
    this.targetPicks = [];
    this.keyboardTarget = null;
    this.closeGravePicker(false);
    this.sync();
    if (sacrifice) this.returnFromSacrificePicker(sacrifice.casts[0]);
  }

  /** Cancelling the fodder picker goes back to wherever the cast was chosen. */
  private returnFromSacrificePicker(cast: HandCastAction): void {
    // A graveyard cast (Whispers; Retell likewise) carries its GRAVEYARD index
    // in handIndex, so the hand path would act on an unrelated hand card.
    if (cast.whispers || cast.retell) {
      this.showZoneModal(HUMAN, 'graveyard');
      return;
    }
    const hand = this.duel.state.players[HUMAN].hand;
    const cardId = hand[cast.handIndex];
    if (cardId === undefined) return;
    const legal = this.duel.legalActions(HUMAN);
    const casts = handCastChoices(legal, hand, cast.handIndex);
    // Back to the chooser that led here. A Rite card with nothing to choose
    // opened the picker directly, so its cancel simply casts nothing.
    if (casts.length > 0) {
      this.showSacrificeCastChooser(def(CARD_DB, cardId), casts, this.handSkims(legal, cardId, cast.handIndex));
    }
  }

  private handSkims(legal: readonly Action[], cardId: string, handIndex: number): Extract<Action, { type: 'skim' }>[] {
    const hand = this.duel.state.players[HUMAN].hand;
    return legal
      .filter((l): l is Extract<Action, { type: 'skim' }> => l.type === 'skim' && hand[l.handIndex] === cardId)
      .map((skim) => ({ ...skim, handIndex }));
  }

  /**
   * Why a click on your own Duty permanent did nothing: in your Morning or
   * Afternoon, and in every response window (respond, end step, Hauntlink),
   * where a Duty is never usable. The attacker and blocker steps give the
   * click another meaning, so they stay silent.
   */
  private dutyBlockedReason(iid: number): string | null {
    return dutyBlockedCopy(this.dutyBlocker(iid));
  }

  /** The engine's own words for why this Duty can't be used in your decision now, or null. */
  private dutyBlocker(iid: number): string | null {
    const state = this.duel.state;
    const awaiting = state.awaiting;
    if (!('player' in awaiting) || awaiting.player !== HUMAN) return null;
    if (awaiting.kind !== 'main' && awaiting.kind !== 'respond' && awaiting.kind !== 'endStepWindow' &&
      awaiting.kind !== 'hauntlinkWindow') return null;
    const source = state.battlefield.find((perm) => perm.iid === iid);
    if (!source || source.controller !== HUMAN || !def(CARD_DB, source.cardId).activated) return null;
    const ownMainPhase = state.activePlayer === HUMAN && (state.step === 'main1' || state.step === 'main2');
    return dutyWindowReason(activatedBlockers(state, CARD_DB, HUMAN, source), ownMainPhase);
  }

  private previewDuty(iid: number): void {
    if (this.pendingCasts || this.ended || this.replayMode || this.empowerChooser || this.gravePicker) return;
    this.clearManaPlanPreview();
    const actions = this.activateActionsFor(iid);
    if (actions.length === 0) return;
    const source = this.duel.state.battlefield.find((perm) => perm.iid === iid)!;
    const cost = activatedAbilitiesOf(def(CARD_DB, source.cardId))[actions[0].abilityIndex ?? 0].cost.mana ?? { generic: 0, pips: {} };
    this.previewManaPlanForCost(cost, 0, iid, actions[0]);
  }

  /** Land cards no longer render individually; this preserves reveal destinations. */
  private syncLandPositions(battlefield: readonly Permanent[]): void {
    this.landPositions = new Map();
    for (const player of [AI, HUMAN] as const) {
      const cardIds = [...new Set(
        battlefield
          .filter((p) => p.controller === player && isType(def(CARD_DB, p.cardId), 'land'))
          .map((p) => p.cardId),
      )].sort((a, b) => this.compareLandZoneCards(def(CARD_DB, a), def(CARD_DB, b)));
      const anchor = player === AI ? this.L.oppManaStrip : this.L.myManaStrip;
      for (let i = 0; i < cardIds.length; i++) {
        const x = player === AI
          ? anchor.x0 - (cardIds.length - 1 - i) * anchor.step
          : anchor.x0 + i * anchor.step;
        this.landPositions.set(`${player}:${cardIds[i]}`, { x, y: anchor.cy });
      }
    }
  }

  private battlefieldLands(player: PlayerId): Permanent[] {
    return this.duel.state.battlefield.filter(
      (p) => p.controller === player && isType(def(CARD_DB, p.cardId), 'land'),
    );
  }

  private isReserveDuel(): boolean {
    return this.reserveFormatsEnabled && this.duel.state.players[HUMAN].landReserve !== undefined;
  }

  private reserveLandAction(index: number): Extract<Action, { type: 'playLand' }> | undefined {
    return this.duel.legalActions(HUMAN).find(
      (action): action is Extract<Action, { type: 'playLand' }> =>
        action.type === 'playLand' && action.handIndex === -1 && action.reserveIndex === index,
    );
  }

  /** Compact public reserve piles. The existing modal remains the land chooser. */
  private syncReservePiles(): void {
    const publicView = this.duel.viewFor(HUMAN);
    const reserves: [readonly string[], readonly string[]] = [
      publicView.you.landReserve ?? [],
      publicView.opp.landReserve ?? [],
    ];
    this.reservePositions = new Map();
    for (const player of [HUMAN, AI] as const) {
      const reserve = reserves[player];
      const layout = player === HUMAN ? this.L.reservePiles.human : this.L.reservePiles.opponent;
      const pile = player === HUMAN ? this.myReservePile : this.oppReservePile;
      pile.setVisible(!this.phone).setCount(reserve.length);
      // The one always-on reminder that the drop is still there. It reads "1"
      // because you may play exactly one land, however many the chest holds.
      if (player === HUMAN) pile.setAlert(this.landDropAvailable() ? 1 : 0);
      reserve.forEach((_, index) => {
        this.reservePositions.set(`${player}:${index}`, {
          x: layout.x,
          y: layout.y,
          scale: layout.cardScale,
          angle: 0,
        });
      });
    }
  }

  /** Public command-zone cards live in their owners' portrait-facing gaps. */
  private syncDarlingZones(): void {
    const publicView = this.duel.viewFor(HUMAN);
    const castActions = this.darlingCastActions();
    const payDownAction = !this.pendingCasts ? this.duel.legalActions(HUMAN).find(
      (action): action is Extract<Action, { type: 'payDownDarlingTax' }> => action.type === 'payDownDarlingTax',
    ) : undefined;
    const zones: [string | null | undefined, string | null | undefined] = [
      publicView.you.darlingZone,
      publicView.opp.darlingZone,
    ];
    const taxes = [publicView.you.darlingTax ?? 0, publicView.opp.darlingTax ?? 0] as const;
    const signature = [
      zones[HUMAN] ?? '', taxes[HUMAN], publicView.you.darlingCastable === true, castActions.length,
      payDownAction ? 'pay' : '', this.pendingCasts ? 'targeting' : '', zones[AI] ?? '', taxes[AI],
    ].join('\u0001');
    if (this.previousDarlingZoneSignature === signature) return;
    this.previousDarlingZoneSignature = signature;
    for (const view of this.darlingZoneViews) {
      view.disableInput();
      if (view.active) view.destroy();
    }
    for (const object of this.darlingZoneDecor) if (object.active) object.destroy();
    this.darlingZoneViews = [];
    this.darlingZoneDecor = [];
    this.darlingZoneControls = [];
    this.darlingZonePositions = new Map();

    for (const player of [HUMAN, AI] as const) {
      const cardId = zones[player];
      if (!cardId || !CARD_DB[cardId]) continue;
      const layout = player === HUMAN ? this.L.darlingZone.human : this.L.darlingZone.opponent;
      const d = def(CARD_DB, cardId);
      const tax = taxes[player];
      const variant = player === HUMAN ? displayVariantFor(Services.save.data, cardId) : undefined;
      const castable = player === HUMAN && castActions.length > 0 && !this.pendingCasts;
      // The phone's zone is a thumbnail at the strip's end; a tap opens the card.
      const zoneScale = this.phone ? PHONE_DARLING_H / CARD_H : 0.2;
      const view = new CardView(this, layout.x, layout.y)
        .setScale(zoneScale)
        .setDepth(8)
        .setAlpha(player === AI ? 0.82 : castable ? 1 : 0.72);
      view.setCard(d, { fx: 'none', variant, fullArt: variant?.fullArt === true });
      this.darlingZoneViews.push(view);
      this.darlingZonePositions.set(player, { x: layout.x, y: layout.y, scale: zoneScale, angle: 0 });
      const label = this.add.text(layout.labelX, layout.labelY, player === HUMAN ? 'Darling' : "Opponent's Darling", {
        fontFamily: theme.fonts.ui,
        fontSize: `${theme.type.micro}px`,
        fontStyle: theme.weight.w700,
        color: player === HUMAN ? theme.colors.gold : theme.colors.muted,
      }).setOrigin(0.5).setDepth(9).setVisible(!this.phone);
      this.darlingZoneDecor.push(label);
      if (player === HUMAN && currentAccessibility().textScale > 1) {
        this.undoBtn.setY(Math.min(this.L.undo.y, label.getBounds().top - 6 - this.undoBtn.height / 2));
      }
      if (tax > 0) {
        const chip = this.add.text(layout.taxX, layout.taxY, `+${tax}`, {
          fontFamily: theme.fonts.ui,
          fontSize: `${theme.type.micro}px`,
          fontStyle: theme.weight.w700,
          color: theme.colors.gold,
          backgroundColor: theme.colors.panelFill,
          padding: { x: 5, y: 2 },
        }).setOrigin(layout.taxOriginX, 0.5).setDepth(10);
        if (this.phone) {
          // Larger text widens the chip; it stays inside its half, clear of the column's End turn.
          const half = player === HUMAN ? this.phone.myHalf : this.phone.oppHalf;
          chip.setX(Math.min(chip.x, half.x + half.width - 4 - chip.width / 2));
        } else if (theme.type.micro > theme.typeBase.micro) {
          const nameBounds = label.getBounds();
          chip.setX(player === HUMAN
            ? Math.max(layout.taxX, nameBounds.right + 6 + chip.width / 2)
            : Math.min(layout.taxX, nameBounds.left - 6));
        }
        this.darlingZoneDecor.push(chip);
      }
      if (player !== HUMAN) continue;

      const totalCost = d.cost ? { ...d.cost, generic: d.cost.generic + tax } : null;
      if (castable && totalCost) {
        const castCopy = this.add.container(layout.castX, layout.castY).setDepth(10);
        const rendered = renderManaText(this, castCopy, 0, 0, `Cast ${manaCostText(totalCost)}`, {
          fontFamily: theme.fonts.ui,
          fontSize: `${theme.type.micro}px`,
          fontStyle: theme.weight.w700,
          color: theme.colors.gold,
          resolution: 2,
        });
        rendered.text.setOrigin(0.5);
        rendered.reflow();
        const background = this.add.graphics();
        const width = rendered.text.width + 8;
        const height = rendered.text.height + 2;
        background
          .fillStyle(colorInt(theme.colors.panelFill), 0.94)
          .fillRoundedRect(-width / 2, -height / 2, width, height, theme.radius.control)
          .lineStyle(1, colorInt(theme.colors.panelStroke), theme.alpha.chrome)
          .strokeRoundedRect(-width / 2, -height / 2, width, height, theme.radius.control);
        castCopy.addAt(background, 0);
        this.darlingZoneDecor.push(castCopy);
      }
      view.enableInput();
      // The phone's thumbnail is smaller than a touch target; its zone (in card space) is not.
      if (this.phone) view.inputZone?.setSize(Math.max(CARD_W, 44 / zoneScale), Math.max(CARD_H, 44 / zoneScale));
      this.zoom.attach(view, d, variant);
      view.on('pointerover', (pointer: Phaser.Input.Pointer) => {
        if (!pointer.wasTouch && castable) this.previewDarlingManaPlan(castActions);
      });
      view.on('pointerout', () => this.clearManaPlanPreview());
      view.on('pointerup', (pointer: Phaser.Input.Pointer) => {
        if (pointer.wasTouch || pointer.rightButtonReleased() || this.pendingCasts) return;
        if (castable) this.startDarlingCast(castActions);
        else this.showInspect(d, variant);
      });
      view.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        if (pointer.button === 2 && !this.pendingCasts) this.showInspect(d, variant);
      });
      attachTouchGestures(this, view, {
        card: d,
        variant,
        onTap: () => {
          if (this.pendingCasts) return;
          if (castable) this.startDarlingCast(castActions);
          else this.showInspect(d, variant);
        },
      });
      if (payDownAction) {
        const payDown = themedButton(this, layout.payDownX, layout.payDownY, 'Ease tax 4', {
          variant: 'emphasis',
          size: 'sm',
          minWidth: 106,
          onTap: () => this.act(payDownAction),
        });
        payDown.container.setDepth(10);
        this.darlingZoneDecor.push(payDown.container);
        this.darlingZoneControls.push(payDown.inputZone);
      }
    }
  }

  private darlingCastActions(): DarlingCastAction[] {
    if (!this.isHumanTurnDecision()) return [];
    return this.duel.legalActions(HUMAN).filter(
      (action): action is DarlingCastAction => action.type === 'castDarling',
    );
  }

  /**
   * "What can I cast" pips: for each color, how many of a player's untapped
   * mana sources could produce it right now (engine manaSources — public
   * info for BOTH players: untapped lands are on the battlefield; a flexible
   * source counts toward every color it can make, so the pips read
   * availability per color, not a summed total). The strips sit on the old land
   * lanes and open the public battlefield-land breakdown.
   */
  private syncManaPips(): void {
    const signature = ([HUMAN, AI] as const)
      .map((player) =>
        manaSources(this.duel.state, CARD_DB, player)
          .map((source) => source.colors.join(''))
          .sort()
          .join(','),
      )
      .join('|');
    const changed = this.previousManaSignature !== null && this.previousManaSignature !== signature;
    this.previousManaSignature = signature;
    for (const o of this.manaPips) o.destroy();
    for (const zone of this.manaStripZones) zone.destroy();
    this.manaPips = [];
    this.manaStripZones = [];
    if (this.phoneChrome) {
      this.phoneChrome.setMana('mine', this.manaSlots(HUMAN));
      this.phoneChrome.setMana('opp', this.manaSlots(AI));
      return;
    }
    this.buildManaRow(
      HUMAN,
      this.L.myManaStrip.x0,
      this.L.myManaStrip.cy,
      this.L.myManaStrip.step,
      this.L.myManaStrip.pipSize,
      'left',
    );
    this.buildManaRow(
      AI,
      this.L.oppManaStrip.x0,
      this.L.oppManaStrip.cy,
      this.L.oppManaStrip.step,
      this.L.oppManaStrip.pipSize,
      'right',
    );
    if (changed && this.motionLevel() === 'full') {
      // Fade back to each pip's own base alpha — ×0 pips stay dimmed.
      for (const pip of this.manaPips) {
        const base = (pip.getData('baseAlpha') as number | undefined) ?? 1;
        pip.setAlpha(0.4 * base);
        this.tweens.add({ targets: pip, alpha: base, duration: 120, ease: 'Quad.easeOut' });
      }
    }
  }

  /** One slot per producible-colour set, `untapped/total`; a faint 0/0 colourless slot when there are none. */
  private manaSlots(player: PlayerId): PhoneManaSlot[] {
    // Group sources by their exact producible-color set: mono sources
    // aggregate per color, while a flexible source (dual land, the rainbow
    // artifact) is ONE bead with a split pip and its own untapped/total count.
    // Crediting a dual to every color it can make read as extra mana — one
    // W/G land showed "W 1/1 G 1/1" (user-reported 2026-07-12). Signatures
    // are normalized to WUBRG order: card data declares duals in mixed order
    // (duals.ts ['W','G'] vs celtic-fae ['G','W']), and the same color PAIR
    // must group into one bead, not two mirror-image ones.
    const counts = new Map<string, number>();
    for (const src of manaSources(this.duel.state, CARD_DB, player)) {
      const sig = this.manaSourceSignature(src.colors);
      counts.set(sig, (counts.get(sig) ?? 0) + 1);
    }
    // Per-set TOTALS over every battlefield mana source, tapped included
    // (lands + mana creatures): the readout is `untapped/total`, so the foe's
    // growing capacity stays visible even while they're tapped out — a plain
    // untapped count read as "the CPU's mana never goes up", and a tapped-out
    // color must dim to 0/N rather than vanish (user-reported 2026-07-10).
    const totals = new Map<string, number>();
    for (const perm of this.duel.state.battlefield) {
      if (perm.controller !== player) continue;
      const colors = def(CARD_DB, perm.cardId).manaAbility ?? [];
      if (colors.length === 0) continue;
      const sig = this.manaSourceSignature(colors);
      totals.set(sig, (totals.get(sig) ?? 0) + 1);
    }
    // Worst case a deck can reach ~8 signatures (5 basic colors + duals + the
    // rainbow artifact) and the row grows past its tuned 5-slot width —
    // accepted edge: real decks run 2-3 colors and the strip stays a strip.
    const sigs = [...totals.keys()].sort((a, b) => this.compareManaSourceSignatures(a, b));

    // No sources at all yet: a faint colorless 0/0 placeholder keeps the
    // counter region visible (and clickable) from turn 0, so its first real
    // update happens in place instead of materializing mid-reveal.
    return sigs.length
      ? sigs.map((sig) => ({
          texture:
            sig.length === 1
              ? `pip-${sig}`
              : ensureSplitPip(this, sig.split('') as Color[]),
          untapped: counts.get(sig) ?? 0,
          total: totals.get(sig) ?? 0,
        }))
      : [{ texture: 'pip-C', untapped: 0, total: 0 }];
  }

  /** One aligned pip row plus one safe click Zone rebuilt with the pips. */
  private buildManaRow(
    player: PlayerId,
    xAnchor: number,
    cy: number,
    step: number,
    pipSize: number,
    align: 'left' | 'right',
  ): void {
    const slots = this.manaSlots(player);
    let minX = xAnchor - 22;
    let maxX = xAnchor + 22;
    const countTexts = slots.map((slot) => this.add
      .text(0, cy, `${slot.untapped}/${slot.total}`, {
        fontFamily: theme.fonts.ui,
        fontSize: `${duelHudType(13, 'label')}px`,
        fontStyle: '600',
        color: slot.untapped > 0 ? theme.colors.body : theme.colors.muted,
        resolution: 2,
      })
      .setOrigin(0, 0.5)
      .setDepth(4)
      .setData('baseAlpha', 1));
    // The tuned pitch holds at 100%; larger text widens it so a count never
    // prints over the next pip (2026-10-08 UI review).
    const pitch = manaStripPitch(step, pipSize, Math.max(...countTexts.map((t) => t.width)));
    slots.forEach((slot, i) => {
      const x = align === 'right'
        ? xAnchor - (slots.length - 1 - i) * pitch
        : xAnchor + i * pitch;
      const baseAlpha = slot.untapped > 0 ? 1 : 0.45;
      const pip = this.add
        .image(x, cy, slot.texture)
        .setDisplaySize(pipSize, pipSize)
        .setDepth(4)
        .setAlpha(baseAlpha)
        .setData('baseAlpha', baseAlpha);
      const countText = countTexts[i]!.setX(x + pipSize * 0.64);
      minX = Math.min(minX, x - pipSize / 2);
      maxX = Math.max(maxX, x + pipSize / 2, countText.x + countText.width);
      this.manaPips.push(pip);
      this.manaPips.push(countText);
    });
    if (player === HUMAN) {
      this.myManaRowEndX = xAnchor + slots.length * pitch;
      this.myManaPitch = pitch;
    }
    const width = Math.max(44, maxX - minX);
    const zone = this.add
      .zone((minX + maxX) / 2, cy, width, 44)
      .setDepth(4)
      .setInteractive({ useHandCursor: true });
    inflateHitArea(zone, width, 44);
    zone.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (p.rightButtonReleased()) return;
      this.onPileTap(player === HUMAN ? this.myReservePile : this.oppReservePile, () => this.showLandsModal(player));
    });
    this.manaStripZones.push(zone);
  }

  /**
   * One-line `{W} 2/3`-style untapped/total summary of your mana sources,
   * grouped exactly like the board strip (mono per color, flexible sources
   * as their own multi-pip bead). Rendered by ZoneContentsModal's subtitle.
   */
  private untappedManaSubtitle(player: PlayerId = HUMAN): string {
    const counts = new Map<string, number>();
    for (const src of manaSources(this.duel.state, CARD_DB, player)) {
      const sig = this.manaSourceSignature(src.colors);
      counts.set(sig, (counts.get(sig) ?? 0) + 1);
    }
    const totals = new Map<string, number>();
    for (const perm of this.duel.state.battlefield) {
      if (perm.controller !== player) continue;
      const colors = def(CARD_DB, perm.cardId).manaAbility ?? [];
      if (colors.length === 0) continue;
      const sig = this.manaSourceSignature(colors);
      totals.set(sig, (totals.get(sig) ?? 0) + 1);
    }
    if (totals.size === 0) return 'Untapped mana · none';
    const parts = [...totals.keys()]
      .sort((a, b) => this.compareManaSourceSignatures(a, b))
      .map((sig) => {
        const pips = [...sig].map((c) => `{${c}}`).join('');
        return `${pips} ${counts.get(sig) ?? 0}/${totals.get(sig)}`;
      });
    return `Untapped mana · ${parts.join('   ')}`;
  }

  private manaSourceSignature(colors: readonly ManaColor[]): string {
    return [...colors]
      .sort((a, b) => COLOR_SORT.indexOf(a) - COLOR_SORT.indexOf(b))
      .join('');
  }

  private compareManaSourceSignatures(a: string, b: string): number {
    return (
      a.length - b.length ||
      COLOR_SORT.indexOf(a[0] as ManaColor) - COLOR_SORT.indexOf(b[0] as ManaColor) ||
      a.localeCompare(b)
    );
  }

  /** Remove static auto-tap markers without touching any board or engine state. */
  private clearManaPlanPreview(): void {
    for (const mark of this.manaPlanMarks) {
      this.tweens.killTweensOf(mark);
      if (mark.active) mark.destroy();
    }
    this.manaPlanMarks = [];
  }

  /**
   * Desktop hover preview of the exact auto-tap plan. `solveMana` is a pure
   * read of GameState and contains no RNG calls, so the live state is safe to
   * inspect directly. X spells mirror onHandClick by previewing their max X.
   */
  private previewManaPlan(handIndex: number): void {
    if (this.pendingSacrifice) return;
    const hand = this.duel.state.players[HUMAN].hand;
    const cardId = hand[handIndex];
    if (!cardId) return;
    const card = def(CARD_DB, cardId);
    if (isType(card, 'land') || !card.cost) return;
    const casts = handCastChoices(this.duel.legalActions(HUMAN), hand, handIndex);
    if (casts.length === 0) return;
    // A full-price cast previews normally; a Tithe-only cast previews its
    // enumerated cost until the player chooses the actual fodder.
    const cast = casts.find((action) => !action.tithe && !action.empowered) ?? casts[0];
    const cost = castActionCost(this.duel.instanceState, CARD_DB, HUMAN, cast);
    if (!cost) return;
    const extraGeneric = casts.reduce((best, cast) => Math.max(best, cast.x ?? 0), 0);
    this.previewManaPlanForCost(cost, extraGeneric, undefined, extraGeneric > 0 ? { ...cast, x: extraGeneric } : cast);
  }

  /** Darling hover uses this same auto-tap marker path with tax folded into generic cost. */
  private previewDarlingManaPlan(casts: readonly DarlingCastAction[]): void {
    const cardId = this.duel.viewFor(HUMAN).you.darlingZone;
    if (!cardId) return;
    const card = def(CARD_DB, cardId);
    if (!card.cost) return;
    const tax = this.duel.viewFor(HUMAN).you.darlingTax ?? 0;
    const extraGeneric = casts.reduce((best, cast) => Math.max(best, cast.x ?? 0), 0);
    const cast = casts.find((action) => !action.tithe) ?? casts[0];
    this.previewManaPlanForCost({ ...card.cost, generic: card.cost.generic + tax }, extraGeneric, undefined,
      cast && !cast.tithe ? (extraGeneric > 0 ? { ...cast, x: extraGeneric } : cast) : undefined);
  }

  private previewManaPlanForCost(
    cost: NonNullable<CardDef['cost']>, extraGeneric = 0, dutySourceIid?: number, action?: Action,
  ): void {
    this.clearManaPlanPreview();
    if (this.touch || this.ended || this.pendingCasts || this.carry) return;
    // The same plan act() will send, so the markers never show other lands.
    const plan = (action && this.keepingPlanFor(action)) ?? solveMana(this.duel.state, CARD_DB, HUMAN, cost, extraGeneric);
    if (!plan) return;

    const landSignatures = [
      ...new Set(
        this.duel.state.battlefield
          .filter((perm) => perm.controller === HUMAN)
          .map((perm) => def(CARD_DB, perm.cardId).manaAbility ?? [])
          .filter((colors) => colors.length > 0)
          .map((colors) => this.manaSourceSignature(colors)),
      ),
    ].sort((a, b) => this.compareManaSourceSignatures(a, b));
    const planned = new Map<
      string,
      { x: number; y: number; count: number; kind: 'land' | 'card' }
    >();

    for (const iid of dutySourceIid === undefined ? plan : [...plan, dutySourceIid]) {
      const perm = this.duel.state.battlefield.find((candidate) => candidate.iid === iid);
      if (!perm) continue;
      const source = def(CARD_DB, perm.cardId);
      if (isType(source, 'land')) {
        const signature = this.manaSourceSignature(source.manaAbility ?? []);
        const slot = landSignatures.indexOf(signature);
        if (slot < 0) continue;
        const key = `land:${signature}`;
        const previous = planned.get(key);
        if (previous) previous.count++;
        else {
          planned.set(key, {
            x: this.L.myManaStrip.x0 + slot * this.myManaPitch,
            y: this.L.myManaStrip.cy,
            count: 1,
            kind: 'land',
          });
        }
        continue;
      }

      const view = this.views.get(iid);
      if (!view?.active) continue;
      planned.set(`card:${iid}`, {
        x: view.x + (TILE_W * Math.abs(view.scaleX)) / 2 - 8,
        y: view.y - (TILE_H * Math.abs(view.scaleY)) / 2 + 8,
        count: 1,
        kind: 'card',
      });
    }

    for (const marker of planned.values()) {
      const radius = marker.kind === 'land' ? this.L.myManaStrip.pipSize / 2 + 5 : 7;
      const pip = this.add
        .circle(marker.x, marker.y, radius, colorInt(theme.colors.gold), 0.08)
        .setStrokeStyle(2, colorInt(theme.colors.gold), 0.95)
        .setDepth(theme.depth.hudLabel);
      this.manaPlanMarks.push(pip);
      if (marker.kind === 'land' && marker.count > 1) {
        this.manaPlanMarks.push(
          this.add
            .text(marker.x + radius - 1, marker.y - radius + 1, `${marker.count}`, {
              fontFamily: theme.fonts.ui,
              fontSize: `${theme.type.micro}px`,
              fontStyle: theme.weight.w700,
              color: theme.colors.goldHover,
              backgroundColor: theme.colors.panelFill,
              padding: { x: 2, y: 0 },
              resolution: 2,
            })
            .setOrigin(0.5)
            .setDepth(theme.depth.hudLabel + 1),
        );
      }
    }
  }

  /**
   * The condition chip on a hand card (Sworn, Hoard, a Quest): a filled check
   * or an open ring, and the words. A child of the card, so it tilts and lifts with it; its sizes are
   * divided by the card's scale so the words draw at the caption size.
   */
  private addConditionChip(view: CardView, chip: HandConditionChip, scale: number): void {
    const k = 1 / scale;
    const text = this.add.text(0, 0, chip.label, {
      fontFamily: theme.fonts.ui, fontSize: `${theme.type.caption * k}px`, fontStyle: theme.weight.w700,
      color: chip.active ? theme.colors.gold : theme.colors.body, resolution: 2,
    }).setOrigin(0, 0.5).setData('a11yFitToBox', true);
    const r = 5 * k;
    const padX = 6 * k;
    const h = 20 * k;
    const w = padX + r * 2 + 5 * k + text.width + padX;
    // Inside the art window's top-left corner: the left edge is the part of a
    // fanned card its right-hand neighbour never covers.
    const x = CARD_FACE.art.x + 6;
    const y = CARD_FACE.art.y + 6;
    const plate = this.add.graphics()
      .fillStyle(theme.graphics.panelFill, 0.92).fillRoundedRect(x, y, w, h, h / 2)
      .lineStyle(1.5 * k, colorInt(chip.active ? theme.colors.gold : theme.colors.muted), 1)
      .strokeRoundedRect(x, y, w, h, h / 2);
    const cx = x + padX + r;
    const cy = y + h / 2;
    const mark = this.add.graphics().lineStyle(1.5 * k, colorInt(chip.active ? theme.colors.gold : theme.colors.muted), 1);
    if (chip.active) {
      mark.fillStyle(colorInt(theme.colors.gold), 1).fillCircle(cx, cy, r);
      mark.lineStyle(1.6 * k, theme.graphics.panelFill, 1).beginPath()
        .moveTo(cx - r * 0.5, cy).lineTo(cx - r * 0.1, cy + r * 0.45).lineTo(cx + r * 0.55, cy - r * 0.4).strokePath();
    } else {
      mark.strokeCircle(cx, cy, r);
    }
    text.setPosition(cx + r + 5 * k, cy);
    view.add([plate, mark, text]);
  }

  /** The coin flip and the mulligans: nobody's board yet, so the phone shows no empty board frames. */
  private phoneOpening(): boolean {
    return this.phoneCoin !== null || ['choosePlayDraw', 'mulligan', 'bottomCards'].includes(this.duel.awaiting.kind);
  }

  private syncHand(): void {
    this.clearManaPlanPreview();
    if (this.phoneChrome) {
      this.phoneChrome.setBoardVisible(!this.phoneOpening());
      // The result band takes the board's middle; the turn line stays hidden under it.
      if (this.phoneResult) this.phoneChrome.setTurnLineVisible(false);
      this.syncPhoneHand(this.phoneChrome);
      return;
    }
    const hand = this.duel.state.players[HUMAN].hand;
    const retained = new Map<string, number>();
    for (const cardId of hand) retained.set(cardId, (retained.get(cardId) ?? 0) + 1);
    for (const { cardId, view } of this.renderedHand) {
      const count = retained.get(cardId) ?? 0;
      if (count > 0) {
        retained.set(cardId, count - 1);
        view.destroy();
      } else {
        // A lesson's lock can wake this card again as it leaves. Unhooked, it
        // can't be hovered out of its exit and left on the table, or played.
        view.disableInput();
        for (const event of ['pointerover', 'pointerout', 'pointerdown', 'pointerup']) view.off(event);
        if (this.motionLevel() === 'full' && view.active) {
          this.tweens.killTweensOf(view);
          this.tweens.add({
            targets: view,
            y: view.y - 18,
            alpha: 0,
            duration: CARD_TRAVEL_MOTION.handExit.duration,
            ease: CARD_TRAVEL_MOTION.handExit.ease,
            onComplete: () => { if (view.active) view.destroy(); },
            onStop: () => { if (view.active) view.destroy(); },
          });
        } else view.destroy();
      }
    }
    this.handViews = [];
    this.renderedHand = [];
    this.handPoses = new Map();
    for (const o of this.handDecor) o.destroy();
    this.handDecor = [];
    const legal = this.isHumanTurnDecision() ? this.duel.legalActions(HUMAN) : [];
    const playableIdx = new Set<number>();
    for (const l of legal) {
      if (l.type === 'playLand' || l.type === 'castSpell' || l.type === 'skim') {
        if (l.type === 'castSpell' && (l.retell === true || l.whispers === true)) continue;
        // dedupe means only first copy is listed; mark all copies of that card
        const cardId = hand[l.handIndex];
        hand.forEach((c, i) => {
          if (c === cardId) playableIdx.add(i);
        });
      }
    }
    // The 1a hand fan: pure fanLayout math (span-fit spacing + a gentle
    // rotation arc — edges rotate outward and drop below the center baseline).
    // Rules text is small at rest but the full read is one hover (hovering
    // straightens + enlarges the card) or a right-click inspect. The arc is
    // nearly flat: a card's cost sits at its bottom left, and a deeper drop or
    // tilt pushes it off the canvas floor on the outer cards of a full hand.
    const n = hand.length;
    const fan = fanLayout(n, {
      span: this.touch ? HAND_SPAN_TOUCH : HAND_SPAN_MOUSE,
      cardW: CARD_W,
      baseScale: 0.44,
      smallScale: 0.4,
      shrinkBelowSpacing: 80,
      anglePerCardDeg: 1.5,
      arcDrop: 6,
    });
    const scale = fan.scale;
    // Anchor the fan's center baseline just above the canvas floor.
    const restY = HAND_FLOOR_Y - (CARD_H * scale) / 2;
    // Auto-organize the hand for readability (land → lowest cost → like colors
    // together) WITHOUT touching the engine's canonical hand array: `order` is a
    // permutation of hand indices giving the left-to-right display order. `pos`
    // is the fan slot / depth (visual), `handIdx` is the true engine index used
    // for legality + clicks — the two are no longer the same. (handSort.ts)
    const order = handDisplayOrder(hand, CARD_DB);
    const swornNow = isSwornActive(this.duel.state.battlefield, CARD_DB, HUMAN);
    const previousRemaining = new Map<string, number>();
    if (this.previousHand) {
      for (const cardId of this.previousHand) previousRemaining.set(cardId, (previousRemaining.get(cardId) ?? 0) + 1);
    }
    order.forEach((handIdx, pos) => {
      const cardId = hand[handIdx];
      const slot = fan.slots[pos];
      const x = BOARD_CENTER_X + slot.dx;
      const y = restY + slot.dy;
      const d = def(CARD_DB, cardId);
      const landStyle = this.humanLandStyleFor(cardId);
      const ownedVariant = displayVariantFor(Services.save.data, cardId);
      const view = new CardView(this, x, y);
      view.setScale(scale);
      view.setAngle(slot.angleDeg);
      view.setCard(d, {
        fx: 'none',
        variant: ownedVariant,
        fullArt: ownedVariant?.fullArt === true,
        landStyle,
      });
      view.setDepth(theme.depth.hand + pos);
      const chip = swornChip(d, swornNow) ?? conditionChip(d, this.duel.state, CARD_DB, HUMAN);
      if (chip) this.addConditionChip(view, chip, scale);
      const playable = playableIdx.has(handIdx);
      const priorCount = previousRemaining.get(cardId) ?? 0;
      const entered = this.previousHand !== null && priorCount === 0;
      if (priorCount > 0) previousRemaining.set(cardId, priorCount - 1);
      let dot: Phaser.GameObjects.Arc | null = null;
      if (playable) {
        // castable-now affordance, driven by engine legalActions (same source
        // of truth as the playable click handling below)
        dot = this.add
          .circle(x, y - (CARD_H * scale) / 2 - 9, 4, 0xffd166, 1)
          .setStrokeStyle(3, 0xffe9a0, 0.35)
          .setDepth(39);
        this.handDecor.push(dot);
      } else {
        view.setAlpha(0.75);
      }
      view.enableInput();
      // Hover feedback is mouse-only: touch fires pointerover on finger-down,
      // which must not lift the card (the gesture binder's pressed-state
      // lift/dim replaces it — plan §1.3 hover-suppression row).
      // Anchor the raised pose's BOTTOM to the resting pose's bottom
      // (floor + dy): if the hover zone did not contain the rest zone's lower
      // edge, a pointer in the uncovered band would be orphaned by the lift —
      // pointerout fires, the card drops back under the pointer, and the fan
      // flickers on every mouse move (confirmed adversarial finding; worst at
      // the 0.52 shrink scale, a 22px band).
      const hoverY = HAND_FLOOR_Y + slot.dy - (CARD_H * scale * 1.15) / 2;
      view.on('pointerover', (p: Phaser.Input.Pointer) => {
        if (p.wasTouch) return;
        if (playable && !isType(d, 'land')) this.previewManaPlan(handIdx);
        // Straighten + gentle lift — the resting card is already readable,
        // and the full-detail read is the CardZoomPreview.
        this.tweens.killTweensOf(view);
        // killTweensOf can murder the draw fly-in's ALPHA tween mid-flight,
        // freezing the copy at an arbitrary fade (user report 2026-08-01:
        // identical copies at different opacities). Re-assert the truth.
        view.setAlpha(playable ? 1 : 0.75);
        view.setDepth(theme.depth.handHover);
        if (this.motionLevel() !== 'full') {
          view.setScale(scale * 1.15).setAngle(0).setY(hoverY);
          dot?.setVisible(false);
          return;
        }
        this.tweens.add({
          targets: view, scaleX: scale * 1.15, scaleY: scale * 1.15, angle: 0, y: hoverY,
          duration: 100, ease: 'Quad.easeOut',
        });
        dot?.setVisible(false);
      });
      view.on('pointerout', (p: Phaser.Input.Pointer) => {
        if (p.wasTouch) return;
        this.clearManaPlanPreview();
        this.tweens.killTweensOf(view);
        // Same alpha re-assert as pointerover: the kill may have orphaned
        // the draw fly-in's fade.
        view.setAlpha(playable ? 1 : 0.75);
        view.setDepth(theme.depth.hand + pos);
        if (this.motionLevel() !== 'full') {
          view.setScale(scale).setAngle(slot.angleDeg).setY(y);
          dot?.setVisible(true);
          return;
        }
        this.tweens.add({
          targets: view, scaleX: scale, scaleY: scale, angle: slot.angleDeg, y,
          duration: 100, ease: 'Quad.easeOut',
        });
        dot?.setVisible(true);
      });
      view.on('pointerup', (p: Phaser.Input.Pointer) => {
        if (p.wasTouch) return; // touch casts only via a classified tap
        if (!p.rightButtonReleased()) this.onHandClick(handIdx);
      });
      view.on('pointerdown', (p: Phaser.Input.Pointer) => {
        this.clearManaPlanPreview();
        // p.button (initiating button of THIS press), not the live
        // rightButtonDown() bitmask — a chorded left press while the right
        // button is held must act as a left click, not open inspect.
        if (p.button === 2 && !this.pendingCasts) this.showInspect(d, ownedVariant, landStyle);
      });
      // Touch: tap = exactly onHandClick; long-press = sticky preview whose
      // release never casts; drags across the fan die in the classifier.
      attachTouchGestures(this, view, {
        card: d,
        variant: ownedVariant,
        landStyle,
        pressLift: 12,
        onTap: () => this.onHandClick(handIdx),
      });
      this.zoom.attach(view, d, ownedVariant, landStyle);
      this.handViews.push(view);
      this.renderedHand.push({ cardId, view, playable });
      this.handPoses.set(handIdx, { x, y, scale, angle: slot.angleDeg });
      if (entered && this.motionLevel() === 'full') {
        view.setAlpha(CARD_TRAVEL_MOTION.drawToHand.destinationPreviewAlpha);
        if (dot) dot.setAlpha(CARD_TRAVEL_MOTION.drawToHand.destinationPreviewAlpha);
        // The destination card stays interactive while a non-interactive
        // ghost carries the longer deck-to-hand motion across the field.
        const flight = new CardView(this, this.L.piles.x, this.L.piles.deckY)
          .setScale(scale)
          .setAngle(slot.angleDeg)
          .setDepth(theme.depth.floats)
          .setAlpha(0.96);
        flight.setCard(d, {
          fx: 'none',
          variant: ownedVariant,
          fullArt: ownedVariant?.fullArt === true,
          landStyle,
        });
        this.playRevealGhosts.add(flight);
        const cleanUpFlight = (): void => {
          this.playRevealGhosts.delete(flight);
          if (flight.active) flight.destroy();
        };
        this.tweens.add({
          // End at the playability alpha — a hardcoded 1 here lit unaffordable
          // draws as castable until the next sync (user-reported 2026-07-10).
          targets: view,
          alpha: playable ? 1 : 0.75,
          duration: CARD_TRAVEL_MOTION.drawToHand.duration,
          ease: CARD_TRAVEL_MOTION.drawToHand.ease,
        });
        this.tweens.add({
          targets: flight,
          x,
          y,
          scaleX: scale,
          scaleY: scale,
          angle: slot.angleDeg,
          duration: CARD_TRAVEL_MOTION.drawToHand.duration,
          ease: CARD_TRAVEL_MOTION.drawToHand.ease,
          onComplete: () => {
            if (!flight.active) return;
            this.tweens.add({
              targets: flight,
              alpha: 0,
              duration: CARD_TRAVEL_MOTION.arrivalFade.duration,
              ease: CARD_TRAVEL_MOTION.arrivalFade.ease,
              onComplete: cleanUpFlight,
              onStop: cleanUpFlight,
            });
          },
          onStop: cleanUpFlight,
        });
        if (dot) {
          this.tweens.add({
            targets: dot,
            alpha: 1,
            duration: CARD_TRAVEL_MOTION.drawToHand.duration,
            ease: CARD_TRAVEL_MOTION.drawToHand.ease,
          });
        }
      }
    });
    this.previousHand = [...hand];
  }

  private syncButton(): void {
    this.syncSmartButton();
    if (this.phoneChrome) this.syncPhoneFoot(this.phoneChrome);
  }

  /**
   * The phone's foot mirrors the smart button the desktop just decided on
   * (its label, End turn, a danger confirm), then hides the desktop controls.
   * While the foe acts the foot is a waiting line instead (T-10).
   */
  private syncPhoneFoot(chrome: DuelPhoneChrome): void {
    const primaryLabel = this.passArc.visible ? this.hud.button.text : null;
    const endTurn = this.endTurnBtn.visible;
    this.passArc.setVisible(false);
    this.hud.button.setVisible(false);
    this.endTurnBtn.setVisible(false);
    const prompt = this.phonePrompt();
    if (prompt?.foot) {
      chrome.setFoot(prompt.foot);
      return;
    }
    if (this.replayMode && !this.replayOutcome) {
      // Playing: the speed and Pause. Paused: one action at a time, and Play.
      chrome.setFoot(this.replayPlaying
        ? { left: { label: `Speed x${this.replaySpeed}`, onTap: () => this.cycleReplaySpeed() }, primary: { label: 'Pause', onTap: () => this.setReplayPlaying(false) } }
        : { left: { label: 'Step', onTap: () => this.stepReplayAction() }, primary: { label: 'Play', onTap: () => this.setReplayPlaying(true) } });
      return;
    }
    const st = this.duel.state;
    const waiting = !this.ended && !this.replayMode && st.turn > 0 && !this.isHumanTurnDecision()
      && this.duel.awaiting.kind !== 'gameOver';
    const name = this.opponentShortName();
    chrome.setFoot({
      left: endTurn ? { label: 'End turn', onTap: () => this.startEndTurn() } : null,
      primary: primaryLabel !== null ? { label: primaryLabel, danger: this.smartDanger, onTap: () => this.onButton() } : null,
      status: waiting ? (st.activePlayer === AI ? `${name}'s turn` : `${name} is answering`) : null,
    });
  }

  /**
   * What the phone's command column is asking, if anything, in place of the
   * hand: a card read in full (T-05), a hand card opened (T-04), or a spell
   * waiting on its target (T-06). Each brings its own foot.
   */
  private phonePrompt(): { panel: PhonePanel; foot: PhoneFoot | null } | null {
    if (this.phoneResult) return this.phoneResult;
    if (this.phoneMenu) return this.phoneMenuPrompt();
    if (this.phoneInspect) {
      return { panel: this.phoneInspect, foot: { left: null, primary: { label: 'Close', ghost: true, onTap: () => this.closeInspect() } } };
    }
    // A replay asks nothing: its column shows only what can be read (a zone, the Mandate, a combat recap).
    if (this.replayMode) {
      if (this.phoneZone) return this.phoneZonePrompt(this.phoneZone);
      if (this.phoneMandate) return this.phoneMandatePrompt();
      return this.phoneRecap ? { panel: this.phoneRecap, foot: null } : null;
    }
    if (this.phoneCoin) return this.phoneCoin;
    const mulligan = this.phoneMulliganPrompt();
    if (mulligan) return mulligan;
    if (this.phoneChoice) return this.phoneChoice;
    if (this.phoneZone) return this.phoneZonePrompt(this.phoneZone);
    if (this.phoneMandate) return this.phoneMandatePrompt();
    const sacrifice = this.phoneSacrificePrompt();
    if (sacrifice) return sacrifice;
    if (this.phoneFocus) {
      const focus = this.phoneFocusPrompt(this.phoneFocus);
      if (focus) return focus;
    }
    const window = this.phoneWindowPrompt();
    if (window) return window;
    const target = this.phoneTargetPrompt();
    if (target) return target;
    if (this.phoneRecap) return { panel: this.phoneRecap, foot: null };
    return this.phoneCombatPrompt();
  }

  /** A card's rules for a panel or a sheet, its keywords explained when the Keyword reminders setting is on. */
  private rulesOf(card: CardDef): string {
    return rulesText(card, { reminders: Services.save.data.settings.keywordReminders });
  }

  /**
   * A window's summary beside its sheet: what Foresee leaves on top and sends
   * to the bottom (W-Foresee), or what you are discarding and why (W-Loot,
   * W-HandSize). Confirm takes the whole foot.
   */
  private phoneWindowPrompt(): { panel: PhonePanel; foot: PhoneFoot | null } | null {
    const st = this.duel.state;
    const a = this.duel.awaiting;
    if (this.ended || !('player' in a) || a.player !== HUMAN) return null;
    if (a.kind === 'hauntlinkWindow') return this.pendingCasts ? null : this.phoneHauntWindowPrompt(a.over);
    if (a.kind === 'foresee') {
      const pending = st.pendingDecisions[0];
      const sourceId = pending?.kind === 'foresee' ? pending.thenContext?.sourceCardId : undefined;
      const source = sourceId ? def(CARD_DB, sourceId) : null;
      const names = a.cards.map((entry) => def(CARD_DB, cardIdOf(entry)).name);
      const stays = names.filter((_, i) => !this.foreseeBottomPicks.has(i));
      const bottom = names.filter((_, i) => this.foreseeBottomPicks.has(i));
      return {
        panel: {
          kind: 'summary',
          source: source ? { card: source, detail: typeLine(source), cost: source.cost ?? null } : null,
          text: source ? this.rulesOf(source) : null,
          heading: source ? null : `Foresee ${names.length}`,
          sub: null,
          count: null,
          sections: [
            ...(stays.length ? [{ title: 'Stays on top', numbered: true, lines: stays }] : []),
            ...(bottom.length ? [{ title: 'Goes to the bottom', numbered: false, lines: bottom }] : []),
          ],
          picks: [],
          note: null,
        },
        foot: { left: null, primary: { label: 'Confirm', onTap: () => this.confirmForeseeOverlay() }, wide: true },
      };
    }
    if (a.kind === 'discardToHandSize') {
      const hand = st.players[HUMAN].hand;
      const loot = a.decision === 'discard';
      const picked = [...this.discardPicks];
      const ready = loot
        ? lootDiscardSelection(this.duel.instanceState, CARD_DB, HUMAN, picked)?.action != null
        : picked.length === a.count;
      const last = picked.length ? def(CARD_DB, hand[picked[picked.length - 1]]) : null;
      // A discarded card that works from the graveyard says so (W-Loot).
      const note = last ? cardGlossaryEntries(last).find((entry) => entry.name === 'Whispers' || entry.name === 'Retell') ?? null : null;
      return {
        panel: {
          kind: 'summary',
          source: null,
          text: null,
          heading: loot ? `Discard ${a.count}` : discardTitle(a.count),
          sub: loot ? null : `Your hand is over ${RULES.maxHandSize} at the end of your turn.`,
          count: `${Math.max(0, a.count - picked.length)} remaining`,
          sections: [],
          picks: picked.map((i) => ({ card: def(CARD_DB, hand[i]), detail: 'Discard' })),
          note,
        },
        foot: {
          left: null,
          primary: { label: 'Confirm', enabled: ready, onTap: () => this.confirmPhoneDiscard() },
          wide: true,
        },
      };
    }
    return null;
  }

  private confirmPhoneDiscard(): void {
    const a = this.duel.awaiting;
    if (!('player' in a) || a.player !== HUMAN || a.kind !== 'discardToHandSize') return;
    const picked = [...this.discardPicks];
    if (a.decision === 'discard') {
      const action = lootDiscardSelection(this.duel.instanceState, CARD_DB, HUMAN, picked)?.action;
      if (action) this.act(action);
    } else if (picked.length === a.count) {
      this.act({ type: 'discard', handIndices: picked });
    }
  }

  /**
   * The phone's window sheet over the left column and the centre (W-Foresee,
   * W-Loot, W-HandSize). A tap picks or unpicks a card, then the sheet and
   * the column redraw; the foot's Confirm stays live under the guard.
   */
  private drawPhoneWindow(chrome: DuelPhoneChrome): void {
    const a = this.duel.awaiting;
    if (!('player' in a) || a.player !== HUMAN) return;
    const redraw = (): void => {
      if (this.overlay !== sheet) return;
      this.guard.close();
      sheet.destroy();
      this.overlay = null;
      this.drawPhoneWindow(chrome);
    };
    const look = (cardId: string) => ({
      card: def(CARD_DB, cardId), variant: displayVariantFor(Services.save.data, cardId), landStyle: this.humanLandStyleFor(cardId),
    });
    let sheet: Phaser.GameObjects.Container;
    if (a.kind === 'foresee') {
      sheet = drawDuelSheet(this, duelSheet(this.phone!), {
        title: `Foresee ${a.cards.length}`,
        subtitle: 'Leftmost is top of deck. Select any cards to bottom.',
        faces: a.cards.map((entry, i) => ({
          ...look(cardIdOf(entry)),
          label: foreseeRank(i),
          lead: i === 0,
          pill: this.foreseeBottomPicks.has(i) ? 'Bottom' : null,
          onTap: () => {
            if (!this.foreseeBottomPicks.delete(i)) this.foreseeBottomPicks.add(i);
            redraw();
          },
        })),
      });
    } else if (a.kind === 'discardToHandSize') {
      const hand = this.duel.state.players[HUMAN].hand;
      const order = handDisplayOrder(hand, CARD_DB);
      sheet = drawDuelSheet(this, duelSheet(this.phone!), {
        title: `Your hand · ${hand.length}`,
        subtitle: 'Tap a card to discard it. Hold to read it.',
        tiles: order.map((i) => ({
          ...look(hand[i]),
          pill: this.discardPicks.has(i) ? 'Discard' : null,
          onTap: () => {
            const next = toggleLootDiscard([...this.discardPicks], i, hand.map((_, k) => k), a.count);
            this.discardPicks = new Set(next);
            redraw();
          },
        })),
      });
    } else return;
    this.overlay = sheet;
    this.syncPhoneHand(chrome);
    this.syncPhoneFoot(chrome);
    const keep = new Set<Phaser.GameObjects.GameObject>(chrome.footTargets());
    this.guard.open(this.overlayGuardTargets().filter((target) => !keep.has(target)));
  }

  /**
   * Your attack (T-07) or your blocks (T-08) in the column: who is in it, and
   * while you defend, what each attacker meets and what the blocks leave you.
   */
  private phoneCombatPrompt(): { panel: PhonePanel; foot: PhoneFoot | null } | null {
    const st = this.duel.state;
    const a = this.duel.awaiting;
    if (this.ended || !('player' in a) || a.player !== HUMAN) return null;
    if (a.kind === 'declareAttackers') {
      const rage = this.rageAttackers();
      const declared = attackDeclaration(this.selectedAttackers, rage);
      const rows = declared.map((iid) => this.phoneCombatRow(iid, rage.includes(iid)
        ? { kind: 'lock' }
        : { kind: 'remove', onTap: () => this.onBattlefieldClick(iid) }));
      return {
        panel: {
          kind: 'combat', heading: 'Your combat', face: null, rows,
          forecast: declared.length > 0 ? { text: `${unblockedDamage(this.duel, CARD_DB, declared)} damage if unblocked`, danger: false } : null,
          title: eligibleAttackers(st, CARD_DB, HUMAN).length > 0 ? 'Tap a creature to attack.' : 'Nothing can attack.',
        },
        foot: {
          left: {
            label: 'Clear',
            enabled: declared.length > rage.length,
            onTap: () => {
              this.selectedAttackers.clear();
              this.sync();
            },
          },
          primary: { label: attackButtonLabel(declared), onTap: () => this.onButton() },
        },
      };
    }
    if (a.kind === 'declareBlockers' && st.combat) {
      const opts = blockOptions(st, CARD_DB, HUMAN, st.combat);
      const pick = this.pendingBlocker === null ? null : opts.find((o) => o.blocker === this.pendingBlocker) ?? null;
      const incoming = -previewCombat(st, CARD_DB, this.blockAssignments).lifeDelta[HUMAN];
      const life = st.players[HUMAN].life;
      // An attacker bounced or killed mid-combat stays in the engine's list; the panel lists the ones still here.
      const attackers = st.combat.attackers.filter((iid) => st.battlefield.some((perm) => perm.iid === iid));
      const rows = attackers.map((iid) => {
        const blockers = this.blockAssignments.filter((b) => b.attacker === iid)
          .map((b) => st.battlefield.find((perm) => perm.iid === b.blocker))
          .filter((perm): perm is NonNullable<typeof perm> => perm !== undefined)
          .map((perm) => def(CARD_DB, perm.cardId));
        const attack = getEffectiveStats(st, CARD_DB, iid).attack;
        const canTake = pick?.canBlock.includes(iid) ?? false;
        return {
          ...this.phoneCombatRow(iid, blockers.length > 0 ? { kind: 'blockers', cards: blockers } : { kind: 'chip', text: `Takes ${attack}` }),
          look: pick ? (canTake ? 'lit' : 'dim') : undefined,
          onTap: canTake ? () => this.onBattlefieldClick(iid) : undefined,
        } satisfies PhoneCombatRow;
      });
      const name = this.opponentShortName();
      const faceId = this.oppFaceCardId;
      return {
        panel: {
          kind: 'combat',
          heading: `${name} attacks with ${attackers.length}`,
          face: faceId && CARD_DB[faceId] ? def(CARD_DB, faceId) : null,
          title: pick ? 'Now tap the attacker.' : 'Tap a creature to block.',
          forecast: { text: blockForecastLine(incoming, life), danger: incoming >= life },
          rows,
        },
        foot: {
          left: {
            label: 'Clear',
            enabled: this.blockAssignments.length > 0 || this.pendingBlocker !== null,
            onTap: () => {
              this.blockAssignments = [];
              this.pendingBlocker = null;
              this.sync();
            },
          },
          primary: { label: this.hud.button.text, danger: this.smartDanger, onTap: () => this.onButton() },
        },
      };
    }
    return null;
  }

  /**
   * T-09: a batch with combat damage puts its recap in the column. It stays
   * through the strikes and a moment after (a tap puts the hand back early).
   */
  private openPhoneRecap(events: readonly GameEvent[]): void {
    const rounds = events.flatMap((e) => e.e === 'combatDamage' && e.hits.length > 0 ? [{ hits: e.hits, firstStrike: e.firstStrike }] : []);
    if (rounds.length === 0) return;
    const st = this.duel.state;
    // Creatures that died are gone from the board by now; their events and tiles still name them.
    const cards = new Map<number, string>();
    for (const [iid, view] of this.views) cards.set(iid, view.card.id);
    for (const perm of st.battlefield) cards.set(perm.iid, perm.cardId);
    for (const e of events) if (e.e === 'died') cards.set(e.iid, e.cardId);
    const cardOf = (iid: number): CardDef | null => {
      const id = cards.get(iid);
      return id && CARD_DB[id] ? def(CARD_DB, id) : null;
    };
    const died = new Set(events.flatMap((e) => e.e === 'died' ? [e.iid] : []));
    // Legends go by their name alone ("Guan Xing", not her whole title) so a sentence fits the column.
    const shortName = (iid: number): string => cardOf(iid)?.name.split(', ')[0] ?? 'A creature';
    const sections = combatRecap(rounds, died, shortName,
      (player) => player === HUMAN ? 'you' : this.opponentShortName());
    const life = ([HUMAN, AI] as const).flatMap((player) => {
      const delta = events.reduce((sum, e) => sum + (e.e === 'lifeChanged' && e.player === player ? e.delta : 0), 0);
      if (delta === 0) return [];
      const now = st.players[player].life;
      return [{ label: player === HUMAN ? 'Your life' : `${this.opponentShortName()}'s life`, from: now - delta, to: now }];
    });
    const recap: PhoneRecapPanel = {
      kind: 'recap',
      sections: sections.map((section) => ({
        title: section.title,
        lines: section.lines.map((line) => ({
          cards: line.sources.map(cardOf).filter((card): card is CardDef => card !== null),
          text: line.text,
          deaths: line.deaths,
        })),
      })),
      life,
      onDismiss: () => this.closePhoneRecap(recap),
    };
    this.phoneRecap = recap;
    const settle = (): void => {
      if (this.phoneRecap !== recap) return;
      if (this.animatingCombat) {
        this.time.delayedCall(250, settle);
        return;
      }
      this.time.delayedCall(PHONE_RECAP_HOLD_MS, () => this.closePhoneRecap(recap));
    };
    this.time.delayedCall(0, settle);
  }

  private closePhoneRecap(recap: PhoneRecapPanel): void {
    if (this.phoneRecap !== recap) return;
    this.phoneRecap = null;
    if (!this.ended) {
      this.syncHand();
      this.syncButton();
      this.tutorialTick(); // a lesson about a hand row had none to point at while the recap held the column
    }
  }

  /** A creature's row in a combat list: its art, name, live stats and keywords. */
  private phoneCombatRow(iid: number, right: PhoneCombatRow['right']): PhoneCombatRow {
    const perm = this.duel.state.battlefield.find((entry) => entry.iid === iid)!;
    const d = def(CARD_DB, perm.cardId);
    const stats = getEffectiveStats(this.duel.state, CARD_DB, iid);
    const keywords = [...stats.keywords].map((k) => KEYWORD_NAMES[k]).join(', ');
    return { card: d, detail: `${stats.attack}/${stats.defense - perm.damage}${keywords ? ` · ${keywords}` : ''}`, right };
  }

  /** T-04: the opened hand card's question, its mana, and Cast (or Empower). */
  private phoneFocusPrompt(focus: { handIndex: number; cardId: string }): { panel: PhonePanel; foot: PhoneFoot } | null {
    const hand = this.duel.state.players[HUMAN].hand;
    if (hand[focus.handIndex] !== focus.cardId || this.ended) return null;
    const d = def(CARD_DB, focus.cardId);
    const decision = this.isHumanTurnDecision();
    const legal = decision ? this.duel.legalActions(HUMAN) : [];
    const casts = handCastChoices(legal, hand, focus.handIndex);
    const reason = decision ? reasonUncastable(this.duel.state, CARD_DB, HUMAN, focus.handIndex) : 'Wait for your turn.';
    const castable = decision && casts.length + this.handSkims(legal, focus.cardId, focus.handIndex).length > 0
      && (!reason || casts.some((cast) => cast.tithe));
    const empowerable = casts.some((cast) => cast.empowered) && casts.some((cast) => !cast.empowered) && d.empower && d.cost;
    const untapped = this.manaSlots(HUMAN).filter((slot) => slot.untapped > 0);
    const untappedCount = untapped.reduce((sum, slot) => sum + slot.untapped, 0);
    const empowerCost = empowerable ? combineManaCosts(d.cost!, d.empower!.cost) : null;
    // Promote beside the ordinary cast, or as the only way to cast it.
    const promotable = castable && casts.some((cast) => cast.promoteFrom !== undefined);
    const promoteOnly = promotable && casts.every((cast) => cast.promoteFrom !== undefined);
    const other: PhoneFocusPanel['other'] = castable && empowerCost
      ? { label: 'Empower', cost: empowerCost, onTap: () => this.castFromPhoneFocus(true) }
      : promotable && !promoteOnly
        ? { label: 'Promote', cost: d.promote!.cost, onTap: () => this.castFromPhoneFocus(null, true) } : null;
    const panel: PhoneFocusPanel = {
      kind: 'focus',
      title: empowerable ? 'Cast, or pay more to Empower?' : promoteOnly ? `Promote to ${d.name}?` : promotable ? 'Cast, or Promote?' : `Cast ${d.name}?`,
      rider: empowerable ? empowerText(d) ?? null : promotable ? promoteText(d) ?? null : null,
      untapped: untapped.map((slot) => ({ ...slot })),
      leaves: castable ? promoteOnly ? `Promote leaves ${Math.max(0, untappedCount - manaValue(d.promote!.cost))}`
        : castLeavesLine(untappedCount, manaValue(d.cost), other ? manaValue(other.cost) : null, other?.label) : reason ?? "You can't cast this right now.",
      leavesTone: castable ? 'muted' : 'danger',
      other,
    };
    return {
      panel,
      foot: {
        left: { label: 'Cancel', onTap: () => this.closePhoneFocus() },
        primary: {
          label: promoteOnly ? 'Promote' : 'Cast', enabled: castable,
          onTap: () => this.castFromPhoneFocus(empowerable ? false : null, promotable ? promoteOnly : null),
        },
      },
    };
  }

  /**
   * Choosing creatures to sacrifice in the column (W-Tithe, W-Rite, W-Edict):
   * the card, what to choose, the running count (and Tithe's Defense and
   * price), with Confirm in the foot. The picks are made on the board.
   */
  private phoneSacrificePrompt(): { panel: PhonePanel; foot: PhoneFoot } | null {
    const pick = this.pendingSacrifice;
    const edict = pick ? null : edictSacrificeSelection(this.duel.instanceState, CARD_DB, HUMAN, this.edictPicks);
    if (!pick && !edict) return null;
    const cardId = edict?.sourceCardId ?? (pick && this.actionCardId(pick.casts[0]));
    if (!cardId) return null;
    const card = def(CARD_DB, cardId);
    const hint = 'Tap again to remove.';
    if (edict) {
      // The foe's spell: whose it is in place of the cost line's type.
      const source = this.phoneChoiceSource(card);
      return {
        panel: {
          kind: 'choice', heading: null, source: { ...source, detail: `Opponent · ${source.detail}` }, text: this.rulesOf(card), box: null,
          caption: `Sacrifice ${edict.count}`, count: `${this.edictPicks.length} of ${edict.count} selected`, price: null, hint, options: [],
        },
        foot: { left: null, primary: { label: 'Confirm sacrifice', enabled: edict.action !== null, onTap: () => this.confirmSacrificeSelection() }, wide: true },
      };
    }
    const selection = sacrificeSelection(this.duel.instanceState, CARD_DB, HUMAN, pick!.casts, pick!.selected);
    const rite = card.rite?.n;
    return {
      panel: {
        kind: 'choice', heading: null, source: this.phoneChoiceSource(card), text: card.rite ? this.rulesOf(card) : null, box: null,
        caption: rite !== undefined ? `Rite: choose ${rite} ${rite === 1 ? 'creature' : 'creatures'}` : 'Tithe: choose creatures',
        count: `${pick!.selected.length}${rite !== undefined ? `/${rite}` : ''} selected${card.tithe ? ` · ${selection.defense} Defense` : ''}`,
        price: card.tithe ? selection.cost ?? null : null,
        hint, options: [],
      },
      foot: {
        left: { label: 'Cancel', onTap: () => this.cancelPendingTargeting() },
        primary: { label: 'Confirm cast', enabled: selection.actions.length > 0, onTap: () => this.confirmSacrificeSelection() },
      },
    };
  }

  /** T-06: the spell waiting on its target, what is picked, and Cast to confirm. */
  private phoneTargetPrompt(): { panel: PhonePanel; foot: PhoneFoot } | null {
    if (this.pendingSacrifice) return null;
    const pending = this.pendingCasts?.[0];
    if (isLinkAction(pending)) return this.phoneLinkPrompt(pending);
    if (pending) {
      const cardId = pending.type === 'activate'
        ? this.duel.state.battlefield.find((perm) => perm.iid === pending.iid)?.cardId
        : this.actionCardId(pending);
      if (!cardId) return null;
      const card = def(CARD_DB, cardId);
      const step = this.pendingTargetStep();
      const huntPrompt = this.stepPrompt(card, pending, step.selected.length);
      const promoting = pending.type === 'castSpell' && pending.promoteFrom !== undefined;
      const empowered = pending.type === 'castSpell' && pending.empowered === true;
      // A cast from the graveyard shows the price it is paying (Retell, Whispers), not the printed one.
      const grave = pending.type !== 'castSpell' ? null
        : pending.retell === true && card.retell ? { name: 'Retell', cost: card.retell.cost }
          : pending.whispers === true && card.whispers ? { name: 'Whispers', cost: card.whispers.cost } : null;
      const cost = pending.type === 'activate' ? null
        : grave ? grave.cost
          : promoting ? card.promote!.cost
            : empowered && card.cost && card.empower ? combineManaCosts(card.cost, card.empower.cost) : card.cost ?? null;
      return {
        panel: {
          kind: 'target',
          card,
          cost,
          chip: empowered ? 'Empowered' : promoting ? 'Promote' : grave?.name ?? null,
          // The card row above names the card, so a Hunt's step reads alone (N-13): "Choose its prey. (1 of 1)".
          title: huntPrompt === null ? targetStepTitle(card.name, huntPrompt, targetPromptTitle(card.name), step.countText)
            : `${huntPrompt} (${step.countText})`,
          // An ability's targets read with that ability's words, not the whole card (N-21's five rows).
          text: pending.type === 'activate'
            ? dutyChoices(card, pending.iid, [])[pending.abilityIndex ?? 0]?.line ?? this.rulesOf(card)
            : this.rulesOf(card),
          ...(promoting && step.count === 1 ? { pickLabel: 'Creature to promote' } : {}),
          ...this.phoneHuntPicks(card, pending),
        },
        foot: {
          left: { label: 'Cancel', onTap: () => this.cancelPendingTargeting() },
          primary: {
            label: pending.type === 'activate' ? this.dutyLabelOf(pending) : 'Cast',
            enabled: step.complete !== null,
            onTap: () => this.confirmPendingTargets(),
          },
        },
      };
    }
    const deferred = deferredTargetPrompt(this.duel.instanceState, CARD_DB, HUMAN);
    if (!deferred || !this.isHumanChooseTarget()) return null;
    return {
      panel: {
        kind: 'target', card: def(CARD_DB, deferred.sourceCardId), cost: null, chip: null,
        title: phoneTriggerTitle(deferred.title, def(CARD_DB, deferred.sourceCardId).name), text: deferred.text, picks: [],
        condition: this.phoneTriggerCondition(),
      },
      foot: { left: null, primary: null },
    };
  }

  /**
   * The picks of a pending cast or Duty. A Hunt's prey reads the trade it
   * would make (N-13, N-14): "Deals 4 · takes 4", Lethal when the hunter's
   * blow kills it, and a warning when the hunter dies too. A Hunt spell's
   * hunter reads "Hunter · 4/3".
   */
  private phoneHuntPicks(card: CardDef, pending: TargetSelectionAction): Pick<PhoneTargetPanel, 'picks' | 'note'> {
    const picks = this.targetPicks.map((ref) => this.phonePickRow(ref));
    if (pending.type === 'castSpell' && pending.promoteFrom !== undefined) return { picks, note: null };
    const source = this.huntTargetSource(pending);
    const abilityIndex = pending.type === 'activate' ? pending.abilityIndex ?? 0 : 0;
    if (huntStepPrompt(card, source, 0, abilityIndex) === null) return { picks, note: null };
    const spell = source === 'cast' && isHuntSpell(card);
    const preyAt = spell ? 1 : 0;
    const st = this.duel.state;
    const onBoard = (ref: TargetRef | undefined): { name: string; side: HuntSide } | null => {
      const perm = ref?.kind === 'permanent' ? st.battlefield.find((entry) => entry.iid === ref.iid) : undefined;
      if (!perm) return null;
      const stats = getEffectiveStats(st, CARD_DB, perm.iid);
      return {
        name: def(CARD_DB, perm.cardId).name,
        side: { attack: stats.attack, defense: stats.defense, damage: perm.damage, deathblade: stats.keywords.has('deathblade') },
      };
    };
    // The hunter: the spell's first pick, the Duty's creature, or the card being cast (printed stats; it is not on the board yet).
    const hunter = spell ? onBoard(this.targetPicks[0])
      : pending.type === 'activate' ? onBoard({ kind: 'permanent', iid: pending.iid })
        : {
          name: card.name,
          side: { attack: card.attack ?? 0, defense: card.defense ?? 0, damage: 0, deathblade: (card.keywords ?? []).includes('deathblade') },
        };
    if (spell && hunter && picks[0]) picks[0] = { ...picks[0], detail: `Hunter · ${picks[0].detail}` };
    const prey = onBoard(this.targetPicks[preyAt]);
    if (!hunter || !prey || !picks[preyAt]) return { picks, note: null };
    const trade = huntTrade(hunter.side, prey.side);
    picks[preyAt] = { ...picks[preyAt], name: shortCardName(picks[preyAt].name), detail: `Deals ${trade.deals} · takes ${trade.takes}`, chip: trade.preyDies ? 'Lethal' : undefined };
    return { picks, note: trade.hunterDies ? `${shortCardName(hunter.name)} dies too` : null };
  }

  /** The waiting trigger's condition, shown as met (N-08); only a condition the player can read off this turn is drawn. */
  private phoneTriggerCondition(): PhoneTargetPanel['condition'] {
    const pending = this.duel.state.pendingDecisions[0];
    if (pending?.kind !== 'chooseTarget') return null;
    const ability = def(CARD_DB, pending.sourceCardId).abilities?.[pending.abilityIndex];
    if (ability?.condition !== 'youGainedLifeThisTurn') return null;
    const gained = this.lifeGainedThisTurn[pending.player];
    const met = this.duel.state.gainedLifeThisTurn?.includes(pending.player) ?? false;
    const life = this.duel.state.players[pending.player].life;
    return {
      met,
      text: met ? gained > 0 ? `Gained ${gained} life this turn` : 'Gained life this turn' : 'No life gained this turn',
      // "Life now", not "18 to 22": life lost since the gain would make a from-to line wrong.
      detail: met ? `Life now ${life}` : null,
    };
  }

  /** W-HauntHost: the Hauntlink or rig, where it is linked, and the host picked on the board. */
  private phoneLinkPrompt(pending: LinkAction): { panel: PhonePanel; foot: PhoneFoot } | null {
    const st = this.duel.state;
    const link = st.battlefield.find((perm) => perm.iid === pending.iid);
    if (!link) return null;
    const card = def(CARD_DB, printedCardId(link.cardId));
    const rig = pending.type === 'attachRig';
    const host = link.attachedTo === undefined ? undefined : st.battlefield.find((perm) => perm.iid === link.attachedTo);
    const verb = rig ? (host ? 'Move' : 'Attach') : host ? 'Relink' : 'Link';
    // What the link gives (W-HauntHost); the price is in the foot and the reminder is the screen itself.
    const full = rulesText(card);
    const at = full.indexOf('Linked:');
    const linked = rig ? rigText(card)! : at >= 0 ? full.slice(at).split('\n')[0] : full;
    const picked = this.targetPicks[0];
    const action = picked?.kind === 'permanent'
      ? (this.pendingCasts ?? []).find((a): a is LinkAction => isLinkAction(a) && a.hostIid === picked.iid)
      : undefined;
    return {
      panel: {
        kind: 'target', card, cost: null, chip: verb,
        detail: rig
          ? host ? `Worn by ${def(CARD_DB, host.cardId).name}` : 'Not worn'
          : host ? `Linked to ${def(CARD_DB, host.cardId).name}` : 'Not linked',
        title: rig ? 'Choose another creature you control' : 'Choose a creature you control', text: linked,
        pickLabel: rig ? 'Worn by' : 'New host',
        picks: picked && action ? [this.phonePickRow(picked)] : [],
      },
      foot: {
        left: { label: 'Cancel', onTap: () => this.cancelPendingTargeting() },
        primary: { label: verb, cost: (rig ? card.rig : card.hauntlink)?.cost, enabled: action !== undefined, onTap: () => { if (action) this.act(action); } },
      },
    };
  }

  /** W-HauntWindow: what is next, each Hauntlink you can link or move with its price, and Pass. */
  private phoneHauntWindowPrompt(over: Extract<GameState['awaiting'], { kind: 'hauntlinkWindow' }>['over']): { panel: PhonePanel; foot: PhoneFoot } {
    const st = this.duel.state;
    const legal = this.duel.legalActions(HUMAN);
    const source = over.type === 'trigger' ? st.battlefield.find((perm) => perm.iid === over.iid) : undefined;
    const next = over.type === 'combatDamage'
      ? 'Combat damage is next. You may link or move a Hauntlink before damage.'
      : `${source ? `${def(CARD_DB, source.cardId).name}'s trigger` : 'A trigger'} is next. You may link or move a Hauntlink before it resolves.`;
    const options = st.battlefield
      .filter((perm) => perm.controller === HUMAN && def(CARD_DB, perm.cardId).hauntlink !== undefined)
      .map((perm) => {
        const d = def(CARD_DB, perm.cardId);
        const host = perm.attachedTo === undefined ? undefined : st.battlefield.find((entry) => entry.iid === perm.attachedTo);
        return {
          label: d.name, cost: d.hauntlink!.cost, note: null,
          enabled: legal.some((action) => isLinkAction(action) && action.iid === perm.iid),
          card: { def: d, detail: host ? `Relink · on ${def(CARD_DB, host.cardId).name}` : 'Link · not linked' },
          onTap: () => { this.beginLinkTargeting(perm.iid); },
        };
      });
    return {
      panel: { kind: 'choice', heading: 'Hauntlink', source: null, text: next, box: null, caption: null, count: null, price: null, hint: null, options },
      foot: { left: null, wide: true, primary: { label: 'Pass', onTap: () => this.onButton() } },
    };
  }

  /** The column's caption while a response window is open: "Your response", "Hestia's Sunset" (W-Stack, W-Sunset). */
  private phoneWindowCaption(): string | null {
    const a = this.duel.awaiting;
    if (this.ended || !('player' in a) || a.player !== HUMAN) return null;
    if (a.kind === 'respond') return 'Your response';
    if (a.kind === 'endStepWindow') {
      return this.duel.state.activePlayer === HUMAN ? 'Your Sunset' : `${this.opponentShortName()}'s Sunset`;
    }
    return null;
  }

  /** What a spell on the phone's stack is aimed at ("at Lu Bu", "at you"). */
  private phoneTargetName(ref: TargetRef): string {
    if (ref.kind === 'player') return ref.player === HUMAN ? 'you' : this.opponentShortName();
    if (ref.kind === 'stackItem') {
      const item = this.duel.state.stack.find((entry) => entry.sid === ref.sid);
      return item ? def(CARD_DB, item.cardId).name : 'a spell';
    }
    return this.phonePickRow(ref).name;
  }

  /** A picked target's row in the phone's column: the card or the player. */
  private phonePickRow(ref: TargetRef): PhoneTargetPanel['picks'][number] {
    if (ref.kind === 'player') {
      const faceId = ref.player === HUMAN ? this.myFaceCardId : this.oppFaceCardId;
      const life = this.duel.state.players[ref.player].life;
      return {
        card: faceId && CARD_DB[faceId] ? def(CARD_DB, faceId) : null,
        portrait: null,
        name: ref.player === HUMAN ? 'You' : this.opponentShortName(),
        detail: `Life ${life}`,
      };
    }
    if (ref.kind === 'permanent') {
      const perm = this.duel.state.battlefield.find((entry) => entry.iid === ref.iid);
      if (perm) {
        const d = def(CARD_DB, perm.cardId);
        const stats = getEffectiveStats(this.duel.state, CARD_DB, perm.iid);
        return {
          card: d,
          portrait: null,
          name: d.name,
          detail: isType(d, 'creature') ? `${stats.attack}/${stats.defense - perm.damage}` : typeLine(d),
        };
      }
    }
    const graveId = ref.kind === 'grave' ? this.graveTargetCardId(ref) : null;
    const d = graveId ? def(CARD_DB, graveId) : null;
    return { card: d, portrait: null, name: d?.name ?? 'A spell', detail: ref.kind === 'grave' ? 'In a graveyard' : 'On the stack' };
  }

  /** Open a hand card on the phone (M17): a land plays at once; anything else asks first. */
  private openPhoneFocus(handIndex: number): void {
    const chrome = this.phoneChrome;
    const cardId = this.duel.state.players[HUMAN].hand[handIndex];
    // A replay's hand is read-only: nothing in it can be played.
    if (!chrome || cardId === undefined || this.ended || this.replayMode) return;
    const d = def(CARD_DB, cardId);
    if (isType(d, 'land') && this.isHumanTurnDecision()) {
      this.castFromHand(handIndex, null);
      return;
    }
    this.phoneHistoryOpen = false;
    this.phoneFocus = { handIndex, cardId };
    const at = focusCard(this.phone!, CARD_W, CARD_H);
    const variant = displayVariantFor(Services.save.data, cardId);
    const view = new CardView(this, at.x, at.y).setScale(at.scale);
    view.setCard(d, { fx: 'none', variant, fullArt: variant.fullArt });
    chrome.setStage(view, () => this.closePhoneFocus());
    this.syncHand();
    this.syncButton();
    this.tutorialTick(); // the lesson's spotlight moves to the foot's Cast
  }

  private closePhoneFocus(): void {
    if (!this.phoneFocus) return;
    this.phoneFocus = null;
    this.phoneChrome?.setStage(null);
    this.syncHand();
    this.syncButton();
    this.tutorialTick();
  }

  private castFromPhoneFocus(empowered: boolean | null, promoted: boolean | null = null): void {
    const focus = this.phoneFocus;
    if (!focus) return;
    this.closePhoneFocus();
    this.castFromHand(focus.handIndex, empowered, promoted);
  }

  /** T-05: the card over the board, its live numbers and keyword guide in the column, Close at the foot. */
  private showPhoneInspect(chrome: DuelPhoneChrome, card: CardDef, variant: CardVariant | undefined, landStyle: string | undefined,
    note: string | null, iid: number | undefined): void {
    const perm = iid === undefined ? undefined : this.duel.state.battlefield.find((entry) => entry.iid === iid);
    let stats: PhoneInspectPanel['stats'] = null;
    if (perm && isType(card, 'creature')) {
      const live = getEffectiveStats(this.duel.state, CARD_DB, perm.iid);
      const now = `${live.attack}/${live.defense - perm.damage}`;
      const printed = `${card.attack ?? 0}/${card.defense ?? 0}`;
      stats = { now, printed: now === printed ? null : `Printed ${printed}${perm.damage > 0 ? ` · ${perm.damage} damage marked` : ''}` };
    }
    this.phoneInspect = {
      kind: 'inspect',
      stats,
      lines: [...(card.token ? [] : [rarityLine(card)]), ...(note ? [note] : [])],
      guide: cardGlossaryEntries(card),
    };
    const at = focusCard(this.phone!, CARD_W, CARD_H);
    const view = new CardView(this, at.x, at.y).setScale(at.scale);
    view.setCard(card, { fx: 'none', variant, fullArt: variant?.fullArt === true, landStyle });
    chrome.setStage(view, () => this.closeInspect());
    // A placeholder keeps every "is an inspect open" check true while the column shows it.
    this.inspect = this.add.container(0, 0);
    const keep = new Set<Phaser.GameObjects.GameObject>([...chrome.footTargets(), ...chrome.stageTargets()]);
    this.inspectGuard.open(this.overlayGuardTargets().filter((target) => !keep.has(target)));
    this.syncHand();
    this.syncButton();
  }

  /** The foe's name up to its title ("Carmilla" of "Carmilla, Crimson Host"), for the phone's short lines. */
  private opponentShortName(): string {
    return shortCardName(this.replayLog?.context.opponentName ?? this.opponentName() ?? 'Opponent');
  }

  /** The phone's resource block (M15): that side's zones, its tabs starting on the graveyard. */
  private onPhoneBlock(player: PlayerId): void {
    if (this.ended || this.pendingCasts) return;
    this.showZoneModal(player, 'graveyard');
  }

  /** The command column swaps to the move history (W-History) and back. */
  private togglePhoneHistory(): void {
    if (!this.phoneChrome) return;
    this.phoneHistoryOpen = !this.phoneHistoryOpen;
    this.syncHand();
  }

  /**
   * The phone's hand: named rows in the command column (M10, M27), in the
   * desktop fan's display order. A tap plays the card through the same
   * onHandClick path as the fan (PR 2 opens it first, M17); a long press is
   * the sticky preview. A Warchest drop still open pins its row on top
   * (T-03b). The column shows the history instead while that is open.
   */
  private syncPhoneHand(chrome: DuelPhoneChrome): void {
    const hand = this.duel.state.players[HUMAN].hand;
    this.handViews = [];
    this.renderedHand = [];
    this.handPoses = new Map();
    for (const o of this.handDecor) o.destroy();
    this.handDecor = [];
    if (this.phoneFocus && !this.phoneFocusPrompt(this.phoneFocus)) {
      // The opened card left the hand or the decision passed: back to the hand.
      this.phoneFocus = null;
      chrome.setStage(null);
    }
    if (this.phoneZone?.tab === 'hand' && this.previousHand?.join() !== hand.join()) {
      // The hand changed under its sheet (a discard on the foe's turn): redraw the tiles.
      this.previousHand = [...hand];
      this.drawPhoneZone();
      return;
    }
    const prompt = this.phonePrompt();
    if (prompt) {
      chrome.setPanel(prompt.panel);
      this.previousHand = [...hand];
      return;
    }
    if (this.phoneHistoryOpen) {
      chrome.setHistory(this.history.lines, (cardId) => this.showInspect(def(CARD_DB, cardId)), () => this.inspect !== null);
      this.previousHand = [...hand];
      return;
    }
    const decision = this.isHumanTurnDecision() && !this.ended;
    const legal = decision ? this.duel.legalActions(HUMAN) : [];
    const playableIdx = new Set<number>();
    for (const l of legal) {
      if (l.type === 'playLand' || l.type === 'castSpell' || l.type === 'skim') {
        if (l.type === 'castSpell' && (l.retell === true || l.whispers === true)) continue;
        if (l.handIndex < 0) continue;
        const cardId = hand[l.handIndex];
        hand.forEach((c, i) => {
          if (c === cardId) playableIdx.add(i);
        });
      }
    }
    const order = handDisplayOrder(hand, CARD_DB);
    const swornNow = isSwornActive(this.duel.state.battlefield, CARD_DB, HUMAN);
    const rows: PhoneHandRow[] = order.map((handIdx) => {
      const cardId = hand[handIdx];
      const d = def(CARD_DB, cardId);
      const playable = playableIdx.has(handIdx);
      const variant = displayVariantFor(Services.save.data, cardId);
      const landStyle = this.humanLandStyleFor(cardId);
      const look = handRowLook(d, {
        playable,
        reason: decision && !playable ? reasonUncastable(this.duel.state, CARD_DB, HUMAN, handIdx) : null,
        yourDecision: decision,
      });
      return {
        card: d,
        look,
        // The line has room for one of them, and why the card can't be played now matters more.
        condition: look.tone === 'danger' ? null : swornChip(d, swornNow) ?? conditionChip(d, this.duel.state, CARD_DB, HUMAN),
        onTap: () => this.onHandClick(handIdx),
        onInspect: () => {
          if (!this.pendingCasts) this.showInspect(d, variant, landStyle);
        },
      };
    });
    const reserve = this.isReserveDuel() ? this.duel.viewFor(HUMAN).you.landReserve ?? [] : [];
    const pinned: PhonePinnedRow[] = [];
    // M20: Undo waits at the top of the column while the move can be taken back.
    if (decision && this.undoSnapshot && !this.animatingCombat && !this.isMandatoryChoice()) {
      pinned.push({ title: 'Undo', detail: this.undoDetail, icon: 'turn', onTap: () => this.undoLastAction() });
    }
    if (this.isReserveDuel() && this.landDropAvailable() && reserve.length > 0) {
      pinned.push({ title: `Warchest Reserves · ${reserve.length}`, detail: 'One land each turn', icon: 'deck', onTap: () => this.showReserveModal(HUMAN) });
    }
    const spots = chrome.setHand(rows, pinned, this.phoneWindowCaption(), () => this.openPhoneZone(HUMAN, 'hand'));
    // Played cards leave from their row (the travel animations read these).
    order.forEach((handIdx, i) => {
      const spot = spots[i];
      if (spot) this.handPoses.set(handIdx, { x: spot.x, y: spot.y, scale: this.fx.handSource.scale, angle: 0 });
    });
    this.previousHand = [...hand];
  }

  private syncSmartButton(): void {
    const a = this.duel.awaiting;
    // The smart button is the Arc + its label Text, shown/relabeled together.
    // No hit-area bookkeeping: input lives on the Arc, whose circle never
    // changes size (the Text label is never interactive).
    const showButton = (label: string): void => {
      this.passArc.setVisible(true);
      this.hud.button.setVisible(true).setText(label);
    };
    this.passArc.setVisible(false);
    this.setSmartAffordance('pass', false);
    this.hud.button.setVisible(false);
    this.endTurnBtn.setVisible(false);

    const items = this.duel.state.stack;
    const stackDecisionLive =
      !this.ended &&
      'player' in a &&
      (a.kind === 'respond' || a.kind === 'endStepWindow' || a.kind === 'hauntlinkWindow');
    this.stackDisplay.setItems(items, stackDecisionLive);

    if (this.ended || !('player' in a) || a.player !== HUMAN) return;
    if (this.pendingCasts) {
      showButton('Cancel');
      this.setSmartAffordance('pass', true);
      return;
    }
    // Arrival targets are mandatory. The board rings and source prompt are
    // the affordance; deliberately leave the smart button hidden so no
    // cancel/pass action can bypass the queued choice.
    if (a.kind === 'chooseTarget') return;
    let danger = false;
    let armed = false;
    switch (a.kind) {
      case 'main': {
        // Passing out of main2 ends the turn, so that is where the land-drop
        // guard speaks; from Morning there is still a whole Afternoon to
        // play the land in.
        const guard = this.landDropGuardInput(this.duel.state.step === 'main2');
        armed = landDropGuardApplies(guard) && this.landDropArmed;
        danger = armed;
        showButton(
          armed
            ? LAND_DROP_CONFIRM_LABEL
            : this.duel.state.step === 'main1' ? 'To combat' : 'End turn',
        );
        // The ⏭ End turn quick button rides below the smart button on your own
        // Morning (hidden everywhere else — set false at the top; from your
        // Afternoon the smart button itself ends the turn). It is
        // suppressed in the tutorial so a fast-forward can't skip a taught beat.
        if (!this.tutorial && this.duel.state.step === 'main1') {
          this.endTurnBtn.setVisible(true);
          inflateHitArea(this.endTurnBtn, 90, 90);
        }
        break;
      }
      case 'declareAttackers': {
        const declared = attackDeclaration(this.selectedAttackers, this.rageAttackers());
        const label = attackButtonLabel(declared);
        showButton(label);
        if (declared.length === 0 || this.phone) break; // the phone's combat panel says the damage
        const damage = `${unblockedDamage(this.duel, CARD_DB, declared)} damage`;
        showButton(`${label}\n${damage}`);
        if (this.hud.button.getWrappedText().length > 2) {
          // At the largest text the circle holds the label alone; the board's combat line says the damage.
          showButton(label);
          this.combatPreviewText.setText(`⚔ ${damage} if unblocked`).setColor(theme.colors.body).setVisible(true);
        }
        break;
      }
      case 'declareBlockers': {
        if (this.blockAssignments.length > 0) {
          this.clearNoBlockArm();
          showButton(`Confirm blocks (${this.blockAssignments.length})`);
          break;
        }
        const emptyBlock = this.emptyBlockSummary();
        if (!emptyBlock) {
          this.clearNoBlockArm();
          showButton('Confirm blocks (0)');
          break;
        }
        const requiresConfirmation = this.shouldArmNoBlock(emptyBlock.lethal);
        if (!requiresConfirmation) this.clearNoBlockArm();
        armed = requiresConfirmation && this.noBlockArmed;
        danger = true;
        showButton(
          armed
            ? emptyBlock.lethal ? 'Confirm: lethal' : 'Confirm: no blocks'
            : `No blocks · Take ${emptyBlock.damage}`,
        );
        break;
      }
      case 'respond':
      case 'endStepWindow':
        // Passing a response closes the window and resolves the whole stack.
        showButton(responseButtonLabel(items.length));
        break;
      case 'hauntlinkWindow':
        showButton('Pass (Hauntlink)');
        break;
      default:
        break;
    }
    this.setSmartAffordance(
      a.kind === 'declareAttackers' || a.kind === 'declareBlockers' ? 'confirm' : 'pass',
      true,
      danger,
      armed,
    );
  }

  private setSmartAffordance(
    kind: 'confirm' | 'pass',
    actionable: boolean,
    danger = false,
    armed = false,
  ): void {
    this.tweens.killTweensOf(this.passArc);
    const locked = this.time.now - this.lastAutoSkipAt < AUTOSKIP_INPUT_LOCK_MS;
    const breathing = actionable && !locked && kind === 'confirm' && !danger && this.motionLevel() === 'full';
    this.smartDanger = danger;
    const color = danger
      ? colorInt(theme.colors.dangerArmed)
      : breathing ? colorInt(theme.colors.gold) : colorInt(theme.colors.muted);
    this.passArc.setStrokeStyle(armed ? 4 : 2.5, color, danger ? 0.92 : breathing ? 0.92 : 0.55);
    if (breathing) {
      this.tweens.add({
        targets: this.passArc,
        strokeAlpha: 0.28,
        duration: 800,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
  }

  /** Empty blocking is only special when the player could legally block. */
  private emptyBlockSummary(): { damage: number; lethal: boolean } | null {
    const a = this.duel.awaiting;
    const st = this.duel.state;
    if (a.kind !== 'declareBlockers' || !st.combat || this.blockAssignments.length > 0) return null;
    if (blockOptions(st, CARD_DB, HUMAN, st.combat).length === 0) return null;
    const preview = previewCombat(st, CARD_DB, []);
    return { damage: -preview.lifeDelta[HUMAN], lethal: preview.defenderLethal };
  }

  private shouldArmNoBlock(lethal: boolean): boolean {
    const setting = Services.save.data.settings.confirmNoBlock;
    return setting === 'always' || (setting === 'lethal' && lethal);
  }

  /** A land drop is legal for the human right now (from hand OR the Warchest). */
  private landDropAvailable(): boolean {
    if (this.ended || !this.isHumanTurnDecision()) return false;
    return this.duel.legalActions(HUMAN).some((action) => action.type === 'playLand');
  }

  private landDropGuardInput(turnEnds: boolean): LandDropGuardInput {
    return {
      landDropAvailable: this.landDropAvailable(),
      turnEnds,
      confirmEnabled: Services.save.data.settings.confirmLandDrop,
      armed: this.landDropArmed,
      suppressed: this.tutorial || this.replayMode,
    };
  }

  private clearLandDropArm(): void {
    this.landDropArmTimer?.remove();
    this.landDropArmTimer = null;
    this.landDropArmed = false;
  }

  private armLandDrop(): void {
    this.clearLandDropArm();
    this.landDropArmed = true;
    Sfx.play('warn');
    this.landDropArmTimer = this.time.delayedCall(2500, () => {
      this.landDropArmTimer = null;
      this.landDropArmed = false;
      if (this.passArc.active && !this.ended) this.syncButton();
    });
  }

  private clearNoBlockArm(): void {
    this.noBlockArmTimer?.remove();
    this.noBlockArmTimer = null;
    this.noBlockArmed = false;
  }

  private armNoBlock(): void {
    this.clearNoBlockArm();
    this.noBlockArmed = true;
    Sfx.play('warn');
    this.noBlockArmTimer = this.time.delayedCall(2500, () => {
      this.noBlockArmTimer = null;
      this.noBlockArmed = false;
      if (this.passArc.active && !this.ended) this.syncButton();
    });
  }

  private drawArrows(): void {
    this.arrows.clear();
    const combat = this.duel.state.combat;
    // block-assignment arrows while choosing
    for (const b of this.blockAssignments) {
      const from = this.views.get(b.blocker);
      const to = this.views.get(b.attacker);
      if (from && to) {
        this.drawCurvedArrow(from.x, from.y, to.x, to.y, 0x6aa0ff, 0.9);
      }
    }
    if (combat && combat.blocks.length > 0) {
      for (const b of combat.blocks) {
        const from = this.views.get(b.blocker);
        const to = this.views.get(b.attacker);
        if (from && to) {
          this.drawCurvedArrow(from.x, from.y, to.x, to.y, 0x88b8ff, 0.7);
        }
      }
    }
    this.drawStackTargetArrows();
    // Cast-targeting arrow (desktop hover): from the live source card to the
    // pointer, snapping to the closest legal target so burn-face vs burn-creature
    // intent is unmistakable. Touch and the phone layout pick by tap — no hover.
    const targetRefs = this.targetRefsForInput();
    if (targetRefs.length > 0 && !this.touch && !this.phone) {
      const p = this.input.activePointer;
      const tip = this.snapTargetTip(p.worldX, p.worldY);
      const origin = this.pendingCasts
        ? this.actionOrigin(this.pendingCasts[0])
        : this.targetChoiceOrigin();
      const source = origin ?? this.fx.arrowSource;
      const { x: sx, y: sy } = source;
      this.drawCurvedArrow(sx, sy, tip.x, tip.y, TARGET_ARROW_COLOR, 0.95);
      // Arrowhead — two short strokes back from the tip along the shaft angle.
    }
  }

  /** Stack targets reuse the arrow shaft but key their colour to the target controller. */
  private drawStackTargetArrows(): void {
    // The phone's stack strip names each target ("at Lu Bu") instead (W-Stack).
    if (this.phone) return;
    for (const item of this.duel.state.stack) {
      const from = this.stackDisplay.itemCenter(item.sid);
      if (!from) continue;
      // A Promote on its way points at the creature it is cast on.
      const aims: TargetRef[] = [...(item.promoteFrom === undefined ? [] : [{ kind: 'permanent' as const, iid: item.promoteFrom }]), ...item.targets];
      for (const target of aims) {
        if (target.kind !== 'permanent' && target.kind !== 'player') continue;
        const controller = target.kind === 'player'
          ? target.player
          : this.duel.state.battlefield.find((perm) => perm.iid === target.iid)?.controller;
        if (controller === undefined) continue;
        const to = this.hitTargetPos(target);
        this.drawCurvedArrow(from.x, from.y, to.x, to.y, colorInt(this.targetRingColor(controller)), 0.82);
      }
    }
  }

  /** Quadratic shafts reuse CombatFx's aerial-bezier idiom; filled heads read at a glance. */
  private drawCurvedArrow(sx: number, sy: number, tx: number, ty: number, color: number, alpha: number): void {
    const angle = Phaser.Math.Angle.Between(sx, sy, tx, ty);
    const distance = Phaser.Math.Distance.Between(sx, sy, tx, ty);
    const offset = Phaser.Math.Clamp(distance * 0.15, 12, 54);
    const control = new Phaser.Math.Vector2(
      (sx + tx) / 2 - Math.sin(angle) * offset,
      (sy + ty) / 2 + Math.cos(angle) * offset,
    );
    const headAngle = Math.atan2(ty - control.y, tx - control.x);
    const head = TARGET_ARROW_HEAD_LENGTH;
    const shaftEnd = targetArrowShaftEnd(control, { x: tx, y: ty }, head);
    const curve = new Phaser.Curves.QuadraticBezier(
      new Phaser.Math.Vector2(sx, sy), control, new Phaser.Math.Vector2(shaftEnd.x, shaftEnd.y),
    );
    this.arrows.lineStyle(4, color, alpha);
    curve.draw(this.arrows, 20);
    const spread = 0.56;
    this.arrows.fillStyle(color, alpha);
    this.arrows.fillTriangle(
      tx, ty,
      tx - head * Math.cos(headAngle - spread), ty - head * Math.sin(headAngle - spread),
      tx - head * Math.cos(headAngle + spread), ty - head * Math.sin(headAngle + spread),
    );
  }

  // ---------------------------------------------------------------------
  // Input handlers
  // ---------------------------------------------------------------------

  private onButton(): void {
    if (this.versusBumperActive) return;
    if (this.pendingCasts) {
      this.cancelPendingTargeting();
      return;
    }
    // An auto-skip hop just advanced the phase and retargeted this button; a
    // click that was already in flight for the previous decision must not be
    // applied to the new one (an empty declareAttackers would skip a real
    // combat). Ignore the press for a brief window; a deliberate click a beat
    // later lands normally.
    if (this.time.now - this.lastAutoSkipAt < AUTOSKIP_INPUT_LOCK_MS) return;
    const a = this.duel.awaiting;
    if (!('player' in a) || a.player !== HUMAN) return;
    switch (a.kind) {
      case 'main': {
        const guard = this.landDropGuardInput(this.duel.state.step === 'main2');
        if (shouldArmLandDrop(guard)) {
          this.armLandDrop();
          this.syncButton();
          break;
        }
        this.clearLandDropArm();
        this.act({ type: 'passStep' });
        break;
      }
      case 'declareAttackers':
        this.act({ type: 'declareAttackers', attackers: attackDeclaration(this.selectedAttackers, this.rageAttackers()) });
        break;
      case 'declareBlockers': {
        // A lone blocker on a Dreaded attacker is a partial assignment the
        // engine will reject; explain it by card name instead of submitting.
        const short = this.dreadedShortfall();
        if (short) {
          this.showSkipNotice(`${short} can only be blocked by two or more creatures.`);
          break;
        }
        const emptyBlock = this.emptyBlockSummary();
        if (emptyBlock && this.shouldArmNoBlock(emptyBlock.lethal) && !this.noBlockArmed) {
          this.armNoBlock();
          this.syncButton();
          break;
        }
        this.clearNoBlockArm();
        this.act({ type: 'declareBlockers', blocks: [...this.blockAssignments] });
        break;
      }
      case 'respond':
      case 'endStepWindow':
      case 'hauntlinkWindow':
        this.act({ type: 'passResponse' });
        break;
      default:
        break;
    }
  }

  /**
   * Desktop input bindings: Space/Enter drive the smart button (pass /
   * to-combat / confirm-attackers / confirm-blocks), Esc cancels a pending
   * targeted cast, closes the inspect overlay, or (with nothing to cancel)
   * opens the in-game menu, and a pointer-move redraws the
   * cast-targeting arrow while a targeted spell is pending. Registered once per
   * create() and torn down on SHUTDOWN so a gauntlet rematch never stacks
   * duplicates (playbook §11: listeners outlive the scene otherwise).
   */
  private bindHotkeys(): void {
    const kb = this.input.keyboard;
    setFocusSceneTraits(this, {
      ownsKeys: () => this.walksChoicesByKey(),
      // Space is the main button wherever the mark is, as it is with nothing marked.
      ownsSpace: () => !(this.ended || this.replayMode || this.overlay || this.empowerChooser || this.gravePicker || this.landFan
        || this.inspect || this.zoneModal || this.pauseOverlay),
      lead: () => (this.tutorial ? this.tutorialSpot : null),
      // A card that can be played, else the pile while a land drop waits.
      start: () => this.renderedHand.find((card) => card.playable)?.view
        ?? (this.landFanEligible() ? this.myReservePile.inputZone : null)
        ?? this.renderedHand[0]?.view ?? null,
    });
    kb?.on('keydown-SPACE', this.onConfirmKey, this);
    kb?.on('keydown-ENTER', this.onConfirmKey, this);
    kb?.on('keydown-ESC', this.onCancelKey, this);
    for (const key of ['LEFT', 'RIGHT', 'UP', 'DOWN']) kb?.on(`keydown-${key}`, this.onChoiceNavigate, this);
    kb?.on('keydown-BACKSPACE', this.onTargetBackspace, this);
    this.input.on('pointermove', this.onTargetPointerMove, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      kb?.off('keydown-SPACE', this.onConfirmKey, this);
      kb?.off('keydown-ENTER', this.onConfirmKey, this);
      kb?.off('keydown-ESC', this.onCancelKey, this);
      for (const key of ['LEFT', 'RIGHT', 'UP', 'DOWN']) kb?.off(`keydown-${key}`, this.onChoiceNavigate, this);
      kb?.off('keydown-BACKSPACE', this.onTargetBackspace, this);
      this.input.off('pointermove', this.onTargetPointerMove, this);
    });
    if (!isTauri()) this.events.once(Phaser.Scenes.Events.SHUTDOWN, backGuard().hold(() => this.onBrowserBack()));
  }

  /**
   * The browser's Back closes what the phone has open, then works as Esc does:
   * it cancels, closes or opens the menu. False once the duel is over, when
   * Back may leave the page.
   */
  private onBrowserBack(): boolean {
    if (this.ended) return false;
    if (this.phoneMenu) this.closePhoneMenu();
    else if (this.phoneFocus) this.closePhoneFocus();
    else if (this.phoneZone) this.closePhoneZone();
    else if (this.phoneHistoryOpen) this.togglePhoneHistory();
    else this.input.keyboard?.emit('keydown-ESC', new KeyboardEvent('keydown', { key: 'Escape' }));
    return true;
  }

  /** A Gauntlet, Draft or Story duel the browser wouldn't save is a loss at the next launch (settleAbandonedDuel). */
  private leavingCostsTheDuel(): boolean {
    return !this.replayMode && !this.ended && !this.duelSaved && (this.gauntletRung !== null || this.limited !== null || this.story !== null);
  }

  /** Redraw the targeting arrow as the mouse moves (desktop only — no touch hover). */
  private onTargetPointerMove(): void {
    if (this.targetRefsForInput().length > 0 && !this.touch) this.drawArrows();
  }

  /**
   * Snap a pointer position to the closest legal target of the pending cast
   * (within TARGET_SNAP_R), reusing hitTargetPos so it handles creatures,
   * players (face), and untargeted-detonation spots alike. Falls back to the
   * raw pointer when nothing legal is near, so the arrow always tracks the mouse.
   */
  private snapTargetTip(px: number, py: number): { x: number; y: number } {
    let best: { x: number; y: number } | null = null;
    let bestDist = TARGET_SNAP_R;
    for (const target of this.targetRefsForInput()) {
      const pos = this.hitTargetPos(target);
      const dist = Phaser.Math.Distance.Between(px, py, pos.x, pos.y);
      if (dist < bestDist) {
        bestDist = dist;
        best = pos;
      }
    }
    return best ?? { x: px, y: py };
  }

  private onConfirmKey(e: KeyboardEvent): void {
    e.preventDefault(); // Space would otherwise scroll the page in the browser
    if (!isFreshConfirmPress(e)) return; // a held key is one press, not a confirm
    if (this.versusBumperActive) return;
    // While the main button waits for no answer of yours, the key keeps the
    // opponent's card open, and the next press puts it away.
    if (this.shownCard?.kept) {
      this.closeInspect();
      return;
    }
    if ((this.replayMode || !this.isHumanTurnDecision()) && this.keepOpponentCard()) return;
    if (this.replayMode) return;
    if (this.ended || this.animatingCombat || this.inspect || this.zoneModal || this.pauseOverlay) return;
    if (this.tutorial) {
      // A lesson card takes the press as it takes a click. Any other lesson
      // teaches one control, and the key is only ever the main button.
      if (this.coach?.dismissInfo()) return;
      if (!TUTORIAL_BUTTON_CUES.has(tutorialCue(this.buildTutorialInput()).kind)) return;
    }
    if (this.empowerChooser) {
      if (this.dutyPicker) this.dutyPicker.confirm();
      else this.dutyConfirm?.();
      return;
    }
    const space = e.code === 'Space' || e.keyCode === 32;
    if (this.lootPicker?.container.active) {
      if (space) this.lootPicker.toggle?.();
      else this.lootPicker.confirm();
      return;
    }
    if (this.carry) return; // a lifted card decides by drop or cancel, never Space
    if (this.ended || this.inspect || this.zoneModal) return; // modals do not pass under
    if (this.pendingCasts || this.isHumanChooseTarget()) {
      this.onTargetKey(space);
      return;
    }
    if (this.gravePicker) return;
    if (this.overlay && this.confirmForeseeOverlay()) return;
    if (this.overlay) return;
    this.onButton(); // self-guards: auto-skip input lock + not-your-decision
  }

  /**
   * Space or Enter while targets are being chosen. The first press marks a
   * target and the next one picks it, so a key never picks what the player
   * has not seen marked. Space takes a pick back where picks toggle; Enter
   * confirms the picks once they are enough.
   */
  private onTargetKey(space: boolean): void {
    const refs = this.targetRefsForInput();
    const marked = this.markedTarget(refs);
    if (refs.length === 0 || (!space && this.picksComplete())) {
      if (this.choosingSacrifice()) this.confirmSacrificeSelection();
      else if (this.pendingCasts) this.confirmPendingTargets();
      return;
    }
    if (!marked) this.markTarget(firstMarkedTarget(refs, (ref) => this.targetController(ref), HUMAN));
    else if (space || !this.isPicked(marked)) this.tryTarget(marked);
  }

  /** Whether what is picked so far is enough to confirm. */
  private picksComplete(): boolean {
    const edict = edictSacrificeSelection(this.duel.instanceState, CARD_DB, HUMAN, this.edictPicks);
    if (edict) return edict.action !== null;
    const sacrifice = this.pendingSacrifice;
    if (sacrifice) {
      return sacrificeSelection(this.duel.instanceState, CARD_DB, HUMAN, sacrifice.casts, sacrifice.selected).actions.length > 0;
    }
    return this.targetPicks.length > 0 && this.pendingTargetStep().complete !== null;
  }

  private choosingSacrifice(): boolean {
    return this.pendingSacrifice !== null
      || edictSacrificeSelection(this.duel.instanceState, CARD_DB, HUMAN, this.edictPicks) !== null;
  }

  /** The target a key has marked, while it can still be picked. */
  private markedTarget(refs: readonly TargetRef[] = this.targetRefsForInput()): TargetRef | null {
    const mark = this.keyboardTarget;
    return mark ? refs.find((ref) => this.targetRefEquals(ref, mark)) ?? null : null;
  }

  private isPicked(ref: TargetRef): boolean {
    const sacrifices = this.pendingSacrifice?.selected ?? this.edictPicks;
    return this.pickIndices(ref, this.targetPicks).length > 0 || (ref.kind === 'permanent' && sacrifices.includes(ref.iid));
  }

  private targetController(ref: TargetRef): PlayerId | undefined {
    if (ref.kind === 'player' || ref.kind === 'grave') return ref.player;
    return ref.kind === 'permanent'
      ? this.duel.state.battlefield.find((perm) => perm.iid === ref.iid)?.controller
      : this.duel.state.stack.find((item) => item.sid === ref.sid)?.controller;
  }

  private targetName(ref: TargetRef): string {
    if (ref.kind === 'player') return DUTY_PLAYER_LABELS[ref.player];
    const cardId = this.pickerCardId(ref);
    return cardId ? def(CARD_DB, cardId).name : 'a card';
  }

  /** The prompt while a key has a target marked: what is marked, and what the next press does. */
  private markedTargetLine(): string | null {
    const marked = this.markedTarget();
    if (!marked) return null;
    const press = this.isPicked(marked) ? 'remove it' : 'pick it';
    return `Marked: ${this.targetName(marked)}. Press Space to ${press}${this.picksComplete() ? ', or Enter to confirm' : ''}.`;
  }

  /** Mark a target for the keyboard, wherever it is drawn. */
  private markTarget(ref: TargetRef | null): void {
    if (!ref) return;
    this.keyboardTarget = ref;
    for (const perm of this.duel.state.battlefield) {
      const view = this.views.get(perm.iid);
      if (view) this.syncTileCue(view, perm, view.scaleX);
    }
    this.syncFaceTargeting();
    this.syncTargetPrompt();
    this.syncButton();
    this.layoutStrip();
    this.markPickerCard(ref);
    // The phone's column and the sacrifice prompt keep their own words, so a notice says it there.
    const line = this.markedTargetLine();
    if (line && (this.phone || this.choosingSacrifice())) this.showTransientNotice(line);
  }

  /** The mark on a card or a player in the graveyard picker, which the board cannot show under it. */
  private markPickerCard(ref: TargetRef): void {
    if (!this.gravePicker || this.phone) return;
    this.gravePicker.getByName('duel-picker-mark')?.destroy();
    const spot = this.gravePickerSpots.find((option) => this.targetRefEquals(option.ref, ref));
    if (!spot) return;
    const mark = this.add.graphics().setName('duel-picker-mark');
    drawFocusBrackets(mark, spot.x, spot.y, spot.halfW + 6, spot.halfH + 6);
    this.gravePicker.add(mark);
  }

  /** Whether the arrows walk a choice here (`onChoiceNavigate`), so the shared keyboard focus waits. */
  private walksChoicesByKey(): boolean {
    if (this.ended || this.replayMode || this.inspect || this.zoneModal || this.pauseOverlay) return false;
    if (this.empowerChooser && this.pumpTickerStep) return true;
    if ((this.dutyPicker ?? this.lootPicker)?.container.active) return true;
    return !this.empowerChooser && !this.overlay && !this.tutorial && this.targetRefsForInput().length > 0;
  }

  private onChoiceNavigate(e: KeyboardEvent): void {
    if (this.ended || this.replayMode || this.animatingCombat || this.inspect || this.zoneModal || this.pauseOverlay) return;
    if (this.pumpTickerStep && this.empowerChooser) {
      // The ticker counts: right and up add one, left and down take one away.
      e.preventDefault();
      this.pumpTickerStep(e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.keyCode === 37 || e.keyCode === 40 ? -1 : 1);
      return;
    }
    const delta = e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.keyCode === 37 || e.keyCode === 38 ? -1 : 1;
    const picker = this.dutyPicker ?? this.lootPicker;
    if (picker?.container.active) {
      e.preventDefault();
      picker.move(delta);
      return;
    }
    if (this.empowerChooser || this.overlay || this.tutorial) return;
    const refs = this.targetRefsForInput();
    if (!refs.length) return;
    e.preventDefault();
    const current = refs.findIndex((ref) => this.keyboardTarget && this.targetRefEquals(ref, this.keyboardTarget));
    this.markTarget(current < 0
      ? firstMarkedTarget(refs, (ref) => this.targetController(ref), HUMAN)
      : refs[(current + delta + refs.length) % refs.length]);
  }

  private onTargetBackspace(e: KeyboardEvent): void {
    if (this.overlay || this.empowerChooser || this.inspect || this.zoneModal || this.pauseOverlay || this.isHumanChooseTarget()) return;
    if (this.pendingCasts && !this.pendingSacrifice) {
      e.preventDefault();
      this.undoTargetSelection();
    }
  }

  private onCancelKey(e: KeyboardEvent): void {
    e.preventDefault();
    if (this.versusBumperActive) return;
    if (this.replayOutcomeShell) {
      this.replayOutcomeShell.close();
      return;
    }
    if (this.empowerChooser) {
      this.closeEmpowerChooser();
      return;
    }
    if (this.inspect) {
      this.closeInspect();
      return;
    }
    if (this.carry) {
      this.cancelCarry();
      return;
    }
    if (this.landFan) {
      this.closeLandFan();
      return;
    }
    // A queued arrival target is mandatory and has no cancel path. Esc must
    // not turn into a hidden way to leave that choice via the pause menu.
    if (this.isHumanChooseTarget()) {
      this.showTransientNotice(CHOOSE_TARGET_FIRST);
      return;
    }
    if (this.pendingCasts) {
      this.cancelPendingTargeting(); // mirrors the right-click cancel path
      return;
    }
    // An open History closes before the menu opens over it.
    if (this.history.isOpen && this.history.tab.input?.enabled) {
      this.history.close();
      return;
    }
    if (this.replayMode) {
      this.exitReplayViewer();
      return;
    }
    // Nothing to cancel: Esc opens the in-game menu (playtest 2026-07-16).
    // Safe to call unconditionally — showPauseMenu's guards no-op while any
    // overlay/modal is up (the modal's own dismissal preset closes it; that handler
    // registered after this one, so this fires first and the guard holds) or
    // outside a human decision window, matching the ⚙ button.
    this.showPauseMenu();
  }

  private onHandClick(handIndex: number): void {
    if (this.isHumanChooseTarget() || this.pendingSacrifice) return;
    if (this.phone) {
      this.openPhoneFocus(handIndex);
      return;
    }
    this.castFromHand(handIndex, null);
  }

  /**
   * Play a hand card: a land at once; a spell through its choosers, then its
   * targets. `empowered` is the phone's choice already made in the card
   * focus (T-04); null asks in the desktop chooser when both are legal.
   * `promoted` is the same choice for a card with Promote.
   */
  private castFromHand(handIndex: number, empowered: boolean | null, promoted: boolean | null = null): void {
    this.clearManaPlanPreview();
    // Dimmed-card feedback names the reason; enumerated Tithe casts also admit
    // a discounted play when the legacy explanation sees only the full price.
    const hand = this.duel.state.players[HUMAN].hand;
    const legal = this.duel.legalActions(HUMAN);
    const casts = handCastChoices(legal, hand, handIndex);
    const reason = reasonUncastable(this.duel.state, CARD_DB, HUMAN, handIndex);
    // The core's legacy hand explanation does not account for Tithe's
    // discount. Its enumerated legal cast is the authority for that option.
    if (reason && !casts.some((cast) => cast.tithe)) {
      this.showSkipNotice(reason);
      return;
    }

    const cardId = this.duel.state.players[HUMAN].hand[handIndex];
    const d = def(CARD_DB, cardId);
    if (isType(d, 'land')) {
      this.act({ type: 'playLand', handIndex });
      return;
    }

    const skims = this.handSkims(legal, cardId, handIndex);
    if (casts.length === 0 && skims.length === 0) {
      // reasonUncastable only checks the first target spec; a rare multi-target
      // spell with a partially-satisfiable target set can still land here.
      this.showSkipNotice("You can't cast this right now.");
      return;
    }

    if (casts.length === 0) {
      this.act(skims[0]);
      return;
    }

    if (d.tithe || d.rite) {
      // A Rite card with nothing to choose skips the one-button chooser.
      if (!this.showSacrificeCastChooser(d, casts, skims)) this.continueCast(casts);
      return;
    }

    if (skims.length > 0) {
      this.showCastSkimChooser(d, casts, skims);
      return;
    }

    const normalCasts = casts.filter((cast) => cast.hauntlinked !== true);
    const hauntlinkedCasts = casts.filter((cast) => cast.hauntlinked === true);
    if (normalCasts.length > 0 && hauntlinkedCasts.length > 0) {
      this.showHauntlinkChooser(d, normalCasts, hauntlinkedCasts);
      return;
    }

    // Empower choice comes first: the enumerator only emits the empowered
    // variant when the extra cost is actually payable, so the chooser appears
    // exactly when the option is real (user decision 2026-07-17).
    const chosen = normalCasts.length > 0 ? normalCasts : hauntlinkedCasts;
    const narrowed = empowered === null ? chosen : chosen.filter((cast) => (cast.empowered ?? false) === empowered);
    this.startCast(narrowed.length > 0 ? narrowed : chosen, promoted);
  }

  private startCast(casts: Extract<Action, { type: 'castSpell' }>[], promoted: boolean | null = null): void {
    const modalId = this.actionCardId(casts[0]);
    // Promote: the creature to promote is the first pick on the board.
    const promotions = casts.filter((cast) => cast.promoteFrom !== undefined);
    if (modalId && promotions.length > 0) {
      const printed = casts.filter((cast) => cast.promoteFrom === undefined);
      if (promoted ?? printed.length === 0) this.beginTargetSelection(promotions);
      else if (promoted === false) this.startCast(printed);
      else this.showPromoteChooser(def(CARD_DB, modalId), printed, promotions);
      return;
    }
    if (modalId && def(CARD_DB, modalId).modal && casts.some((c) => c.modes !== undefined)) {
      this.showModeChooser(def(CARD_DB, modalId), casts);
      return;
    }
    if (casts.some((c) => c.empowered) && casts.some((c) => !c.empowered)) {
      const cardId = this.actionCardId(casts[0]);
      if (cardId) this.showEmpowerChooser(def(CARD_DB, cardId), casts);
      return;
    }
    this.continueCast(casts);
  }

  /** Darling casts share the hand-cast target selection and auto-mana submission path. */
  private startDarlingCast(casts: DarlingCastAction[]): void {
    if (casts.length === 0) return;
    const targeted = casts.some(cast => (cast.targets?.length ?? 0) > 0);
    if (!targeted) {
      const best = casts.reduce((left, right) => ((left.x ?? 0) >= (right.x ?? 0) ? left : right));
      this.act(best);
      return;
    }
    this.beginTargetSelection(casts);
  }

  /** The cast flow after any Empower choice: act, grave-pick, or target. */
  private continueCast(casts: Extract<Action, { type: 'castSpell' }>[], sacrificesChosen = false): void {
    const cardId = this.actionCardId(casts[0]);
    if (!sacrificesChosen && cardId && (casts[0].tithe || def(CARD_DB, cardId).rite)) {
      this.pendingSacrifice = { casts, selected: [] };
      this.pendingCasts = casts;
      this.sync();
      return;
    }
    const targeted = casts.some(cast => actionPicks(cast).length > 0);
    if (!targeted) {
      // untargeted; for X spells default to the biggest X
      const best = casts.reduce((x, y) => ((x.x ?? 0) >= (y.x ?? 0) ? x : y));
      if (!sacrificesChosen && this.carryEligibleFor(best)) this.beginCarry(best);
      else this.act(best);
      return;
    }
    this.beginTargetSelection(casts);
  }

  /**
   * Carry-cast phase 1 (CastIntent): the resolving click lifts the card
   * instead of casting it; a second click on the field submits the SAME
   * action instant cast would have, so replays stay byte-identical. Hand
   * casts only — Retell keeps its zone-modal flow, the tutorial keeps its
   * scripted single-click beats, and the Settings escape hatch restores
   * click-to-cast wholesale.
   */
  private carryEligibleFor(action: Extract<Action, { type: 'castSpell' }>): boolean {
    return (
      !this.tutorial &&
      !this.replayMode &&
      action.retell !== true &&
      action.whispers !== true &&
      this.handViewFor(action.handIndex) !== undefined &&
      this.handPoses.get(action.handIndex) !== undefined &&
      carryCastEligible({
        targeted: false,
        touch: this.touch,
        // A card lifted for a second click has nowhere to go without a mouse.
        instantCast: Services.save.data.settings.instantCast || keyboardInUse(),
      })
    );
  }

  private beginCarry(action: Extract<Action, { type: 'castSpell' }>): void {
    const handIndex = action.handIndex;
    const view = this.handViewFor(handIndex);
    const home = this.handPoses.get(handIndex);
    const cardId = this.duel.state.players[HUMAN].hand[handIndex];
    if (!view || !home || !cardId) {
      this.act(action);
      return;
    }
    const d = def(CARD_DB, cardId);
    const variant = displayVariantFor(Services.save.data, cardId);
    this.clearManaPlanPreview();
    this.zoom.dismissSticky();
    this.tweens.killTweensOf(view);
    // Lift from wherever the hover left the card, not its rest pose.
    const proxy = new CardView(this, view.x, view.y)
      .setScale(home.scale * 1.12)
      .setDepth(theme.depth.floats + 2)
      .setAlpha(0.98);
    view.setVisible(false);
    proxy.setCard(d, {
      fx: 'none',
      variant,
      fullArt: variant?.fullArt === true,
      landStyle: this.humanLandStyleFor(cardId),
    });
    const curtain = this.makeCarryCurtain();
    this.carry = {
      action,
      proxy,
      ghost: this.buildCarryGhost(d),
      curtain,
      pose: { x: view.x, y: view.y, vx: 0, vy: 0 },
      home,
      handView: view,
    };
  }

  /** Ghost tile at the exact slot the cast permanent will pack into. */
  private buildCarryGhost(d: CardDef): BoardCardView | null {
    const creature = isType(d, 'creature');
    if (!creature && !isType(d, 'artifact') && !isType(d, 'enchantment')) return null;
    const row = this.duel.state.battlefield.filter(
      (perm) =>
        perm.controller === HUMAN &&
        (perm.attachedTo === undefined || def(CARD_DB, perm.cardId).activated !== undefined) &&
        !isType(def(CARD_DB, perm.cardId), 'land') &&
        (creature ? isType(def(CARD_DB, perm.cardId), 'creature') : this.inPermanentBand(perm)),
    );
    const layout: PermanentRowLayout = creature
      ? this.myCreatureRowLayout(row.length + 1)
      : {
        align: 'right',
        x1: this.L.myPermanentBand.x1,
        cy: this.L.myPermanentBand.cy,
        usable: this.L.myPermanentBand.usable,
        tileWidth: PERMANENT_BAND_TILE_W,
        maxSpacing: PERMANENT_BAND_MAX_SPACING,
        baseScale: PERMANENT_BAND_SCALE,
        depth: 4,
        liftSelected: false,
      };
    const count = row.length + 1;
    const packed = packRow(count, layout.usable, layout.tileWidth, layout.maxSpacing, ROW_GUTTER);
    const scale = layout.baseScale * packed.scale;
    const x = this.permanentRowX(layout, packed, row.length, count, scale);
    const ghost = new BoardCardView(this, x, layout.cy, d);
    ghost.setScale(scale).setAlpha(0.3).setDepth(layout.depth - 1);
    return ghost;
  }

  private settleCarry(p: Phaser.Input.Pointer): void {
    const carry = this.carry;
    if (!carry) return;
    if (!carryDropAccepted(p.worldY, CARRY_HAND_TOP_Y)) {
      this.cancelCarry();
      return;
    }
    const action = carry.action;
    this.teardownCarry();
    this.act(action);
  }

  /** Immediate cleanup; the hand card returns to its rest pose in place. */
  private teardownCarry(): void {
    const carry = this.carry;
    if (!carry) return;
    this.carry = null;
    this.endCarryHint();
    carry.curtain.destroy();
    carry.ghost?.destroy();
    if (carry.proxy.active) carry.proxy.destroy();
    this.restoreCarriedHandView(carry);
  }

  private restoreCarriedHandView(carry: { handView: CardView | null; home: { x: number; y: number; scale: number; angle: number } }): void {
    if (!carry.handView?.active) return;
    carry.handView
      .setVisible(true)
      .setAlpha(1)
      .setScale(carry.home.scale)
      .setAngle(carry.home.angle)
      .setPosition(carry.home.x, carry.home.y);
  }

  /**
   * The curtain owns every pointer while a card is up: other controls go
   * inert without per-widget guards, and the next click is the drop/cancel.
   */
  private makeCarryCurtain(): Phaser.GameObjects.Rectangle {
    const curtain = this.add
      .rectangle(BOARD_CENTER_X, theme.design.height / 2, theme.design.width, theme.design.height, 0x000000, 0.001)
      .setDepth(theme.depth.floats + 1)
      .setInteractive({ useHandCursor: true });
    curtain.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (p.button === 2) this.cancelCarry();
    });
    curtain.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (p.rightButtonReleased()) return;
      this.settleCarry(p);
    });
    // A new player's first lift says what the next click does, until a duel is on record.
    const { stats, replays } = Services.save.data;
    if (this.carryHint === 'unused' && stats.wins + stats.losses === 0 && replays.length === 0) {
      this.carryHint = 'showing';
      this.layoutStrip();
    }
    return curtain;
  }

  private endCarryHint(): void {
    if (this.carryHint !== 'showing') return;
    this.carryHint = 'done';
    this.layoutStrip();
  }

  /**
   * Land-carry (the R2 design pass): with a legal drop, a mouse tap on the
   * Reserves pile fans the playable kinds instead of opening the modal;
   * picking one lifts it into the shared carry, ghosted by an incoming bead
   * at the end of your mana row. Touch, the tutorial, replays, and the
   * instantCast escape hatch all keep the modal; right-click always reads it.
   */
  private onReservePileTap(): void {
    if (this.isHumanChooseTarget()) return;
    if (this.landFan) {
      this.closeLandFan();
      return;
    }
    if (this.landFanEligible()) this.openLandFan();
    else this.showReserveModal(HUMAN);
  }

  private landFanEligible(): boolean {
    return (
      !this.touch &&
      !this.tutorial &&
      !this.replayMode &&
      !this.isHumanChooseTarget() &&
      !this.carry &&
      !Services.save.data.settings.instantCast &&
      this.duel
        .legalActions(HUMAN)
        .some((action) => action.type === 'playLand' && action.reserveIndex !== undefined)
    );
  }

  private openLandFan(): void {
    const view = this.duel.viewFor(HUMAN);
    const cardIds = view.you.landReserve ?? [];
    const groups = groupReserveSlots(cardIds, (index) => this.reserveLandAction(index) !== undefined)
      .filter((group) => group.playableIndex !== undefined);
    if (groups.length === 0) {
      this.showReserveModal(HUMAN);
      return;
    }
    const root = this.add.container(0, 0).setDepth(theme.depth.floats);
    // A transparent click-away layer beneath the fan closes it.
    const curtain = this.add
      .rectangle(BOARD_CENTER_X, theme.design.height / 2, theme.design.width, theme.design.height, 0x000000, 0.001)
      .setDepth(theme.depth.floats - 1)
      .setInteractive();
    curtain.on('pointerdown', () => this.closeLandFan());
    const pile = this.L.reservePiles.human;
    const slots = landFanSlots(groups.length, pile.x, pile.y);
    const full = this.motionLevel() === 'full';
    groups.forEach((group, i) => {
      const d = def(CARD_DB, group.cardId);
      const landStyle = this.humanLandStyleFor(group.cardId);
      const variant = displayVariantFor(Services.save.data, group.cardId);
      const v = new CardView(this, pile.x, pile.y).setScale(full ? 0.12 : 0.34);
      v.setCard(d, { fx: 'none', variant, fullArt: variant?.fullArt === true, landStyle });
      root.add(v);
      if (full) {
        this.tweens.add({
          targets: v,
          x: slots[i].x,
          y: slots[i].y,
          scale: 0.34,
          delay: i * 40,
          duration: 170,
          ease: 'Back.easeOut',
        });
      } else {
        v.setPosition(slots[i].x, slots[i].y);
      }
      if (group.count > 1) {
        const badge = this.add
          .text(slots[i].x + 40, slots[i].y - 62, `×${group.count}`, {
            fontFamily: theme.fonts.ui,
            fontSize: `${theme.type.caption}px`,
            fontStyle: '700',
            color: theme.colors.body,
            backgroundColor: theme.colors.panelFill,
            padding: { x: 6, y: 2 },
          })
          .setOrigin(0.5)
          .setAlpha(full ? 0 : 1);
        root.add(badge);
        if (full) this.tweens.add({ targets: badge, alpha: 1, delay: i * 40 + 120, duration: 120 });
      }
      v.enableInput();
      v.on('pointerdown', (p: Phaser.Input.Pointer) => {
        if (p.button === 2) this.closeLandFan();
      });
      v.on('pointerup', (p: Phaser.Input.Pointer) => {
        if (p.rightButtonReleased()) return;
        const action =
          group.playableIndex !== undefined ? this.reserveLandAction(group.playableIndex) : undefined;
        if (!action) {
          this.closeLandFan();
          return;
        }
        const origin = { x: v.x, y: v.y };
        this.closeLandFan();
        if (keyboardInUse()) {
          this.act(action);
          return;
        }
        this.beginLandCarry(action, d, variant, landStyle, origin);
      });
    });
    this.landFan = { root, curtain };
  }

  private closeLandFan(): void {
    const fan = this.landFan;
    if (!fan) return;
    this.landFan = null;
    fan.curtain.destroy();
    fan.root.destroy();
  }

  private beginLandCarry(
    action: Extract<Action, { type: 'playLand' }>,
    d: CardDef,
    variant: CardVariant | undefined,
    landStyle: string | undefined,
    origin: { x: number; y: number },
  ): void {
    const proxy = new CardView(this, origin.x, origin.y)
      .setScale(0.4)
      .setDepth(theme.depth.floats + 2)
      .setAlpha(0.98);
    proxy.setCard(d, { fx: 'none', variant, fullArt: variant?.fullArt === true, landStyle });
    this.carry = {
      action,
      proxy,
      ghost: this.buildLandStripGhost(),
      curtain: this.makeCarryCurtain(),
      pose: { x: origin.x, y: origin.y, vx: 0, vy: 0 },
      // Cancel shrinks the card back into the pile it came from.
      home: {
        x: this.L.reservePiles.human.x,
        y: this.L.reservePiles.human.y,
        scale: this.L.reservePiles.human.cardScale,
        angle: 0,
      },
      handView: null,
    };
  }

  /** The land's destination: a pulsing incoming bead at your mana row's end. */
  private buildLandStripGhost(): Phaser.GameObjects.GameObject {
    const x = this.myManaRowEndX ?? this.L.myManaStrip.x0;
    const ghost = this.add
      .circle(x, this.L.myManaStrip.cy, this.L.myManaStrip.pipSize / 2 + 4)
      .setStrokeStyle(2, colorInt(theme.colors.gold), 0.85)
      .setFillStyle(colorInt(theme.colors.gold), 0.12)
      .setDepth(theme.depth.floats);
    if (this.motionLevel() === 'full') {
      this.tweens.add({ targets: ghost, alpha: 0.45, duration: 420, yoyo: true, repeat: -1 });
    }
    return ghost;
  }

  private cancelCarry(): void {
    const carry = this.carry;
    if (!carry) return;
    // Mirrors the pendingCasts cancel: end on a sync so the hand (playability
    // dots included) rebuilds from state rather than hand-restored poses.
    const finish = (): void => {
      if (carry.proxy.active) carry.proxy.destroy();
      this.restoreCarriedHandView(carry);
      this.sync();
      this.maybeAutoSkip();
      this.endTurnTick();
    };
    if (this.motionLevel() !== 'full') {
      this.teardownCarry();
      finish();
      return;
    }
    this.carry = null;
    this.endCarryHint();
    carry.curtain.destroy();
    carry.ghost?.destroy();
    this.tweens.add({
      targets: carry.proxy,
      x: carry.home.x,
      y: carry.home.y,
      scaleX: carry.home.scale,
      scaleY: carry.home.scale,
      angle: carry.home.angle,
      duration: theme.motion.fast,
      ease: 'Back.easeOut',
      onComplete: finish,
    });
  }

  /** Per-frame carry follow: the proxy springs after the cursor with a velocity lean. */
  update(_time: number, delta: number): void {
    const carry = this.carry;
    if (!carry) return;
    const pointer = this.input.activePointer;
    carry.pose = stepCarryFollow(
      carry.pose,
      { x: pointer.worldX, y: pointer.worldY },
      delta,
      this.motionLevel(),
    );
    carry.proxy.setPosition(carry.pose.x, carry.pose.y);
    carry.proxy.setAngle(carryTiltDeg(carry.pose.vx, this.motionLevel()));
  }

  private onBattlefieldClick(iid: number): void {
    if (this.isHumanChooseTarget()) {
      this.tryTarget({ kind: 'permanent', iid });
      return;
    }
    if (this.pendingCasts) {
      this.tryTarget({ kind: 'permanent', iid });
      return;
    }
    const a = this.duel.awaiting;
    if (!('player' in a) || a.player !== HUMAN) return;
    const st = this.duel.state;
    const perm = st.battlefield.find((p) => p.iid === iid);
    if (!perm) return;

    // Link or move a Hauntlink permanent wherever the engine allows it: your
    // own main phase and every Charm-speed window, including the revision-4
    // Hauntlink-only window (the legal-action filter inside decides). A rig
    // goes on in your Morning or Afternoon the same way.
    if (this.beginLinkTargeting(iid)) return;
    if (this.beginActivate(iid)) return;
    if (this.beginBoost(iid)) return;
    // Main and every response window; null in the attacker and blocker steps.
    const dutyReason = this.dutyBlockedReason(iid);
    if (dutyReason) this.showTransientNotice(dutyReason);

    if (a.kind === 'declareAttackers') {
      if (!eligibleAttackers(st, CARD_DB, HUMAN).includes(iid)) return;
      const toggle = toggleAttacker(this.selectedAttackers, iid, this.rageAttackers());
      this.selectedAttackers = toggle.selected;
      if (toggle.refused) this.showTransientNotice(rageMustAttackNotice(def(CARD_DB, perm.cardId).name));
      this.sync();
      return;
    }

    if (a.kind === 'declareBlockers' && st.combat) {
      const opts = blockOptions(st, CARD_DB, HUMAN, st.combat);
      if (perm.controller === HUMAN) {
        // toggle/select a blocker
        const existing = this.blockAssignments.findIndex((b) => b.blocker === iid);
        if (existing >= 0) {
          this.blockAssignments.splice(existing, 1);
          this.pendingBlocker = null;
        } else if (opts.some((o) => o.blocker === iid)) {
          this.pendingBlocker = this.pendingBlocker === iid ? null : iid;
        }
      } else if (this.pendingBlocker !== null) {
        const opt = opts.find((o) => o.blocker === this.pendingBlocker);
        if (opt && opt.canBlock.includes(iid)) {
          // The per-attacker cap used to be enforced only at validation, so a
          // tap past it was silently swallowed and read as a bug in playtest
          // (2026-07-30). Refuse at the tap, with the rule named.
          const already = this.blockAssignments.filter((b) => b.attacker === iid).length;
          if (already >= RULES.maxBlockersPerAttacker) {
            this.showSkipNotice(
              `At most ${RULES.maxBlockersPerAttacker} creatures can block one attacker.`,
            );
            this.sync();
            return;
          }
          this.blockAssignments.push({ blocker: this.pendingBlocker, attacker: iid });
          this.pendingBlocker = null;
          const assigned = this.blockAssignments.filter((b) => b.attacker === iid).length;
          if (assigned === 1 && minimumBlockersForAttacker(st, CARD_DB, iid) === 2) {
            // First blocker onto a Dreaded attacker: nudge for the second.
            this.showSkipNotice(`${def(CARD_DB, perm.cardId).name} is Dreaded. Add a second blocker.`);
          } else if (assigned >= 2) {
            // Gang-blocks surface the cap as a running count.
            this.showSkipNotice(
              `${assigned}/${RULES.maxBlockersPerAttacker} blockers on ${def(CARD_DB, perm.cardId).name}.`,
            );
          }
        }
      } else if (st.combat.attackers.includes(iid)) {
        // An attacker first: the block starts from your side, as the prompt says.
        if (opts.length === 0) this.showTransientNotice('None of your creatures can block.');
        else this.pulsePrompt();
      }
      this.sync();
    }
  }

  /** Name of a Dreaded attacker currently assigned exactly one blocker, if any. */
  private dreadedShortfall(): string | null {
    const st = this.duel.state;
    const counts = new Map<number, number>();
    for (const b of this.blockAssignments) counts.set(b.attacker, (counts.get(b.attacker) ?? 0) + 1);
    for (const [attacker, n] of counts) {
      const perm = st.battlefield.find((p) => p.iid === attacker);
      if (!perm) continue;
      if (n < minimumBlockersForAttacker(st, CARD_DB, attacker)) {
        return def(CARD_DB, perm.cardId).name;
      }
    }
    return null;
  }

  /**
   * Touch tap on a battlefield tile. Anywhere a click has meaning today the
   * tap does exactly that; an ACTION-LESS permanent, yours or the foe's,
   * inspects directly instead — the plan's tap-actionless-cards rule (§1.3),
   * the touch stand-in for right-click.
   */
  private onBattlefieldTap(iid: number, d: CardDef): void {
    if (this.isHumanChooseTarget()) {
      this.onBattlefieldClick(iid); // mandatory arrival targeting: tap = pick this target
      return;
    }
    if (this.pendingCasts) {
      this.onBattlefieldClick(iid); // targeting: tap = pick this target
      return;
    }
    const perm = this.duel.state.battlefield.find((p) => p.iid === iid);
    if (!perm) return;
    if (perm.controller === HUMAN) {
      if (this.ownTapActs(iid)) this.onBattlefieldClick(iid); // Duty confirm/target, attacker toggle, or blocker pick
      else {
        // The card's own note, and why its Duty can't be used right now.
        const note = [this.permanentNote(iid), this.dutyBlockedReason(iid)].filter((line) => line !== null).join('\n');
        this.showInspect(d, displayVariantFor(Services.save.data, d.id), undefined, note || null, iid);
      }
      return;
    }
    const a = this.duel.awaiting;
    if (
      'player' in a &&
      a.player === HUMAN &&
      a.kind === 'declareBlockers' &&
      this.pendingBlocker !== null
    ) {
      this.onBattlefieldClick(iid); // assigning a block to this attacker
      return;
    }
    this.showInspect(d, undefined, undefined, this.permanentNote(iid), iid);
  }

  /** Whether a tap on your own permanent does something right now, as onBattlefieldClick would. */
  private ownTapActs(iid: number): boolean {
    const a = this.duel.awaiting;
    if (!('player' in a) || a.player !== HUMAN) return false;
    if ([this.linkActionsFor(iid), this.activateActionsFor(iid), this.boostActionsFor(iid)].some((actions) => actions.length > 0)) return true;
    const st = this.duel.state;
    if (a.kind === 'declareAttackers') return eligibleAttackers(st, CARD_DB, HUMAN).includes(iid);
    if (a.kind === 'declareBlockers' && st.combat) {
      return this.blockAssignments.some((block) => block.blocker === iid)
        || blockOptions(st, CARD_DB, HUMAN, st.combat).some((option) => option.blocker === iid);
    }
    return false;
  }

  // ---------------------------------------------------------------------
  // Public zone browser: graveyards, severed cards, and your deck
  // ---------------------------------------------------------------------

  private canOpenZoneModal(): boolean {
    if (
      this.ended ||
      this.overlay ||
      this.inspect ||
      this.pendingCasts ||
      this.carry ||
      this.pauseOverlay ||
      this.gravePicker ||
      this.animatingCombat ||
      this.zoneModal ||
      this.isHumanChooseTarget()
    )
      return false;
    return this.isHumanTurnDecision();
  }

  /** A pile's hover tip: its name, its count, and what a click on it would do now. */
  private pileTipText(player: PlayerId, zone: PileZone): string {
    const side = player === HUMAN ? this.duel.viewFor(HUMAN).you : this.duel.viewFor(HUMAN).opp;
    const { hand, deck, graveyard } = this.duel.state.players[player];
    const count = zone === 'hand' ? hand.length : zone === 'deck' ? deck.length : zone === 'graveyard' ? graveyard.length
      : zone === 'severed' ? side.severed.length : zone === 'pearls' ? this.heldPearls(player).length : side.landReserve?.length ?? 0;
    const opens = count > 0 && this.canOpenZoneModal() && zone !== 'hand' && (zone !== 'deck' || player === HUMAN);
    const click = !opens ? null
      : zone === 'warchest' && player === HUMAN && this.landFanEligible() ? 'Click to play one.' : 'Click to look.';
    return pileTip(player === HUMAN, zone, count, click);
  }

  /** A click on a pile: open it, or say beside it in a few words why it cannot open now. */
  private onPileTap(pile: PileView, open: () => void): void {
    const reason = this.phone || this.replayMode || this.ended ? null
      : this.pendingCasts ? 'Choose a target first, or cancel the spell.'
        : this.isHumanChooseTarget() ? 'Choose a target first.'
          : this.animatingCombat ? 'You can look here when combat ends.'
            : !this.isHumanTurnDecision() ? 'You can look here on your turn.' : null;
    if (reason) pile.say(reason);
    else open();
  }

  private showZoneModal(player: PlayerId, zone: ViewableZone): void {
    if (!this.canOpenZoneModal()) return;
    if (zone === 'deck' && player !== HUMAN) return;
    if (this.phoneChrome) {
      this.openPhoneZone(player, zone);
      return;
    }

    const view = this.duel.viewFor(HUMAN);
    const cardIds = zone === 'deck'
      ? this.duel.state.players[player].deck
      : zone === 'graveyard'
        ? this.duel.state.players[player].graveyard
        : player === HUMAN
          ? view.you.severed
          : view.opp.severed;
    const owner = player === HUMAN ? 'Your' : "Opponent's";
    const zoneLabel = zone === 'graveyard' ? 'graveyard' : 'severed cards';
    // The graveyard is the one viewable zone whose ORDER is a rule (`raise
    // top`), so its header states the reading direction the grid now uses.
    const order = zone === 'graveyard' && cardIds.length > 1 ? ' · newest first' : '';
    const title = zone === 'deck'
      ? `Your deck · ${cardsLabel(cardIds.length)} left`
      : `${owner} ${zoneLabel} · ${cardIds.length}${order}`;
    // Your graveyard is where Retell decisions happen, and the modal covers
    // the board's mana strip: restate the untapped summary in the header.
    const subtitle =
      player === HUMAN && zone === 'graveyard' ? this.untappedManaSubtitle() : undefined;
    const modal = showZoneContents(this, {
      title,
      entries: zone === 'graveyard'
        ? this.graveyardEntries(cardIds, player)
        : this.zoneEntries(cardIds, player === HUMAN),
      ...(subtitle ? { subtitle } : {}),
      emptyText: zone === 'deck' ? 'No cards left.' : zone === 'severed' ? 'No cards severed.' : 'No cards here.',
      dimAlpha: 0.62,
      escToClose: true,
      tapDimToClose: true,
      depth: theme.depth.overlay,
      attachZoom: (tile, entry) => this.zoom.attach(tile, entry.card, entry.variant, entry.landStyle),
      onClose: () => this.closeZoneModal(),
      onInspect: (card, variant, landStyle) => {
        this.zoneModalReturn = () => this.showZoneModal(player, zone);
        this.showInspect(card, variant, landStyle);
      },
    });
    this.zoneModal = modal;
    this.zoneGuard.open(this.overlayGuardTargets());
  }

  /** Public reserve contents, with the existing land-play action moved off the always-on strip. */
  private showReserveModal(player: PlayerId): void {
    if (!this.canOpenZoneModal()) return;
    if (this.phoneChrome) {
      this.openPhoneZone(player, 'reserves');
      return;
    }
    const view = this.duel.viewFor(HUMAN);
    const cardIds = player === HUMAN ? view.you.landReserve ?? [] : view.opp.landReserve ?? [];
    const owner = player === HUMAN ? 'Your' : "Opponent's";
    const modal = showZoneContents(this, {
      title: `${owner} Warchest Reserves · ${cardIds.length}`,
      entries: this.reserveZoneEntries(cardIds, player),
      emptyText: 'No lands in the Warchest Reserves.',
      dimAlpha: 0.62,
      escToClose: true,
      tapDimToClose: true,
      depth: theme.depth.overlay,
      attachZoom: (tile, entry) => this.zoom.attach(tile, entry.card, entry.variant, entry.landStyle),
      onClose: () => this.closeZoneModal(),
      onInspect: (card, variant, landStyle) => {
        this.zoneModalReturn = () => this.showReserveModal(player);
        this.showInspect(card, variant, landStyle);
      },
    });
    this.zoneModal = modal;
    this.zoneGuard.open(this.overlayGuardTargets());
  }

  private heldPearls(player: PlayerId): Permanent[] {
    return this.duel.state.battlefield.filter((perm) => perm.controller === player && isPearl(def(CARD_DB, perm.cardId)));
  }

  /** All five kinds in their one order, the ones this side lacks faded; yours can be used from here. */
  private pearlEntries(player: PlayerId): ZoneContentsEntry[] {
    const held = this.heldPearls(player);
    return PEARLS.map((card) => {
      const perm = held.find((entry) => entry.cardId === card.id);
      if (!perm) return { card, count: 0, badge: null, absent: true };
      if (player !== HUMAN) return { card, count: 1, badge: null };
      const usable = this.activateActionsFor(perm.iid).length > 0;
      return {
        card,
        count: 1,
        badge: null,
        action: usable
          ? { label: 'Use', cost: card.activated.cost.mana, onSelect: () => { this.beginActivate(perm.iid); } }
          : { label: dutyBlockedLabel(this.dutyBlocker(perm.iid)), enabled: false, onSelect: () => {} },
      };
    });
  }

  private pearlTitle(player: PlayerId): string {
    return `${player === HUMAN ? 'Your' : "Opponent's"} Pearls · ${this.heldPearls(player).length} of ${PEARLS.length}`;
  }

  /** The Pearl window: look at a side's Pearls, and use your own. */
  private showPearlModal(player: PlayerId): void {
    if (!this.canOpenZoneModal()) return;
    if (this.phoneChrome) {
      this.openPhoneZone(player, 'pearls');
      return;
    }
    this.zoneModal = showZoneContents(this, {
      title: this.pearlTitle(player),
      entries: this.pearlEntries(player),
      ...(player === HUMAN ? { subtitle: this.untappedManaSubtitle() } : {}),
      dimAlpha: 0.62,
      escToClose: true,
      tapDimToClose: true,
      depth: theme.depth.overlay,
      attachZoom: (tile, entry) => this.zoom.attach(tile, entry.card),
      onClose: () => this.closeZoneModal(),
      onInspect: (card) => {
        this.zoneModalReturn = () => this.showPearlModal(player);
        this.showInspect(card);
      },
    });
    this.zoneGuard.open(this.overlayGuardTargets());
  }

  private showLandsModal(player: PlayerId): void {
    if (!this.canOpenZoneModal()) return;
    if (this.phoneChrome) {
      this.openPhoneZone(player, 'lands');
      return;
    }

    const lands = this.battlefieldLands(player);
    const untapped = lands.filter((land) => !land.tapped).length;
    const owner = player === HUMAN ? 'Your' : "Opponent's";
    const activeWarchest = this.isReserveDuel();
    const modal = showZoneContents(this, {
      title: activeWarchest
        ? `${owner} Active Warchest · ${lands.length} (${untapped} untapped)`
        : `${owner} lands · ${lands.length} (${untapped} untapped)`,
      entries: this.landZoneEntries(lands, player === HUMAN),
      emptyText: activeWarchest ? 'No lands in the Active Warchest.' : 'No lands on the battlefield.',
      dimAlpha: 0.62,
      escToClose: true,
      tapDimToClose: true,
      depth: theme.depth.overlay,
      attachZoom: (tile, entry) => this.zoom.attach(tile, entry.card, entry.variant, entry.landStyle),
      onClose: () => this.closeZoneModal(),
      onInspect: (card, variant, landStyle) => {
        this.zoneModalReturn = () => this.showLandsModal(player);
        this.showInspect(card, variant, landStyle);
      },
    });
    this.zoneModal = modal;
    this.zoneGuard.open(this.overlayGuardTargets());
  }

  /**
   * The phone's zones (W-GraveYours, W-GraveFoe, W-Severed, W-Reserves): the
   * cards on a sheet over the left column and the centre, and in the command
   * column the zone's tabs, the picked card in full, and what it can do from
   * here, with its main action across the foot. It stands in for the zone
   * modal, so every "is a zone open" check holds while it is up.
   */
  private openPhoneZone(player: PlayerId, tab: PhoneZoneTab): void {
    // In the tutorial a folded hand opens on the card the lesson asks for.
    const lesson = this.tutorial && tab === 'hand' ? this.tutorialHandIndex(tutorialCue(this.buildTutorialInput()).kind) : null;
    // The Pearls open on one you can use, or at least hold.
    const pearls = tab === 'pearls' ? this.pearlEntries(player) : [];
    const usable = pearls.findIndex((entry) => entry.action !== undefined && entry.action.enabled !== false);
    const pearl = Math.max(0, usable >= 0 ? usable : pearls.findIndex((entry) => !entry.absent));
    const pick = lesson === null ? pearl : handDisplayOrder(this.duel.state.players[HUMAN].hand, CARD_DB).indexOf(lesson);
    this.phoneZone = { player, tab, pick };
    this.phoneHistoryOpen = false;
    this.drawPhoneZone();
  }

  private phoneZoneEntries(zone: { player: PlayerId; tab: PhoneZoneTab }): ZoneContentsEntry[] {
    const { player, tab } = zone;
    const view = this.duel.viewFor(HUMAN);
    const side = player === HUMAN ? view.you : view.opp;
    if (tab === 'graveyard') return this.graveyardEntries(this.duel.state.players[player].graveyard, player);
    if (tab === 'severed') return this.zoneEntries(side.severed, player === HUMAN);
    if (tab === 'deck') return this.zoneEntries(this.duel.state.players[HUMAN].deck, true);
    if (tab === 'hand') return this.handZoneEntries();
    if (tab === 'pearls') return this.pearlEntries(player);
    if (tab === 'reserves') return this.reserveZoneEntries(side.landReserve ?? [], player);
    return this.landZoneEntries(this.battlefieldLands(player), player === HUMAN);
  }

  /** A tile's actions, the one the foot carries first: a Whispers cast before Preserve. */
  private phoneZoneActions(entry: ZoneContentsEntry): ZoneContentsAction[] {
    return [...(entry.additionalActions ?? []), ...(entry.action ? [entry.action] : [])];
  }

  private phoneZoneTitle(zone: { player: PlayerId; tab: PhoneZoneTab }): string {
    const owner = zone.player === HUMAN ? 'Your' : "Opponent's";
    const count = this.phoneZoneEntries(zone).reduce((n, entry) => n + entry.count, 0);
    switch (zone.tab) {
      case 'graveyard': return `${owner} graveyard · ${count}${count > 1 ? ' · newest first' : ''}`;
      case 'severed': return `${owner} severed cards · ${count}`;
      case 'deck': return `Your deck · ${cardsLabel(count)} left`;
      case 'hand': return `Your hand · ${count}`;
      case 'pearls': return this.pearlTitle(zone.player);
      case 'reserves': return `${owner} Warchest Reserves · ${count}`;
      case 'lands': {
        const lands = this.battlefieldLands(zone.player);
        const untapped = lands.filter((land) => !land.tapped).length;
        return `${owner} ${this.isReserveDuel() ? 'Active Warchest' : 'lands'} · ${lands.length} (${untapped} untapped)`;
      }
    }
  }

  private drawPhoneZone(): void {
    const chrome = this.phoneChrome;
    const zone = this.phoneZone;
    if (!chrome || !zone) return;
    this.zoneModal?.container.destroy();
    this.zoneGuard.close();
    const entries = this.phoneZoneEntries(zone);
    zone.pick = Math.max(0, Math.min(zone.pick, entries.length - 1));
    const graveyard = zone.tab === 'graveyard';
    const tiles: SheetArtTile[] = entries.map((entry, i) => {
      const actions = this.phoneZoneActions(entry);
      // A graveyard card names what it can do from there ("Whispers", "Retell"),
      // muted while it cannot (the foe's card, or the mana is short).
      const lead = actions[0];
      const card = entry.card;
      const mechanic = entry.deadline ? 'Whispers' : card.retell ? 'Retell' : card.preserve ? 'Preserve' : null;
      const chip = !graveyard ? null
        : lead ? { label: lead.label.startsWith('Whisper') ? 'Whispers' : lead.label, live: lead.enabled !== false }
          : mechanic ? { label: mechanic, live: false } : null;
      return {
        card: entry.card,
        variant: entry.variant,
        landStyle: entry.landStyle,
        pill: null,
        // The hand's tiles carry their costs, as its rows do.
        costs: zone.tab === 'hand',
        // A Warchest stack always says how many; elsewhere only a pile of copies does.
        badge: entry.badge !== undefined ? entry.badge : zone.tab === 'reserves' || entry.count > 1 ? `x${entry.count}` : null,
        chip,
        absent: entry.absent,
        selected: i === zone.pick,
        onTap: () => {
          if (this.phoneZone !== zone) return;
          zone.pick = i;
          this.drawPhoneZone();
        },
      };
    });
    const sheet = drawDuelSheet(this, duelSheet(this.phone!), {
      title: this.phoneZoneTitle(zone),
      // Every colour this side can make, which the block folds into "+N" past two.
      subtitle: this.untappedManaSubtitle(zone.player),
      onClose: () => this.closePhoneZone(),
      tiles,
      scroll: { offset: zone.scroll ?? 0, onScroll: (offset) => { zone.scroll = offset; } },
      empty: zone.tab === 'deck' ? 'No cards left.' : zone.tab === 'severed' ? 'No cards severed.'
        : zone.tab === 'hand' ? 'No cards in hand.'
        : zone.tab === 'reserves' ? 'No lands in the Warchest Reserves.' : zone.tab === 'lands' ? 'No lands yet.' : 'No cards here.',
    });
    this.zoneModal = { container: sheet, close: () => this.closePhoneZone(), showPage: () => {} };
    this.syncHand();
    this.syncButton();
    const keep = new Set<Phaser.GameObjects.GameObject>([...chrome.footTargets(), ...chrome.columnTargets()]);
    this.zoneGuard.open(this.overlayGuardTargets().filter((target) => !keep.has(target)));
    this.tutorialTick();
  }

  private phoneZonePrompt(zone: { player: PlayerId; tab: PhoneZoneTab; pick: number }): { panel: PhoneZonePanel; foot: PhoneFoot } {
    const view = this.duel.viewFor(HUMAN);
    const side = zone.player === HUMAN ? view.you : view.opp;
    const swap = (tab: PhoneZoneTab) => () => {
      if (this.phoneZone !== zone) return;
      this.phoneZone = { ...zone, tab, pick: 0, scroll: 0 };
      this.drawPhoneZone();
    };
    const tab = (label: string, count: number, to: PhoneZoneTab) => ({ label: `${label} · ${count}`, active: zone.tab === to, onTap: swap(to) });
    // The hand's sheet and the Pearls' stand alone; every other zone you may look at is a tab
    // of one sheet. Your deck is a sorted list of what is left, never its order.
    const tabs = zone.tab === 'hand' || zone.tab === 'pearls' ? [] : [
      tab('Graveyard', this.duel.state.players[zone.player].graveyard.length, 'graveyard'),
      ...(SEVER_ENABLED ? [tab('Severed', side.severed.length, 'severed')] : []),
      tab('Lands', this.battlefieldLands(zone.player).length, 'lands'),
      ...(this.isReserveDuel() ? [tab('Warchest', (side.landReserve ?? []).length, 'reserves')] : []),
      ...(zone.player === HUMAN ? [tab('Deck', this.duel.state.players[HUMAN].deck.length, 'deck')] : []),
    ];
    const entry = this.phoneZoneEntries(zone)[zone.pick] ?? null;
    const run = (action: ZoneContentsAction) => () => {
      if (action.enabled === false) return;
      this.closePhoneZone();
      action.onSelect();
    };
    const actions = entry ? this.phoneZoneActions(entry) : [];
    const [lead, ...rest] = actions;
    const card = entry?.card ?? null;
    const stats = card && isType(card, 'creature') ? ` · ${card.attack ?? 0}/${card.defense ?? 0}` : '';
    return {
      panel: {
        kind: 'zone',
        tabs,
        card,
        detail: card ? `${typeLine(card)}${stats}` : '',
        // A land says the mana it makes first (W-Reserves), as its face's tap row does.
        text: card ? [landManaLine(card), this.rulesOf(card)].filter(Boolean).join('\n') || null : null,
        deadline: entry?.deadline ?? null,
        actions: rest.map((action) => ({ label: action.label, cost: action.cost ?? null, enabled: action.enabled !== false, onTap: run(action) })),
        note: zone.tab === 'reserves' ? WARCHEST_NOTE : null,
      },
      foot: {
        left: null,
        primary: lead
          ? { label: lead.label, cost: lead.cost, enabled: lead.enabled !== false, onTap: run(lead) }
          : { label: 'Close', ghost: true, onTap: () => this.closePhoneZone() },
        wide: true,
      },
    };
  }

  private closePhoneZone(): void {
    if (!this.phoneZone) return;
    this.phoneZone = null;
    this.zoneModal?.container.destroy();
    this.closeZoneModal();
    this.syncHand();
    this.syncButton();
    this.tutorialTick();
  }

  /**
   * "Board full" on a side's strip (N-09) while it holds the creature cap: a
   * new token turns into an Overcharge there, and creature cards wait.
   */
  private syncBoardFullChip(player: PlayerId, full: boolean, board: { strip: readonly { x: number }[]; stripD: number; stripY: number }): void {
    const chip = this.phoneBoardFull[player];
    if (!full) {
      chip?.setVisible(false);
      return;
    }
    const half = player === AI ? this.phone!.oppHalf : this.phone!.myHalf;
    const last = board.strip[board.strip.length - 1];
    const x = last ? last.x + board.stripD / 2 + 14 : half.x + DUEL_PHONE.gap;
    if (chip) {
      chip.setPosition(x, board.stripY).setVisible(true);
      return;
    }
    const label = this.add.text(0, 0, 'Board full', {
      fontFamily: theme.fonts.ui, fontSize: `${theme.compactType.label}px`, fontStyle: theme.weight.w600, color: theme.colors.heading,
    }).setOrigin(0, 0.5);
    label.setX(12);
    const w = label.width + 24;
    const h = Math.max(24, label.height + 8);
    const plate = this.add.graphics()
      .fillStyle(theme.graphics.panelFill, 0.92).fillRoundedRect(0, -h / 2, w, h, h / 2)
      .lineStyle(1.5, colorInt(theme.colors.panelStroke), 1).strokeRoundedRect(0, -h / 2, w, h, h / 2);
    this.phoneBoardFull[player] = this.add.container(x, board.stripY, [plate, label]).setDepth(4).setName('board-full-chip');
  }

  private recordMandateClaim(e: Extract<GameEvent, { e: 'mandateChanged' }>, batch: readonly GameEvent[]): void {
    const permanentCard = (iid: number): string | undefined =>
      this.duel.state.battlefield.find((perm) => perm.iid === iid)?.cardId
        ?? departedInBatch(batch, iid)?.cardId
        ?? this.views.get(iid)?.card.id;
    const cards = mandateClaimCards(batch, batch.indexOf(e), (sid) => this.spellCards.get(sid), permanentCard);
    this.mandateClaims.push({ turn: this.duel.state.turn, to: e.to, reason: e.reason, cards });
    if (this.phoneMandate) this.drawPhoneMandate();
  }

  /**
   * Tapping the seal on the phone (N-04): the rules reminder and the cards on
   * either side whose text reads the Mandate, with whether each is on now, on
   * a sheet; the column lists this duel's claims, newest first. It stands in
   * for the zone modal, so every "is a zone open" check holds while it is up.
   */
  private openPhoneMandate(): void {
    if (this.ended || !this.phoneChrome || this.zoneModal || this.inspect) return;
    this.phoneMandate = true;
    this.phoneHistoryOpen = false;
    this.drawPhoneMandate();
  }

  private drawPhoneMandate(): void {
    const chrome = this.phoneChrome;
    if (!chrome || !this.phoneMandate) return;
    this.zoneModal?.container.destroy();
    this.zoneGuard.close();
    const holder = this.duel.state.mandateHolder;
    const since = [...this.mandateClaims].reverse().find((claim) => claim.to === holder);
    const who = holder === HUMAN ? 'you' : this.opponentShortName();
    const subtitle = holder === null || holder === undefined ? 'Unclaimed'
      : `Held by ${who}${since ? ` since turn ${since.turn}` : ''}`;
    const permanents = this.duel.state.battlefield.map((perm) => {
      const card = def(CARD_DB, perm.cardId);
      return { card, controller: perm.controller, text: rulesText(card), iid: perm.iid };
    });
    const rows = mandateCareRows(permanents, holder, HUMAN).map((row) => {
      const perm = permanents.find((entry) => entry.card.id === row.cardId)!;
      return {
        card: perm.card,
        name: shortCardName(perm.card.name),
        whose: row.mine ? 'yours' : `${this.opponentShortName()}'s`,
        line: row.line,
        active: row.active,
        onTap: () => {
          // The card reads in full; closing it comes back to the sheet.
          this.closePhoneMandate();
          this.zoneModalReturn = () => this.openPhoneMandate();
          this.showInspect(perm.card, undefined, undefined, null, perm.iid);
        },
      };
    });
    const sheet = drawDuelSheet(this, duelSheet(this.phone!), {
      title: 'The Mandate',
      subtitle,
      onClose: () => this.closePhoneMandate(),
      mandate: { reminder: MANDATE_REMINDER, rows },
    });
    this.zoneModal = { container: sheet, close: () => this.closePhoneMandate(), showPage: () => {} };
    this.syncHand();
    this.syncButton();
    const keep = new Set<Phaser.GameObjects.GameObject>([...chrome.footTargets(), ...chrome.columnTargets()]);
    this.zoneGuard.open(this.overlayGuardTargets().filter((target) => !keep.has(target)));
  }

  private phoneMandatePrompt(): { panel: PhoneClaimsPanel; foot: PhoneFoot } {
    const name = (cardId: string): string => shortCardName(def(CARD_DB, cardId).name);
    const rows = [...this.mandateClaims].reverse().map((claim) => ({
      title: `Turn ${claim.turn} · ${claim.to === HUMAN ? 'You' : this.opponentShortName()}`,
      detail: mandateClaimDetail(claim, name),
      combat: claim.reason === 'combat',
    }));
    return {
      panel: { kind: 'claims', rows },
      foot: { left: null, primary: { label: 'Close', ghost: true, onTap: () => this.closePhoneMandate() }, wide: true },
    };
  }

  private closePhoneMandate(): void {
    if (!this.phoneMandate) return;
    this.phoneMandate = false;
    this.zoneModal?.container.destroy();
    this.closeZoneModal();
    this.syncHand();
    this.syncButton();
  }

  private closeZoneModal(): void {
    if (!this.zoneModal) return;
    this.zoneModal = null;
    this.zoneGuard.close();
    this.maybeAutoSkip();
    this.endTurnTick();
  }

  /**
   * Retell casts keyed by the graveyard INDEX they cast from, not by card id:
   * the graveyard grid lists one tile per physical card, so two copies of the
   * same card each carry their own chip.
   */
  private retellActionsByGraveIndex(
    player: PlayerId,
    mechanic: 'retell' | 'whispers' = 'retell',
  ): Map<number, Extract<Action, { type: 'castSpell' }>[]> {
    const actions = new Map<number, Array<Extract<Action, { type: 'castSpell' }>>>();
    if (player !== HUMAN) return actions;
    const grave = this.duel.state.players[HUMAN].graveyard;
    for (const action of this.duel.legalActions(HUMAN)) {
      if (action.type !== 'castSpell' || action[mechanic] !== true || action.graveIndex === undefined) continue;
      if (!grave[action.graveIndex]) continue;
      const existing = actions.get(action.graveIndex);
      if (existing) existing.push(action);
      else actions.set(action.graveIndex, [action]);
    }
    return actions;
  }

  /**
   * Preserve actions keyed by graveyard index. Preserve is a main-phase,
   * stack-free paid action (rules.md "Preserve"), so it commits straight
   * through `act` like the Darling tax paydown and lets the engine solve the
   * mana. It had NO player-facing control at all until 2026-08-25: the engine
   * offered the action and the AI took it, but nothing in the UI ever did.
   */
  private preserveActionsByGraveIndex(
    player: PlayerId,
  ): Map<number, Extract<Action, { type: 'preserveCard' }>> {
    const actions = new Map<number, Extract<Action, { type: 'preserveCard' }>>();
    if (player !== HUMAN || this.pendingCasts) return actions;
    const grave = this.duel.state.players[HUMAN].graveyard;
    for (const action of this.duel.legalActions(HUMAN)) {
      if (action.type !== 'preserveCard') continue;
      if (!grave[action.graveIndex]) continue;
      actions.set(action.graveIndex, action);
    }
    return actions;
  }

  /** Every graveyard slot offering an action right now, for the pile alert. */
  private graveActionSlots(player: PlayerId): Set<number> {
    const slots = new Set<number>(this.retellActionsByGraveIndex(player).keys());
    for (const index of this.preserveActionsByGraveIndex(player).keys()) slots.add(index);
    if (player === HUMAN) for (const index of this.duel.viewFor(player).you.whispersLive) slots.add(index);
    return slots;
  }

  /**
   * The graveyard grid, newest first, one tile per physical card. Collapsing
   * duplicates and sorting by cost (which every other zone still does) made
   * the pile's order unreadable, and the order is a rule here: `raise top`
   * returns the most-recently-buried creature.
   */
  private graveyardEntries(cardIds: readonly string[], player: PlayerId): ZoneContentsEntry[] {
    const styled = player === HUMAN;
    const retellActions = this.retellActionsByGraveIndex(player);
    const whispersActions = this.retellActionsByGraveIndex(player, 'whispers');
    const liveWhispers = new Set(this.duel.viewFor(player).you.whispersLive);
    const preserveActions = this.preserveActionsByGraveIndex(player);
    const fodder = sacrificeCandidates(this.duel.instanceState, CARD_DB, HUMAN).length > 0;
    return orderedGraveyardSlots(cardIds).map((slot) => {
      const card = def(CARD_DB, slot.cardId);
      const casts = retellActions.get(slot.index);
      const preserve = preserveActions.get(slot.index);
      const whisperedCasts = whispersActions.get(slot.index);
      const whispered = liveWhispers.has(slot.index) && card.whispers !== undefined;
      // A Whispers carrier with Tithe (Cinderjaw, 2026-09-17) gets its own
      // chip: the enumerator lists the plain cast first, so routing the whole
      // list through continueCast would silently drop the fodder picker.
      // Zero fodder is legal too, as in the hand chooser, so a Tithe variant
      // the enumerator omitted is synthesized from the plain cast.
      const plainWhispers = whisperedCasts?.filter((cast) => !cast.tithe) ?? [];
      const titheWhispers = whisperedCasts?.filter((cast) => cast.tithe) ?? [];
      if (card.tithe && titheWhispers.length === 0) {
        titheWhispers.push(...plainWhispers.map((cast) => ({ ...cast, tithe: true as const, sacrifices: [] })));
      }
      const choice = graveActionChoice(
        casts !== undefined && card.retell !== undefined,
        preserve !== undefined && card.preserve !== undefined,
      );
      return {
        card,
        count: 1,
        // One card per tile: the count chip becomes the position marker, and
        // every tile below the top carries no chip at all.
        badge: slot.top ? 'Top' : null,
        ...(whispered ? { deadline: whispersDeadline(this.duel.state.activePlayer, player, HUMAN) } : {}),
        landStyle: styled ? this.humanLandStyleFor(slot.cardId) : undefined,
        variant: styled ? displayVariantFor(Services.save.data, slot.cardId) : undefined,
        ...(choice === 'retell' && casts && card.retell
          ? {
              action: {
                label: 'Retell',
                cost: card.retell.cost,
                onSelect: () => this.startCast(casts),
              },
            }
          : {}),
        ...(choice === 'preserve' && preserve && card.preserve
          ? {
              action: {
                label: 'Preserve',
                cost: card.preserve.cost,
                onSelect: () => this.act(preserve),
              },
            }
          : {}),
        ...(whispered && player === HUMAN && card.whispers
          ? {
              additionalActions: [
                {
                  label: 'Whisper for', cost: card.whispers.cost,
                  enabled: plainWhispers.length > 0,
                  onSelect: () => { if (plainWhispers.length > 0) this.startCast(plainWhispers); },
                },
                // No price on this chip: the fodder sets it, and the picker
                // previews it. Live only when a creature could be sacrificed,
                // like the hand chooser's "Sacrifice to cast".
                ...(card.tithe
                  ? [{
                      label: 'Whisper + Tithe',
                      enabled: titheWhispers.length > 0 && fodder,
                      onSelect: () => { if (titheWhispers.length > 0) this.startCast(titheWhispers); },
                    }]
                  : []),
              ],
            }
          : {}),
      };
    });
  }

  /**
   * The whole hand on the sheet, opened from "N more in hand" when the column
   * cannot list every card: one tile per card in the column's order, and Open
   * takes the picked card to its focus as a tap on its row would.
   */
  private handZoneEntries(): ZoneContentsEntry[] {
    const hand = this.duel.state.players[HUMAN].hand;
    return handDisplayOrder(hand, CARD_DB).map((handIdx) => ({
      card: def(CARD_DB, hand[handIdx]),
      count: 1,
      landStyle: this.humanLandStyleFor(hand[handIdx]),
      variant: displayVariantFor(Services.save.data, hand[handIdx]),
      action: { label: 'Open', onSelect: () => this.onHandClick(handIdx) },
    }));
  }

  private zoneEntries(cardIds: readonly string[], styled: boolean): ZoneContentsEntry[] {
    const counts = new Map<string, number>();
    for (const cardId of cardIds) counts.set(cardId, (counts.get(cardId) ?? 0) + 1);
    return [...counts]
      .map(([cardId, count]) => ({
        card: def(CARD_DB, cardId),
        count,
        landStyle: styled ? this.humanLandStyleFor(cardId) : undefined,
        variant: styled ? displayVariantFor(Services.save.data, cardId) : undefined,
      }))
      .sort((a, b) => this.compareZoneCards(a.card, b.card));
  }

  private landZoneEntries(lands: readonly Permanent[], styled: boolean): ZoneContentsEntry[] {
    const counts = new Map<string, number>();
    for (const land of lands) counts.set(land.cardId, (counts.get(land.cardId) ?? 0) + 1);
    return [...counts]
      .map(([cardId, count]) => ({
        card: def(CARD_DB, cardId),
        count,
        landStyle: styled ? this.humanLandStyleFor(cardId) : undefined,
        variant: styled ? displayVariantFor(Services.save.data, cardId) : undefined,
      }))
      .sort((a, b) => this.compareLandZoneCards(a.card, b.card));
  }

  private reserveZoneEntries(cardIds: readonly string[], player: PlayerId): ZoneContentsEntry[] {
    const groups = groupReserveSlots(
      cardIds,
      (index) => player === HUMAN && this.reserveLandAction(index) !== undefined,
    );
    return groups.map(({ cardId, count, playableIndex }) => {
      const action = playableIndex !== undefined ? this.reserveLandAction(playableIndex) : undefined;
      return {
        card: def(CARD_DB, cardId),
        count,
        landStyle: player === HUMAN ? this.humanLandStyleFor(cardId) : undefined,
        variant: player === HUMAN ? displayVariantFor(Services.save.data, cardId) : undefined,
        ...(action
          ? {
              action: {
                label: 'Play land',
                onSelect: () => this.act(action),
              },
            }
          : {}),
      };
    });
  }

  private compareZoneCards(a: CardDef, b: CardDef): number {
    const aLand = isType(a, 'land');
    const bLand = isType(b, 'land');
    if (aLand !== bLand) return aLand ? -1 : 1;

    const mv = manaValue(a.cost) - manaValue(b.cost);
    if (mv !== 0) return mv;

    const color = this.zoneColorKey(a).localeCompare(this.zoneColorKey(b));
    if (color !== 0) return color;

    const name = a.name.localeCompare(b.name);
    if (name !== 0) return name;

    return a.id.localeCompare(b.id);
  }

  private compareLandZoneCards(a: CardDef, b: CardDef): number {
    const color = this.zoneColorKey(a).localeCompare(this.zoneColorKey(b));
    if (color !== 0) return color;

    const name = a.name.localeCompare(b.name);
    if (name !== 0) return name;

    return a.id.localeCompare(b.id);
  }

  private zoneColorKey(card: CardDef): string {
    const colors = isType(card, 'land') && card.manaAbility?.length
      ? card.manaAbility
      : card.colors;
    const ranks = colors
      .map((color) => COLOR_SORT.indexOf(color))
      .filter((rank) => rank >= 0)
      .sort((a, b) => a - b);
    return ranks.length > 0 ? ranks.join('.') : 'z';
  }

  // ---------------------------------------------------------------------
  // Inspect overlay: right-click any card for the full CardView
  // ---------------------------------------------------------------------

  private showInspect(card: CardDef, variant?: CardVariant, landStyle?: string, note: string | null = null, iid?: number): void {
    if (this.ended) return;
    this.closeInspect();
    if (this.phoneChrome) {
      this.showPhoneInspect(this.phoneChrome, card, variant, landStyle, note, iid);
      return;
    }
    this.zoom.setSuppressed(true);
    // A hovered hand card can't receive pointerout once the guard disables
    // its zone (Phaser drops disabled objects from the over-list silently),
    // so it would stay raised at depth 40 forever. Rebuild the hand at rest
    // BEFORE guarding — the fresh views are what the guard then disables.
    // BUT never while a pick overlay is up: it hid the fan deliberately, and
    // a rebuild would resurrect it visible+enabled under the dim (touch
    // sticky-tap inspect path — adversarial review 2026-07-04); no hover can
    // be stuck then anyway, the overlay guard already deadened the fan.
    if (!this.overlay) this.syncHand();
    const width = 1280; // design-space constants (see buildZones)
    const height = 720;
    const c = this.add.container(0, 0).setDepth(110);
    // The dim covers the whole board: what is under it is out of view (the
    // a11y probe reads this the same way as the duel's choice overlays).
    c.setData('a11ySurface', { x: 0, y: 0, width, height });
    const dim = this.add
      .rectangle(width / 2, height / 2, width, height, 0x000000, 0.8)
      .setInteractive();
    c.add(dim);
    const view = new CardView(this, width / 2, height / 2);
    view.setScale(1.35).setCard(card, {
      fx: 'full',
      variant,
      fullArt: variant?.fullArt === true,
      landStyle,
    });
    c.add(view);
    // The tier as words (the face shows it only as a gem colour), atop the
    // keyword column: bottom-anchored over the panel, so larger text grows up
    // into the free band beside the card; with no panel it takes the panel's
    // place. Tokens have no rarity, as on the hover zoom.
    if (!card.token) {
      const hasGlossary = cardGlossaryEntries(card).length > 0;
      c.add(
        this.add
          .text(875, hasGlossary ? 150 - theme.space(3) : 150, rarityLine(card), {
            fontFamily: theme.fonts.ui,
            fontSize: `${theme.type.label}px`,
            fontStyle: theme.weight.w600,
            color: theme.colors.heading,
            wordWrap: { width: 300 },
          })
          .setOrigin(0, hasGlossary ? 1 : 0),
      );
    }
    addKeywordGlossaryPanel(this, c, card, { x: 875, y: 150, width: 300 });
    // The close hint sits on the title-safe bottom edge, measured from its own
    // height, so larger text grows it upward and never off the frame.
    const closeHint = this.add
      .text(width / 2, theme.design.safeBottom, this.touch ? 'Tap anywhere to close' : 'Click anywhere to close', {
        fontFamily: theme.fonts.ui,
        fontSize: `${theme.type.label}px`,
        color: theme.colors.muted,
      })
      .setOrigin(0.5, 1);
    // A battlefield creature's state the card face cannot print (1.9 A2.a:
    // "Provoked this turn."), on a plate between the card and the close hint;
    // the card rises, if it must, to keep clear of the plate.
    if (note) {
      const plate = this.statePlate(width / 2, 0, note);
      const plateHeight = plate.getBounds().height;
      plate.setY(closeHint.y - closeHint.height - theme.space(1) - plateHeight / 2);
      const cardBottom = plate.y - plateHeight / 2 - theme.space(1);
      view.setY(Math.min(view.y, cardBottom - (CARD_H * view.scaleY) / 2));
      c.add(plate);
    }
    c.add(closeHint);
    this.inspectMove = (p: Phaser.Input.Pointer) => view.setHoloPointer(p.worldX, p.worldY);
    this.input.on('pointermove', this.inspectMove);
    dim.on('pointerup', (p: Phaser.Input.Pointer) => {
      // Inspect opens on right-button DOWN; without this gate the release of
      // that same right-click lands on the dim and instantly closes it.
      if (p.rightButtonReleased()) return;
      this.closeInspect();
    });
    // Its own guard so closing restores exactly what IT disabled — pick
    // overlays keep their own (main) guard bookkeeping intact underneath.
    this.inspectGuard.open(this.overlayGuardTargets());
    this.inspect = c;
  }

  private closeInspect(): void {
    if (this.inspectMove) {
      this.input.off('pointermove', this.inspectMove);
      this.inspectMove = null;
    }
    if (this.inspect) {
      this.inspect.destroy();
      this.inspect = null;
      this.inspectGuard.close();
      if (this.phoneInspect) {
        this.phoneInspect = null;
        this.phoneChrome?.setStage(null);
        this.syncHand();
        this.syncButton();
      }
    }
    // Inspect launched from a zone modal returns there on close. Deferred a
    // tick: showInspect's own close-then-replace path must NOT bounce back
    // (the replacement inspect exists by the time this fires — memo kept).
    const reopen = this.zoneModalReturn;
    if (reopen) {
      this.time.delayedCall(0, () => {
        if (this.zoneModalReturn !== reopen || this.inspect) return;
        this.zoneModalReturn = null;
        if (!this.ended && !this.zoneModal) reopen();
      });
    }
    this.zoom.setSuppressed(this.ended);
    if (this.shownCard?.kept) this.releaseOpponentCard();
    // An open inspect pauses a pending auto-skip chain (the hop callback
    // bails); resume it here so closing the overlay doesn't strand the player
    // on a choice-free decision. All guards re-run inside maybeAutoSkip, so
    // the showInspect→closeInspect (replace) path schedules at most one hop
    // that then bails on the freshly opened overlay.
    this.maybeAutoSkip();
    this.endTurnTick(); // an inspect opened mid end-turn pauses it; resume now
  }

  // ---------------------------------------------------------------------
  // In-game pause / settings menu (⚙): Resume · quick toggles · Concede
  // ---------------------------------------------------------------------

  /**
   * Modal pause overlay behind the ⚙ button. Houses the moved Concede (two-tap,
   * still gated on it being your decision) plus quick Auto-skip / Sound / Music
   * toggles so the player can adjust mid-duel without leaving to Settings (which
   * would restart the duel). Never opens over a mulligan/pick or inspect overlay.
   */
  private showPauseMenu(): void {
    if (this.ended || this.overlay || this.inspect || this.pauseOverlay || this.zoneModal) return;
    // Only during your own decision window — never over a pick/inspect overlay,
    // mid-combat animation, or the AI's turn. That keeps the game from ending
    // behind the overlay (which would double-guard the board with the results
    // overlay) and means Concede is always valid while the menu is open.
    const closed = this.isHumanChooseTarget() ? CHOOSE_TARGET_FIRST
      : this.animatingCombat ? 'The menu opens when combat ends.'
        : !this.isHumanTurnDecision() ? 'The menu opens on your turn.' : null;
    if (closed) {
      this.showTransientNotice(closed);
      return;
    }
    this.concedeArmed = false;
    // The tutorial's coach cue must not sit over the menu; Resume restores it.
    this.coach?.setCueSuppressed(true);
    if (this.phoneChrome) {
      this.openPhoneMenu(this.phoneChrome);
      return;
    }
    const onOff = (v: boolean): string => (v ? 'On' : 'Off');
    const s = Services.save.data.settings;

    // The lesson has one way out; a duel has two, so its menu is a row taller.
    const lesson = this.tutorial || this.a11yTutorialChrome;
    const height = lesson ? 430 : 480;
    const at = (y: number): number => y - (height - 430) / 2;
    const shell = modalShell(this, {
      width: 420,
      height,
      dimAlpha: 0.82,
      dismissal: 'esc-and-dim',
      depth: theme.depth.modal,
      onClose: () => this.closePauseMenu(),
    });
    const c = shell.container;

    c.add(
      this.add
        .text(640, at(190), 'Menu', {
          fontFamily: theme.fonts.display,
          fontSize: `${theme.type.h1}px`,
          fontStyle: theme.weight.w700,
          color: theme.colors.heading,
        })
        .setOrigin(0.5),
    );
    c.add(
      this.add
        .text(640, at(226), this.leavingCostsTheDuel() ? `${this.matchupLabel()}\n${LEAVING_COUNTS_AS_LOSS}` : this.matchupLabel(), {
          fontFamily: theme.fonts.ui,
          fontSize: `${theme.type.caption}px`,
          color: theme.colors.muted,
          align: 'center',
          wordWrap: { width: 340 },
          resolution: 2,
        })
        .setOrigin(0.5),
    );

    const resume = themedButton(this, 640, at(276), 'Resume', {
      variant: 'primary',
      minWidth: 220,
      onTap: (p) => {
        if (p.rightButtonReleased()) return;
        shell.close();
      },
    });
    c.add(resume.container);

    // Toggles fill when on, but never in gold: Resume is the menu's one
    // primary action (the selection language ruled 2026-10-08).
    const autoSkip = themedButton(this, 640, at(326), `Auto-skip: ${onOff(s.autoSkip)}`, {
      variant: s.autoSkip ? 'selected' : 'ghost',
      minWidth: 220,
      onTap: (p) => {
        if (p.rightButtonReleased()) return;
        s.autoSkip = !s.autoSkip;
        Services.save.touch();
        autoSkip.setLabel(`Auto-skip: ${onOff(s.autoSkip)}`);
        autoSkip.setVariant(s.autoSkip ? 'selected' : 'ghost');
        if (s.autoSkip) this.maybeAutoSkip();
      },
    });
    c.add(autoSkip.container);

    const sfx = themedButton(this, 640, at(376), `Sound: ${onOff(s.sfxOn)}`, {
      variant: s.sfxOn ? 'selected' : 'ghost',
      minWidth: 220,
      onTap: (p) => {
        if (p.rightButtonReleased()) return;
        s.sfxOn = !s.sfxOn;
        Services.save.touch();
        sfx.setLabel(`Sound: ${onOff(s.sfxOn)}`);
        sfx.setVariant(s.sfxOn ? 'selected' : 'ghost');
        if (s.sfxOn) Sfx.play('click');
      },
    });
    c.add(sfx.container);

    const music = themedButton(this, 640, at(426), `Music: ${onOff(Music.enabled)}`, {
      variant: Music.enabled ? 'selected' : 'ghost',
      minWidth: 220,
      onTap: (p) => {
        if (p.rightButtonReleased()) return;
        Music.setEnabled(!Music.enabled);
        music.setLabel(`Music: ${onOff(Music.enabled)}`);
        music.setVariant(Music.enabled ? 'selected' : 'ghost');
      },
    });
    c.add(music.container);

    if (lesson) {
      // Leaving the lesson loses nothing (no result is recorded and it stays
      // replayable from How to Play), so it is a quiet, single-tap exit.
      c.add(themedButton(this, 640, 500, 'Leave tutorial', {
        variant: 'ghost',
        minWidth: 220,
        onTap: (p) => {
          if (!p.rightButtonReleased()) this.leaveTutorial();
        },
      }).container);
      fitDuelModal(this, shell, { width: 420, height: 430, rows: [{ y: 190 }, { y: 226, wrapWidth: 340 },
      { y: 276 }, { y: 326 }, { y: 376 }, { y: 426 }, { y: 500 }] });
      this.pauseOverlay = c;
      this.pauseGuard.open(this.overlayGuardTargets());
      return;
    }

    c.add(themedButton(this, 640, at(476), LEAVE_DUEL_LABEL, {
      variant: 'ghost',
      minWidth: 220,
      onTap: (p) => {
        if (!p.rightButtonReleased()) this.leaveDuel();
      },
    }).container);

    const concede = themedButton(this, 640, at(550), 'Concede', {
      variant: 'danger',
      minWidth: 220,
      maxTextWidth: 340,
      onTap: (p) => {
        if (p.rightButtonReleased()) return;
        if (this.ended || !this.isHumanTurnDecision()) {
          concede.setLabel('Not your turn to concede');
          return;
        }
        // Two-tap (a gauntlet loss ends the run) unless opted out. The armed
        // state stands down after a few seconds unanswered, as Gauntlet's
        // Abandon and Limited's Retire do; a closed menu's timer finds its
        // button gone and leaves the next menu alone.
        if (Services.save.data.settings.confirmDestructive && !this.concedeArmed) {
          this.concedeArmed = true;
          concede.setLabel(concedeConfirmLabel(p.wasTouch, this.story !== null || this.gauntletRung !== null));
          this.time.delayedCall(CONCEDE_ARM_MS, () => {
            if (!concede.container.active || !this.concedeArmed) return;
            this.concedeArmed = false;
            concede.setLabel('Concede');
          });
          return;
        }
        this.tearDownPauseMenu();
        this.act({ type: 'concede' });
      },
    });
    c.add(concede.container);

    fitDuelModal(this, shell, { width: 420, height, rows: [{ y: at(190) }, { y: at(226), wrapWidth: 340 },
      { y: at(276) }, { y: at(326) }, { y: at(376) }, { y: at(426) }, { y: at(476) }, { y: at(550) }] });
    if (!this.touch) this.addKeysPlate(c);
    this.pauseOverlay = c;
    this.pauseGuard.open(this.overlayGuardTargets());
  }

  /** The keys that work in a Duel, on their own plate beside the menu. */
  private addKeysPlate(c: Phaser.GameObjects.Container): void {
    const x = 870, pad = theme.space(4), rowGap = theme.space(3);
    const style = { fontFamily: theme.fonts.ui, fontSize: `${theme.type.label}px`, resolution: 2 };
    const wrapWidth = theme.design.safeRight - x - pad * 2;
    const title = this.add.text(x + pad, 0, 'Keys', { ...style, fontStyle: theme.weight.w700, color: theme.colors.heading });
    const rows = DUEL_KEYS.map(({ keys, does }) => [
      this.add.text(x + pad, 0, keys, { ...style, fontStyle: theme.weight.w600, color: theme.colors.gold }),
      this.add.text(x + pad, 0, does, { ...style, color: theme.colors.body, wordWrap: { width: wrapWidth } }),
    ] as const);
    const height = pad * 2 + title.height + rows.reduce((sum, [k, d]) => sum + rowGap + k.height + d.height, 0);
    const width = pad * 2 + Math.max(title.width, ...rows.flatMap(([k, d]) => [k.width, d.width]));
    const top = theme.design.height / 2 - height / 2;
    const plate = panel(this, x, top, width, height);
    // A click on the list is not a click outside the menu.
    const blocker = this.add.zone(x + width / 2, theme.design.height / 2, width, height).setInteractive();
    setFocusTraits(blocker, { skip: true });
    let y = top + pad;
    title.setY(y);
    y += title.height;
    for (const [k, d] of rows) {
      k.setY(y += rowGap);
      d.setY(y += k.height);
      y += d.height;
    }
    c.add([plate, blocker, title, ...rows.flat()]);
  }

  /**
   * The phone's menu (T-12a) takes the column, with Resume in the foot. The
   * board stays in view but deaf; the pause holds the same as the desktop's.
   */
  private openPhoneMenu(chrome: DuelPhoneChrome): void {
    this.phoneMenu = true;
    this.pauseOverlay = this.add.container(0, 0);
    this.syncHand();
    this.syncButton();
    const keep = new Set<Phaser.GameObjects.GameObject>([...chrome.footTargets(), ...chrome.columnTargets()]);
    this.pauseGuard.open(this.overlayGuardTargets().filter((target) => !keep.has(target)));
  }

  private closePhoneMenu(): void {
    if (!this.phoneMenu) return;
    const overlay = this.pauseOverlay;
    this.phoneMenu = false;
    this.closePauseMenu();
    overlay?.destroy();
    this.syncHand();
    this.syncButton();
    this.tutorialTick(); // the rebuilt hand rows are live until the lesson locks them again
    if (this.replayMode) this.reguardReplay();
  }

  /** A replay's menu: playback pauses, and the column offers Sound, Music and Leave replay. */
  private openPhoneReplayMenu(): void {
    if (this.phoneMenu || this.replayOutcome || this.pauseOverlay) return;
    this.setReplayPlaying(false);
    this.phoneMenu = true;
    this.pauseOverlay = this.add.container(0, 0);
    this.syncHand();
    this.syncButton();
    this.reguardReplay();
  }

  private reguardReplay(): void {
    this.replayGuard.close();
    this.replayGuard.open(this.replayGuardTargets());
  }

  private phoneMenuPrompt(): { panel: PhoneMenuPanel; foot: PhoneFoot } {
    const s = Services.save.data.settings;
    const redraw = (): void => {
      this.syncHand();
      this.syncButton();
    };
    const tutorial = this.tutorial || this.a11yTutorialChrome;
    return {
      panel: {
        kind: 'menu',
        sub: this.matchupLabel(),
        note: this.leavingCostsTheDuel() ? LEAVING_COUNTS_AS_LOSS : null,
        piles: this.phone?.short ? ([AI, HUMAN] as const).map((player) => ({
          name: player === HUMAN ? 'You' : this.opponentShortName(),
          counts: {
            hand: this.duel.state.players[player].hand.length,
            deck: this.duel.state.players[player].deck.length,
            grave: this.duel.state.players[player].graveyard.length,
          },
        })) : undefined,
        toggles: [
          ...(this.replayMode ? [] : [{
            label: 'Auto-skip', sub: 'Auto-skip forced turns', on: s.autoSkip,
            onTap: () => {
              s.autoSkip = !s.autoSkip;
              Services.save.touch();
              redraw();
            },
          }]),
          {
            label: 'Sound', sub: null, on: s.sfxOn,
            onTap: () => {
              s.sfxOn = !s.sfxOn;
              Services.save.touch();
              if (s.sfxOn) Sfx.play('click');
              redraw();
            },
          },
          {
            label: 'Music', sub: null, on: Music.enabled,
            onTap: () => {
              Music.setEnabled(!Music.enabled);
              redraw();
            },
          },
        ],
        // Leaving the lesson loses nothing, so it is a quiet, single-tap exit.
        exit: this.replayMode
          ? { label: 'Leave replay', danger: false, onTap: () => this.exitReplayViewer() }
          : tutorial
          ? { label: 'Leave tutorial', danger: false, onTap: () => this.leaveTutorial() }
          : { label: 'Concede', danger: true, onTap: () => this.phoneMenuConcede() },
      },
      foot: this.replayMode || tutorial
        ? { left: null, primary: { label: 'Resume', onTap: () => this.closePhoneMenu() }, wide: true }
        : { left: { label: LEAVE_DUEL_LABEL, onTap: () => this.leaveDuel() }, primary: { label: 'Resume', onTap: () => this.closePhoneMenu() } },
    };
  }

  /** Concede from the phone's menu: a confirm (T-12b) when "confirm destructive actions" is on. */
  private phoneMenuConcede(): void {
    if (this.ended || !this.isHumanTurnDecision()) return;
    const concede = (): void => {
      if (this.ended || !this.isHumanTurnDecision()) return;
      this.tearDownPauseMenu();
      this.act({ type: 'concede' });
    };
    if (!Services.save.data.settings.confirmDestructive) {
      concede();
      return;
    }
    compactDialog(this, {
      title: 'Concede?',
      message: this.story
        ? 'The duel ends now and counts as a loss. A loss ends this run.'
        : this.gauntletRung
          ? 'The duel ends now and counts as a loss. A loss ends this gauntlet run.'
          : 'The duel ends now and counts as a loss.',
      secondary: { label: 'Keep playing', onTap: (close) => close() },
      primary: {
        label: 'Concede', variant: 'danger',
        onTap: (close) => {
          close();
          concede();
        },
      },
      dismissal: 'esc-only',
      onClose: () => undefined,
    });
  }

  /**
   * First press on an opening-overlay Concede (rebuilt with each overlay):
   * name the consequence, then stand down after CONCEDE_ARM_MS unanswered. A
   * rebuilt overlay has destroyed `btn`, so its timer does nothing.
   */
  private armOverlayConcede(btn: ThemedButton, touch: boolean, disarm: () => void): void {
    btn.setLabel(concedeConfirmLabel(touch));
    this.time.delayedCall(CONCEDE_ARM_MS, () => {
      if (!btn.container.active) return;
      disarm();
      btn.setLabel('Concede');
    });
  }

  /** Destroy the pause overlay + restore board input (no play-resume side effects). */
  private tearDownPauseMenu(): void {
    if (!this.pauseOverlay) return;
    const overlay = this.pauseOverlay;
    this.pauseOverlay = null;
    this.phoneMenu = false;
    this.pauseGuard.close();
    this.concedeArmed = false;
    this.coach?.setCueSuppressed(false);
    overlay.destroy();
  }

  /** Resume from the pause overlay: clear state, then rejoin any paused flow. */
  private closePauseMenu(): void {
    if (!this.pauseOverlay) return;
    this.pauseOverlay = null;
    this.pauseGuard.close();
    this.concedeArmed = false;
    this.coach?.setCueSuppressed(false);
    this.maybeAutoSkip(); // a pause paused a pending skip chain — resume it
    this.endTurnTick(); // …and a paused end-turn fast-forward
  }

  // ---------------------------------------------------------------------
  // Graveyard-target chooser (Summon the Dead, Call the Einherjar, …)
  // ---------------------------------------------------------------------

  /**
   * Choose which graveyard creature a grave-targeting spell returns, instead of
   * silently taking the first. Each `cast` the engine enumerated maps to one
   * distinct grave creature (targeting dedupes by card id), so we render one
   * option per cast and submit the chosen one. Its own guard deadens the board.
   */
  private showGravePicker(casts: TargetSelectionAction[]): void {
    if (this.gravePicker) return;
    const width = 1280;
    const height = 720;
    const duty = casts[0]?.type === 'activate';
    const dutyLabel = casts[0]?.type === 'activate' ? this.dutyLabelOf(casts[0]) : DUTY_ACTION_LABEL;
    const mandatory = this.isHumanChooseTarget();
    const deferred = deferredTargetPrompt(this.duel.instanceState, CARD_DB, HUMAN);
    const edict = edictSacrificeSelection(this.duel.instanceState, CARD_DB, HUMAN, this.edictPicks);
    // Completed ordered picks are no longer remaining legal options, but
    // their full-opacity cards and numbered badges remain part of the readout.
    const options = [...this.targetRefsForInput()];
    for (const picked of this.targetPicks) {
      if (!options.some(ref => this.targetRefEquals(ref, picked))) options.push(picked);
    }
    const title = edict ? `${edict.prompt} · ${this.edictPicks.length} of ${edict.count}` :
      deferred?.title ?? `${duty ? dutyLabel : 'Choose targets'} · ${this.pendingTargetStep().countText}`;
    if (this.phoneChrome) {
      this.showPhoneGravePicker(options, title, mandatory, edict !== null);
      return;
    }
    const pending = edict || deferred ? null : this.pickerPrompt(casts[0]);
    const c = this.add.container(0, 0).setDepth(105);
    const dim = this.add
      .rectangle(width / 2, height / 2, width, height, theme.graphics.dim, theme.alpha.overlayDim)
      .setInteractive();
    dim.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (p.rightButtonReleased()) return;
      if (!mandatory) this.closeGravePicker();
    });
    c.add(dim);
    const heading = this.overlayHeading(c, pending?.title ?? title, pending?.text ?? deferred?.text ?? '');
    if (deferred || edict) {
      const source = new CardView(this, 150, 120).setScale(0.2);
      source.setCard(def(CARD_DB, (deferred ?? edict)!.sourceCardId), { fx: 'none' });
      c.add(source);
    }
    const labels = this.pickerLabels(options);
    const labelled = labels.some((label) => label !== null);
    const top = heading.bottom + 24;
    this.gravePickerSpots = [];
    const grid = pickerGrid(options.length, { x: 64, y: top, width: 1152, height: 544 - top }, { below: labelled ? theme.type.label + 14 : 0 });
    options.forEach((ref, i) => {
      const { x, y } = grid.spots[i];
      const pick = (): void => {
        this.closeGravePicker(false);
        this.tryTarget(ref);
      };
      if (ref.kind === 'player') {
        const button = themedButton(this, x, y, DUTY_PLAYER_LABELS[ref.player], {
          variant: 'emphasis', minWidth: 140,
          onTap: (pointer) => { if (!pointer.rightButtonReleased()) pick(); },
        });
        const { width: w, height: h } = button.getMeasuredBounds().hit;
        this.gravePickerSpots.push({ ref, x, y, halfW: w / 2, halfH: h / 2 });
        c.add(button.container);
        return;
      }
      const cardId = this.pickerCardId(ref);
      if (!cardId) return;
      const v = new CardView(this, x, y).setScale(grid.scale);
      this.gravePickerSpots.push({ ref, x, y, halfW: (CARD_W * grid.scale) / 2, halfH: (CARD_H * grid.scale) / 2 });
      const d = def(CARD_DB, cardId);
      const variant = displayVariantFor(Services.save.data, cardId);
      v.setCard(d, { fx: 'none', variant, fullArt: variant.fullArt });
      c.add(v);
      const picked = ref.kind === 'permanent' && edict ? [this.edictPicks.indexOf(ref.iid)]
        : this.pickIndices(ref, this.targetPicks);
      if (pickBadgeLabel(picked) !== null) this.addPickBadge(c, x, y, picked);
      v.setData('a11yPickBadge', pickBadgeLabel(picked));
      if (labels[i]) {
        c.add(this.add.text(x, y + (CARD_H * grid.scale) / 2 + 8, labels[i], {
          fontFamily: theme.fonts.ui, fontSize: `${theme.type.label}px`, fontStyle: theme.weight.w600, color: theme.colors.heading, resolution: 2,
        }).setOrigin(0.5, 0));
      }
      // Same read affordances as the mulligan cards: hover/long-press zoom.
      v.enableInput();
      this.zoom.attach(v, d, variant);
      v.on('pointerup', (p: Phaser.Input.Pointer) => {
        if (p.wasTouch) return; // touch picks via the tap classifier below
        if (p.rightButtonReleased()) return;
        pick();
      });
      attachTouchGestures(this, v, { card: d, onTap: pick });
    });
    const complete = this.pendingTargetStep().complete;
    // The pick itself casts a spell with one target, as on the board: nothing to confirm.
    const confirms = edict !== null || (!mandatory && !this.pickIsTheCast());
    const confirmX = mandatory ? width / 2 : width / 2 + 110;
    if (confirms) {
      c.add(themedButton(this, confirmX, DECISION_BUTTON_Y, edict ? 'Confirm sacrifice' : duty ? dutyLabel : 'Confirm targets', {
        variant: 'primary', minWidth: 180, enabled: edict ? edict.action !== null : complete !== null,
        onTap: (pointer) => {
          if (pointer.rightButtonReleased()) return;
          if (edict) this.confirmSacrificeSelection();
          else this.confirmPendingTargets();
        },
      }).container);
    }
    if (!mandatory) {
      c.add(themedButton(this, confirms ? width / 2 - 110 : width / 2, DECISION_BUTTON_Y, 'Cancel', {
        minWidth: 180,
        onTap: (pointer) => { if (!pointer.rightButtonReleased()) this.closeGravePicker(); },
      }).container);
    }
    this.gravePicker = c;
    this.gravePickerGuard.open([...this.overlayGuardTargets(), this.undoBtn]);
  }

  /** What a pending cast or Duty asks of its picker: the board prompt's title, over what the card does. */
  private pickerPrompt(action: TargetSelectionAction | undefined): { title: string; text: string } | null {
    if (!action) return null;
    const cardId = action.type === 'activate'
      ? this.duel.state.battlefield.find((perm) => perm.iid === action.iid)?.cardId
      : this.actionCardId(action);
    if (!cardId) return null;
    const card = def(CARD_DB, cardId);
    const step = this.pendingTargetStep();
    const abilityIndex = action.type === 'activate' ? action.abilityIndex ?? 0 : 0;
    const huntPrompt = this.stepPrompt(card, action, step.selected.length);
    return {
      title: this.targetTitle(card, huntPrompt),
      text: action.type === 'activate' ? dutyChoices(card, action.iid, [])[abilityIndex]?.line ?? this.rulesOf(card) : this.rulesOf(card),
    };
  }

  /** Where a picker option is, or null for a player. */
  private pickerZoneLabel(ref: TargetRef): string | null {
    return ref.kind === 'grave' ? 'Graveyard' : ref.kind === 'permanent' ? 'In play' : ref.kind === 'stackItem' ? 'On the stack' : null;
  }

  /** Whose card a picker option is, or null for a player or a spell. */
  private pickerOwnerLabel(ref: TargetRef): string | null {
    const owner = ref.kind === 'grave' ? ref.player
      : ref.kind === 'permanent' ? this.duel.state.battlefield.find((perm) => perm.iid === ref.iid)?.controller : undefined;
    return owner === undefined ? null : owner === HUMAN ? 'Yours' : "Opponent's";
  }

  /**
   * What stands under a picker's cards: where each one is when they come from
   * more than one zone, or else whose it is when both sides have some (two
   * Ember Pearls look alike).
   */
  private pickerLabels(options: readonly TargetRef[]): (string | null)[] {
    for (const read of [this.pickerZoneLabel, this.pickerOwnerLabel]) {
      const labels = options.map((ref) => read.call(this, ref));
      if (new Set(labels.filter((label) => label !== null)).size > 1) return labels;
    }
    return options.map(() => null);
  }

  /** The card a picker option shows: the graveyard card, the permanent, or the spell on the stack. */
  private pickerCardId(ref: TargetRef): string | undefined {
    return ref.kind === 'grave'
      ? this.graveTargetCardId(ref)
      : ref.kind === 'permanent'
        ? this.duel.state.battlefield.find((perm) => perm.iid === ref.iid)?.cardId
        : ref.kind === 'stackItem' ? this.duel.state.stack.find(item => item.sid === ref.sid)?.cardId : undefined;
  }

  /**
   * The phone's target picker: the targets the board cannot show (a graveyard
   * card, a spell, a hidden permanent) as tiles on the zone sheet, each with
   * its pick number once picked. A tap picks; the command column keeps the
   * prompt, the picks and Cast or Cancel, as it does for board targets.
   */
  private showPhoneGravePicker(options: TargetRef[], title: string, mandatory: boolean, edict: boolean): void {
    const tiles: SheetArtTile[] = [];
    const labels = this.pickerLabels(options);
    for (const [i, ref] of options.entries()) {
      const cardId = ref.kind === 'player'
        ? (ref.player === HUMAN ? this.myFaceCardId : this.oppFaceCardId) ?? undefined
        : this.pickerCardId(ref);
      if (!cardId || !CARD_DB[cardId]) continue;
      const picked = ref.kind === 'permanent' && edict ? [this.edictPicks.indexOf(ref.iid)]
        : this.pickIndices(ref, this.targetPicks);
      const badge = pickBadgeLabel(picked);
      const variant = displayVariantFor(Services.save.data, cardId);
      tiles.push({
        card: def(CARD_DB, cardId),
        variant,
        pill: null,
        badge,
        pick: badge,
        chip: ref.kind === 'player' ? { label: ref.player === HUMAN ? 'You' : this.opponentShortName(), live: true }
          : ref.kind === 'stackItem' ? { label: 'On the stack', live: true }
            : labels[i] ? { label: labels[i], live: true } : null,
        selected: badge !== null,
        onTap: () => {
          this.closeGravePicker(false);
          this.tryTarget(ref);
        },
      });
    }
    const sheet = drawDuelSheet(this, duelSheet(this.phone!), {
      title,
      subtitle: 'Tap a card to pick it.',
      onClose: mandatory ? undefined : () => this.closeGravePicker(),
      tiles,
      empty: 'Nothing to pick.',
    });
    sheet.setName('gravePicker');
    this.gravePicker = sheet;
    const chrome = this.phoneChrome!;
    const keep = new Set<Phaser.GameObjects.GameObject>([...chrome.footTargets(), ...chrome.columnTargets()]);
    this.gravePickerGuard.open([...this.overlayGuardTargets(), this.undoBtn].filter((target) => !keep.has(target)));
  }

  private closeGravePicker(cancelDuty = true): void {
    if (cancelDuty && this.isHumanChooseTarget()) return;
    if (!this.gravePicker) return;
    this.gravePicker.destroy();
    this.gravePicker = null;
    this.gravePickerGuard.close();
    if (cancelDuty && this.pendingCasts) {
      this.pendingCasts = null;
      this.targetPicks = [];
      this.sync();
    }
    this.maybeAutoSkip();
    this.endTurnTick();
  }

  /** The confirm label for a pending activation: "Perform Duty", or the marks it removes. */
  private dutyLabelOf(action: { iid: number; abilityIndex?: number }): string {
    const source = this.duel.state.battlefield.find((perm) => perm.iid === action.iid);
    return dutyActionLabel(source ? activatedAbilitiesOf(def(CARD_DB, source.cardId))[action.abilityIndex ?? 0] : undefined);
  }

  /** The same card-and-cost confirmation composition as the graveyard and cast choosers. */
  private showDutyConfirm(card: CardDef, action: DutyAction): void {
    if (this.phoneChrome) {
      // W-Duty: the ability in its box, what it spends, and Perform in the foot.
      const ability = activatedAbilitiesOf(card)[action.abilityIndex ?? 0];
      const label = dutyActionLabel(ability);
      const marks = markCostOf(ability);
      const spends = marks > 0 ? `Removes ${marks === 1 ? 'a mark' : `${marks} marks`} from ${card.name}.` : `Taps ${card.name}.`;
      const confirm = () => {
        if (validateAction(this.duel.instanceState, CARD_DB, HUMAN, action) !== null) return;
        this.closeEmpowerChooser();
        this.act(action);
      };
      this.phoneChoice = {
        panel: {
          kind: 'choice', heading: label, source: this.phoneChoiceSource(card), text: null,
          box: activatedText({ ...card, activated: ability }) ?? '', caption: null, count: null, price: null,
          hint: `${spends} No response window: it happens at once.`, options: [],
        },
        foot: {
          left: { label: DUTY_CANCEL_LABEL, onTap: () => this.closeEmpowerChooser() },
          primary: { label, onTap: confirm },
        },
      };
      this.showPhoneChoice(false);
      this.dutyConfirm = confirm;
      return;
    }
    const c = this.add.container(0, 0).setDepth(105);
    const dim = this.add.rectangle(640, 360, 1280, 720, theme.graphics.dim, theme.alpha.overlayDim).setInteractive();
    bindTapButton(this, dim, (pointer) => {
      if (!pointer.rightButtonReleased()) this.closeEmpowerChooser();
    });
    c.add(dim);
    const ability = activatedAbilitiesOf(card)[action.abilityIndex ?? 0];
    const label = dutyActionLabel(ability);
    c.add(this.add.text(640, 130, label, {
      fontFamily: theme.fonts.display, fontSize: `${theme.type.h1}px`, color: theme.colors.heading,
    }).setOrigin(0.5));
    const variant = displayVariantFor(Services.save.data, card.id);
    const view = new CardView(this, 640, 340).setScale(0.62);
    view.setCard(card, { fx: 'none', variant, fullArt: variant.fullArt });
    c.add(view);
    view.enableInput();
    this.zoom.attach(view, card, variant);

    // ManaText understands mana tokens only. Draw the baked tap pip directly
    // beside the mana run, so no literal T or Duty replaces the cost's icon.
    const pipSize = 22;
    const cost = ability.cost.mana;
    const paysMana = cost !== undefined && manaValue(cost) > 0;
    if (markCostOf(ability) > 0) {
      // Marks, not a tap: the mana (if any), then the words, never the tap pip.
      const mana = renderManaText(this, c, 0, 0, paysMana ? `${manaCostText(cost)}, ` : '', {
        fontFamily: theme.fonts.ui, fontSize: `${duelHudType(pipSize)}px`, color: theme.colors.gold, resolution: 2,
      });
      const marks = markCostOf(ability);
      const spend = `${paysMana ? 'remove' : 'Remove'} ${marks === 1 ? 'a mark' : `${marks} marks`} from this`;
      const words = this.add.text(0, 500, spend, {
        fontFamily: theme.fonts.ui, fontSize: `${duelHudType(pipSize)}px`, color: theme.colors.gold, resolution: 2,
      }).setOrigin(0, 0.5);
      const left = 640 - (mana.text.width + words.width) / 2;
      mana.text.setPosition(left, 500).setOrigin(0, 0.5);
      mana.reflow();
      words.setX(left + mana.text.width);
      c.add(words);
    } else {
      const mana = renderManaText(this, c, 0, 0, paysMana ? `, ${manaCostText(cost)}` : '', {
        fontFamily: theme.fonts.ui, fontSize: `${duelHudType(pipSize)}px`, color: theme.colors.gold, resolution: 2,
      });
      const left = 640 - (pipSize + mana.text.width) / 2;
      c.add(this.add.image(left + pipSize / 2, 500, 'pip-T').setDisplaySize(pipSize, pipSize));
      mana.text.setPosition(left + pipSize, 500).setOrigin(0, 0.5);
      mana.reflow();
    }
    this.dutyConfirm = () => {
      if (!c.active || validateAction(this.duel.instanceState, CARD_DB, HUMAN, action) !== null) return;
      this.closeEmpowerChooser();
      this.act(action);
    };
    c.add(themedButton(this, 640, 555, label, {
      variant: 'primary', minWidth: 220,
      onTap: (pointer) => {
        if (pointer.rightButtonReleased()) return;
        this.dutyConfirm?.();
      },
    }).container);
    c.add(themedButton(this, 640, 614, DUTY_CANCEL_LABEL, {
      variant: 'ghost', minWidth: 180,
      onTap: (pointer) => { if (!pointer.rightButtonReleased()) this.closeEmpowerChooser(); },
    }).container);
    this.empowerChooser = c;
    this.empowerChooserGuard.open([...this.overlayGuardTargets(), this.undoBtn]);
  }

  /** What this pick of a pending cast or Duty is, where it has words of its own: a creature to promote, or a Hunt's step. */
  private stepPrompt(card: CardDef, action: TargetSelectionAction, picked: number): string | null {
    const lead = action.type === 'castSpell' && action.promoteFrom !== undefined ? 1 : 0;
    // The phone holds the last pick until Cast, so a one-pick Promote keeps its question.
    if (picked < lead || (lead === 1 && actionPicks(action).length === 1)) return promoteStepPrompt(card);
    return huntStepPrompt(card, this.huntTargetSource(action), picked - lead, action.type === 'activate' ? action.abilityIndex ?? 0 : 0);
  }

  /** Which of the Hunt's target sources a pending cast or Duty is (`huntStepPrompt`). */
  private huntTargetSource(action: TargetSelectionAction): HuntTargetSource {
    if (action.type === 'activate') return 'duty';
    if (action.type === 'castDarling') return 'cast';
    if (action.hauntlinked) return 'hauntlinkCast';
    if (action.retell) return 'retellCast';
    return action.empowered ? 'empoweredCast' : 'cast';
  }

  /**
   * A small plate with one line of state, for the inspect overlay and the
   * zoom preview: `rowFill` under body copy, as the tile's badges sit.
   */
  private statePlate(x: number, y: number, line: string): Phaser.GameObjects.Container {
    const text = this.add.text(0, 0, line, {
      fontFamily: theme.fonts.ui, fontSize: `${theme.type.label}px`, fontStyle: theme.weight.w600,
      color: theme.colors.heading, resolution: 2,
    }).setOrigin(0.5);
    const w = text.width + theme.space(4);
    const h = text.height + theme.space(2);
    const plate = this.add.graphics();
    plate.fillStyle(colorInt(theme.colors.rowFill), theme.alpha.panel);
    plate.fillRoundedRect(-w / 2, -h / 2, w, h, theme.radius.control);
    plate.lineStyle(1, colorInt(theme.colors.panelStroke), theme.alpha.chrome);
    plate.strokeRoundedRect(-w / 2, -h / 2, w, h, theme.radius.control);
    return this.add.container(x, y, [plate, text]);
  }

  /** Open the pump ticker when this creature of yours has a repeatable mana ability it can use now. */
  private beginBoost(iid: number): boolean {
    const actions = this.boostActionsFor(iid);
    const source = this.duel.state.battlefield.find((perm) => perm.iid === iid);
    if (actions.length === 0 || !source) return false;
    this.clearManaPlanPreview();
    // One ticker per creature: every A1.5 carrier prints one such ability.
    this.showPumpTicker(def(CARD_DB, source.cardId), actions[0]);
    return true;
  }

  /**
   * The mana pump's ticker (1.9 A2.a; the owner approves its look): the Duty
   * confirm's card-and-cost composition with a bounded +/- count between the
   * card and the buttons. It opens at 1; the legal action's `times` is its
   * top; the confirm submits ONE `activateMana` carrying the count, and the
   * engine pays for the whole count (no mana plan from the UI).
   */
  private showPumpTicker(card: CardDef, legal: ManaPumpAction): void {
    const ability = card.manaActivated?.[legal.abilityIndex];
    if (!ability) return;
    if (this.phoneChrome) {
      this.showPhonePumpTicker(card, legal);
      return;
    }
    let ticker: PumpTicker = pumpTicker(legal.times);
    // The tile's hover preview would outlive the tap that opened this (the
    // guard disables the tile's zone, so no pointerout ever reaches it).
    this.zoom.cancel();
    const c = this.add.container(0, 0).setDepth(theme.depth.modal);
    const dim = this.add.rectangle(640, 360, 1280, 720, theme.graphics.dim, theme.alpha.overlayDim).setInteractive();
    bindTapButton(this, dim, (pointer) => {
      if (!pointer.rightButtonReleased()) this.closeEmpowerChooser();
    });
    c.add(dim);
    c.add(this.add.text(640, 108, PUMP_TICKER_TITLE, {
      fontFamily: theme.fonts.display, fontSize: `${theme.type.h1}px`, color: theme.colors.heading,
    }).setOrigin(0.5));
    const variant = displayVariantFor(Services.save.data, card.id);
    const view = new CardView(this, 640, 272).setScale(0.48);
    view.setCard(card, { fx: 'none', variant, fullArt: variant.fullArt });
    c.add(view);
    view.enableInput();
    this.zoom.attach(view, card, variant);

    // The ability in the card's own words, cost first.
    const abilityLine = renderManaText(this, c, 0, 0,
      `${manaCostText(ability.cost)}: ${manaActivatedEffectText(card, legal.abilityIndex)}`, {
        fontFamily: theme.fonts.ui, fontSize: `${theme.type.body}px`, color: theme.colors.body, resolution: 2,
      });
    abilityLine.text.setOrigin(0.5).setPosition(640, 406);
    abilityLine.reflow();

    // The ticker: - count +, the bound under the count.
    const tickerY = 462;
    const count = this.add.text(640, tickerY, '', {
      fontFamily: theme.fonts.display, fontSize: `${theme.type.h1}px`, fontStyle: theme.weight.w700,
      color: theme.colors.heading, resolution: 2,
    }).setOrigin(0.5);
    c.add(count);
    const limit = this.add.text(640, tickerY + 30, pumpTickerLimitText(ticker.max), {
      fontFamily: theme.fonts.ui, fontSize: `${theme.type.caption}px`, color: theme.colors.muted, resolution: 2,
    }).setOrigin(0.5);
    c.add(limit);
    // The row swallows its own taps: a press on a spent - or + (subdued and
    // inert at the bound) must not fall through to the dim, which cancels.
    c.add(this.add.zone(640, tickerY, 88 * 2 + 96, 64).setInteractive());
    const step = (delta: number): void => {
      const next = stepPumpTicker(ticker, delta);
      if (next.count === ticker.count) return;
      ticker = next;
      refresh();
    };
    const minus = themedButton(this, 640 - 88, tickerY, '\u2212', {
      variant: 'emphasis', minWidth: 56,
      onTap: (pointer) => { if (!pointer.rightButtonReleased()) step(-1); },
    });
    const plus = themedButton(this, 640 + 88, tickerY, '+', {
      variant: 'emphasis', minWidth: 56,
      onTap: (pointer) => { if (!pointer.rightButtonReleased()) step(+1); },
    });
    c.add([minus.container, plus.container]);

    // What the chosen count costs and does, then the confirm and cancel.
    let summary: ReturnType<typeof renderManaText> | null = null;
    const confirm = themedButton(this, 640, 590, pumpConfirmLabel(1), {
      variant: 'primary', minWidth: 220,
      onTap: (pointer) => {
        if (pointer.rightButtonReleased()) return;
        this.dutyConfirm?.();
      },
    });
    c.add(confirm.container);
    c.add(themedButton(this, 640, 644, PUMP_TICKER_CANCEL, {
      variant: 'ghost', minWidth: 180,
      onTap: (pointer) => { if (!pointer.rightButtonReleased()) this.closeEmpowerChooser(); },
    }).container);
    const refresh = (): void => {
      count.setText(String(ticker.count));
      minus.setEnabled(ticker.canDecrease);
      plus.setEnabled(ticker.canIncrease);
      confirm.setLabel(pumpConfirmLabel(ticker.count));
      summary?.destroy();
      summary = renderManaText(this, c, 0, 0, pumpSummaryText(ability.cost, ability.ops, ticker.count), {
        fontFamily: theme.fonts.ui, fontSize: `${theme.type.label}px`, fontStyle: theme.weight.w600,
        color: theme.colors.gold, resolution: 2,
      });
      summary.text.setOrigin(0.5).setPosition(640, 536);
      summary.reflow();
    };
    refresh();

    this.pumpTickerStep = step;
    this.dutyConfirm = () => {
      if (!c.active) return;
      // Re-read the engine's entry: the count is held to what is payable now.
      const fresh = pumpActionsFor(this.duel.legalActions(HUMAN), legal.iid)
        .find((action) => action.abilityIndex === legal.abilityIndex);
      const action = fresh ? pumpSubmission(fresh, ticker.count) : null;
      if (!action || validateAction(this.duel.instanceState, CARD_DB, HUMAN, action) !== null) return;
      this.closeEmpowerChooser();
      this.act(action);
    };
    this.empowerChooser = c;
    this.empowerChooserGuard.open([...this.overlayGuardTargets(), this.undoBtn]);
  }

  /**
   * The pump ticker in the phone's column (N-16, N-17): the creature and its
   * ability, - count + with the bound and what the count costs and does,
   * and Activate N times beside Cancel. It submits as the desktop ticker does.
   */
  private showPhonePumpTicker(card: CardDef, legal: ManaPumpAction): void {
    const ability = card.manaActivated?.[legal.abilityIndex];
    if (!ability) return;
    let ticker: PumpTicker = pumpTicker(legal.times);
    const confirm = (): void => {
      const fresh = pumpActionsFor(this.duel.legalActions(HUMAN), legal.iid)
        .find((action) => action.abilityIndex === legal.abilityIndex);
      const action = fresh ? pumpSubmission(fresh, ticker.count) : null;
      if (!action || validateAction(this.duel.instanceState, CARD_DB, HUMAN, action) !== null) return;
      this.closeEmpowerChooser();
      this.act(action);
    };
    const step = (delta: number): void => {
      const next = stepPumpTicker(ticker, delta);
      if (next.count === ticker.count || !this.phoneChoice) return;
      ticker = next;
      draw(true);
    };
    const draw = (redraw: boolean): void => {
      const perm = this.duel.state.battlefield.find((entry) => entry.iid === legal.iid);
      const live = perm ? getEffectiveStats(this.duel.state, CARD_DB, perm.iid) : null;
      const source = this.phoneChoiceSource(card);
      this.phoneChoice = {
        panel: {
          kind: 'choice', heading: PUMP_TICKER_TITLE,
          source: { ...source, detail: live ? `${typeLine(card)} · ${live.attack}/${live.defense}` : source.detail, cost: null },
          text: `${manaCostText(ability.cost)}: ${manaActivatedEffectText(card, legal.abilityIndex)}`,
          box: null, caption: null, count: null, price: null, hint: null, options: [],
          stepper: {
            count: ticker.count, canDecrease: ticker.canDecrease, canIncrease: ticker.canIncrease,
            limit: pumpTickerLimitText(ticker.max), summary: pumpSummaryText(ability.cost, ability.ops, ticker.count), onStep: step,
          },
        },
        foot: {
          left: { label: PUMP_TICKER_CANCEL, onTap: () => this.closeEmpowerChooser() },
          primary: { label: pumpConfirmLabel(ticker.count), onTap: confirm },
        },
      };
      this.showPhoneChoice(redraw);
    };
    this.pumpTickerStep = step;
    this.dutyConfirm = confirm;
    draw(false);
  }

  /**
   * The `manaActivated` event's small animation (1.9 A2.a): the stat change
   * the uses gave floats off the creature, and a ring pulses out once from
   * its tile, riding the tile so it turns with it. The P/T plate itself
   * updates on the sync that follows.
   */
  private showManaActivated(e: Extract<GameEvent, { e: 'manaActivated' }>): void {
    const view = this.views.get(e.iid);
    const ability = def(CARD_DB, e.cardId).manaActivated?.[e.abilityIndex];
    if (!view?.active || !ability) return;
    this.float(view.x, view.y - 56, pumpBoostText(pumpBoost(ability.ops, e.times)), theme.colors.gold);
    const ring = this.add.rectangle(0, 0, TILE_W + 6, TILE_H + 6, 0x000000, 0)
      .setStrokeStyle(3, colorInt(theme.colors.gold), 1);
    view.add(ring);
    this.tweens.add({
      targets: ring,
      scale: 1.08,
      alpha: 0,
      duration: theme.motion.slow + theme.motion.base,
      ease: theme.motion.easeOut,
      onComplete: () => { if (ring.active) ring.destroy(); },
      onStop: () => { if (ring.active) ring.destroy(); },
    });
  }

  /**
   * A combat response window opened for you because you could pump (A1.5's
   * auto-pass rule keeps it open only then, or for a Charm): say so, so the
   * window never reads as a dead pause. Said once each combat: the first
   * window with a pump to offer shows the notice, and the later windows of
   * that combat do not repeat it. The tile's Boost chip and ring stay for as
   * long as the pump is usable.
   */
  private offerCombatPump(): void {
    if (this.combatPumpOffered || this.replayMode || this.tutorial || this.duel.state.step !== 'combat') return;
    const pump = this.duel.legalActions(HUMAN).find((action): action is ManaPumpAction => action.type === 'activateMana');
    const source = pump && this.duel.state.battlefield.find((perm) => perm.iid === pump.iid);
    if (!source) return;
    this.combatPumpOffered = true;
    this.showTransientNotice(`You can boost ${def(CARD_DB, source.cardId).name} now, or Pass.`);
  }

  /**
   * Sacrifice carriers retain ordinary payment choices before choosing any
   * fodder. Returns false, drawing nothing, when there is nothing to choose
   * (a Rite card with no Empower and no Skim); the caller opens the picker.
   */
  private showSacrificeCastChooser(d: CardDef, casts: HandCastAction[], skims: Extract<Action, { type: 'skim' }>[]): boolean {
    const normal = casts.filter((cast) => !cast.tithe && !cast.empowered);
    const empowered = casts.filter((cast) => !cast.tithe && cast.empowered);
    const tithe = casts.filter((cast) => cast.tithe);
    // Zero sacrifices is legal too, including when the printed generic cost
    // is zero and the enumerator correctly omits its duplicate Tithe action.
    if (d.tithe) {
      for (const cast of casts.filter((candidate) => !candidate.tithe)) {
        if (!tithe.some((candidate) => !!candidate.empowered === !!cast.empowered)) {
          tithe.push({ ...cast, tithe: true, sacrifices: [] });
        }
      }
    }
    const row = sacrificeCastChoices({
      tithe: d.tithe !== undefined, empower: d.empower !== undefined, skim: skims.length > 0,
      plainCast: normal.length > 0, empoweredCast: empowered.length > 0, titheCast: tithe.length > 0,
      fodder: sacrificeCandidates(this.duel.instanceState, CARD_DB, HUMAN).length,
    });
    if (!row) return false;
    const empoweredCost = d.cost && d.empower ? combineManaCosts(d.cost, d.empower.cost) : undefined;
    if (this.phoneChrome) {
      // W-TitheHow: the ways to cast as rows over the foot, Sacrifice to cast (or the last way) in the foot.
      const reason = shortReason(reasonUncastable(this.duel.state, CARD_DB, HUMAN, casts[0].handIndex));
      const select: Record<SacrificeCastChoice['kind'], { cost: ManaCost | null; go: () => void }> = {
        cast: { cost: d.cost ?? null, go: () => this.continueCast(normal) },
        empower: { cost: empoweredCost ?? null, go: () => this.continueCast(empowered) },
        sacrifice: { cost: null, go: () => this.startCast(tithe) },
      };
      const options = row.map((choice) => ({
        label: choice.label, cost: select[choice.kind].cost, enabled: choice.enabled,
        note: choice.enabled ? null : choice.kind === 'sacrifice' ? 'No creatures' : reason,
        go: select[choice.kind].go,
      }));
      if (skims.length > 0) options.unshift({ label: 'Skim', cost: d.skim?.cost ?? null, enabled: true, note: null, go: () => this.act(skims[0]) });
      const keyword = cardGlossaryEntries(d).find((entry) => entry.name === 'Tithe' || entry.name === 'Rite');
      this.openPhoneChoice(d, 'How will you cast this?', keyword ? `${keyword.name}: ${keyword.reminder}` : this.rulesOf(d), options);
      return true;
    }
    const c = this.add.container(0, 0).setDepth(105);
    const dim = this.add.rectangle(640, 360, 1280, 720, theme.graphics.dim, theme.alpha.overlayDim).setInteractive();
    bindTapButton(this, dim, (pointer) => {
      if (!pointer.rightButtonReleased()) this.closeEmpowerChooser();
    });
    c.add(dim);
    c.add(this.add.text(640, 130, 'How will you cast this?', {
      fontFamily: theme.fonts.display, fontSize: `${theme.type.h1}px`, color: theme.colors.heading,
    }).setOrigin(0.5));
    const variant = displayVariantFor(Services.save.data, d.id);
    const card = new CardView(this, 640, 330).setScale(0.62);
    card.setCard(d, { fx: 'none', variant, fullArt: variant.fullArt });
    c.add(card);
    card.enableInput();
    this.zoom.attach(card, d, variant);
    const option = (x: number, y: number, label: string, cost: CardDef['cost'], enabled: boolean, select: () => void): void => {
      if (cost) {
        const price = renderManaText(this, c, x, y - 40, manaCostText(cost), {
          fontFamily: theme.fonts.ui, fontSize: `${theme.type.h2}px`, color: theme.colors.gold, resolution: 2,
        });
        price.text.setOrigin(0.5);
        price.reflow();
      }
      c.add(themedButton(this, x, y, label, {
        variant: 'primary', minWidth: 180, enabled,
        onTap: (pointer) => {
          if (pointer.rightButtonReleased()) return;
          this.closeEmpowerChooser();
          select();
        },
      }).container);
    };
    const pick: Record<SacrificeCastChoice['kind'], { cost: CardDef['cost']; select: () => void }> = {
      cast: { cost: d.cost, select: () => this.continueCast(normal) },
      empower: { cost: empoweredCost, select: () => this.continueCast(empowered) },
      sacrifice: { cost: undefined, select: () => this.startCast(tithe) },
    };
    for (const choice of row) option(choice.x, 550, choice.label, pick[choice.kind].cost, choice.enabled, pick[choice.kind].select);
    if (skims.length > 0) option(480, 638, 'Skim', d.skim?.cost, true, () => this.act(skims[0]));
    c.add(themedButton(this, skims.length > 0 ? 800 : 640, 638, 'Cancel', {
      variant: 'ghost', minWidth: 160,
      onTap: (pointer) => { if (!pointer.rightButtonReleased()) this.closeEmpowerChooser(); },
    }).container);
    this.empowerChooser = c;
    this.empowerChooserGuard.open([...this.overlayGuardTargets(), this.undoBtn]);
    return true;
  }

  /** Cast-or-Skim chooser, using the same card and action-chip composition as Empower. */
  private showCastSkimChooser(
    d: CardDef,
    casts: Extract<Action, { type: 'castSpell' }>[],
    skims: Extract<Action, { type: 'skim' }>[],
  ): void {
    if (this.phoneChrome) {
      this.openPhoneChoice(d, 'Cast, or Skim?', this.rulesOf(d), [
        { label: 'Skim', cost: d.skim!.cost, enabled: true, note: null, go: () => this.act(skims[0]) },
        { label: 'Cast', cost: d.cost ?? null, enabled: true, note: null, go: () => this.startCast(casts) },
      ]);
      return;
    }
    const width = 1280;
    const height = 720;
    const c = this.add.container(0, 0).setDepth(105);
    const dim = this.add
      .rectangle(width / 2, height / 2, width, height, theme.graphics.dim, theme.alpha.overlayDim)
      .setInteractive();
    dim.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (p.rightButtonReleased()) return;
      this.closeEmpowerChooser();
    });
    c.add(dim);
    c.add(
      this.add
        .text(width / 2, 130, 'Cast, or Skim?', {
          fontFamily: theme.fonts.display,
          fontSize: `${theme.type.h1}px`,
          color: theme.colors.heading,
        })
        .setOrigin(0.5),
    );
    const v = new CardView(this, width / 2, 340).setScale(0.62);
    const variant = displayVariantFor(Services.save.data, d.id);
    v.setCard(d, { fx: 'none', variant, fullArt: variant.fullArt });
    c.add(v);
    v.enableInput();
    this.zoom.attach(v, d, variant);

    const button = (
      x: number,
      label: string,
      bg: string,
      onPick: () => void,
    ): Phaser.GameObjects.Text => {
      const rendered = renderManaText(this, c, 0, 0, label, {
        fontFamily: theme.fonts.display,
        fontSize: `${duelHudType(22, 'label')}px`,
        color: theme.colors.heading,
        backgroundColor: bg,
        padding: { x: 18, y: 10 },
      });
      const t = rendered.text
        .setPosition(x - rendered.text.width / 2, 545 - rendered.text.height / 2)
        .setInteractive({ useHandCursor: true });
      rendered.reflow();
      bindTapButton(this, t, (p) => {
        if (p.rightButtonReleased()) return;
        onPick();
      });
      inflateHitArea(t, 90, 60);
      return t;
    };
    button(width / 2 - 170, `Cast ${manaCostText(d.cost!)}`, theme.colors.btnGhostBg, () => {
      this.closeEmpowerChooser();
      this.startCast(casts);
    });
    button(width / 2 + 170, `Skim ${manaCostText(d.skim!.cost)}`, theme.colors.dangerBg, () => {
      this.closeEmpowerChooser();
      this.act(skims[0]);
    });
    this.empowerChooser = c;
    this.empowerChooserGuard.open(this.overlayGuardTargets());
  }

  /** Cast-or-Hauntlink chooser. Both chips use the established cast chooser. */
  private showHauntlinkChooser(
    d: CardDef,
    casts: Extract<Action, { type: 'castSpell' }>[],
    hauntlinkedCasts: Extract<Action, { type: 'castSpell' }>[],
  ): void {
    if (this.phoneChrome) {
      this.openPhoneChoice(d, 'Cast, or Hauntlink?', this.rulesOf(d), [
        // Hauntlink skips startCast because it cannot carry an Empower choice.
        { label: 'Hauntlink', cost: d.hauntlink!.cost, enabled: true, note: null, go: () => this.continueCast(hauntlinkedCasts) },
        { label: 'Cast', cost: d.cost ?? null, enabled: true, note: null, go: () => this.startCast(casts) },
      ]);
      return;
    }
    const width = 1280;
    const height = 720;
    const c = this.add.container(0, 0).setDepth(105);
    const dim = this.add
      .rectangle(width / 2, height / 2, width, height, theme.graphics.dim, theme.alpha.overlayDim)
      .setInteractive();
    dim.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (p.rightButtonReleased()) return;
      this.closeEmpowerChooser();
    });
    c.add(dim);
    c.add(
      this.add
        .text(width / 2, 130, 'Cast, or Hauntlink?', {
          fontFamily: theme.fonts.display,
          fontSize: `${theme.type.h1}px`,
          color: theme.colors.heading,
        })
        .setOrigin(0.5),
    );
    const v = new CardView(this, width / 2, 340).setScale(0.62);
    const variant = displayVariantFor(Services.save.data, d.id);
    v.setCard(d, { fx: 'none', variant, fullArt: variant.fullArt });
    c.add(v);
    v.enableInput();
    this.zoom.attach(v, d, variant);

    const button = (
      x: number,
      label: string,
      bg: string,
      onPick: () => void,
    ): void => {
      const rendered = renderManaText(this, c, 0, 0, label, {
        fontFamily: theme.fonts.display,
        fontSize: `${duelHudType(22, 'label')}px`,
        color: theme.colors.heading,
        backgroundColor: bg,
        padding: { x: 18, y: 10 },
      });
      const t = rendered.text
        .setPosition(x - rendered.text.width / 2, 545 - rendered.text.height / 2)
        .setInteractive({ useHandCursor: true });
      rendered.reflow();
      bindTapButton(this, t, (p) => {
        if (p.rightButtonReleased()) return;
        onPick();
      });
      inflateHitArea(t, 90, 60);
    };
    button(width / 2 - 170, `Cast ${manaCostText(d.cost!)}`, theme.colors.btnGhostBg, () => {
      this.closeEmpowerChooser();
      this.startCast(casts);
    });
    button(width / 2 + 170, `Hauntlink ${manaCostText(d.hauntlink!.cost)}`, theme.colors.dangerBg, () => {
      this.closeEmpowerChooser();
      // Hauntlink skips startCast because it cannot carry an Empower choice.
      this.continueCast(hauntlinkedCasts);
    });
    this.empowerChooser = c;
    this.empowerChooserGuard.open(this.overlayGuardTargets());
  }

  /** Cast-or-Promote chooser, for a card that can be cast either way right now. */
  private showPromoteChooser(d: CardDef, printed: HandCastAction[], promotions: HandCastAction[]): void {
    if (this.phoneChrome) {
      this.openPhoneChoice(d, 'Cast, or Promote?', this.rulesOf(d), [
        { label: 'Promote', cost: d.promote!.cost, enabled: true, note: null, go: () => this.beginTargetSelection(promotions) },
        { label: 'Cast', cost: d.cost ?? null, enabled: true, note: null, go: () => this.startCast(printed) },
      ]);
      return;
    }
    const c = this.add.container(0, 0).setDepth(105);
    const dim = this.add.rectangle(640, 360, 1280, 720, theme.graphics.dim, theme.alpha.overlayDim).setInteractive();
    bindTapButton(this, dim, (pointer) => {
      if (!pointer.rightButtonReleased()) this.closeEmpowerChooser();
    });
    c.add(dim);
    c.add(this.add.text(640, 130, 'Cast, or Promote?', {
      fontFamily: theme.fonts.display, fontSize: `${theme.type.h1}px`, color: theme.colors.heading,
    }).setOrigin(0.5));
    const variant = displayVariantFor(Services.save.data, d.id);
    const card = new CardView(this, 640, 340).setScale(0.62);
    card.setCard(d, { fx: 'none', variant, fullArt: variant.fullArt });
    c.add(card);
    card.enableInput();
    this.zoom.attach(card, d, variant);
    const option = (x: number, label: string, cost: ManaCost, bg: string, select: () => void): void => {
      const rendered = renderManaText(this, c, 0, 0, `${label} ${manaCostText(cost)}`, {
        fontFamily: theme.fonts.display, fontSize: `${duelHudType(22, 'label')}px`, color: theme.colors.heading,
        backgroundColor: bg, padding: { x: 18, y: 10 },
      });
      const text = rendered.text.setPosition(x - rendered.text.width / 2, 545 - rendered.text.height / 2)
        .setInteractive({ useHandCursor: true });
      rendered.reflow();
      bindTapButton(this, text, (pointer) => {
        if (pointer.rightButtonReleased()) return;
        this.closeEmpowerChooser();
        select();
      });
      inflateHitArea(text, 90, 60);
    };
    option(470, 'Cast', d.cost!, theme.colors.btnGhostBg, () => this.startCast(printed));
    option(810, 'Promote', d.promote!.cost, theme.colors.dangerBg, () => this.beginTargetSelection(promotions));
    this.empowerChooser = c;
    this.empowerChooserGuard.open(this.overlayGuardTargets());
  }

  /**
   * Cast-or-Empower chooser. Shown only when both variants are in the legal
   * list, which the enumerator guarantees means the extra cost is payable.
   */
  private showEmpowerChooser(
    d: CardDef,
    casts: Extract<Action, { type: 'castSpell' }>[],
  ): void {
    if (this.phoneChrome) {
      // W-Empower: Empower over the foot, Cast with its price in the foot.
      const only = (empowered: boolean) => () => {
        const subset = casts.filter((cast) => (cast.empowered ?? false) === empowered);
        if (subset.length > 0) this.continueCast(subset);
      };
      this.openPhoneChoice(d, 'Cast, or pay more to Empower?', this.rulesOf(d), [
        { label: 'Empower', cost: combineManaCosts(d.cost!, d.empower!.cost), enabled: true, note: null, go: only(true) },
        { label: 'Cast', cost: d.cost ?? null, enabled: true, note: null, go: only(false) },
      ]);
      return;
    }
    const width = 1280;
    const height = 720;
    const c = this.add.container(0, 0).setDepth(105);
    const dim = this.add
      .rectangle(width / 2, height / 2, width, height, theme.graphics.dim, theme.alpha.overlayDim)
      .setInteractive();
    dim.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (p.rightButtonReleased()) return;
      this.closeEmpowerChooser(); // tap outside cancels the cast
    });
    c.add(dim);
    c.add(
      this.add
        .text(width / 2, 130, 'Cast, or pay more to Empower?', {
          fontFamily: theme.fonts.display,
          fontSize: `${theme.type.h1}px`,
          color: theme.colors.heading,
        })
        .setOrigin(0.5),
    );
    const v = new CardView(this, width / 2, 340).setScale(0.62);
    const variant = displayVariantFor(Services.save.data, d.id);
    v.setCard(d, { fx: 'none', variant, fullArt: variant.fullArt });
    c.add(v);
    v.enableInput();
    this.zoom.attach(v, d, variant);

    const pick = (empowered: boolean): void => {
      const subset = casts.filter((cast) => (cast.empowered ?? false) === empowered);
      this.closeEmpowerChooser();
      if (subset.length > 0) this.continueCast(subset);
    };
    const button = (
      x: number,
      label: string,
      bg: string,
      onPick: () => void,
    ): Phaser.GameObjects.Text => {
      const rendered = renderManaText(this, c, 0, 0, label, {
        fontFamily: theme.fonts.display,
        fontSize: `${duelHudType(22, 'label')}px`,
        color: theme.colors.heading,
        backgroundColor: bg,
        padding: { x: 18, y: 10 },
      });
      const t = rendered.text
        .setPosition(x - rendered.text.width / 2, 545 - rendered.text.height / 2)
        .setInteractive({ useHandCursor: true });
      rendered.reflow();
      bindTapButton(this, t, (p) => {
        if (p.rightButtonReleased()) return;
        onPick();
      });
      inflateHitArea(t, 90, 60);
      return t;
    };
    const total = combineManaCosts(d.cost!, d.empower!.cost);
    button(width / 2 - 170, `Cast ${manaCostText(d.cost!)}`, theme.colors.btnGhostBg, () => pick(false));
    button(width / 2 + 170, `Empower ${manaCostText(total)}`, theme.colors.dangerBg, () => pick(true));
    const rider = empowerText(d);
    if (rider) {
      const renderedRider = renderManaText(this, c, width / 2, 605, rider, {
        fontFamily: theme.fonts.display,
        fontSize: `${duelHudType(17, 'body')}px`,
        color: theme.colors.body,
        wordWrap: { width: 640 },
        align: 'center',
      });
      renderedRider.text.setOrigin(0.5, 0);
      renderedRider.reflow();
    }
    this.empowerChooser = c;
    this.empowerChooserGuard.open(this.overlayGuardTargets());
  }

  /**
   * The mode chooser for a modal Ritual or Charm (2.0): the card beside one
   * row per mode. "Choose one" casts on the tap; "Choose up to N" toggles
   * rows and casts on Cast. A mode with no legal target now stays listed,
   * dimmed and saying so. Only the engine's own legal casts are narrowed, so
   * an illegal set can't be offered; targets follow as for any spell.
   */
  private showModeChooser(
    d: CardDef,
    casts: Extract<Action, { type: 'castSpell' }>[],
    selected: number[] = [],
    redraw = false,
  ): void {
    const upTo = d.modal?.upTo ?? 1;
    if (this.phoneChrome) {
      // The modes as rows under the card: one tap casts a pick-one; pick-several ticks boxes, then Cast.
      const cast = (modes: number[]): void => {
        const subset = castsForModes(casts, modes);
        if (subset.length === 0) return;
        this.closeEmpowerChooser();
        this.continueCast(subset);
      };
      const options = modeRows(d, casts).map((row) => ({
        label: row.line, cost: null, note: null, enabled: row.available,
        mark: { kind: upTo === 1 ? 'radio' as const : 'box' as const, on: selected.includes(row.index) },
        onTap: () => {
          if (upTo === 1) cast([row.index]);
          else this.showModeChooser(d, casts, toggleMode(selected, row.index, upTo), true);
        },
      }));
      this.phoneChoice = {
        panel: {
          kind: 'choice', heading: modeChooserTitle(d), source: this.phoneChoiceSource(d), text: null, box: null, caption: null,
          count: upTo > 1 ? `${selected.length} of up to ${upTo} chosen` : null, price: null, hint: null, options,
        },
        foot: {
          left: { label: 'Cancel', onTap: () => this.closeEmpowerChooser() },
          primary: upTo > 1 ? { label: 'Cast', enabled: castsForModes(casts, selected).length > 0, onTap: () => cast(selected) } : null,
        },
      };
      this.showPhoneChoice(redraw);
      return;
    }
    this.empowerChooser?.destroy();
    this.empowerChooser = null;
    const c = this.add.container(0, 0).setDepth(105);
    const dim = this.add.rectangle(640, 360, 1280, 720, theme.graphics.dim, theme.alpha.overlayDim).setInteractive();
    bindTapButton(this, dim, (p) => {
      if (!p.rightButtonReleased()) this.closeEmpowerChooser();
    });
    c.add(dim);
    c.add(this.add.text(640, 96, modeChooserTitle(d), {
      fontFamily: theme.fonts.display, fontSize: `${theme.type.h1}px`, color: theme.colors.heading,
    }).setOrigin(0.5));
    const v = new CardView(this, 330, 370).setScale(0.62);
    const variant = displayVariantFor(Services.save.data, d.id);
    v.setCard(d, { fx: 'none', variant, fullArt: variant.fullArt });
    c.add(v);
    v.enableInput();
    this.zoom.attach(v, d, variant);

    const cast = (modes: number[]): void => {
      const subset = castsForModes(casts, modes);
      if (subset.length === 0) return;
      this.closeEmpowerChooser();
      this.continueCast(subset);
    };
    const rowX = 560;
    const rowW = 600;
    let y = 170;
    for (const row of modeRows(d, casts)) {
      const chosen = selected.includes(row.index);
      const text = this.add.text(rowX + 48, 0, row.available ? row.line : `${row.line}\nNo legal target right now.`, {
        fontFamily: theme.fonts.ui, fontSize: `${duelHudType(17, 'body')}px`, color: theme.colors.body,
        wordWrap: { width: rowW - 64 }, resolution: 2,
      });
      const h = Math.max(56, text.height + 24);
      const plate = this.add.graphics()
        .fillStyle(chosen ? theme.graphics.rowFillActive : theme.graphics.panelFill, 0.96)
        .fillRoundedRect(rowX, y, rowW, h, theme.radius.control)
        .lineStyle(chosen ? theme.outline.state : 1, colorInt(chosen ? theme.colors.gold : theme.colors.panelStroke), 1)
        .strokeRoundedRect(rowX, y, rowW, h, theme.radius.control);
      // A ring for "pick one", a box for "pick several"; filled when chosen. Shape and word, never colour alone.
      const mark = this.add.graphics().lineStyle(2, colorInt(theme.colors.gold), 1);
      const mx = rowX + 24;
      const my = y + h / 2;
      if (upTo === 1) mark.strokeCircle(mx, my, 9);
      else mark.strokeRoundedRect(mx - 9, my - 9, 18, 18, 3);
      if (chosen) mark.fillStyle(colorInt(theme.colors.gold), 1).fillRect(mx - 5, my - 5, 10, 10);
      text.setY(y + (h - text.height) / 2);
      const hit = this.add.rectangle(rowX + rowW / 2, y + h / 2, rowW, h, 0x000000, 0).setName(`duel-mode-${row.index}`);
      c.add([plate, mark, text, hit]);
      if (row.available) {
        hit.setInteractive({ useHandCursor: true });
        bindTapButton(this, hit, (p) => {
          if (p.rightButtonReleased()) return;
          if (upTo === 1) cast([row.index]);
          else this.showModeChooser(d, casts, toggleMode(selected, row.index, upTo), true);
        });
      } else {
        plate.setAlpha(0.5);
        mark.setAlpha(0.5);
        text.setAlpha(0.6);
      }
      y += h + 12;
    }
    const buttonY = Math.max(y + 36, 560);
    if (upTo > 1) {
      c.add(this.add.text(rowX, y + 2, `${selected.length} of up to ${upTo} chosen`, {
        fontFamily: theme.fonts.ui, fontSize: `${theme.type.caption}px`, color: theme.colors.muted, resolution: 2,
      }));
      c.add(themedButton(this, rowX + rowW / 2 - 110, buttonY, 'Cast', {
        variant: 'primary', minWidth: 180, enabled: castsForModes(casts, selected).length > 0,
        onTap: (p) => { if (!p.rightButtonReleased()) cast(selected); },
      }).container);
    }
    c.add(themedButton(this, upTo > 1 ? rowX + rowW / 2 + 110 : rowX + rowW / 2, buttonY, 'Cancel', {
      variant: 'ghost', minWidth: 180,
      onTap: (p) => { if (!p.rightButtonReleased()) this.closeEmpowerChooser(); },
    }).container);
    this.empowerChooser = c;
    // A toggle redraws the chooser in place; the board stays guarded from the first draw.
    if (!redraw) this.empowerChooserGuard.open(this.overlayGuardTargets());
  }

  /** The card a phone choice is about: its art, type (with P/T) and cost. */
  private phoneChoiceSource(d: CardDef): NonNullable<PhoneChoicePanel['source']> {
    const stats = isType(d, 'creature') ? ` · ${d.attack ?? 0}/${d.defense ?? 0}` : '';
    return { card: d, detail: `${typeLine(d)}${stats}`, cost: d.cost ?? null };
  }

  /**
   * A cast chooser in the phone's column (W-TitheHow, W-Empower): the card
   * and its text, the other ways to cast as rows over the foot, and the last
   * way with its price in the foot beside Cancel.
   */
  private openPhoneChoice(d: CardDef, heading: string, text: string,
    options: { label: string; cost: ManaCost | null; enabled: boolean; note: string | null; go: () => void }[]): void {
    const pick = (go: () => void) => () => {
      this.closeEmpowerChooser();
      go();
    };
    const lead = options[options.length - 1];
    this.phoneChoice = {
      panel: {
        kind: 'choice', heading, source: this.phoneChoiceSource(d), text, box: null, caption: null, count: null, price: null, hint: null,
        options: options.slice(0, -1).map((option) => ({ ...option, onTap: pick(option.go) })),
      },
      foot: {
        left: { label: 'Cancel', onTap: () => this.closeEmpowerChooser() },
        primary: { label: lead.label, cost: lead.cost ?? undefined, enabled: lead.enabled, onTap: pick(lead.go) },
      },
    };
    this.showPhoneChoice(false);
  }

  /** Puts the phone choice up: a placeholder keeps every "a chooser is open" check true while the column asks. */
  private showPhoneChoice(redraw: boolean): void {
    const chrome = this.phoneChrome;
    if (!chrome) return;
    if (!this.empowerChooser) this.empowerChooser = this.add.container(0, 0);
    this.phoneHistoryOpen = false;
    this.syncHand();
    this.syncButton();
    if (redraw) this.empowerChooserGuard.close();
    const keep = new Set<Phaser.GameObjects.GameObject>([...chrome.footTargets(), ...chrome.columnTargets()]);
    this.empowerChooserGuard.open(this.overlayGuardTargets().filter((target) => !keep.has(target)));
  }

  private closeEmpowerChooser(): void {
    if (!this.empowerChooser) return;
    this.empowerChooser.destroy();
    this.empowerChooser = null;
    if (this.phoneChoice) {
      this.phoneChoice = null;
      this.syncHand();
      this.syncButton();
    }
    this.dutyPicker = null;
    this.dutyConfirm = null;
    this.pumpTickerStep = null;
    this.empowerChooserGuard.close();
    this.maybeAutoSkip();
    this.endTurnTick();
  }

  // ---------------------------------------------------------------------
  // Overlays: mulligan / bottoming / foresee / discard / results
  // ---------------------------------------------------------------------

  /** Everything an overlay must deaden while it floats above the board. */
  private overlayGuardTargets(): Phaser.GameObjects.GameObject[] {
    const tileZones: Phaser.GameObjects.GameObject[] = [];
    for (const v of this.views.values()) {
      if (v.inputZone) tileZones.push(v.inputZone);
    }
    return [
      ...tileZones,
      ...(this.dutyFinishButton ? [this.dutyFinishButton.inputZone] : []),
      ...(this.phoneChrome?.inputTargets() ?? []),
      ...this.darlingZoneViews.map((view) => view.inputZone).filter((zone): zone is Phaser.GameObjects.Zone => !!zone),
      ...this.darlingZoneControls,
      ...this.manaStripZones,
      ...([HUMAN, AI] as const).flatMap((player) => this.phonePearls[player]?.zone ?? []),
      ...this.handViews,
      ...[
        this.oppReservePile.inputZone,
        this.oppGravePile.inputZone,
        this.oppSeveredPile.inputZone,
        this.myReservePile.inputZone,
        this.mySeveredPile.inputZone,
        this.myDeckPile.inputZone,
        this.myGravePile.inputZone,
        this.pearlPiles[HUMAN].inputZone,
        this.pearlPiles[AI].inputZone,
      ].filter((zone): zone is Phaser.GameObjects.Zone => !!zone),
      this.passArc, // the smart button's input carrier (its label Text never is)
      ...this.stackDisplay.interactiveTargets(),
      this.hud.myLife,
      this.hud.oppLife,
      this.menuBtn,
      this.endTurnBtn,
      this.history.tab, // deaden the history slide-out tab under modal overlays
    ];
  }

  /** Replay controls are the only interactive objects left enabled. */
  private replayGuardTargets(): Phaser.GameObjects.GameObject[] {
    const targets = [...this.overlayGuardTargets(), this.undoBtn];
    const chrome = this.phoneChrome;
    if (!chrome) return targets;
    // The phone's replay controls stay live: the foot, History, the menu, and the menu's rows while it is open.
    const live = new Set<Phaser.GameObjects.GameObject>([
      ...chrome.footTargets(), chrome.history.inputZone, chrome.menu.inputZone, ...(this.phoneMenu ? chrome.columnTargets() : []),
    ]);
    return targets.filter((target) => !live.has(target));
  }

  private syncOverlay(): void {
    this.lootPicker = null;
    // Timer cleanup runs before ANY early return (incl. replay mode): a
    // pending CPU-choice banner timer must never outlive an overlay rebuild.
    this.coinChoiceTimer?.remove(false);
    this.coinChoiceTimer = null;
    if (this.replayMode) {
      this.guard.close();
      this.overlay?.destroy();
      this.overlay = null;
      this.replayGuard.open(this.replayGuardTargets());
      return;
    }
    this.guard.close(); // restore before rebuild; no-op when nothing is guarded
    this.overlay?.destroy();
    this.overlay = null;
    if (this.phoneCoin) {
      this.phoneCoin = null;
      this.syncHand();
      this.syncButton();
    }
    if (this.ended) {
      // showResults ran before this sync recreated the hand; re-deaden the
      // board, but never the phone result's own buttons.
      const live = new Set<Phaser.GameObjects.GameObject>(
        this.phoneResult && this.phoneChrome ? [...this.phoneChrome.footTargets(), ...this.phoneChrome.columnTargets()] : []);
      this.guard.open(this.overlayGuardTargets().filter((target) => !live.has(target)));
      return;
    }
    const a = this.duel.awaiting;
    if ('player' in a && a.kind === 'choosePlayDraw') {
      this.buildCoinFlipOverlay(a.player);
      return;
    }
    if (!('player' in a) || a.player !== HUMAN) return;
    if (this.phone && this.phoneChrome && (a.kind === 'mulligan' || a.kind === 'bottomCards')) {
      this.drawPhoneMulligan(this.phone.main, this.phoneChrome);
      return;
    }
    if (this.phoneChrome && (a.kind === 'foresee' || a.kind === 'discardToHandSize')) {
      this.foreseeBottomPicks.clear();
      this.discardPicks.clear();
      this.drawPhoneWindow(this.phoneChrome);
      return;
    }
    if (a.kind === 'mulligan') {
      // Cap-aware mulligan overlay: show how many mulligans remain, drop the
      // Mulligan button at the cap, and always offer Concede — the corner
      // Concede button is deadened under the overlay guard, so this is the
      // player's only escape while an opening-hand decision is up.
      const mulls = this.duel.state.players[HUMAN].mulligans;
      const left = RULES.maxMulligans - mulls;
      const buttons = left > 0 ? ['Concede', 'Mulligan', 'Keep'] : ['Concede', 'Keep'];
      const note = mulliganNote(mulls, this.duel.state.players[HUMAN].hand.length, RULES.maxMulligans);
      this.buildPickOverlay(mulliganTitle(left), () => note, 0, buttons, true);
    } else if (a.kind === 'bottomCards') {
      this.buildBottomingOverlay(a.count);
    } else if (a.kind === 'foresee') {
      this.buildForeseeOverlay(a.cards);
    } else if (a.kind === 'discardToHandSize') {
      if (a.decision === 'discard') this.buildLootOverlay();
      else this.buildPickOverlay(discardTitle(a.count), (picked) => discardNote(a.count, picked, RULES.maxHandSize), a.count, ['Confirm']);
    }
  }

  private buildLootOverlay(): void {
    const cards = this.duel.state.players[HUMAN].hand.map(cardId => ({
      card: def(CARD_DB, cardId), variant: displayVariantFor(Services.save.data, cardId),
      landStyle: this.humanLandStyleFor(cardId),
    }));
    this.lootPicker = showLootPicker(this, {
      cards, touch: this.touch, selection: picked => lootDiscardSelection(this.duel.instanceState, CARD_DB, HUMAN, picked),
      submit: action => this.act(action),
      decorate: (view, entry, toggle) => {
        this.zoom.attach(view, entry.card, entry.variant, entry.landStyle);
        view.on('pointerup', (pointer: Phaser.Input.Pointer) => {
          if (!pointer.wasTouch && !pointer.rightButtonReleased()) toggle();
        });
        attachTouchGestures(this, view, { ...entry, onTap: toggle });
      },
    });
    for (const view of this.handViews) view.setVisible(false);
    for (const decor of this.handDecor) (decor as Phaser.GameObjects.Arc).setVisible(false);
    this.overlay = this.lootPicker.container;
    this.guard.open([...this.overlayGuardTargets(), this.undoBtn]);
  }

  /** Render the high-resolution painted coin face for the pregame call and reveal. */
  private buildCoinFace(side: CoinFlipSide, x: number, y: number): Phaser.GameObjects.Container {
    const coin = this.add.container(x, y);
    const face = this.add.image(0, 0, COIN_FLIP_FACE_TEXTURES[side]).setDisplaySize(96, 96);
    coin.add(face);
    return coin;
  }

  /**
   * The phone's coin flip (T-01a, T-01b): the call as two coin tiles in the
   * column, the coin over the empty board, then Draw first and Play first in
   * the foot. The engine's winner decides the revealed side, as on desktop.
   */
  private buildPhoneCoinFlip(winner: PlayerId, main: { x: number; y: number; width: number; height: number }, chrome: DuelPhoneChrome): void {
    const c = this.add.container(0, 0).setDepth(theme.depth.overlay);
    const ask = (text: string, call: PhoneCoinPanel['call'], explain: boolean, foot: PhoneFoot | null): void => {
      this.phoneCoin = { panel: { kind: 'coin', text, call, explain }, foot: foot ?? { left: null, primary: null } };
      this.syncHand();
      this.syncButton();
    };
    let called = false;
    const callFlip = (calledSide: CoinFlipSide): void => {
      if (called || !c.active) return;
      called = true;
      const revealedSide: CoinFlipSide = winner === HUMAN ? calledSide : calledSide === 'heads' ? 'tails' : 'heads';
      ask('Flipping...', null, false, null);
      const size = Math.round(Math.min(main.width * 0.5, main.height * 0.62));
      const cx = main.x + main.width / 2;
      const cy = main.y + main.height / 2 - size * 0.14;
      const coin = this.add.container(cx, cy);
      coin.add(this.add.image(0, 0, COIN_FLIP_FACE_TEXTURES[revealedSide]).setDisplaySize(size, size));
      c.add(coin);
      let revealed = false;
      const reveal = (): void => {
        if (revealed || !c.active || !coin.active) return;
        revealed = true;
        coin.setAngle(0).setScale(1);
        Sfx.play('coin');
        const sideLabel = revealedSide === 'heads' ? 'Heads' : 'Tails';
        c.add(this.add.text(cx, cy + size / 2 + 10, sideLabel, {
          fontFamily: theme.fonts.display, fontSize: `${theme.type.h1}px`, fontStyle: theme.weight.w700, color: theme.colors.gold,
        }).setOrigin(0.5, 0));
        this.log(`${sideLabel} · ${winner === HUMAN ? 'you' : 'opponent'} won the flip`);
        if (winner === HUMAN) {
          const choose = (play: boolean): void => {
            const awaiting = this.duel.awaiting;
            if (!c.active || awaiting.kind !== 'choosePlayDraw' || awaiting.player !== HUMAN) return;
            this.act({ type: 'choosePlayDraw', play });
          };
          ask(`${sideLabel}. You won the flip. Choose whether to play or draw.`, null, true, {
            left: { label: 'Draw first', onTap: () => choose(false) },
            primary: { label: 'Play first', onTap: () => choose(true) },
          });
          return;
        }
        const legal = this.duel.legalActions(AI);
        const proposed = this.ai.chooseAction(this.duel.viewFor(AI), legal);
        const choice = proposed.type === 'choosePlayDraw' ? proposed : ({ type: 'choosePlayDraw', play: true } as const);
        ask(`${sideLabel}. ${this.opponentShortName()} won and chose to ${choice.play ? 'play' : 'draw'} first.`, null, false, null);
        this.coinChoiceTimer = this.time.delayedCall(900, () => {
          this.coinChoiceTimer = null;
          if (!c.active) return;
          const awaiting = this.duel.awaiting;
          if (awaiting.kind !== 'choosePlayDraw' || awaiting.player !== AI) return;
          this.submitAiCoinChoice(choice);
        });
      };
      if (this.motionLevel() === 'full') {
        Sfx.play('flip');
        this.tweens.add({
          targets: coin, angle: 720, scaleX: 0.15, duration: theme.motion.slow, ease: 'Sine.easeInOut', yoyo: true, repeat: 1, onComplete: reveal,
        });
      } else {
        reveal();
      }
    };
    ask('Call heads or tails.', callFlip, false, null);
    this.overlay = c;
    const keep = new Set<Phaser.GameObjects.GameObject>([...chrome.footTargets(), ...chrome.columnTargets()]);
    this.guard.open(this.overlayGuardTargets().filter((target) => !keep.has(target)));
  }

  /**
   * Submit the AI's play/draw choice and record it. A replay opens on this
   * choice, so a log without it replays every AI "draw first" as "play first".
   */
  private submitAiCoinChoice(choice: Extract<Action, { type: 'choosePlayDraw' }>): void {
    const events = this.duel.submit(AI, choice);
    if (this.replayDraft) recordReplayAction(this.replayDraft, AI, choice);
    this.saveDuel();
    this.processEvents(events);
    this.afterEvents();
  }

  /** Call first, then reveal. Full motion flips; reduced/off reveals immediately. */
  private buildCoinFlipOverlay(winner: PlayerId): void {
    if (this.phone && this.phoneChrome) {
      this.buildPhoneCoinFlip(winner, this.phone.main, this.phoneChrome);
      return;
    }
    const shell = modalShell(this, {
      width: 640,
      height: 450,
      dismissal: 'mandatory',
      depth: theme.depth.modal,
    });
    const c = shell.container;
    c.add(
      this.add
        .text(theme.design.centerX, 185, 'Coin flip', {
          fontFamily: theme.fonts.display,
          fontSize: `${theme.type.h1}px`,
          fontStyle: theme.weight.w700,
          color: theme.colors.heading,
        })
        .setOrigin(0.5),
    );

    const status = this.add
      .text(theme.design.centerX, 250, 'Call heads or tails.', {
        fontFamily: theme.fonts.ui,
        fontSize: `${theme.type.body}px`,
        color: theme.colors.body,
        align: 'center',
        wordWrap: { width: 540 },
        resolution: 2,
      })
      .setOrigin(0.5);
    c.add(status);

    const [leftActionX, rightActionX] = COIN_FLIP_ACTION_CENTERS;
    const headsIcon = this.buildCoinFace('heads', leftActionX, 362);
    const tailsIcon = this.buildCoinFace('tails', rightActionX, 362);
    c.add([headsIcon, tailsIcon]);

    let called = false;
    const callButtons: ThemedButton[] = [];
    function opposite(side: 'heads' | 'tails'): 'heads' | 'tails' {
      return side === 'heads' ? 'tails' : 'heads';
    }
    const callFlip = (calledSide: 'heads' | 'tails'): void => {
      if (called || !c.active || !status.active) return;
      called = true;
      headsIcon.setVisible(false);
      tailsIcon.setVisible(false);
      for (const button of callButtons) {
        button.setEnabled(false);
        button.container.setVisible(false);
      }
      status.setY(376).setText('Flipping...');

      // The engine's single seeded winner roll remains authoritative. Mapping
      // it through the player's call produces the equivalent revealed side
      // without consuming a second RNG value or changing replay determinism.
      const revealedSide = winner === HUMAN ? calledSide : opposite(calledSide);
      const coin = this.buildCoinFace(revealedSide, theme.design.centerX, 284);
      c.add(coin);

      let revealed = false;
      const reveal = (): void => {
        if (revealed || !c.active || !coin.active || !status.active) return;
        revealed = true;
        coin.setAngle(0).setScale(1);
        Sfx.play('coin');
        const sideLabel = revealedSide === 'heads' ? 'Heads' : 'Tails';
        this.log(`${sideLabel} · ${winner === HUMAN ? 'you' : 'opponent'} won the flip`);

        if (winner === HUMAN) {
          status.setText(`${sideLabel}. You won the flip. Choose whether to play or draw.`);
          const choose = (play: boolean): void => {
            const awaiting = this.duel.awaiting;
            if (!c.active || awaiting.kind !== 'choosePlayDraw' || awaiting.player !== HUMAN) return;
            this.act({ type: 'choosePlayDraw', play });
          };
          const [drawX, playX] = COIN_FLIP_CHOICE_CENTERS;
          for (const [x, side] of [[drawX, 'draw'], [playX, 'play']] as const) {
            const button = themedButton(this, x, COIN_FLIP_RESULT_Y, side === 'play' ? 'Play first' : 'Draw first', {
              variant: side === 'play' ? 'primary' : 'ghost',
              minWidth: COIN_FLIP_ACTION_WIDTH,
              onTap: (pointer) => {
                if (!pointer.rightButtonReleased()) choose(side === 'play');
              },
            });
            const note = this.add.text(x, COIN_FLIP_RESULT_Y + 30, coinFlipNote(side), {
              fontFamily: theme.fonts.ui, fontSize: `${theme.type.label}px`, color: theme.colors.body,
              align: 'center', wordWrap: { width: 250 }, resolution: 2,
            }).setOrigin(0.5, 0);
            c.add([button.container, note]);
          }
          return;
        }

        const legal = this.duel.legalActions(AI);
        const proposed = this.ai.chooseAction(this.duel.viewFor(AI), legal);
        const choice =
          proposed.type === 'choosePlayDraw'
            ? proposed
            : ({ type: 'choosePlayDraw', play: true } as const);
        status.setText(`${sideLabel}. Opponent won and chose to ${choice.play ? 'play' : 'draw'} first.`);
        this.coinChoiceTimer = this.time.delayedCall(900, () => {
          this.coinChoiceTimer = null;
          if (!c.active) return;
          const awaiting = this.duel.awaiting;
          if (awaiting.kind !== 'choosePlayDraw' || awaiting.player !== AI) return;
          this.submitAiCoinChoice(choice);
        });
      };

      if (this.motionLevel() === 'full') {
        Sfx.play('flip');
        this.tweens.add({
          targets: coin,
          angle: 720,
          scaleX: 0.15,
          duration: theme.motion.slow,
          ease: 'Sine.easeInOut',
          yoyo: true,
          repeat: 1,
          onComplete: reveal,
        });
      } else {
        reveal();
      }
    };

    // 160px controls on a 176px pitch leave the compact-touch 16px floor.
    const headsButton = themedButton(this, leftActionX, COIN_FLIP_CALL_Y, 'Heads', {
      variant: 'ghost',
      minWidth: COIN_FLIP_ACTION_WIDTH,
      onTap: (pointer) => {
        if (!pointer.rightButtonReleased()) callFlip('heads');
      },
    });
    const tailsButton = themedButton(this, rightActionX, COIN_FLIP_CALL_Y, 'Tails', {
      variant: 'ghost',
      minWidth: COIN_FLIP_ACTION_WIDTH,
      onTap: (pointer) => {
        if (!pointer.rightButtonReleased()) callFlip('tails');
      },
    });
    callButtons.push(headsButton, tailsButton);
    c.add([headsButton.container, tailsButton.container]);

    this.guard.open(this.overlayGuardTargets());
    this.overlay = c;
  }

  private confirmForeseeOverlay(): boolean {
    const a = this.duel.awaiting;
    if (!('player' in a) || a.player !== HUMAN || a.kind !== 'foresee') return false;
    this.act({ type: 'foresee', bottomIndices: [...this.foreseeBottomPicks].sort((x, y) => x - y) });
    return true;
  }

  private buildForeseeOverlay(cards: readonly string[]): void {
    const width = 1280;
    const height = 720;
    const c = this.add.container(0, 0).setDepth(theme.depth.overlay);
    const dim = this.add
      .rectangle(width / 2, height / 2, width, height, theme.graphics.dim, theme.alpha.chrome)
      .setInteractive();
    c.add(dim);
    const heading = this.overlayHeading(c, `Foresee ${cards.length}`, cards.length === 1
      ? `This is the top card of your deck. ${pressVerb(this.touch)} it to put it on the bottom.`
      : `The leftmost card is on top of your deck. ${pressVerb(this.touch)} a card to put it on the bottom.`);

    this.foreseeBottomPicks.clear();
    const rankLabels: Phaser.GameObjects.Text[] = [];
    // The cards that stay on top close up around the ones sent to the bottom.
    const syncRanks = (): void => {
      let place = 0;
      rankLabels.forEach((label, index) => {
        const rank = this.foreseeBottomPicks.has(index) ? null : place++;
        label.setText(rank === null ? '' : foreseeRank(rank)).setColor(rank === 0 ? theme.colors.gold : theme.colors.muted);
      });
    };
    // Room over each card for its place in the deck, and under it for the "Bottom" chip.
    const top = heading.bottom + 48;
    const { scale, spots } = pickerGrid(cards.length, { x: 64, y: top, width: 1152, height: 520 - top }, { gap: 24 });
    cards.forEach((cardId, index) => {
      const { x, y: cardY } = spots[index];
      const posLabel = this.add
        .text(x, cardY - (CARD_H * scale) / 2 - 18, '', {
          fontFamily: theme.fonts.ui,
          fontSize: `${theme.type.caption}px`,
          fontStyle: theme.weight.w700,
          color: theme.colors.muted,
          resolution: 2,
        })
        .setOrigin(0.5);
      rankLabels.push(posLabel);
      const v = new CardView(this, x, cardY).setScale(scale);
      const d = def(CARD_DB, cardId);
      const landStyle = this.humanLandStyleFor(cardId);
      const variant = displayVariantFor(Services.save.data, cardId);
      v.setCard(d, { fx: 'none', variant, fullArt: variant.fullArt, landStyle });
      const badge = this.add
        .text(x, cardY + (CARD_H * scale) / 2 + 18, 'Bottom', {
          fontFamily: theme.fonts.ui,
          fontSize: `${theme.type.caption}px`,
          fontStyle: theme.weight.w700,
          color: theme.colors.danger,
          backgroundColor: theme.colors.dangerBg,
          padding: { x: 8, y: 4 },
          resolution: 2,
        })
        .setOrigin(0.5)
        .setVisible(false);
      c.add([posLabel, v, badge]);
      v.enableInput();
      this.zoom.attach(v, d, variant, landStyle);
      const toggle = (): void => {
        const picked = !this.foreseeBottomPicks.has(index);
        if (picked) this.foreseeBottomPicks.add(index);
        else this.foreseeBottomPicks.delete(index);
        v.setY(picked ? cardY - 20 : cardY);
        v.setAlpha(picked ? theme.alpha.subtle : 1);
        badge.setVisible(picked);
        syncRanks();
      };
      v.on('pointerup', (p: Phaser.Input.Pointer) => {
        if (p.wasTouch) return;
        if (p.rightButtonReleased()) return;
        toggle();
      });
      attachTouchGestures(this, v, { card: d, variant, landStyle, onTap: toggle });
    });
    syncRanks();

    for (const v of this.handViews) v.setVisible(false);
    for (const o of this.handDecor) (o as Phaser.GameObjects.Arc).setVisible(false);

    c.add(themedButton(this, width / 2, DECISION_BUTTON_Y, 'Confirm', {
      variant: 'primary', minWidth: 180,
      onTap: (pointer) => { if (!pointer.rightButtonReleased()) this.confirmForeseeOverlay(); },
    }).container);
    this.guard.open(this.overlayGuardTargets());
    this.overlay = c;
  }

  /**
   * A decision overlay's heading: its title and one line of help on a plate, so
   * neither rests on the dimmed board. `setNote` rewrites the help as cards are
   * picked.
   */
  private overlayHeading(c: Phaser.GameObjects.Container, title: string, note: string): { bottom: number; setNote: (note: string) => void } {
    const cx = theme.design.centerX, top = 64, padX = 28, padY = 14, wrap = 800;
    const plate = this.add.graphics();
    const heading = this.add.text(cx, top + padY, title, {
      fontFamily: theme.fonts.display, fontSize: `${theme.type.h1}px`, fontStyle: theme.weight.w700, color: theme.colors.heading,
      align: 'center', wordWrap: { width: wrap }, resolution: 2,
    }).setOrigin(0.5, 0);
    const help = this.add.container(cx, heading.y + heading.height + 6);
    c.add([plate, heading, help]);
    let bottom = 0;
    const setNote = (next: string): void => {
      help.removeAll(true);
      const line = next === '' ? null : renderManaText(this, help, 0, 0, next, {
        fontFamily: theme.fonts.ui, fontSize: `${theme.type.body}px`, color: theme.colors.body,
        align: 'center', wordWrap: { width: wrap, useAdvancedWrap: true }, resolution: 2,
      });
      line?.text.setOrigin(0.5, 0);
      line?.reflow();
      const width = Math.max(heading.width, line?.text.width ?? 0) + padX * 2;
      bottom = (line ? help.y + line.text.height : heading.y + heading.height) + padY;
      plate.clear()
        .fillStyle(theme.graphics.panelFill, duelPanelAlpha(0.94)).fillRoundedRect(cx - width / 2, top, width, bottom - top, theme.radius.panel)
        .lineStyle(1, theme.graphics.panelStroke, theme.alpha.chrome).strokeRoundedRect(cx - width / 2, top, width, bottom - top, theme.radius.panel);
    };
    setNote(note);
    return { bottom, setNote };
  }

  /**
   * A hand decision's buttons: the gold one on the right, Concede set well
   * apart on the left. Concede reaches `onPress` only after the two-press arm
   * that "confirm destructive actions" asks for.
   */
  private overlayButtons(c: Phaser.GameObjects.Container, labels: readonly string[], onPress: (label: string) => void): Map<string, ThemedButton> {
    // The arm is local to this overlay (not the pause menu's `concedeArmed`):
    // the overlay is rebuilt each syncOverlay, which is exactly its lifetime.
    let concedeArmed = false;
    return new Map(labels.map((label, i) => {
      const concede = label === 'Concede', last = i === labels.length - 1;
      const x = labels.length === 1 ? theme.design.centerX : concede ? 410 : last ? 870 : 680;
      const button: ThemedButton = themedButton(this, x, DECISION_BUTTON_Y, label, {
        variant: concede ? 'danger' : last ? 'primary' : 'ghost', minWidth: 150,
        onTap: (p) => {
          if (p.rightButtonReleased()) return;
          if (concede && Services.save.data.settings.confirmDestructive && !concedeArmed) {
            concedeArmed = true;
            this.armOverlayConcede(button, p.wasTouch, () => { concedeArmed = false; });
            return;
          }
          onPress(label);
        },
      });
      c.add(button.container);
      return [label, button];
    }));
  }

  private buildPickOverlay(title: string, note: (picked: number) => string, picks: number, buttons: string[], withStack = false): void {
    const width = 1280; // design-space constants (see buildZones)
    const height = 720;
    const c = this.add.container(0, 0).setDepth(100);
    const dim = this.add.rectangle(width / 2, height / 2, width, height, theme.graphics.dim, theme.alpha.overlayDim).setInteractive();
    c.add(dim);
    const heading = this.overlayHeading(c, title, note(0));
    // The library stack the mulligan riffles; the hand row cedes it the right edge.
    const stackPlates = withStack ? this.buildLibraryStack(c, STACK_X, STACK_Y) : [];
    const overlayCards: CardView[] = [];
    this.discardPicks.clear();
    const hand = this.duel.state.players[HUMAN].hand;
    const grid = pickerGrid(hand.length, withStack ? OPENING_HAND_AREA : HAND_DECISION_AREA);
    let refreshPicks: () => void = () => undefined;
    // Organize the opening/pick hand the same way as the play fan (handSort):
    // `pos` is the visual slot, `handIdx` the true engine index that picks and
    // the bottomCards/discard actions address.
    const order = handDisplayOrder(hand, CARD_DB);
    order.forEach((handIdx, pos) => {
      const cardId = hand[handIdx];
      const { x, y } = grid.spots[pos];
      const v = new CardView(this, x, y);
      overlayCards.push(v);
      v.setScale(grid.scale);
      const d = def(CARD_DB, cardId);
      const landStyle = this.humanLandStyleFor(cardId);
      const variant = displayVariantFor(Services.save.data, cardId);
      v.setCard(d, { fx: 'none', variant, fullArt: variant.fullArt, landStyle });
      c.add(v);
      // Hover-zoom works during hand decisions too — that's when reading
      // the cards matters most (mulligan cards are otherwise interaction-free);
      // on touch the same reading comes from long-press → sticky preview.
      v.enableInput();
      this.zoom.attach(v, d, variant, landStyle);
      const togglePick = (): void => {
        if (this.discardPicks.has(handIdx)) {
          this.discardPicks.delete(handIdx);
          v.y = y;
          v.setAlpha(1);
        } else if (this.discardPicks.size < picks) {
          this.discardPicks.add(handIdx);
          v.y = y - 20;
          v.setAlpha(0.6);
        }
        refreshPicks();
      };
      if (picks > 0) {
        v.on('pointerup', (p: Phaser.Input.Pointer) => {
          if (p.wasTouch) return; // touch picks via the tap classifier below
          if (p.rightButtonReleased()) return;
          togglePick();
        });
      }
      attachTouchGestures(this, v, {
        card: d,
        variant,
        landStyle,
        ...(picks > 0 ? { onTap: togglePick } : {}),
      });
    });
    // The board hand fan is still on the board beneath the dim — hide it so the
    // bright preview row above is the single, unambiguous copy to read (and the
    // Keep/Mulligan buttons no longer land on top of a ghost row). syncHand
    // rebuilds the fan visible on the next render once this decision resolves.
    for (const v of this.handViews) v.setVisible(false);
    for (const o of this.handDecor) (o as Phaser.GameObjects.Arc).setVisible(false);
    // While the riffle plays, every button is dead: the mulligan is already
    // decided, and a second press would double-submit.
    let shuffling = false;
    const refs = this.overlayButtons(c, buttons, (label) => {
      if (shuffling) return;
      if (label === 'Concede') {
        // Escape hatch, e.g. an unkeepable hand at the mulligan cap.
        this.act({ type: 'concede' });
        return;
      }
      const a = this.duel.awaiting;
      if (!('player' in a) || a.player !== HUMAN) return;
      if (a.kind === 'mulligan') {
        if (label === 'Keep') {
          this.act({ type: 'keepHand' });
          return;
        }
        // Taking a mulligan was an instant screen swap; now the hand
        // gathers into the library and the stack riffles before the new
        // hand appears. The submitted action is unchanged.
        shuffling = true;
        this.playMulliganShuffle(overlayCards, stackPlates, () => this.act({ type: 'mulligan' }));
      } else if (a.kind === 'discardToHandSize') {
        if (this.discardPicks.size === a.count)
          this.act({ type: 'discard', handIndices: [...this.discardPicks] });
      }
    });
    if (picks > 0) {
      refreshPicks = () => {
        heading.setNote(note(this.discardPicks.size));
        refs.get('Confirm')?.setEnabled(this.discardPicks.size === picks);
      };
      refreshPicks();
    }
    this.guard.open(this.overlayGuardTargets());
    this.overlay = c;
  }

  /** A new opening-hand decision starts with no picks and its first card shown. */
  private settlePhoneMulligan(): void {
    const stage = this.phoneMulliganStage();
    if (stage !== this.phoneMullStage) {
      this.phoneMullStage = stage;
      this.phoneMullFocus = null;
      if (stage) this.discardPicks.clear();
    }
    const hand = this.duel.state.players[HUMAN].hand;
    if (stage && (this.phoneMullFocus === null || this.phoneMullFocus >= hand.length)) {
      this.phoneMullFocus = handDisplayOrder(hand, CARD_DB)[0] ?? null;
    }
  }

  /** Which opening-hand decision is up ("mulligan:1", "bottomCards:2"); picks and focus reset when it changes. */
  private phoneMulliganStage(): string | null {
    const a = this.duel.awaiting;
    if (!this.phoneChrome || !('player' in a) || a.player !== HUMAN || (a.kind !== 'mulligan' && a.kind !== 'bottomCards')) return null;
    return `${a.kind}:${this.duel.state.players[HUMAN].mulligans}`;
  }

  /**
   * T-02a, T-02b: the opening hand over the board. The tapped card stands
   * large beside the library; while bottoming, the cards set aside tuck
   * behind the stack.
   */
  private drawPhoneMulligan(main: { x: number; y: number; width: number; height: number }, chrome: DuelPhoneChrome): void {
    const st = this.duel.state;
    const a = this.duel.awaiting;
    this.settlePhoneMulligan();
    const hand = st.players[HUMAN].hand;
    const mulligans = st.players[HUMAN].mulligans;
    const left = RULES.maxMulligans - mulligans;
    const bottoming = a.kind === 'bottomCards' ? a.count : 0;
    const title = bottoming > 0 ? bottomingTitle(bottoming) : 'Keep this hand?';
    const sub = bottoming > 0
      ? `Mulligan ${mulligans} of ${RULES.maxMulligans} · you keep ${cardsLabel(hand.length - bottoming)}`
      : `${left > 0 ? `${left} mulligan${left === 1 ? '' : 's'} left` : 'No mulligans left'}. ${mulliganNote(mulligans, hand.length, RULES.maxMulligans)}`;
    const c = this.add.container(0, 0).setDepth(theme.depth.overlay);
    const cx = main.x + main.width / 2;
    const heading = this.add.text(cx, main.y + 8, title, {
      fontFamily: theme.fonts.display, fontSize: `${theme.type.h1}px`, fontStyle: theme.weight.w700, color: theme.colors.heading,
      align: 'center', wordWrap: { width: main.width - 24 },
    }).setOrigin(0.5, 0);
    const subtitle = this.add.text(cx, heading.y + heading.height + 2, sub, {
      fontFamily: theme.fonts.ui, fontSize: `${theme.type.body}px`, color: theme.colors.muted,
      align: 'center', wordWrap: { width: main.width - 24 },
    }).setOrigin(0.5, 0);
    c.add([heading, subtitle]);
    const top = subtitle.y + subtitle.height + 12;
    const avail = main.y + main.height - top - 10;
    const scale = Math.min(avail / CARD_H, (main.width * 0.46) / CARD_W);
    const cardW = CARD_W * scale;
    const cardX = main.x + main.width * 0.36;
    const cardY = top + (CARD_H * scale) / 2;
    // The library: the deck's own back, its count under it.
    const backKey = this.textures.exists(this.humanCardBackKey) ? this.humanCardBackKey : 'cardback';
    const stackW = cardW * 0.6;
    const stackH = stackW * (172 / 124);
    const stackX = Math.min(main.x + main.width - stackW / 2 - 16, cardX + cardW / 2 + stackW * 0.9);
    const stackY = cardY - 10;
    // Cards set aside lean out from behind the stack.
    [...this.discardPicks].forEach((handIdx, i) => {
      const d = def(CARD_DB, hand[handIdx]);
      const tucked = new CardView(this, stackX - stackW * 0.42 - i * 10, stackY + 8).setScale((stackW * 0.9) / CARD_W).setAngle(-8);
      tucked.setCard(d, { fx: 'none', variant: displayVariantFor(Services.save.data, d.id), landStyle: this.humanLandStyleFor(d.id) });
      c.add(tucked);
    });
    const ratio = stackW / 124;
    for (const { dx, dy } of libraryStackPlates(st.players[HUMAN].deck.length)) {
      c.add(this.add.image(stackX + dx * ratio, stackY + dy * ratio, backKey).setDisplaySize(stackW, stackH));
    }
    const topBack = c.list[c.list.length - 1] as Phaser.GameObjects.Image;
    addCardBackFinish(this, c, topBack, this.cardBacks[HUMAN].finish);
    c.add(this.add.text(stackX, stackY + stackH / 2 + 14, `Deck · ${st.players[HUMAN].deck.length}`, {
      fontFamily: theme.fonts.ui, fontSize: `${theme.type.label}px`, color: theme.colors.muted,
    }).setOrigin(0.5, 0));
    const focus = this.phoneMullFocus;
    if (focus !== null) {
      const d = def(CARD_DB, hand[focus]);
      const variant = displayVariantFor(Services.save.data, d.id);
      const landStyle = this.humanLandStyleFor(d.id);
      const view = new CardView(this, cardX, cardY).setScale(scale);
      view.setCard(d, { fx: 'none', variant, fullArt: variant.fullArt, landStyle });
      c.add(view);
      view.enableInput();
      this.zoom.attach(view, d, variant, landStyle);
    }
    if (a.kind === 'mulligan' && hand.length > 5) {
      // Under the library, clear of the card.
      const label = this.phoneConcedeArmed ? concedeConfirmLabel(true) : 'Concede';
      const width = Math.min(160, main.x + main.width - 12 - (cardX + cardW / 2 + 12));
      const button = compactButton(this, { x: stackX - width / 2, y: main.y + main.height - 10 - COMPACT.touch, width, height: COMPACT.touch }, label, {
        variant: 'danger', onTap: () => this.phoneConcede(),
      });
      c.add(button.container);
    }
    this.overlay = c;
    const keep = new Set<Phaser.GameObjects.GameObject>([...chrome.footTargets(), ...chrome.columnTargets()]);
    this.guard.open(this.overlayGuardTargets().filter((target) => !keep.has(target)));
  }

  /** Concede from the opening hand: two taps when "confirm destructive actions" is on. */
  private phoneConcede(): void {
    const redraw = (): void => {
      this.syncOverlay();
      this.syncHand();
      this.syncButton();
    };
    if (Services.save.data.settings.confirmDestructive && !this.phoneConcedeArmed) {
      this.phoneConcedeArmed = true;
      redraw();
      this.time.delayedCall(CONCEDE_ARM_MS, () => {
        if (!this.phoneConcedeArmed || !this.sys.isActive()) return;
        this.phoneConcedeArmed = false;
        if (this.phoneMulliganStage()) redraw();
      });
      return;
    }
    this.phoneConcedeArmed = false;
    this.act({ type: 'concede' });
  }

  /** The opening hand's column (T-02a, T-02b): the hand as rows, Concede, and Keep or Confirm in the foot. */
  private phoneMulliganPrompt(): { panel: PhonePanel; foot: PhoneFoot } | null {
    const a = this.duel.awaiting;
    if (!this.phoneMulliganStage() || (a.kind !== 'mulligan' && a.kind !== 'bottomCards')) return null;
    this.settlePhoneMulligan();
    const hand = this.duel.state.players[HUMAN].hand;
    const bottoming = a.kind === 'bottomCards' ? a.count : 0;
    const redraw = (): void => {
      this.syncOverlay();
      this.syncHand();
      this.syncButton();
    };
    const concede = (): void => this.phoneConcede();
    const concedeLabel = this.phoneConcedeArmed ? concedeConfirmLabel(true) : 'Concede';
    const rows: PhoneChoiceOption[] = handDisplayOrder(hand, CARD_DB).map((handIdx) => {
      const d = def(CARD_DB, hand[handIdx]);
      const picked = this.discardPicks.has(handIdx);
      const detail = isType(d, 'creature') ? `${d.attack ?? 0}/${d.defense ?? 0} · ${d.subtypes.join(' ') || typeLine(d)}` : typeLine(d);
      return {
        label: d.name, cost: d.cost ?? null, note: null, enabled: true,
        card: { def: d, detail, muted: true, ...(picked ? { chip: 'Bottom', dim: true } : {}) },
        selected: this.phoneMullFocus === handIdx,
        onTap: () => {
          if (bottoming > 0) {
            if (picked) this.discardPicks.delete(handIdx);
            else if (this.discardPicks.size < bottoming) this.discardPicks.add(handIdx);
          }
          this.phoneMullFocus = handIdx;
          redraw();
        },
      };
    });
    // Concede sits under the hand when it fits (T-02a); a fuller hand puts it over the board instead.
    if (bottoming === 0 && hand.length <= 5) {
      rows.push({ label: concedeLabel, cost: null, note: null, enabled: true, danger: true, onTap: concede });
    }
    const left = RULES.maxMulligans - this.duel.state.players[HUMAN].mulligans;
    const foot: PhoneFoot = bottoming > 0
      ? {
        left: { label: concedeLabel, danger: true, onTap: concede },
        primary: {
          label: 'Confirm', enabled: this.discardPicks.size === bottoming,
          onTap: () => {
            const now = this.duel.awaiting;
            if (now.kind === 'bottomCards' && this.discardPicks.size === now.count) this.act({ type: 'bottomCards', handIndices: [...this.discardPicks] });
          },
        },
      }
      : {
        left: left > 0 ? { label: 'Mulligan', onTap: () => this.act({ type: 'mulligan' }) } : null,
        primary: { label: 'Keep', onTap: () => this.act({ type: 'keepHand' }) },
      };
    return {
      panel: { kind: 'choice', heading: null, source: null, text: null, box: null, caption: null, count: null, price: null, hint: null, options: rows },
      foot,
    };
  }

  /**
   * The library, rendered face-down with the deck's own card back. These were
   * painted rounded-rect plates until 2026-08-24, which meant the card back a
   * player chose was visible only in Pack Opening and never during play; the
   * library is the one place a deck IS a stack of face-down cards.
   */
  private buildLibraryStack(
    c: Phaser.GameObjects.Container,
    x: number,
    y: number,
  ): LibraryPlate[] {
    const deckSize = this.duel.state.players[HUMAN].deck.length;
    const key = this.textures.exists(this.humanCardBackKey) ? this.humanCardBackKey : 'cardback';
    const plates: LibraryPlate[] = [];
    const offsets = libraryStackPlates(deckSize);
    offsets.forEach(({ dx, dy }, i) => {
      const image = this.add.image(0, 0, key).setDisplaySize(124, 172);
      let plate: LibraryPlate = image.setPosition(x + dx, y + dy);
      if (i === offsets.length - 1 && this.cardBacks[HUMAN].finish) {
        // The top card wears the finish, and carries it along in the shuffle.
        plate = this.add.container(x + dx, y + dy, [image.setPosition(0, 0)]);
        addCardBackFinish(this, plate, image, this.cardBacks[HUMAN].finish);
      }
      c.add(plate);
      plates.push(plate);
    });
    const label = this.add
      .text(x, y + 108, `Deck · ${deckSize}`, {
        fontFamily: theme.fonts.ui,
        fontSize: `${theme.type.label}px`,
        color: theme.colors.muted,
      })
      .setOrigin(0.5);
    c.add(label);
    return plates;
  }

  /** Gather the hand into the stack, riffle it, then hand control back. */
  private playMulliganShuffle(
    cards: readonly CardView[],
    plates: readonly LibraryPlate[],
    onDone: () => void,
  ): void {
    const motion = riffleShuffleMotion(this.motionLevel());
    Sfx.playTexture('shuffle'); // New sound style only
    if (motion.totalMs === 0 || plates.length === 0) {
      onDone();
      return;
    }
    cards.forEach((v, i) => {
      this.tweens.add({
        targets: v,
        x: STACK_X,
        y: STACK_Y,
        scaleX: 0.3,
        scaleY: 0.3,
        alpha: 0.9,
        delay: i * 25,
        duration: 150,
        ease: 'Quad.easeIn',
        onComplete: () => v.setVisible(false),
      });
    });
    const halves = [plates.filter((_, i) => i % 2 === 0), plates.filter((_, i) => i % 2 === 1)];
    const doCut = (cut: number): void => {
      if (cut >= motion.cuts) {
        this.time.delayedCall(motion.gatherMs, onDone);
        return;
      }
      Sfx.play('flip', { pitch: 0.92 + cut * 0.08 });
      halves.forEach((half, hi) => {
        for (const plate of half) {
          this.tweens.add({
            targets: plate,
            // RELATIVE: the plates now carry their own stack offset, where the
            // old painted Graphics all sat at x = 0 and could take an absolute
            // target. yoyo returns each plate to its own place either way.
            x: hi === 0 ? `-=${motion.splitDx}` : `+=${motion.splitDx}`,
            duration: motion.cutMs / 2,
            yoyo: true,
            ease: 'Quad.easeInOut',
          });
        }
      });
      this.time.delayedCall(motion.cutMs, () => doCut(cut + 1));
    };
    this.time.delayedCall(150 + cards.length * 25, () => doCut(0));
  }

  /**
   * The bottoming half of the mulligan ritual: drag a card onto the library
   * stack (or tap it anywhere) to stage it; staged cards tuck under the top
   * plate and peek out as a retrievable tab. Confirm submits the
   * byte-identical `bottomCards` action once the count is met.
   */
  private buildBottomingOverlay(count: number): void {
    const width = 1280;
    const height = 720;
    const c = this.add.container(0, 0).setDepth(100);
    const dim = this.add.rectangle(width / 2, height / 2, width, height, theme.graphics.dim, theme.alpha.overlayDim).setInteractive();
    c.add(dim);
    const heading = this.overlayHeading(c, bottomingTitle(count), bottomingNote(count, 0, pressVerb(this.touch)));
    const plates = this.buildLibraryStack(c, STACK_X, STACK_Y);
    const topPlate = plates[plates.length - 1];
    this.discardPicks.clear();
    const full = this.motionLevel() === 'full';
    const hand = this.duel.state.players[HUMAN].hand;
    const grid = pickerGrid(hand.length, OPENING_HAND_AREA);
    const homes = new Map<number, { x: number; y: number }>();
    const stagedOrder: number[] = [];
    const stagedViews = new Map<number, CardView>();
    let refreshConfirm: () => void = () => undefined;
    const layoutStaged = (): void => {
      const xs = stagedSlots(stagedOrder.length, STACK_X - 20, 46);
      stagedOrder.forEach((idx, i) => {
        const v = stagedViews.get(idx);
        if (!v) return;
        this.tweens.add({ targets: v, x: xs[i], y: STACK_Y + 118, duration: full ? 120 : 0, ease: 'Quad.easeOut' });
      });
    };
    const stage = (idx: number, v: CardView): void => {
      if (this.discardPicks.has(idx) || this.discardPicks.size >= count) return;
      this.discardPicks.add(idx);
      stagedOrder.push(idx);
      stagedViews.set(idx, v);
      c.moveBelow<Phaser.GameObjects.GameObject>(v, topPlate); // tuck under the top plate on the way down
      this.tweens.add({
        targets: v,
        x: stagedSlots(stagedOrder.length, STACK_X - 20, 46)[stagedOrder.length - 1],
        y: STACK_Y + 118,
        scaleX: 0.3,
        scaleY: 0.3,
        alpha: 0.95,
        duration: full ? 200 : 0,
        ease: 'Quad.easeIn',
      });
      layoutStaged();
      refreshConfirm();
    };
    const unstage = (idx: number): void => {
      const v = stagedViews.get(idx);
      if (!v) return;
      this.discardPicks.delete(idx);
      stagedViews.delete(idx);
      stagedOrder.splice(stagedOrder.indexOf(idx), 1);
      c.bringToTop(v);
      const home = homes.get(idx);
      this.tweens.add({
        targets: v,
        x: home?.x ?? v.x,
        y: home?.y ?? v.y,
        scaleX: grid.scale,
        scaleY: grid.scale,
        alpha: 1,
        duration: full ? 200 : 0,
        ease: 'Back.easeOut',
      });
      layoutStaged();
      refreshConfirm();
    };
    const toggleStage = (idx: number, v: CardView): void => {
      if (this.discardPicks.has(idx)) unstage(idx);
      else stage(idx, v);
    };
    // Manual mouse drag (the codebase's first drag surface): pointerdown on a
    // card arms it, overlay-scoped move/up listeners carry and drop it. Taps
    // keep working everywhere — an unmoved press falls through to the toggle.
    let drag: { idx: number; view: CardView; startX: number; startY: number; moved: boolean } | null = null;
    const onDragMove = (p: Phaser.Input.Pointer): void => {
      if (!drag) return;
      if (!drag.moved && !dragMoved(drag.startX, drag.startY, p.worldX, p.worldY)) return;
      drag.moved = true;
      c.bringToTop(drag.view);
      drag.view.setPosition(p.worldX, p.worldY).setScale(grid.scale * 1.06);
    };
    const onDragUp = (p: Phaser.Input.Pointer): void => {
      const d = drag;
      drag = null;
      if (!d?.moved) return; // an unmoved press is the card's own tap toggle
      if (!this.discardPicks.has(d.idx) && this.discardPicks.size < count && stagedDropAccepted(p.worldX, p.worldY, STACK_DROP)) {
        stage(d.idx, d.view);
        return;
      }
      if (this.discardPicks.has(d.idx)) {
        // A staged card was dragged back out; unstage springs it home.
        unstage(d.idx);
        return;
      }
      const home = homes.get(d.idx);
      this.tweens.add({
        targets: d.view,
        x: home?.x ?? d.view.x,
        y: home?.y ?? d.view.y,
        scaleX: grid.scale,
        scaleY: grid.scale,
        duration: full ? 180 : 0,
        ease: 'Back.easeOut',
      });
    };
    this.input.on('pointermove', onDragMove);
    this.input.on('pointerup', onDragUp);
    c.once('destroy', () => {
      this.input.off('pointermove', onDragMove);
      this.input.off('pointerup', onDragUp);
    });
    const order = handDisplayOrder(hand, CARD_DB);
    order.forEach((handIdx, pos) => {
      const cardId = hand[handIdx];
      const { x, y } = grid.spots[pos];
      const v = new CardView(this, x, y);
      v.setScale(grid.scale);
      const d = def(CARD_DB, cardId);
      const landStyle = this.humanLandStyleFor(cardId);
      const variant = displayVariantFor(Services.save.data, cardId);
      v.setCard(d, { fx: 'none', variant, fullArt: variant.fullArt, landStyle });
      c.add(v);
      homes.set(handIdx, { x, y });
      v.enableInput();
      this.zoom.attach(v, d, variant, landStyle);
      v.on('pointerdown', (p: Phaser.Input.Pointer) => {
        if (p.wasTouch || p.button !== 0) return;
        drag = { idx: handIdx, view: v, startX: p.worldX, startY: p.worldY, moved: false };
      });
      v.on('pointerup', (p: Phaser.Input.Pointer) => {
        if (p.wasTouch) return; // touch stages via the tap classifier below
        if (p.rightButtonReleased()) return;
        if (drag?.moved) return; // a finished drag is not a tap
        toggleStage(handIdx, v);
      });
      attachTouchGestures(this, v, {
        card: d,
        variant,
        landStyle,
        onTap: () => toggleStage(handIdx, v),
      });
    });
    const refs = this.overlayButtons(c, ['Concede', 'Confirm'], (label) => {
      if (label === 'Concede') {
        this.act({ type: 'concede' });
        return;
      }
      const a = this.duel.awaiting;
      if (!('player' in a) || a.player !== HUMAN || a.kind !== 'bottomCards') return;
      if (this.discardPicks.size === a.count)
        this.act({ type: 'bottomCards', handIndices: [...this.discardPicks] });
    });
    refreshConfirm = (): void => {
      heading.setNote(bottomingNote(count, this.discardPicks.size, pressVerb(this.touch)));
      refs.get('Confirm')?.setEnabled(this.discardPicks.size === count);
    };
    refreshConfirm();
    // Same fan-hiding rule as buildPickOverlay: one unambiguous copy to read.
    for (const v of this.handViews) v.setVisible(false);
    for (const o of this.handDecor) (o as Phaser.GameObjects.Arc).setVisible(false);
    this.guard.open(this.overlayGuardTargets());
    this.overlay = c;
  }

  private rewardLine(totalGold: number, firstWinBonus: boolean, streakCount: number, completion = false): string {
    const parts: string[] = [];
    if (completion) parts.push('completion bonus');
    if (firstWinBonus) parts.push('first win');
    if (streakCount > 0) parts.push(`streak ${streakCount}`);
    return `+${formatGold(totalGold)}${parts.length > 0 ? `  (${parts.join(' + ')})` : ''}`;
  }

  /**
   * Let the board show the last blow, then open the result. Leaving the page
   * meanwhile opens it at once: the result is what records the win.
   */
  private holdResult(show: () => void): void {
    this.resultHeld = true;
    const open = (): void => {
      if (!this.resultHeld) return;
      this.resultHeld = false;
      this.game.events.off(Phaser.Core.Events.HIDDEN, open);
      show();
    };
    // A card the opponent won with is read first.
    const openWhenRead = (): void => {
      if (this.shownCard) this.time.delayedCall(100, openWhenRead);
      else open();
    };
    this.time.delayedCall(RESULT_HOLD_MS, openWhenRead);
    this.game.events.once(Phaser.Core.Events.HIDDEN, open);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.game.events.off(Phaser.Core.Events.HIDDEN, open));
  }

  private showResults(won: boolean, reason: string): void {
    if (this.a11yFixture) {
      this.showPracticeResultPanel(won, reason, this.rewardLine(0, false, 0),
        rewardBreakdown({ label: this.practiceRewardLabel(won), gold: 0, firstWinBonus: null, streak: null }));
      return;
    }
    if (this.replayMode) {
      this.completeReplayPlayback();
      return;
    }
    this.closeInspect();
    this.zoom.setSuppressed(true);
    if (this.tutorial) {
      // The tutorial normally ends at the block beat (tutorialComplete), but a
      // mid-tutorial concede lands here — treat it as finishing (reward on skip).
      this.tutorialComplete(false);
      return;
    }
    // Persist the finished recording before the mode branches (each branch
    // flushes the save as part of paying out); a duel that never reaches
    // results (app closed mid-game) is intentionally not kept.
    if (this.replayDraft) {
      Services.save.data.replays = pushReplay(
        Services.save.data.replays,
        finishReplay(this.replayDraft, won ? 'win' : 'loss', Date.now(), this.duel.state.turn),
      );
      this.replayDraft = null;
    }
    // The branches below record the result, so there is nothing left to resume.
    Services.savedDuel.clear();
    // The one anonymous duel digest, reported here so a single call covers
    // every mode, and BEFORE the branches pay out: a Limited run is still open
    // in the save at this point, which is how `deckSource` measures `drafted`
    // instead of taking the caller's word for it.
    if (this.signalDeck) {
      signals.duelFinished({
        deck: this.signalDeck,
        limited: this.limited !== null,
        gauntlet: this.opponent !== null && this.gauntletRung !== null,
        story: this.story !== null,
        opponentId: this.opponent?.id ?? this.limitedPersona?.id ?? null,
        difficulty: this.difficulty,
        winner: this.duel.state.winner,
        reason,
        turns: this.duel.state.turn,
        mulligans: this.duel.state.players[HUMAN].mulligans,
        save: Services.save.data,
      });
    }
    if (this.story) {
      this.showStoryResults(won, reason);
      return;
    }
    if (this.opponent && this.gauntletRung !== null) {
      this.showGauntletResults(won, reason);
      return;
    }
    if (this.limited) {
      this.showLimitedResults(won, reason);
      return;
    }
    if (this.codeDuel) {
      // A pasted deck can be made as weak as anyone likes, so it pays no gold.
      Services.save.flush();
      Music.duck(1.8);
      Sfx.play(won ? 'win' : 'loss');
      this.showPracticeResultPanel(won, reason, 'Deck code duels pay no gold');
      return;
    }
    const save = Services.save.data;
    const today = todayString();
    const level = this.practiceLevel ?? this.difficulty;
    const reward = applyMatchResult(save, this.difficulty, won, today, this.duel.state.turn, level);
    const streak = won ? recordDailyWin(save, today) : { advanced: false, count: save.daily.streak.count, gold: 0 };
    const darlingId = this.signalDeck?.darlingId ?? null;
    const darlingGold = won ? recordDarlingWin(save, darlingId, level) : 0;
    if (won) this.countSetWin(save);
    const checkpoint = checkpointAchievements(save, CARD_DB);
    Services.save.flush();
    if (checkpoint.changed) queueAchievementUnlockToasts(checkpoint.ids);
    Music.duck(1.8); // let the sting read clearly over the bed
    Sfx.play(won ? 'win' : 'loss');

    this.showPracticeResultPanel(won, reason, reward.tooEarly ? 'No reward: the match ended too early'
      : this.rewardLine(reward.gold + streak.gold + darlingGold, reward.firstWinBonus, streak.advanced ? streak.count : 0),
    reward.tooEarly ? null : rewardBreakdown({
      label: this.practiceRewardLabel(won),
      gold: reward.gold,
      firstWinBonus: reward.firstWinBonus ? ECONOMY.firstWinOfDayBonus : null,
      streak: streak.advanced ? streak : null,
      firstDarlingWin: darlingId && darlingGold > 0 ? { name: shortCardName(def(CARD_DB, darlingId).name), gold: darlingGold } : null,
    }));
  }

  /** Count a won duel for the sets its deck leans on (src/meta/deckWins.ts). */
  private countSetWin(save: SaveData): void {
    if (this.signalDeck) recordSetWin(save, this.signalDeck.cards, CARD_DB);
  }

  /** What a practice result's own pay is for on the phone's reward list ("Win · Medium", "Loss"). */
  private practiceRewardLabel(won: boolean): string {
    if (this.drawnResult) return 'Draw';
    return won ? `Win · ${PRACTICE_LEVEL_LABELS[this.practiceLevel ?? this.difficulty]}` : 'Loss';
  }

  /**
   * A finished duel on the phone (T-11a, T-11b): the result in a band over
   * the board, and the rewards, your gold and the way on in the column.
   */
  private showPhoneResults(opts: {
    won: boolean;
    headline: string;
    /** Muted lines under the headline: the reason, the run or record. */
    lines: readonly string[];
    /** A gold line with the coin under them. */
    gold: string | null;
    breakdown: { rows: RewardBreakdownRow[]; total: string } | null;
    /** Under the rewards, most important first. */
    notes: readonly string[];
    left: { label: string; onTap: () => void } | null;
    primary: { label: string; onTap: () => void };
    /** Escape: where the desktop panel's close goes. */
    leave: () => void;
    /** A replay's end shows no gold. */
    replay?: boolean;
    /** A real duel closes on the winner's picture; without one the result is the band over the board. */
    picture?: Pick<PhoneResultPictureOptions, 'outcome' | 'face' | 'lead' | 'news'>;
  }): void {
    const chrome = this.phoneChrome;
    const main = this.phone?.main;
    if (!chrome || !main) return;
    // Its own slot: the opening's overlay is cleared on every sync.
    this.phoneResultBand?.destroy();
    this.phoneResultBand = opts.picture
      ? phoneResultPicture(this, {
        ...opts.picture, headline: opts.headline, lines: opts.lines, motion: this.motionLevel(),
        stage: sceneStage(this), safe: this.phone!.content, columnX: this.phone!.column.x,
      })
      : this.phoneResultBandOver(main, opts);
    chrome.setTurnLineVisible(false);
    this.phoneResult = {
      panel: {
        kind: 'result',
        sub: this.matchupLabel(),
        rows: opts.breakdown?.rows ?? [],
        total: opts.breakdown?.total ?? null,
        notes: opts.notes,
        balance: opts.replay ? null : Services.save.data.gold,
      },
      foot: { left: opts.left, primary: opts.primary, wide: opts.left === null },
    };
    this.syncHand();
    this.syncButton();
    // A sync during the result hold may have deadened the whole board, foot included.
    this.guard.close();
    const keep = new Set<Phaser.GameObjects.GameObject>([...chrome.footTargets(), ...chrome.columnTargets()]);
    this.guard.open(this.overlayGuardTargets().filter((target) => !keep.has(target)));
    const result = this.phoneResult;
    this.input.keyboard?.once('keydown-ESC', () => {
      if (this.phoneResult === result) opts.leave();
    });
  }

  /** The end of the tutorial or of a replay on the phone: a band across the board. */
  private phoneResultBandOver(main: Rect, opts: {
    won: boolean; headline: string; lines: readonly string[]; gold: string | null;
  }): Phaser.GameObjects.Container {
    const type = theme.compactType;
    const cx = main.x + main.width / 2;
    const c = this.add.container(0, 0).setDepth(theme.depth.results);
    c.add(this.add.rectangle(cx, main.y + main.height / 2, main.width + 8, main.height + 16, theme.graphics.dim, 0.55));
    const wrap = main.width - 48;
    const headline = this.add.text(cx, 0, opts.headline, {
      fontFamily: theme.fonts.display, fontSize: `${Math.round(type.displayXL * 1.5)}px`, fontStyle: theme.weight.w700,
      color: opts.won ? theme.colors.gold : theme.colors.danger, align: 'center', wordWrap: { width: wrap },
    }).setOrigin(0.5, 0);
    const texts: Phaser.GameObjects.GameObject[] = [headline];
    const stack: { obj: Phaser.GameObjects.Text | Phaser.GameObjects.Container; h: number; gap: number }[] = [{ obj: headline, h: headline.height, gap: 0 }];
    for (const line of opts.lines.filter((l) => l !== '')) {
      const text = this.add.text(cx, 0, line, {
        fontFamily: theme.fonts.ui, fontSize: `${type.body}px`, color: theme.colors.muted, align: 'center', wordWrap: { width: wrap },
      }).setOrigin(0.5, 0);
      texts.push(text);
      stack.push({ obj: text, h: text.height, gap: 8 });
    }
    if (opts.gold) {
      const row = this.add.container(0, 0);
      const coin = this.add.image(0, 0, bakeUiIcon(this, 'gold')).setDisplaySize(type.h2, type.h2);
      const text = this.add.text(0, 0, opts.gold, {
        fontFamily: theme.fonts.ui, fontSize: `${type.h2}px`, fontStyle: theme.weight.w600, color: theme.colors.gold,
      }).setOrigin(0, 0.5);
      ellipsizeText(text, wrap - type.h2 - 12);
      const w = type.h2 + 12 + text.width;
      coin.setX(-w / 2 + type.h2 / 2);
      text.setX(-w / 2 + type.h2 + 12);
      row.add([coin, text]);
      texts.push(row);
      stack.push({ obj: row, h: Math.max(type.h2, text.height), gap: 12 });
    }
    // The band holds the stack, centred on the board, with hairlines at its edges.
    const contentH = stack.reduce((sum, item) => sum + item.gap + item.h, 0);
    const bandH = Math.min(main.height, contentH + 64);
    const top = main.y + (main.height - bandH) / 2;
    const band = this.add.graphics();
    band.fillStyle(theme.graphics.panelFill, 0.94).fillRect(main.x - 4, top, main.width + 8, bandH);
    band.lineStyle(1.5, colorInt(opts.won ? theme.colors.gold : theme.colors.danger), 0.55)
      .lineBetween(main.x + 24, top, main.x + main.width - 24, top)
      .lineBetween(main.x + 24, top + bandH, main.x + main.width - 24, top + bandH);
    c.add(band);
    let y = top + 32;
    for (const item of stack) {
      y += item.gap;
      item.obj.setY(item.obj instanceof Phaser.GameObjects.Container ? y + item.h / 2 : y);
      if (item.obj instanceof Phaser.GameObjects.Container) item.obj.setX(cx);
      y += item.h;
    }
    c.add(texts);
    return c;
  }

  /**
   * A finished duel, on either layout: the phone's band and column, or the
   * desktop's full-screen result. Rendering only; the callers have already
   * paid out and flushed the save.
   */
  private showResultScreen(opts: {
    won: boolean;
    /** Why the duel ended, as the engine names it. */
    reason: string;
    headline: string;
    /** Under who won, when and how: what it means for the run. */
    lines?: readonly string[];
    breakdown: { rows: RewardBreakdownRow[]; total: string } | null;
    /** What to try after a loss. */
    hint?: string;
    note: string | null;
    left: { label: string; onTap: () => void } | null;
    primary: { label: string; onTap: () => void };
    leave: () => void;
  }): void {
    let seenAt = Infinity;
    this.game.events.once(Phaser.Core.Events.POST_RENDER, () => { seenAt = performance.now(); });
    const meant = (button: { label: string; onTap: () => void }): { label: string; onTap: () => void } => ({
      label: button.label,
      onTap: () => { if (performance.now() - seenAt >= RESULT_BUTTONS_DEAF_MS) button.onTap(); },
    });
    opts = { ...opts, left: opts.left && meant(opts.left), primary: meant(opts.primary) };
    const { outcome, face, shade, lead, how } = this.resultStory(opts.won, opts.reason);
    const lines = [how, ...(opts.lines ?? [])];
    const news = firstWinPackLine(Services.save.data, opts.won);
    const quests = dailyQuestsMovedSince(Services.save.data, this.questsBefore, todayString());
    if (this.phoneChrome) {
      this.showPhoneResults({
        ...opts,
        lines: [...lines, opts.hint ?? ''],
        gold: null,
        notes: [...(opts.note ? [opts.note] : []), ...quests.filter((quest) => quest.complete).map((quest) => `Daily quest done: ${quest.description}`)],
        picture: { outcome, face, lead, news },
      });
      return;
    }
    duelResultScreen(this, {
      outcome,
      motion: this.motionLevel(),
      face,
      shade,
      headline: opts.headline,
      lead,
      lines,
      rewards: opts.breakdown,
      balance: Services.save.data.gold,
      quests: quests.map((quest) => ({
        text: quest.description.replace(/\.$/, ''), before: quest.before, progress: quest.progress, target: quest.target, gold: quest.rewardGold,
      })),
      news,
      notes: [opts.note ?? '', opts.hint ?? ''],
      left: opts.left,
      primary: opts.primary,
      onClose: () => {
        this.guard.close();
        this.zoom.setSuppressed(false);
        opts.leave();
      },
    });
    this.guard.open(this.overlayGuardTargets());
  }

  /** What any result says first: who won, when and how, and whose picture it closes on. */
  private resultStory(won: boolean, reason: string): { outcome: ResultOutcome; face: ResultPortrait; shade: ResultPortrait; lead: string; how: string } {
    const drawn = this.drawnResult;
    const outcome = drawn ? 'drawn' : won ? 'won' : 'lost';
    const conceded = outcome === 'lost' && reason === 'concede';
    const turn = this.duel.state.turn;
    const mine: ResultPortrait = {
      cardId: this.myFaceCardId, label: this.myDeckName, ...(this.myHeroTextureKey ? { textureKey: this.myHeroTextureKey } : {}),
    };
    const theirs: ResultPortrait = { cardId: this.oppFaceCardId, label: this.opponentShortName() };
    const [face, shade] = outcome === 'lost' ? [theirs, mine] : [mine, theirs];
    return {
      outcome, face, shade,
      lead: conceded ? concededCopy(turn) : resultMatchupCopy({ won, drawn }, this.resultRivalName(), turn),
      how: conceded ? '' : `${resultReasonCopy(won, reason, drawn)}${drawn && this.isRunDuel() ? ' A draw counts as a loss.' : ''}`,
    };
  }

  /** A duel of a run, where a loss costs more than the duel. */
  private isRunDuel(): boolean {
    return this.story !== null || this.limited !== null || this.gauntletRung !== null;
  }

  /** The rival as the result names it; null for the unnamed difficulty AI. */
  private resultRivalName(): string | null {
    const name = this.opponentName();
    if (name === undefined) return null;
    return this.codeDuel?.name === DECK_CODE_OPPONENT_NAME ? SHARED_DECK_RIVAL : shortCardName(name);
  }

  /** Rendering only, shared with the dev fixture; reward/save work stays with showResults. */
  private showPracticeResultPanel(
    won: boolean,
    reason: string,
    rewardCopy: string,
    breakdown: { rows: RewardBreakdownRow[]; total: string } | null = null,
  ): void {
    // The way back keeps this duel's setup, so another rival, level or deck is one tap away.
    const codeDuel = this.codeDuel;
    const level = this.practiceLevel ?? this.difficulty;
    const back = codeDuel
      ? { label: 'Other deck', go: () => this.scene.start('DeckCode', { code: codeDuel.code }) }
      : { label: 'Change rival', go: () => this.scene.start('PracticePicker', { rivalId: this.opponent?.id, difficulty: level }) };
    this.showResultScreen({
      won,
      reason,
      headline: practiceResultHeadline(won, this.drawnResult),
      breakdown,
      hint: !won && !this.drawnResult && !codeDuel && level !== 'easy' ? 'Too hard? Try an easier level or another rival.' : '',
      note: breakdown ? null : `${rewardCopy}.`,
      left: { label: back.label, onTap: back.go },
      primary: { label: 'Rematch', onTap: () => this.restartDuel() },
      leave: back.go,
    });
  }

  /** Limited results: update the active run, then continue or close the run. */
  private showLimitedResults(won: boolean, reason: string): void {
    const save = Services.save.data;
    const today = todayString();
    const reward = applyLimitedMatchResult(save, this.difficulty, won, today, this.myDeckColorStyle);
    const streak = won ? recordDailyWin(save, today) : { advanced: false, count: save.daily.streak.count, gold: 0 };
    if (won) this.countSetWin(save);
    const checkpoint = checkpointAchievements(save, CARD_DB);
    Services.save.flush();
    if (checkpoint.changed) queueAchievementUnlockToasts(checkpoint.ids);
    Music.duck(1.8);
    Sfx.play(won ? (reward.runOver && reward.wins === 3 ? 'win' : 'rungClear') : 'loss');
    const complete = reward.runOver && reward.wins === LIMITED_MATCHES;
    // Name the persona waiting in the next draft match so the run reads like a
    // table of opponents, not a difficulty ladder. Their theme (title) is
    // familiarity-gated: below reveal tier 3 the player only knows the name.
    const nextRun = reward.runOver ? null : save.limited.activeRun;
    const nextPersona = nextRun ? draftPersonaById(limitedDuelData(nextRun).limited.opponentPersonaId ?? '') : null;
    const knowsTheme = nextPersona ? personaRevealTier(save.limited, nextPersona.id) >= 3 : false;
    const toDraft = (): void => { this.scene.start('Limited'); };
    this.showResultScreen({
      won,
      reason,
      headline: reward.runOver ? 'DRAFT COMPLETE' : won ? 'MATCH WON' : 'MATCH LOST',
      lines: [`Record ${reward.wins}-${reward.losses}`],
      breakdown: rewardBreakdown({
        label: won ? (complete ? 'Win · draft complete' : 'Match win') : 'Match loss',
        gold: reward.gold,
        firstWinBonus: reward.firstWinBonus ? ECONOMY.firstWinOfDayBonus : null,
        streak: streak.advanced ? streak : null,
      }),
      note: nextPersona ? (knowsTheme ? `Next: ${nextPersona.name}, ${nextPersona.title}` : `Next: ${nextPersona.name}`) : null,
      ...(!reward.runOver && nextRun
        ? { left: { label: 'Draft', onTap: toDraft }, primary: { label: 'Next match', onTap: () => this.restartDuel(limitedDuelData(nextRun)) } }
        : { left: { label: 'Menu', onTap: () => this.scene.start('MainMenu') }, primary: { label: 'Draft', onTap: toDraft } }),
      leave: toDraft,
    });
  }

  /**
   * Story results: record the duel into the run once (applyStoryDuelResult,
   * which also clears the open-duel mark), then back to the Story screen,
   * which reads the run to show the card reward, the keep or the ended run.
   */
  private showStoryResults(won: boolean, reason: string): void {
    const save = Services.save.data;
    const today = todayString();
    // Read before the result: a loss ends the run, and its loop goes with it.
    const runBefore = save.story.activeRun;
    const endlessLoopsBefore = runBefore?.phase === 'endless' ? runBefore.endlessLoop - 1 : null;
    const applied = applyStoryDuelResult(save, this.story!, won, this.difficulty, today);
    // The daily streak and achievements follow the result, as for Limited; a
    // refused apply (already recorded) pays and counts nothing again.
    const streak = applied.ok && won
      ? recordDailyWin(save, today)
      : { advanced: false, count: save.daily.streak.count, gold: 0 };
    if (applied.ok && won) this.countSetWin(save);
    const checkpoint = checkpointAchievements(save, CARD_DB);
    Services.save.flush();
    if (checkpoint.changed) queueAchievementUnlockToasts(checkpoint.ids);
    Music.duck(1.8);
    Sfx.play(won ? (applied.ok && (applied.actCleared !== null || applied.loopCleared !== null) ? 'win' : 'rungClear') : 'loss');

    const copy = storyResultCopy({
      won,
      alreadyRecorded: !applied.ok,
      actCleared: applied.ok ? applied.actCleared : null,
      loopCleared: applied.ok ? applied.loopCleared : null,
      endlessLoopsBefore,
      // The ended run is `runBefore`: recordFight counted this fight into it.
      uncountedFights: applied.ok && !won && runBefore ? uncountedRunFights(save.story, runBefore) : null,
      unlockedNames: applied.ok
        ? applied.unlocked.map((id) => storyCharacterById(id)?.name ?? id)
        : [],
    });
    const gold = (applied.ok ? applied.gold : 0) + streak.gold;
    const rewardCopy = gold > 0
      ? this.rewardLine(gold, applied.ok && applied.firstWinBonus, streak.advanced ? streak.count : 0)
      : null;
    const toStory = (): void => {
      this.scene.start('Story');
    };
    this.showResultScreen({
      won,
      reason,
      headline: copy.headline,
      lines: [copy.runLine, copy.unlockLine ?? ''],
      breakdown: rewardCopy ? rewardBreakdown({
        label: won ? 'Story win' : 'Loss',
        gold: applied.ok ? applied.gold : 0,
        firstWinBonus: applied.ok && applied.firstWinBonus ? ECONOMY.firstWinOfDayBonus : null,
        streak: streak.advanced ? streak : null,
      }) : null,
      note: null,
      // A win continues the run; a loss ended it (recordFight).
      left: won ? null : { label: 'Menu', onTap: () => this.scene.start('MainMenu') },
      primary: { label: won ? 'Continue' : 'Story', onTap: toStory },
      leave: toStory,
    });
  }

  /** Gauntlet results: pay via applyGauntletResult and go on to the next rung, or end the run. */
  private showGauntletResults(won: boolean, reason: string): void {
    const rung = this.gauntletRung!;
    const save = Services.save.data;
    const today = todayString();
    const reward = applyGauntletResult(
      save,
      rung,
      this.difficulty,
      won,
      today,
      this.myDeckColorStyle === 'mono' ? 'monoColor' : this.myDeckColorStyle === 'dual' ? 'dualColor' : undefined,
    );
    const streak = won ? recordDailyWin(save, today) : { advanced: false, count: save.daily.streak.count, gold: 0 };
    if (won) this.countSetWin(save);
    const checkpoint = checkpointAchievements(save, CARD_DB);
    Services.save.flush();
    if (checkpoint.changed) queueAchievementUnlockToasts(checkpoint.ids);
    // Full clear earns the fanfare; an ordinary rung gets its own short motif.
    Music.duck(1.8);
    Sfx.play(reward.completed ? 'win' : won ? 'rungClear' : 'loss');

    const bonusLine = this.rewardLine(
      reward.gold + streak.gold,
      reward.firstWinBonus,
      streak.advanced ? streak.count : 0,
      reward.completed,
    );
    const breakdown = rewardBreakdown({
      label: won ? `Rung ${rung}${reward.completed ? ' · Gauntlet cleared' : ''}` : 'Loss',
      gold: reward.gold,
      firstWinBonus: reward.firstWinBonus ? ECONOMY.firstWinOfDayBonus : null,
      streak: streak.advanced ? streak : null,
    });
    if (reward.runOver) {
      this.showGauntletRunRecap(reward.completed, won ? null : rung, reason, bonusLine, 0, breakdown);
      return;
    }
    const next = reward.nextRung;
    const nextRival = next === null ? null : this.avatarForGauntletFloor(next);
    const toGauntlet = (): void => { this.scene.start('Gauntlet'); };
    if (next !== null && nextRival) prefetchDuelArt(this, { opponentId: nextRival.id, gauntletRung: next });
    this.showResultScreen({
      won,
      reason,
      headline: 'RUNG CLEARED',
      breakdown,
      note: nextRival ? `Next: Rung ${next}, ${shortCardName(nextRival.name)}` : null,
      ...(next !== null && nextRival
        ? {
          left: { label: 'Gauntlet', onTap: toGauntlet },
          primary: { label: 'Next rival', onTap: () => this.restartDuel({ opponentId: nextRival.id, gauntletRung: next }) },
        }
        : { left: null, primary: { label: 'Gauntlet', onTap: toGauntlet } }),
      leave: toGauntlet,
    });
  }

  /** Scene reuse is continuation, not a fresh duel entry, so consume one bumper skip. */
  private restartDuel(data?: object): void {
    this.internalRestartPending = true;
    // A resumed duel was started with `resume`, so name the launch it stands for.
    this.scene.restart(data ?? this.launch);
  }

  private showGauntletRunRecap(
    completed: boolean,
    failedRung: number | null,
    reason: string,
    rewardLine: string,
    initialPage = 0,
    breakdown: { rows: RewardBreakdownRow[]; total: string } | null = null,
  ): void {
    // A run ends on a loss or a draw, so the headline names the run and not the duel.
    const headline = completed ? 'GAUNTLET CLEARED' : 'RUN OVER';
    if (this.phoneChrome) {
      // The phone keeps the result and the rewards; the rung portraits stay a desktop recap.
      const toGauntlet = (): void => { this.scene.start('Gauntlet'); };
      const { how, ...picture } = this.resultStory(completed, reason);
      this.showPhoneResults({
        won: completed,
        headline,
        lines: [how, completed ? `You beat all ${ECONOMY.gauntletRungGold.length} rivals.` : `Stopped at Rung ${failedRung ?? 1}.`],
        gold: null,
        picture: { ...picture, news: null },
        breakdown,
        notes: [],
        left: { label: 'Menu', onTap: () => this.scene.start('MainMenu') },
        primary: { label: 'Gauntlet', onTap: toGauntlet },
        leave: toGauntlet,
      });
      return;
    }
    const shell = modalShell(this, {
      width: 1120,
      height: 640,
      dimAlpha: 0.86,
      dismissal: 'esc-only',
      depth: theme.depth.results,
      onClose: () => {
        this.guard.close();
        this.zoom.setSuppressed(false);
        this.scene.start('Gauntlet');
      },
    });
    const c = shell.container;

    // Share the same defeat table as practice/Limited so raw engine reason
    // enums never leak into any results surface.
    const endedCopy = (this.drawnResult ? resultReasonCopy(false, reason, true) : defeatReasonCopy(reason)) ?? 'The run ended.';

    c.add(
      this.add
        .text(640, 86, headline, {
          fontFamily: theme.fonts.display,
          fontSize: `${theme.type.display}px`,
          fontStyle: theme.weight.w700,
          color: completed ? theme.colors.gold : theme.colors.dangerArmed,
        })
        .setOrigin(0.5),
    );
    c.add(
      this.add
        .text(
          640,
          136,
          completed ? `You beat all ${ECONOMY.gauntletRungGold.length} rivals.` : `Stopped at Rung ${failedRung ?? 1}. ${endedCopy}`,
          {
            fontFamily: theme.fonts.ui,
            fontSize: `${theme.type.body}px`,
            color: theme.colors.body,
            align: 'center',
            wordWrap: { width: 720 },
            resolution: 2,
          },
        )
        .setOrigin(0.5),
    );
    // On a failed run the gold shown is the last match's payout; label it so
    // the bare "+N gold" cannot read as a whole-run total.
    const goldLine = completed ? rewardLine : `Final match reward: ${rewardLine}`;
    c.add(
      this.add
        .text(640, 178, goldLine, {
          fontFamily: theme.fonts.ui,
          fontSize: `${theme.type.h2}px`,
          fontStyle: theme.weight.w600,
          color: theme.colors.gold,
          align: 'center',
          wordWrap: { width: 740 },
          resolution: 2,
        })
        .setOrigin(0.5),
    );

    const rungCount = ECONOMY.gauntletRungGold.length;
    const nameStyle = { fontFamily: theme.fonts.ui, fontSize: `${theme.type.micro}px`,
      fontStyle: theme.weight.w700, align: 'center', wordWrap: { width: duelRecapLayout(shell.contentBounds, rungCount, 0).labelWidth } };
    let nameHeight = 0;
    for (let rung = 1; rung <= rungCount; rung++) {
      const measure = this.add.text(0, 0, `R${rung} ${this.avatarForGauntletFloor(rung).name.split(',')[0]}`, nameStyle);
      nameHeight = Math.max(nameHeight, measure.height);
      measure.destroy();
    }
    const grid = this.add.container(0, 0);
    c.add(grid);
    let pageControl: ReturnType<typeof pager> | null = null;
    const renderPage = (page: number): void => {
      grid.removeAll(true);
      pageControl?.container.destroy();
      const layout = duelRecapLayout(shell.contentBounds, rungCount, nameHeight, page);
      for (let index = 0; index < layout.visibleCount; index++) {
        const rung = layout.start + index + 1;
        const state = completed || rung < (failedRung ?? Number.POSITIVE_INFINITY) ? 'cleared'
          : rung === failedRung ? 'failed' : 'unreached';
        this.addGauntletRecapPortrait(grid, this.avatarForGauntletFloor(rung), rung, layout.slot(index), state, layout);
      }
      if (layout.pageCount > 1) {
        pageControl = pager(this, 596, layout.pagerY, layout.page, layout.pageCount, renderPage);
        c.add(pageControl.container);
      }
    };
    renderPage(initialPage);

    const footerY = shell.tracks.footerTrack.y + shell.tracks.footerTrack.height / 2;
    const mk = (x: number, label: string, variant: 'primary' | 'ghost', cb: () => void): void => {
      const btn = themedButton(this, x, footerY, label, {
        variant,
        minWidth: 170,
        onTap: (p) => {
          if (!p.rightButtonReleased()) cb();
        },
      });
      c.add(btn.container);
    };
    mk(510, 'Menu', 'ghost', () => this.scene.start('MainMenu'));
    mk(770, 'Gauntlet', 'primary', () => this.scene.start('Gauntlet'));
    this.guard.open(this.overlayGuardTargets());
  }

  /** One rung of the recap: a beaten rival bright under a tick, the one that stopped you in red, the rest dim. */
  private addGauntletRecapPortrait(
    parent: Phaser.GameObjects.Container,
    avatar: Avatar,
    rung: number,
    { x, y, labelY }: { x: number; y: number; labelY: number },
    state: 'cleared' | 'failed' | 'unreached',
    { portraitWidth: w, portraitHeight: h, labelWidth }: { portraitWidth: number; portraitHeight: number; labelWidth: number },
  ): void {
    const border = colorInt(state === 'failed' ? theme.colors.dangerArmed : state === 'cleared' ? theme.colors.gold : theme.colors.panelStroke);
    parent.add(
      this.add
        .rectangle(x, y, w, h, theme.graphics.panelFill, state === 'unreached' ? 0.45 : 0.82)
        .setStrokeStyle(state === 'failed' ? 3 : 1, border, state === 'unreached' ? 0.7 : 1),
    );

    const img = addPortraitArt(this, x, y, avatar.portraitCardId, (image) => {
      image.setScale(Math.max((w - 6) / Math.max(1, image.width), (h - 6) / Math.max(1, image.height)));
    });
    if (img) {
      img.setAlpha(state === 'unreached' ? 0.22 : 1);
      const maskShape = this.add.rectangle(x, y, w - 6, h - 6, 0xffffff).setVisible(false);
      img.setMask(maskShape.createGeometryMask());
      parent.add(maskShape);
      parent.add(img);
    }

    if (state === 'cleared') {
      const r = 9, tickX = x + w / 2 - 3, tickY = y + h / 2 - 3;
      parent.add(this.add.graphics()
        .fillStyle(colorInt(theme.colors.gold), 1).fillCircle(tickX, tickY, r)
        .lineStyle(2.5, colorInt(theme.colors.onGold), 1).beginPath()
        .moveTo(tickX - r * 0.5, tickY).lineTo(tickX - r * 0.1, tickY + r * 0.45).lineTo(tickX + r * 0.55, tickY - r * 0.4).strokePath());
    } else if (state === 'failed') {
      parent.add(this.add.rectangle(x, y, w - 6, h - 6, colorInt(theme.colors.dangerBg), 0.48));
      const failed = this.add
        .text(x, y, 'FAILED', {
          fontFamily: theme.fonts.ui,
          fontSize: `${duelHudType(13, 'label')}px`,
          fontStyle: '800',
          color: theme.colors.danger,
          resolution: 2,
        })
        .setOrigin(0.5);
      parent.add(failed.setScale(Math.min(1, (w - 4) / failed.width)));
    }

    const name = this.add
        // Short display name: epithets after a comma are dropped so the recap
        // reads "R7 Yohime", not "R7 Yohime, Kitsune Matriarch" (playtest
        // 2026-07-16). Comma-less names (Hestia, The Morrigan) pass through.
        .text(x, labelY, `R${rung} ${avatar.name.split(',')[0]}`, {
          fontFamily: theme.fonts.ui,
          fontSize: `${theme.type.micro}px`,
          fontStyle: '700',
          color: state === 'failed' ? theme.colors.danger : state === 'cleared' ? theme.colors.body : theme.colors.muted,
          align: 'center',
          wordWrap: { width: labelWidth },
        })
        .setOrigin(0.5, 0).setData('a11yKeepVisible', true);
    name.setData('a11yFullText', name.text);
    parent.add(name);
  }
}

/** "{T}: Add {R} or {U}." for a land with a mana ability; null for anything else. */
function landManaLine(card: CardDef): string | null {
  const colors = isType(card, 'land') ? card.manaAbility ?? [] : [];
  return colors.length > 0 ? `{T}: Add ${colors.map((c) => `{${c}}`).join(' or ')}.` : null;
}
