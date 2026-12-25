/**
 * Phaser-free geometry of the live Duel board (wireframe 1a "immersive fan",
 * 1280×720 design space). DuelScene reads every placement from here, so the
 * HUD's title-safe contract (docs/design-system.md, "Safe-area model") can be
 * checked by a rule test without importing a scene.
 *
 * Layout: a mirrored opponent play mat on top (portrait, life, icon piles,
 * mana and a full zone plate), two inset battlefield zone plates (each holding
 * its land row at the outer edge and its creature row at the inner edge,
 * Arena-style), a sparse left rail, and a bottom stage: commander portrait
 * (bottom-left), arced hand fan (center), smart-button cluster + piles
 * (right). The backdrop art shows through around the plates.
 *
 * The battlefield plates, rows and bands are gameplay geometry and are not
 * anchored to the title-safe frame. The HUD beside them (pile columns, life
 * badges) is anchored to the frame's edges, never typed as edge offsets.
 */

import { CARD_FACE_H, CARD_FACE_W } from '../config/cardFaceGeometry';
import { OPPONENT_RESERVE_PILE_LAYOUT } from './duelPresentation';
import type { Rect } from './layout';
import { packRow } from './rowPacking';
import { theme } from './theme';
import type { TypeRole } from './accessibility';

/** Off-ramp Duel HUD sizes preserve release geometry at 100%, following their role thereafter. */
export function duelHudType(base: number, role: TypeRole = 'label'): number {
  return Math.round(base * theme.type[role] / theme.typeBase[role]);
}

const SAFE = theme.design.titleSafe;

/** Life-total plate (DuelScene.addLifeBadgePlate): a square badge, centered. */
export const LIFE_BADGE_SIZE = 40;

/**
 * The legal-target ring around a life badge (DuelScene.drawLifeTargetRing):
 * a rounded rect `inset` px outside the badge, stroked `stroke` px wide on
 * that path. It is part of the targeting decision, so it counts toward the
 * frame as much as the badge does.
 */
export const LIFE_TARGET_RING = { inset: 3, stroke: 3 } as const;

/** Half the width (and height) a life badge reaches, its target ring included. */
export const LIFE_BADGE_REACH = LIFE_BADGE_SIZE / 2 + LIFE_TARGET_RING.inset + LIFE_TARGET_RING.stroke / 2;

/**
 * PileView at its default 32px icon, measured in container space: the icon
 * sits above a 40×16 count badge (4px apart), so the pair spans ±26px
 * vertically and the badge sets the width. Its input zone is 44 wide and 52
 * tall (the 44px floor on the width). Not covered: the castable-alert ring
 * and count chip (PileView.setAlert, your grave pile only), which reach 34px
 * right of the pile's centre, 14px past the frame on your column.
 */
export const PILE_VISUAL = { halfWidth: 20, top: -26, bottom: 26, hitHalfWidth: 22 } as const;

/** Every pile column steps at the same pitch: 18px of air between neighbours. */
const PILE_PITCH = 70;

/**
 * Anchors for the two pile columns. Each sits with its visible edge on the
 * frame line (the convention the currency badge uses), and the foe's column
 * starts with its top on the frame's top edge.
 */
const OPP_PILES_X = SAFE.left + PILE_VISUAL.halfWidth;
const OPP_PILES_TOP_Y = SAFE.top - PILE_VISUAL.top;
const MY_PILES_X = SAFE.right - PILE_VISUAL.halfWidth;

/** The two commander frames (DUEL_LAYOUT.portrait / oppPortrait). */
const MY_PORTRAIT = { x: 14, y: 540, w: 200, h: 180 } as const;
const OPP_PORTRAIT = { x: 1056, y: 8, w: 200, h: 180 } as const;

/** The name plate along a desktop portrait's lower edge (CommanderPortrait), at its one-line height. */
export const PORTRAIT_NAME_PLATE_H = 22;

/**
 * How far a life badge's centre sits in from its portrait's board-facing
 * corner (the upper-right of yours, the lower-left of the foe's), the same on
 * both axes and both portraits: the badge and its target ring stay just inside
 * the frame's edge. The foe's badge measures from the top of the name plate,
 * so the name stays readable (owner report 2026-12-03: the badges sat on the
 * faces).
 */
const LIFE_CORNER_INSET = Math.ceil(LIFE_BADGE_REACH) + 2;

/**
 * The foe's life badge centre for a name plate this tall. A long name wraps
 * to two lines and the plate grows upward, so the badge rides up with it.
 */
export function foeLifeBadgeCenter(namePlateH: number = PORTRAIT_NAME_PLATE_H): { x: number; y: number } {
  return {
    x: OPP_PORTRAIT.x + LIFE_CORNER_INSET,
    y: OPP_PORTRAIT.y + OPP_PORTRAIT.h - Math.max(PORTRAIT_NAME_PLATE_H, namePlateH) - LIFE_CORNER_INSET,
  };
}

export const DUEL_LAYOUT = {
  /** Opponent's mirrored zone, narrowed for the top-right commander frame. */
  oppZone: { x0: 108, x1: 1046, y0: 16, y1: 292 },
  /** Foe mana strip takes the old land-stack anchor and steps leftward. */
  oppManaStrip: { cy: 56, x0: 1006, step: 44, pipSize: 18 },
  /** Non-creature permanent band shares the old top land lane, opposite mana. */
  oppPermanentBand: { cy: 63, x0: 120, usable: 380 },
  /** The opponent row stays at its audited y but centers in its narrower plate. */
  oppCreatures: { cy: 200, x: 577, usable: 860 },
  /** Between the zone plates: skip toast + stack readout float here. */
  gap: { cy: 298, stackX: 400, stackY: 283 },
  /** Player zone now matches the opponent plate's right edge for the sidebar. */
  myZone: { x0: 108, x1: 1046, y0: 312, y1: 532 },
  /**
   * Sits 8px above the opponent row's mirror (cy 404) so a full-size tile and
   * its state ring end above your mana counters (2026-10-11, owner report).
   */
  myCreatures: { cy: 396, x: 577, usable: 860 },
  /** Your mana strip takes the old land-stack anchor and steps rightward. */
  myManaStrip: { cy: 500, x0: 210, step: 54, pipSize: 22 },
  /** Reserve piles sit immediately outside their mirrored mana strips. */
  reservePiles: {
    human: { x: 170, y: 500, cardScale: 0.12 },
    opponent: OPPONENT_RESERVE_PILE_LAYOUT,
  },
  /** Non-creature permanent band shares the lower lane, opposite mana. */
  myPermanentBand: { cy: 500, x1: 1006, usable: 380 },
  // restY is computed in syncHand to anchor the fan's bottom near y=714 for
  // the active scale; the hover lift is computed per card so the raised
  // zone's bottom edge matches the resting zone's (no orphaned-pointer
  // flicker band — adversarial review 2026-07-04).
  /**
   * Commander portrait frame (top-left anchored, rises from screen bottom).
   * Outside the title-safe frame by design as full-bleed stage art; its
   * placement awaits the owner's ruling (1.8.1 G20).
   */
  portrait: MY_PORTRAIT,
  /** Your targetable life badge: pinned inside the portrait's board-facing upper-right corner. */
  myLife: { x: MY_PORTRAIT.x + MY_PORTRAIT.w - LIFE_CORNER_INSET, y: MY_PORTRAIT.y + LIFE_CORNER_INSET },
  /** Mirrored commander frame (descends from the top edge); same pending ruling as `portrait`. */
  oppPortrait: OPP_PORTRAIT,
  /** Foe targetable life badge: pinned inside the portrait's board-facing lower-left corner, on top of a one-line name plate (the scene re-seats it for a taller one). */
  oppLife: foeLifeBadgeCenter(),
  /** Command-zone cards sit in the portrait's board-facing gap, with attached controls. */
  darlingZone: {
    human: {
      x: 114, y: 476, labelX: 114, labelY: 420, taxX: 152, taxY: 422, taxOriginX: 0.5,
      castX: 114, castY: 528, payDownX: 200, payDownY: 452,
    },
    opponent: {
      // The tax chip hangs off the label's LEFT edge (right-anchored), 6px
      // clear of "Opponent's Darling": the label's right side runs into the frame.
      x: 1156, y: 242, labelX: 1156, labelY: 194, taxX: 1098, taxY: 194, taxOriginX: 1,
      castX: 1156, castY: 0, payDownX: 0, payDownY: 0,
    },
  },
  /**
   * Turn chip atop the phase track — all turn info lives in one column. It
   * sits 4px below the foe's Darling card (bottom ~282); at 292 it overlapped
   * it (2026-10-08 UI review), so the track moved down with it.
   */
  turnPill: { x: 1113, y: 300 },
  /** Display-only phase track in the right sidebar above End turn; last row clears the smart button (top 490). */
  phaseTrack: { x: 1113, firstRowY: 334, rowStep: 34 },
  /** Right-side control cluster: smart button · ⏭ End turn chip (top→bottom). */
  cluster: { x: 1108, passY: 536, endTurnY: 639, passR: 46 },
  /** Opponent hand/grave/deck icon stack in the left pile column. */
  oppPiles: {
    x: OPP_PILES_X,
    handY: OPP_PILES_TOP_Y,
    graveY: OPP_PILES_TOP_Y + PILE_PITCH,
    deckY: OPP_PILES_TOP_Y + PILE_PITCH * 2,
    severedY: OPP_PILES_TOP_Y + PILE_PITCH * 3,
  },
  /** Your deck/grave icon stack, with a hidden severed slot reserved above deck. */
  piles: { x: MY_PILES_X, severedY: 482, deckY: 552, graveY: 622 },
  /**
   * Undo, the left rail's only control. Outside the frame: the rail is 44px
   * wide inside it (x 64-108) and the button is about 80. Pending the owner's
   * ruling (1.8.1 G20).
   */
  undo: { x: 52, y: 410 },
  /**
   * ⚙ Menu, the inboard corner spot. Its label straddles the frame's bottom
   * and right lines (about x 1182-1230, y 680-696); pending the same ruling.
   */
  menu: { x: 1206, y: 688 },
} as const;

/**
 * A side's Pearl tray (2.1): five sockets, one for each kind, at the outer end
 * of its row of other permanents. It shows only while that side holds a Pearl,
 * and the row moves inward beside it. Your sockets sit a little below the
 * row's centre line, clear of a full-size creature tile above them.
 */
export const PEARL_TRAY = { d: 40, pitch: 44, gap: 16, myDrop: 6, minBand: 180 } as const;

/** The five socket centres of a desktop tray, left to right in `PEARL_KINDS` order. */
export function pearlTraySpots(side: 'opp' | 'mine'): { x: number; y: number }[] {
  const { d, pitch, myDrop } = PEARL_TRAY;
  const first = side === 'opp'
    ? DUEL_LAYOUT.oppPermanentBand.x0 + d / 2
    : DUEL_LAYOUT.myPermanentBand.x1 - d / 2 - 4 * pitch;
  const y = side === 'opp' ? DUEL_LAYOUT.oppPermanentBand.cy : DUEL_LAYOUT.myPermanentBand.cy + myDrop;
  return Array.from({ length: 5 }, (_, i) => ({ x: first + i * pitch, y }));
}

/**
 * The row of other permanents beside a tray: where it starts from (its left
 * edge for the foe, its right edge for you) and how wide it may grow before it
 * reaches that side's mana counters, `manaSlots` of them `manaPitch` apart.
 */
export function bandBesideTray(side: 'opp' | 'mine', manaSlots: number, manaPitch: number): { edge: number; usable: number } {
  const { d, pitch, gap, minBand } = PEARL_TRAY;
  const trayW = 4 * pitch + d + gap;
  const slots = Math.max(1, manaSlots);
  const opp = side === 'opp';
  const mana = opp ? DUEL_LAYOUT.oppManaStrip : DUEL_LAYOUT.myManaStrip;
  const edge = opp ? DUEL_LAYOUT.oppPermanentBand.x0 + trayW : DUEL_LAYOUT.myPermanentBand.x1 - trayW;
  const room = opp
    ? mana.x0 - (slots - 1) * manaPitch - mana.pipSize / 2 - gap - edge
    : edge - (mana.x0 + slots * manaPitch) - gap;
  const full = opp ? DUEL_LAYOUT.oppPermanentBand.usable : DUEL_LAYOUT.myPermanentBand.usable;
  return { edge, usable: Math.max(minBand, Math.min(full, room)) };
}

/** Your Warchest pile's drawn extent around its anchor (36px icon over its count badge). */
export const MY_RESERVE_PILE_VISUAL = { halfWidth: 20, top: -28, bottom: 28 } as const;

/**
 * While you control an artifact, enchantment or Quest, your creatures draw a
 * little smaller and higher, so that row stays in the clear below them.
 */
export const MY_CREATURES_OVER_BAND = { cy: 379, scale: 0.8 } as const;

/**
 * The furthest left your creature row may reach: one space(4) right of your
 * Warchest pile, room for a tapped tile's extra width and its state ring.
 */
export const MY_CREATURE_ROW_MIN_LEFT =
  DUEL_LAYOUT.reservePiles.human.x + MY_RESERVE_PILE_VISUAL.halfWidth + theme.space(4);

/**
 * The band your creature row packs into. It stays centred over the foe's row
 * until a long row would spread onto your Warchest pile in the lower-left
 * corner; then its left edge stops at MY_CREATURE_ROW_MIN_LEFT and the row
 * packs into what is left (the cards may still overlap your artifacts).
 */
export function myCreatureBand(
  count: number,
  tileWidth: number,
  maxSpacing: number,
  gutter: number,
): { x: number; usable: number } {
  const full = DUEL_LAYOUT.myCreatures;
  const packed = packRow(count, full.usable, tileWidth, maxSpacing, gutter);
  const left = full.x + (packed.offsets[0] ?? 0) - (tileWidth * packed.scale) / 2;
  if (left >= MY_CREATURE_ROW_MIN_LEFT) return { x: full.x, usable: full.usable };
  const right = full.x + full.usable / 2;
  return { x: (MY_CREATURE_ROW_MIN_LEFT + right) / 2, usable: right - MY_CREATURE_ROW_MIN_LEFT };
}

/**
 * Pip-to-pip pitch for a mana strip: the tuned `step`, widened when the
 * widest `n/m` count (it starts at `pipSize * 0.64` from its pip's centre)
 * would otherwise reach the next pip. Keeps one space(2) of air before it.
 */
export function manaStripPitch(step: number, pipSize: number, widestCount: number): number {
  return Math.max(step, Math.ceil(pipSize * 0.64 + widestCount + theme.space(2) + pipSize / 2));
}

/**
 * The sidebar's confirm buttons hold one width at every text size: a longer
 * label wraps to two lines instead of widening into the hand or the piles.
 */
export const CLUSTER_BUTTON = { minWidth: 150, maxTextWidth: 150 - 2 * theme.space(3) } as const;

/**
 * Centre x for a right-sidebar control (Confirm targets, End turn): the
 * cluster's column, pulled left only as far as needed to keep its right edge
 * one space(2) clear of your pile column's tap targets.
 */
export function clusterControlX(visualWidth: number): number {
  const limit = MY_PILES_X - PILE_VISUAL.hitHalfWidth - theme.space(2);
  return Math.min(DUEL_LAYOUT.cluster.x, limit - visualWidth / 2);
}

/** A pile's visible icon-and-badge rectangle at its container position. */
export function pileBounds(x: number, y: number): Rect {
  return {
    x: x - PILE_VISUAL.halfWidth,
    y: y + PILE_VISUAL.top,
    width: PILE_VISUAL.halfWidth * 2,
    height: PILE_VISUAL.bottom - PILE_VISUAL.top,
  };
}

/** A pile's own input zone (before any scene-level inflation). */
export function pileHitBounds(x: number, y: number): Rect {
  return {
    x: x - PILE_VISUAL.hitHalfWidth,
    y: y + PILE_VISUAL.top,
    width: PILE_VISUAL.hitHalfWidth * 2,
    height: PILE_VISUAL.bottom - PILE_VISUAL.top,
  };
}

/** A life badge with its legal-target ring, the widest it ever draws. */
export function lifeBadgeBounds(center: { x: number; y: number }): Rect {
  return {
    x: center.x - LIFE_BADGE_REACH,
    y: center.y - LIFE_BADGE_REACH,
    width: LIFE_BADGE_REACH * 2,
    height: LIFE_BADGE_REACH * 2,
  };
}

/** The circular smart button's hit rectangle (Phaser's default Arc hit area). */
export function passButtonBounds(): Rect {
  const c = DUEL_LAYOUT.cluster;
  return { x: c.x - c.passR, y: c.passY - c.passR, width: c.passR * 2, height: c.passR * 2 };
}

/**
 * The severed piles carry a 90×90 touch target, wider than the pile. It is
 * pushed toward the screen edge by this much, so its inner edge matches the
 * pile's own input zone and the extra reach spreads into the outer band
 * instead of over the smart button (yours) or the battlefield plate (the
 * foe's).
 */
export const SEVERED_PILE_HIT = { size: 90, outwardBias: 90 / 2 - PILE_VISUAL.hitHalfWidth } as const;

/**
 * World rectangle of a severed pile's widened target: what
 * `inflateHitArea(zone, size, size, { biasX: outward * outwardBias })` makes
 * of the pile's own input zone. `outward` is -1 for the foe's (left) column
 * and 1 for yours (right).
 */
export function severedPileHitBounds(x: number, y: number, outward: -1 | 1): Rect {
  const half = SEVERED_PILE_HIT.size / 2;
  const cx = x + outward * SEVERED_PILE_HIT.outwardBias;
  const cy = y + (PILE_VISUAL.top + PILE_VISUAL.bottom) / 2;
  return { x: cx - half, y: cy - half, width: SEVERED_PILE_HIT.size, height: SEVERED_PILE_HIT.size };
}

/**
 * Where a picker's cards stand: whole, never overlapping, in however many rows
 * give the largest card (`maxScale` at most). `below` keeps room under each
 * card for its label.
 */
export function pickerGrid(
  count: number,
  area: Rect,
  opts: { maxScale?: number; gap?: number; below?: number } = {},
): { scale: number; spots: { x: number; y: number }[] } {
  const { maxScale = 0.62, gap = 12, below = 0 } = opts;
  let best = { scale: 0, perRow: 1 };
  for (let rows = 1; rows <= Math.max(1, count); rows++) {
    const perRow = Math.ceil(count / rows);
    const scale = Math.min(
      maxScale,
      ((area.width + gap) / perRow - gap) / CARD_FACE_W,
      ((area.height + gap) / rows - gap - below) / CARD_FACE_H,
    );
    if (scale > best.scale) best = { scale, perRow };
  }
  const { scale, perRow } = best;
  const rows = Math.ceil(count / perRow);
  const pitchX = CARD_FACE_W * scale + gap;
  const pitchY = CARD_FACE_H * scale + below + gap;
  const firstY = area.y + (area.height - rows * pitchY + gap + CARD_FACE_H * scale) / 2;
  const spots = Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / perRow);
    const inRow = Math.min(perRow, count - row * perRow);
    return {
      x: area.x + area.width / 2 + ((i % perRow) - (inRow - 1) / 2) * pitchX,
      y: firstY + row * pitchY,
    };
  });
  return { scale, spots };
}
