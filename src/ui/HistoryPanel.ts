import Phaser from 'phaser';
import { bindTapButton, inflateHitArea } from '../platform/gestures';
import { colorInt, theme } from './theme';
import { duelPanelAlpha, duelPanelType, historyPanelPages, historyReadingOrder } from './duelPanelPresentation';
import { pager, sceneHasOpenModal } from './themeWidgets';

// Design-space constants, NOT scene.scale (= game size = 1280k×720k under
// render scale; the camera shows the 1280×720 design window — see
// src/platform/renderScale.ts and DuelScene.buildZones). Identical at k=1.
const DESIGN_W = 1280;
const DESIGN_H = 720;

const PANEL_W = 300;
const TAB_W = 30;
const TAB_H = 120;
const MAX_LINES = 200;
/** Extra air over a turn's heading, except at the top of a page. */
const HEADING_GAP = 8;
/** A trackpad sends a burst of wheel events: one page per burst. */
const WHEEL_PAGE_MS = 180;
/** Top of the log rows, below the title + hairline rule. */
const LOG_TOP = 106;
/** One logged line. A cardId makes its row tappable, and a heading opens a turn. */
interface HistoryEntry {
  text: string;
  cardId?: string;
  heading?: boolean;
  /** The drawn row's height, measured the first time the panel needs it. */
  height?: number;
}
/** Depth: above the board (arrows 50 / cards 10–55) but below modal overlays (>=100). */
const DEPTH = theme.depth.history;

// Slide geometry. Closed: the panel body sits fully off-screen to the right,
// only the tab (which pokes out to the LEFT of the panel's left edge) is
// visible. Open: the panel's left edge lands at DESIGN_W - PANEL_W.
const OPEN_X = DESIGN_W - PANEL_W;
const CLOSED_X = DESIGN_W;

/**
 * Move-history slide-out for the duel screen.
 *
 * A vertical "History" tab is pinned to the right edge of the 1280×720 design
 * space. Tapping the tab slides a translucent log panel in from the right;
 * tapping again slides it away. At rest only the tab shows, so the board stays
 * unobstructed. The whole thing lives in one Container translated along X: the
 * tab is parented at a NEGATIVE local x so it always juts out to the left of the
 * panel body and stays on-screen while the body is docked off the right edge.
 *
 * The newest turn is at the top, each turn's lines (newest first) under its
 * heading; the last 200 lines are kept. Entries are wrapped to the panel width. Style follows the duel HUD (Inter body, Cinzel title/tab,
 * the #cbc2e0 / #8b80b0 / #ffd88a palette, resolution 2).
 *
 * Known traps honored (playbook §11):
 * - the slide tween's onComplete guards `.active` (a scene re-render / shutdown
 *   can destroy the container mid-tween);
 * - the tab is a plain (unscaled) Text made interactive directly, then
 *   inflated to a ≥90px touch target — no setInteractive on a scaled Container;
 * - bindTapButton gives mouse+touch parity (mouse pointerup + touch tap).
 */
export class HistoryPanel {
  private readonly scene: Phaser.Scene;
  /** Whole widget; its X is tweened between OPEN_X and CLOSED_X. */
  private readonly container: Phaser.GameObjects.Container;
  /** The interactive tab (exposed via `tab` so a scene's ModalGuard can deaden it). */
  private readonly tabLabel: Phaser.GameObjects.Text;
  /** Newest first, as logged. */
  private readonly entries: HistoryEntry[] = [];
  /** The entries as the panel lists them (historyReadingOrder), laid out into `pages`. */
  private listed: HistoryEntry[] = [];
  /** The open page's Text rows only: a long duel's log is mostly off-page. */
  private readonly rows: Phaser.GameObjects.Text[] = [];
  /** Invoked with a row's cardId on tap — the scene shows the card. */
  private readonly onCardTap?: (cardId: string) => void;
  private slideTween: Phaser.Tweens.Tween | null = null;
  private open = false;
  private page = 0;
  private readonly logTop: number;
  private readonly title: Phaser.GameObjects.Text;
  private pageControl: ReturnType<typeof pager> | null = null;
  private pages: ReturnType<typeof historyPanelPages> = [[]];
  private wheeledAt = 0;

  constructor(scene: Phaser.Scene, onCardTap?: (cardId: string) => void) {
    this.scene = scene;
    this.onCardTap = onCardTap;

    // Panel body: a semi-transparent dark plate docked to the panel's right
    // portion (drawn in container-local space, left edge at local x=0).
    const bg = scene.add.graphics();
    bg.fillStyle(theme.graphics.panelFill, 1);
    bg.fillRoundedRect(0, 40, PANEL_W, DESIGN_H - 80, 10);
    bg.lineStyle(1, theme.graphics.panelStroke, 1);
    bg.strokeRoundedRect(0, 40, PANEL_W, DESIGN_H - 80, 10);

    // Click blocker: the 1a layout parks the smart button / End turn /
    // Concede cluster under the OPEN panel's footprint, and Phaser hit-tests
    // only interactive objects — a bare Graphics plate would let taps fall
    // through to the invisible controls beneath (a stray tap on the plate
    // could submit "Skip combat"). An invisible interactive rect over the
    // body swallows them; it rides the container, so when the panel is
    // closed (x ≥ 1280) the rect sits fully off-canvas and intercepts
    // nothing. Modal overlays (depth ≥100 with their own full-screen dims)
    // still sit above it.
    const blocker = scene.add
      .rectangle(PANEL_W / 2, DESIGN_H / 2, PANEL_W, DESIGN_H - 80, theme.graphics.dim, 0)
      .setInteractive();

    const title = scene.add
      .text(20, 58, 'History', {
        fontFamily: theme.fonts.display,
        fontSize: `${theme.type.h2}px`,
        color: theme.colors.gold,
        resolution: 2,
      })
      .setOrigin(0, 0);
    this.title = title.setVisible(false);
    this.logTop = Math.max(LOG_TOP, title.y + title.height + 18);
    // Gold hairline under the title, HUD-style.
    const rule = scene.add.graphics();
    rule.fillStyle(colorInt(theme.colors.gold), 0.55);
    rule.fillRect(20, 92, PANEL_W - 40, 1);

    // The tab: a vertical "History" strip pinned to the LEFT of the panel body
    // (negative local x) so it stays on-screen when the body is docked off the
    // right edge. Rotated -90° reads bottom-to-top. Made interactive directly
    // (plain Text, unscaled), then inflated for a ≥90px touch target.
    const tabBg = scene.add.graphics();
    tabBg.fillStyle(theme.graphics.rowFillActive, duelPanelAlpha(0.95));
    tabBg.fillRoundedRect(-TAB_W, (DESIGN_H - TAB_H) / 2, TAB_W, TAB_H, { tl: 8, bl: 8, tr: 0, br: 0 });
    tabBg.lineStyle(1, theme.graphics.panelStroke, 1);
    tabBg.strokeRoundedRect(-TAB_W, (DESIGN_H - TAB_H) / 2, TAB_W, TAB_H, { tl: 8, bl: 8, tr: 0, br: 0 });

    this.tabLabel = scene.add
      .text(-TAB_W / 2, DESIGN_H / 2, 'History', {
        fontFamily: theme.fonts.display,
        fontSize: `${theme.type.label}px`,
        color: theme.colors.gold,
        resolution: 2,
      })
      .setOrigin(0.5)
      .setAngle(-90)
      .setInteractive({ useHandCursor: true });
    // The rotated label's own glyph box is the hit area; inflate to cover the
    // full tab strip and clear the 90px touch floor (angle doesn't affect the
    // local-space rect Phaser hit-tests against).
    inflateHitArea(this.tabLabel, TAB_H, TAB_W < 90 ? 90 : TAB_W);
    bindTapButton(scene, this.tabLabel, () => this.toggle());

    this.container = scene.add
      .container(CLOSED_X, 0, [bg, blocker, title, rule, tabBg, this.tabLabel])
      .setDepth(DEPTH).setData('a11yArea', { x: OPEN_X - TAB_W, y: 40, width: PANEL_W + TAB_W, height: DESIGN_H - 80 });
    this.tabLabel.setData('a11yArea', { x: 0, y: 0, width: DESIGN_W, height: DESIGN_H });
    this.scene.input.on('wheel', this.onWheel, this);

    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
  }

  /** The interactive tab — hand this to a scene's ModalGuard so overlays can
   *  deaden the slide-out while a modal decision has focus. */
  get tab(): Phaser.GameObjects.GameObject {
    return this.tabLabel;
  }

  /** The lines, newest first (the phone Duel lists them in its command column). */
  get lines(): readonly { text: string; cardId?: string; heading?: boolean }[] {
    return this.entries;
  }

  /** Add a move (newest); keeps the last 200 lines. A cardId makes the row
   *  tappable (routes to onCardTap so the scene can show the card), and
   *  `heading` marks the line that opens a turn. */
  push(entry: string, cardId?: string, heading = false): void {
    this.entries.unshift({ text: entry, cardId, heading });
    if (this.entries.length > MAX_LINES) this.entries.length = MAX_LINES;
    this.render();
  }

  /** Drop all history. */
  clear(): void {
    this.entries.length = 0;
    this.page = 0;
    this.render();
  }

  /**
   * One Text per entry (needed so a card row can be its own hit target). Rows
   * with a cardId read slightly brighter, recolor on hover, and tap through
   * onCardTap; plain rows are inert. Row hit areas are the glyph bounds (a
   * dense secondary log, so the 90px control floor doesn't apply — that's for
   * primary buttons; inflating here would overlap adjacent rows).
   */
  private buildRow(e: HistoryEntry): Phaser.GameObjects.Text {
    const tappable = !!e.cardId && !!this.onCardTap;
    const row = this.scene.add
      .text(20, 0, e.text, {
        fontFamily: e.heading ? theme.fonts.display : theme.fonts.ui,
        fontStyle: e.heading ? theme.weight.w700 : 'normal',
        fontSize: `${duelPanelType().history + (e.heading ? 2 : 0)}px`,
        color: e.heading ? theme.colors.gold : tappable ? theme.colors.heading : theme.colors.body,
        lineSpacing: 2,
        wordWrap: { width: PANEL_W - 40, useAdvancedWrap: true },
        resolution: 2,
      })
      .setOrigin(0, 0).setData('a11yFullText', e.text).setData('a11yTextWidth', PANEL_W - 40)
      .setData('a11yArea', { x: OPEN_X, y: 40, width: PANEL_W, height: DESIGN_H - 80 });
    if (tappable) {
      row.setInteractive({ useHandCursor: true });
      row.on('pointerover', (p: Phaser.Input.Pointer) => {
        if (!p.wasTouch) row.setColor(theme.colors.goldHover);
      });
      row.on('pointerout', (p: Phaser.Input.Pointer) => {
        if (!p.wasTouch) row.setColor(theme.colors.heading);
      });
      bindTapButton(this.scene, row, () => this.onCardTap!(e.cardId!));
    }
    return row;
  }

  /** Lay the log out into pages and draw the current one. A closed panel draws nothing until it opens. */
  private render(): void {
    if (!this.container.active) return;
    this.pageControl?.container.destroy();
    this.pageControl = null;
    this.listed = this.open ? historyReadingOrder(this.entries) : [];
    const heights = this.listed.map((entry) => {
      if (entry.height === undefined) {
        const row = this.buildRow(entry);
        entry.height = row.height + (entry.heading ? HEADING_GAP : 0);
        row.destroy();
      }
      return entry.height;
    });
    const heading = (index: number): boolean => this.listed[index].heading === true;
    this.pages = historyPanelPages(heights, this.logTop, undefined, heading);
    if (this.pages.length > 1) {
      this.pages = historyPanelPages(heights, this.logTop, 620, heading);
      this.pageControl = pager(this.scene, PANEL_W / 2 - 44, 652, this.page, this.pages.length,
        next => { this.page = next; this.placePage(); });
      this.container.add(this.pageControl.container);
      for (const label of [this.pageControl.previous, this.pageControl.next, this.pageControl.label])
        label.setData('a11yArea', { x: OPEN_X, y: 40, width: PANEL_W, height: DESIGN_H - 80 });
    }
    this.placePage();
  }

  private placePage(): void {
    this.page = Math.max(0, Math.min(this.pages.length - 1, this.page));
    for (const row of this.rows) row.destroy();
    this.rows.length = 0;
    const rows = this.pages[this.page];
    // A heading at the top of the page needs no space over it.
    const lift = this.listed[rows[0]?.index]?.heading ? HEADING_GAP : 0;
    rows.forEach(({ index, y }) => {
      const entry = this.listed[index];
      const row = this.buildRow(entry).setY(y - lift + (entry.heading ? HEADING_GAP : 0));
      this.container.add(row);
      this.rows.push(row);
    });
    this.title.setVisible(this.open);
    this.pageControl?.refresh(this.page, this.pages.length);
    this.container.setData('a11ySurface', { x: this.open ? OPEN_X : CLOSED_X, y: 40, width: PANEL_W, height: DESIGN_H - 80 });
  }

  private onWheel(pointer: Phaser.Input.Pointer, _over: unknown, _dx: number, dy: number): void {
    // Custom duel choices use ModalGuard rather than modalShell. Its disabled
    // tab is the shared signal that this panel must not react behind them.
    if (!this.open || !this.tabLabel.input?.enabled || sceneHasOpenModal(this.scene)
      || pointer.worldX < OPEN_X || this.pages.length <= 1 || this.scene.time.now - this.wheeledAt < WHEEL_PAGE_MS) return;
    this.wheeledAt = this.scene.time.now;
    this.page += Math.sign(dy); this.placePage();
  }

  /** Open directly at a requested page; normal input and fixtures share the same path. */
  showPage(page = 0): void {
    if (!this.open) this.toggle();
    this.page = page;
    this.placePage();
  }

  get isOpen(): boolean {
    return this.open;
  }

  close(): void {
    if (this.open) this.toggle();
  }

  private toggle(): void {
    if (!this.container.active) return;
    this.open = !this.open;
    if (this.open) this.page = 0; // the newest lines, wherever you had paged to before
    this.render();
    this.slideTween?.stop();
    this.slideTween = this.scene.tweens.add({
      targets: this.container,
      x: this.open ? OPEN_X : CLOSED_X,
      duration: 220,
      ease: 'Cubic.easeOut',
      // A re-render / scene shutdown can destroy the container mid-slide; the
      // tween targets the container itself, so Phaser auto-stops it on destroy,
      // but we still guard .active before touching our own state.
      onComplete: () => {
        if (!this.container.active) return;
        this.slideTween = null;
      },
    });
  }

  destroy(): void {
    this.slideTween?.stop();
    this.slideTween = null;
    this.scene.events.off(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
    this.scene.input.off('wheel', this.onWheel, this);
    this.container.destroy(); // destroys all children (bg, title, rule, rows, tab)
  }
}
