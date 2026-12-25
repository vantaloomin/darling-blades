import Phaser from 'phaser';
import { PORTRAIT_NAME_PLATE_H } from './duelLayout';
import { faceTargetSurfaceState } from './faceTargetPresentation';
import { addPortraitArt } from './portraitArt';
import { colorInt, theme } from './theme';
import { pickBadgeLabel, CUE_MIN_SCREEN_PX } from './boardCuePresentation';
import { duelPanelAlpha } from './duelPanelPresentation';
import { fitMenuName } from './menuText';
import { ensureNumeralBadgeInk, INTER_FIGURE_HEIGHT } from './NumeralGlyphs';

/**
 * "Reactive waifu on stage" panel for the duel board (wireframe 1a): a
 * character-art frame with rounded TOP corners and a square bottom, meant to
 * sit flush against the screen's bottom edge so it reads as rising from it.
 * Shows the commander/deck face art cover-cropped to the face band, a name
 * plate, and two purely decorative reactions (damage flinch, cast glow).
 *
 * Deliberately generic and dumb: it receives a cardId + label and knows
 * nothing about decks or avatars. DuelScene owns position, depth and
 * lifetime; its optional child zone is enabled only for face-targeting flows.
 * Reactions are
 * fire-and-forget tweens that never gate game flow — they resolve through
 * onComplete (so tweens.timeScale = 20 fast-forward just ends them sooner)
 * and rapid re-triggers kill-and-restart cleanly.
 */

const CORNER_R = 12;
/** Art window inset inside the 1px border so the frame stroke stays visible. */
const INSET = 2;
const LABEL_H = PORTRAIT_NAME_PLATE_H;
/** Two lines is the aim; a name too long for two at the floor size takes a third. */
const LABEL_MAX_LINES = 3;

export interface CommanderPortraitOpts {
  width: number;
  height: number;
  /** Which screen edge the pinned portrait descends from. */
  edge?: 'bottom' | 'top';
  /** Card whose art fills the frame; null renders frame + label only. */
  cardId: string | null;
  /**
   * Direct texture key for a non-card (premium) hero portrait — preferred over
   * cardId when set and loaded, so a bespoke hero WebP can front the portrait
   * without going through the card art resolver.
   */
  textureKey?: string;
  /** Deck/opponent name shown on the bottom plate. */
  label: string;
  /**
   * The phone Duel's frame (Version C T-03a): all four corners rounded, a
   * rim in this colour, and no name plate (the art runs to the foot, where
   * the scene sets the life plate).
   */
  phoneRim?: string;
}

export class CommanderPortrait extends Phaser.GameObjects.Container {
  private art: Phaser.GameObjects.Image | null = null;
  private artBaseX = 0;
  private readonly flashRect: Phaser.GameObjects.Rectangle;
  private readonly glowRect: Phaser.GameObjects.Rectangle;
  /** Height of the name plate along the lower edge (0 on the phone, which has none). */
  readonly namePlateH: number;
  private readonly labelText: Phaser.GameObjects.Text;
  /** Whole-frame targeting treatment; disabled outside face-targeting flows. */
  readonly targetZone: Phaser.GameObjects.Zone;
  private readonly targetRing: Phaser.GameObjects.Graphics;
  private maskGfx: Phaser.GameObjects.Graphics | null = null;
  private geoMask: Phaser.Display.Masks.GeometryMask | null = null;
  private readonly frameW: number;
  /** The phone Duel's frame: its life plate is drawn over the portrait's foot. */
  private readonly phone: boolean;
  private readonly pickBadge: Phaser.GameObjects.Container;
  private readonly pickPlate: Phaser.GameObjects.Arc;
  /** The pick order as vector numerals ("1", repeated picks "1, 2"). */
  private readonly pickDigits: Phaser.GameObjects.Image;
  /** The badge's type size and ink, fixed when the portrait is built. */
  private readonly pickFontPx: number;
  private readonly pickInk: string;

  constructor(scene: Phaser.Scene, x: number, y: number, opts: CommanderPortraitOpts) {
    super(scene, x, y);
    const w = opts.width;
    const h = opts.height;
    const edge = opts.edge ?? 'bottom';
    const phone = opts.phoneRim !== undefined;
    this.frameW = w;
    this.phone = phone;
    this.labelText = scene.add.text(w / 2, h - LABEL_H / 2, opts.label, {
      fontFamily: theme.fonts.display, fontSize: `${theme.type.caption}px`,
      fontStyle: theme.weight.w700, color: theme.colors.gold, resolution: 2, align: 'center',
    }).setOrigin(0.5).setData('a11yReleaseFullText', opts.label).setData('a11yKeepVisible', true);
    this.fitLabel();
    const labelH = phone ? INSET : Math.max(LABEL_H, this.labelText.height + 8);
    this.labelText.setY(h - labelH / 2).setVisible(!phone);
    this.namePlateH = phone ? 0 : labelH;
    this.setData('a11yArea', { x, y, width: w, height: h });


    // Plate + border in the duel HUD family (DuelScene's bottom-left HUD
    // plate: 0x1d1636 @ 0.92 with a 1px 0x3a2f5c stroke). The bottom-edge
    // variant rises from the screen floor; the top-edge variant descends from
    // the ceiling, so its rounded corners flip to the bottom.
    const corners = phone
      ? { tl: CORNER_R, tr: CORNER_R, bl: CORNER_R, br: CORNER_R }
      : edge === 'bottom'
        ? { tl: CORNER_R, tr: CORNER_R, bl: 0, br: 0 }
        : { tl: 0, tr: 0, bl: CORNER_R, br: CORNER_R };
    const plate = scene.add.graphics();
    plate.fillStyle(theme.graphics.panelFill, duelPanelAlpha(0.92));
    plate.fillRoundedRect(0, 0, w, h, corners);
    if (!phone) {
      plate.lineStyle(1, theme.graphics.panelStroke, 1);
      plate.strokeRoundedRect(0, 0, w, h, corners);
    }

    const artW = w - INSET * 2;
    const artH = h - INSET - labelH;
    const artCX = w / 2;
    const artCY = INSET + artH / 2;

    // Geometry masks stencil in WORLD space: the mask Graphics renders with
    // its OWN transform, a parentContainer's offset is never applied. So the
    // shape lives outside the container, drawn at our world position (the
    // constructor x/y — this panel is pinned, DuelScene never moves it).
    // LIMITATION: if the container were ever moved/tweened, the mask would
    // stay behind and the shape would need redrawing at the new position.
    // The bottom-edge variant needs rounded top art corners. For the top-edge
    // variant, the bottom label plate owns the rounded outer corners instead.
    const maskCorners = phone
      ? { tl: CORNER_R - INSET, tr: CORNER_R - INSET, bl: CORNER_R - INSET, br: CORNER_R - INSET }
      : edge === 'bottom'
        ? { tl: CORNER_R - INSET, tr: CORNER_R - INSET, bl: 0, br: 0 }
        : { tl: 0, tr: 0, bl: 0, br: 0 };
    this.maskGfx = scene.add.graphics().setVisible(false);
    // White is geometry-mask stencil ink, not a chrome colour.
    this.maskGfx.fillStyle(0xffffff, 1);
    this.maskGfx.fillRoundedRect(x + INSET, y + INSET, artW, artH, maskCorners);
    this.geoMask = this.maskGfx.createGeometryMask();

    if (opts.textureKey && scene.textures.exists(opts.textureKey)) {
      this.buildArtFromTexture(opts.textureKey, artCX, artCY, artW, artH);
    } else if (opts.cardId) {
      this.buildArt(opts.cardId, artCX, artCY, artW, artH);
    }

    // Reaction overlays exist even without art so damage/cast still read on a
    // frame-only fallback. They share the art mask so the rounded top holds.
    // Damage/cast reaction tints belong to the specialist art palette.
    this.flashRect = scene.add
      .rectangle(artCX, artCY, artW, artH, 0xff3b2f, 1)
      .setAlpha(0)
      .setMask(this.geoMask);
    this.glowRect = scene.add
      .rectangle(artCX, artCY, artW, artH, 0xffe9b0, 1)
      .setAlpha(0)
      .setMask(this.geoMask);

    // Bottom label plate with a gold hairline on top, HUD seam-style. Its
    // lower corners continue the top-edge frame's downward-facing rounding.
    const labelPlate = scene.add.graphics();
    labelPlate.fillStyle(theme.graphics.panelFill, duelPanelAlpha(0.94));
    if (phone) {
      // No name plate: the rim is drawn over the art's edge instead.
      labelPlate.lineStyle(2, colorInt(opts.phoneRim!), 1);
      labelPlate.strokeRoundedRect(1, 1, w - 2, h - 2, CORNER_R);
    } else if (edge === 'top') {
      labelPlate.fillRoundedRect(1, h - labelH, w - 2, labelH - 1, {
        tl: 0,
        tr: 0,
        bl: CORNER_R - 1,
        br: CORNER_R - 1,
      });
    } else {
      labelPlate.fillRect(1, h - labelH, w - 2, labelH - 1);
    }
    if (!phone) {
      labelPlate.fillStyle(colorInt(theme.colors.gold), 0.55);
      labelPlate.fillRect(1, h - labelH, w - 2, 1);
    }

    this.pickBadge = scene.add.container(w / 2, h / 2).setVisible(false);
    const badgeRadius = CUE_MIN_SCREEN_PX.pickBadge / 2;
    this.pickPlate = scene.add.circle(0, 0, badgeRadius, colorInt(theme.colors.gold))
      .setStrokeStyle(theme.outline.state, theme.graphics.panelFill);
    this.pickFontPx = theme.type.label;
    this.pickInk = theme.colors.onGold;
    this.pickDigits = scene.add.image(0, 0, '__DEFAULT');
    this.pickBadge.add([this.pickPlate, this.pickDigits]);

    this.targetRing = scene.add.graphics().setVisible(false);
    // Never make the Container itself interactive: its child Zone tracks the
    // complete portrait frame without relying on scaled-container hit testing.
    this.targetZone = scene.add.zone(w / 2, h / 2, w, h);
    this.targetZone.setInteractive({ useHandCursor: true }).disableInteractive();

    const children: Phaser.GameObjects.GameObject[] = [plate];
    if (this.art) children.push(this.art);
    children.push(this.flashRect, this.glowRect, labelPlate, this.labelText, this.targetRing, this.pickBadge, this.targetZone);
    this.add(children);
    this.setSize(w, h);
    scene.add.existing(this);
  }

  /**
   * Cover-crop the portrait-aspect art (640×800 full-res, 320×400 atlas
   * placeholders — always pass textureKey AND frameName so both work) into
   * the window with the GauntletScene addPortrait recipe: ~12% overscan and
   * an upward bias so the face band reads. Missing art must degrade to
   * frame + label, never crash the duel. Art still streaming in draws the
   * loading stand-in and is swapped for the real file when it lands.
   */
  private buildArt(cardId: string, cx: number, cy: number, artW: number, artH: number): void {
    try {
      const img = addPortraitArt(this.scene, cx, cy, cardId, (art) => {
        const srcW = art.frame.width;
        const srcH = art.frame.height;
        const scale = Math.max(artW / srcW, artH / srcH) * 1.12;
        art.setScale(scale);
        // Clamp the bias to the vertical overscan so the art always covers the
        // window bottom (an unclamped fixed bias leaves a gap on wide windows).
        const overflow = Math.max(0, (srcH * scale - artH) / 2);
        art.y = cy - Math.min(artH * 0.08, overflow);
      });
      if (!img) return;
      if (this.geoMask) img.setMask(this.geoMask);
      this.art = img;
      this.artBaseX = cx;
    } catch {
      this.art = null; // frame + label alone is an acceptable fallback
    }
  }

  /**
   * Cover-crop a bespoke hero WebP (a plain texture, no card atlas frame) into
   * the window with the same overscan/upward-bias recipe as buildArt. Missing
   * art must degrade to frame + label, never crash the duel.
   */
  private buildArtFromTexture(
    textureKey: string,
    cx: number,
    cy: number,
    artW: number,
    artH: number,
  ): void {
    try {
      const img = this.scene.add.image(cx, cy, textureKey);
      const srcW = img.frame.width;
      const srcH = img.frame.height;
      const scale = Math.max(artW / srcW, artH / srcH) * 1.12;
      img.setScale(scale);
      const overflow = Math.max(0, (srcH * scale - artH) / 2);
      img.y = cy - Math.min(artH * 0.08, overflow);
      if (this.geoMask) img.setMask(this.geoMask);
      this.art = img;
      this.artBaseX = cx;
    } catch {
      this.art = null;
    }
  }

  /** Update the bottom plate text (the plate keeps the height it was built with). */
  setLabel(text: string): this {
    if (!this.labelText.active) return this;
    this.labelText.setText(text);
    this.fitLabel();
    return this;
  }

  /** Enable the full frame as a face target and ring it in the caller's semantic colour. */
  setFaceTargetable(targetable: boolean, color: string): this {
    const state = faceTargetSurfaceState(targetable, this.phone);
    this.setDepth(state.depth);
    this.targetRing.clear().setVisible(targetable);
    if (state.targetEnabled) {
      this.targetRing.lineStyle(theme.outline.state, colorInt(color), 0.98);
      this.targetRing.strokeRoundedRect(2, 2, this.frameW - 4, this.height - 4, CORNER_R);
      this.targetZone.setInteractive({ useHandCursor: true });
    } else {
      this.targetZone.disableInteractive();
    }
    return this;
  }

  /** Zero-based pick index, shared with tile/grave picks; null clears the badge. */
  setPickBadge(pickIndex: number | readonly number[] | null): this {
    const label = pickBadgeLabel(pickIndex);
    this.pickBadge.setVisible(label !== null).setName('portrait-pick-badge')
      .setData('a11yPickBadge', label).setData('a11yPickSurface', 'portrait');
    if (label !== null) {
      // Vector numerals centred on their ink (no font metrics).
      const ink = ensureNumeralBadgeInk(this.scene, label, this.pickInk,
        this.pickFontPx * INTER_FIGURE_HEIGHT, CUE_MIN_SCREEN_PX.pickBadge);
      this.pickDigits.setTexture(ink.texture).setDisplaySize(ink.diameter, ink.diameter).setData('a11yNumeral', label);
      this.pickPlate.setRadius(ink.diameter / 2);
    }
    return this;
  }

  /**
   * The name wraps to at most two lines at a readable size. Larger text steps
   * down toward the 100% caption size only as far as two lines need; it never
   * shrinks below it (scaling one line to fit made long names microtext, and
   * full-size wrapping ran three lines over the art; 2026-10-08 UI review).
   */
  private fitLabel(): void {
    const width = this.frameW - 14;
    this.labelText.setScale(1);
    for (let px = theme.type.caption; px >= theme.typeBase.caption; px--) {
      this.labelText.setFontSize(px);
      fitMenuName(this.labelText, width, LABEL_MAX_LINES);
      if (this.labelText.getWrappedText().length <= 2) break;
    }
  }

  /**
   * Damage flinch: short horizontal shake of the ART only (the container
   * never moves — DuelScene owns x/y) plus a quick red flash. Without `shake`
   * (any animations setting below full) the art holds still and only the red
   * shows. Idempotent under rapid re-trigger: any in-flight reaction is killed
   * and its resting state restored before the new one starts.
   */
  reactDamage(shake: boolean): void {
    if (!this.active || !this.scene) return;
    this.killReactions();
    const tweens = this.scene.tweens;
    if (this.art?.active) {
      const art = this.art;
      art.setTint(0xff9a86);
      const reach = shake ? 4 : 0;
      tweens.add({
        targets: art,
        x: { from: this.artBaseX - reach, to: this.artBaseX + reach },
        duration: 34,
        yoyo: true,
        repeat: 3,
        ease: 'Sine.easeInOut',
        onComplete: () => {
          if (!art.active) return;
          art.x = this.artBaseX;
          art.clearTint();
        },
      });
    }
    tweens.add({
      targets: this.flashRect,
      alpha: { from: 0, to: 0.28 },
      duration: 110,
      yoyo: true,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (this.flashRect.active) this.flashRect.setAlpha(0);
      },
    });
  }

  /** Cast glow: a warm overlay pulse over the art window, ~250ms round trip. */
  reactCast(): void {
    if (!this.active || !this.scene) return;
    this.killReactions();
    this.scene.tweens.add({
      targets: this.glowRect,
      alpha: { from: 0, to: 0.18 },
      duration: 125,
      yoyo: true,
      ease: 'Sine.easeInOut',
      onComplete: () => {
        if (this.glowRect.active) this.glowRect.setAlpha(0);
      },
    });
  }

  /** kill() skips onComplete, so resting visuals are restored by hand here. */
  private killReactions(): void {
    const tweens = this.scene?.tweens;
    if (!tweens) return;
    if (this.art?.active) {
      tweens.killTweensOf(this.art);
      this.art.x = this.artBaseX;
      this.art.clearTint();
    }
    if (this.flashRect.active) {
      tweens.killTweensOf(this.flashRect);
      this.flashRect.setAlpha(0);
    }
    if (this.glowRect.active) {
      tweens.killTweensOf(this.glowRect);
      this.glowRect.setAlpha(0);
    }
  }

  destroy(fromScene?: boolean): void {
    // Kill in-flight reaction tweens against children about to die, and drop
    // the world-space mask shape — it is NOT a child of this container, so a
    // manual destroy would otherwise leak it (on scene shutdown the display
    // list destroys it too; the second destroy() is a safe no-op).
    this.killReactions();
    this.geoMask?.destroy();
    this.geoMask = null;
    this.maskGfx?.destroy();
    this.maskGfx = null;
    super.destroy(fromScene);
  }
}
