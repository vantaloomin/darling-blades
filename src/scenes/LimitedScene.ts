import Phaser from 'phaser';
import { formatCount, formatGold, goldPrice } from '../ui/goldFormat';
import { Music } from '../audio/music';
import { Sfx } from '../audio/sfx';
import { ECONOMY } from '../config/rules';
import { CARD_DB } from '../data/catalog';
import { draftPersonaById } from '../data/draftPersonas';
import { PLAYSET } from '../meta/Collection';
import { LIMITED_DECK_SIZE } from '../meta/DeckStorage';
import {
  clampLimitedSeed,
  completeDraftRun,
  DRAFT_PACKS,
  grantPremiumDraftPool,
  limitedDuelData,
  recordDraftEncounters,
  startDraftRun,
  type LimitedHistoryEntry,
  type LimitedRun,
} from '../meta/Limited';
import { payPremiumDraftEntry, premiumEntryStatus, todayString } from '../meta/Economy';
import { RESUME_DUEL_LABEL, startDuel } from '../ui/startDuel';
import { Services } from '../meta/services';
import { bindTapButton, isTouchDevice, pressVerb } from '../platform/gestures';
import { IS_DEV } from '../platform/env';
import type { SaveData } from '../meta/SaveManager';
import { DECK_STYLE_LABEL } from '../meta/profileStats';
import { gateOnArt } from '../ui/artGate';
import { applyBackdrop, sceneStage } from '../ui/SceneBackdrop';
import { COMPACT } from '../ui/compactLayout';
import { bindPointerState, clipToRoundedRect, compactButton, compactChip, compactDialog, compactHeader, compactScrim, coverFitImage, drawChosenTile } from '../ui/compactWidgets';
import type { ThemedButtonVariant } from '../ui/controlStyle';
import { draftHubLayout, draftRecordColumns, LIMITED_COMPACT, type DraftHubLayout } from '../ui/limitedCompact';
import { bindMenuScroll } from '../ui/menuScroll';
import { addPortraitArt } from '../ui/portraitArt';
import { ellipsizeText } from '../ui/textFit';
import { HEADER_CURRENCY_ANCHOR, type Rect } from '../ui/layout';
import {
  premiumGrantSummary,
  type LimitedBuilderEntry,
  type LimitedHubA11yFixture,
  type PremiumGrantSummary,
} from '../ui/limitedDraftPresentation';
import { sceneSubtitle, sceneTitle } from '../ui/sceneTitle';
import { bakeUiIcon, uiIconSize, type UiIconName } from '../ui/uiIcons';
import { colorInt, theme } from '../ui/theme';
import { Toast } from '../ui/Toast';
import { backButton, goldBadge, panel, registerSceneBackNavigation, themedButton, type ModalShell, type ThemedButton } from '../ui/themeWidgets';

/**
 * Two equal columns on the title-safe frame's edges (64 and 1216) with the
 * major-region gap between them: the run and start panels on the left, the
 * records on the right. Until 2026-10-08 they sat at 70 and 670, 540 wide.
 */
const PANEL_GAP = theme.space(6);
const PANEL_W = (theme.design.safeRight - theme.design.safeLeft - PANEL_GAP) / 2; // 564
const LEFT_X = theme.design.safeLeft;
const RIGHT_X = theme.design.safeRight - PANEL_W;
/** The panels' top at the standard size; a subtitle wrapped by larger text pushes it down. */
const PANELS_TOP = 140;
const RUN_PANEL_H = 235;
const START_PANEL_MIN_H = 180;
/**
 * One shared two-column CTA grid for every button row in the left panels
 * (Resume/Retire, Free/Premium): a fixed width wide enough for the longest
 * label ("Premium Draft · 1,000g", the armed "Click again to retire"), the
 * left column's edge flush with the x+24 text inset and the right column's
 * edge flush with the panel's right inset.
 */
const CTA_W = 220;
const CTA_COL_LEFT = 24 + CTA_W / 2; // 134
const CTA_COL_RIGHT = PANEL_W - 24 - CTA_W / 2; // 430
/** How long an armed Retire waits for its second press, as Settings' Reset does. */
const RETIRE_ARM_MS = 4000;
/** The records list: eight rows of one heading-and-caption line each, which fit at every text size. */
const HISTORY_ROWS = 8;
const HISTORY_PITCH = 42;
const HISTORY_TOP = 104;
const HISTORY_ROW_H = 36;
/** Eight rows plus the bottom inset: the records panel's floor, which the left column's bottom matches. */
const HISTORY_PANEL_MIN_H = HISTORY_TOP + (HISTORY_ROWS - 1) * HISTORY_PITCH + HISTORY_ROW_H + 18;

/** Every card picked in one draft: three packs of fifteen. */
const DRAFT_PICKS = ECONOMY.limitedPackSize * DRAFT_PACKS;
type DraftMode = 'free' | 'premium';
const DRAFT_MODES: readonly DraftMode[] = ['free', 'premium'];
const DRAFT_NAME: Record<DraftMode, string> = { free: 'Free Draft', premium: 'Premium Draft' };
/** Each tile's painting: a dealer holding out a hand of cards, and a hoarder who keeps every one. */
const DRAFT_TILE_ART: Record<DraftMode, string> = { free: 'yn-black-market-oni', premium: 'bk-squirrelkin-hoarder' };
/** Which of the three steps a run stands on. */
const RUN_STEP: Record<LimitedRun['status'], number> = { draft: 0, build: 1, matches: 2 };

/** The three steps by name: a run's checklist, and a short column's terms. */
const DRAFT_STEPS = [`Pick ${DRAFT_PICKS} cards`, `Build a deck of ${LIMITED_DECK_SIZE} cards`, 'Play 3 matches'];

/** The column's terms, from the roomiest: a phone's short column takes smaller words, then the steps by name, then only what the tile leaves out. */
const COLUMN_FITS = ['full', 'small', 'brief', 'terms'] as const;
type ColumnFit = (typeof COLUMN_FITS)[number];

/** `short` stands in where the tile is too narrow for `value`. */
type DraftFact = readonly [label: string, value: string, short?: string];
/** A tile's corner tag: gold for what is live, plain for what is not. */
interface DraftTileTag { text: string; on: boolean }
interface DraftTile { mode: DraftMode; rect: Rect; art: Phaser.GameObjects.Image | null; outline: Phaser.GameObjects.Graphics }
/** The column's plate while it is being filled. */
interface DraftColumn {
  row(mark: { number: number } | { icon: UiIconName }, text: string, color: string): void;
  rule(): void;
  /** `build` draws from `y` and returns its bottom edge. */
  add(build: (layer: Phaser.GameObjects.Container, x: number, y: number, width: number) => number): void;
  close(): BuiltColumn;
}
interface BuiltColumn { layer: Phaser.GameObjects.Container; bottom: number }

/** Retire run as both layouts draw it: the desktop's themed button or the compact foot's. */
interface RetireControl {
  container: Phaser.GameObjects.Container;
  setLabel(label: string): void;
  setVariant(variant: ThemedButtonVariant): void;
}

export class LimitedScene extends Phaser.Scene {
  private retireArmed = false;
  private retireBtn: RetireControl | null = null;
  /** The compact composition draws its labels in sentence case. */
  private compact = false;
  /** What the armed Retire's warning takes the place of: the column's steps, or the old layout's pool line. */
  private retireHides: Phaser.GameObjects.Container | Phaser.GameObjects.Text | null = null;
  private retireWarning: Phaser.GameObjects.Container | Phaser.GameObjects.Text | null = null;
  private retireDisarm: Phaser.Time.TimerEvent | null = null;
  private premiumPrompt: ModalShell | null = null;
  /** The page with no run: the chosen draft, its tiles and the column that follows it. */
  private mode: DraftMode = 'free';
  private choice: { layout: DraftHubLayout; tiles: DraftTile[]; fit: ColumnFit; column: Phaser.GameObjects.Container | null } | null = null;
  /**
   * A Premium grant this visit completed (the interrupted-save path below),
   * handed to the deck builder on Resume so its note names real numbers.
   */
  private premiumGrant: PremiumGrantSummary | null = null;
  /** Dev-only probe fixture: an in-memory save read instead of the real one, never persisted. */
  private fixture: LimitedHubA11yFixture | null = null;
  private fixtureSave: SaveData | null = null;
  private get saveData(): SaveData {
    return this.fixtureSave ?? Services.save.data;
  }
  constructor() {
    super('Limited');
  }
  create(data: { a11yFixture?: LimitedHubA11yFixture } = {}): void {
    this.fixture = IS_DEV ? data.a11yFixture ?? null : null;
    this.fixtureSave = this.fixture ? structuredClone(this.fixture.save) : null;
    // Phaser keeps a start's data for the next start that passes none, so a
    // fixture must not outlive its probe visit.
    if (this.fixture) this.sys.settings.data = {};
    this.retireArmed = false;
    this.retireBtn = null;
    this.retireHides = null;
    this.retireWarning = null;
    this.retireDisarm = null;
    this.premiumPrompt = null;
    this.premiumGrant = null;
    this.mode = this.fixture?.premium ? 'premium' : 'free';
    this.choice = null;
    this.compact = false;
    applyBackdrop(this, 'gauntlet', {
      dim: theme.graphics.dim,
      dimAlpha: 0.52,
      fallback: () => undefined,
    });
    this.input.on('gameobjectover', (p: Phaser.Input.Pointer) => {
      if (!p.wasTouch) Sfx.play('hover');
    });
    this.input.on('gameobjectup', () => Sfx.play('click'));
    Music.setMood('menu');
    const stage = sceneStage(this);
    this.compact = stage.compact;
    if (!this.compact) new Toast(this);
    const save = this.saveData;
    if (
      save.limited.activeRun?.status === 'draft' &&
      save.limited.activeRun.draft?.completed
    ) {
      // Interrupted-save path: the draft finished but completeDraftRun never
      // ran, so the familiarity tick from confirmPick never fired either.
      const grant = premiumGrantSummary(grantPremiumDraftPool(save, CARD_DB, save.limited.activeRun));
      if (grant.drafted > 0) this.premiumGrant = grant;
      recordDraftEncounters(save.limited, save.limited.activeRun);
      save.limited.activeRun = completeDraftRun(CARD_DB, save.limited.activeRun);
      this.persist();
    }
    if (this.compact) {
      const run = save.limited.activeRun;
      const rival = run ? nextRival(run) : null;
      gateOnArt(this, [...Object.values(DRAFT_TILE_ART), ...(rival ? [rival.portraitCardId] : [])], () => {
        this.buildCompact(stage.content, run);
        if (this.fixture?.armRetire && this.retireBtn) this.armRetire(false);
      });
      return;
    }
    sceneTitle(this, 'Draft');
    // One line at the standard size; larger text wraps it inside the frame
    // (it ended past both frame edges at 130%), and the panels start below it.
    const subtitle = sceneSubtitle(
      this,
      `Draft from packs against seven rivals, build exactly ${LIMITED_DECK_SIZE} spells, then play three matches. Your Warchest of 10 lands is provided.`,
      { fontSize: theme.type.body },
    ).setAlign('center').setWordWrapWidth(theme.design.safeWidth, true);
    backButton(this, 'Play', () => this.scene.start('Play'));
    registerSceneBackNavigation(this, () => this.scene.start('Play'));
    // Gold is spendable here (the Premium Draft entry), so show the balance in
    // its usual top-right corner spot.
    goldBadge(this, HEADER_CURRENCY_ANCHOR.x, HEADER_CURRENCY_ANCHOR.y, { getValue: () => this.saveData.gold });
    const top = Math.max(PANELS_TOP, Math.ceil(subtitle.getBounds().bottom) + theme.space(3));
    this.drawRunPanel(top);
    // Both columns end on one line: the taller of the start panel's content
    // and the records list sets it, and the other grows to meet it.
    const startY = top + RUN_PANEL_H + PANEL_GAP;
    const bottom = this.drawStartPanel(startY, top + HISTORY_PANEL_MIN_H);
    this.drawHistory(top, bottom);
    if (this.fixture?.armRetire && this.retireBtn) this.armRetire(false);
  }
  private drawRunPanel(y: number): void {
    const run = this.saveData.limited.activeRun;
    const x = LEFT_X;
    panel(this, x, y, PANEL_W, RUN_PANEL_H);
    this.title(x + 24, y + 28, 'Active Run');
    if (!run) {
      this.text(x + 24, y + 76, 'No draft is active.', theme.type.body, theme.colors.muted);
      this.text(
        x + 24,
        y + 112,
        'Start a Free or Premium Draft to build a card pool.',
        theme.type.label,
        theme.colors.muted,
      );
      return;
    }
    // Draft matches are played against a seated persona — name the next one.
    const nextPersona = nextRival(run);
    const status =
      run.status === 'draft'
        ? `Drafting pack ${run.draft ? run.draft.packIndex + 1 : 1}, pick ${run.draft ? run.draft.pickIndex + 1 : 1}`
        : run.status === 'build'
          ? `Building ${run.deck.length}/${LIMITED_DECK_SIZE}`
          : `Match ${run.matchIndex + 1}/3${nextPersona ? ` · vs ${nextPersona.name}` : ''}`;
    this.text(
      x + 24,
      y + 72,
      `${draftModeLabel(run)} · ${status}`,
      theme.type.body,
      theme.colors.gold,
      theme.weight.w700,
    );
    this.text(x + 24, y + 106, `Record ${run.wins}-${run.losses}`, theme.type.label, theme.colors.body);
    this.retireHides = this.text(
      x + 24,
      y + 134,
      `Pool ${run.pool.length} cards   Deck ${run.deck.length}/${LIMITED_DECK_SIZE}`,
      theme.type.label,
      theme.colors.muted,
    );
    // Shown in the pool line's place while Retire is armed: the second press
    // is the one that loses something, so it has to say what.
    this.retireWarning = this.text(
      x + 24,
      y + 134,
      retireConsequence(run),
      theme.type.caption,
      theme.colors.danger,
    ).setVisible(false);
    this.button(x + CTA_COL_LEFT, y + 196, primaryActionLabel(run), 'primary', () => this.continueRun(run));
    this.retireBtn = this.button(x + CTA_COL_RIGHT, y + 196, 'Retire Run', 'danger', (pointer) =>
      this.retireRun(pointer),
    );
  }
  /** Returns the panel's bottom edge: its content's, or `minBottom` if lower. */
  private drawStartPanel(y: number, minBottom: number): number {
    const save = this.saveData;
    const runActive = !!save.limited.activeRun;
    const premiumStatus = premiumEntryStatus(save, todayString());
    const premiumUnaffordable = save.gold < ECONOMY.premiumDraftEntry;
    const premiumDisabled = runActive || !premiumStatus.allowed || premiumUnaffordable;
    const x = LEFT_X;
    const startPanel = panel(this, x, y, PANEL_W, START_PANEL_MIN_H);
    this.title(x + 24, y + 28, 'New Run', runActive ? theme.colors.muted : theme.colors.heading);
    // Seed controls are deliberately NOT exposed here (user decision
    // 2026-07-14): draft runs roll a fresh hidden seed at start — the
    // seed-sharing affordance stays a gauntlet feature.
    this.button(
      x + CTA_COL_LEFT,
      y + 84,
      'Free Draft',
      // One gold action per screen: Continue owns it while a run is active.
      runActive ? 'ghost' : 'primary',
      () => this.startFree(),
      runActive,
    );
    this.button(
      x + CTA_COL_RIGHT,
      y + 84,
      `Premium Draft · ${formatGold(ECONOMY.premiumDraftEntry)}`,
      'ghost',
      () => this.askPremium(),
      premiumDisabled,
    );
    // Each entry's terms sit under its own column so neither can read as
    // applying to the other: what the run pays, then whether the picks stay.
    // Caption geometry at the standard size: the first line starts at y+112
    // (the Free column's two-line wrap ends ~y+142), the keep-lines at y+152,
    // and the Premium column's pay line at y+132 between its single-line
    // allowance line and its keep-line. Those are floors: each caption starts
    // no higher than the one above it ends, so a wrapped line at a larger
    // size pushes the rest down, and the panel grows to hold the taller column.
    const column = (cx: number, muted: boolean, lines: readonly (readonly [number, string])[]): number => {
      let bottom = y;
      for (const [offset, copy] of lines) bottom = this.ctaCaption(cx, Math.max(y + offset, bottom), copy, muted);
      return bottom;
    };
    const captionsBottom = Math.max(
      column(x + CTA_COL_LEFT, runActive, [[112, freeDraftPayoutCopy()], [152, 'Picks are not kept.']]),
      column(x + CTA_COL_RIGHT, premiumDisabled, [
        [112, premiumAllowanceCopy(premiumStatus, runActive, premiumUnaffordable)],
        [132, 'Pays no gold.'],
        [152, 'Every pick is yours to keep.'],
      ]),
    );
    const height = Math.max(START_PANEL_MIN_H, captionsBottom + theme.space(3) - y, minBottom - y);
    if (height > START_PANEL_MIN_H) {
      // Redrawn at the measured height in the release panel's place in the
      // display order (behind its title, buttons and captions).
      const grown = panel(this, x, y, PANEL_W, height);
      this.children.moveBelow(grown, startPanel);
      startPanel.destroy();
    }
    return y + height;
  }
  /** One caption under a CTA column; returns its bottom edge. */
  private ctaCaption(x: number, y: number, text: string, muted: boolean): number {
    const caption = this.add
      .text(x, y, text, {
        fontFamily: theme.fonts.ui,
        fontSize: `${theme.type.caption}px`,
        color: muted ? theme.colors.muted : theme.colors.body,
        align: 'center',
        wordWrap: { width: CTA_W },
      })
      .setOrigin(0.5, 0);
    return caption.y + caption.height;
  }
  private drawHistory(y: number, bottom: number): void {
    const save = this.saveData;
    const x = RIGHT_X;
    panel(this, x, y, PANEL_W, bottom - y);
    this.title(x + 24, y + 28, 'Draft Records');
    this.text(
      x + 24,
      y + 62,
      `Best Draft ${save.limited.bestDraftWins}/3`,
      theme.type.label,
      theme.colors.gold,
    );
    const draftHistory = save.limited.history.filter((entry) => entry.mode === 'draft');
    if (!draftHistory.length) {
      this.text(
        x + 24,
        y + 110,
        'Completed draft runs will appear here.',
        theme.type.body,
        theme.colors.muted,
      );
      return;
    }
    // Release density, the 100% contract: eight records at a 42px pitch.
    this.data.set('a11yDensity', {
      actual: [{ id: 'records', rows: HISTORY_ROWS, columns: 1, pitch: HISTORY_PITCH, top: y + HISTORY_TOP }],
      release: [{ id: 'records', rows: 8, columns: 1, pitch: 42, top: 244 }],
    });
    // Each record is one plate with its text centred on it, inset from the
    // plate's edge; the detail column starts past the widest title so no
    // title runs into it at any text size.
    const plateX = x + 24;
    const plateW = PANEL_W - 48;
    const textX = plateX + theme.space(3);
    const rows = draftHistory.slice(0, HISTORY_ROWS).map((entry, i) => {
      const centerY = y + HISTORY_TOP + i * HISTORY_PITCH + HISTORY_ROW_H / 2;
      this.add
        .rectangle(plateX + plateW / 2, centerY, plateW, HISTORY_ROW_H, theme.graphics.rowFill, theme.alpha.chrome)
        .setStrokeStyle(1, theme.graphics.panelStroke, theme.alpha.subtle);
      const title = this.title(
        textX,
        centerY,
        `${draftModeLabel(entry)} ${entry.wins}-${entry.losses}`,
        entry.wins === 3 ? theme.colors.gold : theme.colors.heading,
        theme.type.label,
      );
      return { entry, centerY, title };
    });
    const detailX = textX + Math.max(...rows.map((row) => row.title.width)) + theme.space(6);
    for (const { entry, centerY } of rows) {
      const style = DECK_STYLE_LABEL[entry.deckStyle];
      this.text(
        detailX,
        centerY,
        entry.premium ? style : `${style} · +${formatGold(entry.rewardGold)}`,
        theme.type.caption,
        theme.colors.muted,
      );
    }
  }
  private startFree(): void {
    if (this.saveData.limited.activeRun || this.fixture) return;
    this.saveData.limited.activeRun = startDraftRun(CARD_DB, freshRunSeed(), Date.now());
    this.persist();
    this.scene.start('LimitedDraft');
  }
  /** The entry fee is not refunded, so it is named and asked for before it is taken. */
  private askPremium(): void {
    if (this.premiumPrompt) return;
    const price = formatGold(ECONOMY.premiumDraftEntry);
    this.premiumPrompt = compactDialog(this, {
      title: 'Start a Premium Draft?',
      message: `It costs ${price}. When the draft ends, you keep the cards you picked. Plain copies past ${PLAYSET} are sold for gold. Winning pays no gold.`,
      secondary: { label: 'Cancel', onTap: (close) => close() },
      primary: { label: `Pay ${price}`, onTap: (close) => { close(); this.startPremium(); } },
      dismissal: 'dismissible',
      onClose: () => { this.premiumPrompt = null; },
    });
  }
  private startPremium(): void {
    const save = this.saveData;
    if (save.limited.activeRun || this.fixture) return;
    if (!payPremiumDraftEntry(save, todayString())) return;
    save.limited.activeRun = startDraftRun(CARD_DB, freshRunSeed(), Date.now(), { premium: true });
    this.persist();
    this.scene.start('LimitedDraft');
  }

  // ------------------------------------------------------------------ compact (phone and desktop)

  /** The page: the two drafts, the finished ones, and the column for the chosen or running one. */
  private buildCompact(content: Rect, run: LimitedRun | null): void {
    const leave = (): void => { this.scene.start('Play'); };
    registerSceneBackNavigation(this, leave);
    const type = theme.compactType;
    const L = LIMITED_COMPACT;
    const lineH = this.lineHeight(type.label);
    const history = this.saveData.limited.history.filter((entry) => entry.mode === 'draft');
    // A tile's tag, then its name over three facts.
    const wordsH = 2 * L.tilePad + lineH + 6 + COMPACT.gap + this.lineHeight(type.h1, theme.fonts.display) + 4 + 3 * (this.lineHeight(type.body) + 4);
    const bare = Math.max(COMPACT.touch, 2 * lineH + 8);
    const titled = 2 * L.pad + this.lineHeight(type.h2, theme.fonts.display) + COMPACT.gap + bare;
    const layout = draftHubLayout(content, wordsH, history.length ? { titled, bare } : null);
    compactHeader(this, layout.shell, { title: 'Draft', gold: this.saveData.gold, onBack: leave });
    new Toast(this, { rail: { right: layout.column.x + layout.column.width, top: layout.column.y, width: layout.column.width } });
    if (layout.records) this.buildRecordStrip(layout, bare, history);
    if (run) this.buildRunning(layout, run);
    else this.buildChoice(layout);
  }

  /** No run: a tile to choose each draft by. */
  private buildChoice(layout: DraftHubLayout): void {
    const premium = premiumEntryStatus(this.saveData, todayString());
    const tile = (i: number, mode: DraftMode, tag?: DraftTileTag): DraftTile =>
      this.draftTile(mode, layout.tiles[i], DRAFT_TILE_ART[mode], draftFacts(mode), tag, () => this.pickMode(mode));
    const tiles = [
      tile(0, 'free'),
      tile(1, 'premium', { text: premium.allowed ? `${premium.remaining} left this week` : 'None left this week', on: premium.allowed }),
    ];
    // One size for both drafts, so choosing the other never resizes the words.
    const limit = layout.foot.y - COMPACT.gap;
    const fit = COLUMN_FITS.find((candidate) => DRAFT_MODES.every((mode) => {
      const terms = this.buildTerms(layout, mode, candidate);
      terms.layer.destroy();
      return terms.bottom <= limit;
    })) ?? 'terms';
    this.choice = { layout, tiles, fit, column: null };
    this.pickMode(this.mode);
  }

  /** A run in progress: its own tile says where it stands, and the other waits. */
  private buildRunning(layout: DraftHubLayout, run: LimitedRun): void {
    const mode: DraftMode = run.premium ? 'premium' : 'free';
    const rival = nextRival(run);
    DRAFT_MODES.forEach((each, i) => {
      const own = each === mode;
      const tile = this.draftTile(each, layout.tiles[i], own && rival ? rival.portraitCardId : DRAFT_TILE_ART[each],
        own ? runFacts(run) : draftFacts(each), own ? { text: 'In progress', on: true } : { text: 'Finish your draft first', on: false });
      this.paintTile(tile, own);
    });
    const limit = layout.retire.y - COMPACT.gap;
    const steps = this.buildRunSteps(layout, mode, RUN_STEP[run.status], limit);
    this.retireHides = steps.visible ? steps : null;
    this.retireWarning = this.buildRetireWarning(layout, retireConsequence(run), limit);
    this.retireBtn = compactButton(this, layout.retire, 'Retire run', { variant: 'danger', onTap: (pointer) => this.retireRun(pointer) });
    compactButton(this, layout.foot, sentenceCase(primaryActionLabel(run)), { variant: 'primary', onTap: () => this.continueRun(run) });
  }

  /** One draft as a tile: its painting, its name and three facts, and a tag in its corner. `onPick` makes it a choice. */
  private draftTile(mode: DraftMode, rect: Rect, artCardId: string, facts: readonly DraftFact[], tag?: DraftTileTag, onPick?: () => void): DraftTile {
    const type = theme.compactType;
    const pad = LIMITED_COMPACT.tilePad;
    this.add.graphics().fillStyle(theme.graphics.panelFill, 1).fillRoundedRect(rect.x, rect.y, rect.width, rect.height, theme.radius.panel);
    let art: Phaser.GameObjects.Image | null = null;
    try {
      // On a phone's short tile the words reach higher, so the crop drops and the face sits above them.
      art = addPortraitArt(this, 0, 0, artCardId, (image) => coverFitImage(image, rect, rect.width > rect.height ? -0.3 : 0));
      if (art) clipToRoundedRect(this, rect, theme.radius.panel, [art]);
    } catch {
      // the plate stands in for missing art
    }
    const words: Phaser.GameObjects.Text[] = [];
    const labels = facts.map(([label]) => this.add.text(rect.x + pad, 0, label, {
      fontFamily: theme.fonts.ui, fontSize: `${type.body}px`, color: theme.colors.body,
    }).setOrigin(0, 1));
    const valueX = rect.x + pad + Math.max(...labels.map((label) => label.width)) + pad;
    let y = rect.y + rect.height - pad;
    for (let i = facts.length - 1; i >= 0; i--) {
      labels[i].setY(y);
      const value = this.add.text(valueX, y, facts[i][1], {
        fontFamily: theme.fonts.ui, fontSize: `${type.body}px`, fontStyle: theme.weight.w700, color: theme.colors.heading,
      }).setOrigin(0, 1);
      const room = rect.x + rect.width - pad - valueX;
      const short = facts[i][2];
      if (short && value.width > room) value.setText(short);
      if (value.width > room) value.setFontSize(type.label);
      ellipsizeText(value, room);
      words.push(labels[i], value);
      y -= value.height + 4;
    }
    const title = this.add.text(rect.x + pad, y - 4, DRAFT_NAME[mode], {
      fontFamily: theme.fonts.display, fontSize: `${type.h1}px`, fontStyle: theme.weight.w700, color: theme.colors.heading,
    }).setOrigin(0, 1);
    ellipsizeText(title, rect.width - 2 * pad);
    words.push(title);
    // The fade starts well over the name, so it is dark enough behind it on any art.
    const from = Math.max(0, Math.min(0.5, (title.y - title.height - 88 - rect.y) / rect.height));
    const scrim = compactScrim(this, rect, from);
    clipToRoundedRect(this, rect, theme.radius.panel, [scrim]);
    for (const word of words) this.children.bringToTop(word);
    if (tag) compactChip(this, rect.x + pad, rect.y + pad, tag.text, tag.on ? theme.colors.gold : theme.colors.body);
    const wash = this.add.graphics();
    const tile: DraftTile = { mode, rect, art, outline: this.add.graphics() };
    if (!onPick) return tile;
    const zone = this.add.zone(rect.x + rect.width / 2, rect.y + rect.height / 2, rect.width, rect.height).setInteractive({ useHandCursor: true });
    bindPointerState(zone, (state) => {
      wash.clear();
      if (state !== 'idle' && this.mode !== mode) wash.fillStyle(0xffffff, 0.06).fillRoundedRect(rect.x, rect.y, rect.width, rect.height, theme.radius.panel);
    });
    bindTapButton(this, zone, () => { if (this.mode !== mode) onPick(); });
    return tile;
  }

  /** The chosen or running draft in gold, the other set back. */
  private paintTile({ art, outline, rect }: DraftTile, chosen: boolean): void {
    art?.setAlpha(chosen ? 1 : 0.7);
    outline.clear();
    if (chosen) drawChosenTile(outline, rect);
    else outline.lineStyle(theme.control.borderWidth, theme.graphics.panelStroke, 1).strokeRoundedRect(rect.x, rect.y, rect.width, rect.height, theme.radius.panel);
  }

  /** Choose a draft: its tile takes the gold outline and the column its terms and button. */
  private pickMode(mode: DraftMode): void {
    const choice = this.choice;
    if (!choice) return;
    this.mode = mode;
    for (const tile of choice.tiles) this.paintTile(tile, tile.mode === mode);
    choice.column?.destroy();
    const { layer } = this.buildTerms(choice.layout, mode, choice.fit);
    const start = compactButton(this, choice.layout.foot, mode === 'free' ? 'Start Free Draft' : `Start Premium · ${goldPrice(ECONOMY.premiumDraftEntry)}`, {
      variant: 'primary', onTap: () => (mode === 'free' ? this.startFree() : this.askPremium()),
    });
    if (mode === 'premium' && (!premiumEntryStatus(this.saveData, todayString()).allowed || this.saveData.gold < ECONOMY.premiumDraftEntry)) start.setEnabled(false);
    layer.add(start.container);
    choice.column = layer;
  }

  /** How a draft goes, step by step, and what it adds, on the column's plate. Returns the plate's foot. */
  private buildTerms(layout: DraftHubLayout, mode: DraftMode, fit: ColumnFit): BuiltColumn {
    const size = fit === 'full' ? theme.compactType.body : theme.compactType.label;
    const gap = fit === 'full' ? COMPACT.gap : 6;
    const column = this.openColumn(layout.column, DRAFT_NAME[mode], size, gap);
    if (fit !== 'terms') {
      const steps = fit === 'brief' ? DRAFT_STEPS : [
        `${DRAFT_STEPS[0]} from packs. Seven rivals pick too.`,
        `${DRAFT_STEPS[1]}. You get 10 lands for it.`,
        `${DRAFT_STEPS[2]}, even if you lose one.`,
      ];
      steps.forEach((step, i) => column.row({ number: i + 1 }, step, theme.colors.body));
      column.rule();
    }
    if (mode === 'free') column.add((layer, x, y, width) => this.payLadder(layer, x, y, width));
    else {
      const { allowed, remaining, resetsInDays } = premiumEntryStatus(this.saveData, todayString());
      const short = ECONOMY.premiumDraftEntry - this.saveData.gold;
      const reset = `New entries in ${resetsInDays} ${resetsInDays === 1 ? 'day' : 'days'}.`;
      if (allowed) column.row({ icon: 'cards' }, 'The cards are yours once the last pick is made.', theme.colors.body);
      if (!allowed) column.row({ icon: 'hourglass' }, reset, theme.colors.danger);
      else if (short > 0) column.row({ icon: 'info' }, `You need ${formatGold(short)} more.`, theme.colors.danger);
      else if (remaining < ECONOMY.premiumWeeklyCap) column.row({ icon: 'hourglass' }, reset, theme.colors.body);
    }
    return column.close();
  }

  /** Build `forms` in turn, the roomiest first, until one ends by `limit`. The last one stands whether it does or not. */
  private firstFitting<T>(forms: readonly [T, ...T[]], limit: number, build: (form: T) => BuiltColumn): BuiltColumn {
    let built = build(forms[0]);
    for (const form of forms.slice(1)) {
      if (built.bottom <= limit) break;
      built.layer.destroy();
      built = build(form);
    }
    return built;
  }

  /** The three steps, the done ones checked and the current one in gold. */
  private buildRunSteps(layout: DraftHubLayout, mode: DraftMode, current: number, limit: number): Phaser.GameObjects.Container {
    const { body, label } = theme.compactType;
    const { layer, bottom } = this.firstFitting([body, label], limit, (size) => {
      const column = this.openColumn(layout.column, DRAFT_NAME[mode], size, 6);
      DRAFT_STEPS.forEach((step, i) => {
        if (i < current) column.row({ icon: 'check' }, step, theme.colors.success);
        else column.row({ number: i + 1 }, step, i === current ? theme.colors.gold : theme.colors.muted);
      });
      return column.close();
    });
    // The shortest phone at the largest text has no room for them; the tile says where the run stands.
    return layer.setVisible(bottom <= limit);
  }

  /** What the second Retire press loses, in the steps' place. */
  private buildRetireWarning(layout: DraftHubLayout, text: string, limit: number): Phaser.GameObjects.Container {
    const { body, label } = theme.compactType;
    return this.firstFitting<{ title: string | null; size: number }>([{ title: 'Retire run?', size: body }, { title: null, size: body }, { title: null, size: label }], limit, ({ title, size }) => {
      const column = this.openColumn(layout.column, title, size, 6);
      column.row({ icon: 'warning' }, text, theme.colors.danger);
      return column.close();
    }).layer.setVisible(false);
  }

  /** The column's plate, filled from the top down: a gold heading, rows behind a numbered ring or an icon, a rule. */
  private openColumn(col: Rect, heading: string | null, size: number, gap: number): DraftColumn {
    const type = theme.compactType;
    const pad = LIMITED_COMPACT.pad;
    const x = col.x + pad;
    const width = col.width - 2 * pad;
    const badge = Math.round(size * 1.35);
    const layer = this.add.container(0, 0);
    let y = col.y + pad;
    if (heading) {
      const name = this.add.text(x, y, heading, {
        fontFamily: theme.fonts.display, fontSize: `${type.h2}px`, fontStyle: theme.weight.w700, color: theme.colors.gold,
      });
      layer.add(name);
      y += name.height + COMPACT.gap;
    }
    return {
      row: (mark, text, color) => {
        const words = this.add.text(x + badge + 8, y, text, {
          fontFamily: theme.fonts.ui, fontSize: `${size}px`, color, wordWrap: { width: width - badge - 8 }, lineSpacing: 2,
        });
        const cx = x + badge / 2;
        const cy = y + this.lineHeight(size) / 2;
        if ('icon' in mark) {
          const side = uiIconSize(size);
          layer.add(this.add.image(cx, cy, bakeUiIcon(this, mark.icon)).setDisplaySize(side, side).setTint(colorInt(color)));
        } else {
          const ring = color === theme.colors.muted ? color : theme.colors.gold;
          layer.add([
            this.add.graphics().lineStyle(1.5, colorInt(ring), 0.9).strokeCircle(cx, cy, badge / 2 - 1),
            this.add.text(cx, cy, `${mark.number}`, {
              fontFamily: theme.fonts.ui, fontSize: `${type.label}px`, fontStyle: theme.weight.w700, color: ring,
            }).setOrigin(0.5),
          ]);
        }
        layer.add(words);
        y += Math.max(badge, words.height) + gap;
      },
      rule: () => {
        layer.add(this.add.graphics().lineStyle(1, theme.graphics.panelStroke, 1).lineBetween(x, y, x + width, y));
        y += gap + 2;
      },
      add: (build) => { y = build(layer, x, y, width) + gap; },
      close: () => {
        const bottom = y - gap + pad;
        const plate = this.add.graphics();
        drawPanel(plate, { x: col.x, y: col.y, width: col.width, height: bottom - col.y });
        layer.addAt(plate, 0);
        return { layer, bottom };
      },
    };
  }

  /** The Free Draft's gold by matches won, straight from the pay table. Returns its bottom edge. */
  private payLadder(layer: Phaser.GameObjects.Container, x: number, y: number, width: number): number {
    const type = theme.compactType;
    const head = this.add.text(x, y, 'Gold for matches won', { fontFamily: theme.fonts.ui, fontSize: `${type.label}px`, color: theme.colors.muted });
    layer.add(head);
    const top = y + head.height + 4;
    const table = ECONOMY.limitedRunGold;
    const w = width / table.length;
    let bottom = top;
    table.forEach((gold, wins) => {
      const cx = x + w * (wins + 0.5);
      const count = this.add.text(cx, top, `${wins}`, { fontFamily: theme.fonts.ui, fontSize: `${type.label}px`, color: theme.colors.body }).setOrigin(0.5, 0);
      const pays = this.add.text(cx, top + count.height + 1, formatCount(gold), {
        fontFamily: theme.fonts.ui, fontSize: `${type.body}px`, fontStyle: theme.weight.w700, color: theme.colors.gold,
      }).setOrigin(0.5, 0);
      layer.add([count, pays]);
      if (wins) layer.add(this.add.graphics().lineStyle(1, theme.graphics.panelStroke, 1).lineBetween(x + w * wins, top + 2, x + w * wins, pays.y + pays.height - 2));
      bottom = pays.y + pays.height;
    });
    return bottom;
  }

  /** Finished drafts, newest first, up to four to a row; more than one row scrolls. */
  private buildRecordStrip(layout: DraftHubLayout, rowH: number, history: readonly LimitedHistoryEntry[]): void {
    const box = layout.records;
    if (!box) return;
    const type = theme.compactType;
    const L = LIMITED_COMPACT;
    let list = box;
    if (layout.recordsTitled) {
      drawPanel(this.add.graphics(), box);
      const title = this.add.text(box.x + L.pad, box.y + L.pad, 'Finished Drafts', {
        fontFamily: theme.fonts.display, fontSize: `${type.h2}px`, fontStyle: theme.weight.w700, color: theme.colors.heading,
      });
      this.add.text(box.x + box.width - L.pad, title.y + title.height / 2, `Best: ${this.saveData.limited.bestDraftWins} of 3 wins`, {
        fontFamily: theme.fonts.ui, fontSize: `${type.label}px`, fontStyle: theme.weight.w700, color: theme.colors.gold,
      }).setOrigin(1, 0.5);
      list = { x: box.x + L.pad, y: title.y + title.height + COMPACT.gap, width: box.width - 2 * L.pad, height: rowH };
    }
    const entries = history.map((entry) => ({
      score: this.add.text(0, 0, `${entry.wins}-${entry.losses}`, {
        fontFamily: theme.fonts.display, fontSize: `${type.h2}px`, fontStyle: theme.weight.w700, color: entry.wins === 3 ? theme.colors.gold : theme.colors.heading,
      }).setOrigin(0, 0.5),
      paid: this.add.text(0, 0, entry.premium ? 'Premium' : `+${formatGold(entry.rewardGold)}`, {
        fontFamily: theme.fonts.ui, fontSize: `${type.label}px`, fontStyle: theme.weight.w700, color: theme.colors.body,
      }).setOrigin(0, 1),
      colors: this.add.text(0, 0, DRAFT_COLORS_LABEL[entry.deckStyle], {
        fontFamily: theme.fonts.ui, fontSize: `${type.label}px`, color: theme.colors.muted,
      }).setOrigin(0, 0),
    }));
    const textX = L.pad + Math.max(...entries.map((e) => e.score.width)) + 10;
    const minW = textX + Math.max(...entries.map((e) => Math.max(e.paid.width, e.colors.width))) + COMPACT.gap;
    const many = history.length > draftRecordColumns(list.width, minW).columns;
    // More than one row: the plates sit clear of the scroll thumb.
    const { columns, w } = draftRecordColumns(list.width - (many ? 10 : 0), minW);
    const rows = this.add.container(0, list.y);
    entries.forEach(({ score, paid, colors }, i) => {
      const x = list.x + (i % columns) * (w + COMPACT.gap);
      const top = Math.floor(i / columns) * (rowH + L.rowGap);
      const cy = top + rowH / 2;
      score.setPosition(x + L.pad, cy);
      paid.setPosition(x + textX, cy);
      colors.setPosition(x + textX, cy);
      rows.add([this.add.graphics().fillStyle(theme.graphics.rowFill, theme.alpha.chrome).fillRoundedRect(x, top, w, rowH, theme.radius.panel)
        .lineStyle(1, theme.graphics.panelStroke, theme.alpha.subtle).strokeRoundedRect(x, top, w, rowH, theme.radius.panel), score, paid, colors]);
    });
    const pitch = rowH + L.rowGap;
    bindMenuScroll(this, rows, list, Math.ceil(history.length / columns) * pitch - L.rowGap, () => false, [], pitch);
  }

  /** One line's height at a compact size (measured once per size). */
  private lineHeight(size: number, fontFamily: string = theme.fonts.ui): number {
    const probe = this.add.text(0, 0, 'Ag', { fontFamily, fontSize: `${size}px` });
    const h = probe.height;
    probe.destroy();
    return h;
  }

  /** Fixtures never reach storage. */
  private persist(): void {
    if (!this.fixture) Services.save.flush();
  }
  private continueRun(run: LimitedRun): void {
    if (this.fixture) return;
    if (run.status === 'draft') this.scene.start('LimitedDraft');
    else if (run.status === 'build') {
      const entry: LimitedBuilderEntry = this.premiumGrant ? { premiumGrant: this.premiumGrant } : {};
      this.scene.start('LimitedDeckBuilder', entry);
    }
    else {
      const launch = limitedDuelData(run);
      startDuel(this, launch, () => this.scene.start('Duel', launch));
    }
  }
  private retireRun(pointer?: Phaser.Input.Pointer): void {
    if (this.saveData.settings.confirmDestructive && !this.retireArmed) {
      this.armRetire(pointer?.wasTouch ?? isTouchDevice());
      return;
    }
    if (this.fixture) return;
    this.retireDisarm?.remove(false);
    this.retireDisarm = null;
    // Retiring the draft drops the match it was in the middle of.
    const run = this.saveData.limited.activeRun;
    if (run && savedMatch(run)) Services.savedDuel.callOff();
    this.saveData.limited.activeRun = null;
    this.persist();
    this.scene.restart();
  }
  /** First press: name the loss, then stand down after a few seconds unanswered. */
  private armRetire(touch: boolean): void {
    this.retireArmed = true;
    this.retireBtn?.setLabel(`${pressVerb(touch)} again to retire`);
    this.retireBtn?.setVariant('danger');
    this.retireHides?.setVisible(false);
    this.retireWarning?.setVisible(true);
    this.retireDisarm?.remove(false);
    this.retireDisarm = this.time.delayedCall(RETIRE_ARM_MS, () => this.disarmRetire());
  }
  private disarmRetire(): void {
    this.retireDisarm = null;
    this.retireArmed = false;
    if (this.retireBtn?.container.active) this.retireBtn.setLabel(this.compact ? 'Retire run' : 'Retire Run');
    if (this.retireHides?.active) this.retireHides.setVisible(true);
    if (this.retireWarning?.active) this.retireWarning.setVisible(false);
  }
  private button(
    x: number,
    y: number,
    label: string,
    variant: 'primary' | 'ghost' | 'danger',
    onTap: (pointer: Phaser.Input.Pointer) => void,
    disabled = false,
  ): ThemedButton {
    return themedButton(this, x, y, label, { variant, minWidth: CTA_W, enabled: !disabled, onTap });
  }
  private title(
    x: number,
    y: number,
    text: string,
    color: string = theme.colors.heading,
    size: number = theme.type.h2,
  ): Phaser.GameObjects.Text {
    return this.text(x, y, text, size, color, undefined, theme.fonts.display);
  }
  private text(
    x: number,
    y: number,
    text: string,
    size: number,
    color: string,
    fontStyle?: string,
    fontFamily: string = theme.fonts.ui,
  ): Phaser.GameObjects.Text {
    return this.add
      .text(x, y, text, { fontFamily, fontSize: `${size}px`, color, fontStyle })
      .setOrigin(0, 0.5);
  }
}

/**
 * What the second Retire press loses. A Premium run's entry fee is not
 * refunded, and before the draft completes its picks have not reached the
 * collection yet (grantPremiumDraftPool runs at completion), so they go too.
 */
function retireConsequence(run: LimitedRun): string {
  if (!run.premium) return 'You lose this pool, deck and gold payout.';
  const fee = formatGold(ECONOMY.premiumDraftEntry);
  return run.status === 'draft'
    ? `You lose the ${fee} fee and your picks so far.`
    : `You lose the ${fee} fee. You keep your drafted cards.`;
}
/** Draft runs roll a hidden seed at start — the run stays reproducible internally, but seed sharing is a gauntlet-only affordance. */
function freshRunSeed(): number {
  return clampLimitedSeed(Math.floor(Math.random() * 2 ** 31));
}

/**
 * What a Free Draft pays, from the table itself: `limitedRunGold[wins]`, paid
 * once, after the third match (`applyLimitedMatchResult`). A Premium Draft
 * pays none of it; its entry fee buys the picks instead.
 */
function freeDraftPayoutCopy(): string {
  return `Pays ${freeDraftPayRange()} after three matches. More wins pay more.`;
}

function draftModeLabel(run: { premium?: boolean }): string {
  return run.premium ? 'Premium Draft' : 'Draft';
}

function premiumAllowanceCopy(
  status: { allowed: boolean; remaining: number; resetsInDays: number },
  runActive: boolean,
  unaffordable: boolean,
): string {
  if (!status.allowed) return `Weekly limit · Resets in ${status.resetsInDays} ${status.resetsInDays === 1 ? 'day' : 'days'}`;
  if (runActive) return 'Finish active run first';
  if (unaffordable) return `Not enough gold · ${status.remaining} left this week`;
  return `${status.remaining} left this week`;
}

/** A finished draft's colours, short enough for its plate. */
const DRAFT_COLORS_LABEL: Record<LimitedHistoryEntry['deckStyle'], string> = { mono: '1 color', dual: '2 colors', other: '3+ colors' };

/** What a draft costs, pays and lets the player keep: the three facts the two are compared on. */
function draftFacts(mode: DraftMode): readonly DraftFact[] {
  return mode === 'free'
    ? [['Costs', 'Nothing'], ['Pays', freeDraftPayRange(), freeDraftPayRange('–')], ['You keep', 'No cards']]
    : [['Costs', formatGold(ECONOMY.premiumDraftEntry)], ['Pays', 'No gold'], ['You keep', `All ${DRAFT_PICKS} cards`]];
}

/** Where a run stands. */
function runFacts(run: LimitedRun): readonly DraftFact[] {
  if (run.status === 'draft') {
    return [['Pack', `${(run.draft?.packIndex ?? 0) + 1} of ${DRAFT_PACKS}`], ['Pick', `${(run.draft?.pickIndex ?? 0) + 1} of ${ECONOMY.limitedPackSize}`],
      ['You have', cardCount(run.draft?.picks[0]?.length ?? 0)]];
  }
  if (run.status === 'build') {
    return [['Next', 'Build deck'], ['Deck', `${run.deck.length} of ${LIMITED_DECK_SIZE} cards`], ['You have', cardCount(run.pool.length)]];
  }
  return [['Next', `Match ${run.matchIndex + 1} of 3`], ['Rival', nextRival(run)?.name ?? 'Unknown'], ['So far', `${run.wins} won, ${run.losses} lost`]];
}

function cardCount(count: number): string {
  return `${count} ${count === 1 ? 'card' : 'cards'}`;
}

/** The seated persona the next match is against, while matches are being played. */
function nextRival(run: LimitedRun): ReturnType<typeof draftPersonaById> {
  return run.status === 'matches' ? draftPersonaById(run.draft?.personaIds[run.matchIndex + 1] ?? '') : null;
}

function drawPanel(g: Phaser.GameObjects.Graphics, r: Rect): void {
  g.fillStyle(theme.graphics.panelFill, theme.alpha.panel).fillRoundedRect(r.x, r.y, r.width, r.height, theme.radius.panel)
    .lineStyle(theme.control.borderWidth, theme.graphics.panelStroke, theme.alpha.chrome).strokeRoundedRect(r.x, r.y, r.width, r.height, theme.radius.panel);
}

/** "40 to 300 gold", from the pay table; a dash for `to` where that is too long. */
function freeDraftPayRange(to = ' to '): string {
  const table = ECONOMY.limitedRunGold;
  return `${formatCount(table[0])}${to}${formatGold(table[table.length - 1])}`;
}

/** "Continue Match" as the compact layout writes it: "Continue match". */
function sentenceCase(label: string): string {
  return label.charAt(0) + label.slice(1).toLowerCase();
}

function primaryActionLabel(run: LimitedRun): string {
  return run.status === 'draft'
    ? 'Resume Draft'
    : run.status === 'build'
      ? 'Build Deck'
      : savedMatch(run)
        ? RESUME_DUEL_LABEL
        : 'Continue Match';
}

/** The run's match is under way, saved mid-duel. */
function savedMatch(run: LimitedRun): boolean {
  return run.status === 'matches' && Services.savedDuel.current?.launch.limited?.runId === run.id;
}
