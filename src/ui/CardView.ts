import Phaser from 'phaser';
import { Art } from '../art/ArtResolver';
import type { ArtTier } from '../art/artStore';
import { holdArt } from '../art/artWatch';
import { CARD_DB } from '../data/catalog';
import { fullArtFramingFor } from '../data/fullArtFraming';
import type { CardDef } from '../engine/types';
import { isType } from '../engine/types';
import { isBasic } from '../meta/Collection';
import { bakeRetellTombstone, RETELL_ICON_KEY } from './pileIcons';
import type { CardBackFinish } from '../meta/cosmetics';
import type { CardVariant, FrameStyle } from '../meta/variants';
import { FRAME_TREATMENTS, frameKeyFor } from './CardFrameFactory';
import {
  BADGE_H,
  CARD_FACE,
  CARD_FACE_H,
  CARD_FACE_W,
  FRAME_INNER,
  FULL_ART_FACE,
  FULL_ART_NAME_PLATE,
  LAND_MANA_ROW,
  autoFullArtFraming,
  placeArt,
  type FullArtFraming,
  type Rect,
} from '../config/cardFaceGeometry';
import { addCardBackFinish } from './fx/cardBackFinish';
import { applyHolo, type HoloHandle } from './fx/HoloEffects';
import { fxPolicy } from './fx/FXSupport';
import { addLoopCounter } from './motion';
import { IridescencePostFX } from './fx/IridescencePostFX';
import { manaPipPadding, renderManaText, type ManaTextRender } from './ManaText';
import { ensureNumeralPip, pipsFor } from './ManaSymbols';
import { rulesText, typeLine } from './rulesText';
import { TEXT_BOTTOM_ROOM } from './textRaster';
import { showsLegendaryCrown } from './legendaryCrown';

export const CARD_W = CARD_FACE_W;
export const CARD_H = CARD_FACE_H;

// Art windows in card-local (center-origin) coordinates come from the shared
// card-face geometry (the frame bake reads the same numbers): CARD_FACE.art
// for the standard 264x216 window, FULL_ART_FACE.art for full art.
const FACE_RECT = { x: -CARD_W / 2, y: -CARD_H / 2, w: CARD_W, h: CARD_H };
/** The mirrored strip under a full-art picture: how far it tucks beneath, and how dark it gets at the card's foot. */
const FILL_TUCK = 0.5;
const FILL_FOOT_TINT = 0x707070;
const TEXT_LEFT = -126;
const TEXT_WIDTH = 252;
/** The most a card name may span: from TEXT_LEFT to the name bar's inner edge at x=+130. */
const NAME_BAR_TEXT_W = 256;
// Badge-row geometry (user spec 2026-07-13): the cost tray's bottom-left
// corner and the P/T plate's bottom-right corner sit exactly on the frame's
// INNER bottom corners (the 9px frame-face inset, FRAME_INNER), both growing
// TOWARD center; the set symbol rides its own centered plate so the row
// reads symmetric regardless of cost/stat widths.
const BOTTOM_BADGE_Y = FRAME_INNER.bottom - BADGE_H / 2; // 185.5
const GEM_PLATE_W = 44;
const BOTTOM_PIP_SIZE = 21;
// Duty uses the land tap texture, reduced below the card's cost-row beads.
const DUTY_RULES_PIP_SIZE = BOTTOM_PIP_SIZE * 0.82; // 17.22 card-local pixels
const SET_ICON_SIZE = 24; // set symbols are leaner silhouettes than the old diamond gem

/**
 * Shrink-to-fit with RE-WRAP: when a text block must scale down by s to fit
 * boxH, widen its word-wrap width to TEXT_WIDTH/s so the rendered block still
 * spans the card's full text width — a plain setScale left a narrow column on
 * text-heavy cards (user-reported 2026-07-12). Rewrapping changes the line
 * count, so iterate to a fixed point (converges in 2-3 rounds), then hard-cap
 * without rewrap as the fit guarantee. Resets scale/wrap first, so it is safe
 * on recycled Text objects.
 */
function fitWrappedText(obj: Phaser.GameObjects.Text, boxH: number): void {
  // Rendered height at scale s (wrap width widened so rendered width stays
  // TEXT_WIDTH). Rewrap discretizes by line count, so height-at-s is a step
  // function — binary-search the LARGEST fitting s instead of fixed-point
  // iterating (which parks a step too small when a rewrap drops a line).
  const fitsAt = (s: number): boolean => {
    obj.setWordWrapWidth(TEXT_WIDTH / s);
    // The bottom descender room (textRaster.ts) is not part of the line box.
    return (obj.height - TEXT_BOTTOM_ROOM) * s <= boxH + 0.5;
  };
  obj.setScale(1);
  if (fitsAt(1)) {
    obj.setScale(1);
    return;
  }
  let lo = 0.3; // readability floor; below it, hard-clamp instead
  let hi = 1;
  if (fitsAt(lo)) {
    for (let i = 0; i < 7; i++) {
      const mid = (lo + hi) / 2;
      if (fitsAt(mid)) lo = mid;
      else hi = mid;
    }
    obj.setWordWrapWidth(TEXT_WIDTH / lo);
    obj.setScale(lo);
    return;
  }
  // Even the floor overflows: keep the widest wrap and hard-clamp the scale.
  obj.setScale(Math.min(lo, boxH / obj.height));
}

export type CardFxLevel = 'full' | 'static' | 'none';

export interface CardPointerPosition {
  /** Card-relative position, where each face edge is -1 or 1. */
  x: number;
  y: number;
  inside: boolean;
}

/**
 * Solid metallic rarity-ring tints for the mid/high tiers, echoing each tier's
 * gem (sr champagne-gold, ssr violet, ur crimson). `c` gets no ring; `r` keeps
 * its silver ring inline. Deliberately NOT the animated iridescent (mode-0)
 * ring — that shader belongs exclusively to the `rainbow` VARIANT frame
 * (CardFrameFactory FRAME_TREATMENTS), so a plain high-rarity copy is never
 * mistaken for a rainbow pull.
 */
const RARITY_RING: Record<'sr' | 'ssr' | 'ur', number> = {
  sr: 0xf1c96a,
  ssr: 0xc98bff,
  ur: 0xff7a6b,
};

/**
 * The reusable card component: frame + art + texts + rarity/variant
 * treatments. Canonical size 300×420 with a CENTER origin (rotation-friendly
 * for taps). Consumers scale the container: inspect 1.5, pack reveal 1.1,
 * hand 0.55, battlefield 0.45. Keep ≤ ~15 fx:'full' instances alive at once.
 *
 * Variants (per-copy pull cosmetics, src/meta/variants.ts): pass
 * `setCard(card, { fx, variant })` to render all cosmetic axes —
 * Axis B frame (ring + wash over the frame, never the art) and Axis C holo
 * (finish over the art; fx:'full' only), plus the Full Art treatment. Without a variant the card renders
 * the plain look: the tier ring/gem treatment and NO holo. A non-white frame
 * claims the ring for the frame color; the rarity gem stays the tier
 * indicator either way. Per-finish/frame FX costs: see fx/HoloEffects.ts.
 */
export class CardView extends Phaser.GameObjects.Container {
  private frame: Phaser.GameObjects.Image;
  private frameTint: Phaser.GameObjects.Image;
  private ring: Phaser.GameObjects.Image;
  private art: Phaser.GameObjects.Image;
  /** Full art only: the picture mirrored below its own bottom edge, behind the text. */
  private artFill: Phaser.GameObjects.Image;
  private namePlate: Phaser.GameObjects.Rectangle;
  private typePlate: Phaser.GameObjects.Rectangle;
  private textPlate: Phaser.GameObjects.Rectangle;
  private nameText: Phaser.GameObjects.Text;
  private typeText: Phaser.GameObjects.Text;
  private rulesTextObj: Phaser.GameObjects.Text;
  private plainRulesTextObj: Phaser.GameObjects.Text;
  private manaRules: ManaTextRender | null = null;
  private ptPlate: Phaser.GameObjects.Image;
  private gemPlate: Phaser.GameObjects.Image;
  private ptText: Phaser.GameObjects.Text;
  private costPlate: Phaser.GameObjects.Image;
  private gem: Phaser.GameObjects.Image;
  private crown: Phaser.GameObjects.Image;
  private retellIcon: Phaser.GameObjects.Image;
  private back: Phaser.GameObjects.Image;
  private pips: Phaser.GameObjects.GameObject[] = [];
  private holo: HoloHandle | null = null;
  private readonly backFinish: CardBackFinish | null;
  private shineFx: Phaser.FX.Shine | null = null;
  private ringTween: Phaser.Tweens.Tween | null = null;
  private zone: Phaser.GameObjects.Zone | null = null;
  /** The real art texture this face drew a stand-in (or the half texture) for, if any. */
  private artPendingKey: string | null = null;
  /** Ends the face's hold on its art (`holdArt`): the lease, the arrival wait and the removal belt. */
  private cancelArtWait: (() => void) | null = null;

  card: CardDef | null = null;

  constructor(scene: Phaser.Scene, x: number, y: number, options: { backTextureKey?: string; backFinish?: CardBackFinish | null } = {}) {
    super(scene, x, y);

    this.frame = scene.add.image(0, 0, 'frame-C').setDisplaySize(CARD_W, CARD_H);
    this.frameTint = scene.add
      .image(0, 0, 'frame-tint')
      .setDisplaySize(CARD_W, CARD_H)
      .setVisible(false);
    this.art = scene.add.image(0, CARD_FACE.art.y + CARD_FACE.art.h / 2, '__WHITE');
    this.artFill = scene.add.image(0, 0, '__WHITE').setVisible(false);
    this.ring = scene.add.image(0, 0, 'frame-ring').setDisplaySize(CARD_W, CARD_H).setVisible(false);
    // Plate alphas are the WCAG floor-holding values — see the full-art fade
    // note in setCard before lowering them further.
    this.namePlate = scene.add
      .rectangle(
        0,
        FULL_ART_NAME_PLATE.y + FULL_ART_NAME_PLATE.h / 2,
        FULL_ART_NAME_PLATE.w,
        FULL_ART_NAME_PLATE.h,
        0xf7f1dc,
        0.7,
      )
      .setStrokeStyle(1.5, 0x6b5a3e, 0.4)
      .setVisible(false);
    this.typePlate = scene.add
      .rectangle(0, CARD_FACE.typeY, 268, 22, 0xf7f1dc, 0.7)
      .setStrokeStyle(1.5, 0x6b5a3e, 0.4)
      .setVisible(false);
    this.textPlate = scene.add
      .rectangle(0, 116, 268, 108, 0xf2ead2, 0.68)
      .setStrokeStyle(1.5, 0x6b5a3e, 0.38)
      .setVisible(false);

    this.nameText = scene.add
      .text(TEXT_LEFT, -182, '', {
        fontFamily: 'Cinzel, Georgia, serif',
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#241d10',
        resolution: 2,
      })
      .setOrigin(0, 0.5);

    this.typeText = scene.add
      .text(TEXT_LEFT, CARD_FACE.typeY, '', {
        fontFamily: 'Inter, Arial, sans-serif',
        fontSize: '12px',
        fontStyle: '600',
        color: '#2a2418',
        resolution: 2,
      })
      .setOrigin(0, 0.5);

    this.rulesTextObj = scene.add
      .text(TEXT_LEFT, CARD_FACE.textTop, '', {
        fontFamily: 'Inter, Arial, sans-serif',
        fontSize: '13px',
        color: '#20180e',
        resolution: 2,
        wordWrap: { width: TEXT_WIDTH },
        lineSpacing: 2,
      })
      .setOrigin(0, 0);
    this.plainRulesTextObj = this.rulesTextObj;

    // Right-anchored: the plate's bottom-right corner sits on the frame's
    // inner bottom-right corner; wider P/T text grows the plate leftward.
    this.ptPlate = scene.add
      .image(FRAME_INNER.right - 75 / 2, BOTTOM_BADGE_Y, 'pt-plate')
      .setDisplaySize(75, BADGE_H);
    this.ptText = scene.add
      .text(FRAME_INNER.right - 75 / 2, BOTTOM_BADGE_Y - 1, '', {
        fontFamily: 'Cinzel, Georgia, serif',
        fontSize: '17px',
        fontStyle: 'bold',
        color: '#241d10',
        resolution: 2,
      })
      .setOrigin(0.5);
    // Mana cost sits BOTTOM-LEFT, mirroring the P/T plate at bottom-right — a
    // deliberate departure from MTG's top-right cost. Reuses the neutral
    // pt-plate texture; width is fitted to the pip row in setCard, hidden for
    // costless cards (lands).
    this.costPlate = scene.add.image(-96, BOTTOM_BADGE_Y, 'pt-plate').setDisplaySize(50, BADGE_H).setVisible(false);

    // The set symbol's own centered plate — same material as cost/P/T, fixed
    // at x=0 so the badge row reads symmetric whatever sits beside it.
    this.gemPlate = scene.add
      .image(0, BOTTOM_BADGE_Y, 'pt-plate')
      .setDisplaySize(GEM_PLATE_W, BADGE_H);
    this.gem = scene.add.image(0, BOTTOM_BADGE_Y, 'seticon-base-c').setDisplaySize(SET_ICON_SIZE, SET_ICON_SIZE);
    bakeRetellTombstone(scene);
    this.retellIcon = scene.add.image(132, -182, RETELL_ICON_KEY).setDisplaySize(20, 20).setVisible(false);
    this.crown = scene.add.image(0, -204, 'crown').setDisplaySize(56, 20).setVisible(false);
    this.backFinish = options.backFinish ?? null;
    this.back = scene.add
      .image(0, 0, options.backTextureKey ?? 'cardback')
      .setDisplaySize(CARD_W, CARD_H)
      .setVisible(false);

    this.add([
      this.frame,
      this.frameTint,
      this.artFill,
      this.art,
      this.namePlate,
      this.typePlate,
      this.textPlate,
      this.ring,
      this.nameText,
      this.retellIcon,
      this.typeText,
      this.rulesTextObj,
      this.ptPlate,
      this.ptText,
      this.costPlate,
      this.gemPlate,
      this.gem,
      this.crown,
      this.back,
    ]);
    this.setSize(CARD_W, CARD_H);
    scene.add.existing(this);
  }

  setCard(
    card: CardDef | null,
    opts: {
      fx?: CardFxLevel;
      variant?: CardVariant;
      fullArt?: boolean;
      landStyle?: string;
      /**
       * Render under a GeometryMask (the Atelier compare wipe): preFX and
       * PostFX passes composite outside the stencil and paint black, so every
       * shader treatment takes its TileSprite fallback instead.
       */
      maskSafe?: boolean;
      /**
       * Which art tier the face needs (docs/plan-art-streaming.md section 3):
       * `primary` (the default) for a live card; `half` for a thumbnail bake,
       * which reads the cheapest adequate source. The same without a store.
       */
      artTier?: ArtTier;
      /**
       * How the picture sits in the full-art face. Left out, a card uses its
       * hand-set framing (src/data/fullArtFraming.ts) or the automatic one.
       * The Forge passes `FULL_ART_CENTRED` for a player's own image, which
       * the player has already framed.
       */
      fullArtFraming?: FullArtFraming;
    } = {},
  ): this {
    this.clearFx();
    this.stopArtWait();
    this.art.clearTint().setAlpha(1);
    this.artFill.setVisible(false).setAlpha(1);
    this.card = card;

    const faceDown = card === null;
    this.back.setVisible(faceDown);
    for (const obj of [
      this.frame,
      this.art,
      this.nameText,
      this.typeText,
      this.rulesTextObj,
      this.gemPlate,
      this.gem,
    ]) {
      (obj as Phaser.GameObjects.Image).setVisible(!faceDown);
    }
    this.ring.setVisible(false);
    this.ptPlate.setVisible(false);
    this.ptText.setVisible(false);
    this.costPlate.setVisible(false);
    this.crown.setVisible(false);
    if (!card) {
      this.holo = addCardBackFinish(this.scene, this, this.back, this.backFinish);
      return this;
    }

    const fx: CardFxLevel = opts.fx ?? 'static';
    const fullArt = opts.fullArt === true || opts.variant?.fullArt === true;
    const face = fullArt ? FULL_ART_FACE : CARD_FACE;
    const artRect = face.art;

    // Frame. The art goes in below, once a full-art face knows where its text starts.
    this.frame.setTexture(frameKeyFor(card.colors, card.types)).setDisplaySize(CARD_W, CARD_H);

    // Texts. With the cost moved to the bottom-left, the name owns the FULL top
    // band — auto-fit to 244px (was 215, when it had to dodge the top-right
    // pips), floor 0.7×. Measure width AFTER setText (Windows font-fallback
    // trap — glyph metrics aren't known before the glyph run).
    this.nameText.setScale(1).setText(card.name);
    const nameW = Math.max(1, this.nameText.width);
    // A card with Retell carries the graveyard tombstone at the name bar's
    // right end (x=132, user pick 2026-07-31), so the name's budget shrinks
    // to clear it.
    const hasRetell = !!card.retell;
    this.retellIcon.setVisible(hasRetell);
    // Prefer a 244px fit with a 0.7 readability floor, but never render wider
    // than the name bar holds (the name starts at x=-126 and the bar's inner
    // edge is x=+130; the Retell tombstone, when shown, starts at +118).
    // For an extreme name the containment clamp wins over the floor so it can
    // never run over the bar's end.
    const nameFit = Math.max(0.7, Math.min(1, (hasRetell ? 220 : 244) / nameW));
    this.nameText.setScale(Math.min(nameFit, (hasRetell ? 244 : NAME_BAR_TEXT_W) / nameW));
    this.typeText.setScale(1).setText(typeLine(card));
    const typeW = Math.max(1, this.typeText.width);
    this.typeText.setScale(Math.min(1, TEXT_WIDTH / typeW));
    const rules = rulesText(card);
    if (/\{/.test(rules)) {
      this.plainRulesTextObj.setVisible(false);
      this.manaRules = this.renderRulesWithPips(rules);
      this.rulesTextObj = this.manaRules.text;
    } else {
      this.rulesTextObj.setText(rules);
    }
    // Land faces get a composed mana-iconography row ([T] → [pip]) centered
    // in the otherwise-empty textbox.
    const manaRow = isType(card, 'land') ? (card.manaAbility ?? []) : [];
    // Taplands print their rules line ("Enters play tapped.") above the mana
    // row, MTG-style; the layout budgets one line there, so land rules text
    // must stay a single short line.
    const hasLandRules = manaRow.length > 0 && rules.length > 0;
    const textTop = face.textTop;
    // Non-land mana abilities compose an icon line ([T]: Add [pip]) at the
    // top of the rules box (replacing the old "Tap: add G." text line); the
    // text block starts below it.
    const abilityMana = !isType(card, 'land') ? (card.manaAbility ?? []) : [];
    const MANA_LINE_H = abilityMana.length > 0 ? 24 : 0;
    this.rulesTextObj.setPosition(TEXT_LEFT, textTop + MANA_LINE_H);
    // The rules text owns the whole box, from textTop down to the safe bottom
    // edge above the cost/stat badges, and shrinks to fit it. The card
    // carries no flavor text (owner ruling R13, 2026-09-25).
    const pipSpecs = pipsFor(card.cost ?? { generic: 0, pips: {} });
    const BOX_BOTTOM = face.boxBottom;
    const BOX_H = Math.max(1, BOX_BOTTOM - textTop - MANA_LINE_H);
    fitWrappedText(this.rulesTextObj, BOX_H);
    // Full-art fade: plates and text drop opacity but hold WCAG AA. Worst
    // case is pure-black art behind the plate: effective background
    // luminance = plateAlpha × plateLum (≈0.83), effective text luminance =
    // textAlpha × textLum + (1−textAlpha) × bgLum; at plate 0.68 / text 0.90
    // the near-black ink keeps ≥4.7:1 against any art, above the 4.5:1
    // normal-text floor (light art only raises it).
    const textAlpha = fullArt ? 0.9 : 1;
    this.nameText.setAlpha(textAlpha);
    this.retellIcon.setAlpha(textAlpha);
    this.typeText.setAlpha(textAlpha);
    this.rulesTextObj.setAlpha(textAlpha);
    this.manaRules?.setAlpha(textAlpha);
    // In full art the rules field is bottom-anchored and content-sized (user
    // spec 2026-07-13): full width, no dead parchment below short text. The
    // mana-icon row and rules text shift down with it via fieldTop, and the
    // type band rides down to sit directly on the text block, so the whole
    // operational assembly gathers at the card's foot.
    let fieldTop = textTop;
    this.typePlate.setPosition(0, face.typeY);
    this.typeText.setY(face.typeY);
    if (fullArt) {
      this.namePlate.setVisible(true);
      this.typePlate.setVisible(true);
      const TYPE_BAND_H = 22;
      const TYPE_SEAM = 2; // hairline gap so band and plate read as stacked plates
      const setTypeBandAbove = (plateTop: number): void => {
        const centerY = plateTop - TYPE_SEAM - TYPE_BAND_H / 2;
        this.typePlate.setPosition(0, centerY);
        this.typeText.setY(centerY);
      };
      const hasFieldContent = rules.length > 0 || MANA_LINE_H > 0;
      // 2px behind the badge row (badge tops sit at FRAME_INNER.bottom − 31 = 170).
      const PLATE_BOTTOM = 172;
      if (manaRow.length > 0) {
        // Lands keep the fixed plate — their [T]→pip row is centered in the
        // field, so a content-hugging plate has nothing to hug.
        this.textPlate.setSize(268, 108).setPosition(0, 116).setVisible(true);
        setTypeBandAbove(62);
      } else if (hasFieldContent) {
        const PLATE_PAD = 8;
        // Bottom edge tucks behind the badge row exactly like the old fixed
        // plate did (it spanned y62..170; badges start at y166.5).
        const rulesH = this.rulesTextObj.height * this.rulesTextObj.scaleY;
        const plateH = PLATE_PAD * 2 + MANA_LINE_H + rulesH;
        this.textPlate.setSize(268, plateH).setPosition(0, PLATE_BOTTOM - plateH / 2).setVisible(true);
        fieldTop = PLATE_BOTTOM - PLATE_PAD - rulesH - MANA_LINE_H;
        this.rulesTextObj.setPosition(TEXT_LEFT, fieldTop + MANA_LINE_H);
        setTypeBandAbove(PLATE_BOTTOM - plateH);
      } else {
        // Vanilla card: no rules, no mana line — the art owns the whole field
        // and the type band drops to the badge line.
        this.textPlate.setVisible(false);
        setTypeBandAbove(PLATE_BOTTOM);
      }
    }
    const landStyle = isBasic(CARD_DB, card.id) ? opts.landStyle : undefined;
    const framing = fullArt
      ? (opts.fullArtFraming ??
        fullArtFramingFor(card, landStyle) ??
        autoFullArtFraming(this.typePlate.y - this.typePlate.height / 2))
      : undefined;
    this.applyArt(card, landStyle, artRect, opts.artTier ?? 'primary', framing);
    this.manaRules?.reflow();
    if (abilityMana.length > 0) {
      // [T]: Add [G] — icon form of the old "Tap: add G." line, sized to sit
      // flush with the 13px rules text below it.
      const PIP = 18;
      const rowYc = fieldTop + PIP / 2;
      const style = {
        fontFamily: 'Inter, Arial, sans-serif',
        fontSize: '13px',
        color: '#20180e',
        resolution: 2,
      };
      let ix = TEXT_LEFT;
      const tap = this.scene.add.image(ix + PIP / 2, rowYc, 'pip-T').setDisplaySize(PIP, PIP);
      this.add(tap);
      this.pips.push(tap);
      ix += PIP + 2;
      // Five-color producers read as prose ("any color"); a five-pip "or"
      // chain overflows the line and reads as a puzzle (user call 2026-07-28).
      const anyColor = abilityMana.length === 5;
      const label = this.scene.add
        .text(ix, rowYc, anyColor ? ': Add one mana of any color.' : ': Add', style)
        .setOrigin(0, 0.5);
      this.add(label);
      this.pips.push(label);
      ix += label.width + 5;
      if (!anyColor) abilityMana.forEach((col, i) => {
        if (i > 0) {
          const or = this.scene.add.text(ix, rowYc, 'or', style).setOrigin(0, 0.5);
          this.add(or);
          this.pips.push(or);
          ix += or.width + 5;
        }
        const pip = this.scene.add.image(ix + PIP / 2, rowYc, `pip-${col}`).setDisplaySize(PIP, PIP);
        this.add(pip);
        this.pips.push(pip);
        ix += PIP + 5;
      });
    }
    if (manaRow.length > 0) {
      // [T] → [G]; duals read [T] → [W] or [G] — bare side-by-side pips read
      // as "provides both" (user-reported 2026-07-12). Multi-output rows use
      // smaller marks so their two pips carry the same visual weight as one
      // mono-land row in both the face and zoom preview.
      const size = manaRow.length > 1 ? LAND_MANA_ROW.multi : LAND_MANA_ROW.mono;
      const PIP = size.pip;
      const GAP = size.gap;
      const ARROW_W = size.arrowW;
      const OR_W = size.orW; // the "or" separator between adjacent color pips
      const SEP = GAP + OR_W + GAP; // one constant shared by width, label x, and advance
      // Centered in the free box when bare; nudged down past the rules line
      // when the land prints one, e.g. taplands. Never closer than 2px to the
      // badge row's top edge.
      const rowMaxY = BOX_BOTTOM + 2 - PIP / 2;
      const rowY = Math.min(hasLandRules ? face.landRowY.belowRules : face.landRowY.bare, rowMaxY);
      const rowW = PIP + GAP + ARROW_W + GAP + manaRow.length * PIP + (manaRow.length - 1) * SEP;
      let ix = -rowW / 2 + PIP / 2;
      const tap = this.scene.add.image(ix, rowY, 'pip-T').setDisplaySize(PIP, PIP);
      this.add(tap);
      this.pips.push(tap);
      ix += PIP / 2 + GAP + ARROW_W / 2;
      const arrow = this.scene.add
        .text(ix, rowY, '→', {
          fontFamily: 'Inter, Arial, sans-serif',
          fontSize: `${size.arrowFont}px`,
          fontStyle: '700',
          color: '#4a3b28',
          resolution: 2,
        })
        .setOrigin(0.5);
      this.add(arrow);
      this.pips.push(arrow);
      ix += ARROW_W / 2 + GAP + PIP / 2;
      manaRow.forEach((col, i) => {
        if (i > 0) {
          const or = this.scene.add
            .text(ix - PIP / 2 - SEP / 2, rowY, 'or', {
              fontFamily: 'Inter, Arial, sans-serif',
              fontSize: `${size.orFont}px`,
              fontStyle: '600',
              color: '#4a3b28',
              resolution: 2,
            })
            .setOrigin(0.5);
          this.add(or);
          this.pips.push(or);
        }
        const img = this.scene.add.image(ix, rowY, `pip-${col}`).setDisplaySize(PIP, PIP);
        this.add(img);
        this.pips.push(img);
        ix += PIP + SEP;
      });
    }

    // P/T — right-anchored on the frame's inner corner, growing LEFT (toward
    // center) if the stat text ever outgrows the standard 75px plate.
    if (isType(card, 'creature')) {
      this.ptText.setVisible(true).setText(`${card.attack}/${card.defense}`);
      const ptW = Math.max(75, Math.ceil(this.ptText.width) + 20);
      const ptCx = FRAME_INNER.right - ptW / 2;
      this.ptPlate.setVisible(true).setDisplaySize(ptW, BADGE_H).setX(ptCx);
      this.ptText.setX(ptCx);
    }

    // Cost pips — BOTTOM-LEFT, mirroring the P/T plate at bottom-right. Read
    // left-to-right (generic first, then colored pips). The plate's bottom-left
    // corner sits exactly on the frame's inner bottom-left corner and wide
    // trays grow RIGHTWARD toward center (user spec 2026-07-13), stopping
    // clear of the centered set-symbol plate.
    if (pipSpecs.length > 0) {
      const PIP = BOTTOM_PIP_SIZE;
      const STEP = 23;
      const left = FRAME_INNER.left;
      const maxRight = -GEM_PLATE_W / 2 - 4; // 4px clear of the set-symbol plate
      const rowW = PIP + (pipSpecs.length - 1) * STEP;
      const plateW = Math.min(Math.max(46, rowW + 18), maxRight - left);
      // Widest catalog costs (5 pips: gk-zeus) exceed the clamped plate —
      // compress the pip step so the row fits rather than covering the symbol.
      const fitRowW = Math.min(rowW, plateW - 18);
      const step = pipSpecs.length > 1 ? STEP - (rowW - fitRowW) / (pipSpecs.length - 1) : 0;
      this.costPlate.setVisible(true).setDisplaySize(plateW, BADGE_H).setX(left + plateW / 2);
      let px = left + (plateW - fitRowW) / 2 + PIP / 2;
      for (const spec of pipSpecs) {
        // The generic amount is baked into its bead (vector digits centred
        // on their ink box), so no font metric can push it off centre.
        const texture = spec.number !== undefined ? ensureNumeralPip(this.scene, spec.number) : spec.texture;
        const img = this.scene.add.image(px, BOTTOM_BADGE_Y, texture).setDisplaySize(PIP, PIP);
        this.add(img);
        this.pips.push(img);
        px += step;
      }
    }

    // Rarity + variant treatments. The set symbol carries BOTH signals
    // (MTG-style: shape = set, tint = tier); the ring shows the tier
    // treatment (plain look) unless a non-white variant frame claims it
    // for Axis B.
    this.gem.setTexture(`seticon-${card.set ?? 'base'}-${card.rarity}`);
    this.crown.setVisible(showsLegendaryCrown(card));

    const variant = opts.variant;
    if (variant && variant.frame !== 'white') {
      this.applyFrameStyle(variant.frame, fx, opts.maskSafe === true);
    } else if (card.rarity === 'r') {
      this.ring.setVisible(true).setTint(0xcdd7e8).setAlpha(0.9);
      if (fx === 'full' && !opts.maskSafe && fxPolicy(this.scene).shine && this.ring.preFX) {
        this.shineFx = this.ring.preFX.addShine(0.35, 0.2, 5);
      }
      this.ring.resetPostPipeline();
    } else if (card.rarity === 'sr' || card.rarity === 'ssr' || card.rarity === 'ur') {
      // Solid metallic ring per tier (echoing the gem) with a shine sweep for
      // the metallic gleam — NOT the animated iridescent ring, which is
      // reserved for the `rainbow` VARIANT frame so a plain high-rarity copy
      // never reads as a rainbow pull.
      this.ring.setVisible(true).setTint(RARITY_RING[card.rarity]).setAlpha(1);
      this.ring.resetPostPipeline();
      if (fx === 'full' && !opts.maskSafe && fxPolicy(this.scene).shine && this.ring.preFX) {
        this.shineFx = this.ring.preFX.addShine(0.5, 0.25, 4);
      }
    }

    // Holo — a finish is per-copy (variant Axis C): no variant, no holo.
    if (fx === 'full' && variant && variant.holo !== 'none') {
      this.holo = applyHolo(this.scene, this, this.art, variant.holo, artRect, FACE_RECT, {
        maskSafe: opts.maskSafe,
        ...(this.artFill.visible ? { fill: this.artFill } : {}),
      });
    }
    // Full art: the holo overlay covers the whole frame (not just the art
    // window), and applyHolo appends its objects last — so re-raise every
    // text plate, text, and badge above the finish. Text must stay legible
    // over any holo (user spec 2026-07-13).
    if (fullArt || variant?.holo === 'pearlescent') this.raiseFullArtChrome();
    return this;
  }

  /**
   * The real art texture this face is still waiting for (it drew the loading
   * stand-in), or null. The thumbnail cache reads it to know a bake is
   * provisional.
   */
  get awaitingArt(): string | null {
    return this.artPendingKey;
  }

  /**
   * Draw the card's art into the window. If the file has not streamed in yet
   * the resolver answers with the best resident texture (the half file on
   * desktop while art streams through the store) or the loading stand-in, and
   * this face redraws itself when the file lands (only the art: tint, alpha,
   * holo and every other layer are left as they are). The face holds what it
   * draws (`holdArt`, docs/plan-art-streaming.md sections 3 and 4): a lease
   * while art streams through the store, and a redraw in the same tick if the
   * drawn texture is removed. A new setCard, or destroy, ends the hold.
   */
  private applyArt(
    card: CardDef,
    landStyle: string | undefined,
    artRect: Rect,
    tier: ArtTier,
    framing: FullArtFraming | undefined,
  ): void {
    const artRef = Art.resolver!.getArt(card.id, landStyle, tier);
    if (artRef.frameName) this.art.setTexture(artRef.textureKey, artRef.frameName);
    else this.art.setTexture(artRef.textureKey);
    // Cover the selected window: the standard window shows the middle rows of
    // the 4:5 source, full art its own framing. Explicitly reposition after
    // setCrop, which does not recenter an Image whose source crop is offset.
    // The source size is read back from the texture: the stand-in, the full
    // file and the half-resolution file are all 4:5 but not all the same size.
    const srcW = this.art.frame.width;
    const srcH = this.art.frame.height;
    const { scale, crop, x, y, gap } = placeArt(srcW, srcH, artRect, framing);
    this.art.setCrop(crop.x, crop.y, crop.w, crop.h).setScale(scale).setPosition(x, y);

    // A picture moved up stops short of the card's foot. Its own last rows,
    // mirrored and darkening downward, fill the strip behind the text and the
    // badges. It starts as bright as the picture and tucks half a pixel under
    // it, so no edge shows between them.
    this.artFill.setVisible(gap > 0);
    if (gap > 0) {
      const rows = (gap + FILL_TUCK) / scale;
      if (artRef.frameName) this.artFill.setTexture(artRef.textureKey, artRef.frameName);
      else this.artFill.setTexture(artRef.textureKey);
      this.artFill
        .setCrop(crop.x, srcH - rows, crop.w, rows)
        .setScale(scale, -scale)
        .setPosition(x, y + srcH * scale - FILL_TUCK)
        // Mirrored, so the source's upper corners are the ones at the foot.
        .setTint(FILL_FOOT_TINT, FILL_FOOT_TINT, 0xffffff, 0xffffff);
    }

    this.stopArtWait();
    this.artPendingKey = artRef.pending ?? null;
    this.cancelArtWait = holdArt(this, artRef, () => {
      this.cancelArtWait = null;
      this.artPendingKey = null;
      if (!this.art.active || this.card !== card) return;
      this.applyArt(card, landStyle, artRect, tier, framing);
    });
  }

  private stopArtWait(): void {
    this.cancelArtWait?.();
    this.cancelArtWait = null;
    this.artPendingKey = null;
  }

  /** Bring the readable chrome above full-frame holo overlays, in draw order. */
  private raiseFullArtChrome(): void {
    const chrome: Phaser.GameObjects.GameObject[] = [
      this.namePlate,
      this.typePlate,
      this.textPlate,
      this.nameText,
      this.retellIcon,
      this.typeText,
      this.rulesTextObj,
      ...(this.manaRules?.pips ?? []),
      this.costPlate,
      ...this.pips,
      this.ptPlate,
      this.ptText,
      // The ring rises above the face overlay but MUST stay below the gem
      // and crown: the 13px ring strip sits exactly where the legendary
      // crown overhangs the top border, so ring-after-crown hides crowns on
      // every pearlescent or full-art copy with a non-white frame (user
      // report 2026-07-26, collection + pack opens).
      this.ring,
      this.gemPlate,
      this.gem,
      this.crown,
    ];
    for (const obj of chrome) this.bringToTop(obj);
  }

  /**
   * Axis B (non-white frames): ring + wash from the FRAME_TREATMENTS table.
   * Reads at pack-reveal scale (~0.5) via the 13px ring and the face wash;
   * the wash texture has the art window cut out and sits below all texts.
   */
  private applyFrameStyle(frame: Exclude<FrameStyle, 'white'>, fx: CardFxLevel, maskSafe = false): void {
    const t = FRAME_TREATMENTS[frame];
    if (t.wash !== null) {
      this.frameTint.setVisible(true).setTint(t.wash).setAlpha(t.washAlpha);
    }
    this.ring.setVisible(true).setAlpha(1);
    if (t.rainbow) {
      // maskSafe: the mode-0 ring shader is a PostFX pass and paints black
      // under a GeometryMask; the hue-cycle re-tint below is mask-compatible.
      if (fx !== 'none' && !maskSafe && fxPolicy(this.scene).iridescence) {
        // animated RGB cycle — the existing mode-0 border ring shader
        this.ring.setTint(0xffffff);
        this.ring.setPostPipeline(IridescencePostFX);
        const p = this.ring.getPostPipeline(IridescencePostFX);
        if (p instanceof IridescencePostFX) p.mode = 0;
      } else if (fx !== 'none') {
        // canvas/lite: cheap hue-cycle re-tint — still an animated RGB border
        this.ring.setTint(0xff5f5f);
        this.ringTween = addLoopCounter(this.scene, {
          from: 0,
          to: 360,
          duration: 3000,
          repeat: -1,
          onUpdate: (tw) => {
            if (!this.ring.active) return;
            this.ring.setTint(Phaser.Display.Color.HSLToColor((tw.getValue() ?? 0) / 360, 0.85, 0.62).color);
          },
        });
      } else {
        // fx:'none' (thumb bakes): a static 4-corner rainbow gradient tint
        this.ring.setTint(0xff5f5f, 0xffd24a, 0x4a90ff, 0x59ff8e);
      }
    } else if (t.ring !== null) {
      this.ring.setTint(t.ring);
      // gold's metallic luster: a shine sweep along the ring
      if (t.luster && fx === 'full' && !maskSafe && fxPolicy(this.scene).shine && this.ring.preFX) {
        this.shineFx = this.ring.preFX.addShine(0.5, 0.25, 4);
      }
    }
  }

  /**
   * Make the card clickable via an invisible Zone child. Unlike a hit area set
   * on the container itself, a child gets the full world transform (including
   * the container's scale), so the hit rect matches the card's visual size.
   * Pointer events are re-emitted on the CardView, so consumers listen on it.
   */
  enableInput(): this {
    if (!this.zone) {
      this.zone = this.scene.add.zone(0, 0, CARD_W, CARD_H);
      this.add(this.zone); // Container.add pulls it off the scene display list
      this.zone.setInteractive({ useHandCursor: true });
      for (const ev of ['pointerup', 'pointerdown', 'pointerover', 'pointerout']) {
        this.zone.on(
          ev,
          (
            p: Phaser.Input.Pointer,
            lx: number,
            ly: number,
            e: Phaser.Types.Input.EventData,
          ) => this.emit(ev, p, lx, ly, e),
        );
      }
    } else {
      this.zone.setInteractive({ useHandCursor: true });
    }
    return this;
  }

  disableInput(): this {
    this.zone?.disableInteractive();
    return this;
  }

  /** The interactive Zone child, for modal guards and other input plumbing. */
  get inputZone(): Phaser.GameObjects.Zone | null {
    return this.zone;
  }

  /**
   * Feed a pointer position through the shared foil tracker and expose that
   * same normalized result to presentation consumers such as Card Atelier.
   */
  setHoloPointer(worldX: number, worldY: number): CardPointerPosition {
    const local = this.getLocalPoint(worldX, worldY);
    const rawX = local.x / (CARD_W / 2);
    const rawY = local.y / (CARD_H / 2);
    const position = {
      x: Phaser.Math.Clamp(rawX, -1.5, 1.5),
      y: Phaser.Math.Clamp(rawY, -1.5, 1.5),
      inside: Math.abs(rawX) <= 1 && Math.abs(rawY) <= 1,
    };
    this.holo?.setPointer(position.x, position.y);
    return position;
  }

  /** Grey the art before a Collection release; the card is then removed by its scene ritual. */
  desaturateArtForRelease(): void {
    if (!this.art.active) return;
    // A neutral multiply tint is canvas-safe and keeps the art legible as it
    // leaves. WebGL's alpha-mask wipe supplies the finer dissolve edge.
    this.art.setTint(0xaaaaaa).setAlpha(0.78);
    this.artFill.setAlpha(0.78);
  }

  setTapped(tapped: boolean, animate = true): void {
    const target = tapped ? 90 : 0;
    if (animate) {
      this.scene.tweens.add({ targets: this, angle: target, duration: 180, ease: 'Cubic.easeOut' });
    } else {
      this.setAngle(target);
    }
  }

  private renderRulesWithPips(rules: string): ManaTextRender {
    const render = (raw: string): ManaTextRender => renderManaText(this.scene, this, TEXT_LEFT, CARD_FACE.textTop, raw, {
      fontFamily: 'Inter, Arial, sans-serif',
      fontSize: '13px',
      color: '#20180e',
      resolution: 2,
      wordWrap: { width: TEXT_WIDTH },
      lineSpacing: 2,
    });
    if (!rules.includes('{T}')) return render(rules);

    // ManaText owns mana tokens only. Give each tap a colorless placeholder,
    // then replace that exact image with pip-T. Count ALL tokens so a Skim
    // line before Duty cannot have one of its cost pips mistaken for the tap.
    const measureText = this.plainRulesTextObj;
    measureText.style.syncFont(measureText.canvas, measureText.context);
    const normalSize = measureText.style.getTextMetrics().fontSize + measureText.style.strokeThickness;
    const extraSize = Math.max(0, DUTY_RULES_PIP_SIZE - normalSize);
    const padding = manaPipPadding(1, extraSize, 0, (value) => measureText.context.measureText(value).width).padding;
    const tapIndices: number[] = [];
    let pipIndex = 0;
    const raw = rules.replace(/\{(\d+|[WUBRGCT])\}/g, (token: string, symbol: string) => {
      const index = pipIndex++;
      if (symbol !== 'T') return token;
      tapIndices.push(index);
      return `{C}${padding}`;
    });
    const rendered = render(raw);
    // Reserve the larger tap's height as well as width before shrink-to-fit.
    rendered.text.setPadding(0, extraSize / 2, 0, extraSize / 2).setLineSpacing(2 + extraSize);
    for (const index of tapIndices) rendered.pips[index].setTexture('pip-T');
    const reflowMana = rendered.reflow;
    rendered.reflow = (): void => {
      reflowMana();
      for (const index of tapIndices) {
        const pip = rendered.pips[index];
        // Keep the placeholder's left edge while growing into its reserved
        // padding. Reflow resets the position, so repeated fits do not drift.
        pip.setX(pip.x + extraSize * rendered.text.scaleX / 2).setDisplaySize(
          DUTY_RULES_PIP_SIZE * Math.abs(rendered.text.scaleX),
          DUTY_RULES_PIP_SIZE * Math.abs(rendered.text.scaleY),
        );
      }
    };
    rendered.reflow();
    return rendered;
  }

  private clearFx(): void {
    this.manaRules?.destroy();
    this.manaRules = null;
    this.rulesTextObj = this.plainRulesTextObj;
    this.plainRulesTextObj.setVisible(true);
    this.holo?.destroy();
    this.holo = null;
    if (this.shineFx) {
      this.ring.preFX?.remove(this.shineFx);
      this.shineFx = null;
    }
    this.ringTween?.remove();
    this.ringTween = null;
    this.ring.resetPostPipeline();
    this.ring.clearTint();
    this.frameTint.setVisible(false).clearTint();
    this.namePlate.setVisible(false);
    this.typePlate.setVisible(false);
    this.textPlate.setVisible(false);
    for (const p of this.pips) p.destroy();
    this.pips = [];
  }

  destroy(fromScene?: boolean): void {
    this.clearFx();
    this.stopArtWait();
    this.zone = null; // Container.destroy destroys the child zone itself
    super.destroy(fromScene);
  }
}
