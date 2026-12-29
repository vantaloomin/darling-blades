import Phaser from 'phaser';
import { formatCount, formatGold, goldPrice } from '../ui/goldFormat';
import { listCells, setFocusTraits } from '../ui/focusTargets';
import { liveArtStore } from '../art/artLoader';
import { PackRequests } from '../art/packRequests';
import { Music } from '../audio/music';
import { Sfx } from '../audio/sfx';
import { CARD_DB } from '../data/catalog';
import { RARITY_NAMES } from '../data/glossary';
import { createRngState } from '../engine/rng';
import { def } from '../engine/types';
import type { AddResult } from '../meta/Collection';
import { spendGold } from '../meta/Economy';
import { packPriceForSku, type BoosterSku } from '../meta/boosterSkus';
import { openPack, openPacks, type PackResult } from '../meta/PackOpener';
import { formatOdds, variantOdds } from '../meta/pullOdds';
import { Services } from '../meta/services';
import type { SaveData } from '../meta/SaveManager';
import { IS_DEV } from '../platform/env';
import { checkpointAchievements } from '../meta/achievementCheckpoint';
import { CARD_BACKS, cardBackTextureKey, resolveDeckCardBackFinish, resolveDeckCardBackId, type CardBackFinish } from '../meta/cosmetics';
import { isPlainVariant, TIER_LABEL, TIER_RANK, type CardVariant } from '../meta/variants';
import { animTimeScale } from '../platform/animPolicy';
import { pressVerb } from '../platform/gestures';
import { currentSceneZoom } from '../platform/renderScale';
import { CARD_H, CARD_W, CardView, type CardFxLevel } from '../ui/CardView';
import { fxPolicy } from '../ui/fx/FXSupport';
import { dragMoved } from '../ui/mulliganRitualPresentation';
import {
  cardDwellMs,
  cardRailX,
  compactRunway,
  DESKTOP_RUNWAY,
  flipPitchJitter,
  gateProgress,
  indexAtGate,
  inertiaStep,
  minimapSegments,
  packRailLayout,
  packSummaryGrid,
  PACK_INSPECT,
  packInspectLayout,
  PACK_BUTTON_Y,
  packRevealLayout,
  railOffsetForIndex,
  runwayOrder,
  RUNWAY_CARD_SCALE,
  RUNWAY_FLIP_SFX_MIN_GAP_MS,
  RUNWAY_GATE_X,
  RUNWAY_RESUME_DELAY_MS,
  RUNWAY_SKIP,
  type RunwayGeometry,
  virtualRange,
} from '../ui/packRunwayPresentation';
import {
  FACE_DOWN_GLOW,
  faceDownTabRect,
  minimapLabelSlots,
  minimapSegmentSpan,
  MINIMAP_CUES,
  NEW_MARKER,
  newMarkerGlyph,
  newMarkerGlyphPoints,
} from '../ui/packCuePresentation';
import { gateOnArt } from '../ui/artGate';
import { applyBackdrop, sceneStage } from '../ui/SceneBackdrop';
import { addLoop, cameraFlash, cameraShake, cameraZoomIn, pulseCueAlpha } from '../ui/motion';
import { COMPACT } from '../ui/compactLayout';
import { COMPACT_DRAG_SLOP, compactButton, compactGoldPill, compactIconButton, type CompactButton } from '../ui/compactWidgets';
import { bindMenuScroll } from '../ui/menuScroll';
import { ellipsizeText } from '../ui/textFit';
import type { Rect } from '../ui/layout';
import {
  PACK_COMPACT,
  packBatchGrid,
  packBatchLayout,
  packColumnWidth,
  packCompactFrame,
  packInspectCompact,
  packSpecialSlots,
  packScale,
  packSpotlightLayout,
  packTearLayout,
  packTileRows,
  specialArea,
  type PackCompactFrame,
} from '../ui/packCompact';
import { PackTile } from '../ui/PackTile';
import { bakeUiIcon } from '../ui/uiIcons';
import { bindInspectHotkeys } from '../ui/inspectHotkeys';
import { colorInt, theme } from '../ui/theme';
import { queueAchievementUnlockToasts } from '../ui/achievementToast';
import { Toast } from '../ui/Toast';
import { backButton, modalShell, panel, registerSceneBackNavigation, themedButton, type ThemedButton } from '../ui/themeWidgets';
import { ARTHURIAN_COURT_PACK_ART, bakePackArt, BRASS_COURT_PACK_ART, BROKEN_SKY_PACK_ART, CELTIC_FAE_PACK_ART, CORE_SET_2_PACK_ART, DARK_TALES_PACK_ART, DROWNED_DEEP_PACK_ART, FIRST_DAWN_PACK_ART, GOTHIC_MONSTERS_PACK_ART, PEARLS_AND_PLUNDER_PACK_ART, SANDS_OF_THE_DUAT_PACK_ART,
  STARBORNE_PACK_ART, YOKAI_NIGHTS_PACK_ART, packSetForSku, packTextureForSku, type ShopSceneData } from './ShopScene';

/**
 * The CTA rail sits on the title-safe footer line (it was at y 674, which put
 * its buttons' lower edge 10 px outside the frame). The reveal grid is laid
 * out by `packRevealLayout`, which keeps every card above the rail's panel.
 */
const BUTTON_Y = PACK_BUTTON_Y;

/**
 * Dev probe only (`src/dev/wave3PackGlossaryFixtures.ts`): an in-memory save,
 * never persisted, and the reveal state to settle in. A single pack: `tear`
 * (waiting for the tap), `facedown` (the specials dealt and waiting, with
 * their glows and tier tabs), `revealed` (every card face up, the CTA rail), `best`
 * (the best card's spotlight) or `inspect` (the best card's inspect dialog). A
 * batch: `runway` (the ride finished), `spotlight` (the last card's stop) or,
 * with animations off in the save, the summary.
 */
export interface PackOpeningA11yFixture {
  save: SaveData;
  state?: 'tear' | 'facedown' | 'revealed' | 'best' | 'inspect' | 'runway' | 'spotlight';
}

/** Pack Opening entry data: a single pack or a batch, plus where the Shop strip stood. */
export type PackOpeningData = (
  | (PackResult & { sku?: BoosterSku; shopBoosterIndex?: number })
  | { batch: PackResult[]; sku?: BoosterSku; shopBoosterIndex?: number }
) & { a11yFixture?: PackOpeningA11yFixture };

/** Face-down hint pulse + tier-tag colors for the specials row (sr/ssr/ur). */
const HINT = {
  sr: { glow: FACE_DOWN_GLOW.sr, pulse: 520, label: theme.rarity.sr },
  ssr: { glow: FACE_DOWN_GLOW.ssr, pulse: 420, label: theme.rarity.ssr },
  ur: { glow: FACE_DOWN_GLOW.ur, pulse: 320, label: theme.rarity.ur },
} as const;

/**
 * Reveal-escalation intensities, keyed by the tier of the BEST card in the
 * pack: sr keeps the classic gold slow-mo spotlight, ssr goes violet and
 * bigger, ur goes crimson/prismatic and biggest. Glows/tints/timing only —
 * each card additionally renders its rolled frame/holo variant on flip.
 */
const ESCALATION: Record<
  'sr' | 'ssr' | 'ur',
  { flash: [number, number, number]; particles: number; zoom: number; dimAlpha: number; tint: number }
> = {
  sr: { flash: [255, 240, 200], particles: 60, zoom: 1.13, dimAlpha: 0.7, tint: 16777215 },
  ssr: { flash: [225, 175, 255], particles: 85, zoom: 1.16, dimAlpha: 0.75, tint: 14262527 },
  ur: { flash: [255, 145, 145], particles: 115, zoom: 1.2, dimAlpha: 0.8, tint: 16743018 },
};

let contextMenuDisabled = false;

/** How far past its tile a grid pill may reach ("★ New variant" is wider than a tile), at k = 1. */
const PACK_BADGE_SPILL = 10;

/** A face-down special in the compact column (S-Pack-Reveal): its tile, slot and the tab and glow it waits with. */
interface CompactSpecial {
  tile: PackTile;
  card: AddResult;
  cell: Rect;
  done: boolean;
  tab?: Phaser.GameObjects.GameObject[];
  /** The glow's pulse (the tile's postFX glow, or a ring on lite renderers). */
  hint?: Phaser.GameObjects.GameObject;
  zone?: Phaser.GameObjects.Zone;
}

/** The compact reveal's state: its frame, the specials column and the foot's buttons. */
interface CompactPackUi {
  frame: PackCompactFrame;
  badgeH: number;
  tabH: number;
  specials: CompactSpecial[];
  foot: CompactButton[];
  /** Menu and Open another are up. */
  done: boolean;
}

interface SpecialEntry {
  view: CardView;
  card: AddResult;
  done: boolean;
  /** the card's dealt-in slot (x, y, scale), restored after the best-card
   * spotlight so it returns to its row position instead of staying centered
   * (would overlap). */
  homeX: number;
  homeY: number;
  homeScale: number;
  /** lite-tier rarity hint (ring-sprite pulse) — destroyed on reveal */
  hint?: Phaser.GameObjects.Image;
  /** the face-down tier tab (plate + abbreviation) — destroyed on reveal */
  tab?: Phaser.GameObjects.GameObject[];
}

/**
 * The reveal: tear → the pack's c/r cards cascade-flip into a grid → the
 * sr/ssr/ur cards wait face-down with tier-hint glows → tap-to-flip, with a
 * slow-mo spotlight escalation for the best card in the pack (intensity and
 * color scale with its tier). Groups are data-driven off PackResult (already
 * sorted worst→best), so any tier mix — 0 specials through 15 — plays out.
 * Skip resolves everything fast.
 */
/** The face-down tier ring's lit end; its pulse runs from 0.25 to this, and it rests here when Animations is Off. */
const TIER_RING_LIT = 0.85;

export class PackOpeningScene extends Phaser.Scene {
  private result!: PackResult;
  private packArt: PackRequests | null = null;
  private readonly packForCard = new Map<AddResult, number>();
  /** Revealed, inspectable pulls in reveal order - the arrow-key ring. */
  private inspectables: { card: AddResult; view: Phaser.GameObjects.Container }[] = [];
  private inspectShell: import('../ui/themeWidgets').ModalShell | null = null;
  private unbindInspectKeys: (() => void) | null = null;
  private sku: BoosterSku = 'base';
  /** The Shop strip index this open came from; handed back on every return. */
  private shopBoosterIndex: number | undefined = undefined;
  private revealed = 0;
  private specials: SpecialEntry[] = [];
  private buttons: ThemedButton[] = [];
  private skipBtn: { container: Phaser.GameObjects.Container } | null = null;
  /** Where the batch's ride sits: the desktop's design, or the compact one built from the content box. */
  private rg: RunwayGeometry = DESKTOP_RUNWAY;
  private toasts: Toast | null = null;
  /** Account cosmetic snapshotted once in create(), never read in reveal loops. */
  private cardBackLook: { backTextureKey: string; backFinish: CardBackFinish | null } = { backTextureKey: 'cardback', backFinish: null };
  private packRevealComplete = false;
  /** Pack Runway (batch opens): one masked rail through a fixed reveal gate. */
  private runway: {
    batch: PackResult[];
    cards: AddResult[];
    root: Phaser.GameObjects.Container;
    offset: number;
    minOffset: number;
    maxOffset: number;
    velocity: number;
    revealedMax: number;
    mode: 'auto' | 'scrub' | 'inertia' | 'idle' | 'stopped' | 'done';
    views: Map<number, CardView>;
    lastFlipSfxAt: number;
    idleSince: number | null;
    resumeChip: { container: Phaser.GameObjects.Container } | null;
    needle: Phaser.GameObjects.Rectangle;
    tint: Phaser.GameObjects.Rectangle;
    tintColor: string;
    minimap: { x: number; w: number };
    autoTween: Phaser.Tweens.Tween | null;
    drag: { startX: number; startOffset: number; lastX: number; lastAt: number; velocity: number; moved: boolean } | null;
    spotlight: { dim: Phaser.GameObjects.Rectangle; hint: Phaser.GameObjects.Text; finale: boolean } | null;
    finaleStarted: boolean;
    finishScheduled: boolean;
  } | null = null;
  /** guards the best-card spotlight settle so tap-to-skip and the wobble's own
   * onComplete can't both run the restore (one-shot per pack). */
  private bestSettled = false;
  private fixture: PackOpeningA11yFixture | null = null;
  /** Set when the scene draws the compact (phone) reveal. */
  private compactUi: CompactPackUi | null = null;
  private fixtureSave: SaveData | null = null;
  /**
   * Set once a re-buy has spent the gold. The restart it starts lands on the
   * next frame, so a second tap in between would buy again.
   */
  private buying = false;

  constructor() {
    super('PackOpening');
  }

  /** The reveal draws exactly the rolled cards, single pack or batch. */
  create(data: PackOpeningData): void {
    // Phaser reuses this Scene instance. Clear the previous run before an
    // asynchronous gate can yield to update(), whose runway was destroyed
    // at shutdown but whose old inertia/idle state otherwise survives.
    this.closePackInspect();
    this.runway = null;
    this.fixture = IS_DEV ? data.a11yFixture ?? null : null;
    this.buying = false;
    this.fixtureSave = this.fixture ? structuredClone(this.fixture.save) : null;
    if (this.fixture) this.data.set('a11yReady', false);
    this.sku = data.sku ?? 'base';
    this.shopBoosterIndex = data.shopBoosterIndex;
    this.revealed = 0;
    this.specials = [];
    this.buttons = [];
    this.inspectables = [];
    this.skipBtn = null;
    this.toasts = null;
    this.bestSettled = false;
    this.packRevealComplete = false;
    this.compactUi = null;
    this.rg = DESKTOP_RUNWAY;
    const packs = 'batch' in data ? data.batch : [data];
    this.packArt?.release();
    this.packArt = null;
    this.packForCard.clear();
    const ids = packs.map((pack, index) => pack.cards.map((card) => {
      this.packForCard.set(card, index);
      return card.cardId;
    }));
    const store = liveArtStore();
    if (store === null) {
      gateOnArt(this, ids.flat(), () => this.build(data));
      return;
    }
    const art = new PackRequests(store, ids);
    this.packArt = art;
    const release = (): void => {
      art.release();
      if (this.packArt === art) this.packArt = null;
      this.events.off(Phaser.Scenes.Events.SHUTDOWN, release);
      this.events.off(Phaser.Scenes.Events.DESTROY, release);
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, release);
    this.events.once(Phaser.Scenes.Events.DESTROY, release);
    gateOnArt(this, ids[0] ?? [], () => this.build(data));
  }

  /** The player's save, or the probe fixture's in-memory copy. */
  private get saveData(): SaveData {
    return this.fixtureSave ?? Services.save.data;
  }

  /** The probe measures once a fixture's reveal state has settled. */
  private markFixtureReady(): void {
    if (this.fixture) this.data.set('a11yReady', true);
  }

  /** Poll (fixtures only) until `ready()` holds, then act. */
  private whenFixture(ready: () => boolean, action: () => void): void {
    if (ready()) {
      action();
      return;
    }
    this.time.delayedCall(50, () => {
      if (this.sys.isActive()) this.whenFixture(ready, action);
    });
  }

  private build(data: PackOpeningData): void {
    this.cardBackLook = this.resolveCardBackLook();
    bakePackArt(this);
    if (this.sku === 'ragnarok') {
      bakePackArt(this, {
        key: 'packart-ragnarok',
        sceneArtKey: 'scene-pack-art-ragnarok',
      });
    } else if (this.sku === 'celtic-fae') {
      bakePackArt(this, CELTIC_FAE_PACK_ART);
    } else if (this.sku === 'arthurian-court') {
      bakePackArt(this, ARTHURIAN_COURT_PACK_ART);
    } else if (this.sku === 'gothic-monsters') {
      bakePackArt(this, GOTHIC_MONSTERS_PACK_ART);
    } else if (this.sku === 'dark-tales') {
      bakePackArt(this, DARK_TALES_PACK_ART);
    } else if (this.sku === 'yokai-nights') {
      bakePackArt(this, YOKAI_NIGHTS_PACK_ART);
    } else if (this.sku === 'sands-of-the-duat') {
      bakePackArt(this, SANDS_OF_THE_DUAT_PACK_ART);
    } else if (this.sku === 'starborne') {
      bakePackArt(this, STARBORNE_PACK_ART);
    } else if (this.sku === 'drowned-deep') {
      bakePackArt(this, DROWNED_DEEP_PACK_ART);
    } else if (this.sku === 'first-dawn') {
      bakePackArt(this, FIRST_DAWN_PACK_ART);
    } else if (this.sku === 'core-set-2') {
      bakePackArt(this, CORE_SET_2_PACK_ART);
    } else if (this.sku === 'pearls-and-plunder') {
      bakePackArt(this, PEARLS_AND_PLUNDER_PACK_ART);
    } else if (this.sku === 'brass-court') {
      bakePackArt(this, BRASS_COURT_PACK_ART);
    } else if (this.sku === 'broken-sky') {
      bakePackArt(this, BROKEN_SKY_PACK_ART);
    }
    this.input.on('gameobjectup', () => Sfx.play('click'));
    if (!contextMenuDisabled) {
      this.input.mouse?.disableContextMenu();
      contextMenuDisabled = true;
    }
    Music.setMood('shop'); // continuous with the shop — no-op when arriving from it

    // Design-space constants, NOT this.scale (= game size = 1280k×720k under
    // render scale; the camera shows the 1280×720 design window — see
    // src/platform/renderScale.ts). Identical at k=1.
    const width = 1280;
    const height = 720;
    // Backdrop first (docs/scene-art.md §3); the gradient is the fallback. The
    // rare-reveal spotlight (a full-frame 0.7-black rect at depth 40) still
    // dims this whole layer unchanged.
    applyBackdrop(this, 'packopening', {
      dim: theme.graphics.dim,
      dimAlpha: 0.5,
      fallback: () => {
        const bg = this.add.graphics();
        bg.fillGradientStyle(theme.graphics.panelFill, theme.graphics.panelFill, theme.graphics.dim, theme.graphics.dim, 1);
        bg.fillRect(0, 0, width, height);
      },
    });
    // After the backdrop, which sets the stage its rail hangs from.
    this.toasts = new Toast(this, { held: true, isBlocked: () => this.inspectShell !== null });
    if (sceneStage(this).compact) {
      registerSceneBackNavigation(this, () => this.returnToShop());
      if ('batch' in data) {
        // A batch rides the runway, then lands on its summary (S-Pack-Batch).
        this.compactUi = this.compactFrameUi(packCompactFrame(sceneStage(this).content, COMPACT.primaryH));
        if (this.saveData.settings.animations === 'off') {
          this.showBatchSummary(data.batch);
          this.finishAchievementCheckpoint();
        } else this.showPackRunway(data.batch);
      } else this.buildCompact(data);
      return;
    }
    const back = backButton(this, 'Shop', () => this.returnToShop());
    // Keep the persistent escape hatch above the reveal spotlight's dim layer.
    back.setDepth(theme.depth.reveal);
    registerSceneBackNavigation(this, () => this.returnToShop());

    // A multi-pack buy rides the Pack Runway: every pull on one rail through
    // the reveal gate. Animations off keeps the at-a-glance summary.
    if ('batch' in data) {
      if (this.saveData.settings.animations === 'off') {
        this.showBatchSummary(data.batch);
        this.finishAchievementCheckpoint();
      } else {
        this.showPackRunway(data.batch);
      }
      return;
    }
    this.result = data;

    // Beat 1: the pack floats, waiting for the tear.
    const pack = this.add
      .image(width / 2, height / 2 - 20, packTextureForSku(this.sku))
      .setDisplaySize(238, 340)
      .setInteractive({ useHandCursor: true });
    addLoop(this, {
      targets: pack,
      y: pack.y - 12,
      duration: 1500,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    if (fxPolicy(this).shine && pack.preFX) pack.preFX.addShine(0.6, 0.4, 4);
    const prompt = this.add
      .text(width / 2, height / 2 + 210, 'Tap to tear it open', {
        fontFamily: theme.fonts.display,
        fontSize: `${theme.type.h2}px`,
        color: theme.colors.body,
      })
      .setOrigin(0.5);
    addLoop(this, { targets: prompt, alpha: 0.4, duration: 800, yoyo: true, repeat: -1 });

    pack.once('pointerup', () => {
      prompt.destroy();
      this.tear(pack);
    });
    this.settleSingleFixture(pack, prompt);
  }

  /** Fixtures only: skip the tear and settle the single-pack state asked for. */
  private settleSingleFixture(pack: Phaser.GameObjects.Image, prompt: Phaser.GameObjects.Text): void {
    const state = this.fixture?.state ?? 'tear';
    if (!this.fixture || state === 'tear') {
      this.markFixtureReady();
      return;
    }
    this.tweens.killTweensOf([pack, prompt]);
    pack.destroy();
    prompt.destroy();
    this.dealCards();
    const specials = this.compactUi?.specials ?? this.specials;
    const grid = this.result.cards.length - specials.length;
    if (state === 'facedown') {
      // The specials wait face down, each with its glow and tier tab.
      this.whenFixture(() => this.inspectables.length >= grid && specials.every((s) => s.tab), () => this.markFixtureReady());
      return;
    }
    this.whenFixture(() => this.inspectables.length >= grid, () => {
      if (state === 'best' && specials.length > 0) {
        if (this.compactUi) this.revealCompactSpecial(this.compactUi.specials[specials.length - 1], true);
        else this.revealSpecial(this.specials[this.specials.length - 1], true);
        return;
      }
      this.skipAll();
      this.whenFixture(() => this.inspectables.length >= this.result.cards.length, () => {
        if (state === 'inspect') this.showPackInspect(this.result.cards[this.result.cards.length - 1]);
        this.markFixtureReady();
      });
    });
  }

  /**
   * Packs open with the ACTIVE deck's back (v33). Style stopped being an
   * account setting when it moved onto the deck, and the Profile picker went
   * with it; the account-level field this once read was removed in save v35,
   * so the active deck is the only source there is.
   */
  private resolveCardBackLook(): { backTextureKey: string; backFinish: CardBackFinish | null } {
    const save = this.saveData;
    const active = save.decks.find((deck) => deck.id === save.activeDeckId) ?? null;
    const id = resolveDeckCardBackId(active);
    const entry = id ? CARD_BACKS.find((candidate) => candidate.id === id) : undefined;
    const key = entry ? cardBackTextureKey(entry.id) : 'cardback';
    return { backTextureKey: this.textures.exists(key) ? key : 'cardback', backFinish: resolveDeckCardBackFinish(active) };
  }

  /**
   * Every way back to the Shop (back link, Esc, the Shop CTA) lands on the
   * Card Packs strip where the player bought from, rather than resetting it.
   */
  private returnToShop(): void {
    const data: ShopSceneData = { tab: 'boosters', boosterIndex: this.shopBoosterIndex };
    this.scene.start('Shop', data);
  }

  /** F10 batch reveal: an at-a-glance summary of a multi-pack open. */
  private showBatchSummary(batch: PackResult[]): void {
    if (this.packArt === null) this.drawBatchSummary(batch);
    else {
      const notable = batch.flatMap((pack) => pack.cards)
        .filter((card) => card.tier !== 'c' && card.tier !== 'r')
        .sort((a, b) => TIER_RANK[b.tier] - TIER_RANK[a.tier]).slice(0, 16);
      this.packArt.reveal(notable.map((card) => this.packForCard.get(card)!), () => this.drawBatchSummary(batch));
    }
  }

  private drawBatchSummary(batch: PackResult[]): void {
    if (this.compactUi) {
      this.drawCompactBatch(batch);
      return;
    }
    const width = 1280;
    const all = batch.flatMap((p) => p.cards);
    const specials = all.filter((c) => c.tier !== 'c' && c.tier !== 'r');
    const newCards = all.filter((c) => c.isNew).length;
    const dupeGold = all.reduce((sum, c) => sum + c.dupeGold, 0);

    const title = this.add
      .text(width / 2, 70, `Opened ${batch.length} packs`, {
        fontFamily: theme.fonts.display,
        fontSize: `${theme.type.display}px`,
        color: theme.colors.heading,
      })
      .setOrigin(0.5);
    const stats = this.add
      .text(
        width / 2,
        116,
        `${all.length} cards · ${newCards} new · ${specials.length} Super Rare+` +
          (dupeGold > 0 ? ` · +${formatGold(dupeGold)} from duplicates` : ''),
        { fontFamily: theme.fonts.ui, fontSize: `${theme.type.body}px`, color: theme.colors.body },
      )
      .setOrigin(0.5);
    this.stackHeading(title, stats);

    // Best pulls: the specials, best-first, up to two rows of eight.
    const notable = [...specials].sort((a, b) => TIER_RANK[b.tier] - TIER_RANK[a.tier]).slice(0, 16);
    if (notable.length === 0) {
      this.add
        .text(width / 2, 360, 'No Super Rare or better this time: every pull is a Common or a Rare.', {
          fontFamily: theme.fonts.ui,
          fontSize: `${theme.type.label}px`,
          color: theme.colors.muted,
        })
        .setOrigin(0.5);
    } else {
      const grid = packSummaryGrid(notable.length, stats.y + stats.height / 2);
      const policy = fxPolicy(this);
      let animatedHoloCount = 0;
      const maxAnimatedHoloCards = 8;
      notable.forEach((c, i) => {
        const { x, y } = grid.cells[i];
        const variant: CardVariant = { frame: c.frame, holo: c.holo, fullArt: c.fullArt };
        const animateHolo =
          variant.holo !== 'none' && policy.particleScale >= 1 && animatedHoloCount < maxAnimatedHoloCards;
        if (animateHolo) animatedHoloCount++;
        const view = new CardView(this, x, y).setScale(grid.scale).setCard(def(CARD_DB, c.cardId), {
          // A batch can contain many special pulls. Keep the first eight holo
          // treatments animated on the full tier; reduced/off policy gets a
          // static summary so the reveal never exceeds the FX budget.
          fx: animateHolo ? 'full' : variant.holo !== 'none' ? 'static' : 'none',
          variant: isPlainVariant(variant) ? undefined : variant,
          fullArt: variant.fullArt,
        });
        this.enablePackInspect(view, c);
      });
    }

    this.buildBatchButtons(batch.length);
    this.markFixtureReady();
  }

  /**
   * A centred heading and the line under it, at their release centres unless
   * that would put the heading over the title-safe frame's top edge or the
   * line into the heading; then each moves down just enough.
   */
  private stackHeading(heading: Phaser.GameObjects.Text, line: Phaser.GameObjects.Text): void {
    heading.setY(Math.max(heading.y, theme.design.safeTop + heading.height / 2));
    line.setY(Math.max(line.y, heading.y + heading.height / 2 + theme.space(1) + line.height / 2));
  }

  /**
   * A spotlight's footer hint. The camera zooms about the canvas centre while
   * a card is spotlit, so a hint placed on the footer line drew below the
   * screen; place it where the zoom lands it on that line.
   */
  private spotlightHintY(zoom: number): number {
    return theme.design.centerY + (theme.design.footerCenterY - theme.design.centerY) / zoom;
  }

  /**
   * Batch-summary CTA rail (mirrors the single-pack rail): re-buy at the
   * same quantity when affordable, else step down to the largest affordable
   * bulk size (10 -> 5 -> 1), plus Shop / Menu.
   */
  private buildBatchButtons(openedQty: number): void {
    const rebuy = this.batchRebuy(openedQty);
    // Short of even one pack: the re-buy shows disabled with its price, as
    // the Shop's Buy buttons do, instead of looking live and doing nothing.
    this.buildCtaRail(`${rebuy.label} · ${goldPrice(rebuy.price)}`, rebuy.enabled, rebuy.onOpen);
  }

  /** The batch re-buy: the same quantity when affordable, else the largest affordable bulk size (10, 5, 1). */
  private batchRebuy(openedQty: number): { label: string; price: number; enabled: boolean; onOpen: () => void } {
    const price = packPriceForSku(this.sku);
    const gold = this.saveData.gold;
    const steps = [10, 5, 1].filter((n) => n <= openedQty);
    const qty = steps.find((n) => gold >= n * price) ?? 1;
    // The compact layout writes its labels in sentence case, as the mocks do.
    const compact = this.compactUi !== null;
    const label = qty === 1 ? (compact ? 'Open another' : 'Open Another') : compact ? `Open ×${qty} more` : `Open ×${qty} More`;
    return { label, price: qty * price, enabled: gold >= qty * price, onOpen: () => {
      if (this.fixture) return;
      const save = Services.save.data;
      if (this.buying || !spendGold(save, qty * price)) return;
      this.buying = true;
      Sfx.play('coin');
      const set = packSetForSku(this.sku);
      const rng = createRngState(Date.now() & 0x7fffffff);
      if (qty === 1) {
        const result = openPack(save, CARD_DB, rng, set);
        Services.save.flush();
        this.scene.restart({ ...result, sku: this.sku, shopBoosterIndex: this.shopBoosterIndex });
      } else {
        const packs = openPacks(save, CARD_DB, rng, qty, set);
        Services.save.flush();
        this.scene.restart({ batch: packs, sku: this.sku, shopBoosterIndex: this.shopBoosterIndex });
      }
    } };
  }

  /**
   * The CTA rail: Open Another is the one primary action, Shop and Menu are
   * ghost navigation. Measured, centred as one group, on a panel that hugs it.
   */
  private buildCtaRail(openLabel: string, canOpen: boolean, onOpen: () => void): void {
    const specs: { label: string; primary: boolean; enabled: boolean; onTap: () => void }[] = [
      { label: openLabel, primary: true, enabled: canOpen, onTap: onOpen },
      { label: 'Shop', primary: false, enabled: true, onTap: () => this.returnToShop() },
      { label: 'Menu', primary: false, enabled: true, onTap: () => this.scene.start('MainMenu') },
    ];
    const buttons = specs.map((spec) => themedButton(this, 0, BUTTON_Y, spec.label, {
      variant: spec.primary ? 'primary' : 'ghost',
      minWidth: 130,
      enabled: spec.enabled,
      onTap: spec.onTap,
    }));
    const rail = packRailLayout(buttons.map((b) => b.getMeasuredBounds().hit.width));
    panel(this, rail.panel.x, rail.panel.y, rail.panel.width, rail.panel.height, { alpha: 0.76 }).setDepth(66);
    buttons.forEach((btn, i) => {
      btn.container.setX(rail.xs[i]).setDepth(70);
      this.buttons.push(btn);
    });
  }

  /**
   * Pack Runway: the batch's every pull on ONE rail in ascending rarity,
   * moving right-to-left through the fixed reveal gate. Auto-advance runs a
   * per-tier cadence (commons accelerando, ritardando into the specials, UR
   * full stop + spotlight); dragging scrubs with capped inertia and a Resume
   * Reveal chip after idle; a card flips exactly when it crosses the gate.
   */
  private showPackRunway(batch: PackResult[]): void {
    const stage = sceneStage(this);
    const compact = this.compactUi !== null;
    const width = stage.width;
    const caption = compact ? theme.compactType.caption : theme.type.caption;
    if (compact) {
      const k = this.compactUi!.frame.k;
      const minimapH = 8 + MINIMAP_CUES.labelRowOffset + Math.ceil(caption * 1.3);
      this.rg = compactRunway(width, stage.content, PACK_COMPACT.back, Math.round(minimapH * Math.min(k, 1.2)));
    }
    const rg = this.rg;
    const cards = runwayOrder(batch.flatMap((p) => p.cards));
    const root = this.add.container(0, 0);
    // Boundary lighting: a low wash retinted as the gate crosses tier runs.
    const tint = this.add.rectangle(width / 2, stage.height / 2, width, stage.height, colorInt(theme.rarity.c), 0.08);
    root.add(tint);
    if (compact) this.compactRunwayHeader(root, batch.length);
    else this.desktopRunwayHeader(root, batch.length);
    // Gate notches: where cards turn over.
    const gate = this.add.graphics();
    gate.lineStyle(2, colorInt(theme.colors.gold), 0.55);
    gate.lineBetween(rg.gateX, rg.cardY - rg.cardHalfHeight - rg.notch, rg.gateX, rg.cardY - rg.cardHalfHeight);
    gate.lineBetween(rg.gateX, rg.cardY + rg.cardHalfHeight, rg.gateX, rg.cardY + rg.cardHalfHeight + rg.notch);
    root.add(gate);
    // Tier-colored ribbon minimap with a progress needle — the no-scrollbar rule.
    // Colour is not the only channel: runs are parted by a gap and each is
    // labelled with its tier underneath (packCuePresentation).
    const minimap = { x: rg.minimap.x, w: rg.minimap.width };
    const mmY = rg.minimap.y;
    const mm = this.add.graphics();
    const segments = minimapSegments(cards);
    segments.forEach((seg, i) => {
      const span = minimapSegmentSpan(seg, i === segments.length - 1, minimap.x, minimap.w);
      mm.fillStyle(colorInt(theme.rarity[seg.tier]), 0.85);
      mm.fillRect(span.x, mmY, span.width, 8);
    });
    root.add(mm);
    const labelY = mmY + 8 + MINIMAP_CUES.labelRowOffset;
    const labels = segments.map((seg) => this.add
      .text(0, labelY, TIER_LABEL[seg.tier], {
        fontFamily: theme.fonts.ui,
        fontSize: `${caption}px`,
        fontStyle: '700',
        color: theme.rarity[seg.tier],
      })
      .setOrigin(0, 0));
    const slots = minimapLabelSlots(segments, labels.map((label) => label.width), minimap.x, minimap.w);
    labels.forEach((label, i) => {
      if (slots) label.setX(slots[i].x);
      else label.destroy();
    });
    if (slots) root.add(labels);
    const needle = this.add.rectangle(minimap.x, mmY + 4, 3, 18, 0xffffff, 0.95);
    root.add(needle);
    // Scrub band beneath the cards: dragging anywhere on the rail moves it.
    const bandH = 2 * (rg.cardHalfHeight + rg.notch);
    const band = this.add.zone(width / 2, rg.cardY, width, bandH).setInteractive();
    setFocusTraits(band, { skip: true });
    root.add(band);
    // Edge vignettes above the cards instead of a scrollbar.
    const vignettes = this.add.graphics().setDepth(5);
    vignettes.fillGradientStyle(0x000000, 0x000000, 0x000000, 0x000000, 0.75, 0, 0.75, 0);
    vignettes.fillRect(0, rg.cardY - bandH / 2, rg.vignette, bandH);
    vignettes.fillGradientStyle(0x000000, 0x000000, 0x000000, 0x000000, 0, 0.75, 0, 0.75);
    vignettes.fillRect(width - rg.vignette, rg.cardY - bandH / 2, rg.vignette, bandH);
    root.add(vignettes);

    const startOffset = railOffsetForIndex(0, rg) + 2 * rg.pitch;
    this.runway = {
      batch,
      cards,
      root,
      offset: startOffset,
      minOffset: railOffsetForIndex(Math.max(0, cards.length - 1), rg),
      maxOffset: startOffset,
      velocity: 0,
      revealedMax: -1,
      mode: 'auto',
      views: new Map(),
      lastFlipSfxAt: -Infinity,
      idleSince: null,
      resumeChip: null,
      needle,
      tint,
      tintColor: theme.rarity.c,
      minimap,
      autoTween: null,
      drag: null,
      spotlight: null,
      finaleStarted: false,
      finishScheduled: false,
    };
    band.on('pointerdown', (p: Phaser.Input.Pointer) => this.runwayScrubStart(p));
    const onMove = (p: Phaser.Input.Pointer): void => this.runwayScrubMove(p);
    const onUp = (): void => this.runwayScrubEnd();
    this.input.on('pointermove', onMove);
    this.input.on('pointerup', onUp);
    root.once('destroy', () => {
      this.input.off('pointermove', onMove);
      this.input.off('pointerup', onUp);
    });
    this.skipBtn = compact
      ? compactButton(this, this.compactRunwayTopRight(0), 'Skip ≫', { onTap: () => this.runwaySkip() })
      : themedButton(this, RUNWAY_SKIP.x, RUNWAY_SKIP.y, 'Skip ≫', {
        variant: 'ghost',
        size: 'sm',
        minWidth: 100,
        onTap: () => this.runwaySkip(),
      });
    this.runwayApplyOffset(startOffset);
    if (this.fixture) this.settleRunwayFixture();
    else this.runwayAdvance();
  }

  /** The desktop ride's heading and hint, centred over the minimap. */
  private desktopRunwayHeader(root: Phaser.GameObjects.Container, packs: number): void {
    const width = 1280;
    const title = this.add
      .text(width / 2, 60, `Opened ${packs} packs`, {
        fontFamily: theme.fonts.display,
        fontSize: `${theme.type.display}px`,
        color: theme.colors.heading,
      })
      .setOrigin(0.5);
    const hint = this.add
      .text(width / 2, 102, 'Drag to scrub · tap a revealed card to inspect', {
        fontFamily: theme.fonts.ui,
        fontSize: `${theme.type.caption}px`,
        color: theme.colors.muted,
      })
      .setOrigin(0.5);
    this.stackHeading(title, hint);
    root.add([title, hint]);
  }

  /** The compact ride's top bar: the back chevron, then "Opened 10 packs" (Skip takes its right end). */
  private compactRunwayHeader(root: Phaser.GameObjects.Container, packs: number): void {
    const content = sceneStage(this).content;
    const back = compactIconButton(this, { x: content.x, y: content.y, width: PACK_COMPACT.back, height: PACK_COMPACT.back }, 'back',
      () => this.returnToShop());
    back.container.setDepth(theme.depth.reveal);
    root.once('destroy', () => back.container.destroy()); // the summary draws its own
    const x = content.x + PACK_COMPACT.back + PACK_COMPACT.gap;
    const title = this.add.text(x, 0, `Opened ${packs} packs`, {
      fontFamily: theme.fonts.display, fontSize: `${theme.compactType.h1}px`, fontStyle: theme.weight.w700, color: theme.colors.heading,
    });
    ellipsizeText(title, this.compactRunwayTopRight(1).x - PACK_COMPACT.gap - x);
    title.setY(content.y + (PACK_COMPACT.back - title.height) / 2);
    root.add(title);
  }

  /** The compact ride's top-right slots: 0 is Skip at the right end, 1 is Resume reveal left of it. */
  private compactRunwayTopRight(slot: 0 | 1): Rect {
    const content = sceneStage(this).content;
    const k = this.compactUi!.frame.k;
    const skipW = Math.round(110 * k);
    const resumeW = Math.round(170 * k);
    const right = content.x + content.width;
    return slot === 0
      ? { x: right - skipW, y: content.y, width: skipW, height: PACK_COMPACT.back }
      : { x: right - skipW - PACK_COMPACT.gap - resumeW, y: content.y, width: resumeW, height: PACK_COMPACT.back };
  }


  /** Fixtures only: park the last card on the gate, then finish or spotlight it. */
  private settleRunwayFixture(): void {
    const rw = this.runway!;
    const last = rw.cards.length - 1;
    rw.mode = 'idle';
    if (this.fixture?.state !== 'spotlight') rw.finaleStarted = true;
    this.runwayApplyOffset(railOffsetForIndex(last, this.rg));
    this.whenFixture(() => rw.revealedMax >= last, () => {
      if (this.fixture?.state === 'spotlight') {
        this.runwaySpotlightStop(last, true);
        this.markFixtureReady();
      } else {
        this.whenFixture(() => rw.mode === 'done', () => this.markFixtureReady());
      }
    });
  }

  /** One shared sink for every offset change: clamp, virtualize, place, reveal. */
  private runwayApplyOffset(offset: number): void {
    const rw = this.runway;
    if (!rw) return;
    rw.offset = Math.max(rw.minOffset, Math.min(rw.maxOffset, offset));
    const range = virtualRange(rw.offset, rw.cards.length, this.rg.virtualMargin, this.rg);
    for (const [i, view] of [...rw.views]) {
      if (i < range.first || i > range.last) {
        view.destroy();
        rw.views.delete(i);
      }
    }
    for (let i = range.first; i <= range.last; i++) {
      let view = rw.views.get(i);
      if (!view) {
        view = this.buildRunwayCard(i);
        rw.views.set(i, view);
      }
      view.x = cardRailX(i, rw.offset, this.rg);
    }
    const gateIdx = indexAtGate(rw.offset, rw.cards.length, this.rg);
    if (gateIdx > rw.revealedMax) this.runwayRevealTo(gateIdx);
    else this.packArt?.cancelReveal();
    rw.needle.x = rw.minimap.x + gateProgress(rw.revealedMax, rw.cards.length) * rw.minimap.w;
  }

  /** A rail card. Face-down until its index crosses the gate; input arms the scrub. */
  private buildRunwayCard(index: number): CardView {
    const rw = this.runway!;
    const card = rw.cards[index];
    const view = new CardView(this, cardRailX(index, rw.offset, this.rg), this.rg.cardY, this.cardBackLook);
    view.setScale(this.rg.cardScale);
    rw.root.add(view);
    if (index <= rw.revealedMax) this.runwayShowFace(view, card, index, true);
    else {
      view.setCard(null); // face down
      view.setData('packInspectBlocked', true);
    }
    view.enableInput();
    view.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (p.button === 2) return;
      this.runwayScrubStart(p);
    });
    view.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (p.button === 2) return;
      if (this.runway?.drag?.moved) return; // a finished scrub is not a tap
      if (view.getData('packInspectBlocked')) return;
      // A tap on the spotlit card is "tap to continue" (the spotlight's own
      // once-listener settles it). Opening inspect here as well let the ride
      // resume and keep flipping cards underneath the inspect modal.
      if (this.runway?.spotlight) return;
      this.showPackInspect(card);
    });
    return view;
  }

  /** Render a rail card face-up with its rolled variant (no flip motion). */
  private runwayShowFace(view: CardView, card: AddResult, index: number, instant: boolean): void {
    const d = def(CARD_DB, card.cardId);
    const variant: CardVariant = { frame: card.frame, holo: card.holo, fullArt: card.fullArt };
    const plain = isPlainVariant(variant);
    // Holo wakes only near the gate: the virtual window bounds concurrent
    // fx:'full' cards to the visible strip, inside the ≤15 doctrine cap.
    const fx: CardFxLevel =
      card.holo !== 'none' ? (fxPolicy(this).particleScale >= 1 ? 'full' : 'static') : plain ? 'none' : 'static';
    view.setCard(d, { fx, variant: plain ? undefined : variant, fullArt: variant.fullArt });
    if (card.dupeGold > 0) view.setAlpha(0.5);
    view.setData('packInspectBlocked', false);
    this.addNewMarker(view, card);
    if (!instant) {
      const scale = this.rg.cardScale;
      view.setScale(scale + 0.06 * (scale / RUNWAY_CARD_SCALE), scale);
      this.tweens.add({ targets: view, scaleX: scale, duration: 160, ease: 'Back.easeOut' });
      if (card.fullArt) this.shedFullArtFrame(view, card);
    }
  }

  /**
   * A full-art pull first flashes its framed standard treatment, then the
   * frame lifts away to the full-bleed art — a framed ghost child fades and
   * grows over the real render, so the rail can keep moving beneath it.
   */
  private shedFullArtFrame(view: CardView, card: AddResult): void {
    if (this.saveData.settings.animations !== 'full') return;
    const framedVariant: CardVariant = { frame: card.frame, holo: 'none', fullArt: false };
    const framed = new CardView(this, 0, 0);
    framed.setCard(def(CARD_DB, card.cardId), {
      fx: 'none',
      variant: isPlainVariant(framedVariant) ? undefined : framedVariant,
      fullArt: false,
    });
    view.add(framed);
    this.tweens.add({
      targets: framed,
      alpha: 0,
      scaleX: 1.06,
      scaleY: 1.06,
      delay: 150,
      duration: 320,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (framed.active) framed.destroy();
      },
    });
  }

  /** Reveal every card up to and including `target` (gate crossings). */
  private runwayRevealTo(target: number): void {
    const rw = this.runway;
    if (!rw) return;
    if (this.packArt === null) this.runwayRevealReady(target);
    else {
      const packs = rw.cards.slice(rw.revealedMax + 1, target + 1)
        .map((card) => this.packForCard.get(card)!);
      this.packArt.reveal(packs, () => {
        if (this.runway !== rw || !rw.root.active) return;
        this.runwayRevealReady(target);
        rw.needle.x = rw.minimap.x + gateProgress(rw.revealedMax, rw.cards.length) * rw.minimap.w;
      });
    }
  }

  private runwayRevealReady(target: number): void {
    const rw = this.runway;
    if (!rw) return;
    for (let i = rw.revealedMax + 1; i <= target && i < rw.cards.length; i++) {
      rw.revealedMax = i;
      const card = rw.cards[i];
      const view = rw.views.get(i);
      if (view) {
        const now = this.time.now;
        // Grouped flip audio: a fast scrub reveals many cards on one sound.
        if (now - rw.lastFlipSfxAt >= RUNWAY_FLIP_SFX_MIN_GAP_MS) {
          rw.lastFlipSfxAt = now;
          Sfx.play('flip', { pitch: flipPitchJitter(i) });
        }
        this.runwayShowFace(view, card, i, false);
        this.inspectables.push({ card, view });
      }
      const color = theme.rarity[card.tier];
      if (color !== rw.tintColor) {
        rw.tintColor = color;
        rw.tint.setFillStyle(colorInt(color), 0.08);
        this.tweens.add({ targets: rw.tint, fillAlpha: 0.16, duration: 220, yoyo: true });
      }
    }
    if (rw.revealedMax >= rw.cards.length - 1 && !rw.finishScheduled) {
      rw.finishScheduled = true;
      this.time.delayedCall(650, () => this.runwayFinish());
    }
  }

  /** Auto-advance one gate crossing at the tier's cadence, then chain. */
  private runwayAdvance(): void {
    const rw = this.runway;
    if (!rw || rw.mode === 'done') return;
    rw.mode = 'auto';
    rw.idleSince = null;
    rw.resumeChip?.container.destroy();
    rw.resumeChip = null;
    const next = rw.revealedMax + 1;
    if (next >= rw.cards.length) {
      this.runwayFinish();
      return;
    }
    // The rail is rarity-sorted across the batch. Wait for the original
    // pack of the next card before moving it through the flip gate.
    const pack = this.packForCard.get(rw.cards[next])!;
    if (this.packArt !== null && !this.packArt.isReady(pack)) {
      this.packArt.reveal([pack], () => {
        if (this.runway === rw && rw.root.active && rw.mode === 'auto') this.runwayAdvance();
      });
      return;
    }
    const target = railOffsetForIndex(next, this.rg);
    const distance = rw.offset - target;
    // Scrubbed back into revealed territory: fast-travel to the frontier first.
    if (distance > this.rg.pitch * 1.5) {
      rw.autoTween = this.tweens.add({
        targets: rw,
        offset: railOffsetForIndex(rw.revealedMax, this.rg),
        duration: Math.min(900, distance / 2),
        ease: 'Sine.easeInOut',
        onUpdate: () => this.runwayApplyOffset(rw.offset),
        onComplete: () => {
          rw.autoTween = null;
          if (rw.mode === 'auto') this.runwayAdvance();
        },
      });
      return;
    }
    const tier = rw.cards[next].tier;
    let runIndex = 0;
    for (let j = next - 1; j >= 0 && rw.cards[j].tier === tier; j--) runIndex++;
    const level = this.saveData.settings.animations === 'reduced' ? 'reduced' : 'full';
    const dwell = cardDwellMs(tier, runIndex, level);
    rw.autoTween = this.tweens.add({
      targets: rw,
      offset: target,
      duration: Math.max(60, dwell * Math.max(0.4, Math.abs(distance) / this.rg.pitch)),
      ease: tier === 'c' || tier === 'r' ? 'Linear' : 'Sine.easeOut',
      onUpdate: () => this.runwayApplyOffset(rw.offset),
      onComplete: () => {
        rw.autoTween = null;
        if (rw.mode !== 'auto') return;
        if (next === rw.cards.length - 1) this.runwaySpotlightStop(next, true);
        else if (tier === 'ur') this.runwaySpotlightStop(next, false);
        else this.runwayAdvance();
      },
    });
  }

  /** Tier-scaled full stop. Mid-ride URs and the final card wait for a tap. */
  private runwaySpotlightStop(index: number, finale: boolean): void {
    const rw = this.runway;
    if (!rw) return;
    if (finale && rw.finaleStarted) return;
    let view = rw.views.get(index);
    if (!view) {
      this.runwayApplyOffset(railOffsetForIndex(index, this.rg));
      view = rw.views.get(index);
    }
    if (!view) {
      if (finale) {
        rw.finaleStarted = true;
        rw.mode = 'idle';
        this.runwayFinish();
      } else this.runwayAdvance();
      return;
    }
    if (finale) rw.finaleStarted = true;
    rw.mode = 'stopped';
    rw.drag = null;
    const tier = rw.cards[index].tier;
    const escalationTier = tier === 'c' || tier === 'r' ? 'sr' : tier;
    const baseEsc = ESCALATION[escalationTier];
    const esc = tier === 'c' || tier === 'r'
      ? { ...baseEsc, flash: [255, 216, 138] as [number, number, number], tint: colorInt(theme.colors.gold) }
      : baseEsc;
    const stage = sceneStage(this);
    const width = stage.width;
    const height = stage.height;
    const compact = this.compactUi !== null;
    Sfx.play('shimmer');
    cameraFlash(this, 260, ...esc.flash);
    const dim = this.add
      .rectangle(width / 2, height / 2, width, height, theme.graphics.dim, 0)
      .setDepth(40)
      .setInteractive();
    this.tweens.add({ targets: dim, fillAlpha: esc.dimAlpha, duration: 300 });
    // Lift the card out of the rail container so it renders above the dim.
    rw.root.remove(view);
    this.add.existing(view);
    view.setDepth(50);
    // The compact spotlight fills the content box itself (S-Pack-Spotlight) instead of zooming the camera.
    const spot = packSpotlightLayout(stage.content, CARD_H / CARD_W);
    if (compact) {
      this.tweens.add({ targets: view, scale: spot.card.height / CARD_H, x: spot.card.x + spot.card.width / 2,
        y: spot.card.y + spot.card.height / 2, duration: 320, ease: 'Cubic.easeOut' });
    } else {
      cameraZoomIn(this, esc.zoom * currentSceneZoom(), 380);
      this.tweens.add({ targets: view, scale: 0.85, x: width / 2, y: height / 2 + 20, duration: 320, ease: 'Cubic.easeOut' });
    }
    // Compact: the burst leaves the spotlit card, sized like the single pack's showcase.
    const fk = compact ? packScale(stage.content) : 1;
    const burst = this.add.particles(
      compact ? spot.card.x + spot.card.width / 2 : this.rg.gateX,
      compact ? spot.card.y + spot.card.height / 2 : this.rg.cardY,
      'fx-star', {
      speed: compact ? { min: 160 * fk, max: 460 * fk } : { min: 220, max: 640 },
      lifespan: 1100,
      scale: { start: compact ? 1.2 : 1.6, end: 0 },
      emitting: false,
      tint: esc.tint,
      blendMode: Phaser.BlendModes.ADD,
    });
    burst.setDepth(60);
    burst.explode(Math.max(1, Math.round(esc.particles * fxPolicy(this).particleScale)), 0, 0);
    const hint = this.add
      .text(width / 2, compact ? spot.hintY : this.spotlightHintY(esc.zoom), `${pressVerb()} to continue`, {
        fontFamily: theme.fonts.ui,
        fontSize: `${compact ? theme.compactType.label : theme.type.label}px`,
        color: theme.colors.muted,
      })
      .setOrigin(0.5)
      .setDepth(41)
      .setAlpha(0);
    this.tweens.add({ targets: hint, alpha: 1, duration: 400 });
    rw.spotlight = { dim, hint, finale };
    let settled = false;
    const settle = (): void => {
      if (settled) return;
      settled = true;
      this.runwaySpotlightSettle(view, index, finale);
    };
    dim.once('pointerup', settle);
    view.once('pointerup', settle);
  }

  /** Restore zoom, tuck the card back into the rail, then continue or summarize. */
  private runwaySpotlightSettle(view: CardView, index: number, finale: boolean): void {
    const rw = this.runway;
    if (!rw) return;
    // A tap during the zoom-in leaves that effect running, and zoomTo is a
    // no-op while one is active — the restore would be silently dropped and
    // the camera stuck zoomed. Stop the in-flight effect first.
    this.cameras.main.zoomEffect.reset();
    this.cameras.main.zoomTo(currentSceneZoom(), 300);
    const spot = rw.spotlight;
    rw.spotlight = null;
    if (spot) {
      spot.hint.destroy();
      this.tweens.add({
        targets: spot.dim,
        fillAlpha: 0,
        duration: 300,
        onComplete: () => {
          if (spot.dim.active) spot.dim.destroy();
        },
      });
    }
    if (view.active) {
      this.tweens.killTweensOf(view);
      view.setDepth(0);
      rw.root.add(view);
      this.tweens.add({
        targets: view,
        x: cardRailX(index, rw.offset, this.rg),
        y: this.rg.cardY,
        scale: this.rg.cardScale,
        duration: 280,
        onComplete: () => {
          if (rw.mode !== 'stopped') return;
          if (finale) {
            rw.mode = 'idle';
            this.runwayFinish();
          } else this.runwayAdvance();
        },
      });
    } else if (rw.mode === 'stopped') {
      if (finale) {
        rw.mode = 'idle';
        this.runwayFinish();
      } else this.runwayAdvance();
    }
  }

  private runwayScrubStart(p: Phaser.Input.Pointer): void {
    const rw = this.runway;
    if (!rw || rw.mode === 'stopped' || rw.mode === 'done') {
      // After the ride, dragging the rail for review is still allowed.
      if (rw && rw.mode === 'done') {
        rw.drag = { startX: p.worldX, startOffset: rw.offset, lastX: p.worldX, lastAt: this.time.now, velocity: 0, moved: false };
      }
      return;
    }
    this.packArt?.cancelReveal();
    rw.autoTween?.remove();
    rw.autoTween = null;
    rw.mode = 'scrub';
    rw.drag = { startX: p.worldX, startOffset: rw.offset, lastX: p.worldX, lastAt: this.time.now, velocity: 0, moved: false };
  }

  private runwayScrubMove(p: Phaser.Input.Pointer): void {
    const rw = this.runway;
    if (!rw?.drag) return;
    const drag = rw.drag;
    if (!drag.moved && !dragMoved(drag.startX, 0, p.worldX, 0, 8)) return;
    drag.moved = true;
    const now = this.time.now;
    const dt = Math.max(1, now - drag.lastAt);
    drag.velocity = drag.velocity * 0.75 + (((p.worldX - drag.lastX) * 1000) / dt) * 0.25;
    drag.lastX = p.worldX;
    drag.lastAt = now;
    this.runwayApplyOffset(drag.startOffset + (p.worldX - drag.startX));
  }

  private runwayScrubEnd(): void {
    const rw = this.runway;
    if (!rw?.drag) return;
    const drag = rw.drag;
    rw.drag = null;
    if (rw.mode === 'done') return;
    if (drag.moved) {
      rw.velocity = drag.velocity;
      rw.mode = 'inertia';
    } else {
      rw.mode = 'idle';
      rw.idleSince = this.time.now;
    }
  }

  /** Per-frame: inertia decay and the Resume Reveal chip after idle. */
  update(time: number, delta: number): void {
    const rw = this.runway;
    if (!rw) return;
    if (rw.mode === 'inertia') {
      rw.velocity = inertiaStep(rw.velocity, delta);
      const before = rw.offset;
      if (rw.velocity !== 0) this.runwayApplyOffset(rw.offset + (rw.velocity * delta) / 1000);
      if (rw.velocity === 0 || rw.offset === before) {
        rw.velocity = 0;
        rw.mode = 'idle';
        rw.idleSince = time;
      }
    }
    if (
      rw.mode === 'idle' &&
      rw.idleSince !== null &&
      time - rw.idleSince >= RUNWAY_RESUME_DELAY_MS &&
      !rw.resumeChip &&
      rw.revealedMax < rw.cards.length - 1
    ) {
      rw.resumeChip = this.compactUi
        ? compactButton(this, this.compactRunwayTopRight(1), 'Resume reveal ▸', { variant: 'primary', onTap: () => this.runwayAdvance() })
        : themedButton(this, RUNWAY_GATE_X, 578, 'Resume Reveal ▸', {
          variant: 'primary',
          minWidth: 170,
          onTap: () => this.runwayAdvance(),
        });
      rw.resumeChip.container.setDepth(30);
    }
  }

  /** The ride is over: totals + the batch CTA rail; the rail stays scrubable. */
  private runwayFinish(): void {
    const rw = this.runway;
    if (!rw || rw.mode === 'done') return;
    if (rw.mode === 'stopped') {
      // A last-card UR: the spotlight owns the moment. Its settle advances
      // into this finish; re-arm the scheduled path instead of stomping it.
      rw.finishScheduled = false;
      return;
    }
    if (!rw.finaleStarted && rw.cards.length > 0) {
      this.runwaySpotlightStop(rw.cards.length - 1, true);
      return;
    }
    if (this.compactUi) {
      // The compact ride lands on its summary (S-Pack-Batch).
      this.runwaySkip();
      rw.mode = 'done';
      return;
    }
    rw.mode = 'done';
    rw.autoTween?.remove();
    rw.autoTween = null;
    rw.resumeChip?.container.destroy();
    rw.resumeChip = null;
    this.skipBtn?.container.destroy();
    this.skipBtn = null;
    const width = 1280;
    const all = rw.cards;
    const newCards = all.filter((c) => c.isNew).length;
    const specials = all.filter((c) => c.tier !== 'c' && c.tier !== 'r').length;
    const dupeGold = all.reduce((sum, c) => sum + c.dupeGold, 0);
    const stats = this.add
      .text(
        width / 2,
        600,
        `${all.length} cards · ${newCards} new · ${specials} Super Rare+` +
          (dupeGold > 0 ? ` · +${formatGold(dupeGold)} from duplicates` : ''),
        { fontFamily: theme.fonts.ui, fontSize: `${theme.type.body}px`, color: theme.colors.body },
      )
      .setOrigin(0.5)
      .setDepth(30)
      .setAlpha(0);
    this.tweens.add({ targets: stats, alpha: 1, duration: 300 });
    this.finishAchievementCheckpoint();
    this.buildBatchButtons(rw.batch.length);
  }

  /** Skip ≫ mid-ride: tear the runway down and fall back to the summary grid. */
  private runwaySkip(): void {
    const rw = this.runway;
    if (!rw) return;
    rw.autoTween?.remove();
    rw.spotlight?.hint.destroy();
    rw.spotlight?.dim.destroy();
    this.cameras.main.zoomEffect.reset(); // a live effect would keep re-zooming past setZoom
    this.cameras.main.setZoom(currentSceneZoom());
    this.skipBtn?.container.destroy();
    this.skipBtn = null;
    rw.resumeChip?.container.destroy();
    rw.root.destroy(); // also unhooks the scene-level scrub listeners
    this.runway = null;
    this.inspectables = [];
    this.showBatchSummary(rw.batch);
    this.finishAchievementCheckpoint();
  }

  // Beat 2: the tear.
  private tear(pack: Phaser.GameObjects.Image): void {
    Sfx.play('cast'); // the whoosh doubles as the foil tearing open
    Sfx.playTexture('packOpen'); // New sound style: a real foil tear under it
    cameraShake(this, 200, 0.01);
    cameraFlash(this, 180, 255, 235, 180);
    const count = Math.max(1, Math.round(42 * fxPolicy(this).particleScale));
    const burst = this.add.particles(pack.x, pack.y, 'fx-star', {
      speed: { min: 180, max: 520 },
      lifespan: 900,
      scale: { start: 1.4, end: 0 },
      quantity: count,
      emitting: false,
      blendMode: Phaser.BlendModes.ADD,
    });
    burst.explode(count, 0, 0); // emitter-local: the emitter already sits on the pack
    this.tweens.killTweensOf(pack);
    this.tweens.add({
      targets: pack,
      scaleX: pack.scaleX * 1.25,
      scaleY: pack.scaleY * 1.25,
      alpha: 0,
      duration: 420,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        pack.destroy();
        this.dealCards();
      },
    });
  }

  // Beat 3+4: the c/r grid cascades; sr+ specials wait with tier-hint glows.
  private dealCards(): void {
    Sfx.playTexture('packTakeOut'); // New sound style only
    if (this.compactUi) {
      this.dealCompact();
      return;
    }
    const width = 1280; // design-space width (see create())
    // PackResult is sorted worst→best, so both groups keep that order and the
    // best card in the pack is always the LAST special.
    const gridCards = this.result.cards.filter((c) => c.tier === 'c' || c.tier === 'r');
    const specialCards = this.result.cards.filter((c) => c.tier !== 'c' && c.tier !== 'r');

    // Any split of the pack (0..n specials) gets non-overlapping rows inside
    // the title-safe frame, above the CTA rail (packRevealLayout owns it).
    const layout = packRevealLayout(gridCards.length, specialCards.length);
    gridCards.forEach((card, i) => {
      const { x, y, scale } = layout.grid[i];
      const view = new CardView(this, width / 2, 340, this.cardBackLook);
      view.setScale(0.1).setCard(null); // face down
      this.tweens.add({
        targets: view,
        x,
        y,
        scale,
        delay: i * 55,
        duration: 300,
        ease: 'Cubic.easeOut',
        onComplete: () => {
          // cascade flip; r-tier grid cards keep the silver-glow read
          this.time.delayedCall(180 + i * 70, () => this.flip(view, card, 'none'));
        },
      });
    });

    // All-grid packs (0 specials): nothing waits for a tap — go straight to
    // done once the last cascade flip has landed.
    if (specialCards.length === 0) {
      const settle = (gridCards.length - 1) * 125 + 1200;
      this.time.delayedCall(Math.max(settle, 600), () => this.checkAllRevealed());
    }

    // Specials: below the grid, one size larger, laid out by the same fitter.
    const s = specialCards.length;
    specialCards.forEach((card, i) => {
      const isBest = i === s - 1;
      const hint = HINT[card.tier as keyof typeof HINT] ?? HINT.sr;
      const { x, y, scale } = layout.specials[i];
      const view = new CardView(this, width / 2, 340, this.cardBackLook);
      view.setScale(0.1).setCard(null);
      const entry: SpecialEntry = { view, card, done: false, homeX: x, homeY: y, homeScale: scale };
      this.specials.push(entry);
      this.tweens.add({
        targets: view,
        x,
        y,
        scale,
        delay: 700 + i * 110,
        duration: 380,
        ease: 'Back.easeOut',
        onComplete: () => {
          // Skip can reveal this card BEFORE its deal-in tween completes —
          // attaching the hint then would leave a permanent pulsing glow/ring
          // on an already-revealed card (revealSpecial early-returns on done,
          // so its cleanup never runs).
          if (entry.done || !view.active) return;
          // tier tab: the glow's tier in words, so it is not colour alone
          entry.tab = this.addFaceDownTab(card, x, y, scale);
          // tier-hint glow: gold for sr, violet for ssr, crimson for ur
          if (fxPolicy(this).packGlow && view.postFX) {
            const glow = view.postFX.addGlow(hint.glow, 2, 0, false, 0.12, 18);
            this.tweens.add({
              targets: glow,
              outerStrength: isBest ? 7 : 4,
              duration: hint.pulse,
              yoyo: true,
              repeat: -1,
            });
          } else {
            // lite/canvas: a tinted ring-sprite pulse — same read, no postFX cost
            const ring = this.add
              .image(view.x, view.y, 'frame-ring')
              .setDisplaySize((CARD_W + 26) * scale, (CARD_H + 26) * scale)
              .setTint(hint.glow)
              .setAlpha(0.25);
            this.children.moveBelow(ring, view);
            entry.hint = ring;
            pulseCueAlpha(this, ring, TIER_RING_LIT, hint.pulse);
          }
          view.enableInput();
          // Only the best card in the pack gets the full spotlight escalation.
          const reveal = (p: Phaser.Input.Pointer): void => {
            if (p.button === 2) return;
            view.off('pointerup', reveal);
            this.revealSpecial(entry, isBest);
          };
          view.on('pointerup', reveal);
        },
      });
    });

    // Skip button (respect the repeat opener's time), on the header line at the
    // title-safe right edge, mirroring the back link (it sat at y 30, x 1150-1250,
    // outside the frame). packRevealLayout keeps the cards below this row.
    const skipMinWidth = 100;
    this.skipBtn = themedButton(this, theme.design.safeRight - skipMinWidth / 2, theme.design.headerCenterY, 'Skip ≫', {
      variant: 'ghost',
      size: 'sm',
      minWidth: skipMinWidth,
      onTap: () => this.skipAll(),
    });
  }

  /**
   * Flip a card face-up rendering its ROLLED variant. FX budget: plain grid
   * cards stay fx:'none' (`minFx`), any special frame/holo renders the
   * variant, and fx:'full' is spent only where the finish needs it (a real
   * holo). Worst case — 15 holo'd cards — sits exactly at CardView's ≤15
   * fx:'full' doctrine cap.
   */
  private flip(view: CardView, card: AddResult, minFx: 'none' | 'static', fast = false): void {
    if (!view.active) return; // a re-render/restart may have destroyed it
    const d = def(CARD_DB, card.cardId);
    const variant: CardVariant = { frame: card.frame, holo: card.holo, fullArt: card.fullArt };
    const plain = isPlainVariant(variant);
    const fx: CardFxLevel = card.holo !== 'none' ? 'full' : plain ? minFx : 'static';
    this.tweens.add({
      targets: view,
      scaleX: 0,
      duration: fast ? 60 : 130,
      ease: 'Cubic.easeIn',
      onComplete: () => {
        if (!view.active) return;
        Sfx.play('flip');
        view.setCard(d, { fx, variant: plain ? undefined : variant, fullArt: variant.fullArt });
        // Auto-sold plain duplicate (dupeGold > 0 ⇒ over-playset, melted for gold,
        // never recorded): ghost it so it reads "sold, not added" — the gold chip
        // in the inspect modal shows the payout.
        if (card.dupeGold > 0) view.setAlpha(0.5);
        // r-tier grid cards keep a steady silver glow (the old uncommon read)
        if (card.tier === 'r' && fxPolicy(this).packGlow && view.postFX) {
          view.postFX.addGlow(13621482, 2.5, 0, false, 0.12, 14);
        }
        this.tweens.add({
          targets: view,
          scaleX: view.scaleY,
          duration: fast ? 80 : 170,
          ease: 'Back.easeOut',
        });
        this.enablePackInspect(view, card);
        // Same shed as the runway: full art reveals framed, then unframes.
        if (card.fullArt && !fast) this.shedFullArtFrame(view, card);
      },
    });
  }

  private enablePackInspect(view: CardView, card: AddResult): void {
    view.enableInput();
    this.addNewMarker(view, card);
    if (view.getData('packInspectBound')) return;
    view.setData('packInspectBound', true);
    this.inspectables.push({ card, view });
    view.on('pointerup', () => {
      if (view.getData('packInspectBlocked')) return;
      this.showPackInspect(card);
    });
  }

  /**
   * The corner marker on a revealed pull: a star for a new card, a diamond
   * for a new variant of a card already owned. The glyph's outline carries
   * the difference, so green against violet is not the only channel.
   */
  private addNewMarker(view: CardView, card: AddResult): void {
    const glyph = newMarkerGlyph(card);
    if (!glyph) return;
    if (view.getData('packNewMarker')) return;
    view.setData('packNewMarker', true);

    const ink = colorInt(glyph === 'star' ? theme.colors.success : theme.rarity.ssr);
    const bg = this.add
      .circle(NEW_MARKER.x, NEW_MARKER.y, NEW_MARKER.radius, theme.graphics.panelFill, 0.9)
      .setStrokeStyle(NEW_MARKER.stroke, ink, 0.95);
    const mark = this.add.graphics();
    mark.fillStyle(ink, 1);
    mark.fillPoints(newMarkerGlyphPoints(glyph, NEW_MARKER.x, NEW_MARKER.y, NEW_MARKER.glyphRadius), true);
    view.add([bg, mark]);
  }

  /**
   * A face-down special's tier tab: its abbreviation on a plate over the
   * card's top edge, in the tier's colour. The glow already tells the tier,
   * so the tab only says it in words as well.
   */
  private addFaceDownTab(card: AddResult, x: number, y: number, scale: number): Phaser.GameObjects.GameObject[] {
    const tier = card.tier as keyof typeof HINT;
    const color = (HINT[tier] ?? HINT.sr).label;
    const label = this.add
      .text(x, 0, TIER_LABEL[card.tier], {
        fontFamily: theme.fonts.ui,
        fontSize: `${theme.type.caption}px`,
        fontStyle: '700',
        color,
      })
      .setOrigin(0.5);
    const rect = faceDownTabRect(x, y, scale, label.width);
    label.setY(rect.y + rect.height / 2);
    const plate = this.add.graphics();
    plate.fillStyle(theme.graphics.panelFill, 0.92);
    plate.fillRoundedRect(rect.x, rect.y, rect.width, rect.height, rect.height / 2);
    plate.lineStyle(1.5, colorInt(color), 0.95);
    plate.strokeRoundedRect(rect.x, rect.y, rect.width, rect.height, rect.height / 2);
    this.children.bringToTop(label);
    return [plate, label];
  }

  private showPackInspect(card: AddResult): void {
    // Re-entry (arrow stepping) replaces the open modal; close silently first.
    this.closePackInspect();
    if (this.compactUi) {
      this.showCompactInspect(card);
      return;
    }
    const variant: CardVariant = { frame: card.frame, holo: card.holo, fullArt: card.fullArt };
    // Measure the detail lines first: the shell, the plate and the card's
    // size all follow from them (packInspectLayout).
    const detailLines = this.packPullDetails(card, variant);
    const lineTexts = detailLines.map((line, i) => this.add
      .text(theme.design.centerX, 0, line, {
        fontFamily: theme.fonts.ui,
        fontSize: `${theme.type.label}px`,
        fontStyle: i === 0 && line.includes('★') ? '800' : '600',
        color: this.packPullDetailColor(line),
        align: 'center',
        wordWrap: { width: PACK_INSPECT.detailWidth - 2 * PACK_INSPECT.linePad, useAdvancedWrap: true },
      })
      .setOrigin(0.5));
    const layout = packInspectLayout(lineTexts.map((text) => text.height));
    const shell = modalShell(this, {
      width: layout.panel.width,
      height: layout.panel.height,
      y: layout.panel.y + layout.panel.height / 2,
      dimAlpha: 0.52,
      depth: theme.depth.inspect,
      dismissal: 'tap-and-close', // ESC arrives via the shared inspect-hotkeys binding below
      onClose: () => {
        if (this.inspectShell === shell) this.closePackInspect(false);
      },
    });
    this.inspectShell = shell;
    // Shared inspect convention (src/ui/inspectHotkeys.ts): arrows step the
    // revealed pulls, skipping cards whose reveal animation still blocks
    // inspect (no peeking at face-down specials); ESC closes.
    const index = this.inspectables.findIndex((entry) => entry.card === card);
    this.unbindInspectKeys = bindInspectHotkeys(this, {
      onPrev: () => this.stepPackInspect(index, -1),
      onNext: () => this.stepPackInspect(index, 1),
      onClose: () => this.closePackInspect(),
    });
    const c = shell.container;

    const view = new CardView(this, theme.design.centerX, layout.cardY).setScale(layout.cardScale);
    view.setCard(def(CARD_DB, card.cardId), {
      fx: card.holo !== 'none' ? 'full' : 'static',
      variant: isPlainVariant(variant) ? undefined : variant,
      fullArt: variant.fullArt,
    });
    c.add(view);

    const { detail } = layout;
    c.add(panel(this, detail.x, detail.y, detail.width, detail.height, { alpha: 0.98 }));
    lineTexts.forEach((text, i) => {
      text.setY(layout.lineYs[i]);
      c.add(text);
    });
  }

  private stepPackInspect(from: number, delta: number): void {
    const n = this.inspectables.length;
    for (let hop = 1; hop <= n; hop++) {
      const entry = this.inspectables[(from + delta * hop + n * hop) % n];
      if (entry && entry.view.active && !entry.view.getData('packInspectBlocked')) {
        this.showPackInspect(entry.card);
        return;
      }
    }
  }

  /** Unbind + optionally close the shell (false when the shell is already closing). */
  private closePackInspect(closeShell = true): void {
    this.unbindInspectKeys?.();
    this.unbindInspectKeys = null;
    const shell = this.inspectShell;
    this.inspectShell = null;
    if (closeShell) shell?.close();
  }

  private packPullDetails(card: AddResult, variant: CardVariant): string[] {
    // Pull odds lead so the marquee stat never clips when all lines are
    // present (user-directed 2026-07-11).
    const lines: string[] = [
      `Pull odds ${formatOdds(variantOdds(card.tier, variant.frame, variant.holo, variant.fullArt))}`,
    ];
    if (card.isNew) lines.push('★ New Card');
    else if (card.isNewVariant) lines.push('★ New Variant');
    // Tier names come from the glossary, so the inspect can never drift from
    // the game's own vocabulary (it printed SSR as "Secret Super Rare").
    lines.push(`Rarity: ${RARITY_NAMES[card.tier]}`);
    if (variant.frame !== 'white') lines.push(`Frame: ${this.titleCase(variant.frame)}`);
    if (variant.holo !== 'none') lines.push(`Holo: ${this.titleCase(variant.holo)}`);
    if (variant.fullArt) lines.push('Treatment: Full Art');
    return lines;
  }

  private packPullDetailColor(line: string): string {
    if (line.startsWith('Pull odds')) return theme.colors.gold; // the marquee stat leads
    if (line === '★ New Card') return theme.colors.success;
    if (line === '★ New Variant') return theme.rarity.ssr;
    return theme.colors.body;
  }

  private variantLabel(variant: CardVariant): string {
    const parts: string[] = [];
    if (variant.fullArt) parts.push('Full Art');
    if (variant.frame !== 'white') parts.push(`${this.titleCase(variant.frame)} Frame`);
    if (variant.holo !== 'none') parts.push(this.titleCase(variant.holo));
    return parts.length > 0 ? parts.join(' · ') : 'Plain';
  }

  private titleCase(value: string): string {
    return value.charAt(0).toUpperCase() + value.slice(1);
  }

  /**
   * NEW ribbon or dupe-gold chip under a revealed card (+tier tag on
   * specials, + a variant callout — e.g. 'GOLD FRAME · VOID' — under the tier
   * tag on any special variant).
   */
  private badge(view: CardView, card: AddResult): void {
    const special = !isPlainVariant({ frame: card.frame, holo: card.holo, fullArt: card.fullArt });
    const topY = view.y - 220 * view.scaleY;
    if (TIER_RANK[card.tier] >= TIER_RANK.sr) {
      const tag = this.add
        .text(view.x, topY - (special ? 40 : 16), TIER_LABEL[card.tier], {
          fontFamily: theme.fonts.ui,
          fontSize: `${theme.type.caption}px`,
          fontStyle: '700',
          color: (HINT[card.tier as keyof typeof HINT] ?? HINT.sr).label,
          backgroundColor: theme.colors.panelFill,
          padding: { x: 9, y: 3 },
        })
        .setOrigin(0.5)
        .setAlpha(0);
      this.tweens.add({ targets: tag, alpha: 1, duration: 250 });
    }
    if (special) {
      const parts: string[] = [];
      if (card.frame !== 'white') parts.push(`${card.frame.toUpperCase()} FRAME`);
      if (card.holo !== 'none') parts.push(card.holo.toUpperCase());
      const callout = this.add
        .text(view.x, topY - 14, parts.join(' · '), {
          fontFamily: theme.fonts.ui,
          fontSize: `${theme.type.micro}px`,
          fontStyle: '700',
          color: theme.colors.heading,
          backgroundColor: theme.colors.panelFill,
          padding: { x: 9, y: 3 },
        })
        .setOrigin(0.5)
        .setAlpha(0);
      this.tweens.add({ targets: callout, alpha: 1, duration: 250 });
    }
    const label = card.isNew ? 'NEW' : card.dupeGold > 0 ? `+${formatGold(card.dupeGold)}` : null;
    if (!label) return;
    const t = this.add
      .text(view.x, view.y + 220 * view.scaleY + 12, label, {
        fontFamily: theme.fonts.ui,
        fontSize: `${theme.type.caption}px`,
        fontStyle: '700',
        color: card.isNew ? theme.colors.success : theme.colors.gold,
        backgroundColor: theme.colors.panelFill,
        padding: { x: 9, y: 4 },
      })
      .setOrigin(0.5)
      .setAlpha(0);
    this.tweens.add({ targets: t, alpha: 1, duration: 250 });
  }

  // Beat 5: reveal. The pack's best card gets the escalation; its tier sets
  // the intensity (sr gold → ssr violet → ur crimson).
  private revealSpecial(entry: SpecialEntry, escalate: boolean, fast = false): void {
    if (entry.done) return;
    entry.done = true;
    const { view, card } = entry;
    view.setData('packInspectBlocked', escalate && !fast);
    view.postFX?.clear();
    if (entry.hint) {
      this.tweens.killTweensOf(entry.hint);
      entry.hint.destroy();
      entry.hint = undefined;
    }
    if (entry.tab) {
      for (const part of entry.tab) part.destroy();
      entry.tab = undefined;
    }

    if (!escalate || fast) {
      // On skip, only the best card keeps its shimmer (one sting, not a chord);
      // every special still flips rendering its rolled variant.
      const isBest = entry === this.specials[this.specials.length - 1];
      if (!fast || isBest) Sfx.play('shimmer');
      this.flip(view, card, 'static', fast);
      this.checkAllRevealed();
      return;
    }

    // Best-card escalation: scoped slow-mo, dim spotlight, zoom, starburst.
    const esc = ESCALATION[card.tier as keyof typeof ESCALATION] ?? ESCALATION.sr;
    const width = 1280; // design-space constants (see create())
    const height = 720;
    const dim = this.add
      .rectangle(width / 2, height / 2, width, height, theme.graphics.dim, 0)
      .setDepth(40)
      .setInteractive(); // tap anywhere to dismiss the showcase (armed below)
    view.setDepth(50);
    this.tweens.add({ targets: dim, fillAlpha: esc.dimAlpha, duration: 300 });
    // The best card's slow-motion beat; under animations 'off' the fast-forward stays on.
    if (this.saveData.settings.animations !== 'off') this.tweens.timeScale = 0.35;
    // zoomTo targets are ABSOLUTE camera zooms: multiply by the render-scale
    // base zoom k (applySceneSettings set the camera to k, not 1) or the
    // escalation would stomp it and reveal the full 1280k×720k canvas.
    cameraZoomIn(this, esc.zoom * currentSceneZoom(), 380);
    this.tweens.add({
      targets: view,
      scale: 0.85,
      y: height / 2 + 30,
      x: width / 2,
      duration: 320,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        if (!view.active) return;
        this.flip(view, card, 'static');
        this.time.delayedCall(220, () => {
          if (!view.active) return;
          Sfx.play('shimmer');
          cameraFlash(this, 260, ...esc.flash);
          const burst = this.add.particles(view.x, view.y, 'fx-star', {
            speed: { min: 220, max: 640 },
            lifespan: 1100,
            scale: { start: 1.6, end: 0 },
            emitting: false,
            tint: esc.tint,
            blendMode: Phaser.BlendModes.ADD,
          });
          burst.setDepth(60);
          burst.explode(
            Math.max(1, Math.round(esc.particles * fxPolicy(this).particleScale)),
            0,
            0,
          );
          // Tap-to-skip: a hint + the interactive dim let the player dismiss the
          // showcase early. Both the tap and the wobble's natural end route
          // through settleBest, which is one-shot guarded so they can't double.
          const skipHint = this.add
            .text(width / 2, this.spotlightHintY(esc.zoom), 'tap to skip', {
              fontFamily: theme.fonts.ui,
              fontSize: `${theme.type.label}px`,
              color: theme.colors.muted,
            })
            .setOrigin(0.5)
            .setDepth(41)
            .setAlpha(0);
          this.tweens.add({ targets: skipHint, alpha: 1, duration: 400 });
          this.markFixtureReady();
          dim.once('pointerup', () => this.settleBest(entry, dim, skipHint));
          view.once('pointerup', () => this.settleBest(entry, dim, skipHint));
          // showcase wobble, then settle back to its dealt slot
          this.tweens.add({
            targets: view,
            angle: { from: -2.5, to: 2.5 },
            duration: 900,
            yoyo: true,
            repeat: 1,
            ease: 'Sine.easeInOut',
            onComplete: () => this.settleBest(entry, dim, skipHint),
          });
        });
      },
    });
  }

  /**
   * End the best-card spotlight: restore the animation-policy timeScale and the
   * render-scale base zoom, fade the dim, and slide the card back to its dealt
   * slot (`homeX`, upright) — NOT screen-center, which left it overlapping its
   * neighbours. Runs at most once per pack (guarded by `bestSettled`) whether
   * fired by tap-to-skip or the wobble finishing on its own.
   */
  private settleBest(
    entry: SpecialEntry,
    dim: Phaser.GameObjects.Rectangle,
    skipHint: Phaser.GameObjects.Text,
  ): void {
    if (this.bestSettled) return;
    this.bestSettled = true;
    const { view } = entry;
    this.tweens.killTweensOf(view); // stop an in-flight wobble on tap-to-skip
    // Restore the animation-policy baseline, NOT a hardcoded 1 — otherwise the
    // 'reduced'/'off' timeScale that applySceneSettings set at create() is
    // silently lost for the rest of the pack once any SR+ card escalates.
    this.tweens.timeScale = animTimeScale(this.saveData.settings.animations);
    // restore to the render-scale base zoom, not 1 (zoomTo is absolute)
    this.cameras.main.zoomTo(currentSceneZoom(), 300);
    if (skipHint.active) skipHint.destroy();
    this.tweens.add({
      targets: dim,
      fillAlpha: 0,
      duration: 300,
      onComplete: () => {
        if (dim.active) dim.destroy();
      },
    });
    if (view.active) {
      this.tweens.add({
        targets: view,
        x: entry.homeX,
        y: entry.homeY,
        scale: entry.homeScale,
        angle: 0,
        duration: 300,
        onComplete: () => {
          if (view.active) view.setData('packInspectBlocked', false);
        },
      });
    }
    this.checkAllRevealed();
  }

  private skipAll(): void {
    this.tweens.timeScale = animTimeScale(this.saveData.settings.animations);
    for (const entry of this.compactUi?.specials ?? []) this.revealCompactSpecial(entry, false, true);
    for (const entry of this.specials) this.revealSpecial(entry, false, true);
    this.checkAllRevealed();
  }

  private checkAllRevealed(): void {
    if (!this.specials.every((s) => s.done)) return;
    if (this.compactUi) {
      this.checkCompactRevealed();
      return;
    }
    this.finishAchievementCheckpoint();
    this.skipBtn?.container.destroy();
    this.skipBtn = null;
    if (this.buttons.length > 0) return;

    const openPrice = packPriceForSku(this.sku);
    // Short of the price: disabled with the price still readable, never a live
    // button that silently does nothing (review 2026-09-23).
    const canAfford = this.saveData.gold >= openPrice;
    this.buildCtaRail(`Open Another · ${goldPrice(openPrice)}`, canAfford, () => {
      if (this.fixture) return;
      const save = Services.save.data;
      if (this.buying || !spendGold(save, openPrice)) return;
      this.buying = true;
      Sfx.play('coin');
      const result = openPack(save, CARD_DB, createRngState(Date.now() & 0x7fffffff), packSetForSku(this.sku));
      Services.save.flush();
      this.tweens.timeScale = 1;
      this.scene.restart({ ...result, sku: this.sku, shopBoosterIndex: this.shopBoosterIndex });
    });
  }

  /** Pack collection changes become visible only after the reveal has settled. */
  private finishAchievementCheckpoint(): void {
    if (this.packRevealComplete) return;
    this.packRevealComplete = true;
    if (this.fixture) {
      this.toasts?.release();
      return;
    }
    const checkpoint = checkpointAchievements(Services.save.data, CARD_DB);
    if (checkpoint.changed) {
      Services.save.flush();
      queueAchievementUnlockToasts(checkpoint.ids);
    }
    this.toasts?.release();
  }

  // ---------------------------------------------------------------- compact (Version C S-Pack-*)

  /**
   * The compact reveal (S-Pack-Tear): the pack centred over its prompt, the
   * back chevron at the top left. The tear deals into the compact layout
   * (dealCompact): Common and Rare tiles across the main area, the specials
   * face down in the column above its foot.
   */
  private buildCompact(data: PackResult): void {
    this.result = data;
    const content = sceneStage(this).content;
    const gridCount = data.cards.filter((c) => c.tier === 'c' || c.tier === 'r').length;
    const footH = COMPACT.primaryH;
    const columnW = packColumnWidth(content, gridCount, data.cards.length - gridCount, footH);
    const frame = packCompactFrame(content, footH, columnW);
    this.compactUi = this.compactFrameUi(frame);
    const back = compactIconButton(this, frame.back, 'back', () => this.returnToShop());
    back.container.setDepth(theme.depth.reveal);

    const tear = packTearLayout(content);
    const pack = this.add
      .image(tear.pack.x + tear.pack.width / 2, tear.pack.y + tear.pack.height / 2, packTextureForSku(this.sku))
      .setDisplaySize(tear.pack.width, tear.pack.height)
      .setInteractive({ useHandCursor: true });
    addLoop(this, { targets: pack, y: pack.y - 8 * frame.k, duration: 1500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    if (fxPolicy(this).shine && pack.preFX) pack.preFX.addShine(0.6, 0.4, 4);
    const prompt = this.add
      .text(pack.x, tear.promptY, `${pressVerb()} to open the pack`, {
        fontFamily: theme.fonts.display,
        fontSize: `${Math.round(theme.compactType.h2 * frame.k)}px`,
        color: theme.colors.body,
      })
      .setOrigin(0.5);
    addLoop(this, { targets: prompt, alpha: 0.4, duration: 800, yoyo: true, repeat: -1 });
    pack.once('pointerup', () => {
      prompt.destroy();
      this.tear(pack);
    });
    this.settleSingleFixture(pack, prompt);
  }

  /** Beats 3 and 4, compact: the tiles cascade in and flip; the specials wait in the column with their tabs and glows. */
  private dealCompact(): void {
    const ui = this.compactUi!;
    const { frame } = ui;
    const k = frame.k;
    const gridCards = this.result.cards.filter((c) => c.tier === 'c' || c.tier === 'r');
    const specialCards = this.result.cards.filter((c) => c.tier !== 'c' && c.tier !== 'r');
    const rows = packTileRows(frame.main, gridCards.length, k);
    const slots = packSpecialSlots(specialArea(frame), specialCards.length, k);
    ui.badgeH = rows.badgeH;
    ui.tabH = slots.tabH;
    const content = sceneStage(this).content;
    const startX = content.x + content.width / 2;
    const startY = content.y + content.height / 2;

    gridCards.forEach((card, i) => {
      const cell = rows.cells[i];
      const tile = new PackTile(this, cell).showBack(this.cardBackLook);
      tile.setPosition(startX, startY).setScale(0.2);
      this.tweens.add({
        targets: tile,
        x: cell.x + cell.width / 2,
        y: cell.y + cell.height / 2,
        scale: 1,
        delay: i * 55,
        duration: 300,
        ease: 'Cubic.easeOut',
        onComplete: () => {
          this.time.delayedCall(180 + i * 70, () => this.flipTile(tile, card, false));
        },
      });
    });
    if (specialCards.length === 0) {
      const settle = (gridCards.length - 1) * 125 + 1200;
      this.time.delayedCall(Math.max(settle, 600), () => this.checkAllRevealed());
    }

    const s = specialCards.length;
    specialCards.forEach((card, i) => {
      const isBest = i === s - 1;
      const hint = HINT[card.tier as keyof typeof HINT] ?? HINT.sr;
      const cell = slots.cells[i];
      const tile = new PackTile(this, cell).showBack(this.cardBackLook, hint.glow);
      tile.setPosition(startX, startY).setScale(0.2);
      const entry: CompactSpecial = { tile, card, cell, done: false };
      ui.specials.push(entry);
      this.tweens.add({
        targets: tile,
        x: cell.x + cell.width / 2,
        y: cell.y + cell.height / 2,
        scale: 1,
        delay: 700 + i * 110,
        duration: 380,
        ease: 'Back.easeOut',
        onComplete: () => {
          if (entry.done || !tile.active) return;
          entry.tab = [this.compactPill(cell.x + cell.width / 2, cell.y - slots.tabH / 2, TIER_LABEL[card.tier], hint.label, cell.width + 8)];
          if (fxPolicy(this).packGlow && tile.postFX) {
            const glow = tile.postFX.addGlow(hint.glow, 2, 0, false, 0.12, 14);
            this.tweens.add({ targets: glow, outerStrength: isBest ? 6 : 3.5, duration: hint.pulse, yoyo: true, repeat: -1 });
          } else {
            const pad = 4;
            const ring = this.add.graphics()
              .lineStyle(4, hint.glow, 1)
              .strokeRoundedRect(cell.x - pad, cell.y - pad, cell.width + 2 * pad, cell.height + 2 * pad, theme.radius.panel + pad)
              .setAlpha(0.25);
            this.children.moveBelow(ring, tile);
            entry.hint = ring;
            pulseCueAlpha(this, ring, TIER_RING_LIT, hint.pulse);
          }
          entry.zone = this.tileZone(cell, () => this.revealCompactSpecial(entry, isBest));
        },
      });
    });

    if (s > 0) {
      const skip = compactButton(this, frame.foot, 'Skip ≫', { onTap: () => this.skipAll() });
      ui.foot.push(skip);
    }
  }

  private compactFrameUi(frame: PackCompactFrame): CompactPackUi {
    return { frame, badgeH: 0, tabH: 0, specials: [], foot: [], done: false };
  }

  /**
   * A multi-pack open's summary, compact (S-Pack-Batch): "Opened 10 packs"
   * beside the back chevron, every Super Rare and up best first in a
   * scrolling grid of tiles (tier, New star), the batch's stats down the
   * column under the gold left, and Shop beside the re-buy in its foot.
   */
  private drawCompactBatch(batch: PackResult[]): void {
    const ui = this.compactUi!;
    const stage = sceneStage(this);
    const type = theme.compactType;
    const layout = packBatchLayout(stage.content, ui.frame.foot.height);
    const k = layout.k;
    const back = compactIconButton(this, layout.back, 'back', () => this.returnToShop());
    back.container.setDepth(theme.depth.reveal);
    const title = this.add.text(layout.title.x, 0, `Opened ${batch.length} packs`, {
      fontFamily: theme.fonts.display, fontSize: `${type.h1}px`, fontStyle: theme.weight.w700, color: theme.colors.heading,
    });
    ellipsizeText(title, layout.title.width);
    title.setY(layout.title.y + (layout.title.height - title.height) / 2);

    const all = batch.flatMap((p) => p.cards);
    const notable = all.filter((c) => c.tier !== 'c' && c.tier !== 'r').sort((a, b) => TIER_RANK[b.tier] - TIER_RANK[a.tier]);
    const g = layout.grid;
    if (notable.length === 0) {
      this.add.text(g.x + g.width / 2, g.y + g.height / 3, 'No Super Rare or better this time: every pull is a Common or a Rare.', {
        fontFamily: theme.fonts.ui, fontSize: `${type.body}px`, color: theme.colors.muted, align: 'center',
        wordWrap: { width: g.width * 0.7, useAdvancedWrap: true },
      }).setOrigin(0.5);
    } else {
      const grid = packBatchGrid(g, notable.length, k);
      const list = this.add.container(0, g.y);
      notable.forEach((card, i) => {
        const cell = grid.cells[i];
        const hint = HINT[card.tier as keyof typeof HINT] ?? HINT.sr;
        const tile = new PackTile(this, cell).showFace(def(CARD_DB, card.cardId), card.frame, {
          tier: { label: TIER_LABEL[card.tier], color: hint.label },
          mark: card.isNew ? 'new' : card.isNewVariant ? 'variant' : undefined,
        });
        if (card.dupeGold > 0) tile.setAlpha(0.5);
        list.add(tile);
        this.inspectables.push({ card, view: tile });
      });
      const scroll = bindMenuScroll(this, list, g, grid.contentH, () => this.inspectShell !== null);
      const zone = this.add.zone(g.x + g.width / 2, g.y + g.height / 2, g.width, g.height).setInteractive({ useHandCursor: true });
      setFocusTraits(zone, { cells: listCells(g, () => scroll.offset(), grid.cells) });
      zone.on('pointerup', (p: Phaser.Input.Pointer) => {
        if (p.rightButtonReleased() || Math.abs(p.upY - p.downY) > COMPACT_DRAG_SLOP) return;
        const y = p.worldY - g.y + scroll.offset();
        const index = grid.cells.findIndex((c) => p.worldX >= c.x && p.worldX <= c.x + c.width && y >= c.y && y <= c.y + c.height);
        if (index >= 0) this.showPackInspect(notable[index]);
      });
    }

    // The stats: a big number over a short label, rows parted by hairlines.
    const dupeGold = all.reduce((sum, c) => sum + c.dupeGold, 0);
    const rows: { n: string; label: string; color: string; star?: boolean; coin?: boolean }[] = [
      { n: `${all.length}`, label: 'cards', color: theme.colors.heading },
      { n: `${all.filter((c) => c.isNew).length}`, label: 'new', color: theme.colors.heading, star: true },
      { n: `${notable.length}`, label: 'Super Rare+', color: theme.colors.heading },
    ];
    if (dupeGold > 0) rows.push({ n: `+${dupeGold}`, label: 'from duplicates', color: theme.colors.gold, coin: true });
    const st = layout.stats;
    const rowH = Math.min(Math.round(48 * k), st.height / rows.length);
    rows.forEach((row, i) => {
      const y = st.y + i * rowH;
      let x = st.x + 4;
      const number = this.add.text(x, 0, row.n, {
        fontFamily: theme.fonts.ui, fontSize: `${type.h1}px`, fontStyle: theme.weight.w700, color: row.color,
      });
      number.setY(y + (rowH - number.height) / 2);
      if (row.coin) {
        const icon = Math.round(type.h1 * 0.8);
        const coin = this.add.image(0, number.y + number.height / 2, bakeUiIcon(this, 'gold')).setDisplaySize(icon, icon);
        // "+" first, then the coin, then the amount.
        number.setText('+');
        coin.setX(number.x + number.width + 2 + icon / 2);
        const amount = this.add.text(coin.x + icon / 2 + 2, number.y, `${dupeGold}`, {
          fontFamily: theme.fonts.ui, fontSize: `${type.h1}px`, fontStyle: theme.weight.w700, color: row.color,
        });
        x = amount.x + amount.width + 10;
      } else x = number.x + number.width + 10;
      if (row.star) {
        const star = this.add.text(x, 0, '★', { fontFamily: theme.fonts.ui, fontSize: `${type.body}px`, color: theme.colors.success });
        star.setY(number.y + number.height - star.height - 3);
        x += star.width + 6;
      }
      const label = this.add.text(x, 0, row.label, {
        fontFamily: theme.fonts.ui, fontSize: `${type.body}px`, color: theme.colors.body,
      });
      ellipsizeText(label, st.x + st.width - x);
      label.setY(number.y + number.height - label.height - 3);
      this.add.graphics().lineStyle(1, theme.graphics.panelStroke, 0.7)
        .lineBetween(st.x, y + rowH - 0.5, st.x + st.width, y + rowH - 0.5);
    });

    const rebuy = this.batchRebuy(batch.length);
    this.finishCompactFoot(layout.column, layout.foot, rebuy.label, rebuy.price, rebuy.onOpen);
    ui.done = true;
    this.markFixtureReady();
  }

  /** A Zone over a cell (never the scaled tile) that answers a tap. */
  private tileZone(cell: Rect, onTap: () => void): Phaser.GameObjects.Zone {
    const zone = this.add.zone(cell.x + cell.width / 2, cell.y + cell.height / 2, cell.width, cell.height)
      .setInteractive({ useHandCursor: true });
    zone.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (!p.rightButtonReleased()) onTap();
    });
    return zone;
  }

  /** Flip a tile face up; a special also gets its caption under it. Melted duplicates are dimmed. */
  private flipTile(tile: PackTile, card: AddResult, fast: boolean): void {
    if (!tile.active) return;
    this.tweens.add({
      targets: tile,
      scaleX: 0,
      duration: fast ? 60 : 130,
      ease: 'Cubic.easeIn',
      onComplete: () => {
        if (!tile.active) return;
        Sfx.play('flip');
        this.showTileFace(tile, card);
        this.tweens.add({ targets: tile, scaleX: 1, duration: fast ? 80 : 170, ease: 'Back.easeOut' });
      },
    });
  }

  /** A tile's face, its badge or caption, and its tap to inspect. */
  private showTileFace(tile: PackTile, card: AddResult): void {
    const ui = this.compactUi!;
    tile.showFace(def(CARD_DB, card.cardId), card.frame);
    if (card.dupeGold > 0) tile.setAlpha(0.5);
    const cell = tile.cell;
    const special = TIER_RANK[card.tier] >= TIER_RANK.sr;
    const badge = this.pullBadge(card);
    const room = cell.width + PACK_BADGE_SPILL * ui.frame.k;
    if (!special) {
      if (badge) this.compactPill(cell.x + cell.width / 2, cell.y - ui.badgeH / 2, badge.text, badge.color, room, badge.coin);
    } else {
      // Under a special: its New pill, then the frame and holo it rolled (S-Pack-Results).
      let y = cell.y + cell.height + 4;
      if (badge) {
        const pill = this.compactPill(cell.x + cell.width / 2, 0, badge.text, badge.color, room, badge.coin);
        pill.setY(y + pill.height / 2);
        y += pill.height + 2;
      }
      const variant: CardVariant = { frame: card.frame, holo: card.holo, fullArt: card.fullArt };
      if (!isPlainVariant(variant)) {
        const size = theme.compactType.label;
        const finish = this.add.text(cell.x + cell.width / 2, y, this.variantLabel(variant), {
          fontFamily: theme.fonts.ui,
          fontSize: `${size}px`,
          fontStyle: theme.weight.w600,
          color: theme.colors.heading,
          align: 'center',
          wordWrap: { width: room, useAdvancedWrap: true },
        }).setOrigin(0.5, 0);
        // At the largest text a long finish steps down, then loses its last line (the inspect has it in full),
        // rather than run into the next row's tabs or the foot.
        const below = ui.specials.filter((other) => other.cell.y > cell.y).map((other) => other.cell.y - ui.tabH);
        const bottom = Math.min(ui.frame.foot.y, ...below) - 4;
        for (let fit = size; y + finish.height > bottom && fit > size * 0.75;) finish.setFontSize(--fit);
        const lines = finish.getWrappedText().length;
        if (y + finish.height > bottom && lines > 1) finish.setMaxLines(lines - 1);
      }
    }
    if (tile.getData('packInspectBound')) return;
    tile.setData('packInspectBound', true);
    this.inspectables.push({ card, view: tile });
    this.tileZone(cell, () => {
      if (!tile.getData('packInspectBlocked')) this.showPackInspect(card);
    });
  }

  /** The pill over a pull: new card, new variant, or the gold a melted duplicate paid. */
  private pullBadge(card: AddResult): { text: string; color: string; coin: boolean } | null {
    if (card.isNew) return { text: '★ New', color: theme.colors.success, coin: false };
    if (card.isNewVariant) return { text: '★ New variant', color: theme.rarity.ssr, coin: false };
    if (card.dupeGold > 0) return { text: `+${card.dupeGold}`, color: theme.colors.gold, coin: true };
    return null;
  }

  /** A rounded pill centred on (x, y), outlined in its text colour; its type steps down to fit `maxW`. */
  private compactPill(x: number, y: number, text: string, color: string, maxW: number, coin = false): Phaser.GameObjects.Container {
    const base = theme.compactType.label;
    const label = this.add.text(0, 0, text, {
      fontFamily: theme.fonts.ui, fontSize: `${base}px`, fontStyle: theme.weight.w700, color,
    }).setOrigin(0.5);
    const icon = coin ? Math.round(base * 1.15) : 0;
    const extra = coin ? icon + 4 : 0;
    for (let size = base; label.width + extra + 16 > maxW && size > base * 0.75;) label.setFontSize(--size);
    const w = Math.min(maxW, label.width + extra + 16);
    const h = label.height + 4;
    const plate = this.add.graphics()
      .fillStyle(theme.graphics.panelFill, 0.94).fillRoundedRect(-w / 2, -h / 2, w, h, h / 2)
      .lineStyle(1.5, colorInt(color), 0.95).strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    const parts: Phaser.GameObjects.GameObject[] = [plate, label];
    if (coin) {
      label.setX(extra / 2);
      parts.push(this.add.image(-label.width / 2 - 4 + extra / 2 - icon / 2, 0, bakeUiIcon(this, 'gold')).setDisplaySize(icon, icon));
    }
    return this.add.container(x, y, parts).setSize(w, h);
  }

  /**
   * Beat 5, compact. A special flips in its slot; the best card in the pack
   * first takes the spotlight (S-Pack-Spotlight): the full card centred over
   * a dim, its tier and finish beside it, "Tap to skip" under it.
   */
  private revealCompactSpecial(entry: CompactSpecial, escalate: boolean, fast = false): void {
    if (entry.done) return;
    entry.done = true;
    const { tile, card } = entry;
    tile.postFX?.clear();
    if (entry.hint) {
      this.tweens.killTweensOf(entry.hint);
      entry.hint.destroy();
      entry.hint = undefined;
    }
    // The tier tab stays over the card once it is face up (S-Pack-Results).
    entry.zone?.destroy();
    entry.zone = undefined;
    const ui = this.compactUi!;
    if (!escalate || fast) {
      const isBest = entry === ui.specials[ui.specials.length - 1];
      if (!fast || isBest) Sfx.play('shimmer');
      this.tweens.killTweensOf(tile);
      tile.setPosition(entry.cell.x + entry.cell.width / 2, entry.cell.y + entry.cell.height / 2).setScale(1);
      this.flipTile(tile, card, fast);
      this.checkAllRevealed();
      return;
    }

    tile.setData('packInspectBlocked', true);
    const stage = sceneStage(this);
    const esc = ESCALATION[card.tier as keyof typeof ESCALATION] ?? ESCALATION.sr;
    const k = ui.frame.k;
    const dim = this.add
      .rectangle(stage.width / 2, stage.height / 2, stage.width, stage.height, theme.graphics.dim, 0)
      .setDepth(40)
      .setInteractive();
    this.tweens.add({ targets: dim, fillAlpha: esc.dimAlpha, duration: 300 });
    // The best card's slow-motion beat; under animations 'off' the fast-forward stays on.
    if (this.saveData.settings.animations !== 'off') this.tweens.timeScale = 0.35;
    const spot = packSpotlightLayout(stage.content, CARD_H / CARD_W);
    const view = new CardView(this, tile.x, tile.y, this.cardBackLook);
    view.setScale(entry.cell.width / CARD_W).setCard(null).setDepth(50);
    tile.setVisible(false);
    const parts: Phaser.GameObjects.GameObject[] = [dim, view];
    this.tweens.add({
      targets: view,
      x: spot.card.x + spot.card.width / 2,
      y: spot.card.y + spot.card.height / 2,
      scale: spot.card.height / CARD_H,
      duration: 320,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        if (!view.active) return;
        const variant: CardVariant = { frame: card.frame, holo: card.holo, fullArt: card.fullArt };
        this.tweens.add({
          targets: view,
          scaleX: 0,
          duration: 130,
          ease: 'Cubic.easeIn',
          onComplete: () => {
            if (!view.active) return;
            Sfx.play('flip');
            view.setCard(def(CARD_DB, card.cardId), {
              fx: card.holo !== 'none' ? 'full' : 'static',
              variant: isPlainVariant(variant) ? undefined : variant,
              fullArt: variant.fullArt,
            });
            this.tweens.add({ targets: view, scaleX: view.scaleY, duration: 170, ease: 'Back.easeOut', onComplete: showcase });
          },
        });
        const showcase = (): void => {
          if (!view.active) return;
          Sfx.play('shimmer');
          cameraFlash(this, 260, ...esc.flash);
          const burst = this.add.particles(view.x, view.y, 'fx-star', {
            speed: { min: 160 * k, max: 460 * k },
            lifespan: 1100,
            scale: { start: 1.2, end: 0 },
            emitting: false,
            tint: esc.tint,
            blendMode: Phaser.BlendModes.ADD,
          });
          burst.setDepth(60);
          burst.explode(Math.max(1, Math.round(esc.particles * fxPolicy(this).particleScale)), 0, 0);
          // The chips beside the card: New at its top right corner, the tier and finish to its right.
          const badge = this.pullBadge(card);
          const right = spot.card.x + spot.card.width;
          if (badge) {
            const chip = this.compactPill(right - 8 * k, spot.card.y + 10 * k, badge.text, badge.color, 140 * k, badge.coin);
            chip.setX(right - chip.width / 2 + 10 * k);
            parts.push(chip.setDepth(51));
          }
          const tier = this.compactPill(0, spot.side.y, TIER_LABEL[card.tier], (HINT[card.tier as keyof typeof HINT] ?? HINT.sr).label, 120 * k);
          tier.setX(spot.side.x + tier.width / 2).setDepth(51);
          parts.push(tier);
          if (!isPlainVariant(variant)) {
            const finish = this.compactPill(0, spot.side.y + tier.height + 10 * k, this.variantLabel(variant), theme.colors.heading,
              Math.max(80, stage.content.x + stage.content.width - spot.side.x));
            finish.setX(spot.side.x + finish.width / 2).setDepth(51);
            parts.push(finish);
          }
          const hint = this.add
            .text(spot.card.x + spot.card.width / 2, spot.hintY, `${pressVerb()} to skip`, {
              fontFamily: theme.fonts.ui,
              fontSize: `${theme.compactType.label}px`,
              color: theme.colors.muted,
            })
            .setOrigin(0.5)
            .setDepth(51)
            .setAlpha(0);
          this.tweens.add({ targets: hint, alpha: 1, duration: 400 });
          parts.push(hint);
          for (const part of parts) if (part !== dim && part !== view) this.children.bringToTop(part);
          this.markFixtureReady();
          dim.once('pointerup', () => this.settleCompactBest(entry, view, parts));
          this.tweens.add({
            targets: view,
            angle: { from: -2, to: 2 },
            duration: 900,
            yoyo: true,
            repeat: 1,
            ease: 'Sine.easeInOut',
            onComplete: () => this.settleCompactBest(entry, view, parts),
          });
        };
      },
    });
  }

  /** End the compact spotlight: the card shrinks back into its slot in the column and turns into its tile. */
  private settleCompactBest(entry: CompactSpecial, view: CardView, parts: Phaser.GameObjects.GameObject[]): void {
    if (this.bestSettled) return;
    this.bestSettled = true;
    this.tweens.killTweensOf(view);
    this.tweens.timeScale = animTimeScale(this.saveData.settings.animations);
    for (const part of parts) {
      if (part === view) continue;
      if (part instanceof Phaser.GameObjects.Rectangle) {
        this.tweens.add({ targets: part, fillAlpha: 0, duration: 300, onComplete: () => part.destroy() });
      } else part.destroy();
    }
    const { tile, cell } = entry;
    const home = (): void => {
      if (view.active) view.destroy();
      if (!tile.active) return;
      tile.setVisible(true);
      this.showTileFace(tile, entry.card);
      tile.setData('packInspectBlocked', false);
      this.checkAllRevealed();
    };
    if (!view.active) {
      home();
      return;
    }
    this.tweens.add({
      targets: view,
      x: cell.x + cell.width / 2,
      y: cell.y + cell.height / 2,
      scale: cell.width / CARD_W,
      angle: 0,
      duration: 300,
      onComplete: home,
    });
  }

  /** Every special face up: Skip gives way to Shop and Open another (S-Pack-Results). */
  private checkCompactRevealed(): void {
    const ui = this.compactUi!;
    if (!ui.specials.every((s) => s.done)) return;
    if (ui.specials.some((s) => s.tile.getData('packInspectBlocked'))) return; // the spotlight is still up
    this.finishAchievementCheckpoint();
    if (ui.done) return;
    ui.done = true;
    for (const button of ui.foot) button.container.destroy();
    ui.foot = [];
    const price = packPriceForSku(this.sku);
    this.finishCompactFoot(ui.frame.column, ui.frame.foot, 'Open another', price, () => {
      if (this.fixture) return;
      const save = Services.save.data;
      if (this.buying || !spendGold(save, price)) return;
      this.buying = true;
      Sfx.play('coin');
      const result = openPack(save, CARD_DB, createRngState(Date.now() & 0x7fffffff), packSetForSku(this.sku));
      Services.save.flush();
      this.tweens.timeScale = 1;
      this.scene.restart({ ...result, sku: this.sku, shopBoosterIndex: this.shopBoosterIndex });
    });
  }

  /**
   * An opened pack's way on: the gold left at the column's top, and in its
   * foot the way back (the Shop, where the player bought it) beside the re-buy.
   */
  private finishCompactFoot(column: Rect, foot: Rect, label: string, price: number, onOpen: () => void): void {
    compactGoldPill(this, column.x + column.width, column.y + COMPACT.topBarH / 2, PACK_COMPACT.purseH, this.saveData.gold);
    const backW = Math.round(foot.width * 0.28);
    const fromShop = this.shopBoosterIndex !== undefined;
    const back = compactButton(this, { ...foot, width: backW }, fromShop ? 'Shop' : 'Menu', {
      onTap: () => (fromShop ? this.returnToShop() : this.scene.start('MainMenu')),
    });
    const open = this.priceButton({ ...foot, x: foot.x + backW + COMPACT.gap, width: foot.width - backW - COMPACT.gap }, label, price, onOpen);
    this.compactUi!.foot.push(back, open);
  }

  /**
   * The gold action (S-Pack-Results): its label over the price, the coin
   * before the amount, or over what is missing when the player is short of it.
   */
  private priceButton(rect: Rect, text: string, price: number, onTap: () => void): CompactButton {
    const type = theme.compactType;
    const missing = price - this.saveData.gold;
    const button = compactButton(this, rect, '', { variant: 'primary', onTap });
    button.setEnabled(missing <= 0);
    const ink = button.label.style.color as string;
    const label = this.add.text(rect.width / 2, rect.height / 2 + 1, text, {
      fontFamily: theme.fonts.ui, fontSize: `${type.body}px`, fontStyle: theme.weight.w600, color: ink,
    }).setOrigin(0.5, 1);
    for (let size = type.body; label.width > rect.width - 12 && size > type.body * 0.75;) label.setFontSize(--size);
    const amount = this.add.text(0, rect.height / 2 + 1, missing > 0 ? `You need ${formatCount(missing)} more gold` : formatCount(price), {
      fontFamily: theme.fonts.ui, fontSize: `${type.label}px`, fontStyle: theme.weight.w600, color: ink,
    }).setOrigin(0, 0);
    for (let size = type.label; amount.width > rect.width - 12 && size > type.label * 0.75;) amount.setFontSize(--size);
    // Large text on a desktop-height button: both lines shrink together until they clear its edges.
    for (let cut = 1; label.height + amount.height > rect.height - 6 && cut < 8; cut++) {
      label.setFontSize(Math.max(type.body * 0.7, parseFloat(String(label.style.fontSize)) - 1));
      amount.setFontSize(Math.max(type.label * 0.7, parseFloat(String(amount.style.fontSize)) - 1));
    }
    const parts: (Phaser.GameObjects.Text | Phaser.GameObjects.Image)[] = [label, amount];
    if (missing > 0) amount.setX((rect.width - amount.width) / 2);
    else {
      const icon = Math.round(parseFloat(String(amount.style.fontSize)) * 1.1);
      const left = (rect.width - icon - 4 - amount.width) / 2;
      parts.push(this.add.image(left + icon / 2, amount.y + amount.height / 2, bakeUiIcon(this, 'gold')).setDisplaySize(icon, icon));
      amount.setX(left + icon + 4);
    }
    // Room for two lines: the pair sits centred on the plate.
    const shift = (label.height - amount.height) / 2;
    for (const part of parts) part.y += shift;
    button.container.add(parts);
    return button;
  }

  /**
   * A pull's inspect, compact (S-Pack-Inspect): the full card over the main
   * area, its pull details at the top of the column, Previous, Next and
   * Close in the foot.
   */
  private showCompactInspect(card: AddResult): void {
    const ui = this.compactUi!;
    const stage = sceneStage(this);
    const type = theme.compactType;
    const layout = packInspectCompact(ui.frame, CARD_H / CARD_W);
    const shell = modalShell(this, {
      width: stage.width,
      height: stage.height,
      x: stage.width / 2,
      y: stage.height / 2,
      dimAlpha: 0.72,
      depth: theme.depth.inspect,
      dismissal: 'esc-only',
      onClose: () => {
        if (this.inspectShell === shell) this.closePackInspect(false);
      },
    });
    shell.panel.clear();
    this.inspectShell = shell;
    const c = shell.container;
    c.setData('a11ySurface', { x: 0, y: 0, width: stage.width, height: stage.height }).setData('a11yPanel', stage.content);
    const index = this.inspectables.findIndex((entry) => entry.card === card);
    this.unbindInspectKeys = bindInspectHotkeys(this, {
      onPrev: () => this.stepPackInspect(index, -1),
      onNext: () => this.stepPackInspect(index, 1),
      onClose: () => this.closePackInspect(),
    });

    const variant: CardVariant = { frame: card.frame, holo: card.holo, fullArt: card.fullArt };
    const view = new CardView(this, layout.card.x + layout.card.width / 2, layout.card.y + layout.card.height / 2)
      .setScale(layout.card.height / CARD_H);
    view.setCard(def(CARD_DB, card.cardId), {
      fx: card.holo !== 'none' ? 'full' : 'static',
      variant: isPlainVariant(variant) ? undefined : variant,
      fullArt: variant.fullArt,
    });
    c.add(view);

    // The details: odds first in gold, then New, rarity, frame, holo and treatment.
    const d = layout.details;
    const pad = 16;
    const lines = this.packPullDetails(card, variant).map((line, i) => this.add
      .text(d.x + pad, 0, line, {
        fontFamily: theme.fonts.ui,
        fontSize: `${i === 0 ? type.h2 : type.body}px`,
        fontStyle: i === 0 || line.includes('★') ? theme.weight.w700 : theme.weight.w600,
        color: this.packPullDetailColor(line),
        wordWrap: { width: d.width - 2 * pad, useAdvancedWrap: true },
      }));
    const gap = 10;
    const textH = lines.reduce((sum, text) => sum + text.height, 0) + gap * Math.max(0, lines.length - 1);
    const panelH = Math.min(d.height, textH + 2 * pad);
    c.add(panel(this, d.x, d.y, d.width, panelH, { alpha: 0.97 }));
    let y = d.y + pad;
    for (const text of lines) {
      text.setY(y);
      y += text.height + gap;
      c.add(text);
    }

    const foot = ui.frame.foot;
    const btn = COMPACT.touch;
    const prev = compactIconButton(this, { x: foot.x, y: foot.y, width: btn, height: foot.height }, 'back', () => this.stepPackInspect(index, -1));
    const next = compactIconButton(this, { x: foot.x + btn + COMPACT.gap, y: foot.y, width: btn, height: foot.height }, 'chevron',
      () => this.stepPackInspect(index, 1));
    const closeX = foot.x + 2 * (btn + COMPACT.gap);
    const close = compactButton(this, { x: closeX, y: foot.y, width: foot.x + foot.width - closeX, height: foot.height }, 'Close', {
      onTap: () => this.closePackInspect(),
    });
    c.add([prev.container, next.container, close.container]);
  }

  shutdown(): void {
    this.tweens.timeScale = 1; // never leak slow-mo out of this scene
  }
}
