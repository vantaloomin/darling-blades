/** Account-level presentation choices. This module stays Phaser-free so save
 * migration, reward plumbing, and picker policy can share one catalog. */
import { FEATURES } from '../config/features';
import { ECONOMY } from '../config/rules';
import { BRASS_COURT_SET, BROKEN_SKY_SET, PEARLS_AND_PLUNDER_SET, isLiveSet } from '../data/liveness';
import type { HoloFinish } from './variants';

export type CosmeticUnlock = 'default' | { readonly achievementId: string };

export interface CardBackDefinition {
  readonly id: string;
  readonly name: string;
  readonly blurb: string;
  readonly unlock: CosmeticUnlock;
  /** The set it ships with. Pickers hide it until that set is live. */
  readonly set?: string;
  /** Pickers also hide it until this holds, for a reward whose mode is not live. */
  readonly live?: () => boolean;
}

export interface PlaymatColors {
  readonly backdrop: {
    readonly tint: number;
    readonly alpha: number;
    readonly fallbackTop: number;
    readonly fallbackBottom: number;
  };
  readonly stageLight: number;
  readonly stageLightAlpha: number;
  readonly opponentZone: { readonly fill: number; readonly alpha: number };
  readonly playerZone: { readonly fill: number; readonly alpha: number };
  readonly zoneStroke: number;
  readonly zoneStrokeAlpha: number;
}

export interface PlaymatDefinition {
  readonly id: string;
  readonly name: string;
  readonly blurb: string;
  readonly unlock: CosmeticUnlock;
  /** The set it ships with. Pickers hide it until that set is live. */
  readonly set?: string;
  /** Pickers also hide it until this holds, for a reward whose mode is not live. */
  readonly live?: () => boolean;
  /** A Story background (`bg-*`) drawn on the table, with the colors laid thinly over it. */
  readonly picture?: string;
  readonly colors: PlaymatColors;
}

export const DEFAULT_CARD_BACK_ID = 'back-violet-standard';
export const DEFAULT_PLAYMAT_ID = 'playmat-violet-stage';

export const CARD_BACKS = [
  {
    id: DEFAULT_CARD_BACK_ID,
    name: 'Violet Standard',
    blurb: 'The house back. Gold trim, violet gloom, no fuss.',
    unlock: 'default',
  },
  {
    id: 'back-ragnarok-storm-gold',
    name: 'Storm Gold',
    blurb: 'Thunder has a filing system. It is mostly gold.',
    unlock: 'default',
  },
  {
    id: 'back-silver-veil-moonlit',
    name: 'Moonlit Veil',
    blurb: 'Silver light, a patient crescent, and one secret kept behind glass.',
    unlock: 'default',
  },
  {
    id: 'back-dark-tales-storybook',
    name: 'Cursed Storybook',
    blurb: 'The cover is shut. The story is still making plans.',
    unlock: 'default',
  },
  {
    id: 'back-yokai-neon',
    name: 'Neon Yokai',
    blurb: 'Bright signs, bad omens, excellent timing.',
    unlock: 'default',
  },
  {
    id: 'back-starborne-seed',
    name: 'Seed of Light',
    blurb: 'Plant one light and count again tomorrow.',
    unlock: 'default',
  },
  {
    id: 'back-pearls-and-plunder-cutlasses',
    name: 'Crossed Cutlasses',
    blurb: 'Two gold blades and one good pearl on sea blue.',
    unlock: 'default',
    set: PEARLS_AND_PLUNDER_SET,
  },
  {
    id: 'back-brass-court-clock',
    name: 'Brass Clock',
    blurb: 'A brass gear with a clock face in it.',
    unlock: 'default',
    set: BRASS_COURT_SET,
  },
  {
    id: 'back-broken-sky-crane',
    name: 'Silver Crane',
    blurb: 'A silver crane in front of a crack in the sky.',
    unlock: 'default',
    set: BROKEN_SKY_SET,
  },
  {
    id: 'back-grail-oath-chalice',
    name: 'Silver Grail',
    blurb: 'A silver cup on deep blue, framed in knotwork.',
    unlock: 'default',
  },
  {
    id: 'back-sands-of-the-duat-sun',
    name: 'Desert Sun',
    blurb: 'A gold sun set in dark blue stone.',
    unlock: 'default',
  },
  {
    id: 'back-drowned-deep-lantern',
    name: 'Drowned Lantern',
    blurb: 'A green lantern, still lit on the sea floor.',
    unlock: 'default',
  },
  {
    id: 'back-story-guanyu',
    name: 'Guan Yu',
    blurb: 'Guan Yu by the Yellow River.',
    unlock: { achievementId: 'story-act-2-guan-yu' },
    live: () => FEATURES.storyAct2Live,
  },
  {
    id: 'back-story-persephone',
    name: 'Persephone',
    blurb: 'Persephone at the gate of the underworld.',
    unlock: { achievementId: 'story-act-2-persephone' },
    live: () => FEATURES.storyAct2Live,
  },
  {
    id: 'back-story-yutu',
    name: 'Yutu',
    blurb: 'Yutu on the terrace of the Moon Palace.',
    unlock: { achievementId: 'story-act-2-yutu' },
    live: () => FEATURES.storyAct2Live,
  },
  {
    id: 'back-story-simayi',
    name: 'Sima Yi',
    blurb: 'Sima Yi in the crater, in front of the Mandate.',
    unlock: { achievementId: 'story-act-1-all' },
  },
  {
    id: 'back-story-aoguang',
    name: 'Ao Guang',
    blurb: 'Ao Guang in her palace under the sea.',
    unlock: { achievementId: 'story-act-2-all' },
    live: () => FEATURES.storyAct2Live,
  },
  {
    id: 'back-reward-gauntlet',
    name: 'Gauntlet Gate',
    blurb: 'An iron gate under a gold crown.',
    unlock: { achievementId: 'gauntlet-clear' },
  },
  {
    id: 'back-reward-hundred-darlings',
    name: 'Hundred Darlings',
    blurb: 'A rose-gold crown in a ring of small gems.',
    unlock: { achievementId: 'darlings-100' },
  },
  {
    id: 'back-reward-every-card',
    name: 'Five-Color Seal',
    blurb: 'All five colors set in one gold seal.',
    unlock: { achievementId: 'collection-100' },
  },
] as const satisfies readonly CardBackDefinition[];

export const PLAYMATS = [
  {
    id: DEFAULT_PLAYMAT_ID,
    name: 'Violet Stage',
    blurb: 'The familiar table, dressed for another duel.',
    unlock: 'default',
    colors: {
      backdrop: { tint: 0x0a0812, alpha: 0.45, fallbackTop: 0x131022, fallbackBottom: 0x0a0812 },
      stageLight: 0xffd88a,
      stageLightAlpha: 0.05,
      opponentZone: { fill: 0x1a1530, alpha: 0.45 },
      playerZone: { fill: 0x1c1734, alpha: 0.5 },
      zoneStroke: 0x4a3f6e,
      zoneStrokeAlpha: 0.7,
    },
  },
  {
    id: 'playmat-ragnarok-storm-gold',
    name: 'Storm Gold',
    blurb: 'A warm eye in the weather. The lightning can wait its turn.',
    unlock: 'default',
    colors: {
      backdrop: { tint: 0x21150b, alpha: 0.5, fallbackTop: 0x2a1a0c, fallbackBottom: 0x100b08 },
      stageLight: 0xffc45a,
      stageLightAlpha: 0.08,
      opponentZone: { fill: 0x33200f, alpha: 0.48 },
      playerZone: { fill: 0x3b2410, alpha: 0.53 },
      zoneStroke: 0x8d672c,
      zoneStrokeAlpha: 0.78,
    },
  },
  {
    id: 'playmat-silver-veil-moonlit',
    name: 'Silver Veil',
    blurb: 'Moonlight on the board. Every shadow has a second opinion.',
    unlock: 'default',
    colors: {
      backdrop: { tint: 0x081321, alpha: 0.5, fallbackTop: 0x101f35, fallbackBottom: 0x070d18 },
      stageLight: 0xb8d8ff,
      stageLightAlpha: 0.08,
      opponentZone: { fill: 0x13253a, alpha: 0.48 },
      playerZone: { fill: 0x172d46, alpha: 0.53 },
      zoneStroke: 0x55789b,
      zoneStrokeAlpha: 0.76,
    },
  },
  {
    id: 'playmat-dark-tales-storybook',
    name: 'Storybook Table',
    blurb: 'A quiet page with a nasty little ending in reserve.',
    unlock: 'default',
    colors: {
      backdrop: { tint: 0x1b0e1d, alpha: 0.5, fallbackTop: 0x2b1527, fallbackBottom: 0x100a13 },
      stageLight: 0xe3a0c1,
      stageLightAlpha: 0.07,
      opponentZone: { fill: 0x32182d, alpha: 0.47 },
      playerZone: { fill: 0x3a1c33, alpha: 0.52 },
      zoneStroke: 0x895375,
      zoneStrokeAlpha: 0.76,
    },
  },
  {
    id: 'playmat-yokai-neon',
    name: 'Neon Crossroads',
    blurb: 'The signs are bright. The omens are keeping score.',
    unlock: 'default',
    colors: {
      backdrop: { tint: 0x07191a, alpha: 0.5, fallbackTop: 0x082c2d, fallbackBottom: 0x080d18 },
      stageLight: 0x55e8d5,
      stageLightAlpha: 0.07,
      opponentZone: { fill: 0x0b3030, alpha: 0.48 },
      playerZone: { fill: 0x0e3938, alpha: 0.53 },
      zoneStroke: 0x2d9c9b,
      zoneStrokeAlpha: 0.78,
    },
  },
  {
    id: 'playmat-pearls-and-plunder-shallows',
    name: 'Sunny Shallows',
    blurb: 'Clear blue water, warm light, and room to anchor.',
    unlock: 'default',
    set: PEARLS_AND_PLUNDER_SET,
    colors: {
      backdrop: { tint: 0x0b2c42, alpha: 0.5, fallbackTop: 0x1a5f80, fallbackBottom: 0x0b2236 },
      stageLight: 0xffe3a0,
      stageLightAlpha: 0.09,
      opponentZone: { fill: 0x123f57, alpha: 0.48 },
      playerZone: { fill: 0x164a64, alpha: 0.53 },
      zoneStroke: 0x4fa9c9,
      zoneStrokeAlpha: 0.78,
    },
  },
  {
    id: 'playmat-brass-court-workshop',
    name: 'Workshop Floor',
    blurb: 'Dark brown with warm lamplight.',
    unlock: 'default',
    set: BRASS_COURT_SET,
    colors: {
      backdrop: { tint: 0x24170f, alpha: 0.52, fallbackTop: 0x4a3322, fallbackBottom: 0x17100b },
      stageLight: 0xffc873,
      stageLightAlpha: 0.08,
      opponentZone: { fill: 0x33251a, alpha: 0.5 },
      playerZone: { fill: 0x3f2d1e, alpha: 0.55 },
      zoneStroke: 0xb58a4a,
      zoneStrokeAlpha: 0.78,
    },
  },
  {
    id: 'playmat-broken-sky-luoyang',
    name: 'Night over Luoyang',
    blurb: 'Dark teal with gold edges.',
    unlock: 'default',
    set: BROKEN_SKY_SET,
    colors: {
      backdrop: { tint: 0x0c2026, alpha: 0.52, fallbackTop: 0x1f4048, fallbackBottom: 0x0a181d },
      stageLight: 0xffdf9a,
      stageLightAlpha: 0.07,
      opponentZone: { fill: 0x16323a, alpha: 0.5 },
      playerZone: { fill: 0x1b3c45, alpha: 0.55 },
      zoneStroke: 0xcfa658,
      zoneStrokeAlpha: 0.78,
    },
  },
  {
    id: 'playmat-grail-oath-table',
    name: 'Round Table',
    blurb: 'Dark oak and candlelight.',
    unlock: 'default',
    colors: {
      backdrop: { tint: 0x1c1209, alpha: 0.5, fallbackTop: 0x2e1e10, fallbackBottom: 0x120b06 },
      stageLight: 0xffcf8a,
      stageLightAlpha: 0.08,
      opponentZone: { fill: 0x35241a, alpha: 0.48 },
      playerZone: { fill: 0x3d2a1e, alpha: 0.53 },
      zoneStroke: 0x9a7650,
      zoneStrokeAlpha: 0.78,
    },
  },
  {
    id: 'playmat-sands-of-the-duat-dusk',
    name: 'Desert Dusk',
    blurb: 'Warm sand under a deep blue evening.',
    unlock: 'default',
    colors: {
      backdrop: { tint: 0x141a3a, alpha: 0.5, fallbackTop: 0x26306a, fallbackBottom: 0x2a1c12 },
      stageLight: 0xffb765,
      stageLightAlpha: 0.09,
      opponentZone: { fill: 0x1f2850, alpha: 0.48 },
      playerZone: { fill: 0x4a3420, alpha: 0.53 },
      zoneStroke: 0xc79a55,
      zoneStrokeAlpha: 0.78,
    },
  },
  {
    id: 'playmat-drowned-deep-floor',
    name: 'Sea Floor',
    blurb: 'Dark green water and one lamp.',
    unlock: 'default',
    colors: {
      backdrop: { tint: 0x04140f, alpha: 0.5, fallbackTop: 0x08281f, fallbackBottom: 0x030c0b },
      stageLight: 0x8cf0a8,
      stageLightAlpha: 0.07,
      opponentZone: { fill: 0x0b2a22, alpha: 0.48 },
      playerZone: { fill: 0x0e332a, alpha: 0.53 },
      zoneStroke: 0x3f8a6c,
      zoneStrokeAlpha: 0.78,
    },
  },
  {
    id: 'playmat-story-guan-yu',
    name: 'Yellow River',
    blurb: 'The river on the night the Mandate fell.',
    unlock: { achievementId: 'story-act-1-guan-yu' },
    picture: 'bg-yellow-river-night',
    colors: {
      backdrop: { tint: 0x070a18, alpha: 0.42, fallbackTop: 0x1a2140, fallbackBottom: 0x3a2a10 },
      stageLight: 0xffcf6b,
      stageLightAlpha: 0.04,
      opponentZone: { fill: 0x141a33, alpha: 0.36 },
      playerZone: { fill: 0x2a2210, alpha: 0.4 },
      zoneStroke: 0xc9973f,
      zoneStrokeAlpha: 0.78,
    },
  },
  {
    id: 'playmat-story-persephone',
    name: 'Underworld Gate',
    blurb: 'Gold light through the crack in the gate.',
    unlock: { achievementId: 'story-act-1-persephone' },
    picture: 'bg-underworld-gate',
    colors: {
      backdrop: { tint: 0x0c0714, alpha: 0.42, fallbackTop: 0x2a2036, fallbackBottom: 0x0c0812 },
      stageLight: 0xe8d6ff,
      stageLightAlpha: 0.04,
      opponentZone: { fill: 0x1f1729, alpha: 0.36 },
      playerZone: { fill: 0x261a33, alpha: 0.4 },
      zoneStroke: 0xa58ac9,
      zoneStrokeAlpha: 0.78,
    },
  },
  {
    id: 'playmat-story-yutu',
    name: 'Moon Palace',
    blurb: 'The palace terrace, with the Earth in the sky.',
    unlock: { achievementId: 'story-act-1-yutu' },
    picture: 'bg-moon-palace',
    colors: {
      backdrop: { tint: 0x0a1230, alpha: 0.62, fallbackTop: 0x1b2a5c, fallbackBottom: 0x0c1433 },
      stageLight: 0xdfe8ff,
      stageLightAlpha: 0.04,
      opponentZone: { fill: 0x16224c, alpha: 0.36 },
      playerZone: { fill: 0x1b2a5c, alpha: 0.4 },
      zoneStroke: 0xb4c6f2,
      zoneStrokeAlpha: 0.78,
    },
  },
  {
    id: 'playmat-reward-story-act-1',
    name: 'Fallen Mandate',
    blurb: 'The Mandate over misty hills at sunrise.',
    unlock: { achievementId: 'story-act-1-all' },
    picture: 'bg-mandate-sky',
    colors: {
      backdrop: { tint: 0x1c1206, alpha: 0.64, fallbackTop: 0x4a3414, fallbackBottom: 0x161a10 },
      stageLight: 0xffcf6b,
      stageLightAlpha: 0.04,
      opponentZone: { fill: 0x33240f, alpha: 0.36 },
      playerZone: { fill: 0x2a2612, alpha: 0.4 },
      zoneStroke: 0xe0b45a,
      zoneStrokeAlpha: 0.78,
    },
  },
  {
    id: 'playmat-story-guan-yu-sea',
    name: 'Cracked Sky',
    blurb: 'Her ship under the crack in the sky.',
    unlock: { achievementId: 'story-act-2-guan-yu' },
    live: () => FEATURES.storyAct2Live,
    picture: 'bg-sky-crack-sea',
    colors: {
      backdrop: { tint: 0x081428, alpha: 0.66, fallbackTop: 0x2a4a7a, fallbackBottom: 0x0a1c34 },
      stageLight: 0xffd98a,
      stageLightAlpha: 0.04,
      opponentZone: { fill: 0x142a4c, alpha: 0.36 },
      playerZone: { fill: 0x10264a, alpha: 0.4 },
      zoneStroke: 0xd8b25a,
      zoneStrokeAlpha: 0.78,
    },
  },
  {
    id: 'playmat-story-persephone-sea',
    name: 'Sea Road',
    blurb: 'The road under the sea, mended.',
    unlock: { achievementId: 'story-act-2-persephone' },
    live: () => FEATURES.storyAct2Live,
    picture: 'bg-sea-road',
    colors: {
      backdrop: { tint: 0x0a0a26, alpha: 0.58, fallbackTop: 0x2c2c6a, fallbackBottom: 0x121230 },
      stageLight: 0xcfd8ff,
      stageLightAlpha: 0.04,
      opponentZone: { fill: 0x1c1c4a, alpha: 0.36 },
      playerZone: { fill: 0x20204f, alpha: 0.4 },
      zoneStroke: 0x9a9ee6,
      zoneStrokeAlpha: 0.78,
    },
  },
  {
    id: 'playmat-story-yutu-sea',
    name: 'Above the Clouds',
    blurb: 'The Mandate in the sky, right next to her house.',
    unlock: { achievementId: 'story-act-2-yutu' },
    live: () => FEATURES.storyAct2Live,
    picture: 'bg-clouds-crack',
    colors: {
      backdrop: { tint: 0x0c0e30, alpha: 0.66, fallbackTop: 0x2a3478, fallbackBottom: 0x161a44 },
      stageLight: 0xffe6b0,
      stageLightAlpha: 0.04,
      opponentZone: { fill: 0x1c2458, alpha: 0.36 },
      playerZone: { fill: 0x232a60, alpha: 0.4 },
      zoneStroke: 0xc2b6f0,
      zoneStrokeAlpha: 0.78,
    },
  },
  {
    id: 'playmat-reward-story-act-2',
    name: 'Open Voyage',
    blurb: 'Red sails on the Eastern Sea at sunset.',
    unlock: { achievementId: 'story-act-2-all' },
    live: () => FEATURES.storyAct2Live,
    picture: 'bg-red-flag-horizon',
    colors: {
      backdrop: { tint: 0x1a0c22, alpha: 0.64, fallbackTop: 0x5a3040, fallbackBottom: 0x14183c },
      stageLight: 0xffc98a,
      stageLightAlpha: 0.04,
      opponentZone: { fill: 0x3a1e34, alpha: 0.36 },
      playerZone: { fill: 0x1c1c44, alpha: 0.4 },
      zoneStroke: 0xf0a05a,
      zoneStrokeAlpha: 0.78,
    },
  },
  {
    id: 'playmat-reward-master',
    name: 'Master\'s Table',
    blurb: 'Black stone edged in white gold.',
    unlock: { achievementId: 'master-win' },
    colors: {
      backdrop: { tint: 0x050506, alpha: 0.5, fallbackTop: 0x16161a, fallbackBottom: 0x040405 },
      stageLight: 0xffffff,
      stageLightAlpha: 0.06,
      opponentZone: { fill: 0x17171b, alpha: 0.48 },
      playerZone: { fill: 0x1d1d22, alpha: 0.53 },
      zoneStroke: 0xe6dcc0,
      zoneStrokeAlpha: 0.78,
    },
  },
  {
    id: 'playmat-reward-darlings',
    name: 'Rose Court',
    blurb: 'Deep rose and warm light.',
    unlock: { achievementId: 'darlings-25' },
    colors: {
      backdrop: { tint: 0x2a0a1c, alpha: 0.5, fallbackTop: 0x4c1434, fallbackBottom: 0x170610 },
      stageLight: 0xffb6cf,
      stageLightAlpha: 0.09,
      opponentZone: { fill: 0x4a1a35, alpha: 0.48 },
      playerZone: { fill: 0x561f3e, alpha: 0.53 },
      zoneStroke: 0xd9789f,
      zoneStrokeAlpha: 0.78,
    },
  },
] as const satisfies readonly PlaymatDefinition[];

export const COSMETIC_CATALOG = [...CARD_BACKS, ...PLAYMATS] as const;

/** What a picker offers: the catalog less any set that is still switched off.
 * Everything else reads the full catalog, so a saved choice always resolves. */
export function liveCardBacks(): readonly CardBackDefinition[] {
  return (CARD_BACKS as readonly CardBackDefinition[]).filter(isOffered);
}

export function livePlaymats(): readonly PlaymatDefinition[] {
  return (PLAYMATS as readonly PlaymatDefinition[]).filter(isOffered);
}

function isOffered(entry: CardBackDefinition | PlaymatDefinition): boolean {
  return (!entry.set || isLiveSet(entry.set)) && (entry.live?.() ?? true);
}

export function cosmeticById(id: string): CardBackDefinition | PlaymatDefinition | undefined {
  return COSMETIC_CATALOG.find((entry) => entry.id === id);
}

export function isKnownCosmeticId(id: string): boolean {
  return cosmeticById(id) !== undefined;
}

export function isCosmeticOwned(id: string, owned: readonly string[]): boolean {
  const entry = cosmeticById(id);
  return entry?.unlock === 'default' || owned.includes(id);
}

/** A holographic finish on a card back: the same five that cards are pulled with. */
export type CardBackFinish = Exclude<HoloFinish, 'none'>;

/** Cheapest first, the order the pickers list them in. */
export const CARD_BACK_FINISHES = ['shiny', 'rainbow', 'pearlescent', 'fractal', 'void'] as const satisfies readonly CardBackFinish[];

export function isCardBackFinish(value: unknown): value is CardBackFinish {
  return CARD_BACK_FINISHES.some((finish) => finish === value);
}

/** How `CosmeticsSave.finishes` names a finish bought for one back. */
export function finishKey(backId: string, finish: CardBackFinish): string {
  return `${backId}|${finish}`;
}

/** Whether a stored finish key names a real back and finish. */
export function isKnownFinishKey(key: string): boolean {
  const [backId, finish, ...rest] = key.split('|');
  return rest.length === 0 && CARD_BACKS.some((entry) => entry.id === backId) && isCardBackFinish(finish);
}

export function isFinishOwned(backId: string, finish: CardBackFinish, finishes: readonly string[]): boolean {
  return finishes.includes(finishKey(backId, finish));
}

export type BuyFinishResult = { ok: true; gold: number } | { ok: false; reason: 'locked' | 'owned' | 'gold' };

/** Buy one finish for one back the player has. The save changes only when the whole price is there. */
export function buyCardBackFinish(
  save: { gold: number; cosmetics: { owned: string[]; finishes: string[] } },
  backId: string,
  finish: CardBackFinish,
): BuyFinishResult {
  if (!CARD_BACKS.some((entry) => entry.id === backId) || !isCosmeticOwned(backId, save.cosmetics.owned)) {
    return { ok: false, reason: 'locked' };
  }
  if (isFinishOwned(backId, finish, save.cosmetics.finishes)) return { ok: false, reason: 'owned' };
  const price = ECONOMY.cardBackFinishGold[finish];
  if (save.gold < price) return { ok: false, reason: 'gold' };
  save.gold -= price;
  save.cosmetics.finishes.push(finishKey(backId, finish));
  return { ok: true, gold: price };
}

/** Resolve the account choice to a texture key. Scenes still verify that the
 * returned key exists because Phaser textures are game-global and boot order
 * can differ in lightweight probes. */
export function cardBackTextureKey(id: string | null): string {
  const entry = id ? CARD_BACKS.find((candidate) => candidate.id === id) : undefined;
  if (!entry || entry.id === DEFAULT_CARD_BACK_ID) return 'cardback';
  return `cardback-${entry.id}`;
}

/**
 * Style is a property of the deck you built (v33). `null` is the CATALOG
 * default, not an inherited account value: every deck starts on Violet
 * Standard and the house playmat until it chooses otherwise (owner ruling
 * 2026-08-24). There is deliberately no account fallback here, so a deck's
 * look is answered entirely by the deck.
 */
export function resolveDeckCardBackId(
  deck: { readonly cardBack?: string | null } | null | undefined,
): string | null {
  return deck?.cardBack ?? null;
}

/** The finish on a deck's card back, or null for the plain one. */
export function resolveDeckCardBackFinish(
  deck: { readonly cardBackFinish?: string | null } | null | undefined,
): CardBackFinish | null {
  const finish = deck?.cardBackFinish;
  return isCardBackFinish(finish) ? finish : null;
}

export function resolveDeckPlaymatId(
  deck: { readonly playmat?: string | null } | null | undefined,
): string | null {
  return deck?.playmat ?? null;
}

export function playmatForId(id: string | null): PlaymatDefinition {
  return PLAYMATS.find((entry) => entry.id === id) ?? PLAYMATS.find((entry) => entry.id === DEFAULT_PLAYMAT_ID)!;
}
