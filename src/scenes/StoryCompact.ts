import Phaser from 'phaser';
import { CARD_DB } from '../data/catalog';
import { STORY_BOONS } from '../data/story/act1';
import { storyCharacterById } from '../data/story/characters';
import type { Avatar } from '../data/opponents';
import { storyAvatarById } from '../data/story/opponents';
import type { StoryBoonId, StoryCharacter, StoryLine } from '../data/story/types';
import { def, type CardDef } from '../engine/types';
import type { SaveData } from '../meta/SaveManager';
import { Services } from '../meta/services';
import {
  abandonRun,
  chooseBoon,
  claimKeep,
  dailyBestLoop,
  dailyEndlessSeed,
  endlessDateKey,
  enterEndless,
  enterNextAct,
  keepOptions,
  legalNextNodes,
  mapKeyDue,
  markMapKeySeen,
  nextEndlessLoop,
  nextStoryAct,
  resolveRest,
  resolveShop,
  shopStock,
  startEndlessRun,
  startRun,
  takeCardReward,
} from '../meta/story/StoryProgress';
import { endingSceneFor, endlessIntroSceneDue } from '../meta/story/storyEvents';
import { ACT2, ACT2_HEAD_START_PICKS } from '../data/story/act2';
import { ENDLESS_HEAD_START_GOLD, ENDLESS_HEAD_START_PICKS } from '../data/story/endless';
import { clearedRunUnlocks, endedRunUnlocks, finishClearedRun, lastRival, storyRoster, type StoryRunEnd } from '../meta/story/storyFlow';
import { storyMapNodes, type StoryNode } from '../meta/story/storyMap';
import { runMap, storyActByNumber, type StoryRun, type StoryState } from '../meta/story/storyState';
import { prefersReducedMotion } from '../platform/clientProfile';
import { bindTapButton, isTouchDevice, pressVerb } from '../platform/gestures';
import { currentAccessibility } from '../ui/accessibility';
import { awaitArt } from '../ui/artGate';
import { CARD_H, CARD_W, CardView } from '../ui/CardView';
import { COMPACT, isDesktopStage, type CompactShell } from '../ui/compactLayout';
import { dutyRowPips } from '../ui/duelPresentation';
import { COMPACT_DRAG_SLOP, compactButton, compactDialog, compactHeader, compactIconButton, compactRowHover, compactScrim, compactSegments, coverFitImage, desktopTextPanel, type CompactButton } from '../ui/compactWidgets';
import { listCells, setFocusTraits, type FocusCells } from '../ui/focusTargets';
import { GAP_FLOORS, type Rect } from '../ui/layout';
import { limitedTileGrid } from '../ui/limitedBuilderCompact';
import { ensureNumeralPip, pipsFor } from '../ui/ManaSymbols';
import { renderManaText } from '../ui/ManaText';
import { bindMenuScroll } from '../ui/menuScroll';
import { fitMenuListName } from '../ui/menuText';
import { ModalGuard } from '../ui/Modal';
import { PackTile } from '../ui/PackTile';
import { addPortraitArt } from '../ui/portraitArt';
import { rivalShortName } from '../ui/practiceCompact';
import { cardGlossaryEntries, rulesText, typeLine } from '../ui/rulesText';
import { sceneStage } from '../ui/SceneBackdrop';
import { STOP_LABEL_GAP, STORY_CHOICE_STEPS, STORY_COMPACT, storyBandLayout, storyBandWidths, storyCardRow, storyEndingLayout, storyEndingStatW, storyEndingTitleW, storyFaceRow, storyMapColumn, storyMapPlan, storyOverFoot, storyScreenLayout, storyTiles, type StoryBandLayout, type StoryEndingLayout, type StoryScreenLayout } from '../ui/storyCompact';
import { addStopMedallion, bakeStopGlow, reachableNodeIds, stopFace, trailDots, type StopFace } from '../ui/storyMapStops';
import {
  ACT2_NOTE,
  abandonNote,
  boonText,
  cardCount,
  colourWords,
  dailyBestLine,
  deckEntries,
  endedRunNotes,
  endingNumbers,
  ENDLESS_NOTE,
  ENDLESS_NO_KEEP_NOTE,
  ENDLESS_SUBTITLE,
  endlessBestLine,
  endlessRecordLines,
  endlessSeedCopy,
  GO_ON_NOTE,
  headStartNote,
  loopsCleared,
  MAP_KEY_CLOSE,
  MAP_KEY_TITLE,
  mapKeyRows,
  mapStopStanding,
  NODE_KIND_LABEL,
  nodeActionLabel,
  nodeSummary,
  recordLine,
  restFloorNote,
  RUN_STAKES,
  shopCartState,
  shortName,
  stageLabel,
  storySelectModes,
  togglePick,
  unlockLines,
  unlockSentence,
  type StoryEndingNumber,
  type StorySelectMode,
} from '../ui/storyPresentation';
import { colorInt, theme } from '../ui/theme';
import { modalShell, panel, sceneHasOpenModal, type ModalShell } from '../ui/themeWidgets';
import { addLoop } from '../ui/motion';
import { Toast } from '../ui/Toast';
import { ellipsizeText } from '../ui/textFit';
import { backlogEntries, nextLineIndex, portraitArtId, storyEndingArt, storyLineView, type StoryEndingArt, type StoryLineView, type StoryPortrait } from '../ui/storyDialogue';
import { DEPTH, storyTextureKey, type ChoiceRowSpec, type DialogueOptions, type StoryStage } from './StoryDialogue';
import { bakeUiIcon, type UiIconName } from '../ui/uiIcons';
import { resumeDuelLabel, savedStoryDuel } from '../ui/startDuel';

/** What the scene keeps of a compact dialogue: Continue, Skip, and putting it away. */
export interface StoryDialogueHandle {
  advance(): void;
  skip(): void;
  destroy(): void;
}

/** How long an armed Abandon waits for its second press (the desktop's own). */
const ABANDON_ARM_MS = 4000;
/** The lines of a scene read so far, on their button and their sheet. */
const EARLIER_LINES = 'Earlier lines';
/** A choice row's words sit this far inside it. */
const CHOICE_INSET = 12;
/** A hold this long on a card opens it in full. */
const HOLD_MS = 450;
/** The title over a run's end on desktop, and the wash over whoever lost. */
const ENDING_TITLE = 40;
const BEATEN_TINT = 0x837a9e;
/** Card art in a frame has its own dark painting behind the figure, so it takes less. */
const BEATEN_ART_TINT = 0xb3abc9;
/** A full card face's corner, at the size the desktop rows draw it. */
const FACE_RADIUS = 12;

/** What the compact screens need from the Story scene. */
export interface StoryCompactHost {
  readonly scene: Phaser.Scene;
  readonly save: SaveData;
  readonly story: StoryState;
  /** A dev fixture: never saved. */
  readonly fixture: boolean;
  readonly guard: ModalGuard;
  readonly keptCardId: string | null;
  selectedCharacterId: string | null;
  /** Character select's mode (Act 1, endless or the daily); kept by the scene across restarts. */
  selectMode: StorySelectMode;
  /** The endless screen's seed: the shared daily (default) or a random one. */
  endlessDaily: boolean;
  commit(data?: { keptCardId?: string; storyScene?: { id: string; then: 'screen' | 'duel' }; ended?: StoryRunEnd }): void;
  leave(): void;
  goTo(run: StoryRun, node: StoryNode | null, alreadyEntered: boolean): void;
  /** Where a refused meta call is written. */
  setNotice(line: Phaser.GameObjects.Text | null): void;
  refused(reason: string): void;
  interactiveTargets(): Phaser.GameObjects.GameObject[];
  bossPortraitKey(avatarName: string | null, face: StopFace, d: number, highContrast: boolean): string | null;
}

/** A line that stays under the column's words, whether or not they scroll. */
interface FootLine {
  copy: string;
  color?: string;
  size?: number;
  /** Dropped when keeping it would make the words scroll. */
  spare?: boolean;
}

/** Offered cards on screen: tiles on the phone, full faces on desktop. */
interface OfferedRow {
  /** Each card, and the band under it for its price. */
  tiles: Rect[];
  captionRects: Rect[];
  /** Draw the chosen mark round a card, or clear it with null. */
  mark(g: Phaser.GameObjects.Graphics, r: Rect | null): void;
  /** Fade a card that cannot be taken. */
  dim(index: number, on: boolean): void;
}

/** A choice's words, measured before its row is placed. */
interface ChoiceWords {
  label: Phaser.GameObjects.Text;
  reason: Phaser.GameObjects.Text | null;
  /** The height its row needs. */
  h: number;
}

/** What one of a run's endings shows over its painting. */
interface EndingSpec {
  run: StoryRun;
  art: StoryEndingArt;
  /** The other duelist, null when the run was abandoned; and whether the heroine won. */
  rival: Avatar | null;
  won: boolean;
  title: string;
  line: string;
  numbers: readonly StoryEndingNumber[];
  /** The kept card, on a cleared act: null when this session did not see it kept. Its line stands in for it where it is not drawn. */
  keptCardId?: string | null;
}

interface TextOpts {
  display?: boolean;
  bold?: boolean;
  wrap?: number;
  align?: 'left' | 'center' | 'right';
}

/** Story's boons as the boon tiles draw them. */
const BOON_ICON: Readonly<Record<StoryBoonId, UiIconName>> = {
  'run-gold': 'gold',
  'sr-card': 'cards',
  'trim-two': 'deck',
  'first-fight-reward': 'trophy',
};

/** How a card is read in full: a hold on touch, a right-click with a mouse. */
function readHint(): string {
  return `${isTouchDevice() ? 'Hold' : 'Right-click'} one to read it in full.`;
}

/** "Got It" → "Got it": the compact screens write their labels in sentence case. */
function sentenceCase(label: string): string {
  return label.charAt(0) + label.slice(1).toLowerCase();
}

/** "Guan Yu, Saint of War" → "Saint of War" (a name without a title gives ''). */
function heroineTitle(character: Pick<StoryCharacter, 'name'>): string {
  const at = character.name.indexOf(',');
  return at < 0 ? '' : character.name.slice(at + 1).trim();
}

/**
 * Story Mode's compact screens (docs/plan-mobile-overhaul.md, wave 4; frames
 * N-31 to N-37): the heroine pick, the opening boon, card rewards, the shop,
 * rest, the keep, the act-cleared summary and the map, in the Version C shell
 * on the phone and the desktop alike. The run logic stays in the meta
 * functions; the scene's commit, refusal and duel launch are the host's.
 */
export class StoryCompact {
  private readonly type = theme.compactType;
  private notice: Phaser.GameObjects.Text | null = null;
  private sheet: ModalShell | null = null;
  private inspecting: ModalShell | null = null;
  /** The card in full keeps its own guard, so closing it leaves a sheet under it guarded. */
  private readonly inspectGuard = new ModalGuard();

  constructor(private readonly host: StoryCompactHost) {}

  private get scene(): Phaser.Scene {
    return this.host.scene;
  }

  private get stage(): ReturnType<typeof sceneStage> {
    return sceneStage(this.scene);
  }

  private get desktop(): boolean {
    return isDesktopStage(this.stage);
  }

  private layout(): StoryScreenLayout {
    return storyScreenLayout(this.stage.content);
  }

  // ------------------------------------------------------------------ shared pieces

  text(x: number, y: number, copy: string, size: number, color: string, opts: TextOpts = {}): Phaser.GameObjects.Text {
    return this.scene.add.text(x, y, copy, {
      fontFamily: opts.display ? theme.fonts.display : theme.fonts.ui,
      fontSize: `${size}px`,
      color,
      ...(opts.bold ? { fontStyle: theme.weight.w700 } : {}),
      ...(opts.wrap ? { wordWrap: { width: opts.wrap, useAdvancedWrap: true } } : {}),
      ...(opts.align ? { align: opts.align } : {}),
    });
  }

  /** How tall `copy` draws, to lay a screen out before drawing it. */
  private heightOf(copy: string, size: number, opts: TextOpts = {}): number {
    const probe = this.text(0, 0, copy, size, theme.colors.body, opts);
    const h = probe.height;
    probe.destroy();
    return h;
  }

  /** A card's rules with real mana and tap pips (CardView's look, not "{T}"); returns the drawn height. */
  private rules(x: number, y: number, raw: string, size: number, color: string, wrap: number): number {
    const box = this.scene.add.container(0, 0);
    const { raw: pipped, tapPips } = dutyRowPips(raw);
    const r = renderManaText(this.scene, box, x, y, pipped, { fontFamily: theme.fonts.ui, fontSize: `${size}px`, color, wordWrap: { width: wrap, useAdvancedWrap: true } });
    for (const index of tapPips) r.pips[index]?.setTexture('pip-T');
    r.reflow();
    return r.text.height;
  }

  /** The top bar: back, the title over its line, and the run's gold and deck size when given. */
  header(layout: { shell: CompactShell }, title: string, subtitle: string, run: StoryRun | null): { subtitleShown: boolean } {
    const shell = layout.shell;
    const head = compactHeader(this.scene, shell, { title, subtitle, gold: run?.gold, onBack: () => this.host.leave() });
    // These lines say what to do, and they sit on the still: body colour, not muted.
    head.subtitle?.setColor(theme.colors.body);
    const shown = { subtitleShown: head.subtitle !== null };
    if (!run) return shown;
    // The deck chip sits left of the gold pill; the title already stops short of the right slot.
    const pill = 38;
    const cy = shell.right.y + shell.right.height / 2;
    const count = this.text(0, cy, String(run.deck.length), this.type.h2, theme.colors.heading, { bold: true }).setOrigin(0, 0.5);
    const icon = Math.round(this.type.h2 * 1.05);
    const w = 12 + icon + 6 + count.width + 12;
    const goldW = this.goldPillWidth(run.gold);
    const right = shell.right.x + shell.right.width - goldW - COMPACT.gap;
    const left = right - w;
    this.scene.add.graphics()
      .fillStyle(theme.graphics.panelFill, theme.alpha.panel)
      .fillRoundedRect(left, cy - pill / 2, w, pill, theme.radius.control)
      .lineStyle(theme.control.borderWidth, theme.graphics.panelStroke, theme.alpha.chrome)
      .strokeRoundedRect(left, cy - pill / 2, w, pill, theme.radius.control);
    this.scene.children.bringToTop(count);
    this.scene.add.image(left + 12 + icon / 2, cy, bakeUiIcon(this.scene, 'deck')).setDisplaySize(icon, icon).setTint(colorInt(theme.colors.body));
    count.setX(left + 12 + icon + 6);
    return shown;
  }

  /** The gold pill's width as compactGoldPill draws it (padding, coin, gap, amount). */
  private goldPillWidth(gold: number): number {
    const probe = this.text(0, 0, gold.toLocaleString('en-US'), this.type.h2, theme.colors.gold, { bold: true });
    const w = 14 + Math.round(this.type.h2 * 1.15) + 8 + probe.width + 14;
    probe.destroy();
    return w;
  }

  /** The toasts' rail over the command column. */
  toasts(): void {
    const column = this.layout().shell.column;
    new Toast(this.scene, { modalGuard: this.host.guard, ...(column ? { rail: { right: column.x + column.width, top: column.y, width: column.width } } : {}) });
  }

  /** A gold eyebrow ("YOUR PICK") at `y`; returns the line under it. Left out when it needs more than `room`. */
  private eyebrow(x: number, y: number, copy: string, wrap: number, room = Infinity): number {
    const t = this.text(x, y, copy.toUpperCase(), this.type.label, theme.colors.gold, { bold: true, wrap });
    t.setLetterSpacing(1);
    if (t.height + 6 <= room) return y + t.height + 6;
    t.destroy();
    return y;
  }

  /** The refusal line on its own plate, over the foot of the column's text; hidden until a move is refused. */
  private noticeLine(body: Rect): Phaser.GameObjects.Text {
    const { textPadX, textPadY } = STORY_COMPACT;
    const line = this.text(body.x, body.y + body.height, '', this.type.label, theme.colors.danger, { bold: true, wrap: body.width - 2 * textPadX })
      .setOrigin(0, 1).setPadding(textPadX, textPadY).setBackgroundColor(theme.colors.panelFill).setVisible(false);
    this.notice = line;
    this.host.setNotice(line);
    return line;
  }

  /**
   * Running text on the shared plate, as tall as its words (or all of `body`
   * with `fill`). `draw` writes from y 0 in the given column and returns where
   * it ended; words taller than `body` scroll, and the `foot` lines stay put
   * under them, so a price or a rule is never the line that is cut. Returns
   * everything drawn, for a redraw to clear.
   */
  private columnText(
    body: Rect,
    draw: (x: number, width: number) => number,
    foot: readonly FootLine[] = [],
    opts: { sheet?: ModalShell; fill?: boolean } = {},
  ): Phaser.GameObjects.GameObject[] {
    const { textPadX, textPadY } = STORY_COMPACT;
    const x = body.x + textPadX;
    const width = body.width - 2 * textPadX;
    const before = new Set(this.scene.children.list);
    const end = draw(x, width);
    const words = this.scene.children.list.filter((o) => !before.has(o));
    const gap = 6;
    const lineUp = (lines: readonly FootLine[]): { feet: Phaser.GameObjects.Text[]; height: number } => {
      const feet = lines.map((l) => this.text(x, 0, l.copy, l.size ?? this.type.label, l.color ?? theme.colors.body, { wrap: width }));
      return { feet, height: feet.reduce((sum, t) => sum + gap + t.height, 0) };
    };
    const room = body.height - 2 * textPadY;
    let lines = foot;
    let { feet, height } = lineUp(lines);
    for (let spare = lines.find((l) => l.spare); spare && end + height > room; spare = lines.find((l) => l.spare)) {
      lines = lines.filter((l) => l !== spare);
      for (const t of feet) t.destroy();
      ({ feet, height } = lineUp(lines));
    }
    const viewH = Math.max(0, Math.min(end, room - height));
    const plate = desktopTextPanel(this.scene, { ...body, height: opts.fill ? body.height : viewH + height + 2 * textPadY }, 0);
    if (end > viewH && feet.length) {
      const cut = body.y + textPadY + viewH + gap / 2;
      plate.lineStyle(1, theme.graphics.panelStroke, 1).lineBetween(x, cut, x + width, cut);
    }
    const list = this.scene.add.container(0, 0, words);
    let y = (opts.fill ? body.y + body.height - textPadY - height : body.y + textPadY + viewH) + gap;
    for (const t of feet) {
      this.scene.children.bringToTop(t.setY(y));
      y += t.height + gap;
    }
    opts.sheet?.container.add([plate, list, ...feet]);
    // The view runs to the plate's edge, so the scroll thumb keeps clear of the words.
    bindMenuScroll(this.scene, list, { x: body.x, y: body.y + textPadY, width: body.width - 2, height: viewH }, end, () => this.inspecting !== null && this.inspecting !== opts.sheet, [], 0, opts.sheet);
    if (this.notice?.active) this.scene.children.bringToTop(this.notice);
    return [plate, list, ...feet];
  }

  /** What to do while nothing is chosen, on the column's plate. */
  private columnHint(body: Rect, copy: string, foot: readonly FootLine[] = []): Phaser.GameObjects.GameObject[] {
    return this.columnText(body, (x, width) => this.text(x, 0, copy, this.type.body, theme.colors.body, { wrap: width }).height, foot);
  }

  private panelAt(r: Rect, alpha: number = theme.alpha.panel): Phaser.GameObjects.Graphics {
    return panel(this.scene, r.x, r.y, r.width, r.height, { alpha });
  }

  /** A card's cost pips in a row from (x, cy); returns the row's right edge. */
  private pips(card: CardDef, x: number, cy: number, size: number, into?: Phaser.GameObjects.Container): number {
    let px = x;
    for (const spec of card.cost ? pipsFor(card.cost) : []) {
      const key = spec.number !== undefined ? ensureNumeralPip(this.scene, spec.number) : spec.texture;
      if (!this.scene.textures.exists(key)) continue;
      const pip = this.scene.add.image(px + size / 2, cy, key).setDisplaySize(size, size);
      into?.add(pip);
      px += size + 3;
    }
    return px;
  }

  /**
   * A card in the column: its name, its cost beside its type line, then what
   * the screen does not already show: over a tile its rules, beside a whole
   * face what its keywords mean. On the phone the rules are at reading size
   * and come before the type line, and a column too short for all of it gives
   * up the eyebrow and the name's size first: the ring and the check already
   * mark the pick. It scrolls when it is longer than the column, over the
   * `foot` lines. Returns everything drawn, so a re-selection can clear it.
   */
  private cardDetail(body: Rect, eyebrow: string, card: CardDef, foot: readonly FootLine[], faceShown = false): Phaser.GameObjects.GameObject[] {
    const { type, desktop } = this;
    const tight = !desktop && body.height < 12 * type.body;
    const [nameSize, longNameSize] = desktop ? [type.h1, type.h2] : tight ? [type.body, type.label] : [type.h2, type.body];
    const reminders = Services.save.data.settings.keywordReminders;
    const terms = (reminders ? cardGlossaryEntries(card) : []).map((term) => `${term.name}: ${term.reminder}${/[.!?]$/.test(term.reminder) ? '' : '.'}`);
    const rules = rulesText(card);
    const copy = faceShown && terms.length ? terms : rules ? [rules] : [];
    // Over a tile the keywords are explained too, where that keeps the rules from scrolling.
    const spare = faceShown ? [] : terms.map((text) => ({ copy: text, spare: true }));
    return this.columnText(body, (x, width) => {
      let y = tight ? 0 : this.eyebrow(x, 0, eyebrow, width);
      const name = this.text(x, y, card.name, nameSize, theme.colors.heading, { display: true, bold: true, wrap: width });
      // A long name at large text would push the rules out of view.
      if (name.getWrappedText().length > 2) name.setFontSize(longNameSize);
      y += name.height;
      const kindLine = (): void => {
        y += 6;
        const pip = Math.round(type.body * 1.2);
        const pipsRight = this.pips(card, x, y + pip / 2, pip);
        const lineX = pipsRight > x ? pipsRight + 4 : x;
        const kind = this.text(lineX, y, typeLine(card), type.label, theme.colors.body, { wrap: Math.max(40, x + width - lineX) });
        kind.setY(y + Math.max(0, (pip - kind.height) / 2));
        y += Math.max(pip, kind.height);
      };
      if (desktop) kindLine();
      for (const text of copy) y += 6 + this.rules(x, y + 6, text, desktop ? type.label : type.body, desktop ? theme.colors.body : theme.colors.heading, width);
      if (!desktop) kindLine();
      return y;
    }, [...spare, ...foot]);
  }

  /**
   * A grid or row of card tiles under one zone: a tap calls `onTap`, a hold
   * (or a right-click) opens the card in full. `cells` are the tiles as they stand on screen.
   */
  private tileInput(area: Rect, cells: FocusCells, ids: readonly string[], onTap: (index: number) => void, parent: Phaser.GameObjects.Container | null = null, onHover?: (index: number) => void): void {
    const zone = this.scene.add.zone(area.x + area.width / 2, area.y + area.height / 2, area.width, area.height).setInteractive({ useHandCursor: true });
    parent?.add(zone);
    setFocusTraits(zone, { cells });
    const indexAt = (p: Phaser.Input.Pointer): number => {
      for (let i = 0; i < cells.count; i++) {
        const c = cells.at(i);
        if (p.worldX >= c.x && p.worldX <= c.x + c.width && p.worldY >= c.y && p.worldY <= c.y + c.height) return i;
      }
      return -1;
    };
    const blocked = (): boolean => this.inspecting !== null;
    let hold: Phaser.Time.TimerEvent | null = null;
    let held = false;
    zone.on('pointerdown', (p: Phaser.Input.Pointer) => {
      held = false;
      hold?.remove(false);
      if (blocked() || p.rightButtonDown()) return;
      const index = indexAt(p);
      if (index < 0) return;
      hold = this.scene.time.delayedCall(HOLD_MS, () => {
        hold = null;
        if (Math.abs(p.y - p.downY) > COMPACT_DRAG_SLOP) return;
        held = true;
        this.inspect(ids[index]);
      });
    });
    zone.on('pointerup', (p: Phaser.Input.Pointer) => {
      hold?.remove(false);
      hold = null;
      if (blocked() || held || Math.abs(p.upY - p.downY) > COMPACT_DRAG_SLOP) return;
      const index = indexAt(p);
      if (index < 0) return;
      if (p.rightButtonReleased()) return this.inspect(ids[index]);
      onTap(index);
    });
    zone.on('pointerout', () => {
      hold?.remove(false);
      hold = null;
      onHover?.(-1);
    });
    if (onHover) zone.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!p.wasTouch) onHover(blocked() ? -1 : indexAt(p));
    });
  }

  /** A selected tile's mark: a gold rim and a check disc at its top right. */
  private markTile(g: Phaser.GameObjects.Graphics, r: Rect | null, check = true, inside = false): void {
    if (!inside) g.clear();
    if (!r) return;
    const gold = colorInt(theme.colors.gold);
    // Inside a scrolling grid the mark stays within the tile, clear of the scroll's clip.
    const out = inside ? -1.5 : 2;
    g.lineStyle(3, gold, 1).strokeRoundedRect(r.x - out, r.y - out, r.width + 2 * out, r.height + 2 * out, theme.radius.panel + out);
    if (!check) return;
    const d = Math.max(18, Math.round(r.width * 0.22));
    const cx = inside ? r.x + r.width - d * 0.62 : r.x + r.width - d * 0.35;
    const cy = inside ? r.y + d * 0.62 : r.y + d * 0.35;
    g.fillStyle(gold, 1).fillCircle(cx, cy, d / 2);
    g.lineStyle(2.5, colorInt(theme.colors.onGold), 1)
      .beginPath().moveTo(cx - d * 0.22, cy).lineTo(cx - d * 0.05, cy + d * 0.18).lineTo(cx + d * 0.24, cy - d * 0.16).strokePath();
  }

  /** A chosen full card's mark: a gold rim with a glow outside the frame, and a check on its corner. */
  private markFace(g: Phaser.GameObjects.Graphics, r: Rect | null): void {
    g.clear();
    if (!r) return;
    const gold = colorInt(theme.colors.gold);
    const ring = (out: number, width: number, alpha: number): Phaser.GameObjects.Graphics =>
      g.lineStyle(width, gold, alpha).strokeRoundedRect(r.x - out, r.y - out, r.width + 2 * out, r.height + 2 * out, FACE_RADIUS + out);
    for (const [out, alpha] of [[11, 0.08], [8, 0.14], [5.5, 0.24]] as const) ring(out, 4, alpha);
    ring(2.5, 4, 1);
    const cx = r.x + r.width - 6;
    const cy = r.y + 6;
    const d = 28;
    g.fillStyle(theme.graphics.dim, 1).fillCircle(cx, cy, d / 2 + 2.5).fillStyle(gold, 1).fillCircle(cx, cy, d / 2);
    g.lineStyle(3, colorInt(theme.colors.onGold), 1)
      .beginPath().moveTo(cx - d * 0.22, cy).lineTo(cx - d * 0.05, cy + d * 0.18).lineTo(cx + d * 0.24, cy - d * 0.16).strokePath();
  }

  // ------------------------------------------------------------------ the card in full

  /** A card held or right-clicked: the card over the screen, its name and rules in the column, Close. */
  inspect(id: string): void {
    if (this.inspecting) return;
    const card = def(CARD_DB, id);
    const stage = this.stage;
    const { shell: frame, column } = this.layout();
    const type = this.type;
    const shell = modalShell(this.scene, {
      width: stage.width, height: stage.height, x: stage.width / 2, y: stage.height / 2,
      dimAlpha: 0.84, depth: theme.depth.inspect, dismissal: 'dismissible',
      onClose: () => {
        this.inspecting = null;
        this.inspectGuard.close();
      },
    });
    shell.panel.clear();
    this.inspecting = shell;
    this.inspectGuard.open(this.host.interactiveTargets());
    const c = shell.container;
    c.setData('a11ySurface', { x: 0, y: 0, width: stage.width, height: stage.height }).setData('a11yPanel', stage.content);
    awaitArt(c, [id], { onReady: () => undefined });
    const main: Rect = { x: frame.main.x, y: stage.content.y, width: frame.main.width, height: stage.content.height };
    const scale = Math.min(main.height / CARD_H, main.width / CARD_W);
    c.add(new CardView(this.scene, main.x + main.width / 2, main.y + main.height / 2).setScale(scale).setCard(card, { fx: 'full', artTier: 'primary' }));
    const col = { ...column.body, y: stage.content.y, height: column.foot.y - COMPACT.gap - stage.content.y };
    this.columnText(col, (x, width) => {
      const name = this.text(x, 0, card.name, type.h1, theme.colors.gold, { display: true, bold: true, wrap: width });
      const kind = this.text(x, name.height + 6, typeLine(card), type.body, theme.colors.heading, { wrap: width });
      const y = kind.y + kind.height;
      const rules = rulesText(card);
      return rules ? y + 8 + this.rules(x, y + 8, rules, type.label, theme.colors.body, width) : y;
    }, [], { sheet: shell });
    c.add(compactButton(this.scene, column.foot, 'Close', { onTap: () => shell.close() }).container);
    if (shell.closeButton) shell.closeButton.container.setVisible(false);
  }

  private opened(shell: ModalShell): void {
    this.sheet = shell;
    this.host.guard.open(this.host.interactiveTargets());
  }

  private closed(shell: ModalShell): void {
    if (this.sheet === shell) this.sheet = null;
    this.host.guard.close();
  }

  /**
   * A sheet over the whole content box (the run deck, the map key): its own
   * shell, its title in the top bar, and Back where every screen has it.
   * `subtitleShown` is false when larger text left the line no room.
   */
  private fullSheet(title: string, subtitle: string, onClose?: () => void): { shell: ModalShell; layout: StoryScreenLayout; subtitleShown: boolean } {
    const stage = this.stage;
    const shell = modalShell(this.scene, {
      width: stage.width, height: stage.height, x: stage.width / 2, y: stage.height / 2,
      dimAlpha: 0.9, depth: theme.depth.modal, dismissal: 'dismissible',
      onClose: () => {
        this.closed(shell);
        onClose?.();
      },
    });
    shell.panel.clear();
    this.opened(shell);
    const c = shell.container;
    c.setData('a11ySurface', { x: 0, y: 0, width: stage.width, height: stage.height }).setData('a11yPanel', stage.content);
    // Opaque: the screen under it never shows through the sheet's own top bar.
    c.addAt(this.scene.add.rectangle(stage.width / 2, stage.height / 2, stage.width, stage.height, theme.graphics.panelFill, 1), 1);
    const layout = this.layout();
    const shellRect = layout.shell;
    const before = new Set(this.scene.children.list);
    const head = this.text(shellRect.title.x, 0, title, this.type.h1, theme.colors.heading, { display: true, bold: true });
    const sub = this.text(shellRect.title.x, 0, subtitle, this.type.label, theme.colors.body);
    const room = shellRect.title.width + shellRect.right.width;
    if (sub.width > room) sub.setWordWrapWidth(room, true).setMaxLines(1);
    const block = head.height + sub.height;
    const subtitleShown = block <= shellRect.title.height;
    sub.setVisible(subtitleShown);
    head.setY(shellRect.title.y + (shellRect.title.height - (subtitleShown ? block : head.height)) / 2);
    sub.setY(head.y + head.height);
    shell.closeButton?.container.setVisible(false);
    compactIconButton(this.scene, shellRect.back?.visual ?? { x: stage.content.x, y: stage.content.y, width: COMPACT.touch, height: COMPACT.touch }, 'back', () => shell.close());
    c.add(this.scene.children.list.filter((obj) => !before.has(obj)));
    return { shell, layout, subtitleShown };
  }

  // ------------------------------------------------------------------ choose a character

  /** The heroines (N-31): three portrait cards, the chosen one's record in the column, View deck and Begin run. */
  buildSelect(): void {
    const story = this.host.story;
    const roster = storyRoster(story);
    if (!this.host.selectedCharacterId || !roster.some((r) => r.unlocked && r.character.id === this.host.selectedCharacterId)) {
      this.host.selectedCharacterId = roster.find((r) => r.unlocked)?.character.id ?? null;
    }
    // Act 2 and Endless open once any heroine has cleared Act 1 (Q3, P9).
    const modes = storySelectModes(story);
    if (!modes.some((m) => m.mode === this.host.selectMode)) this.host.selectMode = 'act';
    if (this.host.selectMode === 'endless') return this.buildEndlessSelect(roster);
    const layout = this.layout();
    const type = this.type;
    const { subtitleShown } = this.header(layout, 'Choose a character', `${RUN_STAKES} Each has her own run deck.`, null);
    const tiles = storyTiles(layout.shell.main, roster.length);
    const marks = this.scene.add.graphics();
    const nameTexts: Phaser.GameObjects.Text[] = [];
    roster.forEach((entry, i) => {
      const r = tiles[i];
      this.scene.add.graphics().fillStyle(theme.graphics.dim, 1).fillRoundedRect(r.x, r.y, r.width, r.height, theme.radius.panel);
      const art = this.portrait(entry.character.darlingId, { x: r.x + 2, y: r.y + 2, width: r.width - 4, height: r.height - 4 });
      // Locked heroines show dimmed, with the lock (owner ruling M2).
      if (!entry.unlocked) art?.setAlpha(0.35);
      compactScrim(this.scene, r, 0.5);
      this.scene.add.graphics().lineStyle(1.5, theme.graphics.panelStroke, 1).strokeRoundedRect(r.x, r.y, r.width, r.height, theme.radius.panel);
      const inner = r.width - 2 * STORY_COMPACT.pad;
      const lines: Phaser.GameObjects.Text[] = [];
      // One line, shrunk to the tile: a wrapped name breaks mid-word at large text.
      const name = this.text(0, 0, shortName(entry.character), type.h2, theme.colors.heading, { display: true, bold: true });
      fitMenuListName(name, inner, type.h2, type.h2);
      const sub = this.text(0, 0, heroineTitle(entry.character), type.label, entry.unlocked ? theme.colors.gold : theme.colors.body, { wrap: inner });
      if (!entry.unlocked) {
        const lock = this.text(0, 0, 'Locked', type.label, theme.colors.gold, { bold: true });
        lock.setText('LOCKED').setLetterSpacing(1);
        lines.push(lock);
      }
      lines.push(name, sub);
      if (!entry.unlocked) lines.push(this.text(0, 0, unlockLines(entry).progress, type.label, theme.colors.body, { wrap: inner }));
      nameTexts.push(name);
      let y = r.y + r.height - STORY_COMPACT.pad - lines.reduce((s, t) => s + t.displayHeight + 2, 0) + 2;
      for (const t of lines) {
        const indent = t.text === 'LOCKED' ? Math.round(type.label * 1.25) : 0;
        t.setPosition(r.x + STORY_COMPACT.pad + indent, y);
        if (indent) this.scene.add.image(r.x + STORY_COMPACT.pad + indent / 2 - 1, y + t.displayHeight / 2, bakeUiIcon(this.scene, 'lock')).setDisplaySize(type.label, type.label).setTint(colorInt(theme.colors.gold));
        y += t.displayHeight + 2;
      }
      if (entry.unlocked) {
        const zone = this.scene.add.zone(r.x + r.width / 2, r.y + r.height / 2, r.width, r.height).setInteractive({ useHandCursor: true });
        bindTapButton(this.scene, zone, () => {
          this.host.selectedCharacterId = entry.character.id;
          refresh();
        });
      }
    });
    this.scene.children.bringToTop(marks);
    const col = layout.column;
    const body = modes.length > 1 ? this.modeSwitch(col.body) : col.body;
    let detail: Phaser.GameObjects.GameObject[] = [];
    const view = compactButton(this.scene, col.secondary, 'View deck', { onTap: () => this.viewStarter() });
    const begin = compactButton(this.scene, col.primary, 'Begin run', { variant: 'primary', onTap: () => this.beginRun() });
    this.noticeLine(col.body);
    const refresh = (): void => {
      for (const obj of detail) obj.destroy();
      const id = this.host.selectedCharacterId;
      const i = roster.findIndex((r) => r.character.id === id);
      this.markTile(marks, i >= 0 ? tiles[i] : null, false);
      nameTexts.forEach((t, j) => t.setColor(j === i ? theme.colors.gold : theme.colors.heading));
      begin.setEnabled(i >= 0);
      view.setEnabled(i >= 0);
      detail = i >= 0 ? this.selectDetail(body, roster[i], roster, !subtitleShown) : [];
    };
    refresh();
  }

  /** The chosen heroine in the column: her name and title, colours, record, and what the next heroine asks. `stakes` when the top bar had no room for them. */
  private selectDetail(body: Rect, entry: ReturnType<typeof storyRoster>[number], roster: ReturnType<typeof storyRoster>, stakes: boolean): Phaser.GameObjects.GameObject[] {
    const type = this.type;
    const c = entry.character;
    return this.columnText(body, (x, width) => {
      let y = this.eyebrow(x, 0, shortName(c), width);
      const title = this.text(x, y, heroineTitle(c) || shortName(c), type.h1, theme.colors.heading, { display: true, bold: true, wrap: width });
      y += title.height + 8;
      const pip = Math.round(type.body * 1.3);
      let px = x;
      for (const colour of c.colors) {
        if (this.scene.textures.exists(`pip-${colour}`)) this.scene.add.image(px + pip / 2, y + pip / 2, `pip-${colour}`).setDisplaySize(pip, pip);
        px += pip + 4;
      }
      const facts = this.text(px + 2, y, `${colourWords(c.colors)} · ${cardCount(c.starterDeck.length)}`, type.label, theme.colors.body, { wrap: x + width - px - 2 });
      facts.setY(y + Math.max(0, (pip - facts.height) / 2));
      y += Math.max(pip, facts.height) + 8;
      const story = this.host.story;
      for (const copy of [...(stakes ? [RUN_STAKES] : []), recordLine(story.wins[c.id] ?? 0, story.countedRuns[c.id] ?? 0)]) {
        y += this.text(x, y, copy, type.label, theme.colors.body, { wrap: width }).height + 8;
      }
      if (this.host.selectMode === 'act2') {
        return y + this.text(x, y, headStartNote(ACT2_HEAD_START_PICKS, ACT2.economy.startGold), type.label, theme.colors.body, { wrap: width }).height;
      }
      const next = roster.find((r) => !r.unlocked && r.predecessor?.id === c.id);
      if (!next) return y - 8;
      this.scene.add.graphics().lineStyle(1, theme.graphics.panelStroke, 1).lineBetween(x, y, x + width, y);
      y += 8;
      const lock = Math.round(type.label * 1.1);
      this.scene.add.image(x + lock / 2, y + lock / 2 + 1, bakeUiIcon(this.scene, 'lock')).setDisplaySize(lock, lock).setTint(colorInt(theme.colors.body));
      return y + this.text(x + lock + 6, y, unlockSentence(next), type.label, theme.colors.body, { wrap: width - lock - 6 }).height;
    });
  }

  /** The open modes (Act 1, Act 2, Endless), at the top of character select's column; returns the column left under it. */
  private modeSwitch(body: Rect): Rect {
    const bar = { x: body.x, y: body.y, width: body.width, height: COMPACT.touch };
    const modes = storySelectModes(this.host.story);
    const at = modes.findIndex((m) => m.mode === this.host.selectMode);
    compactSegments(this.scene, bar, modes.map((m) => m.label), Math.max(0, at), (i) => {
      if (modes[i].mode === this.host.selectMode) return;
      this.host.selectMode = modes[i].mode;
      this.host.commit();
    });
    const drop = bar.height + COMPACT.gap;
    return { ...body, y: body.y + drop, height: Math.max(0, body.height - drop) };
  }

  /**
   * Endless and the daily seed (N-38): the chosen heroine's portrait beside
   * the seed choice, what it means and her records; the column switches back
   * to Act 1, lists the heroines and starts the run.
   */
  private buildEndlessSelect(roster: ReturnType<typeof storyRoster>): void {
    const layout = this.layout();
    const type = this.type;
    const story = this.host.story;
    const { subtitleShown } = this.header(layout, 'Endless', ENDLESS_SUBTITLE, null);
    const main = layout.shell.main;
    const daily = this.host.endlessDaily;
    const dateKey = endlessDateKey(Date.now());
    const chosen = roster.find((r) => r.character.id === this.host.selectedCharacterId)?.character ?? null;
    // The portrait: 3:4, as tall as the pane allows but never more than a third of its width.
    const picH = Math.min(main.height, Math.round((main.width / 3) * (4 / 3)));
    const pic = { x: main.x, y: main.y, width: Math.round(picH * 0.75), height: picH };
    this.scene.add.graphics().fillStyle(theme.graphics.dim, 1).fillRoundedRect(pic.x, pic.y, pic.width, pic.height, theme.radius.panel);
    if (chosen) this.portrait(chosen.darlingId, { x: pic.x + 2, y: pic.y + 2, width: pic.width - 4, height: pic.height - 4 });
    this.scene.add.graphics().lineStyle(2, colorInt(theme.colors.gold), 1).strokeRoundedRect(pic.x, pic.y, pic.width, pic.height, theme.radius.panel);
    const tx = pic.x + pic.width + COMPACT.gap * 2;
    const tw = main.x + main.width - tx;
    const segW = Math.min(tw, Math.round(300 * Math.min(layout.k, 1.25)));
    compactSegments(this.scene, { x: tx, y: main.y, width: segW, height: COMPACT.touch }, ['Daily seed', 'Random seed'], daily ? 0 : 1, (i) => {
      if ((i === 0) === this.host.endlessDaily) return;
      this.host.endlessDaily = i === 0;
      this.host.commit();
    });
    const seed = endlessSeedCopy(daily, dateKey);
    const best = chosen ? story.endless.bestLoop[chosen.id] ?? 0 : 0;
    const top = main.y + COMPACT.touch + COMPACT.gap;
    this.columnText({ x: tx, y: top, width: tw, height: main.y + main.height - top }, (x, width) => {
      let y = this.text(x, 0, seed.heading, type.h2, theme.colors.heading, { display: true, bold: true, wrap: width }).height;
      for (const copy of [
        seed.note,
        endlessBestLine(best),
        ...(daily ? [dailyBestLine(dailyBestLoop(story, dateKey))] : []),
        headStartNote(ENDLESS_HEAD_START_PICKS, ENDLESS_HEAD_START_GOLD),
      ]) y += 6 + this.text(x, y + 6, copy, type.body, theme.colors.body, { wrap: width }).height;
      return y;
    }, [{ copy: subtitleShown ? ENDLESS_NO_KEEP_NOTE : `${RUN_STAKES} ${ENDLESS_NO_KEEP_NOTE}`, size: type.body }]);

    const col = layout.column;
    const body = this.modeSwitch(col.body);
    const rowsTop = this.eyebrow(body.x, body.y, 'Character', body.width);
    const room = body.y + body.height - rowsTop;
    const rowH = Math.max(COMPACT.touch, Math.min(Math.round(56 * Math.min(layout.k, 1.25)), Math.floor((room - COMPACT.gap * (roster.length - 1)) / roster.length)));
    roster.forEach((entry, i) => {
      const r = { x: body.x, y: rowsTop + i * (rowH + COMPACT.gap), width: body.width, height: rowH };
      const selected = entry.character.id === chosen?.id;
      this.scene.add.graphics()
        .fillStyle(selected ? theme.graphics.rowFillActive : theme.graphics.rowFill, theme.alpha.panel)
        .fillRoundedRect(r.x, r.y, r.width, r.height, theme.radius.control)
        .lineStyle(selected ? theme.outline.state : theme.control.borderWidth, selected ? colorInt(theme.colors.goldHover) : theme.graphics.panelStroke, 1)
        .strokeRoundedRect(r.x, r.y, r.width, r.height, theme.radius.control);
      const d = r.height - 12;
      const face = { x: r.x + 6, y: r.y + 6, width: d, height: d };
      this.portrait(entry.character.darlingId, face)?.setAlpha(entry.unlocked ? 1 : 0.35);
      const nx = face.x + d + 8;
      const lock = entry.unlocked ? 0 : Math.round(type.body * 1.1) + 8;
      const nw = r.x + r.width - nx - 8 - lock;
      const name = this.text(nx, 0, shortName(entry.character), type.body, entry.unlocked ? theme.colors.heading : theme.colors.muted, { bold: true });
      fitMenuListName(name, nw, type.body, type.label);
      const sub = this.text(nx, 0, entry.unlocked ? heroineTitle(entry.character) : 'Locked', type.label, entry.unlocked ? theme.colors.body : theme.colors.muted);
      ellipsizeText(sub, nw);
      const block = name.height + sub.height;
      name.setY(r.y + (r.height - block) / 2);
      sub.setY(name.y + name.height);
      if (sub.y + sub.height > r.y + r.height) sub.setVisible(false);
      if (!entry.unlocked) {
        const size = Math.round(type.body * 1.1);
        this.scene.add.image(r.x + r.width - 8 - size / 2, r.y + r.height / 2, bakeUiIcon(this.scene, 'lock')).setDisplaySize(size, size).setTint(colorInt(theme.colors.muted));
        return;
      }
      const zone = this.scene.add.zone(r.x + r.width / 2, r.y + r.height / 2, r.width, r.height).setInteractive({ useHandCursor: true });
      bindTapButton(this.scene, zone, () => {
        if (this.host.selectedCharacterId === entry.character.id) return;
        this.host.selectedCharacterId = entry.character.id;
        this.host.commit();
      });
    });
    this.noticeLine(col.body);
    const start = compactButton(this.scene, col.foot, daily ? 'Start daily run' : 'Start random run', { variant: 'primary', onTap: () => this.beginEndless(daily) });
    start.setEnabled(!!chosen);
  }

  /** Start endless from the menu (P9, E3): the day's shared seed for the daily, else a random one. */
  private beginEndless(daily: boolean): void {
    const id = this.host.selectedCharacterId;
    if (!id) return;
    const now = Date.now();
    const dateKey = endlessDateKey(now);
    // UI may roll the seed; the run derives everything else from it.
    const seed = daily ? dailyEndlessSeed(dateKey) : Math.floor(Math.random() * 2 ** 31);
    const result = startEndlessRun(this.host.story, id, seed, now, daily ? { dailyDateKey: dateKey } : {});
    if (!result.ok) return this.host.refused(result.reason);
    const intro = endlessIntroSceneDue(this.host.story);
    this.host.commit(intro ? { storyScene: { id: intro.id, then: 'screen' } } : {});
  }

  /** A Darling's art cover-fitted into `rect`, faces biased up. */
  private portrait(darlingId: string, rect: Rect): Phaser.GameObjects.Image | null {
    try {
      return addPortraitArt(this.scene, rect.x + rect.width / 2, rect.y + rect.height / 2, darlingId, (art) => coverFitImage(art, rect, 0.12));
    } catch {
      return null;
    }
  }

  private beginRun(): void {
    const id = this.host.selectedCharacterId;
    if (!id) return;
    // UI may roll the seed; the run derives everything else from it.
    const seed = Math.floor(Math.random() * 2 ** 31);
    const result = startRun(this.host.story, id, seed, Date.now(), { act: this.host.selectMode === 'act2' ? 2 : 1 });
    if (!result.ok) return this.host.refused(result.reason);
    this.host.commit();
  }

  private viewStarter(): void {
    const c = this.host.selectedCharacterId ? storyCharacterById(this.host.selectedCharacterId) : undefined;
    if (!c) return;
    this.deckSheet({ title: `${shortName(c)}'s deck`, note: `${cardCount(c.starterDeck.length)} to start the run`, deck: c.starterDeck, limit: 0 });
  }

  // ------------------------------------------------------------------ the opening boon

  /** The opening boon (N-32): the offers as tiles, the chosen one's words in the column, Take this boon. */
  buildBoon(run: StoryRun, offers: readonly StoryBoonId[], openDeckPicker: (onIds: (ids: string[]) => void) => void): void {
    const character = storyCharacterById(run.characterId);
    const layout = this.layout();
    const type = this.type;
    this.header(layout, 'Choose an opening boon', `${character ? shortName(character) : 'Your heroine'} · ${stageLabel(run)}`, run);
    const boons = offers.map((id) => STORY_BOONS.find((b) => b.id === id)!).filter(Boolean);
    const tiles = storyTiles(layout.shell.main, boons.length);
    let selected: StoryBoonId | null = null;
    const plates: Phaser.GameObjects.Graphics[] = [];
    const names: Phaser.GameObjects.Text[] = [];
    const marks = this.scene.add.graphics();
    for (let i = 0; i < boons.length; i++) plates.push(this.scene.add.graphics());
    boons.forEach((boon, i) => {
      const r = tiles[i];
      const inner = r.width - 2 * STORY_COMPACT.pad;
      const disc = Math.round(Math.min(r.width * 0.42, 66 * layout.k));
      const name = this.text(r.x + r.width / 2, 0, boon.name, type.h2, theme.colors.heading, { display: true, bold: true, wrap: inner, align: 'center' }).setOrigin(0.5, 0);
      const text = this.text(r.x + r.width / 2, 0, boonText(boon, character, CARD_DB), type.body, theme.colors.body, { wrap: inner, align: 'center' }).setOrigin(0.5, 0);
      const block = disc + 12 + name.height + 8 + text.height;
      const top = r.y + Math.max(STORY_COMPACT.pad, (r.height - block) / 2);
      const cx = r.x + r.width / 2;
      this.scene.add.graphics()
        .fillStyle(theme.graphics.dim, 0.9).fillCircle(cx, top + disc / 2, disc / 2)
        .lineStyle(2, colorInt(theme.colors.gold), 1).strokeCircle(cx, top + disc / 2, disc / 2);
      this.scene.add.image(cx, top + disc / 2, bakeUiIcon(this.scene, BOON_ICON[boon.id] ?? 'star')).setDisplaySize(disc * 0.42, disc * 0.42).setTint(colorInt(theme.colors.gold));
      name.setY(top + disc + 12);
      text.setY(name.y + name.height + 8);
      // At large text a long line runs past the tile: it is cut, and the column says it in full.
      const room = r.y + r.height - STORY_COMPACT.pad - text.y;
      const lineH = text.height / Math.max(1, text.getWrappedText().length);
      if (text.height > room) text.setMaxLines(Math.max(1, Math.floor(room / lineH)));
      names.push(name);
      const zone = this.scene.add.zone(r.x + r.width / 2, r.y + r.height / 2, r.width, r.height).setInteractive({ useHandCursor: true });
      bindTapButton(this.scene, zone, () => {
        selected = boon.id;
        refresh();
      });
    });
    this.scene.children.bringToTop(marks);
    const col = layout.column;
    const take = compactButton(this.scene, col.foot, 'Choose a boon', {
      variant: 'primary',
      onTap: () => {
        if (!selected) return;
        if (selected === 'trim-two') {
          openDeckPicker((ids) => {
            if (ids.length !== 2) return;
            const result = chooseBoon(this.host.story, CARD_DB, 'trim-two', { removeCardIds: [ids[0], ids[1]] });
            if (!result.ok) return this.host.refused(result.reason);
            this.host.commit();
          });
          return;
        }
        const result = chooseBoon(this.host.story, CARD_DB, selected);
        if (!result.ok) return this.host.refused(result.reason);
        this.host.commit();
      },
    });
    this.noticeLine(col.body);
    let detail: Phaser.GameObjects.GameObject[] = [];
    const refresh = (): void => {
      boons.forEach((boon, i) => {
        const on = boon.id === selected;
        const r = tiles[i];
        plates[i].clear().fillStyle(on ? theme.graphics.rowFillActive : theme.graphics.rowFill, theme.alpha.panel)
          .fillRoundedRect(r.x, r.y, r.width, r.height, theme.radius.panel)
          .lineStyle(theme.control.borderWidth, theme.graphics.panelStroke, 1)
          .strokeRoundedRect(r.x, r.y, r.width, r.height, theme.radius.panel);
        names[i].setColor(on ? theme.colors.gold : theme.colors.heading);
      });
      const i = boons.findIndex((b) => b.id === selected);
      this.markTile(marks, i >= 0 ? tiles[i] : null);
      take.setEnabled(selected !== null);
      take.setLabel(selected === 'trim-two' ? 'Choose 2 to remove' : selected ? 'Take this boon' : 'Choose a boon');
      for (const obj of detail) obj.destroy();
      detail = [];
      if (i < 0) {
        detail = this.columnHint(col.body, `${pressVerb()} a boon to read it here. It lasts for this run.`);
        return;
      }
      detail = this.columnText(col.body, (x, width) => {
        const y = this.eyebrow(x, 0, 'Your boon', width);
        const name = this.text(x, y, boons[i].name, type.h1, theme.colors.heading, { display: true, bold: true, wrap: width });
        const text = this.text(x, name.y + name.height + 8, boons[i].text, type.body, theme.colors.body, { wrap: width });
        return text.y + text.height;
      });
    };
    refresh();
  }

  // ------------------------------------------------------------------ rows of offered cards

  /**
   * Offered cards in a row (a reward, an event's pick, the shop): the heading
   * line over the tiles, a tap selecting (the shop's toggling its cart), a
   * hold reading a card in full. Returns the tiles' rects and their captions.
   */
  private cardRowScreen(layout: StoryScreenLayout, heading: string, ids: readonly string[], captions: boolean, onTap: (index: number) => void): OfferedRow {
    if (this.desktop) return this.faceRowScreen(layout, heading, ids, captions, onTap);
    const main = layout.shell.main;
    const head = this.text(main.x + main.width / 2, main.y, heading, this.type.body, theme.colors.body, { wrap: main.width, align: 'center' }).setOrigin(0.5, 0);
    const area = { x: main.x, y: head.y + head.height + COMPACT.gap, width: main.width, height: Math.max(0, main.y + main.height - head.y - head.height - COMPACT.gap) };
    const row = storyCardRow(area, ids.length, layout.k, captions);
    const art = ids.map((id, i) => new PackTile(this.scene, row.tiles[i]).showFace(def(CARD_DB, id), 'white'));
    const under = captions ? STORY_COMPACT.captionH : 0;
    this.tileInput(area, { count: ids.length, at: (i) => ({ ...row.tiles[i], height: row.tiles[i].height + under }) }, ids, onTap);
    return { tiles: row.tiles, captionRects: row.captions, mark: (g, r) => this.markTile(g, r), dim: (i, on) => art[i].setAlpha(on ? 0.45 : 1) };
  }

  /** The same row on desktop: whole card faces, so every offer can be read against the others. */
  private faceRowScreen(layout: StoryScreenLayout, heading: string, ids: readonly string[], captions: boolean, onTap: (index: number) => void): OfferedRow {
    const main = layout.shell.main;
    const head = this.text(main.x + main.width / 2, 0, heading, this.type.h2, theme.colors.heading, { bold: true, align: 'center' }).setOrigin(0.5, 0);
    const row = storyFaceRow(main, ids.length, CARD_H / CARD_W, head.height, captions);
    head.setY(row.headY).setShadow(0, 1, theme.colors.panelFill, 6, false, true);
    const cards = row.cards;
    ids.forEach((id, i) => {
      const c = cards[i];
      new CardView(this.scene, c.x + c.width / 2, c.y + c.height / 2).setScale(c.width / CARD_W).setCard(def(CARD_DB, id), { fx: 'full', artTier: 'primary' });
    });
    // A shade over the face, not the card's own alpha: its layers would show through each other.
    const shades = cards.map((c) => this.scene.add.graphics().fillStyle(theme.graphics.dim, 0.6).fillRoundedRect(c.x, c.y, c.width, c.height, FACE_RADIUS).setVisible(false));
    const hover = this.scene.add.graphics();
    const under = captions ? COMPACT.gap + STORY_COMPACT.priceH : 0;
    this.tileInput(main, { count: ids.length, at: (i) => ({ ...cards[i], height: cards[i].height + under }) }, ids, onTap, null, (i) => {
      hover.clear();
      if (i >= 0) hover.lineStyle(2, colorInt(theme.colors.heading), 0.85).strokeRoundedRect(cards[i].x - 2, cards[i].y - 2, cards[i].width + 4, cards[i].height + 4, FACE_RADIUS + 2);
    });
    return { tiles: cards, captionRects: row.captions, mark: (g, r) => this.markFace(g, r), dim: (i, on) => shades[i].setVisible(on) };
  }

  /** The card reward (N-35): the offers, the pick in the column, Skip and Add to deck. */
  buildReward(run: StoryRun, options: readonly string[], waiting: number): void {
    const layout = this.layout();
    const after = waiting > 1 ? ` · ${waiting - 1} more after this` : '';
    // A run started at Act 2 or Endless picks its first cards before any fight.
    const opening = run.fightsPlayed === 0;
    this.header(layout, opening ? 'Starting cards' : 'Victory', `${opening ? 'Card pick' : 'Card reward'}${after}`, run);
    this.pickScreen(layout, run, 'Add one card to your run deck, or skip it', options, 'Skip', () => {
      const result = takeCardReward(this.host.story, null);
      if (!result.ok) return this.host.refused(result.reason);
      this.host.commit();
    }, (id) => {
      const result = takeCardReward(this.host.story, id);
      if (!result.ok) return this.host.refused(result.reason);
      this.host.commit();
    });
  }

  /** An event's "add a card of your choice" step: the offers, the pick, Back and Add to deck. */
  buildEventPick(run: StoryRun, title: string, options: readonly string[], back: () => void, take: (id: string) => void): void {
    const layout = this.layout();
    this.header(layout, title, 'Choose a card to add to your run deck', run);
    this.pickScreen(layout, run, 'Choose a card to add to your run deck', options, 'Back', back, take);
  }

  private pickScreen(layout: StoryScreenLayout, run: StoryRun, heading: string, options: readonly string[], secondary: string, onSecondary: () => void, onTake: (id: string) => void): void {
    let selected = -1;
    const col = layout.column;
    let detail: Phaser.GameObjects.GameObject[] = [];
    const row = this.cardRowScreen(layout, heading, options, false, (i) => {
      selected = selected === i ? -1 : i;
      refresh();
    });
    const marks = this.scene.add.graphics();
    compactButton(this.scene, col.secondary, secondary, { onTap: onSecondary });
    const add = compactButton(this.scene, col.primary, 'Add to deck', { variant: 'primary', onTap: () => {
      if (selected >= 0) onTake(options[selected]);
    } });
    this.noticeLine(col.body);
    const refresh = (): void => {
      row.mark(marks, selected >= 0 ? row.tiles[selected] : null);
      add.setEnabled(selected >= 0);
      for (const obj of detail) obj.destroy();
      if (selected < 0) {
        detail = this.columnHint(col.body, `${pressVerb()} a card to choose it. ${readHint()}`, [{ copy: `Run deck: ${cardCount(run.deck.length)}.` }]);
        return;
      }
      detail = this.cardDetail(col.body, 'Your pick', def(CARD_DB, options[selected]), [{ copy: `Run deck ${run.deck.length} → ${cardCount(run.deck.length + 1)}.`, spare: true }], this.desktop);
    };
    refresh();
  }

  // ------------------------------------------------------------------ the shop

  /** The shop (N-36): the stock with prices, the last card tapped in the column, and the way out, which buys the cart. */
  buildShop(run: StoryRun, node: StoryNode): void {
    const layout = this.layout();
    const stock = shopStock(run, node, CARD_DB);
    const floor = runMap(run).floors.findIndex((f) => f.some((n) => n.id === node.id)) + 1;
    this.header(layout, 'Shop', `${floor > 0 ? `Floor ${floor} · ` : ''}spend run gold, then leave`, run);
    let cart: string[] = [];
    let focus = -1;
    const ids = stock.map((o) => o.cardId);
    const row = this.cardRowScreen(layout, 'Cards you buy join your run deck', ids, true, (i) => {
      const id = ids[i];
      if (cart.includes(id)) cart = cart.filter((c) => c !== id);
      else if (shopCartState(run.gold, stock, cart).addable.has(id)) cart = [...cart, id];
      focus = i;
      refresh();
    });
    const prices = stock.map((offer, i) => (this.desktop ? this.pricePlate(row.captionRects[i], offer.price) : this.priceLine(row.captionRects[i], offer.price)));
    const col = layout.column;
    // Buying ends the visit, so one gold button says both; with a cart, leaving without it takes its own.
    const leaveWith = (cards: readonly string[]): void => {
      const result = resolveShop(this.host.story, CARD_DB, cards);
      if (!result.ok) return this.host.refused(result.reason);
      this.host.commit();
    };
    const { over, body: overBody } = storyOverFoot(col);
    const skip = compactButton(this.scene, over, 'Leave without buying', { onTap: () => leaveWith([]) });
    const go = compactButton(this.scene, col.foot, 'Leave', { variant: 'primary', onTap: () => leaveWith(cart) });
    this.noticeLine(overBody);
    let detail: Phaser.GameObjects.GameObject[] = [];
    let cartMarks: Phaser.GameObjects.Graphics[] = [];
    const refresh = (): void => {
      const state = shopCartState(run.gold, stock, cart);
      for (const g of cartMarks) g.destroy();
      cartMarks = [];
      stock.forEach((offer, i) => {
        const inCart = cart.includes(offer.cardId);
        const can = state.addable.has(offer.cardId);
        row.dim(i, !inCart && !can);
        prices[i](inCart, can);
        if (!inCart) return;
        const g = this.scene.add.graphics();
        row.mark(g, row.tiles[i]);
        cartMarks.push(g);
      });
      const body = cart.length ? overBody : col.body;
      skip.container.setVisible(cart.length > 0);
      go.setLabel(cart.length ? `Buy ${cart.length} and leave · ${state.spent}` : 'Leave');
      for (const obj of detail) obj.destroy();
      const status = `Cart: ${state.spent} gold. ${state.left} left.`;
      if (focus < 0) {
        detail = this.columnHint(body, `${pressVerb()} a card to add it to your cart. ${readHint()}`, [{ copy: status }]);
        return;
      }
      const offer = stock[focus];
      const inCart = cart.includes(offer.cardId);
      const can = state.addable.has(offer.cardId);
      detail = this.cardDetail(body, inCart ? 'In your cart' : 'Selected', def(CARD_DB, offer.cardId), [
        inCart || can ? { copy: `${offer.price} gold. For this run only.`, spare: true } : { copy: `${offer.price} gold: not enough left.`, color: theme.colors.danger },
        { copy: status, color: theme.colors.gold, spare: true },
      ], this.desktop);
    };
    refresh();
  }

  /** A price under a tile: the coin and the number. Returns its redraw for the cart's state. */
  private priceLine(r: Rect, price: number): (inCart: boolean, can: boolean) => void {
    const coin = Math.round(this.type.label * 1.2);
    const t = this.text(0, r.y + r.height / 2, String(price), this.type.label, theme.colors.gold, { bold: true }).setOrigin(0, 0.5);
    const w = coin + 4 + t.width;
    const x = r.x + (r.width - w) / 2;
    const icon = this.scene.add.image(x + coin / 2, r.y + r.height / 2, bakeUiIcon(this.scene, 'gold')).setDisplaySize(coin, coin);
    t.setX(x + coin + 4);
    return (inCart, can) => {
      t.setColor(inCart ? theme.colors.gold : can ? theme.colors.heading : theme.colors.muted);
      icon.setAlpha(inCart || can ? 1 : 0.45);
    };
  }

  /** A price under a full card, on its own plate, which also says when it is in the cart or out of reach. */
  private pricePlate(r: Rect, price: number): (inCart: boolean, can: boolean) => void {
    const size = this.type.h2;
    const coin = Math.round(size * 1.1);
    const cy = r.y + r.height / 2;
    const plate = this.scene.add.graphics();
    const icon = this.scene.add.image(0, cy, bakeUiIcon(this.scene, 'gold')).setDisplaySize(coin, coin);
    const amount = this.text(0, cy, String(price), size, theme.colors.gold, { bold: true }).setOrigin(0, 0.5);
    const note = this.text(0, cy, '', this.type.label, theme.colors.body, { bold: true }).setOrigin(0, 0.5);
    return (inCart, can) => {
      note.setText(inCart ? 'In your cart' : can ? '' : 'Not enough gold').setColor(inCart ? theme.colors.gold : theme.colors.danger);
      amount.setColor(can || inCart ? theme.colors.gold : theme.colors.body);
      const w = 14 + coin + 6 + amount.width + (note.text ? 10 + note.width : 0) + 14;
      const x = Math.round(r.x + (r.width - w) / 2);
      plate.clear()
        .fillStyle(theme.graphics.panelFill, theme.alpha.panel).fillRoundedRect(x, r.y, w, r.height, r.height / 2)
        .lineStyle(inCart ? 2 : theme.control.borderWidth, inCart ? colorInt(theme.colors.gold) : theme.graphics.panelStroke, 1).strokeRoundedRect(x, r.y, w, r.height, r.height / 2);
      icon.setX(x + 14 + coin / 2);
      amount.setX(x + 14 + coin + 6);
      note.setX(amount.x + amount.width + 10);
    };
  }

  // ------------------------------------------------------------------ the run deck as a grid

  /**
   * Run-deck cards as a scrolling grid of tiles in `area` (copies counted on
   * the tile); a tap calls `onTap`, a hold reads the card. Returns the redraw
   * for the picked marks (`picked` counts a card's picks).
   */
  private deckGrid(area: Rect, k: number, entries: readonly { id: string; count: number }[], picked: (id: string) => number, onTap: ((id: string) => void) | null, parent: Phaser.GameObjects.Container | null = null, sheet?: ModalShell): () => void {
    const grid = limitedTileGrid(area, entries.length, k, { minW: STORY_COMPACT.tileMinW, aspect: STORY_COMPACT.tileAspect });
    const list = this.scene.add.container(0, area.y);
    parent?.add(list);
    entries.forEach((e, i) => list.add(new PackTile(this.scene, grid.cells[i]).showFace(def(CARD_DB, e.id), 'white', e.count > 1 ? { chip: `${e.count}×` } : {})));
    const marks = this.scene.add.graphics();
    list.add(marks);
    // On a sheet the grid scrolls while that sheet is on top (the sheet is itself a modal).
    const scroll = bindMenuScroll(this.scene, list, area, grid.contentH, () => this.inspecting !== null, [], 0, sheet);
    const ids = entries.map((e) => e.id);
    this.tileInput(area, listCells(area, () => scroll.offset(), grid.cells), ids, (i) => onTap?.(ids[i]), parent);
    const redraw = (): void => {
      marks.clear();
      entries.forEach((e, i) => {
        if (picked(e.id) > 0) this.markTile(marks, grid.cells[i], true, true);
      });
    };
    redraw();
    return redraw;
  }

  /** A card picked from a grid, in the column, or the hint while none is. */
  private gridDetail(body: Rect, eyebrow: string, id: string | null, hint: { copy: string; foot?: FootLine[] }, foot: readonly FootLine[]): Phaser.GameObjects.GameObject[] {
    if (!id) return this.columnHint(body, hint.copy, hint.foot);
    return this.cardDetail(body, eyebrow, def(CARD_DB, id), foot);
  }

  /** Rest: the run deck, one card to remove or none, Rest. */
  buildRest(run: StoryRun): void {
    const layout = this.layout();
    const minDeck = storyActByNumber(run.act)?.economy.minDeckSize ?? 0;
    const canTrim = run.deck.length - 1 >= minDeck;
    this.header(layout, 'Rest', canTrim ? 'Remove one card from your run deck, or keep it whole' : 'Your run deck stays whole', run);
    let picked: string | null = null;
    const col = layout.column;
    const rest = compactButton(this.scene, col.foot, 'Rest', { variant: 'primary', onTap: () => {
      const result = resolveRest(this.host.story, picked);
      if (!result.ok) return this.host.refused(result.reason);
      this.host.commit();
    } });
    this.noticeLine(col.body);
    let detail: Phaser.GameObjects.GameObject[] = [];
    const hint = canTrim
      ? { copy: `${pressVerb()} a card to remove it from your run deck. ${readHint()}`, foot: [{ copy: `Run deck: ${cardCount(run.deck.length)}.` }] }
      : { copy: `${restFloorNote(minDeck)} Rest to go on.` };
    const redraw = this.deckGrid(layout.shell.main, layout.k, deckEntries(run.deck), (id) => (id === picked ? 1 : 0), canTrim ? (id) => {
      picked = picked === id ? null : id;
      refresh();
    } : null);
    const refresh = (): void => {
      redraw();
      rest.setLabel(picked ? 'Remove and rest' : 'Rest');
      for (const obj of detail) obj.destroy();
      detail = this.gridDetail(col.body, 'Remove', picked, hint, [{ copy: `Run deck ${run.deck.length} → ${cardCount(run.deck.length - 1)}.`, spare: true }]);
    };
    refresh();
  }

  /** Act cleared (N-37): the run deck, one card kept for the collection, Keep this card. */
  buildKeep(run: StoryRun): void {
    const layout = this.layout();
    this.header(layout, `Act ${run.act} cleared`, 'Keep one card from your run deck', run);
    let picked: string | null = null;
    const col = layout.column;
    const keep = compactButton(this.scene, col.foot, 'Choose a card', { variant: 'primary', onTap: () => {
      if (!picked) return;
      const result = claimKeep(this.host.save, CARD_DB, picked);
      if (!result.ok) return this.host.refused(result.reason);
      const ending = endingSceneFor(run.characterId, run.act);
      this.host.commit({ keptCardId: picked, ...(ending ? { storyScene: { id: ending.id, then: 'screen' as const } } : {}) });
    } });
    this.noticeLine(col.body);
    let detail: Phaser.GameObjects.GameObject[] = [];
    const rest = 'The rest of the run deck stays with the run.';
    const redraw = this.deckGrid(layout.shell.main, layout.k, keepOptions(run).map((id) => ({ id, count: 1 })), (id) => (id === picked ? 1 : 0), (id) => {
      picked = picked === id ? null : id;
      refresh();
    });
    const refresh = (): void => {
      redraw();
      keep.setEnabled(!!picked);
      keep.setLabel(picked ? 'Keep this card' : 'Choose a card');
      for (const obj of detail) obj.destroy();
      detail = this.gridDetail(col.body, 'You keep', picked,
        { copy: `${pressVerb()} the card you want to keep. It joins your collection. ${rest}` },
        [{ copy: `It joins your collection. ${rest}`, spare: true }]);
    };
    refresh();
  }

  /**
   * An act cleared (N-37): the kept card, what the win opened, and the ways on.
   * Act 1 goes on into Act 2 or Endless; the last act only ends the run.
   */
  buildCleared(run: StoryRun): void {
    const character = storyCharacterById(run.characterId);
    const rival = lastRival(run);
    const kept = this.host.keptCardId && CARD_DB[this.host.keptCardId] ? this.host.keptCardId : null;
    const { column } = this.ending({
      run,
      art: storyEndingArt('cleared', character, rival, run.act),
      rival,
      won: true,
      title: `Act ${run.act} cleared`,
      line: `${this.heroineName(run)} defeated ${rival ? rivalShortName(rival.name) : 'the boss'}`,
      numbers: endingNumbers(run, 'cleared'),
      keptCardId: kept,
    });
    const opened = clearedRunUnlocks(this.host.story);
    const nextAct = nextStoryAct(run);
    // Endless follows Act 1 (P9).
    const endless = run.act === 1;
    const finish = (): ReturnType<typeof finishClearedRun> => finishClearedRun(this.host.story);
    if (!endless && nextAct === null) {
      this.columnText(column.body, (x, width) => {
        const y = opened.characters.length ? this.unlockTiles(x, this.eyebrow(x, 0, 'Unlocked', width), width, opened.characters) : 0;
        return y + this.text(x, y, 'The run ends here.', this.type.body, theme.colors.body, { wrap: width }).height;
      });
      this.noticeLine(column.body);
      compactButton(this.scene, column.foot, 'Finish run', { variant: 'primary', onTap: () => {
        const result = finish();
        if (!result.ok) return this.host.refused(result.reason);
        this.host.commit();
      } });
      return;
    }
    // With Act 2 in the foot, Finish run and Endless share the row over it, kept apart.
    const { over, body } = storyOverFoot(column, nextAct === null ? GAP_FLOORS.destructive : undefined);
    const half = (over.width - GAP_FLOORS.destructive) / 2;
    const finishAt = nextAct === null ? over : { ...over, width: half };
    const endlessAt = nextAct === null ? column.foot : { ...over, x: over.x + over.width - half, width: half };
    this.columnText(body, (x, width) => {
      let y = opened.characters.length || opened.endless ? this.eyebrow(x, 0, 'Unlocked', width) : 0;
      y = this.unlockTiles(x, y, width, opened.characters);
      const way = (title: string, note: string): void => {
        y += this.text(x, y, title, this.type.h2, theme.colors.heading, { display: true, bold: true, wrap: width }).height + 4;
        y += this.text(x, y, note, this.type.label, theme.colors.body, { wrap: width }).height + 8;
      };
      if (nextAct !== null) way(opened.endless ? `Act ${nextAct} is open` : `Act ${nextAct}`, ACT2_NOTE);
      way(opened.endless ? 'Endless is open' : 'Endless', ENDLESS_NOTE);
      return y + this.text(x, y, GO_ON_NOTE, this.type.label, theme.colors.body, { wrap: width }).height;
    });
    this.noticeLine(body);
    compactButton(this.scene, finishAt, 'Finish run', { onTap: () => this.confirmEndRun({
      title: 'Finish this run?',
      message: `The run ends here with Act ${run.act} cleared. Your kept card is already in your collection.`,
      label: 'Finish run',
      end: finish,
    }) });
    compactButton(this.scene, endlessAt, nextAct === null ? 'Go on to Endless' : 'Endless', { variant: nextAct === null ? 'primary' : undefined, onTap: () => {
      const result = enterEndless(this.host.story);
      if (!result.ok) return this.host.refused(result.reason);
      const intro = endlessIntroSceneDue(this.host.story);
      this.host.commit(intro ? { storyScene: { id: intro.id, then: 'screen' } } : {});
    } });
    if (nextAct === null) return;
    compactButton(this.scene, column.foot, `Go on to Act ${nextAct}`, { variant: 'primary', onTap: () => {
      const result = enterNextAct(this.host.story);
      if (!result.ok) return this.host.refused(result.reason);
      this.host.commit();
    } });
  }

  /**
   * A beaten endless rival: the run's records, then go on to the next loop or
   * end the run there (asked first: ending cannot be undone).
   */
  buildLoopCleared(run: StoryRun, loop: number): void {
    const story = this.host.story;
    const rival = lastRival(run);
    const { column } = this.ending({
      run,
      art: storyEndingArt('loop', storyCharacterById(run.characterId), rival),
      rival,
      won: true,
      title: `Loop ${loop} cleared`,
      line: `${this.heroineName(run)} defeated ${rival ? rivalShortName(rival.name) : 'her rival'}`,
      numbers: endingNumbers(run, 'cleared'),
    });
    const { over, body } = storyOverFoot(column, GAP_FLOORS.destructive);
    this.columnNotes(body, 'Records', endlessRecordLines(story, run));
    this.noticeLine(body);
    compactButton(this.scene, over, 'End run', { onTap: () => this.confirmEndRun({
      title: 'End this run?',
      message: `The run ends here with ${loopsCleared(loop)}. Your best run is already saved.`,
      label: 'End run',
      end: () => abandonRun(story),
    }) });
    compactButton(this.scene, column.foot, `Go on to loop ${loop + 1}`, { variant: 'primary', onTap: () => {
      const result = nextEndlessLoop(story);
      if (!result.ok) return this.host.refused(result.reason);
      this.host.commit();
    } });
  }

  /** A run that is over, by a lost duel or by choice: how far it came, what it counted for, and a new one. */
  buildRunOver({ run, how }: StoryRunEnd): void {
    const story = this.host.story;
    const rival = how === 'lost' ? lastRival(run) : null;
    const who = this.heroineName(run);
    const { column } = this.ending({
      run,
      art: storyEndingArt(how, storyCharacterById(run.characterId), rival, run.act),
      rival,
      won: false,
      title: how === 'lost' ? 'Run over' : 'Run abandoned',
      line: rival ? `${rivalShortName(rival.name)} defeated ${who}` : `${who} · ${stageLabel(run)}`,
      numbers: endingNumbers(run, how),
    });
    const opened = endedRunUnlocks(story, run);
    const notes = endedRunNotes(story, run);
    if (opened.length) this.columnText(column.body, (x, width) => this.unlockTiles(x, this.eyebrow(x, 0, 'Unlocked', width), width, opened) - COMPACT.gap);
    else this.columnNotes(column.body, notes.heading, notes.lines);
    compactButton(this.scene, column.foot, 'Start a new run', { variant: 'primary', onTap: () => this.host.commit() });
  }

  private heroineName(run: StoryRun): string {
    const character = storyCharacterById(run.characterId);
    return character ? shortName(character) : 'Your heroine';
  }

  /** A heading and its lines on the column's plate. */
  private columnNotes(body: Rect, heading: string, lines: readonly string[]): void {
    this.columnText(body, (x, width) => lines.reduce(
      (y, copy) => y + this.text(x, y, copy, this.type.body, theme.colors.body, { wrap: width }).height + 8,
      this.eyebrow(x, 0, heading, width),
    ) - 8);
  }

  /**
   * A run's end: its painting, the heroine and her rival with the loser in
   * shade, the kept card full size between them, and the run's numbers. The
   * caller writes the column. Returns the layout.
   */
  private ending(spec: EndingSpec): StoryEndingLayout {
    const scene = this.scene;
    const stage = this.stage;
    const type = this.type;
    const gold = colorInt(theme.colors.gold);
    const kept = spec.keptCardId ?? null;
    const titleSize = this.desktop ? ENDING_TITLE : type.displayXL;
    const lineSize = this.desktop ? type.h2 : Math.round(type.body * 1.15);
    const lineOpts: TextOpts = { display: true, bold: true, align: 'center', wrap: storyEndingTitleW(stage.content) };
    const valueSize = this.desktop ? type.displayXL - 4 : type.h1;
    const labelOpts: TextOpts = { align: 'center', wrap: storyEndingStatW(stage.content, spec.numbers.length) - 8 };
    const titleH = this.heightOf(spec.title, titleSize, { display: true, bold: true });
    const valueH = this.heightOf('0', valueSize, { display: true, bold: true });
    const labelH = Math.max(...spec.numbers.map(({ label }) => this.heightOf(label, type.label, labelOpts)));
    const hasFigure = spec.art.rival !== null && scene.textures.exists(storyTextureKey(spec.art.rival));
    const l = storyEndingLayout(stage.content, stage, {
      cardAspect: kept ? (this.desktop ? CARD_H / CARD_W : STORY_COMPACT.tileAspect) : null,
      rival: spec.rival ? (hasFigure ? 'figure' : 'framed') : null,
      titleH: titleH + 2 + this.heightOf(spec.line, lineSize, lineOpts),
      captionH: this.heightOf('A', type.label) + 8,
      statH: valueH + labelH + 4,
      stats: spec.numbers.length,
    });

    const still = spec.art.background ? storyTextureKey(spec.art.background) : '';
    if (scene.textures.exists(still)) {
      const img = scene.add.image(stage.width / 2, stage.height / 2, still);
      img.setScale(Math.max(stage.width / img.width, stage.height / img.height));
    }
    // Light behind the kept card, under the shades the title and the numbers read on.
    const lights = l.card ? this.cardLight(l.card) : [];
    this.fade({ x: 0, y: 0, width: stage.width, height: l.title.y + l.title.height + stage.height * 0.15 }, 0.9, 'top');
    this.fade({ x: 0, y: stage.height * 0.6, width: stage.width, height: stage.height * 0.4 }, 0.9, 'bottom');

    const figure = (id: string, r: Rect, lost: boolean): Phaser.GameObjects.Image | null => {
      const key = storyTextureKey(id);
      if (!scene.textures.exists(key)) return null;
      const img = scene.add.image(r.x, r.y, key).setOrigin(0, 0).setDisplaySize(r.width, r.height);
      return lost ? img.setTint(BEATEN_TINT) : img;
    };
    const rival = l.rival && hasFigure ? figure(spec.art.rival!, l.rival, spec.won) : null;
    const heroine = spec.art.heroine ? figure(spec.art.heroine, l.heroine, spec.rival !== null && !spec.won) : null;
    if (l.rival && spec.rival && !hasFigure) this.framedRival(l.rival, spec.rival, spec.won);

    const mid = l.title.x + l.title.width / 2;
    const title = this.text(mid, l.title.y, spec.title, titleSize, theme.colors.gold, { display: true, bold: true }).setOrigin(0.5, 0);
    const line = this.text(mid, title.y + title.height + 2, spec.line, lineSize, theme.colors.heading, lineOpts).setOrigin(0.5, 0);
    const rule = scene.add.graphics().lineStyle(1.5, gold, 0.9);
    const ruleY = title.y + title.height / 2;
    const ruleW = Math.min(80, (l.title.width - title.width) / 2 - 16);
    if (ruleW > 16) for (const side of [-1, 1]) rule.lineBetween(mid + side * (title.width / 2 + 16), ruleY, mid + side * (title.width / 2 + 16 + ruleW), ruleY);

    const face = kept && l.card ? this.keptCard(kept, l.card) : null;
    if (spec.keptCardId !== undefined) this.plaque(mid, l.caption.y, l.card ? 'Kept for your collection' : 'Your kept card is in your collection', l.caption.height);

    spec.numbers.forEach(({ n, label }, i) => {
      const r = l.stats[i];
      this.panelAt(r, 0.9);
      this.text(r.x + r.width / 2, r.y + 4, n.toLocaleString('en-US'), valueSize, theme.colors.gold, { display: true, bold: true }).setOrigin(0.5, 0);
      this.text(r.x + r.width / 2, r.y + valueH, label, type.label, theme.colors.body, labelOpts).setOrigin(0.5, 0);
    });
    compactIconButton(scene, l.shell.back!.visual, 'back', () => this.host.leave());

    if (this.host.save.settings.animations !== 'full' || prefersReducedMotion()) return l;
    const enter = (targets: (Phaser.GameObjects.GameObject | null)[], from: object, delay: number, duration: number, ease = 'Cubic.easeOut'): void => {
      scene.tweens.add({ targets: targets.filter((t) => t !== null), ...from, delay, duration, ease });
    };
    enter([heroine], { x: { from: l.heroine.x - 60, to: l.heroine.x }, alpha: { from: 0, to: 1 } }, 0, 450);
    if (rival) enter([rival], { x: { from: rival.x + 40, to: rival.x }, alpha: { from: 0, to: 1 } }, 150, 450);
    enter([title, line, rule], { alpha: { from: 0, to: 1 } }, 200, 400);
    // The card lands, and its light comes up with it.
    for (const light of lights) enter([light], { alpha: { from: 0, to: light.alpha } }, 550, 600);
    if (lights.length) addLoop(scene, { targets: lights[0], angle: 360, duration: 90_000, repeat: -1 });
    if (face) enter([face], { scale: { from: face.scale * 1.25, to: face.scale }, alpha: { from: 0, to: 1 } }, 450, 380, 'Back.easeOut');
    return l;
  }

  /** Turning rays and a glow behind the kept card. */
  private cardLight(card: Rect): Phaser.GameObjects.Image[] {
    const cx = card.x + card.width / 2;
    const cy = card.y + card.height / 2;
    const light = (key: string, w: number, h: number, alpha: number): Phaser.GameObjects.Image => this.scene.add.image(cx, cy, key)
      .setTint(colorInt(theme.colors.gold)).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(w, h).setAlpha(alpha);
    return [
      light(this.bakeRays(), card.height * 2.3, card.height * 2.3, 0.45),
      light(bakeStopGlow(this.scene, 128), card.width * 2.3, card.height * 1.75, 0.5),
    ];
  }

  /** The kept card: its whole face on desktop, the tile the phone's rows use. A press reads it. Returns the face, to land it. */
  private keptCard(id: string, r: Rect): CardView | null {
    const face = this.desktop
      ? new CardView(this.scene, r.x + r.width / 2, r.y + r.height / 2).setScale(r.width / CARD_W).setCard(def(CARD_DB, id), { fx: 'full', artTier: 'primary' })
      : null;
    if (!face) new PackTile(this.scene, r).showFace(def(CARD_DB, id), 'white');
    this.tileInput(r, { count: 1, at: () => r }, [id], () => this.inspect(id));
    return face;
  }

  /** A rival with no portrait of her own: her card art in a frame. */
  private framedRival(r: Rect, rival: Avatar, lost: boolean): void {
    this.scene.add.graphics().fillStyle(theme.graphics.dim, 1).fillRoundedRect(r.x, r.y, r.width, r.height, theme.radius.panel);
    const art = this.portrait(rival.portraitCardId, { x: r.x + 3, y: r.y + 3, width: r.width - 6, height: r.height - 6 });
    if (lost) art?.setTint(BEATEN_ART_TINT);
    this.scene.add.graphics().lineStyle(3, lost ? theme.graphics.panelStroke : colorInt(theme.colors.gold), 1).strokeRoundedRect(r.x, r.y, r.width, r.height, theme.radius.panel);
  }

  /** Rays from the centre, fading out before the edge. */
  private bakeRays(): string {
    const key = 'story-rays';
    if (this.scene.textures.exists(key)) return key;
    const size = 700;
    const c = size / 2;
    const tex = this.scene.textures.createCanvas(key, size, size)!;
    const ctx = tex.getContext();
    const g = ctx.createRadialGradient(c, c, 0, c, c, c);
    for (const [at, a] of [[0, 0.9], [0.45, 0.4], [1, 0]] as const) g.addColorStop(at, `rgba(255, 255, 255, ${a})`);
    ctx.fillStyle = g;
    const spokes = 20;
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * Math.PI * 2;
      // Wide and narrow rays by turns.
      const half = (Math.PI / spokes) * (i % 2 ? 0.3 : 0.55);
      ctx.beginPath();
      ctx.moveTo(c, c);
      ctx.arc(c, c, c, a - half, a + half);
      ctx.closePath();
      ctx.fill();
    }
    tex.refresh();
    return key;
  }

  /** The heroines a run just opened, down the column's words: the art over the name on desktop, beside it on the phone. Returns the next line. */
  private unlockTiles(x: number, top: number, width: number, characters: readonly StoryCharacter[]): number {
    const stroke = 1.5;
    let y = top;
    for (const character of characters) {
      const r = this.desktop ? { x: x + stroke, y: y + stroke, width: width - 2 * stroke, height: 150 } : { x: x + stroke, y: y + stroke, width: 48, height: 48 };
      this.portrait(character.darlingId, r);
      if (this.desktop) compactScrim(this.scene, r, 0.45);
      this.scene.add.graphics().lineStyle(stroke, colorInt(theme.colors.gold), 1).strokeRect(r.x, r.y, r.width, r.height);
      const nameX = this.desktop ? r.x + 10 : r.x + r.width + 10;
      const name = this.text(nameX, 0, shortName(character), this.type.h2, theme.colors.gold, { display: true, bold: true });
      const words = this.text(nameX, 0, 'is now playable', this.type.body, theme.colors.body);
      const block = name.height - 2 + words.height;
      name.setY(this.desktop ? r.y + r.height - 8 - block : r.y + Math.max(0, (r.height - block) / 2));
      words.setY(name.y + name.height - 2);
      y = Math.max(r.y + r.height, words.y + words.height) + COMPACT.gap;
    }
    return y;
  }

  /** A short gold line on its own small plate, centred on `cx`. */
  private plaque(cx: number, y: number, copy: string, h: number): void {
    const t = this.text(cx, y + h / 2, copy, this.type.label, theme.colors.gold, { bold: true }).setOrigin(0.5);
    const w = t.width + 24;
    this.scene.add.graphics().fillStyle(theme.graphics.panelFill, 0.92).fillRoundedRect(cx - w / 2, y, w, h, h / 2);
    this.scene.children.bringToTop(t);
  }

  /** Ask before ending a cleared run for good; what it earned is already kept. */
  private confirmEndRun(ask: { title: string; message: string; label: string; end: () => { ok: true } | { ok: false; reason: string } }): void {
    if (this.sheet) return;
    const under = this.host.interactiveTargets();
    compactDialog(this.scene, {
      title: ask.title,
      message: ask.message,
      secondary: { label: 'Keep going', onTap: (close) => close() },
      primary: { label: ask.label, variant: 'danger', onTap: (close) => {
        close();
        const result = ask.end();
        if (!result.ok) return this.host.refused(result.reason);
        this.host.commit();
      } },
      dismissal: 'dismissible',
      onClose: () => this.host.guard.close(),
    });
    this.host.guard.open(under);
  }

  // ------------------------------------------------------------------ the run deck sheet

  /**
   * The run deck over the screen: view only (`limit` 0), or pick between
   * `min` and `limit` cards and confirm (Travel Light, an event's removal).
   */
  deckSheet(opts: { title: string; note: string; deck: readonly string[]; limit: number; min?: number; confirm?: (ids: string[]) => string; onConfirm?: (ids: string[]) => void }): void {
    if (this.sheet) return;
    const min = Math.min(opts.limit, opts.min ?? opts.limit);
    const ready = (n: number): boolean => n >= min && n <= opts.limit;
    const { shell, layout } = this.fullSheet(opts.title, opts.note);
    const c = shell.container;
    const col = layout.column;
    let picked: string[] = [];
    const before = new Set(this.scene.children.list);
    let detail: Phaser.GameObjects.GameObject[] = [];
    let confirm: CompactButton | null = null;
    const redraw = this.deckGrid(layout.shell.main, layout.k, deckEntries(opts.deck), (id) => picked.filter((p) => p === id).length, opts.limit > 0 ? (id) => {
      picked = togglePick(picked, id, opts.limit, opts.deck);
      refresh();
    } : null, c, shell);
    if (opts.limit > 0 && opts.onConfirm) {
      confirm = compactButton(this.scene, col.foot, opts.confirm?.([]) ?? 'Confirm', { variant: 'primary', onTap: () => {
        if (!ready(picked.length)) return;
        const ids = [...picked];
        shell.close();
        opts.onConfirm?.(ids);
      } });
    } else {
      compactButton(this.scene, col.foot, 'Close', { onTap: () => shell.close() });
    }
    const refresh = (): void => {
      redraw();
      for (const obj of detail) obj.destroy();
      const pre = new Set(this.scene.children.list);
      const last = picked[picked.length - 1] ?? null;
      if (opts.limit > 0) {
        let y = this.eyebrow(col.body.x, col.body.y, `Chosen ${picked.length} of ${opts.limit}`, col.body.width);
        for (const id of picked) {
          const t = this.text(col.body.x, y, def(CARD_DB, id).name, this.type.body, theme.colors.heading, { wrap: col.body.width });
          y += t.height + 2;
        }
        if (!last) this.text(col.body.x, y, `${pressVerb()} cards to choose them. ${readHint()}`, this.type.body, theme.colors.body, { wrap: col.body.width });
      } else {
        this.text(col.body.x, col.body.y, readHint().replace('one', 'a card'), this.type.body, theme.colors.body, { wrap: col.body.width });
      }
      detail = this.scene.children.list.filter((o) => !pre.has(o));
      for (const obj of detail) c.add(obj);
      confirm?.setEnabled(ready(picked.length));
      if (confirm && opts.confirm) confirm.setLabel(opts.confirm(picked));
    };
    c.add(this.scene.children.list.filter((obj) => !before.has(obj)));
    refresh();
  }

  /** The run's deck, view only. */
  viewDeck(run: StoryRun): void {
    this.deckSheet({ title: 'Run deck', note: `${cardCount(run.deck.length)} for this run`, deck: run.deck, limit: 0 });
  }

  // ------------------------------------------------------------------ the map

  /**
   * The act's map (N-33): floors left to right with #654's medallions and
   * dotted trails, the stop in view in the column, and Abandon run, View deck
   * and Map key over the stop's action. The map key opens from the top bar, and by
   * itself the first time.
   */
  buildMap(run: StoryRun, openDuel: StoryNode | null): void {
    const layout = this.layout();
    const type = this.type;
    const character = storyCharacterById(run.characterId);
    const map = runMap(run);
    const legal = openDuel ? [] : legalNextNodes(this.host.story);
    const floorNow = run.nodeId ? map.floors.findIndex((f) => f.some((n) => n.id === run.nodeId)) + 1 : 0;
    const where = floorNow > 0 ? `Floor ${floorNow} of ${map.floors.length}` : `${map.floors.length} floors to the boss`;
    this.header(layout, stageLabel(run), `${character ? shortName(character) : 'Story'} · ${where}`, run);
    // The map key's button left of the deck chip would crowd the title: it lives in the column instead.
    const main = layout.shell.main;
    this.panelAt(main);
    const plan = storyMapPlan(main, map.floors, layout.k, Math.ceil(type.caption * 1.25));
    const path = new Set(run.visitedNodeIds);
    const legalIds = new Set(legal.map((n) => n.id));
    let selected: StoryNode | null = openDuel ?? (legal.length === 1 ? legal[0] : null);
    const nodes = storyMapNodes(map);
    const reachable = reachableNodeIds(nodes, run.nodeId);
    const bossNode = nodes.find((n) => n.kind === 'boss' && n.avatarId);
    const bossName = bossNode?.avatarId ? storyAvatarById(bossNode.avatarId)?.name ?? null : null;
    const highContrast = currentAccessibility().highContrast;
    const pulse = this.host.save.settings.animations === 'full' && !prefersReducedMotion();
    const gold = colorInt(theme.colors.gold);
    const at = (id: string): { x: number; y: number; r: number } => {
      const s = plan.stops.get(id)!;
      return { x: s.x, y: s.y, r: s.d / 2 };
    };
    const trails = this.scene.add.graphics();
    const spacing = Math.max(7, Math.round(9 * Math.min(layout.k, 1.3)));
    for (const node of nodes) {
      const a = at(node.id);
      for (const nextId of node.nextNodeIds) {
        const b = at(nextId);
        const walked = path.has(node.id) && path.has(nextId);
        const open = node.id === run.nodeId && legalIds.has(nextId);
        const ahead = reachable.has(nextId) && (reachable.has(node.id) || node.id === run.nodeId);
        const colour = walked || open ? gold : ahead ? colorInt(theme.colors.body) : theme.graphics.panelStroke;
        const alpha = walked || open ? 1 : ahead ? 0.75 : 0.6;
        const dot = walked ? 2.6 : open ? 2.3 : 1.8;
        for (const d of trailDots(a, a.r, b, b.r, walked || open ? spacing : spacing + 2, 4)) {
          trails.fillStyle(theme.graphics.dim, 0.75 * alpha).fillCircle(d.x, d.y + 0.6, dot + 1.1);
          trails.fillStyle(colour, alpha).fillCircle(d.x, d.y, dot);
        }
      }
    }
    let peek: StoryNode | null = null;
    let hovered: StoryNode | null = null;
    const rings = new Map<string, Phaser.GameObjects.Graphics>();
    const drawRing = (node: StoryNode): void => {
      const c = at(node.id);
      const g = rings.get(node.id)!.clear();
      if (selected?.id === node.id) g.lineStyle(theme.outline.state + 1, colorInt(theme.colors.goldHover), 1).strokeCircle(c.x, c.y, c.r + 3);
      else if (node.id === run.nodeId) g.lineStyle(theme.outline.state, gold, 1).strokeCircle(c.x, c.y, c.r + 3);
      else if (legalIds.has(node.id)) g.lineStyle(2, gold, 1).strokeCircle(c.x, c.y, c.r + 2);
      if ((hovered?.id === node.id || peek?.id === node.id) && selected?.id !== node.id) {
        g.lineStyle(2, colorInt(theme.colors.heading), 0.9).strokeCircle(c.x, c.y, c.r + (legalIds.has(node.id) || node.id === run.nodeId ? 6 : 3));
      }
    };
    const glowKey = bakeStopGlow(this.scene, 128);
    for (const node of nodes) {
      const c = at(node.id);
      const d = c.r * 2;
      const face = stopFace(node.id, path, reachable);
      const isLegal = legalIds.has(node.id);
      const isCurrent = node.id === run.nodeId;
      if (isLegal || isCurrent) {
        const halo = this.scene.add.image(c.x, c.y, glowKey).setTint(colorInt(isCurrent ? theme.colors.goldHover : theme.colors.gold));
        halo.setDisplaySize(d * 1.75, d * 1.75).setAlpha(isCurrent ? 0.75 : 0.6);
        if (isLegal && pulse) {
          const sc = halo.scaleX;
          this.scene.tweens.add({ targets: halo, alpha: { from: 0.3, to: 0.85 }, scale: { from: sc * 0.9, to: sc * 1.08 }, duration: 1100, ease: 'Sine.easeInOut', yoyo: true, repeat: -1 });
        }
      }
      const avatar = node.kind === 'boss' && node.avatarId ? storyAvatarById(node.avatarId) : null;
      const portraitKey = this.host.bossPortraitKey(avatar?.name ?? null, face, d, highContrast);
      const name = avatar ? `${NODE_KIND_LABEL[node.kind]}: ${avatar.name}` : NODE_KIND_LABEL[node.kind];
      addStopMedallion(this.scene, c.x, c.y, node.kind, face, d, highContrast, portraitKey)[0].setName(name);
      rings.set(node.id, this.scene.add.graphics());
      if (isCurrent) this.text(c.x, c.y - c.r - STOP_LABEL_GAP, 'You', type.caption, theme.colors.gold, { bold: true }).setOrigin(0.5, 1);
      else if (isLegal) this.text(c.x, c.y + c.r + STOP_LABEL_GAP, 'Next', type.caption, theme.colors.gold, { bold: true }).setOrigin(0.5, 0);
      const zone = this.scene.add.zone(c.x, c.y, plan.hit, plan.hit).setName(name).setInteractive({ useHandCursor: isLegal });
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
      bindTapButton(this.scene, zone, () => {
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

    // The column: the stop in view, then Abandon run on its own, View deck and Map key, and the stop's action.
    const col = layout.column;
    const { body, ...spots } = storyMapColumn(col);
    // The icons drop when a label and its icon would overrun the button (large text).
    const probe = this.scene.add.text(0, 0, 'View deck', { fontFamily: theme.fonts.ui, fontSize: `${theme.compactType.body}px`, fontStyle: theme.weight.w600 });
    const withIcons = probe.width + theme.compactType.body * 1.45 + 10 + 8 <= spots.viewDeck.width;
    probe.destroy();
    compactButton(this.scene, spots.viewDeck, 'View deck', { icon: withIcons ? 'deck' : undefined, onTap: () => this.viewDeck(run) });
    compactButton(this.scene, spots.mapKey, 'Map key', { icon: withIcons ? 'help' : undefined, onTap: () => this.mapKey(bossName) });
    let armed = false;
    let disarm: Phaser.Time.TimerEvent | null = null;
    const end = (): void => {
      disarm?.remove(false);
      const result = abandonRun(this.host.story);
      if (!result.ok) return this.host.refused(result.reason);
      this.host.commit({ ended: { run, how: 'abandoned' } });
    };
    // Small and outlined, so the stop's action is the one to look at; the armed button covers it, full width and red.
    const abandon = compactButton(this.scene, { ...spots.abandon, width: spots.viewDeck.width }, 'Abandon run', {
      variant: 'dangerOutline',
      onTap: (pointer) => {
        if (!this.host.save.settings.confirmDestructive) return end();
        confirm.setLabel(`${pressVerb(pointer?.wasTouch)} again to abandon`);
        arm(true);
        disarm = this.scene.time.delayedCall(ABANDON_ARM_MS, () => arm(false));
      },
    });
    const confirm = compactButton(this.scene, spots.abandon, '', { variant: 'danger', onTap: end });
    confirm.container.setVisible(false);
    const arm = (on: boolean): void => {
      if (!abandon.container.active) return;
      armed = on;
      abandon.container.setVisible(!on);
      confirm.container.setVisible(on);
      refreshPanel();
    };
    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => disarm?.remove(false));
    const go = compactButton(this.scene, col.foot, 'Choose a stop', { variant: 'primary', onTap: () => this.host.goTo(run, selected, openDuel !== null) });
    this.noticeLine(body);
    let detail: Phaser.GameObjects.GameObject[] = [];
    const refreshPanel = (): void => {
      const shown = hovered ?? peek ?? selected;
      const avatar = shown?.avatarId ? storyAvatarById(shown.avatarId) : null;
      let where = 'Next stop';
      let name = 'Choose a stop';
      let words = `${pressVerb()} a stop marked Next to pick it. ${pressVerb()} any other stop to read about it.`;
      if (shown) {
        where = shown !== selected ? 'Stop' : openDuel ? 'Your duel' : 'Next stop';
        name = avatar ? `${NODE_KIND_LABEL[shown.kind]}: ${avatar.name}` : NODE_KIND_LABEL[shown.kind];
        const summary = avatar ? `${avatar.title}. ${nodeSummary(shown.kind)}` : nodeSummary(shown.kind);
        const standing = mapStopStanding(shown.id === run.nodeId, legalIds.has(shown.id), stopFace(shown.id, path, reachable));
        words = shown === selected || legalIds.has(shown.id) ? summary : `${standing} ${summary}`;
      }
      for (const obj of detail) obj.destroy();
      // Armed, the column says what a second press does and nothing else.
      detail = armed
        ? this.columnText(body, (x, width) => this.text(x, 0, abandonNote(run, true), type.label, theme.colors.danger, { bold: true, wrap: width }).height, [], { fill: true })
        : this.columnText(body, (x, width) => {
          const head = this.text(x, 0, name, type.h2, theme.colors.heading, { display: true, bold: true, wrap: width });
          const t = this.text(x, 0, words, type.label, theme.colors.body, { wrap: width });
          const block = head.height + 2 + t.height;
          // A phone's browser bars leave room for the stop's name and words, not for the line over them.
          head.setY(this.eyebrow(x, 0, where, width, body.height - 2 * STORY_COMPACT.textPadY - block));
          t.setY(head.y + head.height + 2);
          return head.y + block;
        }, [{ copy: abandonNote(run, false), color: theme.colors.muted, size: type.caption, spare: true }], { fill: true });
      go.setEnabled(!!selected);
      go.setLabel(savedStoryDuel(run, openDuel) ? resumeDuelLabel() : selected ? nodeActionLabel(selected.kind) : 'Choose a stop');
    };
    refreshPanel();
    if (mapKeyDue(this.host.story)) this.mapKey(bossName, true);
  }

  /** The map key: every stop's medallion, name and line, two columns; Got it. `first` marks it seen. */
  mapKey(bossName: string | null, first = false): void {
    if (this.sheet) return;
    const note = `Next marks where you can go now. ${pressVerb()} any stop to read about it.`;
    const { shell, layout, subtitleShown } = this.fullSheet(MAP_KEY_TITLE, note, () => {
      if (!first) return;
      markMapKeySeen(this.host.story);
      if (!this.host.fixture) Services.save.flush();
    });
    const c = shell.container;
    const type = this.type;
    const highContrast = currentAccessibility().highContrast;
    const rows = mapKeyRows();
    const area = { x: layout.shell.main.x, y: layout.shell.main.y, width: layout.column.foot.x + layout.column.foot.width - layout.shell.main.x, height: layout.column.foot.y - COMPACT.gap - layout.shell.main.y };
    const perCol = Math.ceil(rows.length / 2);
    const colW = Math.floor((area.width - COMPACT.gap) / 2);
    const rowH = Math.floor((area.height - COMPACT.gap * (perCol - 1)) / perCol);
    const d = Math.max(24, Math.min(Math.round(STORY_COMPACT.stopD * layout.k), rowH - 8));
    rows.forEach((row, i) => {
      const r = { x: area.x + Math.floor(i / perCol) * (colW + COMPACT.gap), y: area.y + (i % perCol) * (rowH + COMPACT.gap), width: colW, height: rowH };
      c.add(this.scene.add.graphics()
        .fillStyle(theme.graphics.rowFill, 1).fillRoundedRect(r.x, r.y, r.width, r.height, theme.radius.control)
        .lineStyle(1, theme.graphics.panelStroke, theme.alpha.chrome).strokeRoundedRect(r.x, r.y, r.width, r.height, theme.radius.control));
      const portrait = row.kind === 'boss' ? this.host.bossPortraitKey(bossName, 'live', d, highContrast) : null;
      c.add(addStopMedallion(this.scene, r.x + 8 + d / 2, r.y + r.height / 2, row.kind, 'live', d, highContrast, portrait));
      const tx = r.x + 8 + d + 10;
      const tw = r.x + r.width - 8 - tx;
      const name = this.text(tx, 0, row.name, type.body, theme.colors.heading, { bold: true, wrap: tw });
      const sum = this.text(tx, 0, row.summary, type.label, theme.colors.body, { wrap: tw });
      const room = r.height - 8 - name.height - 2;
      const lineH = sum.height / Math.max(1, sum.getWrappedText().length);
      if (sum.height > room) sum.setMaxLines(Math.max(1, Math.floor(room / lineH)));
      const top = r.y + (r.height - name.height - 2 - sum.height) / 2;
      name.setY(top);
      sum.setY(top + name.height + 2);
      c.add([name, sum]);
    });
    const foot = layout.column.foot;
    const stakes = this.text(area.x, foot.y + foot.height / 2, subtitleShown ? RUN_STAKES : `${note} ${RUN_STAKES}`, type.label, theme.colors.body, { wrap: foot.x - COMPACT.gap - area.x }).setOrigin(0, 0.5);
    c.add([stakes, compactButton(this.scene, foot, sentenceCase(MAP_KEY_CLOSE), { variant: 'primary', onTap: () => shell.close() }).container]);
  }

  // ------------------------------------------------------------------ scenes and events

  /** A dark edge easing off into a still, so words over it read and it ends without a line. */
  private fade(r: Rect, alpha: number, from: 'top' | 'bottom'): Phaser.GameObjects.Image {
    const key = 'story-edge-fade';
    if (!this.scene.textures.exists(key)) {
      // Not a power of two: those wrap, and the dark end would show as a line at the clear one.
      const tex = this.scene.textures.createCanvas(key, 5, 250)!;
      const ctx = tex.getContext();
      const g = ctx.createLinearGradient(0, 0, 0, 249);
      for (const [at, a] of [[0, 1], [0.45, 0.9], [0.75, 0.35], [1, 0]] as const) g.addColorStop(at, `rgba(255, 255, 255, ${a})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 5, 250);
      tex.refresh();
    }
    return this.scene.add.image(r.x + r.width / 2, r.y + r.height / 2, key).setDisplaySize(r.width, r.height)
      .setFlipY(from === 'bottom').setTint(theme.graphics.dim).setAlpha(alpha);
  }

  /** The size of a scene's words in the band. */
  private get bandLineSize(): number {
    return Math.round(this.type.body * (this.desktop ? 1.45 : 1.15));
  }

  private bandText(copy: string, spoken: boolean, width: number): Phaser.GameObjects.Text {
    return this.text(0, 0, copy, this.bandLineSize, spoken ? theme.colors.heading : theme.colors.body, { wrap: width }).setLineSpacing(Math.round(this.bandLineSize * 0.3));
  }

  private bandTextHeight(copy: string, width: number): number {
    const probe = this.bandText(copy, true, width);
    const h = probe.height;
    probe.destroy();
    return h;
  }

  private get plateH(): number {
    return this.heightOf('A', this.type.h2, { display: true, bold: true }) + 8;
  }

  /** A scene's frame: the painting left clear, the top bar's shade, and the band. */
  private bandFrame(stage: StoryStage, l: StoryBandLayout): void {
    stage.setShade(0);
    this.fade({ x: 0, y: 0, width: this.stage.width, height: l.shell.main.y * 1.95 }, 0.88, 'top');
    const g = this.scene.add.graphics();
    g.fillStyle(theme.graphics.panelFill, 0.95).fillRect(l.band.x, l.band.y, l.band.width, l.band.height);
    g.fillStyle(colorInt(theme.colors.gold), 0.9).fillRect(l.band.x, l.band.y - 1.5, l.band.width, 1.5);
  }

  /** A line in the band: the speaker's name on its edge, and her words. */
  private bandLine(l: StoryBandLayout, name: string | null, copy: string): void {
    if (name) {
      const { x, y, height } = l.plate;
      const t = this.text(x + 14, y + 4, name, this.type.h2, theme.colors.gold, { display: true, bold: true });
      this.scene.add.graphics()
        .fillStyle(theme.graphics.panelFill, 1).fillRoundedRect(x, y, t.width + 28, height, theme.radius.control)
        .lineStyle(1.5, colorInt(theme.colors.gold), 0.9).strokeRoundedRect(x, y, t.width + 28, height, theme.radius.control);
      this.scene.children.bringToTop(t);
    }
    this.bandText(copy, name !== null, l.words.width).setPosition(l.words.x, l.words.y);
  }

  /** Whether a portrait's art is loaded (a missing file shows the text alone). */
  private hasPortrait(portrait: StoryPortrait | null): portrait is StoryPortrait {
    return !!portrait && this.scene.textures.exists(storyTextureKey(portraitArtId(portrait.speakerId, portrait.expression)));
  }

  /**
   * A scene's lines (frame N-34): the painting, the speaker standing over the
   * band, her line in it and Continue; Earlier lines and Skip beside them on
   * desktop and in the phone's top bar. Continue is the button, a tap
   * anywhere, or Space or Enter. Everything it draws sits over the tap surface.
   */
  dialogue(stage: StoryStage, opts: DialogueOptions & { header: string; subtitle: string }): StoryDialogueHandle {
    const scene = this.scene;
    const content = this.stage.content;
    const type = this.type;
    let index = Math.max(0, Math.min(opts.lines.length - 1, opts.startAt ?? 0));
    let finished = false;
    let line: Phaser.GameObjects.GameObject[] = [];
    const lift = (from: Set<Phaser.GameObjects.GameObject>): Phaser.GameObjects.GameObject[] => {
      const added = scene.children.list.filter((o) => !from.has(o));
      for (const o of added) (o as unknown as { setDepth?: (d: number) => void }).setDepth?.(DEPTH.layer);
      return added;
    };
    // Sized to the scene's longest line, so the band holds still from line to line.
    const wrap = storyBandWidths(content, this.desktop, 0).words;
    const band = storyBandLayout(content, this.stage, {
      desktop: this.desktop,
      nameH: this.plateH,
      wordsH: Math.max(...['A\nA', ...opts.lines.map((entry) => entry.text)].map((copy) => this.bandTextHeight(copy, wrap))),
      rowHs: [],
      overH: opts.lines.length > 1 ? this.heightOf('1 / 1', type.body) : 0,
    });
    const tapZone = scene.add.zone(this.stage.width / 2, this.stage.height / 2, this.stage.width, this.stage.height).setInteractive().setDepth(DEPTH.tap);
    const base = new Set(scene.children.list);
    this.bandFrame(stage, band);
    let headerShell = band.shell;
    if (opts.extras) {
      const skipW = this.labelWidth('Skip');
      const earlierW = this.labelWidth(EARLIER_LINES);
      const { right } = band.shell;
      const bar = { y: right.y + (right.height - COMPACT.touch) / 2, height: COMPACT.touch };
      const earlier = this.desktop
        ? { ...band.over, width: earlierW }
        : { ...bar, x: right.x + right.width - skipW - COMPACT.gap - earlierW, width: earlierW };
      const skip = { ...earlier, x: earlier.x + earlierW + COMPACT.gap, width: skipW };
      // On the phone the title stops short of the two buttons.
      if (!this.desktop) headerShell = { ...band.shell, right: { ...right, x: earlier.x - COMPACT.gap, width: 0 } };
      compactButton(scene, earlier, EARLIER_LINES, { onTap: () => this.backlog(opts.lines, index, opts.heroineId, opts.header) });
      compactButton(scene, skip, 'Skip', { onTap: () => finish(true) });
    }
    compactHeader(scene, headerShell, { title: opts.header, subtitle: opts.subtitle, onBack: () => this.host.leave() }).subtitle?.setColor(theme.colors.body);
    const chrome = lift(base);
    const finish = (skipped: boolean): void => {
      if (finished) return;
      handle.destroy();
      opts.onDone(skipped);
    };
    const advance = (): void => {
      if (finished || this.sheet) return;
      const next = nextLineIndex(index, opts.lines.length);
      if (next === 'done') return finish(false);
      index = next;
      show();
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.repeat || finished || this.sheet || sceneHasOpenModal(scene)) return;
      if (event.code === 'Space' || event.code === 'Enter' || event.code === 'NumpadEnter' || event.key === ' ' || event.key === 'Enter') {
        event.preventDefault?.();
        advance();
      }
    };
    bindTapButton(scene, tapZone, advance);
    scene.input.keyboard?.on('keydown', onKey);
    const show = (): void => {
      for (const o of line) o.destroy();
      const view = storyLineView(opts.lines[index], opts.heroineId);
      const portrait = opts.portraitFor ? opts.portraitFor(index) : view.portrait;
      // The speaker stands behind the band, so she is not lifted with the line.
      stage.setPortrait(this.hasPortrait(portrait) ? portrait : null, band.portrait);
      const from = new Set(scene.children.list);
      this.bandLine(band, view.name, view.text);
      const { over, primary } = band;
      if (opts.lines.length > 1) {
        const count = this.text(over.x + over.width / 2, over.y + over.height / 2, `${index + 1} / ${opts.lines.length}`, type.body, theme.colors.body).setOrigin(0.5);
        if (this.desktop) count.setOrigin(1, 0.5).setX(primary.x - 16);
      }
      const last = index === opts.lines.length - 1;
      compactButton(scene, primary, last ? opts.finalLabel ?? 'Continue' : 'Continue', { variant: 'primary', onTap: advance });
      line = lift(from);
    };
    const handle: StoryDialogueHandle = {
      advance,
      skip: () => finish(true),
      destroy: () => {
        finished = true;
        scene.input.keyboard?.off('keydown', onKey);
        for (const o of [...line, ...chrome]) o.destroy();
        line = [];
        if (tapZone.active) tapZone.destroy();
      },
    };
    show();
    if (opts.openBacklog) this.backlog(opts.lines, index, opts.heroineId, opts.header);
    return handle;
  }

  /** The lines so far, scrolling, newest at the foot (shown first). */
  private backlog(lines: readonly StoryLine[], upTo: number, heroineId: string | null, title: string): void {
    if (this.sheet) return;
    const { shell, layout } = this.fullSheet(EARLIER_LINES, title);
    const c = shell.container;
    const area: Rect = { x: layout.shell.main.x, y: layout.shell.main.y, width: layout.column.foot.x + layout.column.foot.width - layout.shell.main.x, height: layout.column.foot.y - COMPACT.gap - layout.shell.main.y };
    const list = this.scene.add.container(0, area.y);
    c.add(list);
    let y = 0;
    for (const entry of backlogEntries(lines, upTo, heroineId)) {
      if (entry.name) {
        const name = this.text(area.x, y, entry.name, this.type.label, theme.colors.gold, { bold: true, wrap: area.width - 12 });
        list.add(name);
        y += name.height + 2;
      }
      const t = this.text(area.x, y, entry.text, this.type.body, entry.name ? theme.colors.heading : theme.colors.body, { wrap: area.width - 12 });
      list.add(t);
      y += t.height + 14;
    }
    const contentH = Math.max(0, y - 14);
    bindMenuScroll(this.scene, list, area, contentH, () => false, [], 0, shell, Math.max(0, contentH - area.height));
    c.add(compactButton(this.scene, layout.column.foot, 'Close', { onTap: () => shell.close() }).container);
  }

  /**
   * An event's choices (frame N-34): the scene as it stood, its last line in
   * the band with the choices under it, a tap choosing and Choose going on. A
   * choice that cannot be taken is faded and says why. Returns the notice line.
   */
  choices(stage: StoryStage, opts: { header: string; subtitle: string; run: StoryRun; speaker: StoryPortrait | null; line: StoryLineView | null; lines: readonly StoryLine[]; heroineId: string | null; rows: readonly ChoiceRowSpec[]; onChoose: (index: number) => void }): Phaser.GameObjects.Text {
    const type = this.type;
    const content = this.stage.content;
    const width = storyBandWidths(content, this.desktop, opts.rows.length);
    const sizes = { full: this.desktop ? Math.round(type.body * 1.15) : type.body, small: type.label };
    const plan = (step: (typeof STORY_CHOICE_STEPS)[number]): { words: ChoiceWords[]; l: StoryBandLayout; line: StoryLineView | null; earlierLines: boolean } => {
      const words = this.choiceWords(opts.rows, width.row, step.small ? sizes.small : sizes.full, step.padY);
      const line = step.line ? opts.line : null;
      // Only the last line shows here; the rest of the scene is one press away before choosing.
      const earlierLines = opts.lines.length > (line ? 1 : 0);
      return { words, line, earlierLines, l: storyBandLayout(content, this.stage, {
        desktop: this.desktop,
        nameH: line ? this.plateH : 0,
        wordsH: line ? this.bandTextHeight(line.text, width.words) : 0,
        rowHs: words.map((w) => w.h),
        overH: earlierLines ? COMPACT.touch : 0,
      }) };
    };
    let band = plan(STORY_CHOICE_STEPS[0]);
    for (const step of STORY_CHOICE_STEPS.slice(1)) {
      if (band.l.fits) break;
      for (const { label, reason } of band.words) for (const t of [label, reason]) t?.destroy();
      band = plan(step);
    }
    const { l, words, line, earlierLines } = band;
    this.bandFrame(stage, l);
    this.header(l, opts.header, opts.subtitle, opts.run);
    stage.setPortrait(this.hasPortrait(opts.speaker) ? opts.speaker : null, l.portrait);
    if (line) this.bandLine(l, line.name, line.text);
    this.choiceRows(opts.rows, words, l.rows, l.primary, opts.onChoose);
    const earlier = this.desktop ? { ...l.over, width: this.labelWidth(EARLIER_LINES) } : l.over;
    if (earlierLines) compactButton(this.scene, earlier, EARLIER_LINES, { onTap: () => this.backlog(opts.lines, opts.lines.length - 1, opts.heroineId, opts.header) });
    if (!this.desktop) return this.noticeLine({ ...l.over, y: l.shell.main.y, height: l.band.y - COMPACT.gap - l.shell.main.y });
    const x = earlier.x + earlier.width + COMPACT.gap;
    return this.noticeLine({ ...l.over, x, width: l.over.x + l.over.width - x });
  }

  /** A button's width from its words. */
  private labelWidth(label: string): number {
    const probe = this.text(0, 0, label, this.type.body, theme.colors.body, { bold: true });
    const w = Math.max(COMPACT.touch, Math.ceil(probe.width) + 32);
    probe.destroy();
    return w;
  }

  /** Each choice's words, and the height its row needs at `width`. */
  private choiceWords(rows: readonly ChoiceRowSpec[], width: number, size: number, padY: number): ChoiceWords[] {
    const wrap = width - 2 * CHOICE_INSET;
    return rows.map((row) => {
      const label = this.text(0, 0, row.label, size, row.reason === null ? theme.colors.heading : theme.colors.body, { bold: true, wrap });
      const reason = row.reason ? this.text(0, 0, row.reason, this.type.label, theme.colors.danger, { wrap }) : null;
      return { label, reason, h: Math.max(COMPACT.touch, label.height + (reason ? 2 + reason.height : 0) + 2 * padY) };
    });
  }

  /** The choices as plates, a press choosing one, and Choose at `foot` going on. A choice that cannot be taken is faded and says why. */
  private choiceRows(rows: readonly ChoiceRowSpec[], words: readonly ChoiceWords[], cells: readonly Rect[], foot: Rect, onChoose: (index: number) => void): void {
    let picked = -1;
    const plates: { g: Phaser.GameObjects.Graphics; r: Rect; enabled: boolean }[] = [];
    rows.forEach((row, i) => {
      const enabled = row.reason === null;
      const { label, reason } = words[i];
      const r = cells[i];
      const g = this.scene.add.graphics();
      plates.push({ g, r, enabled });
      this.scene.children.bringToTop(label);
      label.setPosition(r.x + CHOICE_INSET, r.y + (r.height - label.height - (reason ? 2 + reason.height : 0)) / 2);
      if (reason) {
        this.scene.children.bringToTop(reason);
        reason.setPosition(label.x, label.y + label.height + 2);
      }
      if (!enabled) label.setAlpha(0.8);
      else {
        const zone = this.scene.add.zone(r.x + r.width / 2, r.y + r.height / 2, r.width, r.height).setInteractive({ useHandCursor: true });
        compactRowHover(this.scene, zone, r);
        bindTapButton(this.scene, zone, () => {
          picked = i;
          draw();
        });
      }
    });
    const choose = compactButton(this.scene, foot, 'Choose', { variant: 'primary', onTap: () => {
      if (picked >= 0) onChoose(picked);
    } });
    const draw = (): void => {
      for (const [i, p] of plates.entries()) {
        const on = i === picked;
        p.g.clear()
          .fillStyle(on ? theme.graphics.rowFillActive : theme.graphics.rowFill, p.enabled ? 0.96 : theme.alpha.subtle)
          .fillRoundedRect(p.r.x, p.r.y, p.r.width, p.r.height, theme.radius.panel)
          .lineStyle(on ? 2.5 : 1.5, on ? colorInt(theme.colors.gold) : theme.graphics.panelStroke, p.enabled ? 1 : theme.alpha.subtle)
          .strokeRoundedRect(p.r.x, p.r.y, p.r.width, p.r.height, theme.radius.panel);
      }
      choose.setEnabled(picked >= 0);
    };
    draw();
  }
}
