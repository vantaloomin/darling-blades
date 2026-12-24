import Phaser from 'phaser';
import type { AnimationLevel } from '../platform/animPolicy';
import type { RewardBreakdownRow } from './duelCopy';
import { currentAccessibility } from './accessibility';
import { fxPolicy } from './fx/FXSupport';
import { formatCount, formatGold } from './goldFormat';
import { addPortraitArt } from './portraitArt';
import { ellipsizeText } from './textFit';
import { colorInt, theme } from './theme';
import type { Rect } from './layout';
import { modalShell, themedButton, type ModalShell } from './themeWidgets';
import { bakeUiIcon } from './uiIcons';
import { VERSUS_BUMPER_LAYOUT, versusBumperMaskPoints } from './versusBumperPresentation';

/**
 * How a duel ends. It closes on the picture the duel opened with (the versus
 * bumper): the same slanted seam, with the winner's portrait lit on the left.
 * On desktop the other side goes dark and holds what happened, what it paid
 * and the way on; on the phone those stay in the command column. Every mode's
 * result uses it; only the Gauntlet's desktop recap keeps a screen of its own.
 *
 * Motion is decoration only: the buttons are live from the first frame.
 */

export interface ResultPortrait {
  cardId: string | null;
  /** A hero painting already loaded, in place of the card's art. */
  textureKey?: string;
  label: string;
}

export type ResultOutcome = 'won' | 'lost' | 'drawn';

export interface DuelResultQuest {
  text: string;
  /** Progress when this duel began. */
  before: number;
  progress: number;
  target: number;
  /** What it pays once claimed. */
  gold: number;
}

export interface DuelResultScreenOptions {
  outcome: ResultOutcome;
  motion: AnimationLevel;
  /** Whose picture the result closes on: the winner's, or yours after a draw. */
  face: ResultPortrait;
  /** The other player's, almost gone behind the text. */
  shade: ResultPortrait;
  headline: string;
  /** "You beat Hestia on turn 9." */
  lead: string;
  /** Under the lead: how it ended, what it means for the run. */
  lines: readonly string[];
  rewards: { rows: readonly RewardBreakdownRow[]; total: string } | null;
  /** Gold in the save after the payout. */
  balance: number;
  /** The daily quests this duel moved. */
  quests: readonly DuelResultQuest[];
  /** Something this duel opened, in gold over the notes. */
  news: string | null;
  /** Over the buttons: what comes next, or what to try. */
  notes: readonly string[];
  left: { label: string; onTap: () => void } | null;
  primary: { label: string; onTap: () => void };
  /** Escape. */
  onClose: () => void;
}

const { width: W, height: H, splitTopX: SPLIT_TOP, splitBottomX: SPLIT_BOTTOM } = VERSUS_BUMPER_LAYOUT;
/** The text column on the other side, clear of the seam's top end. */
const COLUMN = { x: 744, width: theme.design.safeRight - 744 } as const;
const BUTTON_GAP = 16;
/** The lit portrait's centre: a little left of the panel's, so the face keeps clear of the seam. */
const LIT_X = SPLIT_TOP / 2 - 8;
/** The dark side's portrait centre, over the text column's; the art runs from the seam's foot past the right edge. */
const SHADE_X = 960;
/** The portrait's share of extra height taken off its top; the rest comes off its feet. */
const PORTRAIT_TOP_CROP = 0.15;
/** How dark that side goes behind the text (high contrast drops its art). */
const SHADE_DIM = 0.89;
/** Where the scrim under the lit player's name starts. */
const FLOOR_TOP = 520;
/** The phone's seam: how far it keeps from the column, and its lean (the desktop seam's). */
const PHONE_SEAM_GAP = 8;
const PHONE_SEAM_SLANT = (SPLIT_TOP - SPLIT_BOTTOM) / H;
/** The phone portrait's width at the seam's foot, as a share of its height, and how much of that the dark fades over. */
const PHONE_FACE_W = 0.9;
const PHONE_FADE = 0.55;
/** The narrowest column of words beside the portrait, in lead-type heights; under it they cross the picture's foot. */
const PHONE_WORDS_MIN = 8;
/** How far above the words that foot starts to darken. */
const PHONE_FOOT_FADE = 60;

interface Block {
  /** Drawn from y = 0 down. */
  root: Phaser.GameObjects.Container;
  height: number;
  /** Space above it. */
  gap: number;
  /** Left out first when large text runs the column over. */
  optional?: boolean;
}

export function duelResultScreen(scene: Phaser.Scene, opts: DuelResultScreenOptions): ModalShell {
  const won = opts.outcome === 'won';
  const accent = won ? theme.colors.gold : theme.colors.body;
  const shell = modalShell(scene, {
    width: W,
    height: H,
    dimAlpha: 1,
    dismissal: 'esc-only',
    depth: theme.depth.results,
    onClose: opts.onClose,
  });
  shell.panel.setVisible(false);
  const c = shell.container;

  const portrait = drawSides(scene, c, opts);

  const blocks = [
    headlineBlock(scene, opts, accent),
    rewardsBlock(scene, opts),
    questsBlock(scene, opts.quests),
    notesBlock(scene, opts.news, opts.notes),
    buttonsBlock(scene, opts),
  ].filter((block): block is Block => block !== null);
  const heightOf = (list: readonly Block[]): number => list.reduce((sum, block, i) => sum + block.height + (i > 0 ? block.gap : 0), 0);
  while (heightOf(blocks) > theme.design.safeHeight) {
    const drop = blocks.map((block) => block.optional === true).lastIndexOf(true);
    if (drop < 0) break;
    blocks.splice(drop, 1)[0].root.destroy();
  }
  let y = Math.max(theme.design.safeTop, (H - heightOf(blocks)) / 2);
  blocks.forEach((block, i) => {
    y += i > 0 ? block.gap : 0;
    block.root.setPosition(COLUMN.x, y);
    y += block.height;
    c.add(block.root);
  });

  if (opts.motion !== 'off') enter(scene, c, portrait, blocks, opts.motion === 'full' && won);
  return shell;
}

// -- the picture ---------------------------------------------------------

/** Cover-fit `image` to a panel whose middle is at `centerY` in its parent. */
function cover(image: Phaser.GameObjects.Image, width: number, height: number, centerY: number, mirror: boolean): void {
  const scale = Math.max(width / image.frame.width, height / image.frame.height);
  image.setScale(mirror ? -scale : scale, scale);
  const spare = Math.max(0, image.frame.height * scale - height);
  image.setY(centerY + spare * (0.5 - PORTRAIT_TOP_CROP));
}

/** The portrait's picture at (x, y), refitted when better art lands. Missing art leaves the plain plate, never a crash. */
function portraitImage(scene: Phaser.Scene, face: ResultPortrait, x: number, y: number, fit: (image: Phaser.GameObjects.Image) => void): Phaser.GameObjects.Image | null {
  if (face.textureKey && scene.textures.exists(face.textureKey)) {
    const hero = scene.add.image(x, y, face.textureKey);
    fit(hero);
    return hero;
  }
  if (!face.cardId) return null;
  try {
    return addPortraitArt(scene, x, y, face.cardId, fit);
  } catch {
    return null;
  }
}

/** Clips `target` to `points`; the mask goes with `owner`. */
function clipTo(scene: Phaser.Scene, owner: Phaser.GameObjects.Container, target: Phaser.GameObjects.Image | Phaser.GameObjects.Graphics, points: Phaser.Types.Math.Vector2Like[]): void {
  const shape = scene.add.graphics().setVisible(false).fillStyle(0xffffff, 1).fillPoints(points, true);
  const mask = shape.createGeometryMask();
  target.setMask(mask);
  owner.once(Phaser.GameObjects.Events.DESTROY, () => {
    mask.destroy();
    shape.destroy();
  });
}

function drawSeam(scene: Phaser.Scene, c: Phaser.GameObjects.Container, top: number, bottom: number, height: number, won: boolean): void {
  const seam = scene.add.graphics();
  seam.lineStyle(8, theme.graphics.panelFill, 0.94).lineBetween(top, 0, bottom, height);
  seam.lineStyle(2, won ? colorInt(theme.colors.gold) : theme.graphics.panelStroke, won ? 0.9 : 1).lineBetween(top - 3, 0, bottom - 3, height);
  c.add(seam);
}

/** Nobody won a draw, so its picture is not lit. */
function dimDraw(scene: Phaser.Scene, c: Phaser.GameObjects.Container, outcome: ResultOutcome, points: Phaser.Types.Math.Vector2Like[]): void {
  if (outcome === 'drawn') c.add(scene.add.graphics().fillStyle(theme.graphics.panelFill, 0.6).fillPoints(points, true));
}

function drawSides(scene: Phaser.Scene, c: Phaser.GameObjects.Container, opts: DuelResultScreenOptions): Phaser.GameObjects.Container {
  const left = versusBumperMaskPoints('left');
  const right = versusBumperMaskPoints('right');
  // The lit picture is whole; the opaque dark side is painted over its overhang.
  // It sits in a container so the entrance can scale it while late art refits the image.
  const lit = scene.add.container(LIT_X, H / 2);
  const face = portraitImage(scene, opts.face, 0, 0, (image) => cover(image, SPLIT_TOP + 24, H, 0, false));
  if (face) lit.add(face);
  c.add(lit);
  dimDraw(scene, c, opts.outcome, left);
  const floor = scene.add.graphics();
  floor.fillGradientStyle(theme.graphics.dim, theme.graphics.dim, theme.graphics.dim, theme.graphics.dim, 0, 0, 0.9, 0.9)
    .fillRect(0, FLOOR_TOP, SPLIT_TOP, H - FLOOR_TOP);
  const name = scene.add.text(theme.design.safeLeft, theme.design.safeBottom, opts.face.label, {
    fontFamily: theme.fonts.display, fontSize: `${theme.type.h1}px`, fontStyle: theme.weight.w700, color: theme.colors.heading, resolution: 2,
  }).setOrigin(0, 1);
  ellipsizeText(name, SPLIT_BOTTOM - theme.design.safeLeft - theme.space(6));
  c.add([floor, name]);

  c.add(scene.add.graphics().fillStyle(theme.graphics.panelFill, 1).fillPoints(right, true));
  const shade = portraitImage(scene, opts.shade, SHADE_X, H / 2, (image) => cover(image, 2 * (SHADE_X - SPLIT_BOTTOM), H, H / 2, true));
  if (shade) {
    c.add(shade);
    clipTo(scene, c, shade, right);
  }
  c.add(scene.add.graphics().fillStyle(theme.graphics.dim, currentAccessibility().highContrast ? 1 : SHADE_DIM).fillPoints(right, true));
  drawSeam(scene, c, SPLIT_TOP, SPLIT_BOTTOM, H, opts.outcome === 'won');
  return lit;
}

export interface PhoneResultPictureOptions {
  outcome: ResultOutcome;
  motion: AnimationLevel;
  face: ResultPortrait;
  headline: string;
  lead: string;
  lines: readonly string[];
  /** Something this duel opened, in gold under the lines. */
  news: string | null;
  /** The whole stage, and the box clear of a notch. */
  stage: { width: number; height: number };
  safe: Rect;
  /** Where the command column starts; the picture ends just before it. */
  columnX: number;
}

/** The phone's result: the winner's picture over the board, with what happened written across its foot. */
export function phoneResultPicture(scene: Phaser.Scene, opts: PhoneResultPictureOptions): Phaser.GameObjects.Container {
  const { width, height } = opts.stage;
  const top = opts.columnX - PHONE_SEAM_GAP;
  const bottom = top - Math.round(height * PHONE_SEAM_SLANT);
  const panel = [{ x: 0, y: 0 }, { x: top, y: 0 }, { x: bottom, y: height }, { x: 0, y: height }];
  const c = scene.add.container(0, 0).setDepth(theme.depth.results);
  // The seam leaves a wedge of board beside the column, so one plate covers both, under the column's own rows.
  const plate = scene.add.graphics().setDepth(theme.depth.hand - 1).fillStyle(theme.graphics.panelFill, 1).fillRect(bottom, 0, width - bottom, height);
  c.once(Phaser.GameObjects.Events.DESTROY, () => plate.destroy());
  c.add(scene.add.graphics().fillStyle(theme.graphics.panelFill, 1).fillPoints(panel, true));
  const type = theme.compactType;
  const x = opts.safe.x + theme.space(2);
  // The portrait stands against the seam, about as wide as it is tall, and the words take the dark on its left.
  // A squarer stage has no room beside it: there it fills the picture and the words cross its foot.
  const besideX = Math.round(bottom - height * PHONE_FACE_W);
  const fadeEnd = besideX + (bottom - besideX) * PHONE_FADE;
  const besideW = besideX + (fadeEnd - besideX) * 0.6 - x;
  const across = besideW < type.h2 * PHONE_WORDS_MIN;
  const faceX = across ? 0 : besideX;
  const wrap = across ? bottom - x - theme.space(4) : besideW;
  const texts: Phaser.GameObjects.Text[] = [];
  const add = (copy: string, size: number, color: string, weight = 'normal', family: string = theme.fonts.ui): Phaser.GameObjects.Text => {
    const row = scene.add.text(x, 0, copy, { fontFamily: family, fontSize: `${size}px`, color, fontStyle: weight, resolution: 2 });
    texts.push(row);
    return row;
  };
  const headline = add(opts.headline, Math.round(type.displayXL * 1.5), opts.outcome === 'won' ? theme.colors.gold : theme.colors.heading, theme.weight.w700, theme.fonts.display)
    .setWordWrapWidth(wrap).setLineSpacing(-theme.space(1));
  headline.setScale(Math.min(1, wrap / headline.width));
  add(opts.lead, type.h2, theme.colors.heading, theme.weight.w600).setWordWrapWidth(wrap, true);
  for (const line of opts.lines.filter((l) => l !== '')) add(line, type.body, theme.colors.body).setWordWrapWidth(wrap, true);
  if (opts.news) add(opts.news, type.body, theme.colors.gold, theme.weight.w600).setWordWrapWidth(wrap, true);
  const gap = theme.space(2);
  const wordsH = texts.reduce((sum, row) => sum + row.displayHeight + gap, -gap);
  let y = across ? height - theme.space(6) - wordsH : (height - wordsH) / 2;

  // Over the words the portrait keeps its face in what is left above them; its feet run on underneath.
  const faceH = across ? y : height;
  const face = portraitImage(scene, opts.face, (faceX + top) / 2, faceH / 2, (image) => cover(image, top - faceX, faceH, faceH / 2, false));
  if (face) {
    c.add(face);
    clipTo(scene, c, face, panel);
  }
  dimDraw(scene, c, opts.outcome, panel);

  const { panelFill } = theme.graphics;
  const fade = scene.add.graphics();
  if (across) {
    const solid = y + headline.displayHeight / 2;
    fade.fillGradientStyle(panelFill, panelFill, panelFill, panelFill, 0, 0, 0.9, 0.9).fillRect(0, y - PHONE_FOOT_FADE, top, solid - y + PHONE_FOOT_FADE)
      .fillStyle(panelFill, 0.9).fillRect(0, solid, top, height - solid);
    clipTo(scene, c, fade, panel);
  } else {
    // One pixel early, so the picture's own edge never shows as a line.
    fade.fillGradientStyle(panelFill, panelFill, panelFill, panelFill, 1, 0, 1, 0).fillRect(faceX - 1, 0, fadeEnd - faceX + 1, height);
  }
  c.add(fade);
  for (const row of texts) {
    row.setY(y);
    y += row.displayHeight + gap;
  }
  c.add(texts);
  drawSeam(scene, c, top, bottom, height, opts.outcome === 'won');
  if (opts.motion !== 'off') {
    c.setAlpha(0);
    scene.tweens.add({ targets: c, alpha: 1, duration: theme.motion.slow, ease: theme.motion.easeOut });
  }
  return c;
}

// -- the column ----------------------------------------------------------

type TextRole = 'h2' | 'body' | 'label';

function text(scene: Phaser.Scene, copy: string, role: TextRole, color: string, weight?: string): Phaser.GameObjects.Text {
  return scene.add.text(0, 0, copy, {
    fontFamily: theme.fonts.ui, fontSize: `${theme.type[role]}px`, color, resolution: 2, ...(weight ? { fontStyle: weight } : {}),
  });
}

function headlineBlock(scene: Phaser.Scene, opts: DuelResultScreenOptions, accent: string): Block {
  const root = scene.add.container(0, 0);
  const headline = scene.add.text(0, 0, opts.headline, {
    fontFamily: theme.fonts.display, fontSize: `${Math.round(theme.type.displayXL * 1.25)}px`, fontStyle: theme.weight.w700, color: accent, resolution: 2,
  }).setName('headline');
  headline.setScale(Math.min(1, COLUMN.width / headline.width));
  root.add(headline);
  let y = headline.displayHeight + theme.space(1);
  if (opts.lead) {
    const lead = text(scene, opts.lead, 'h2', theme.colors.heading, theme.weight.w600).setY(y).setWordWrapWidth(COLUMN.width, true);
    root.add(lead);
    y += lead.height + theme.space(1.5);
  }
  for (const line of opts.lines.filter((l) => l !== '')) {
    const row = text(scene, line, 'body', theme.colors.body).setY(y).setWordWrapWidth(COLUMN.width, true);
    root.add(row);
    y += row.height + theme.space(1);
  }
  return { root, height: y - theme.space(1), gap: 0 };
}

/** A label on the left, a value on the right edge; returns the row's height. */
function valueRow(scene: Phaser.Scene, root: Phaser.GameObjects.Container, y: number, label: Phaser.GameObjects.Text, value: Phaser.GameObjects.Text, coin = false): number {
  const height = Math.max(label.height, value.height);
  value.setOrigin(1, 0.5).setPosition(COLUMN.width, y + height / 2);
  label.setOrigin(0, 0.5).setPosition(0, y + height / 2);
  let used = value.width;
  root.add([label, value]);
  if (coin) {
    const size = Math.round(value.height * 0.8);
    root.add(scene.add.image(COLUMN.width - value.width - theme.space(2) - size / 2, y + height / 2, bakeUiIcon(scene, 'gold')).setDisplaySize(size, size));
    used += size + theme.space(2);
  }
  ellipsizeText(label, COLUMN.width - used - theme.space(3));
  return height;
}

function rule(scene: Phaser.Scene, root: Phaser.GameObjects.Container, y: number): void {
  root.add(scene.add.graphics().lineStyle(1, theme.graphics.panelStroke, 1).lineBetween(0, y, COLUMN.width, y));
}

function rewardsBlock(scene: Phaser.Scene, opts: DuelResultScreenOptions): Block | null {
  if (!opts.rewards) return null;
  // A draft pays at its end, so a match on the way there has nothing to list for itself.
  const rows = opts.rewards.rows.filter((row) => row.value !== '+0');
  if (rows.length === 0) return null;
  const root = scene.add.container(0, 0);
  const pad = theme.space(2);
  let y = 0;
  rule(scene, root, y);
  y += pad;
  // One source is its own total.
  if (rows.length > 1) {
    for (const row of rows) {
      y += valueRow(scene, root, y, text(scene, row.label, 'body', theme.colors.body), text(scene, row.value, 'body', theme.colors.heading, theme.weight.w600)) + theme.space(1.5);
    }
    y += pad - theme.space(1.5);
    rule(scene, root, y);
    y += pad;
  }
  y += valueRow(scene, root, y,
    text(scene, rows.length > 1 ? 'Total' : rows[0].label, 'h2', theme.colors.heading, theme.weight.w600),
    text(scene, opts.rewards.total.replace(/ gold$/, ''), 'h2', theme.colors.gold, theme.weight.w700), true) + theme.space(1);
  y += valueRow(scene, root, y,
    text(scene, 'Your gold now', 'label', theme.colors.body),
    text(scene, formatCount(opts.balance), 'label', theme.colors.body, theme.weight.w600));
  return { root, height: y, gap: theme.space(6) };
}

function questsBlock(scene: Phaser.Scene, quests: readonly DuelResultQuest[]): Block | null {
  if (quests.length === 0) return null;
  const root = scene.add.container(0, 0);
  const caption = text(scene, 'Daily quests', 'label', theme.colors.gold, theme.weight.w700);
  root.add(caption);
  let y = caption.height + theme.space(2);
  const barH = 6;
  for (const quest of quests) {
    const done = quest.progress >= quest.target;
    y += valueRow(scene, root, y,
      text(scene, quest.text, 'label', theme.colors.body),
      text(scene, done ? `Done · ${formatGold(quest.gold)} to claim` : `${quest.progress}/${quest.target}`, 'label', done ? theme.colors.success : theme.colors.heading, theme.weight.w600));
    y += theme.space(1);
    const at = (value: number): number => Math.round((COLUMN.width * Math.min(value, quest.target)) / quest.target);
    const colour = colorInt(done ? theme.colors.success : theme.colors.gold);
    // What the duel added is bright; what was there before it is dim.
    const bar = scene.add.graphics();
    bar.fillStyle(theme.graphics.rowFillActive, 1).fillRoundedRect(0, y, COLUMN.width, barH, barH / 2);
    bar.fillStyle(colour, 0.45).fillRoundedRect(0, y, Math.max(barH, at(quest.progress)), barH, barH / 2);
    bar.fillStyle(colour, 1).fillRoundedRect(at(quest.before), y, Math.max(barH, at(quest.progress) - at(quest.before)), barH, barH / 2);
    root.add(bar);
    y += barH + theme.space(3);
  }
  return { root, height: y - theme.space(3), gap: theme.space(5), optional: true };
}

function notesBlock(scene: Phaser.Scene, news: string | null, notes: readonly string[]): Block | null {
  const lines = [news ?? '', ...notes].filter((note) => note !== '');
  if (lines.length === 0) return null;
  const root = scene.add.container(0, 0);
  let y = 0;
  for (const line of lines) {
    const row = (line === news ? text(scene, line, 'body', theme.colors.gold, theme.weight.w600) : text(scene, line, 'body', theme.colors.body))
      .setY(y).setWordWrapWidth(COLUMN.width, true);
    root.add(row);
    y += row.height + theme.space(1);
  }
  return { root, height: y - theme.space(1), gap: theme.space(5) };
}

function buttonsBlock(scene: Phaser.Scene, opts: DuelResultScreenOptions): Block {
  const root = scene.add.container(0, 0);
  const width = (COLUMN.width - BUTTON_GAP) / 2;
  const height = theme.control.minHitHeight;
  const add = (x: number, button: { label: string; onTap: () => void }, variant: 'primary' | 'ghost'): void => {
    root.add(themedButton(scene, x, height / 2, button.label, {
      variant,
      minWidth: width,
      onTap: (pointer) => {
        if (!pointer.rightButtonReleased()) button.onTap();
      },
    }).container);
  };
  if (opts.left) add(width / 2, opts.left, 'ghost');
  add(COLUMN.width - width / 2, opts.primary, 'primary');
  return { root, height, gap: theme.space(7) };
}

// -- motion --------------------------------------------------------------

/** Fades in; a win at full effects also settles the portrait, steps the column in and throws one burst. */
function enter(
  scene: Phaser.Scene,
  c: Phaser.GameObjects.Container,
  portrait: Phaser.GameObjects.Container,
  blocks: readonly Block[],
  celebrate: boolean,
): void {
  const ease = theme.motion.easeOut;
  c.setAlpha(0);
  scene.tweens.add({ targets: c, alpha: 1, duration: theme.motion.slow, ease });
  if (!celebrate) return;
  scene.tweens.add({ targets: portrait, scale: { from: 1.05, to: 1 }, duration: 700, ease });
  // The buttons, last, wait for nothing.
  blocks.slice(0, -1).forEach(({ root }, i) => {
    const y = root.y;
    root.setAlpha(0);
    scene.tweens.add({ targets: root, alpha: 1, y: { from: y + 10, to: y }, delay: 80 + i * 70, duration: 260, ease });
  });
  const count = Math.round(40 * fxPolicy(scene).particleScale);
  const headline = blocks[0].root.getByName('headline') as Phaser.GameObjects.Text | null;
  if (!headline || count === 0) return;
  const w = headline.displayWidth, h = headline.displayHeight;
  const stars = scene.add.particles(COLUMN.x + w / 2, blocks[0].root.y + h / 2, 'fx-star', {
    emitZone: { type: 'random', source: new Phaser.Geom.Rectangle(-w / 2, -h / 4, w, h / 2) } as Phaser.Types.GameObjects.Particles.EmitZoneData,
    lifespan: { min: 500, max: 900 },
    speed: { min: 60, max: 260 },
    angle: { min: 0, max: 360 },
    gravityY: 90,
    scale: { start: 0.8, end: 0 },
    alpha: { start: 1, end: 0 },
    tint: [colorInt(theme.colors.gold), colorInt(theme.colors.goldHover)],
    blendMode: Phaser.BlendModes.ADD,
    emitting: false,
  });
  c.addAt(stars, c.getIndex(blocks[0].root));
  scene.time.delayedCall(120, () => {
    if (stars.active) stars.explode(count);
  });
  scene.time.delayedCall(1200, () => {
    if (stars.active) stars.destroy();
  });
}
