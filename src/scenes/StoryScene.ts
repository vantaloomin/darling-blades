import Phaser from 'phaser';
import { Music } from '../audio/music';
import { Sfx } from '../audio/sfx';
import { FEATURES } from '../config/features';
import { CARD_DB } from '../data/catalog';
import { storyAvatarById } from '../data/story/opponents';
import { STORY_BOONS } from '../data/story/act1';
import { storyCharacterById } from '../data/story/characters';
import type { StoryBoonId, StoryCharacter, StoryEvent, StoryScene as StoryScriptScene } from '../data/story/types';
import { def, type CardDef } from '../engine/types';
import type { SaveData } from '../meta/SaveManager';
import { resumeDuelLabel, savedStoryDuel, startDuel } from '../ui/startDuel';
import { Services } from '../meta/services';
import {
  abandonRun,
  chooseBoon,
  claimKeep,
  enterEndless,
  enterNextAct,
  enterNode,
  isAct2Dive,
  keepOptions,
  legalNextNodes,
  mapKeyDue,
  markMapKeySeen,
  markSceneSeen,
  nextEndlessLoop,
  nextStoryAct,
  resolveRest,
  resolveShop,
  shopStock,
  startRun,
  takeCardReward,
} from '../meta/story/StoryProgress';
import {
  bossDefeatSceneFor,
  bossIntroSceneFor,
  eliteIntroSceneFor,
  endingSceneFor,
  endlessIntroSceneDue,
  eventChoiceNeeds,
  eventOutcomeLines,
  openingSceneFor,
  moveOnFromStoryEvent,
  resolveStoryEvent,
  storyEventFor,
  storySceneById,
  type EventChoiceNeeds,
  type EventOutcome,
} from '../meta/story/storyEvents';
import { clearedRunUnlocks, endedRunUnlocks, finishClearedRun, lastRival, storyRoster, storyScreen, type StoryRunEnd, type StoryScreen } from '../meta/story/storyFlow';
import { isDuelNode, storyMapNodes, type StoryNode } from '../meta/story/storyMap';
import { runMap, storyActByNumber, type StoryRun, type StoryState } from '../meta/story/storyState';
import { prefersReducedMotion } from '../platform/clientProfile';
import { compactSceneMetrics } from '../platform/compactScenes';
import { IS_DEV } from '../platform/env';
import { bindTapButton, isTouchDevice, setStickyHost } from '../platform/gestures';
import { gateOnArt } from '../ui/artGate';
import { makeCardThumb } from '../ui/CardThumbCache';
import { CardZoomPreview } from '../ui/CardZoomPreview';
import { ModalGuard } from '../ui/Modal';
import { addPortraitArt } from '../ui/portraitArt';
import { applyBackdrop, sceneStage } from '../ui/SceneBackdrop';
import { sceneSubtitle, sceneTitle } from '../ui/sceneTitle';
import {
  ACT2_NOTE,
  abandonNote,
  boonText,
  cardCount,
  colourWords,
  deckEntries,
  ENDLESS_NOTE,
  endlessBestLine,
  GO_ON_NOTE,
  loopTitleCard,
  loopsCleared,
  MAP_KEY_CLOSE,
  MAP_KEY_NOTE,
  MAP_KEY_TITLE,
  mapKeyRows,
  mapStopStanding,
  NODE_KIND_LABEL,
  nodeActionLabel,
  nodeSummary,
  recordLine,
  restFloorNote,
  shopCartState,
  shortName,
  stageLabel,
  storyBackdropArt,
  togglePick,
  unlockLines,
  type StorySelectMode,
} from '../ui/storyPresentation';
import { compactDialog } from '../ui/compactWidgets';
import { endlessClaimantHoldsMandate, endlessClaimantLifeBonus } from '../data/story/endless';
import {
  cardSize,
  storyCaptionBand,
  storyCardGridLayout,
  storyCardRowScale,
  storyChoiceRow,
  storyContentBottom,
  storyContentTop,
  storyFooterRow,
  storyMapKeyLayout,
  storyMapKeyWidths,
  storyMapLayout,
  storyMapPanelLayout,
  storySelectLayout,
  type StoryCardGridLayout,
} from '../ui/storyLayout';
import {
  eventResultPortrait,
  eventSpeaker,
  heroineSpeakerId,
  nextEventStep,
  removeConfirmLabel,
  removeStepCopy,
  MOVE_ON_LABEL,
  storyEndingArt,
  storyEventArtIds,
  storyLineView,
  storySceneArtIds,
  type EventChoiceProgress,
} from '../ui/storyDialogue';
import { currentAccessibility } from '../ui/accessibility';
import { colorInt, theme } from '../ui/theme';
import { Toast } from '../ui/Toast';
import {
  DEPTH,
  drawChoicePanel,
  loadStoryArt,
  releaseStoryArt,
  storyArtWaitLabel,
  StoryDialoguePlayer,
  StoryStage,
  storyTextureKey,
  type DialogueOptions,
} from './StoryDialogue';
import { bakeUiIcon } from '../ui/uiIcons';
import { StoryCompact, type StoryCompactHost } from './StoryCompact';
import { addStopMedallion, bakeBossPortraitMedallion, bakeStopGlow, bossPortraitArtId, reachableNodeIds, stopFace, trailDots, type StopFace } from '../ui/storyMapStops';
import {
  backButton,
  modalShell,
  pager,
  panel,
  registerSceneBackNavigation,
  themedButton,
  type ThemedButton,
} from '../ui/themeWidgets';

export interface StorySceneData {
  /**
   * Dev only: an in-memory story record shown instead of the save's, never
   * persisted (probe and screenshots). `at` opens a scene on that line (an
   * event at or past its last line opens on the choices); `backlog` opens the
   * backlog at once. Neither survives the next screen.
   */
  a11yFixture?: { story: StoryState; at?: number; backlog?: boolean; selectMode?: StorySelectMode; endlessDaily?: boolean };
  /** The card the keep just granted, named on the cleared summary (this visit only). */
  keptCardId?: string;
  /** A run that just ended without a clear, to sum up before character select (this visit only). */
  ended?: StoryRunEnd;
  /** A script scene to play first (this visit only, never saved), then the run's screen or its open duel. */
  storyScene?: { id: string; then: 'screen' | 'duel' };
}

/** A scene about to play, and what follows it. */
interface PendingScene {
  scene: StoryScriptScene;
  then: 'screen' | 'duel';
}

/**
 * Scenes finished or skipped this page session, by run (`<runId>:<sceneId>`):
 * the opening and the boss defeat play once per visit to their screen, and a
 * reload before the run moves on may play them again. Never saved.
 */
const playedThisSession = new Set<string>();
const playedKey = (run: StoryRun, sceneId: string): string => `${run.runId}:${sceneId}`;

/** The card each run kept this page session, by run id: the save says that a card was kept, not which one. */
const keptThisSession = new Map<string, string>();

/**
 * The run whose duel this session last opened. A loss takes a run out of the
 * save, so this is what is left to sum it up from; a reload in between shows
 * character select, with the notice that the duel was forfeited.
 */
let dueling: { story: StoryState; run: StoryRun } | null = null;

/** The duel screen calls this as a story duel opens, whether from the map or resumed. */
export function noteStoryDuel(story: StoryState, run: StoryRun): void {
  dueling = { story, run };
}

/** The run lost in the duel just left, once. */
function lostRun(story: StoryState): StoryRunEnd | null {
  const last = dueling;
  dueling = null;
  return last && last.story === story && !story.activeRun ? { run: last.run, how: 'lost' } : null;
}

/** How long an armed Abandon waits for its second press, as Limited's Retire does. */
const ABANDON_ARM_MS = 4000;
const PRIMARY_MIN_W = 240;
const PRIMARY_TEXT_W = 380;

interface CardPick {
  /** The card ids picked, in pick order (a card may repeat when the deck holds copies). */
  picked: string[];
  limit: number;
}

/** Whether the scene will draw its compact composition (read before the backdrop sets the stage up). */
function sceneStageCompact(scene: Phaser.Scene): boolean {
  return compactSceneMetrics(scene.sys.settings.key) !== null;
}

/**
 * Story Mode's run screens (docs/plan-story-mode.md, wave 2), behind
 * `FEATURES.storyLive`. Every visit reads `save.story` and shows the one
 * screen the run is at (`storyScreen`); every change goes through the meta
 * functions, is flushed, and restarts the scene onto the next screen, so
 * leaving at any point and coming back resumes exactly. Duel nodes hand off
 * to DuelScene with `{ story: { runId, nodeId } }`, which records the result
 * and comes back here.
 */
export class StoryScene extends Phaser.Scene {
  private fixtureSave: SaveData | null = null;
  private keptCardId: string | null = null;
  private ended: StoryRunEnd | null = null;
  private zoom!: CardZoomPreview;
  private guard = new ModalGuard();
  private selectedCharacterId: string | null = null;
  /** Character select's mode: an Act 1 run, or, after an Act 1 clear, Act 2 or endless. */
  private selectMode: StorySelectMode = 'act';
  private endlessDaily = true;
  /** Set by a restart onto the next Story screen, which keeps the story art it still needs. */
  private restarting = false;
  /**
   * The still behind this visit's run screens (`storyBackdropArt`), loaded
   * through the story-art loader, so the lite tier gets the half-size file; if
   * it fails, the Tower's backdrop shows instead.
   */
  private backdropArt = '';
  private fixtureAt: number | null = null;
  private fixtureBacklog = false;
  private back: Phaser.GameObjects.Text | null = null;
  /** The Story backdrop's objects, put away once a scene's own still is up. */
  private backdrop: Phaser.GameObjects.GameObject[] = [];
  /** Root objects drawn before an event's first step; a step clears everything after them. */
  private stepMark: Set<Phaser.GameObjects.GameObject> | null = null;
  private player: { destroy(): void } | null = null;
  /** The compact composition (phone, and desktop's compact pass); null on the 1280x720 layout. */
  private compact: StoryCompact | null = null;

  constructor() {
    super('Story');
  }

  private get save(): SaveData {
    return this.fixtureSave ?? Services.save.data;
  }

  private get story(): StoryState {
    return this.save.story;
  }

  create(data: StorySceneData = {}): void {
    if (!FEATURES.storyLive) {
      this.scene.start('Play');
      return;
    }
    const fixture = IS_DEV ? data.a11yFixture ?? null : null;
    this.fixtureSave = fixture ? { ...structuredClone(Services.save.data), story: structuredClone(fixture.story) } : null;
    const run = this.story.activeRun;
    if (data.keptCardId && run && !fixture) keptThisSession.set(run.runId, data.keptCardId);
    this.keptCardId = data.keptCardId ?? (run ? keptThisSession.get(run.runId) : null) ?? null;
    this.ended = sceneStageCompact(this) ? data.ended ?? (fixture ? null : lostRun(this.story)) : null;
    this.fixtureAt = fixture?.at ?? null;
    this.fixtureBacklog = fixture?.backlog ?? false;
    if (fixture?.selectMode) this.selectMode = fixture.selectMode;
    if (fixture?.endlessDaily !== undefined) this.endlessDaily = fixture.endlessDaily;
    // Phaser keeps a start's data for the next start that passes none.
    this.sys.settings.data = {};
    this.guard = new ModalGuard();
    this.player = null;
    this.compact = null;
    this.back = null;
    this.stepMark = null;
    this.restarting = false;
    // Story art lives only while Story runs: a restart onto another Story
    // screen keeps what that screen still draws, anything else frees it all.
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      if (!this.restarting) releaseStoryArt(this.textures);
    });
    const screen = storyScreen(this.story);
    const pending = this.pendingScene(screen, data.storyScene ?? null);
    const screenArt = pending ? storySceneArtIds(pending.scene) : [...this.eventArt(screen), ...this.mapArt(screen), ...this.endingArt(screen)];
    this.backdropArt = storyBackdropArt(run ?? this.ended?.run ?? null, this.selectMode);
    releaseStoryArt(this.textures, [this.backdropArt, ...screenArt]);
    loadStoryArt(this, [this.backdropArt, ...(pending ? [] : [...this.mapArt(screen), ...this.endingArt(screen)])], () => {
      if (pending) return this.buildScenePlay(screen, pending);
      gateOnArt(this, this.artFor(screen), () => this.build(screen));
    });
  }

  /** The scene this visit plays before its screen: one asked for, the run's opening, or the boss's defeat. */
  private pendingScene(screen: StoryScreen, requested: StorySceneData['storyScene'] | null): PendingScene | null {
    if (requested) {
      const scene = storySceneById(requested.id);
      return scene ? { scene, then: requested.then } : null;
    }
    // The heroine's opening plays at the start of each act, never at an endless loop's start.
    if (screen.kind === 'map' && screen.run.nodeId === null && screen.run.phase === 'act') {
      const scene = openingSceneFor(screen.run.characterId, screen.run.act);
      if (scene && !playedThisSession.has(playedKey(screen.run, scene.id))) return { scene, then: 'screen' };
    }
    // The ship goes down to the Dragon Court as the run enters its first stop there.
    if (screen.kind === 'event' || screen.kind === 'shop' || screen.kind === 'rest') {
      const scene = isAct2Dive(screen.run, screen.node) ? storySceneById('dive2') : undefined;
      if (scene && !playedThisSession.has(playedKey(screen.run, scene.id))) return { scene, then: 'screen' };
    }
    if (screen.kind === 'keep') {
      const scene = bossDefeatSceneFor(screen.run.characterId, screen.run.act);
      if (scene && !playedThisSession.has(playedKey(screen.run, scene.id))) return { scene, then: 'screen' };
    }
    return null;
  }

  /** The story art an event screen draws (none for any other screen). */
  private eventArt(screen: StoryScreen): string[] {
    if (screen.kind !== 'event') return [];
    const event = storyEventFor(screen.run, screen.node);
    const scene = storySceneById(event.id);
    return scene ? storyEventArtIds(event, scene) : [];
  }

  /** The story art the map draws: the boss's dialogue portrait, for her medallion. */
  private mapArt(screen: StoryScreen): string[] {
    if (screen.kind !== 'map' && screen.kind !== 'duel') return [];
    const ids: string[] = [];
    for (const node of storyMapNodes(runMap(screen.run))) {
      const id = node.kind === 'boss' && node.avatarId ? bossPortraitArtId(storyAvatarById(node.avatarId).name) : null;
      if (id) ids.push(id);
    }
    return ids;
  }

  /** How the run on this screen ended, if it did. */
  private endingOf(screen: StoryScreen): { run: StoryRun; kind: Parameters<typeof storyEndingArt>[0] } | null {
    if (this.ended) return { run: this.ended.run, kind: this.ended.how };
    if (screen.kind === 'cleared') return { run: screen.run, kind: 'cleared' };
    if (screen.kind === 'loopCleared') return { run: screen.run, kind: 'loop' };
    return null;
  }

  /** The story art a run's end draws: its painting, the heroine and her rival. */
  private endingArt(screen: StoryScreen): string[] {
    const end = this.endingOf(screen);
    if (!end) return [];
    const art = storyEndingArt(end.kind, storyCharacterById(end.run.characterId), lastRival(end.run), end.run.act);
    return [art.background, art.heroine, art.rival].filter((id) => id !== null);
  }

  /** The card art a screen draws (portraits, thumbs and the run deck for the deck view). */
  private artFor(screen: StoryScreen): string[] {
    const ids = new Set<string>();
    const end = this.endingOf(screen);
    const rival = end && lastRival(end.run);
    if (rival) ids.add(rival.portraitCardId);
    if (this.ended) {
      for (const opened of endedRunUnlocks(this.story, this.ended.run)) ids.add(opened.darlingId);
      return [...ids];
    }
    if (screen.kind === 'select') {
      for (const entry of storyRoster(this.story)) ids.add(entry.character.darlingId);
      return [...ids];
    }
    const run = screen.run;
    const character = storyCharacterById(run.characterId);
    if (character) ids.add(character.darlingId);
    for (const id of run.deck) ids.add(id);
    if (screen.kind === 'reward') for (const id of screen.options) ids.add(id);
    if (screen.kind === 'event') {
      const event = storyEventFor(run, screen.node);
      event.choices.forEach((_, i) => {
        const needs = eventChoiceNeeds(run, screen.node, event, i, CARD_DB);
        if (needs.available) for (const id of needs.pickOptions ?? []) ids.add(id);
      });
    }
    if (screen.kind === 'shop') for (const offer of shopStock(run, screen.node, CARD_DB)) ids.add(offer.cardId);
    if (this.keptCardId) ids.add(this.keptCardId);
    if (screen.kind === 'cleared') for (const opened of clearedRunUnlocks(this.story).characters) ids.add(opened.darlingId);
    return [...ids];
  }

  /** The Story backdrop, input sounds, music, zoom and the way back; the title on run screens, not over a scene. */
  private chrome(title: boolean): void {
    const before = new Set(this.children.list);
    const still = storyTextureKey(this.backdropArt);
    applyBackdrop(this, 'gauntlet', {
      textureKey: this.textures.exists(still) ? still : undefined,
      dim: theme.graphics.dim,
      // The compact screens set text straight on the still, so it sits darker under them.
      dimAlpha: sceneStageCompact(this) ? 0.7 : 0.55,
      fallback: () => {
        this.add.graphics()
          .fillGradientStyle(theme.graphics.panelFill, theme.graphics.panelFill, theme.graphics.dim, theme.graphics.dim, 1)
          .fillRect(0, 0, theme.design.width, theme.design.height);
      },
    });
    this.backdrop = this.children.list.filter((obj) => !before.has(obj));
    this.compact = sceneStage(this).compact ? new StoryCompact(this.compactHost()) : null;
    this.input.on('gameobjectover', (p: Phaser.Input.Pointer) => {
      if (!p.wasTouch) Sfx.play('hover');
    });
    this.input.on('gameobjectup', () => Sfx.play('click'));
    Music.setMood('menu');
    this.zoom = new CardZoomPreview(this, { scale: 1.12, depth: theme.depth.inspect + 5, delayMs: 250 });
    setStickyHost(this, this.zoom);

    registerSceneBackNavigation(this, () => this.leave());
    // The compact screens draw their own top bar, back chevron included.
    if (this.compact) return;
    if (title) sceneTitle(this, 'Story');
    this.back = backButton(this, 'Play', () => this.leave()).setDepth(DEPTH.chrome);
    // Over a scene's still (no Story title) the back label gets a plate, as the scene title does, to read on a bright sky.
    if (!title) {
      const b = this.back.getBounds();
      const padX = theme.space(3);
      const h = theme.control.minHitHeight;
      this.add.graphics().setDepth(DEPTH.chrome - 1)
        .fillStyle(theme.graphics.panelFill, theme.alpha.panel)
        .fillRoundedRect(b.x - padX, b.centerY - h / 2, b.width + 2 * padX, h, theme.radius.panel)
        .lineStyle(theme.control.borderWidth, theme.graphics.panelStroke, theme.alpha.chrome)
        .strokeRoundedRect(b.x - padX, b.centerY - h / 2, b.width + 2 * padX, h, theme.radius.panel);
    }
  }

  /** What the compact screens need from the scene. */
  private compactHost(): StoryCompactHost {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const scene = this;
    return {
      scene,
      get save() { return scene.save; },
      get story() { return scene.story; },
      get fixture() { return scene.fixtureSave !== null; },
      get guard() { return scene.guard; },
      get keptCardId() { return scene.keptCardId; },
      get selectedCharacterId() { return scene.selectedCharacterId; },
      set selectedCharacterId(id: string | null) { scene.selectedCharacterId = id; },
      get selectMode() { return scene.selectMode; },
      set selectMode(mode: StorySelectMode) { scene.selectMode = mode; },
      get endlessDaily() { return scene.endlessDaily; },
      set endlessDaily(daily: boolean) { scene.endlessDaily = daily; },
      commit: (data) => this.commit(data),
      leave: () => this.leave(),
      goTo: (run, node, entered) => this.goTo(run, node, entered),
      setNotice: (line) => {
        this.subtitleLine = line;
      },
      refused: (reason) => this.refused(reason),
      interactiveTargets: () => this.interactiveTargets(),
      bossPortraitKey: (name, face, d, hc) => this.bossPortraitKey(name, face, d, hc),
    };
  }

  private build(screen: StoryScreen): void {
    if (screen.kind === 'event') {
      this.chrome(false);
      return this.buildEvent(screen.run, screen.node);
    }
    this.chrome(true);
    // The toast host, for notices queued on the way here (a refused story
    // duel, achievements from the duel's result). Not on event screens, whose
    // steps clear everything drawn after the still, nor over script scenes:
    // their notices wait for the next screen that mounts one.
    const compact = this.compact;
    if (compact) {
      compact.toasts();
      if (this.ended) return compact.buildRunOver(this.ended);
      switch (screen.kind) {
        case 'select': return compact.buildSelect();
        case 'boon': return compact.buildBoon(screen.run, screen.offers, (onIds) => compact.deckSheet({
          title: 'Travel Light', note: 'Choose two cards to remove from your starter deck', deck: screen.run.deck, limit: 2,
          confirm: (ids) => `Remove ${ids.length} of 2`, onConfirm: onIds,
        }));
        case 'reward': return compact.buildReward(screen.run, screen.options, screen.waiting);
        case 'keep': return compact.buildKeep(screen.run);
        case 'cleared': return compact.buildCleared(screen.run);
        case 'loopCleared': return compact.buildLoopCleared(screen.run, screen.loop);
        case 'shop': return compact.buildShop(screen.run, screen.node);
        case 'rest': return compact.buildRest(screen.run);
        case 'duel':
        case 'map':
          compact.buildMap(screen.run, screen.kind === 'duel' ? screen.node : null);
          return this.loopTitle(screen.run);
      }
    }
    new Toast(this, { modalGuard: this.guard });
    switch (screen.kind) {
      case 'select': return this.buildSelect();
      case 'boon': return this.buildBoon(screen.run, screen.offers);
      case 'reward': return this.buildReward(screen.run, screen.options, screen.waiting);
      case 'keep': return this.buildKeep(screen.run);
      case 'cleared': return this.buildCleared(screen.run);
      case 'loopCleared': return this.buildLoopCleared(screen.run, screen.loop);
      case 'shop': return this.buildShop(screen.run, screen.node);
      case 'rest': return this.buildRest(screen.run, screen.node);
      case 'duel':
      case 'map':
        this.buildMap(screen.run, screen.kind === 'duel' ? screen.node : null);
        return this.loopTitle(screen.run);
    }
  }

  // ------------------------------------------------------------------ plumbing

  private leave(): void {
    this.scene.start('Play');
  }

  /** Save the run (never a fixture) and show the screen it is now at. */
  private commit(data: Omit<StorySceneData, 'a11yFixture'> = {}): void {
    if (!this.fixtureSave) Services.save.flush();
    this.restarting = true;
    this.scene.restart(this.fixtureSave ? { ...data, a11yFixture: { story: this.story } } : data);
  }

  /** Start the run's open duel (a fixture shows the screen instead: probes never start duels). */
  private launchDuel(run: StoryRun, node: StoryNode): void {
    if (this.fixtureSave) return this.commit();
    // Saved at the node boundary first, so the run resumes here if the duel never starts.
    Services.save.flush();
    const story = { runId: run.runId, nodeId: node.id };
    // Staying redraws the map, where the stop just entered now waits as the open duel.
    startDuel(this, { story }, () => this.scene.start('Duel', { story }), () => this.commit());
  }

  /** The back button's hit band, which a scene title centres clear of. */
  private backHit(): { x: number; y: number; width: number; height: number } {
    const b = this.back?.getBounds();
    const w = Math.max(b?.width ?? 0, theme.control.minHitWidth);
    return { x: theme.design.safeLeft, y: theme.design.safeTop, width: w, height: theme.control.minHitHeight };
  }

  /** The run's heroine as a script speaker (she stands on the left). */
  private heroine(run: StoryRun): string | null {
    return heroineSpeakerId(storyCharacterById(run.characterId));
  }

  /** Put the Story backdrop away under a scene's own still. */
  private hideBackdrop(): void {
    for (const obj of this.backdrop) obj.destroy();
    this.backdrop = [];
  }

  /** Mark a scene seen and save it (never a fixture). */
  private sceneSeen(sceneId: string): void {
    markSceneSeen(this.story, sceneId);
    if (!this.fixtureSave) Services.save.flush();
  }

  // ------------------------------------------------------------------ script scenes

  /**
   * Play a script scene over its still, then go on: to the run's screen (a
   * restart, which no longer plays it this session) or into the open duel.
   */
  private buildScenePlay(screen: StoryScreen, pending: PendingScene): void {
    this.chrome(false);
    const run = screen.kind === 'select' ? null : screen.run;
    const stage = new StoryStage(this);
    const wait = storyArtWaitLabel(this);
    loadStoryArt(this, storySceneArtIds(pending.scene), () => {
      wait.destroy();
      if (stage.setBackground(pending.scene.backgroundId)) this.hideBackdrop();
      const done = (): void => {
        this.sceneSeen(pending.scene.id);
        if (run) playedThisSession.add(playedKey(run, pending.scene.id));
        if (pending.then === 'duel' && screen.kind === 'duel') return this.launchDuel(screen.run, screen.node);
        this.commit(this.keptCardId ? { keptCardId: this.keptCardId } : {});
      };
      if (pending.scene.lines.length === 0) return done();
      this.player = this.playLines(stage, pending.scene.title ?? 'Story', run ? this.runLine(run) : 'Story', {
        lines: pending.scene.lines,
        heroineId: run ? this.heroine(run) : null,
        title: pending.scene.title,
        backHit: this.backHit(),
        startAt: this.fixtureAt ?? 0,
        extras: true,
        finalLabel: pending.then === 'duel' ? 'Fight' : 'Continue',
        openBacklog: this.fixtureBacklog,
        onDone: done,
      });
    });
  }

  /** A scene's lines: the compact layout's, or the 1280x720 player's. */
  private playLines(stage: StoryStage, header: string, subtitle: string, opts: DialogueOptions): { destroy(): void } {
    return this.compact ? this.compact.dialogue(stage, { ...opts, header, subtitle }) : new StoryDialoguePlayer(this, stage, opts);
  }

  /** "Guan Yu · Act 1" (or "· Loop 3"): the compact top bar's line under a scene's title. */
  private runLine(run: StoryRun): string {
    const character = storyCharacterById(run.characterId);
    return `${character ? shortName(character) : 'Story'} · ${stageLabel(run)}`;
  }

  /**
   * An endless loop's title card (E7) over its fresh map: the loop and its
   * claimant, and what she starts the duel with once the endless levers apply.
   * Once per loop per page session, and not over the first-visit map key.
   */
  private loopTitle(run: StoryRun): void {
    if (run.phase !== 'endless' || run.nodeId !== null || mapKeyDue(this.story)) return;
    const key = playedKey(run, `loop-${run.endlessLoop}`);
    if (playedThisSession.has(key)) return;
    const boss = storyMapNodes(runMap(run)).find((node) => node.kind === 'boss');
    if (!boss?.avatarId) return;
    const loop = run.endlessLoop;
    const card = loopTitleCard(loop, storyAvatarById(boss.avatarId).name, endlessClaimantHoldsMandate(loop), endlessClaimantLifeBonus(loop));
    // The screen under the card, taken before the card adds its own button.
    const under = this.interactiveTargets();
    compactDialog(this, {
      title: card.title,
      message: card.lines,
      primary: { label: 'Begin', onTap: (close) => close() },
      dismissal: 'esc-only',
      onClose: () => {
        playedThisSession.add(key);
        this.guard.close();
      },
    });
    this.guard.open(under);
  }

  /** "Event · Floor 5". */
  private eventLine(run: StoryRun, node: StoryNode): string {
    const floor = storyNodeFloor(runMap(run), node.id);
    return floor ? `Event · Floor ${floor}` : 'Event';
  }

  /** A refused meta call is shown, never worked around. */
  private refused(reason: string): void {
    this.subtitleLine?.setText(reason).setColor(theme.colors.danger).setVisible(true);
  }

  private subtitleLine: Phaser.GameObjects.Text | null = null;

  /** The line under the title; returns where content may start. */
  private subtitle(copy: string): number {
    this.subtitleLine = sceneSubtitle(this, copy, { fontSize: theme.type.body })
      .setAlign('center')
      .setWordWrapWidth(theme.design.safeWidth, true);
    return storyContentTop(this.subtitleLine.getBounds().bottom);
  }

  private text(x: number, y: number, copy: string, size: number, color: string, opts: { display?: boolean; wrap?: number; bold?: boolean } = {}): Phaser.GameObjects.Text {
    return this.add.text(x, y, copy, {
      fontFamily: opts.display ? theme.fonts.display : theme.fonts.ui,
      fontSize: `${size}px`,
      color,
      ...(opts.bold ? { fontStyle: theme.weight.w700 } : {}),
      ...(opts.wrap ? { wordWrap: { width: opts.wrap, useAdvancedWrap: true } } : {}),
    });
  }

  private button(label: string, variant: 'primary' | 'ghost' | 'danger', onTap: (p: Phaser.Input.Pointer) => void, enabled = true): ThemedButton {
    return themedButton(this, 0, 0, label, { variant, minWidth: PRIMARY_MIN_W, maxTextWidth: PRIMARY_TEXT_W, enabled, onTap });
  }

  /** Place footer buttons in one centred row on the footer line, from their measured widths. */
  private placeFooter(buttons: readonly ThemedButton[]): void {
    const row = storyFooterRow(buttons.map((b) => b.getMeasuredSize().hit.width));
    buttons.forEach((b, i) => b.container.setPosition(row.xs[i], row.y));
  }

  /** Every enabled input target, containers included (for the modal guard). */
  private interactiveTargets(): Phaser.GameObjects.GameObject[] {
    const out: Phaser.GameObjects.GameObject[] = [];
    const walk = (list: readonly Phaser.GameObjects.GameObject[]): void => {
      for (const obj of list) {
        if (obj.input?.enabled) out.push(obj);
        if (obj instanceof Phaser.GameObjects.Container) walk(obj.list);
      }
    };
    walk(this.children.list);
    return out;
  }

  /** A card thumbnail that zooms on hover or long-press and calls `onTap` on a tap. */
  private cardThumb(cx: number, cy: number, card: CardDef, scale: number, onTap?: () => void): Phaser.GameObjects.Image {
    const thumb = makeCardThumb(this, cx, cy, card, scale);
    thumb.setInteractive({ useHandCursor: !!onTap });
    this.zoom.attach(thumb, card);
    bindTapButton(this, thumb, () => onTap?.(), { card });
    return thumb;
  }

  /** The gold frame round a picked item; callers pair it with a word ("Selected", "In cart"), never colour alone. */
  private selectionFrame(): { frame: Phaser.GameObjects.Graphics; show(rect: { x: number; y: number; width: number; height: number } | null): void } {
    const frame = this.add.graphics();
    return {
      frame,
      show: (rect) => {
        frame.clear();
        if (!rect) return;
        frame.lineStyle(theme.outline.state, colorInt(theme.colors.goldHover), 1)
          .strokeRoundedRect(rect.x - 4, rect.y - 4, rect.width + 8, rect.height + 8, theme.radius.control);
      },
    };
  }

  // ------------------------------------------------------------------ character select

  private buildSelect(): void {
    const top = this.subtitle('Choose a heroine and set out after the Fallen Mandate.');
    const roster = storyRoster(this.story);
    if (!this.selectedCharacterId || !roster.some((r) => r.unlocked && r.character.id === this.selectedCharacterId)) {
      this.selectedCharacterId = roster.find((r) => r.unlocked)?.character.id ?? null;
    }
    const textW = 300 - 2 * theme.space(3);
    const gap = theme.space(2);
    const blocks = roster.map((entry) => {
      const name = this.text(0, 0, entry.character.name, theme.type.h2, theme.colors.heading, { display: true, wrap: textW });
      const colours = this.text(0, 0, colourWords(entry.character.colors), theme.type.label, theme.colors.muted, { wrap: textW });
      const lines: Phaser.GameObjects.Text[] = [name, colours];
      if (entry.unlocked) {
        const wins = this.story.wins[entry.character.id] ?? 0;
        const runs = this.story.countedRuns[entry.character.id] ?? 0;
        lines.push(this.text(0, 0, recordLine(wins, runs), theme.type.caption, theme.colors.body, { wrap: textW }));
      } else {
        const copy = unlockLines(entry);
        lines.push(this.text(0, 0, copy.condition, theme.type.caption, theme.colors.body, { wrap: textW }));
        lines.push(this.text(0, 0, copy.progress, theme.type.label, theme.colors.gold, { bold: true, wrap: textW }));
      }
      const height = lines.reduce((sum, t) => sum + t.height, 0) + gap * (lines.length - 1);
      return { entry, lines, height };
    });
    const layout = storySelectLayout(top, Math.max(...blocks.map((b) => b.height)), roster.length);
    const marks: { id: string; box: Phaser.GameObjects.Graphics; name: Phaser.GameObjects.Text; rect: typeof layout.tiles[number] }[] = [];
    const start = this.button('Start Run', 'primary', () => this.startSelected());
    const refresh = (): void => {
      for (const mark of marks) {
        const selected = mark.id === this.selectedCharacterId;
        mark.box.clear()
          .fillStyle(selected ? theme.graphics.rowFillActive : theme.graphics.rowFill, theme.alpha.panel)
          .fillRoundedRect(mark.rect.x, mark.rect.y, mark.rect.width, mark.rect.height, theme.radius.panel)
          .lineStyle(selected ? theme.outline.state : theme.control.borderWidth, selected ? colorInt(theme.colors.goldHover) : theme.graphics.panelStroke, 1)
          .strokeRoundedRect(mark.rect.x, mark.rect.y, mark.rect.width, mark.rect.height, theme.radius.panel);
        mark.name.setColor(selected ? theme.colors.gold : theme.colors.heading);
      }
      const chosen = this.selectedCharacterId ? storyCharacterById(this.selectedCharacterId) : undefined;
      start.setLabel(chosen ? `Start Run as ${shortName(chosen)}` : 'Start Run');
      start.setEnabled(!!chosen);
      this.placeFooter([start]);
    };
    blocks.forEach((block, i) => {
      const tile = layout.tiles[i];
      const box = this.add.graphics();
      const portraitRect = layout.portraits[i];
      const portrait = this.portrait(block.entry.character, portraitRect);
      if (!block.entry.unlocked) {
        portrait?.setAlpha(0.3);
        const lockSize = 40;
        this.add.image(portraitRect.x + portraitRect.width / 2, portraitRect.y + portraitRect.height / 2 - 14, bakeUiIcon(this, 'lock'))
          .setDisplaySize(lockSize, lockSize).setTint(colorInt(theme.colors.body));
        this.text(portraitRect.x + portraitRect.width / 2, portraitRect.y + portraitRect.height / 2 + 22, 'Locked', theme.type.label, theme.colors.body, { bold: true }).setOrigin(0.5);
      }
      let y = layout.texts[i].y;
      for (const line of block.lines) {
        // Measured before the plate existed: lift each line above it.
        this.children.bringToTop(line.setPosition(layout.texts[i].x, y));
        y += line.height + gap;
      }
      marks.push({ id: block.entry.character.id, box, name: block.lines[0], rect: tile });
      if (block.entry.unlocked) {
        const zone = this.add.zone(tile.x + tile.width / 2, tile.y + tile.height / 2, tile.width, tile.height).setInteractive({ useHandCursor: true });
        bindTapButton(this, zone, () => {
          this.selectedCharacterId = block.entry.character.id;
          refresh();
        });
      }
    });
    this.children.bringToTop(start.container);
    refresh();
  }

  /** A heroine's Darling art cover-fitted into `rect` (cropped, faces biased up). */
  private portrait(character: StoryCharacter, rect: { x: number; y: number; width: number; height: number }): Phaser.GameObjects.Image | null {
    const cx = rect.x + rect.width / 2;
    const cy = rect.y + rect.height / 2;
    try {
      return addPortraitArt(this, cx, cy, character.darlingId, (art) => {
        const scale = Math.max(rect.width / art.width, rect.height / art.height);
        art.setScale(scale);
        const cropW = Math.min(art.width, rect.width / scale);
        const cropH = Math.min(art.height, rect.height / scale);
        const cropX = (art.width - cropW) / 2;
        const cropY = Math.max(0, Math.min(art.height - cropH, (art.height - cropH) / 2 - (rect.height * 0.12) / scale));
        art.setCrop(cropX, cropY, cropW, cropH);
        art.setPosition(cx - (cropX + cropW / 2 - art.width / 2) * scale, cy - (cropY + cropH / 2 - art.height / 2) * scale);
      });
    } catch {
      return null;
    }
  }

  private startSelected(): void {
    const id = this.selectedCharacterId;
    if (!id) return;
    // UI may roll the seed; the run derives everything else from it.
    const seed = Math.floor(Math.random() * 2 ** 31);
    const result = startRun(this.story, id, seed, Date.now());
    if (!result.ok) return this.refused(result.reason);
    this.commit();
  }

  // ------------------------------------------------------------------ opening boon

  private buildBoon(run: StoryRun, offers: readonly StoryBoonId[]): void {
    const character = storyCharacterById(run.characterId);
    const top = this.subtitle(`${character ? shortName(character) : 'Your heroine'} sets out. Choose one opening boon for this run.`);
    const boons = offers.map((id) => STORY_BOONS.find((b) => b.id === id)!).filter(Boolean);
    const tileW = 320;
    const inset = theme.space(5);
    const textW = tileW - 2 * inset;
    let selected: StoryBoonId | null = null;
    const blocks = boons.map((boon) => {
      const name = this.text(0, 0, boon.name, theme.type.h2, theme.colors.heading, { display: true, wrap: textW });
      const body = this.text(0, 0, boonText(boon, character, CARD_DB), theme.type.body, theme.colors.body, { wrap: textW });
      return { boon, name, body, height: name.height + theme.space(3) + body.height };
    });
    const tileH = Math.max(160, ...blocks.map((b) => b.height + 2 * inset));
    const rects = storyChoiceRow(blocks.length, tileW, tileH, top);
    const frame = this.selectionFrame();
    const take = this.button('Take Boon', 'primary', () => {
      if (!selected) return;
      if (selected === 'trim-two') {
        this.openDeckPicker(run, {
          title: 'Travel Light',
          note: 'Choose two cards to remove from your starter deck.',
          limit: 2,
          confirm: (ids) => `Remove ${ids.length} of 2`,
          onConfirm: (ids) => {
            if (ids.length !== 2) return;
            const result = chooseBoon(this.story, CARD_DB, 'trim-two', { removeCardIds: [ids[0], ids[1]] });
            if (!result.ok) return this.refused(result.reason);
            this.commit();
          },
        });
        return;
      }
      const result = chooseBoon(this.story, CARD_DB, selected);
      if (!result.ok) return this.refused(result.reason);
      this.commit();
    }, false);
    const plates: Phaser.GameObjects.Graphics[] = [];
    const refresh = (): void => {
      blocks.forEach((block, i) => {
        const on = block.boon.id === selected;
        const r = rects[i];
        plates[i].clear().fillStyle(on ? theme.graphics.rowFillActive : theme.graphics.rowFill, theme.alpha.panel)
          .fillRoundedRect(r.x, r.y, r.width, r.height, theme.radius.panel)
          .lineStyle(theme.control.borderWidth, theme.graphics.panelStroke, 1)
          .strokeRoundedRect(r.x, r.y, r.width, r.height, theme.radius.panel);
        block.name.setColor(on ? theme.colors.gold : theme.colors.heading);
      });
      const i = blocks.findIndex((b) => b.boon.id === selected);
      frame.show(i >= 0 ? rects[i] : null);
      take.setEnabled(selected !== null);
      take.setLabel(selected === 'trim-two' ? 'Choose 2 Cards to Remove' : selected ? 'Take Boon' : 'Choose a Boon');
      this.placeFooter([take]);
    };
    blocks.forEach((block, i) => {
      const r = rects[i];
      plates.push(this.add.graphics());
      this.children.bringToTop(block.name);
      this.children.bringToTop(block.body);
      block.name.setPosition(r.x + inset, r.y + inset);
      block.body.setPosition(r.x + inset, block.name.y + block.name.height + theme.space(3));
      const zone = this.add.zone(r.x + r.width / 2, r.y + r.height / 2, r.width, r.height).setInteractive({ useHandCursor: true });
      bindTapButton(this, zone, () => {
        selected = block.boon.id;
        refresh();
      });
    });
    this.children.bringToTop(frame.frame);
    this.children.bringToTop(take.container);
    refresh();
  }

  // ------------------------------------------------------------------ card reward

  private buildReward(run: StoryRun, options: readonly string[], waiting: number): void {
    const after = waiting > 1 ? ` ${waiting - 1} more after this one.` : '';
    const top = this.subtitle(`Card reward: add one card to your run deck, or skip it.${after}`);
    let selected: string | null = null;
    // Two offers can wait at once, and the restart lands a frame later: a
    // second tap before it would answer the next offer unseen.
    const take = this.button('Choose a Card', 'primary', () => {
      if (!selected || this.restarting) return;
      const result = takeCardReward(this.story, selected);
      if (!result.ok) return this.refused(result.reason);
      this.commit();
    }, false);
    const skip = this.button('Skip', 'ghost', () => {
      if (this.restarting) return;
      const result = takeCardReward(this.story, null);
      if (!result.ok) return this.refused(result.reason);
      this.commit();
    });
    this.cardRow(options, top, (id) => {
      selected = selected === id ? null : id;
      take.setEnabled(selected !== null);
      take.setLabel(selected ? `Take ${def(CARD_DB, selected).name}` : 'Choose a Card');
      this.placeFooter([skip, take]);
      return selected;
    });
    this.deckLine(run, top);
    this.placeFooter([skip, take]);
  }

  /**
   * A centred row of offered cards with a caption band; a tap selects one
   * (`onPick` returns the selection now in force).
   */
  private cardRow(ids: readonly string[], top: number, onPick: (id: string) => string | null, caption?: (id: string, selected: boolean) => string): void {
    const band = storyCaptionBand(1);
    const scale = storyCardRowScale(ids.length, rowTop(top), band, 0.6);
    const size = cardSize(scale);
    const rects = storyChoiceRow(ids.length, size.width, size.height + band, rowTop(top));
    const frame = this.selectionFrame();
    const captions = ids.map((id, i) => this.text(rects[i].x + size.width / 2, rects[i].y + size.height + theme.space(2), caption?.(id, false) ?? '', theme.type.caption, theme.colors.muted).setOrigin(0.5, 0));
    ids.forEach((id, i) => {
      const r = rects[i];
      this.cardThumb(r.x + size.width / 2, r.y + size.height / 2, def(CARD_DB, id), scale, () => {
        const now = onPick(id);
        const at = now ? ids.indexOf(now) : -1;
        frame.show(at >= 0 ? { ...rects[at], height: size.height } : null);
        ids.forEach((other, j) => {
          const on = other === now;
          captions[j].setText(caption?.(other, on) ?? (on ? 'Selected' : '')).setColor(on ? theme.colors.gold : theme.colors.muted);
        });
      });
    });
    this.children.bringToTop(frame.frame);
  }

  /** The run's deck size and gold, one line at the top of the content band, with View Deck. */
  private deckLine(run: StoryRun, top: number): void {
    const line = this.text(theme.design.safeLeft, top + theme.control.minHitHeight / 2, `Run deck ${cardCount(run.deck.length)} · Run gold ${run.gold}`, theme.type.label, theme.colors.muted).setOrigin(0, 0.5);
    const view = themedButton(this, 0, top + theme.control.minHitHeight / 2, 'View Deck', { variant: 'ghost', size: 'sm', minWidth: 120, onTap: () => this.openDeckView(run) });
    const w = view.getMeasuredSize().hit.width;
    view.container.setX(theme.design.safeRight - w / 2);
    line.setWordWrapWidth(theme.design.safeWidth - w - theme.space(4));
  }

  // ------------------------------------------------------------------ act cleared

  private buildKeep(run: StoryRun): void {
    const top = this.subtitle(`${stageLabel(run)} cleared. Keep one card from your run deck: it joins your collection for good.`);
    const pick: CardPick = { picked: [], limit: 1 };
    const keep = this.button('Choose a Card', 'primary', () => {
      const id = pick.picked[0];
      if (!id) return;
      const result = claimKeep(this.save, CARD_DB, id);
      if (!result.ok) return this.refused(result.reason);
      const ending = endingSceneFor(run.characterId, run.act);
      this.commit({ keptCardId: id, ...(ending ? { storyScene: { id: ending.id, then: 'screen' as const } } : {}) });
    }, false);
    const area = { x: theme.design.safeLeft, y: top, width: theme.design.safeWidth, height: storyContentBottom() - top };
    this.cardGrid(area, keepOptions(run).map((id) => ({ id, count: 1 })), pick, () => {
      const id = pick.picked[0];
      keep.setEnabled(!!id);
      keep.setLabel(id ? `Keep ${def(CARD_DB, id).name}` : 'Choose a Card');
      this.placeFooter([keep]);
    });
    this.placeFooter([keep]);
  }

  private buildCleared(run: StoryRun): void {
    const character = storyCharacterById(run.characterId);
    const act = storyActByNumber(run.act);
    const boss = act ? storyAvatarById(act.bossAvatarId) : null;
    const nextAct = nextStoryAct(run);
    const note = nextAct !== null ? ` You can go on to Act ${nextAct}. ${ACT2_NOTE} ${GO_ON_NOTE}` : run.act === 1 ? ` You can go on to Endless. ${ENDLESS_NOTE} ${GO_ON_NOTE}` : '';
    const top = this.subtitle(`${stageLabel(run)} cleared.${note}`);
    const lines = [
      `${character ? shortName(character) : 'Your heroine'} defeated ${boss?.name ?? 'the boss'}.`,
      `Fights ${run.fightsPlayed} · Run deck ${cardCount(run.deck.length)}`,
      ...(this.keptCardId && CARD_DB[this.keptCardId] ? [`Kept for your collection: ${CARD_DB[this.keptCardId].name}`] : ['Your kept card is in your collection.']),
    ];
    const w = 640;
    const texts = lines.map((copy, i) => this.text(0, 0, copy, i === 0 ? theme.type.h2 : theme.type.body, i === 0 ? theme.colors.heading : theme.colors.body, { display: i === 0, wrap: w - 2 * theme.space(6) }).setOrigin(0.5, 0));
    const thumbH = this.keptCardId && CARD_DB[this.keptCardId] ? cardSize(0.4).height + theme.space(4) : 0;
    const gap = theme.space(3);
    const height = texts.reduce((s, t) => s + t.height, 0) + gap * (texts.length - 1) + thumbH + 2 * theme.space(6);
    const y0 = top + Math.max(0, (storyContentBottom() - top - height) / 2);
    panel(this, theme.design.centerX - w / 2, y0, w, height);
    let y = y0 + theme.space(6);
    for (const t of texts) {
      this.children.bringToTop(t.setPosition(theme.design.centerX, y));
      y += t.height + gap;
    }
    if (thumbH) this.cardThumb(theme.design.centerX, y + cardSize(0.4).height / 2, def(CARD_DB, this.keptCardId!), 0.4);
    const finish = this.button('Finish Run', 'ghost', () => {
      const result = finishClearedRun(this.story);
      if (!result.ok) return this.refused(result.reason);
      this.commit();
    });
    const ways = [finish];
    if (run.act === 1) ways.push(this.button('Continue to Endless', nextAct === null ? 'primary' : 'ghost', () => this.goOnIntoEndless()));
    if (nextAct !== null) {
      ways.push(this.button(`Go On to Act ${nextAct}`, 'primary', () => {
        const result = enterNextAct(this.story);
        if (!result.ok) return this.refused(result.reason);
        this.commit();
      }));
    }
    this.placeFooter(ways);
  }

  /** Take the cleared run on into endless (P9), playing the endless intro the first time ever. */
  private goOnIntoEndless(): void {
    const result = enterEndless(this.story);
    if (!result.ok) return this.refused(result.reason);
    const intro = endlessIntroSceneDue(this.story);
    this.commit(intro ? { storyScene: { id: intro.id, then: 'screen' } } : {});
  }

  /** A beaten endless claimant (1280x720 layout): who fell, the record, and go on or end the run. */
  private buildLoopCleared(run: StoryRun, loop: number): void {
    const character = storyCharacterById(run.characterId);
    const boss = storyMapNodes(runMap(run)).find((node) => node.kind === 'boss');
    const claimant = boss?.avatarId ? storyAvatarById(boss.avatarId).name : 'the boss';
    const top = this.subtitle(`Loop ${loop} cleared.`);
    const lines = [
      `${character ? shortName(character) : 'Your heroine'} defeated ${claimant}.`,
      `${loopsCleared(loop)} · Fights ${run.fightsPlayed} · Run deck ${cardCount(run.deck.length)}`,
      endlessBestLine(this.story.endless.bestLoop[run.characterId] ?? 0),
    ];
    const w = 640;
    const texts = lines.map((copy, i) => this.text(0, 0, copy, i === 0 ? theme.type.h2 : theme.type.body, i === 0 ? theme.colors.heading : theme.colors.body, { display: i === 0, wrap: w - 2 * theme.space(6) }).setOrigin(0.5, 0));
    const gap = theme.space(3);
    const height = texts.reduce((sum, t) => sum + t.height, 0) + gap * (texts.length - 1) + 2 * theme.space(6);
    const y0 = top + Math.max(0, (storyContentBottom() - top - height) / 2);
    panel(this, theme.design.centerX - w / 2, y0, w, height);
    let y = y0 + theme.space(6);
    for (const t of texts) {
      this.children.bringToTop(t.setPosition(theme.design.centerX, y));
      y += t.height + gap;
    }
    const end = this.button('End Run', 'ghost', () => {
      const result = abandonRun(this.story);
      if (!result.ok) return this.refused(result.reason);
      this.commit();
    });
    const next = this.button(`Go On to Loop ${loop + 1}`, 'primary', () => {
      const result = nextEndlessLoop(this.story);
      if (!result.ok) return this.refused(result.reason);
      this.commit();
    });
    this.placeFooter([end, next]);
  }

  // ------------------------------------------------------------------ event, shop, rest

  /**
   * An event: its scene's lines, then the two choices over the same still
   * with the event's speaker beside them; a card pick or a removal when the
   * choice asks for one; then what it did, with the reacting speaker's second
   * expression where the script gives one, and Continue back to the map.
   */
  private buildEvent(run: StoryRun, node: StoryNode): void {
    const event = storyEventFor(run, node);
    const scene = storySceneById(event.id) ?? null;
    const stage = new StoryStage(this);
    const wait = storyArtWaitLabel(this);
    loadStoryArt(this, scene ? storyEventArtIds(event, scene) : [], () => {
      wait.destroy();
      if (scene && stage.setBackground(scene.backgroundId)) this.hideBackdrop();
      this.stepMark = new Set(this.children.list);
      const ctx: EventCtx = { run, node, event, scene, stage, heroine: this.heroine(run) };
      const at = this.fixtureAt ?? 0;
      if (!scene || scene.lines.length === 0 || at >= scene.lines.length) return this.eventChoices(ctx);
      this.player = this.playLines(stage, scene.title ?? 'Event', this.eventLine(run, node), {
        lines: scene.lines,
        heroineId: ctx.heroine,
        title: scene.title,
        backHit: this.backHit(),
        startAt: at,
        extras: true,
        openBacklog: this.fixtureBacklog,
        onDone: () => {
          this.sceneSeen(scene.id);
          this.eventChoices(ctx);
        },
      });
    });
  }

  /** Clear the event's current step (everything drawn after its still). */
  private clearStep(): void {
    // A card zoom open over the step goes with it, not left holding a destroyed card.
    this.zoom.cancel();
    this.player?.destroy();
    this.player = null;
    this.subtitleLine = null;
    const mark = this.stepMark;
    if (!mark) return;
    for (const obj of [...this.children.list]) {
      const depth = (obj as unknown as { depth?: number }).depth ?? 0;
      if (!mark.has(obj) && depth >= 0) obj.destroy();
    }
  }

  private eventChoices(ctx: EventCtx, refusal: string | null = null): void {
    this.clearStep();
    ctx.stage.setShade(0);
    const { run, node, event } = ctx;
    const needs = event.choices.map((_, i) => eventChoiceNeeds(run, node, event, i, CARD_DB));
    const stuck = needs.every((n) => !n.available);
    const rows = [
      ...event.choices.map((choice, i) => {
        const n = needs[i];
        return { label: choice.label, reason: n.available ? null : n.reason };
      }),
      // Neither choice can be taken: offer a way on so the run is never stuck here.
      ...(stuck ? [{ label: MOVE_ON_LABEL, reason: null }] : []),
    ];
    const choose = (i: number): void => {
      if (i >= needs.length) {
        const moved = moveOnFromStoryEvent(this.story, CARD_DB);
        return moved.ok ? this.commit() : this.eventChoices(ctx, moved.reason);
      }
      const n = needs[i];
      if (n.available) this.eventStep(ctx, i, n, {});
    };
    const speaker = ctx.scene ? eventSpeaker(ctx.scene, ctx.heroine) : null;
    if (this.compact) {
      const last = ctx.scene?.lines[ctx.scene.lines.length - 1];
      this.subtitleLine = this.compact.choices(ctx.stage, {
        header: ctx.scene?.title ?? 'Event', subtitle: this.eventLine(run, node), run, speaker,
        line: last ? storyLineView(last, ctx.heroine) : null, lines: ctx.scene?.lines ?? [], heroineId: ctx.heroine, rows, onChoose: choose,
      });
    } else {
      const panel = drawChoicePanel(this, ctx.stage, speaker, `Run gold ${run.gold} · Run deck ${cardCount(run.deck.length)}`, rows, choose);
      this.subtitleLine = panel.prompt;
    }
    if (refusal) this.refused(refusal);
  }

  /** Walk a choice's steps (pick, remove), then resolve it. */
  private eventStep(ctx: EventCtx, choiceIndex: number, needs: Extract<EventChoiceNeeds, { available: true }>, progress: EventChoiceProgress): void {
    const step = nextEventStep(choiceIndex, needs, progress);
    if (step.kind === 'pick') {
      return this.eventPick(ctx, step.options, (pickId) => this.eventStep(ctx, choiceIndex, needs, { ...progress, pickId }));
    }
    if (step.kind === 'remove') {
      const copy = removeStepCopy(step.upTo, step.atLeast);
      this.openDeckPicker(ctx.run, {
        title: copy.title,
        note: copy.note,
        limit: step.upTo,
        min: step.atLeast,
        confirm: (ids) => removeConfirmLabel(ids.length, step.upTo, step.atLeast),
        onConfirm: (ids) => this.eventStep(ctx, choiceIndex, needs, { ...progress, removeIds: ids }),
      });
      return;
    }
    const result = resolveStoryEvent(this.story, CARD_DB, choiceIndex, { pickId: step.pickId, removeIds: step.removeIds });
    if (!result.ok) return this.eventChoices(ctx, result.reason);
    if (!this.fixtureSave) Services.save.flush();
    this.eventResult(ctx, choiceIndex, result.outcome);
  }

  /** "Add a card of your choice": the offered cards in a row over the shaded still, with Back to the choices. */
  private eventPick(ctx: EventCtx, options: readonly string[], onTake: (id: string) => void): void {
    this.clearStep();
    ctx.stage.setPortrait(null, null);
    ctx.stage.setShade(0.78);
    if (this.compact) return this.compact.buildEventPick(ctx.run, ctx.scene?.title ?? 'Event', options, () => this.eventChoices(ctx), onTake);
    sceneTitle(this, ctx.scene?.title ?? 'Story');
    const top = this.subtitle('Choose a card to add to your run deck.');
    let selected: string | null = null;
    const take = this.button('Choose a Card', 'primary', () => {
      if (selected) onTake(selected);
    }, false);
    const back = this.button('Back', 'ghost', () => this.eventChoices(ctx));
    this.cardRow(options, top, (id) => {
      selected = selected === id ? null : id;
      take.setEnabled(selected !== null);
      take.setLabel(selected ? `Take ${def(CARD_DB, selected).name}` : 'Choose a Card');
      this.placeFooter([back, take]);
      return selected;
    });
    this.deckLine(ctx.run, top);
    this.placeFooter([back, take]);
  }

  /** What the choice did, as a line under the still, then Continue to the map. */
  private eventResult(ctx: EventCtx, choiceIndex: number, outcome: EventOutcome): void {
    this.clearStep();
    ctx.stage.setShade(0);
    const portrait = ctx.scene ? eventResultPortrait(ctx.event, ctx.scene, choiceIndex, ctx.heroine) : null;
    this.player = this.playLines(ctx.stage, ctx.scene?.title ?? 'Event', this.eventLine(ctx.run, ctx.node), {
      lines: [{ speakerId: null, text: eventOutcomeLines(outcome, CARD_DB).join('\n') }],
      heroineId: ctx.heroine,
      title: null,
      backHit: this.backHit(),
      extras: false,
      portraitFor: () => portrait,
      onDone: () => this.commit(),
    });
  }

  private buildShop(run: StoryRun, node: StoryNode): void {
    const top = this.subtitle('A shop on the road. Buy cards for this run with run gold, then leave. Tap a card to add it to your cart.');
    const stock = shopStock(run, node, CARD_DB);
    let cart: string[] = [];
    const status = this.text(theme.design.centerX, top + theme.control.minHitHeight / 2, '', theme.type.label, theme.colors.gold, { bold: true }).setOrigin(0.5);
    const leave = this.button('Leave Shop', 'primary', () => {
      const result = resolveShop(this.story, CARD_DB, cart);
      if (!result.ok) return this.refused(result.reason);
      this.commit();
    });
    const band = storyCaptionBand(2);
    const scale = storyCardRowScale(stock.length, rowTop(top), band, 0.6);
    const size = cardSize(scale);
    const rects = storyChoiceRow(stock.length, size.width, size.height + band, rowTop(top));
    const frames = stock.map(() => this.selectionFrame());
    const captions = stock.map((_, i) => this.text(rects[i].x + size.width / 2, rects[i].y + size.height + theme.space(2), '', theme.type.caption, theme.colors.body, { wrap: size.width }).setOrigin(0.5, 0).setAlign('center'));
    const thumbs: Phaser.GameObjects.Image[] = [];
    const refresh = (): void => {
      const state = shopCartState(run.gold, stock, cart);
      stock.forEach((offer, i) => {
        const inCart = cart.includes(offer.cardId);
        const can = state.addable.has(offer.cardId);
        frames[i].show(inCart ? { ...rects[i], height: size.height } : null);
        thumbs[i]?.setAlpha(can ? 1 : 0.45);
        captions[i].setText(`${offer.price} gold${inCart ? ' · In cart' : can ? '' : ' · Not enough gold'}`)
          .setColor(inCart ? theme.colors.gold : can ? theme.colors.body : theme.colors.muted);
      });
      status.setText(`Run gold ${run.gold} · Cart ${state.spent} · Left ${state.left}`);
      leave.setLabel(cart.length ? `Buy ${cardCount(cart.length)} and Leave` : 'Leave Shop');
      this.placeFooter([leave]);
    };
    stock.forEach((offer, i) => {
      const r = rects[i];
      thumbs.push(this.cardThumb(r.x + size.width / 2, r.y + size.height / 2, def(CARD_DB, offer.cardId), scale, () => {
        if (cart.includes(offer.cardId)) cart = cart.filter((id) => id !== offer.cardId);
        else if (shopCartState(run.gold, stock, cart).addable.has(offer.cardId)) cart = [...cart, offer.cardId];
        refresh();
      }));
    });
    for (const f of frames) this.children.bringToTop(f.frame);
    refresh();
  }

  private buildRest(run: StoryRun, node: StoryNode): void {
    void node;
    const minDeck = storyActByNumber(run.act)?.economy.minDeckSize ?? 0;
    const canTrim = run.deck.length - 1 >= minDeck;
    const top = this.subtitle(canTrim
      ? 'You rest. You may remove one card from your run deck, or keep it whole.'
      : `You rest. ${restFloorNote(minDeck)}`);
    const pick: CardPick = { picked: [], limit: canTrim ? 1 : 0 };
    const rest = this.button('Rest', 'primary', () => {
      const result = resolveRest(this.story, pick.picked[0] ?? null);
      if (!result.ok) return this.refused(result.reason);
      this.commit();
    });
    const area = { x: theme.design.safeLeft, y: top, width: theme.design.safeWidth, height: storyContentBottom() - top };
    this.cardGrid(area, deckEntries(run.deck), pick, () => {
      const id = pick.picked[0];
      rest.setLabel(id ? `Remove ${def(CARD_DB, id).name} and Rest` : 'Rest');
      this.placeFooter([rest]);
    });
    this.placeFooter([rest]);
  }

  /**
   * A paged grid of run-deck cards inside `area`. With a pick limit above 0 a
   * tap picks (the frame and the caption mark it); otherwise the grid only
   * shows, with hover or long-press zoom. With `parent` (a modal's container)
   * everything it draws goes into that container and closes with it.
   */
  private cardGrid(
    area: { x: number; y: number; width: number; height: number },
    entries: readonly { id: string; count: number }[],
    pick: CardPick,
    onChange: () => void,
    deck: readonly string[] = entries.flatMap((e) => Array<string>(e.count).fill(e.id)),
    parent: Phaser.GameObjects.Container | null = null,
  ): void {
    const layout: StoryCardGridLayout = storyCardGridLayout(area, entries.length);
    const place = <T extends Phaser.GameObjects.GameObject>(obj: T): T => {
      parent?.add(obj);
      return obj;
    };
    let page = 0;
    let drawn: Phaser.GameObjects.GameObject[] = [];
    let pageControl: ReturnType<typeof pager> | null = null;
    const render = (): void => {
      for (const obj of drawn) obj.destroy();
      drawn = [];
      const frames: Phaser.GameObjects.Graphics[] = [];
      const shown = entries.slice(page * layout.pageSize, (page + 1) * layout.pageSize);
      shown.forEach((entry, i) => {
        const rect = layout.cell(i);
        const captionRect = layout.caption(i);
        const picked = pick.picked.filter((id) => id === entry.id).length;
        const copies = entry.count > 1 ? `${entry.count} copies` : '';
        const caption = picked > 1 ? `Selected ×${picked}` : picked === 1 ? 'Selected' : copies;
        const thumb = place(this.cardThumb(rect.x + rect.width / 2, rect.y + rect.height / 2, def(CARD_DB, entry.id), layout.scale,
          pick.limit > 0 ? () => {
            pick.picked = togglePick(pick.picked, entry.id, pick.limit, deck);
            onChange();
            render();
          } : undefined));
        const label = place(this.text(captionRect.x + captionRect.width / 2, captionRect.y, caption, theme.type.caption,
          picked > 0 ? theme.colors.gold : theme.colors.muted).setOrigin(0.5, 0));
        drawn.push(thumb, label);
        if (picked > 0) {
          const f = this.selectionFrame();
          f.show(rect);
          frames.push(f.frame);
        }
      });
      for (const f of frames) {
        place(f);
        drawn.push(f);
      }
      pageControl?.refresh(page, layout.pages);
    };
    if (layout.pages > 1) {
      pageControl = pager(this, theme.design.centerX - 44, layout.pagerY, 0, layout.pages, (next) => {
        page = next;
        render();
      });
      place(pageControl.container);
    }
    render();
  }

  /** The run deck, view only, in a modal. */
  private openDeckView(run: StoryRun): void {
    if (this.compact) return this.compact.viewDeck(run);
    this.openDeckPicker(run, { title: 'Run Deck', note: `${cardCount(run.deck.length)}. Hover or hold a card to read it.`, limit: 0 });
  }

  /** The run deck in a modal; with a limit above 0, pick between `min` (default: the limit) and `limit` cards and confirm. */
  private openDeckPicker(run: StoryRun, opts: { title: string; note: string; limit: number; min?: number; confirm?: (ids: string[]) => string; onConfirm?: (ids: string[]) => void }): void {
    if (this.compact) return this.compact.deckSheet({ ...opts, deck: run.deck });
    const min = Math.min(opts.limit, opts.min ?? opts.limit);
    const ready = (n: number): boolean => n >= min && n <= opts.limit;
    const width = theme.design.safeWidth - theme.space(8);
    const height = theme.design.safeHeight;
    this.guard.open(this.interactiveTargets());
    const shell = modalShell(this, {
      width,
      height,
      titleTrackHeight: Math.max(theme.control.minHitHeight, Math.ceil(theme.type.h1 * 4 / 3)),
      footerTrackHeight: opts.limit > 0 ? theme.control.minHitHeight : undefined,
      dismissal: 'dismissible',
      onClose: () => {
        this.zoom.cancel();
        this.guard.close();
      },
    });
    const c = shell.container;
    c.add(this.text(shell.tracks.titleTrack.x, shell.tracks.titleTrack.y, opts.title, theme.type.h1, theme.colors.heading, { display: true }));
    const content = shell.tracks.contentBounds;
    const note = this.text(content.x, content.y, opts.note, theme.type.label, theme.colors.muted, { wrap: content.width });
    c.add(note);
    const gridArea = { x: content.x, y: content.y + note.height + theme.space(3), width: content.width, height: content.height - note.height - theme.space(3) };
    const pick: CardPick = { picked: [], limit: opts.limit };
    let confirm: ThemedButton | null = null;
    this.cardGrid(gridArea, deckEntries(run.deck), pick, () => {
      if (!confirm || !opts.confirm) return;
      confirm.setEnabled(ready(pick.picked.length));
      confirm.setLabel(opts.confirm(pick.picked));
    }, run.deck, c);
    if (opts.limit > 0 && opts.onConfirm) {
      const footer = shell.tracks.footerTrack;
      confirm = themedButton(this, footer.x + footer.width / 2, footer.y + footer.height / 2, opts.confirm?.([]) ?? 'Confirm', {
        variant: 'primary', minWidth: PRIMARY_MIN_W, enabled: ready(0),
        onTap: () => {
          const ids = [...pick.picked];
          shell.close();
          opts.onConfirm?.(ids);
        },
      });
      c.add(confirm.container);
    }
  }

  // ------------------------------------------------------------------ the map

  private buildMap(run: StoryRun, openDuel: StoryNode | null): void {
    const character = storyCharacterById(run.characterId);
    const map = runMap(run);
    const legal = openDuel ? [] : legalNextNodes(this.story);
    const top = this.subtitle(openDuel
      ? 'Your next duel is waiting.'
      : run.nodeId === null ? 'Choose where to begin. The path runs left to right, to the boss.' : 'Choose your next stop.');
    const geo = storyMapLayout(map.floors, top);
    const path = new Set(run.visitedNodeIds);
    const legalIds = new Set(legal.map((n) => n.id));
    let selected: StoryNode | null = openDuel ?? (legal.length === 1 ? legal[0] : null);

    const nodes = storyMapNodes(map);
    const reachable = reachableNodeIds(nodes, run.nodeId);
    const bossNode = nodes.find((n) => n.kind === 'boss' && n.avatarId);
    const bossName = bossNode?.avatarId ? storyAvatarById(bossNode.avatarId)?.name ?? null : null;
    const highContrast = currentAccessibility().highContrast;
    // The Next glow breathes only at full animations and without the system's reduce-motion ask.
    const pulse = this.save.settings.animations === 'full' && !prefersReducedMotion();
    const gold = colorInt(theme.colors.gold);
    const centre = (id: string): { x: number; y: number; r: number } => {
      const rect = geo.nodes.get(id)!;
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, r: rect.width / 2 };
    };

    // Dotted trails first, under the stops: the road walked in gold, the ways
    // on from here in gold, the road still ahead pale, roads out of reach faint.
    const trails = this.add.graphics();
    for (const node of nodes) {
      const a = centre(node.id);
      for (const nextId of node.nextNodeIds) {
        const b = centre(nextId);
        const walked = path.has(node.id) && path.has(nextId);
        const open = node.id === run.nodeId && legalIds.has(nextId);
        const ahead = reachable.has(nextId) && (reachable.has(node.id) || node.id === run.nodeId);
        const colour = walked || open ? gold : ahead ? colorInt(theme.colors.body) : theme.graphics.panelStroke;
        const alpha = walked || open ? 1 : ahead ? 0.75 : 0.6;
        const dot = walked ? 3.2 : open ? 2.8 : 2.2;
        for (const d of trailDots(a, a.r, b, b.r, walked || open ? 9 : 11, 5)) {
          trails.fillStyle(theme.graphics.dim, 0.75 * alpha).fillCircle(d.x, d.y + 0.6, dot + 1.3);
          trails.fillStyle(colour, alpha).fillCircle(d.x, d.y, dot);
        }
      }
    }

    let hovered: StoryNode | null = null;
    /** A stop off the route tapped to read its name (touch has no hover). */
    let peek: StoryNode | null = null;
    const rings = new Map<string, Phaser.GameObjects.Graphics>();
    const drawRing = (node: StoryNode): void => {
      const c = centre(node.id);
      const g = rings.get(node.id)!.clear();
      if (selected?.id === node.id) g.lineStyle(theme.outline.state + 1, colorInt(theme.colors.goldHover), 1).strokeCircle(c.x, c.y, c.r + 3);
      else if (node.id === run.nodeId) g.lineStyle(theme.outline.state, gold, 1).strokeCircle(c.x, c.y, c.r + 3);
      else if (legalIds.has(node.id)) g.lineStyle(2, gold, 1).strokeCircle(c.x, c.y, c.r + 2);
      if ((hovered?.id === node.id || peek?.id === node.id) && selected?.id !== node.id) {
        g.lineStyle(2, colorInt(theme.colors.heading), 0.9).strokeCircle(c.x, c.y, c.r + (legalIds.has(node.id) || node.id === run.nodeId ? 6 : 3));
      }
    };
    const glowKey = bakeStopGlow(this, 128);
    for (const node of nodes) {
      const r = geo.nodes.get(node.id)!;
      const c = centre(node.id);
      const d = r.width;
      const face = stopFace(node.id, path, reachable);
      const isLegal = legalIds.has(node.id);
      const isCurrent = node.id === run.nodeId;
      if (isLegal || isCurrent) {
        // "You" wears a steady halo; each Next stop a soft one that breathes.
        const halo = this.add.image(c.x, c.y, glowKey).setTint(colorInt(isCurrent ? theme.colors.goldHover : theme.colors.gold));
        halo.setDisplaySize(d * 1.75, d * 1.75).setAlpha(isCurrent ? 0.75 : 0.6);
        if (isLegal && pulse) {
          const s = halo.scaleX;
          this.tweens.add({ targets: halo, alpha: { from: 0.3, to: 0.85 }, scale: { from: s * 0.9, to: s * 1.08 }, duration: 1100, ease: 'Sine.easeInOut', yoyo: true, repeat: -1 });
        }
      }
      const avatar = node.kind === 'boss' && node.avatarId ? storyAvatarById(node.avatarId) : null;
      const portraitKey = this.bossPortraitKey(avatar?.name ?? null, face, d, highContrast);
      const name = avatar ? `${NODE_KIND_LABEL[node.kind]}: ${avatar.name}` : NODE_KIND_LABEL[node.kind];
      addStopMedallion(this, c.x, c.y, node.kind, face, d, highContrast, portraitKey)[0].setName(name);
      rings.set(node.id, this.add.graphics());
      const under = [isLegal ? 'Next' : '', avatar ? avatar.name : ''].filter(Boolean).join(': ');
      if (under) this.text(c.x, r.y + r.height + theme.space(1), under, theme.type.caption, theme.colors.gold).setOrigin(0.5, 0);
      // Words, not only the ring, mark where the run stands and where it can go.
      if (isCurrent) this.text(c.x, r.y - theme.space(1), 'You', theme.type.caption, theme.colors.gold, { bold: true }).setOrigin(0.5, 1);
      // Every stop answers hover (and a tap, on touch) with its name in the panel; only Next stops are chosen.
      const zone = this.add.zone(c.x, c.y, r.width, r.height).setName(name).setInteractive({ useHandCursor: isLegal });
      zone.on('pointerover', (p: Phaser.Input.Pointer) => {
        if (p.wasTouch) return;
        hovered = node;
        drawRing(node);
        refreshPanel();
      });
      zone.on('pointerout', () => {
        if (hovered?.id !== node.id) return;
        hovered = null;
        drawRing(node);
        refreshPanel();
      });
      bindTapButton(this, zone, () => {
        const was = [selected, peek];
        if (isLegal) {
          selected = node;
          peek = null;
        } else {
          peek = peek?.id === node.id ? null : node;
        }
        for (const n of was) if (n) drawRing(n);
        drawRing(node);
        refreshPanel();
      });
      drawRing(node);
    }

    // The run panel.
    const p = geo.panel;
    panel(this, p.x, p.y, p.width, p.height);
    const pl = storyMapPanelLayout(p);
    const thumbScale = 0.25;
    const thumb = cardSize(thumbScale);
    if (character) this.cardThumb(pl.info.x + thumb.width / 2, pl.info.y + thumb.height / 2, def(CARD_DB, character.darlingId), thumbScale);
    const infoX = pl.info.x + thumb.width + theme.space(3);
    const infoW = pl.info.x + pl.info.width - infoX;
    const floorNow = run.nodeId ? storyNodeFloor(map, run.nodeId) ?? 0 : 0;
    const infoLines = [
      this.text(infoX, 0, character ? shortName(character) : '', theme.type.h2, theme.colors.heading, { display: true, wrap: infoW }),
      this.text(infoX, 0, `Run gold ${run.gold}`, theme.type.label, theme.colors.gold, { bold: true, wrap: infoW }),
      this.text(infoX, 0, `Deck ${cardCount(run.deck.length)}`, theme.type.label, theme.colors.body, { wrap: infoW }),
      this.text(infoX, 0, `Fights ${run.fightsPlayed}`, theme.type.label, theme.colors.body, { wrap: infoW }),
      this.text(infoX, 0, floorNow > 0 ? `Floor ${floorNow} of ${map.floors.length}` : `${stageLabel(run)} · ${map.floors.length} floors`, theme.type.label, theme.colors.body, { wrap: infoW }),
    ];
    let iy = pl.info.y;
    for (const t of infoLines) {
      t.setY(iy);
      iy += t.height + theme.space(1);
    }
    const half = { variant: 'ghost' as const, minWidth: pl.halfButtonWidth, maxTextWidth: pl.halfButtonWidth - theme.space(3) };
    themedButton(this, pl.viewDeckX, pl.viewDeckY, 'View Deck', { ...half, onTap: () => this.openDeckView(run) });
    themedButton(this, pl.mapKeyX, pl.viewDeckY, MAP_KEY_TITLE, { ...half, onTap: () => this.openMapKey(bossName) });
    const detailName = this.text(pl.detail.x, pl.detail.y, '', theme.type.label, theme.colors.heading, { bold: true, wrap: pl.detail.width });
    const detailBody = this.text(pl.detail.x, pl.detail.y, '', theme.type.caption, theme.colors.body, { wrap: pl.detail.width });
    const go = themedButton(this, p.x + p.width / 2, pl.primaryY, 'Choose a Stop', {
      variant: 'primary', minWidth: pl.buttonWidth, maxTextWidth: pl.buttonWidth - theme.space(4), enabled: false,
      onTap: () => this.goTo(run, selected, openDuel !== null),
    });
    const note = this.text(pl.note.x, pl.note.y, abandonNote(run, false), theme.type.caption, theme.colors.muted, { wrap: pl.note.width });
    let armed = false;
    let disarm: Phaser.Time.TimerEvent | null = null;
    const abandon = themedButton(this, p.x + p.width / 2, pl.abandonY, 'Abandon Run', {
      variant: 'danger', minWidth: pl.buttonWidth,
      onTap: (pointer) => {
        if (this.save.settings.confirmDestructive && !armed) {
          armed = true;
          abandon.setLabel(`${pointer?.wasTouch ?? isTouchDevice() ? 'Tap' : 'Click'} again to abandon`);
          note.setText(abandonNote(run, true)).setColor(theme.colors.danger);
          disarm?.remove(false);
          disarm = this.time.delayedCall(ABANDON_ARM_MS, () => {
            disarm = null;
            armed = false;
            if (abandon.container.active) abandon.setLabel('Abandon Run');
            if (note.active) note.setText(abandonNote(run, false)).setColor(theme.colors.muted);
          });
          return;
        }
        disarm?.remove(false);
        disarm = null;
        const result = abandonRun(this.story);
        if (!result.ok) return this.refused(result.reason);
        this.commit();
      },
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => disarm?.remove(false));

    const refreshPanel = (): void => {
      const shown = hovered ?? peek ?? selected;
      if (!shown) {
        detailName.setText('No stop chosen');
        detailBody.setText('Tap a stop marked Next to choose it.');
      } else {
        const avatar = shown.avatarId ? storyAvatarById(shown.avatarId) : null;
        detailName.setText(avatar ? `${NODE_KIND_LABEL[shown.kind]}: ${avatar.name}` : NODE_KIND_LABEL[shown.kind]);
        const summary = avatar ? `${avatar.title}. ${nodeSummary(shown.kind)}` : nodeSummary(shown.kind);
        const where = mapStopStanding(shown.id === run.nodeId, legalIds.has(shown.id), stopFace(shown.id, path, reachable));
        detailBody.setText(shown === selected || legalIds.has(shown.id) ? summary : `${where} ${summary}`);
      }
      detailBody.setY(detailName.y + detailName.height + theme.space(1));
      go.setEnabled(!!selected);
      go.setLabel(savedStoryDuel(run, openDuel) ? resumeDuelLabel() : selected ? nodeActionLabel(selected.kind) : 'Choose a Stop');
    };
    refreshPanel();
    // The first map the player ever sees opens the key by itself, once.
    if (mapKeyDue(this.story)) this.openMapKey(bossName, true);
  }

  /** The boss's portrait medallion for an avatar name, or null (no portrait, or the art is not loaded: the crown shows). */
  private bossPortraitKey(avatarName: string | null, face: StopFace, d: number, highContrast: boolean): string | null {
    const portraitId = avatarName ? bossPortraitArtId(avatarName) : null;
    return portraitId ? bakeBossPortraitMedallion(this, storyTextureKey(portraitId), face, d, highContrast) : null;
  }

  /**
   * The map key: every stop kind's medallion (drawn as the map draws it, the
   * boss with this act's portrait), name and one line. `first` marks it seen
   * when it closes, so it never opens by itself again.
   */
  private openMapKey(bossName: string | null, first = false): void {
    const highContrast = currentAccessibility().highContrast;
    const widths = storyMapKeyWidths();
    const rows = mapKeyRows();
    // Measure at the wrap widths first, then place from the layout.
    const note = this.text(0, 0, MAP_KEY_NOTE, theme.type.label, theme.colors.muted, { wrap: widths.note });
    const texts = rows.map((row) => {
      const name = this.text(0, 0, row.name, theme.type.label, theme.colors.heading, { bold: true, wrap: widths.text });
      const body = this.text(0, 0, row.summary, theme.type.caption, theme.colors.body, { wrap: widths.text });
      return { name, body, height: name.height + theme.space(1) + body.height };
    });
    const l = storyMapKeyLayout(note.height, texts.map((t) => t.height));
    this.guard.open(this.interactiveTargets());
    const shell = modalShell(this, {
      width: l.width,
      height: l.height,
      titleTrackHeight: Math.max(theme.control.minHitHeight, Math.ceil(theme.type.h1 * 4 / 3)),
      dismissal: 'dismissible',
      onClose: () => {
        this.guard.close();
        if (first) {
          markMapKeySeen(this.story);
          if (!this.fixtureSave) Services.save.flush();
        }
      },
    });
    const c = shell.container;
    const title = shell.tracks.titleTrack;
    c.add(this.text(title.x, title.y + title.height / 2, MAP_KEY_TITLE, theme.type.h1, theme.colors.heading, { display: true }).setOrigin(0, 0.5));
    c.add(note.setPosition(l.note.x, l.note.y));
    rows.forEach((row, i) => {
      const r = l.rows[i];
      const plate = this.add.graphics()
        .fillStyle(theme.graphics.rowFill, theme.alpha.subtle)
        .fillRoundedRect(r.rect.x, r.rect.y, r.rect.width, r.rect.height, theme.radius.control)
        .lineStyle(1, theme.graphics.panelStroke, theme.alpha.chrome)
        .strokeRoundedRect(r.rect.x, r.rect.y, r.rect.width, r.rect.height, theme.radius.control);
      const portrait = row.kind === 'boss' ? this.bossPortraitKey(bossName, 'live', r.medallion.d, highContrast) : null;
      const stop = addStopMedallion(this, r.medallion.x, r.medallion.y, row.kind, 'live', r.medallion.d, highContrast, portrait);
      const { name, body, height } = texts[i];
      const top = r.rect.y + (r.rect.height - height) / 2;
      name.setPosition(r.textX, top);
      body.setPosition(r.textX, top + name.height + theme.space(1));
      c.add([plate, ...stop, name, body]);
    });
    const footer = shell.tracks.footerTrack;
    const done = themedButton(this, footer.x + footer.width / 2, footer.y + footer.height / 2, MAP_KEY_CLOSE, {
      variant: 'primary', minWidth: PRIMARY_MIN_W, onTap: () => shell.close(),
    });
    c.add(done.container);
  }

  /** Enter the chosen node (a duel launches at once) or re-launch the open duel. */
  private goTo(run: StoryRun, node: StoryNode | null, alreadyEntered: boolean): void {
    if (!node) return;
    if (!alreadyEntered) {
      const result = enterNode(this.story, node.id);
      if (!result.ok) return this.refused(result.reason);
    }
    if (!isDuelNode(node)) return this.commit();
    const intro = node.kind === 'boss' ? bossIntroSceneFor(run.characterId, run.act)
      : node.kind === 'elite' && node.avatarId ? eliteIntroSceneFor(node.avatarId) : undefined;
    // An intro plays once per duel; re-launching the same open duel goes straight in.
    if (intro && !playedThisSession.has(playedKey(run, intro.id))) return this.commit({ storyScene: { id: intro.id, then: 'duel' } });
    this.launchDuel(run, node);
  }
}

/** One event's run, node, script and still, passed between its steps. */
interface EventCtx {
  run: StoryRun;
  node: StoryNode;
  event: StoryEvent;
  scene: StoryScriptScene | null;
  stage: StoryStage;
  heroine: string | null;
}

/** A card row starts under the content band's first line (the deck line, the shop's gold line). */
function rowTop(top: number): number {
  return top + theme.control.minHitHeight + theme.space(3);
}

function storyNodeFloor(map: ReturnType<typeof runMap>, id: string): number | null {
  for (const floor of map.floors) for (const node of floor) if (node.id === id) return node.floor;
  return null;
}
