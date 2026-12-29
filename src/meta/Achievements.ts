import type { CardDb, CardDef } from '../engine/types';
import { cardMechanics } from '../data/glossary';
import { livenessStamp } from '../data/liveness';
import { collectionCompletion, collectiblePool, type CollectionCompletionSummary } from './collectionFilter';
import { ownedCount, ownedVariants } from './Collection';
import { LIMITED_MATCHES } from './Limited';
import type { SaveData } from './SaveManager';
import { isPlainVariant, parseVariantKey } from './variants';
import { cosmeticById } from './cosmetics';
import { FEATURES } from '../config/features';
import { CARD_COUNT_GOALS, PACK_GOALS, PLAY_GOALS, SET_WIN_GOALS } from './moreGoals';

export type AchievementBucket = 'collection' | 'variants' | 'theme' | 'mastery' | 'economy';

export interface AchievementReward {
  gold: number;
  /** A card back or playmat the claim also gives (`src/meta/cosmetics.ts`, whose entry names this goal back). */
  /** Card backs and playmats the goal hands over. */
  cosmeticIds?: readonly string[];
}

export interface AchievementProgress {
  current: number;
  target: number;
}

export interface AchievementDef {
  id: string;
  bucket: AchievementBucket;
  title: string;
  description: string;
  reward: AchievementReward;
  progress: (save: SaveData, db: CardDb, completion: CollectionCompletionSummary) => AchievementProgress;
  /** Whether the goal is reachable in this build; one whose mode is not live is left out of every list. */
  live?: () => boolean;
}

export interface AchievementStatus {
  def: AchievementDef;
  current: number;
  target: number;
  percent: number;
  unlocked: boolean;
  claimed: boolean;
}

export interface ClaimResult {
  ok: boolean;
  gold: number;
  reason?: 'unknown' | 'locked' | 'claimed';
}

const pctTarget = (completion: CollectionCompletionSummary, fraction: number): number =>
  Math.max(1, Math.ceil(completion.total * fraction));

const ownedPct = (fraction: number): AchievementDef['progress'] => (_save, _db, completion) => ({
  current: completion.owned,
  target: pctTarget(completion, fraction),
});

const colorComplete = (color: 'W' | 'U' | 'B' | 'R' | 'G'): AchievementDef['progress'] => (
  _save,
  _db,
  completion,
) => {
  const row = completion.byColor.find((entry) => entry.key === color);
  return { current: row?.owned ?? 0, target: Math.max(1, row?.total ?? 0) };
};

const ROTK_LEADERS = ['tk-wei-caocao', 'tk-shu-liubei', 'tk-wu-sunquan'] as const;
const GREEK_OLYMPIAN_COURT = [
  'gk-athena',
  'gk-ares',
  'gk-zeus',
  'gk-hera',
  'gk-aphrodite',
  'gk-persephone',
  'gk-hades',
  'gk-poseidon',
  'gk-gaia',
] as const;
const BEASTKIN_PACK_COUNCIL = ['bk-packmother', 'bk-kitsune-matriarch', 'bk-wolfqueen'] as const;
const RAGNAROK_TWILIGHT_COURT = [
  'rg-hel',
  'rg-freya',
  'rg-fenrir',
  'rg-brunhild',
  'rg-norns',
  'rg-angrboda',
  'rg-skadi',
  'rg-idun',
] as const;
const CELTIC_FAE_COURT_SOVEREIGNS = [
  'cf-morrigan-black-wing',
  'cf-titania-silver-court',
  'cf-aine-sunlit-bargain',
  'cf-nimue-before-the-lake',
] as const;
const ARTHURIAN_ROUND_TABLE = [
  'ac-artoria-once-future',
  'ac-lancelot-moonlit-shame',
  'ac-gawain-noonblade',
  'ac-percival-clear-heart',
  'ac-galahad-silver-oath',
] as const;
const ARTHURIAN_CROWN_JEWELS = [
  'ac-artoria-once-future',
  'ac-morgan-thorn-crown',
  'ac-nimue-lake-sovereign',
  'ac-grail-radiant-secret',
] as const;
const GOTHIC_MONSTERS_HEADLINERS = [
  'gm-carmilla-crimson-host',
  'gm-bride-storm-crowned',
  'gm-luna-wolf-matriarch',
  'gm-lenore-velvet-saint',
] as const;
const DARK_TALES_HEADLINERS = [
  'dt-glass-coffin-queen',
  'dt-abyssal-songstress',
  'dt-thorn-palace-heiress',
  'dt-midnight-glass-runner',
  'dt-ice-crown-sovereign',
  // The companion wave's two UR, added when it went live (2026-08-22). Copy
  // change only: the goal is predicate-based, so no save bump is needed.
  'dt-swan-lake-sovereign',
  'dt-sea-witch-of-the-drowned-bargain',
] as const;

function themeIds(ids: readonly string[], db: CardDb): string[] {
  return ids.filter((id) => Boolean(db[id]));
}

/*
 * What a goal counts is split in two. The pool it counts over (which cards are
 * collectible, and which of those belong to a theme) comes from the card
 * database and the release flags that decide which cards are live, so it is
 * built once per database and liveness state and kept. What the player owns
 * comes from the save and is read fresh on every call, so opening a pack or
 * crafting a card shows at once. A CardDb is never changed after it is built
 * (CARD_DB is frozen), and each kept pool records the liveness stamp it was
 * built under: a different database object gets its own pools, and a flipped
 * flag (a dev cheat, a test) rebuilds them on the next call.
 */
interface Stamped<T> {
  stamp: string;
  value: T;
}

function stamped<T>(cache: WeakMap<CardDb, Stamped<T>>, db: CardDb, build: () => T): T {
  const stamp = livenessStamp();
  const hit = cache.get(db);
  if (hit && hit.stamp === stamp) return hit.value;
  const value = build();
  cache.set(db, { stamp, value });
  return value;
}

const COLLECTIBLE_CARDS = new WeakMap<CardDb, Stamped<readonly CardDef[]>>();

function collectibleCards(db: CardDb): readonly CardDef[] {
  return stamped(COLLECTIBLE_CARDS, db, () => collectiblePool(Object.values(db)));
}

const THEME_POOLS = new Map<(card: CardDef) => boolean, (db: CardDb) => readonly string[]>();

/** The ids of the collectible cards matching `predicate`, built once per card database and liveness state. */
function themePool(predicate: (card: CardDef) => boolean): (db: CardDb) => readonly string[] {
  let pool = THEME_POOLS.get(predicate);
  if (!pool) {
    const byDb = new WeakMap<CardDb, Stamped<readonly string[]>>();
    pool = (db) => stamped(byDb, db, () => collectibleCards(db).filter(predicate).map((card) => card.id));
    THEME_POOLS.set(predicate, pool);
  }
  return pool;
}

function ownedThemeCount(save: SaveData, ids: readonly string[]): number {
  return ids.filter((id) => ownedCount(save, id) > 0).length;
}

function themeProgress(save: SaveData, ids: readonly string[], db: CardDb): AchievementProgress {
  const scoped = themeIds(ids, db);
  return { current: ownedThemeCount(save, scoped), target: Math.max(1, scoped.length) };
}

function themeVariantCount(
  save: SaveData,
  ids: readonly string[],
  predicate: (variant: ReturnType<typeof parseVariantKey>) => boolean,
): number {
  let count = 0;
  for (const id of ids) {
    const hasVariant = Object.entries(ownedVariants(save, id)).some(([key, copies]) => copies > 0 && predicate(parseVariantKey(key)));
    if (hasVariant) count++;
  }
  return count;
}

function themeVariantProgress(
  save: SaveData,
  ids: readonly string[],
  db: CardDb,
  predicate: (variant: ReturnType<typeof parseVariantKey>) => boolean,
): AchievementProgress {
  const scoped = themeIds(ids, db);
  return { current: themeVariantCount(save, scoped, predicate), target: Math.max(1, scoped.length) };
}

/** Own `fraction` of the collectible cards matching `predicate`. */
function themedCollection(predicate: (card: CardDef) => boolean, fraction = 1): AchievementDef['progress'] {
  const pool = themePool(predicate);
  return (save, db) => {
    const ids = pool(db);
    return {
      current: ownedThemeCount(save, ids),
      target: Math.max(1, Math.ceil(ids.length * fraction)),
    };
  };
}

const isSpecialVariant = (variant: ReturnType<typeof parseVariantKey>): boolean => !isPlainVariant(variant);
const isRainbowBorder = (variant: ReturnType<typeof parseVariantKey>): boolean => variant.frame === 'rainbow';
const isBaseSet = (card: CardDef): boolean => (card.set ?? 'base') === 'base';
const isRagnarok = (card: CardDef): boolean => card.set === 'ragnarok';
const isCelticFae = (card: CardDef): boolean => card.set === 'celtic-fae';
const isArthurianCourt = (card: CardDef): boolean => card.set === 'arthurian-court';
const isGothicMonsters = (card: CardDef): boolean => card.set === 'gothic-monsters';
const isDarkTales = (card: CardDef): boolean => card.set === 'dark-tales';
const isYokaiNights = (card: CardDef): boolean => card.set === 'yokai-nights';
const isSandsOfTheDuat = (card: CardDef): boolean => card.set === 'sands-of-the-duat';
const isStarborne = (card: CardDef): boolean => card.set === 'starborne';
const isDrownedDeep = (card: CardDef): boolean => card.set === 'drowned-deep';
const isFirstDawn = (card: CardDef): boolean => card.set === 'first-dawn';
const isCoreSet2 = (card: CardDef): boolean => card.set === 'core-set-2';
const isPearlsAndPlunder = (card: CardDef): boolean => card.set === 'pearls-and-plunder';
const pearlsAndPlunderLive = (): boolean => FEATURES.pearlsAndPlunderLive;
const isBrassCourt = (card: CardDef): boolean => card.set === 'brass-court';
const brassCourtLive = (): boolean => FEATURES.brassCourtLive;
const isBrokenSky = (card: CardDef): boolean => card.set === 'broken-sky';
const brokenSkyLive = (): boolean => FEATURES.brokenSkyLive;
const YOKAI_NIGHTS_UR = [
  'yn-queen-of-the-lanterned-roof',
  'yn-hauntlink-apex',
  'yn-oni-of-the-last-exit',
  'yn-kitsune-neon-tyrant',
  'yn-rain-circuit-sovereign',
] as const;
const SANDS_OF_THE_DUAT_UR = [
  'sd-bastet-mistress-of-the-ninth-return',
  'sd-anubis-who-holds-the-scale',
  'sd-osiris-green-after-burial',
  'sd-ammit-under-the-scale',
  'sd-anuket-who-runs-the-cataracts',
  'sd-flood-fed-colossus',
  'sd-heart-scale-reliquary',
  'sd-queen-of-the-last-procession',
  'sd-nadira-keeper-of-the-final-toll',
  'sd-zahira-who-lights-the-prow',
] as const;
const STARBORNE_UR = [
  'sb-constellation-matriarch',
  'sb-abyssal-iris-regent',
  'sb-solar-flare-sovereign',
  'sb-worldgarden-leviathan',
  'sb-prism-void-comet',
  'sb-eclipse-red-queen',
  'sb-halo-motherboard',
] as const;
const DROWNED_DEEP_UR = [
  'dd-mother-hydra',
  'dd-father-dagon',
  'dd-lightkeeper',
  'dd-isolde-marrow',
  'dd-agathe-vane',
  'dd-the-brood-below',
  'dd-the-reef-that-walks',
  'dd-old-marrow',
  'dd-brenna-gale',
  'dd-cinderjaw',
  'dd-bell-that-will-not-ring',
  'dd-tide-that-remembers',
  'dd-the-lantern-watch',
] as const;
const FIRST_DAWN_UR = [
  'fd-vessa-great-horn',
  'fd-korru-eldest-tracker',
  'fd-ashka-fire-walker',
  'fd-vyra-ember-sky',
  'fd-sefa-first-fire',
  'fd-nyra-cliff-nests',
  'fd-oshka-tar-mother',
  'fd-oru-tyrant-queen',
  'fd-tahla-shepherdess',
] as const;

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  {
    id: 'collection-25',
    bucket: 'collection',
    title: 'Binder Started',
    description: 'Collect 25% of the card pool.',
    reward: { gold: 100 },
    progress: ownedPct(0.25),
  },
  {
    id: 'collection-50',
    bucket: 'collection',
    title: 'Half The Armory',
    description: 'Collect 50% of the card pool.',
    reward: { gold: 200 },
    progress: ownedPct(0.5),
  },
  {
    id: 'collection-75',
    bucket: 'collection',
    title: 'Deep Binder',
    description: 'Collect 75% of the card pool.',
    reward: { gold: 350 },
    progress: ownedPct(0.75),
  },
  {
    id: 'collection-100',
    bucket: 'collection',
    title: 'Complete Gallery',
    description: 'Collect every card in the pool.',
    reward: { gold: 750, cosmeticIds: ['back-reward-every-card'] },
    progress: ownedPct(1),
  },
  ...CARD_COUNT_GOALS,
  {
    id: 'complete-white',
    bucket: 'collection',
    title: 'White Gallery',
    description: 'Collect every white card.',
    reward: { gold: 200 },
    progress: colorComplete('W'),
  },
  {
    id: 'complete-blue',
    bucket: 'collection',
    title: 'Blue Gallery',
    description: 'Collect every blue card.',
    reward: { gold: 200 },
    progress: colorComplete('U'),
  },
  {
    id: 'complete-black',
    bucket: 'collection',
    title: 'Black Gallery',
    description: 'Collect every black card.',
    reward: { gold: 200 },
    progress: colorComplete('B'),
  },
  {
    id: 'complete-red',
    bucket: 'collection',
    title: 'Red Gallery',
    description: 'Collect every red card.',
    reward: { gold: 200 },
    progress: colorComplete('R'),
  },
  {
    id: 'complete-green',
    bucket: 'collection',
    title: 'Green Gallery',
    description: 'Collect every green card.',
    reward: { gold: 200 },
    progress: colorComplete('G'),
  },
  {
    id: 'variant-first-special',
    bucket: 'variants',
    title: 'First Shine',
    description: 'Own any special frame or holo variant.',
    reward: { gold: 75 },
    progress: (_save, _db, completion) => ({ current: completion.variants.specialCards, target: 1 }),
  },
  {
    id: 'variant-10-special',
    bucket: 'variants',
    title: 'Variant Hunter',
    description: 'Own 10 distinct special card variants.',
    reward: { gold: 150 },
    progress: (_save, _db, completion) => ({ current: completion.variants.specialVariants, target: 10 }),
  },
  {
    id: 'variant-black-frame',
    bucket: 'variants',
    title: 'Black Frame Pull',
    description: 'Own a black-frame card.',
    reward: { gold: 300 },
    progress: (_save, _db, completion) => ({ current: completion.variants.blackFrameCards, target: 1 }),
  },
  {
    id: 'variant-void-holo',
    bucket: 'variants',
    title: 'Void Holo Pull',
    description: 'Own a void-holo card.',
    reward: { gold: 300 },
    progress: (_save, _db, completion) => ({ current: completion.variants.voidHoloCards, target: 1 }),
  },
  {
    id: 'theme-rotk-three-lords',
    bucket: 'theme',
    title: 'Three Lords Convened',
    description: 'Own Cao Cao, Liu Bei, and Sun Quan.',
    reward: { gold: 250 },
    progress: (save, db) => themeProgress(save, ROTK_LEADERS, db),
  },
  {
    id: 'theme-rotk-three-lords-special',
    bucket: 'theme',
    title: 'Three Lords In Foil',
    description: 'Own Cao Cao, Liu Bei, and Sun Quan as special variants.',
    reward: { gold: 350 },
    progress: (save, db) => themeVariantProgress(save, ROTK_LEADERS, db, isSpecialVariant),
  },
  {
    id: 'theme-rotk-three-lords-rainbow',
    bucket: 'theme',
    title: 'Rainbow Lords',
    description: 'Own Cao Cao, Liu Bei, and Sun Quan with a rainbow border.',
    reward: { gold: 600 },
    progress: (save, db) => themeVariantProgress(save, ROTK_LEADERS, db, isRainbowBorder),
  },
  {
    id: 'theme-greek-olympian-court',
    bucket: 'theme',
    title: 'Olympian Court',
    description: 'Own the legendary Greek god headliners.',
    reward: { gold: 500 },
    progress: (save, db) => themeProgress(save, GREEK_OLYMPIAN_COURT, db),
  },
  {
    id: 'theme-greek-olympian-court-special',
    bucket: 'theme',
    title: 'Olympian Regalia',
    description: 'Own those Greek headliners as special variants.',
    reward: { gold: 750 },
    progress: (save, db) => themeVariantProgress(save, GREEK_OLYMPIAN_COURT, db, isSpecialVariant),
  },
  {
    id: 'theme-greek-olympian-court-rainbow',
    bucket: 'theme',
    title: 'Rainbow Olympus',
    description: 'Own those Greek headliners with rainbow borders.',
    reward: { gold: 1200 },
    progress: (save, db) => themeVariantProgress(save, GREEK_OLYMPIAN_COURT, db, isRainbowBorder),
  },
  {
    id: 'theme-beastkin-pack-council',
    bucket: 'theme',
    title: 'Pack Council',
    description: 'Own Packmother, Yohime, and Lupa.',
    reward: { gold: 250 },
    progress: (save, db) => themeProgress(save, BEASTKIN_PACK_COUNCIL, db),
  },
  {
    id: 'theme-beastkin-pack-council-special',
    bucket: 'theme',
    title: 'Council In Foil',
    description: 'Own the Beastkin council as special variants.',
    reward: { gold: 350 },
    progress: (save, db) => themeVariantProgress(save, BEASTKIN_PACK_COUNCIL, db, isSpecialVariant),
  },
  {
    id: 'theme-beastkin-pack-council-rainbow',
    bucket: 'theme',
    title: 'Rainbow Pack',
    description: 'Own the Beastkin council with rainbow borders.',
    reward: { gold: 600 },
    progress: (save, db) => themeVariantProgress(save, BEASTKIN_PACK_COUNCIL, db, isRainbowBorder),
  },
  {
    id: 'theme-ragnarok-25',
    bucket: 'theme',
    title: 'Twilight Beachhead',
    description: 'Own 25% of Ragnarök cards.',
    reward: { gold: 200 },
    progress: themedCollection(isRagnarok, 0.25),
  },
  {
    id: 'theme-ragnarok-50',
    bucket: 'theme',
    title: 'Edda Binder',
    description: 'Own 50% of Ragnarök cards.',
    reward: { gold: 400 },
    progress: themedCollection(isRagnarok, 0.5),
  },
  {
    id: 'theme-ragnarok-complete',
    bucket: 'theme',
    title: 'Twilight Complete',
    description: 'Own every Ragnarök card.',
    reward: { gold: 1200 },
    progress: themedCollection(isRagnarok),
  },
  {
    id: 'theme-ragnarok-twilight-court',
    bucket: 'theme',
    title: 'Twilight Court',
    description: 'Own the Ragnarök headline cast.',
    reward: { gold: 600 },
    progress: (save, db) => themeProgress(save, RAGNAROK_TWILIGHT_COURT, db),
  },
  {
    id: 'theme-ragnarok-twilight-court-special',
    bucket: 'theme',
    title: 'Twilight In Foil',
    description: 'Own the Ragnarök headliners as special variants.',
    reward: { gold: 900 },
    progress: (save, db) => themeVariantProgress(save, RAGNAROK_TWILIGHT_COURT, db, isSpecialVariant),
  },
  {
    id: 'theme-ragnarok-twilight-court-rainbow',
    bucket: 'theme',
    title: 'Rainbow Twilight',
    description: 'Own the Ragnarök headliners with rainbow borders.',
    reward: { gold: 1500 },
    progress: (save, db) => themeVariantProgress(save, RAGNAROK_TWILIGHT_COURT, db, isRainbowBorder),
  },
  {
    id: 'theme-ragnarok-valkyries',
    bucket: 'theme',
    title: 'Valkyrie Flight',
    description: 'Own every Ragnarök Valkyrie.',
    reward: { gold: 350 },
    progress: themedCollection((card) => isRagnarok(card) && card.subtypes.includes('Valkyrie')),
  },
  {
    id: 'theme-ragnarok-draugr',
    bucket: 'theme',
    title: 'Deathless Legion',
    description: 'Own every Ragnarök Draugr.',
    reward: { gold: 350 },
    progress: themedCollection((card) => isRagnarok(card) && card.subtypes.includes('Draugr')),
  },
  {
    id: 'theme-ragnarok-jotun-wolves',
    bucket: 'theme',
    title: 'Nine-World Hunt',
    description: 'Own every Ragnarök Jotun or Wolf.',
    reward: { gold: 450 },
    progress: themedCollection(
      (card) => isRagnarok(card) && (card.subtypes.includes('Jotun') || card.subtypes.includes('Wolf')),
    ),
  },
  {
    id: 'theme-celtic-fae-25',
    bucket: 'theme',
    title: 'Veil Beachhead',
    description: 'Own 25% of Silver Veil cards.',
    reward: { gold: 200 },
    progress: themedCollection(isCelticFae, 0.25),
  },
  {
    id: 'theme-celtic-fae-50',
    bucket: 'theme',
    title: 'Silver Binder',
    description: 'Own 50% of Silver Veil cards.',
    reward: { gold: 400 },
    progress: themedCollection(isCelticFae, 0.5),
  },
  {
    id: 'theme-celtic-fae-complete',
    bucket: 'theme',
    title: 'Silver Veil Complete',
    description: 'Own every Silver Veil card.',
    reward: { gold: 1200 },
    progress: themedCollection(isCelticFae),
  },
  {
    id: 'theme-celtic-fae-court-sovereigns',
    bucket: 'theme',
    title: 'Court Sovereigns',
    description: 'Own Morrigan, Titania, Aine, and Nimue.',
    reward: { gold: 600 },
    progress: (save, db) => themeProgress(save, CELTIC_FAE_COURT_SOVEREIGNS, db),
  },
  {
    id: 'theme-celtic-fae-ssr-court',
    bucket: 'theme',
    title: 'Inner Court',
    description: 'Own every Silver Veil SSR court card.',
    reward: { gold: 500 },
    progress: themedCollection((card) => isCelticFae(card) && card.rarity === 'ssr'),
  },
  {
    id: 'theme-celtic-fae-selkies',
    bucket: 'theme',
    title: 'Tidebound Court',
    description: 'Own every Silver Veil Selkie.',
    reward: { gold: 350 },
    progress: themedCollection((card) => isCelticFae(card) && card.subtypes.includes('Selkie')),
  },
  {
    id: 'theme-celtic-fae-ravens',
    bucket: 'theme',
    title: 'Omen Wing',
    description: 'Own every Silver Veil Raven.',
    reward: { gold: 350 },
    progress: themedCollection((card) => isCelticFae(card) && card.subtypes.includes('Raven')),
  },
  {
    id: 'theme-celtic-fae-redcaps',
    bucket: 'theme',
    title: 'Redcap Warband',
    description: 'Own every Silver Veil Redcap.',
    reward: { gold: 350 },
    progress: themedCollection((card) => isCelticFae(card) && card.subtypes.includes('Redcap')),
  },
  // Arthurian Court (1.2) — schema-free, mirroring the Celtic Fae pass.
  {
    id: 'theme-arthurian-25',
    bucket: 'theme',
    title: "Squire's Oath",
    description: 'Own 25% of Grail Oath cards.',
    reward: { gold: 200 },
    progress: themedCollection(isArthurianCourt, 0.25),
  },
  {
    id: 'theme-arthurian-50',
    bucket: 'theme',
    title: 'Half the Table',
    description: 'Own 50% of Grail Oath cards.',
    reward: { gold: 400 },
    progress: themedCollection(isArthurianCourt, 0.5),
  },
  {
    id: 'theme-arthurian-complete',
    bucket: 'theme',
    title: 'Grail Oath Complete',
    description: 'Own every Grail Oath card.',
    reward: { gold: 1200 },
    progress: themedCollection(isArthurianCourt),
  },
  {
    id: 'theme-arthurian-round-table',
    bucket: 'theme',
    title: 'The Table Assembled',
    description: 'Own Artoria, Lancelot, Gawain, Percival, and Galahad.',
    reward: { gold: 600 },
    progress: (save, db) => themeProgress(save, ARTHURIAN_ROUND_TABLE, db),
  },
  {
    id: 'theme-arthurian-crown-jewels',
    bucket: 'theme',
    title: 'Crown Jewels',
    description: 'Own Artoria, Morgan, Nimue, and The Grail.',
    reward: { gold: 800 },
    progress: (save, db) => themeProgress(save, ARTHURIAN_CROWN_JEWELS, db),
  },
  {
    id: 'theme-arthurian-knights',
    bucket: 'theme',
    title: 'Full Muster',
    description: 'Own every Grail Oath Knight.',
    reward: { gold: 400 },
    progress: themedCollection((card) => isArthurianCourt(card) && card.subtypes.includes('Knight')),
  },
  {
    id: 'theme-arthurian-quests',
    bucket: 'theme',
    title: 'Seven Vows',
    description: 'Own every Grail Oath Quest.',
    reward: { gold: 350 },
    progress: themedCollection((card) => isArthurianCourt(card) && card.subtypes.includes('Quest')),
  },
  {
    id: 'theme-arthurian-champions',
    bucket: 'theme',
    title: 'Champions in Waiting',
    description: 'Own every Grail Oath card with Champion Awakening.',
    reward: { gold: 350 },
    progress: themedCollection((card) => isArthurianCourt(card) && card.awakening !== undefined),
  },
  // Gothic Monsters (1.3), schema-free and derived from the live 80-card pool.
  {
    id: 'theme-gothic-monsters-25',
    bucket: 'theme',
    title: 'First Candle',
    description: 'Own 25% of Nocturne Manor cards.',
    reward: { gold: 200 },
    progress: themedCollection(isGothicMonsters, 0.25),
  },
  {
    id: 'theme-gothic-monsters-50',
    bucket: 'theme',
    title: 'Half the Manor',
    description: 'Own 50% of Nocturne Manor cards.',
    reward: { gold: 400 },
    progress: themedCollection(isGothicMonsters, 0.5),
  },
  {
    id: 'theme-gothic-monsters-complete',
    bucket: 'theme',
    title: 'Manor Without End',
    description: 'Own every Nocturne Manor card.',
    reward: { gold: 1200 },
    progress: themedCollection(isGothicMonsters),
  },
  {
    id: 'theme-gothic-monsters-headliners',
    bucket: 'theme',
    title: 'The Bloodmoon Court',
    description: 'Own Carmilla, The Bride, Luna, and Lenore.',
    reward: { gold: 600 },
    progress: (save, db) => themeProgress(save, GOTHIC_MONSTERS_HEADLINERS, db),
  },
  {
    id: 'theme-gothic-monsters-headliners-special',
    bucket: 'theme',
    title: 'Velvet Regalia',
    description: 'Own all four Nocturne Manor headliners as special variants.',
    reward: { gold: 900 },
    progress: (save, db) => themeVariantProgress(save, GOTHIC_MONSTERS_HEADLINERS, db, isSpecialVariant),
  },
  {
    id: 'theme-gothic-monsters-dreaded',
    bucket: 'theme',
    title: 'No Single Blocker',
    description: 'Own every Nocturne Manor card with Dreaded.',
    reward: { gold: 400 },
    progress: themedCollection((card) => isGothicMonsters(card) && card.keywords?.includes('dreaded') === true),
  },
  {
    id: 'theme-gothic-monsters-empowered',
    bucket: 'theme',
    title: 'Paid in Blood',
    description: 'Own every Nocturne Manor card with Empower.',
    reward: { gold: 450 },
    progress: themedCollection((card) => isGothicMonsters(card) && card.empower !== undefined),
  },
  {
    id: 'theme-gothic-monsters-vampires',
    bucket: 'theme',
    title: 'The Masquerade Bloodline',
    description: 'Own every Nocturne Manor Vampire.',
    reward: { gold: 350 },
    progress: themedCollection((card) => isGothicMonsters(card) && card.subtypes.includes('Vampire')),
  },
  // Dark Tales (1.4), schema-free and derived from the live 120-card pool.
  {
    id: 'theme-dark-tales-25',
    bucket: 'theme',
    title: 'First Midnight Page',
    description: 'Own 25% of Dark Tales cards.',
    reward: { gold: 200 },
    progress: themedCollection(isDarkTales, 0.25),
  },
  {
    id: 'theme-dark-tales-50',
    bucket: 'theme',
    title: 'Half the Storybook',
    description: 'Own 50% of Dark Tales cards.',
    reward: { gold: 400 },
    progress: themedCollection(isDarkTales, 0.5),
  },
  {
    id: 'theme-dark-tales-complete',
    bucket: 'theme',
    title: 'The Last Page',
    description: 'Own every Dark Tales card.',
    reward: { gold: 1200 },
    progress: themedCollection(isDarkTales),
  },
  {
    id: 'theme-dark-tales-headliners',
    bucket: 'theme',
    title: 'Queens of Midnight',
    description: 'Own all 7 Dark Tales headliner legends.',
    reward: { gold: 600 },
    progress: (save, db) => themeProgress(save, DARK_TALES_HEADLINERS, db),
  },
  {
    id: 'theme-dark-tales-skim',
    bucket: 'theme',
    title: 'Keep the Thread',
    description: 'Own every Dark Tales card with Skim.',
    reward: { gold: 400 },
    progress: themedCollection((card) => isDarkTales(card) && card.skim !== undefined),
  },
  {
    id: 'theme-dark-tales-retell',
    bucket: 'theme',
    title: 'Tell It Again',
    description: 'Own every Dark Tales card with Retell.',
    reward: { gold: 450 },
    progress: themedCollection((card) => isDarkTales(card) && card.retell !== undefined),
  },
  {
    id: 'theme-dark-tales-mermaids',
    bucket: 'theme',
    title: 'Tidebound Chorus',
    description: 'Own every Dark Tales Mermaid.',
    reward: { gold: 350 },
    progress: themedCollection((card) => isDarkTales(card) && card.subtypes.includes('Mermaid')),
  },
  {
    id: 'theme-dark-tales-bloodoath',
    bucket: 'theme',
    title: 'Bargains in Blood',
    description: 'Own every Dark Tales card with Blood Oath.',
    reward: { gold: 400 },
    progress: themedCollection((card) => isDarkTales(card) && card.keywords?.includes('bloodoath') === true),
  },
  // Yokai Nights (1.5), schema-free and derived from the live 120-card pool.
  {
    id: 'theme-yokai-nights-first-contact',
    bucket: 'theme',
    title: 'First Contact',
    description: 'Own 1 Yokai Nights card.',
    reward: { gold: 100 },
    progress: themedCollection(isYokaiNights, 1 / 120),
  },
  {
    id: 'theme-yokai-nights-30',
    bucket: 'theme',
    title: 'Neon Regular',
    description: 'Own 30 unique Yokai Nights cards.',
    reward: { gold: 200 },
    progress: themedCollection(isYokaiNights, 0.25),
  },
  {
    id: 'theme-yokai-nights-60',
    bucket: 'theme',
    title: 'Night Market Insider',
    description: 'Own 60 unique Yokai Nights cards.',
    reward: { gold: 400 },
    progress: themedCollection(isYokaiNights, 0.5),
  },
  {
    id: 'theme-yokai-nights-complete',
    bucket: 'theme',
    title: 'City Possessed',
    description: 'Own all 120 unique Yokai Nights cards.',
    reward: { gold: 1200 },
    progress: themedCollection(isYokaiNights),
  },
  {
    id: 'theme-yokai-nights-hauntlink',
    bucket: 'theme',
    title: 'Thirteen Voices',
    description: 'Own all 13 Hauntlink cards in the set.',
    reward: { gold: 450 },
    progress: themedCollection((card) => isYokaiNights(card) && card.hauntlink !== undefined),
  },
  {
    id: 'theme-yokai-nights-ur',
    bucket: 'theme',
    title: 'Five Crowns at Dawn',
    description: 'Own all 5 Yokai Nights UR cards.',
    reward: { gold: 600 },
    progress: (save, db) => themeProgress(save, YOKAI_NIGHTS_UR, db),
  },
  {
    id: 'theme-yokai-nights-rainbow',
    bucket: 'theme',
    title: 'Prismatic Rain',
    description: 'Own 10 unique Yokai Nights cards with a rainbow frame.',
    reward: { gold: 500 },
    progress: (save, db) => {
      const ids = themePool(isYokaiNights)(db);
      return { current: themeVariantCount(save, ids, isRainbowBorder), target: 10 };
    },
  },
  {
    id: 'theme-yokai-nights-perfect-possession',
    bucket: 'theme',
    title: 'Perfect Possession',
    description: 'Own a void-finish Hauntlink Apex.',
    reward: { gold: 750 },
    progress: (save, db) => themeVariantProgress(save, ['yn-hauntlink-apex'], db, (variant) => variant.holo === 'void'),
  },
  // Sands of the Duat (1.6), schema-free and derived from the live 245-card pool.
  {
    id: 'theme-sands-of-the-duat-complete',
    bucket: 'theme',
    title: 'Duat Complete',
    description: 'Own all 245 unique Sands of the Duat cards.',
    reward: { gold: 2450 },
    progress: themedCollection(isSandsOfTheDuat),
  },
  {
    id: 'theme-sands-of-the-duat-ur',
    bucket: 'theme',
    title: 'Ten Names at the Gate',
    description: 'Own all 10 Sands of the Duat UR legends.',
    reward: { gold: 1200 },
    progress: (save, db) => themeProgress(save, SANDS_OF_THE_DUAT_UR, db),
  },
  {
    id: 'theme-sands-of-the-duat-nine-lives',
    bucket: 'theme',
    title: 'Nine Lives Returned',
    description: 'Own every Sands of the Duat card with Nine Lives.',
    reward: { gold: 450 },
    progress: themedCollection((card) => isSandsOfTheDuat(card) && card.nineLives === true),
  },
  // 1.8.1 brings Duat to eight goals. The two variant chases are sized to about
  // 34 set packs on average: two URs as special variants, and three rainbow
  // frames on any Duat card, since a rainbow frame on every UR is unreachable.
  {
    id: 'theme-sands-of-the-duat-ur-special',
    bucket: 'theme',
    title: 'Grave Goods',
    description: 'Own 2 Duat URs as special variants.',
    reward: { gold: 400 },
    progress: (save, db) => ({
      current: themeVariantCount(save, themeIds(SANDS_OF_THE_DUAT_UR, db), isSpecialVariant),
      target: 2,
    }),
  },
  {
    id: 'theme-sands-of-the-duat-rainbow',
    bucket: 'theme',
    title: 'Painted Tombs',
    description: 'Own 3 rainbow-frame Duat cards.',
    reward: { gold: 400 },
    progress: (save, db) => {
      const ids = themePool(isSandsOfTheDuat)(db);
      return { current: themeVariantCount(save, ids, isRainbowBorder), target: 3 };
    },
  },
  {
    id: 'theme-sands-of-the-duat-rite',
    bucket: 'theme',
    title: 'The Price of Passage',
    description: 'Own all Sands of the Duat Rite cards.',
    reward: { gold: 450 },
    progress: themedCollection((card) => isSandsOfTheDuat(card) && card.rite !== undefined),
  },
  {
    id: 'theme-sands-of-the-duat-preserve',
    bucket: 'theme',
    title: 'Wrapped and Waiting',
    description: 'Own all Duat Preserve cards.',
    reward: { gold: 450 },
    progress: themedCollection((card) => isSandsOfTheDuat(card) && card.preserve !== undefined),
  },
  {
    id: 'theme-sands-of-the-duat-bastet',
    bucket: 'theme',
    title: 'The Cats of Bubastis',
    description: 'Own every Sands of the Duat Bastet.',
    reward: { gold: 400 },
    progress: themedCollection((card) => isSandsOfTheDuat(card) && card.subtypes.includes('Bastet')),
  },
  // Starborne (1.7; goals 1.8.1), schema-free and derived from the live pool.
  // Propagate and Marks read the glossary's classifier, so a card that prints
  // either word counts even when it only reads Marks rather than placing them.
  {
    id: 'theme-starborne-25',
    bucket: 'theme',
    title: 'Signal Received',
    description: 'Own 25% of Starborne cards.',
    reward: { gold: 200 },
    progress: themedCollection(isStarborne, 0.25),
  },
  {
    id: 'theme-starborne-50',
    bucket: 'theme',
    title: 'Half the Fleet',
    description: 'Own 50% of Starborne cards.',
    reward: { gold: 400 },
    progress: themedCollection(isStarborne, 0.5),
  },
  {
    id: 'theme-starborne-complete',
    bucket: 'theme',
    title: 'The Fleet Comes Home',
    description: 'Own every Starborne card.',
    reward: { gold: 1500 },
    progress: themedCollection(isStarborne),
  },
  {
    id: 'theme-starborne-ur',
    bucket: 'theme',
    title: 'The Seven Brightest',
    description: 'Own all 7 Starborne UR cards.',
    reward: { gold: 850 },
    progress: (save, db) => themeProgress(save, STARBORNE_UR, db),
  },
  {
    id: 'theme-starborne-propagate',
    bucket: 'theme',
    title: 'The Light That Spreads',
    description: 'Own all Starborne Propagate cards.',
    reward: { gold: 450 },
    progress: themedCollection((card) => isStarborne(card) && cardMechanics(card).includes('propagate')),
  },
  {
    id: 'theme-starborne-marks',
    bucket: 'theme',
    title: 'Living Light',
    description: 'Own all Starborne cards that use Marks.',
    reward: { gold: 500 },
    progress: themedCollection((card) => isStarborne(card) && cardMechanics(card).includes('mark')),
  },
  {
    id: 'theme-starborne-starships',
    bucket: 'theme',
    title: 'Grown, Not Built',
    description: 'Own every Starborne Starship.',
    reward: { gold: 350 },
    progress: themedCollection((card) => isStarborne(card) && card.subtypes.includes('Starship')),
  },
  {
    id: 'theme-starborne-rainbow',
    bucket: 'theme',
    title: 'Three Auroras',
    description: 'Own 3 rainbow-frame Starborne cards.',
    reward: { gold: 400 },
    progress: (save, db) => {
      const ids = themePool(isStarborne)(db);
      return { current: themeVariantCount(save, ids, isRainbowBorder), target: 3 };
    },
  },
  // Drowned Deep (1.8; goals 1.8.1), schema-free and derived from the live pool.
  {
    id: 'theme-drowned-deep-25',
    bucket: 'theme',
    title: 'First Step Down',
    description: 'Own 25% of Drowned Deep cards.',
    reward: { gold: 200 },
    progress: themedCollection(isDrownedDeep, 0.25),
  },
  {
    id: 'theme-drowned-deep-50',
    bucket: 'theme',
    title: 'Halfway Down the Stair',
    description: 'Own 50% of Drowned Deep cards.',
    reward: { gold: 400 },
    progress: themedCollection(isDrownedDeep, 0.5),
  },
  {
    id: 'theme-drowned-deep-complete',
    bucket: 'theme',
    title: 'Further Than Any Diver',
    description: 'Own every Drowned Deep card.',
    reward: { gold: 2500 },
    progress: themedCollection(isDrownedDeep),
  },
  {
    id: 'theme-drowned-deep-ur',
    bucket: 'theme',
    title: 'All Who Seek the Deep',
    description: 'Own all 13 Drowned Deep UR cards.',
    reward: { gold: 1550 },
    progress: (save, db) => themeProgress(save, DROWNED_DEEP_UR, db),
  },
  {
    id: 'theme-drowned-deep-whispers',
    bucket: 'theme',
    title: 'Voices of the Drowned',
    description: 'Own all Drowned Deep Whispers cards.',
    reward: { gold: 500 },
    progress: themedCollection((card) => isDrownedDeep(card) && card.whispers !== undefined),
  },
  {
    id: 'theme-drowned-deep-tithe',
    bucket: 'theme',
    title: 'What the Deep Is Owed',
    description: 'Own all Drowned Deep Tithe cards.',
    reward: { gold: 450 },
    progress: themedCollection((card) => isDrownedDeep(card) && card.tithe !== undefined),
  },
  {
    id: 'theme-drowned-deep-duty',
    bucket: 'theme',
    title: 'Every Post Kept',
    description: 'Own all Drowned Deep Duty cards.',
    reward: { gold: 500 },
    progress: themedCollection((card) => isDrownedDeep(card) && card.activated !== undefined),
  },
  {
    id: 'theme-drowned-deep-wardens',
    bucket: 'theme',
    title: 'Never Once Dark',
    description: 'Own every Drowned Deep Warden.',
    reward: { gold: 400 },
    progress: themedCollection((card) => isDrownedDeep(card) && card.subtypes.includes('Warden')),
  },
  // First Dawn (1.9), schema-free and derived from the live pool.
  {
    id: 'theme-first-dawn-25',
    bucket: 'theme',
    title: 'First Footprints',
    description: 'Own 25% of First Dawn cards.',
    reward: { gold: 200 },
    progress: themedCollection(isFirstDawn, 0.25),
  },
  {
    id: 'theme-first-dawn-50',
    bucket: 'theme',
    title: 'Half the Herd',
    description: 'Own 50% of First Dawn cards.',
    reward: { gold: 400 },
    progress: themedCollection(isFirstDawn, 0.5),
  },
  {
    id: 'theme-first-dawn-complete',
    bucket: 'theme',
    title: 'The First Dawn',
    description: 'Own every First Dawn card.',
    reward: { gold: 2500 },
    progress: themedCollection(isFirstDawn),
  },
  {
    id: 'theme-first-dawn-ur',
    bucket: 'theme',
    title: 'Nine Before Sunrise',
    description: 'Own all 9 First Dawn UR cards.',
    reward: { gold: 1550 },
    progress: (save, db) => themeProgress(save, FIRST_DAWN_UR, db),
  },
  {
    id: 'theme-first-dawn-hunt',
    bucket: 'theme',
    title: 'The Great Hunt',
    description: 'Own all First Dawn Hunt cards.',
    reward: { gold: 500 },
    progress: themedCollection((card) => isFirstDawn(card) && cardMechanics(card).includes('hunt')),
  },
  {
    id: 'theme-first-dawn-provoked',
    bucket: 'theme',
    title: 'Do Not Wake Them',
    description: 'Own all First Dawn Provoked cards.',
    reward: { gold: 450 },
    progress: themedCollection((card) => isFirstDawn(card) && cardMechanics(card).includes('provoked')),
  },
  // Core Set II (2.0) and Pearls and Plunder (2.1), schema-free and derived from the live pool.
  {
    id: 'theme-core-set-2-25',
    bucket: 'theme',
    title: 'Familiar Faces',
    description: 'Own 25% of Core Set II cards.',
    reward: { gold: 200 },
    progress: themedCollection(isCoreSet2, 0.25),
  },
  {
    id: 'theme-core-set-2-50',
    bucket: 'theme',
    title: 'Half the Realm',
    description: 'Own 50% of Core Set II cards.',
    reward: { gold: 400 },
    progress: themedCollection(isCoreSet2, 0.5),
  },
  {
    id: 'theme-core-set-2-complete',
    bucket: 'theme',
    title: 'Core Set II Complete',
    description: 'Own every Core Set II card.',
    reward: { gold: 2500 },
    progress: themedCollection(isCoreSet2),
  },
  {
    id: 'theme-core-set-2-ur',
    bucket: 'theme',
    title: 'Twelve of the Rarest',
    description: 'Own all 12 Core Set II UR cards.',
    reward: { gold: 1550 },
    progress: themedCollection((card) => isCoreSet2(card) && card.rarity === 'ur'),
  },
  {
    id: 'theme-core-set-2-mandate',
    bucket: 'theme',
    title: 'The Mandate Changes Hands',
    description: 'Own all Core Set II Mandate cards.',
    reward: { gold: 500 },
    progress: themedCollection((card) => isCoreSet2(card) && cardMechanics(card).includes('mandate')),
  },
  {
    id: 'theme-core-set-2-sworn',
    bucket: 'theme',
    title: 'Sworn Together',
    description: 'Own all Core Set II Sworn cards.',
    reward: { gold: 450 },
    progress: themedCollection((card) => isCoreSet2(card) && cardMechanics(card).includes('sworn')),
  },
  {
    id: 'theme-pearls-and-plunder-25',
    bucket: 'theme',
    title: 'Out of Harbor',
    description: 'Own 25% of Pearls and Plunder cards.',
    reward: { gold: 200 },
    progress: themedCollection(isPearlsAndPlunder, 0.25),
    live: pearlsAndPlunderLive,
  },
  {
    id: 'theme-pearls-and-plunder-50',
    bucket: 'theme',
    title: 'Half the Treasure',
    description: 'Own 50% of Pearls and Plunder cards.',
    reward: { gold: 400 },
    progress: themedCollection(isPearlsAndPlunder, 0.5),
    live: pearlsAndPlunderLive,
  },
  {
    id: 'theme-pearls-and-plunder-complete',
    bucket: 'theme',
    title: 'Pearls and Plunder Complete',
    description: 'Own every Pearls and Plunder card.',
    reward: { gold: 1500 },
    progress: themedCollection(isPearlsAndPlunder),
    live: pearlsAndPlunderLive,
  },
  {
    id: 'theme-pearls-and-plunder-ur',
    bucket: 'theme',
    title: 'Seven Legends of the Sea',
    description: 'Own all 7 Pearls and Plunder UR cards.',
    reward: { gold: 850 },
    progress: themedCollection((card) => isPearlsAndPlunder(card) && card.rarity === 'ur'),
    live: pearlsAndPlunderLive,
  },
  {
    id: 'theme-pearls-and-plunder-pirates',
    bucket: 'theme',
    title: 'All Hands on Deck',
    description: 'Own every Pearls and Plunder Pirate.',
    reward: { gold: 400 },
    progress: themedCollection((card) => isPearlsAndPlunder(card) && card.subtypes.includes('Pirate')),
    live: pearlsAndPlunderLive,
  },
  {
    id: 'theme-pearls-and-plunder-draconic',
    bucket: 'theme',
    title: 'The Dragon Court',
    description: 'Own every Pearls and Plunder Draconic card.',
    reward: { gold: 400 },
    progress: themedCollection((card) => isPearlsAndPlunder(card) && card.subtypes.includes('Draconic')),
    live: pearlsAndPlunderLive,
  },
  {
    id: 'theme-brass-court-25',
    bucket: 'theme',
    title: 'Through the Main Gate',
    description: 'Own 25% of The Brass Court cards.',
    reward: { gold: 200 },
    progress: themedCollection(isBrassCourt, 0.25),
    live: brassCourtLive,
  },
  {
    id: 'theme-brass-court-50',
    bucket: 'theme',
    title: 'Half the Exhibits',
    description: 'Own 50% of The Brass Court cards.',
    reward: { gold: 400 },
    progress: themedCollection(isBrassCourt, 0.5),
    live: brassCourtLive,
  },
  {
    id: 'theme-brass-court-complete',
    bucket: 'theme',
    title: 'The Brass Court Complete',
    description: 'Own every card in The Brass Court.',
    reward: { gold: 2500 },
    progress: themedCollection(isBrassCourt),
    live: brassCourtLive,
  },
  {
    id: 'theme-brass-court-ur',
    bucket: 'theme',
    title: 'Thirteen Grand Prizes',
    description: 'Own all 13 UR cards in The Brass Court.',
    reward: { gold: 1650 },
    progress: themedCollection((card) => isBrassCourt(card) && card.rarity === 'ur'),
    live: brassCourtLive,
  },
  {
    id: 'theme-brass-court-full-steam',
    bucket: 'theme',
    title: 'Under Full Steam',
    description: 'Own every Full Steam card in The Brass Court.',
    reward: { gold: 500 },
    progress: themedCollection((card) => isBrassCourt(card) && cardMechanics(card).includes('fullSteam')),
    live: brassCourtLive,
  },
  {
    id: 'theme-brass-court-salvage',
    bucket: 'theme',
    title: 'Nothing Wasted',
    description: 'Own every Salvage card in The Brass Court.',
    reward: { gold: 450 },
    progress: themedCollection((card) => isBrassCourt(card) && cardMechanics(card).includes('salvage')),
    live: brassCourtLive,
  },
  {
    id: 'theme-brass-court-rigs',
    bucket: 'theme',
    title: 'Fully Fitted',
    description: 'Own every rig in The Brass Court.',
    reward: { gold: 400 },
    progress: themedCollection((card) => isBrassCourt(card) && card.rig !== undefined),
    live: brassCourtLive,
  },
  {
    id: 'theme-brass-court-around-the-world',
    bucket: 'theme',
    title: 'Around the World',
    description: 'Own Nellie Bly and Phileas Fogg.',
    reward: { gold: 250 },
    progress: themedCollection((card) => card.id === 'bc-nellie-bly' || card.id === 'bc-phileas-fogg'),
    live: brassCourtLive,
  },
  {
    id: 'theme-broken-sky-25',
    bucket: 'theme',
    title: 'A Crack over the Capital',
    description: 'Own 25% of The Broken Sky cards.',
    reward: { gold: 200 },
    progress: themedCollection(isBrokenSky, 0.25),
    live: brokenSkyLive,
  },
  {
    id: 'theme-broken-sky-50',
    bucket: 'theme',
    title: 'Half the Court',
    description: 'Own 50% of The Broken Sky cards.',
    reward: { gold: 400 },
    progress: themedCollection(isBrokenSky, 0.5),
    live: brokenSkyLive,
  },
  {
    id: 'theme-broken-sky-complete',
    bucket: 'theme',
    title: 'The Broken Sky Complete',
    description: 'Own every card in The Broken Sky.',
    reward: { gold: 1500 },
    progress: themedCollection(isBrokenSky),
    live: brokenSkyLive,
  },
  {
    id: 'theme-broken-sky-ur',
    bucket: 'theme',
    title: 'Audience with the Jade Emperor',
    description: 'Own all 7 UR cards in The Broken Sky.',
    reward: { gold: 850 },
    progress: themedCollection((card) => isBrokenSky(card) && card.rarity === 'ur'),
    live: brokenSkyLive,
  },
  {
    id: 'theme-broken-sky-promote',
    bucket: 'theme',
    title: 'Twenty-Two Promotions',
    description: 'Own every Promote card in The Broken Sky.',
    reward: { gold: 450 },
    progress: themedCollection((card) => isBrokenSky(card) && card.promote !== undefined),
    live: brokenSkyLive,
  },
  {
    id: 'theme-broken-sky-downfall',
    bucket: 'theme',
    title: 'Eighteen Falls from Power',
    description: 'Own every Downfall card in The Broken Sky.',
    reward: { gold: 400 },
    progress: themedCollection((card) => isBrokenSky(card) && card.downfall !== undefined),
    live: brokenSkyLive,
  },
  {
    id: 'first-win',
    bucket: 'mastery',
    title: 'First Duel Won',
    description: 'Win any duel.',
    reward: { gold: 75 },
    progress: (save) => ({ current: save.stats.wins, target: 1 }),
  },
  {
    id: 'ten-wins',
    bucket: 'mastery',
    title: 'Seasoned Duelist',
    description: 'Win 10 duels.',
    reward: { gold: 150 },
    progress: (save) => ({ current: save.stats.wins, target: 10 }),
  },
  {
    id: 'hard-win',
    bucket: 'mastery',
    title: 'Hard Lesson',
    description: 'Win a practice duel on Hard or above.',
    reward: { gold: 150 },
    progress: (save) => {
      const { hard, expert, master } = save.stats.byDifficulty;
      return { current: hard.w + expert.w + master.w, target: 1 };
    },
  },
  {
    id: 'gauntlet-clear',
    bucket: 'mastery',
    title: 'Gauntlet Cleared',
    description: 'Clear the full Avatar Gauntlet.',
    reward: { gold: 400, cosmeticIds: ['back-reward-gauntlet'] },
    progress: (save) => ({ current: save.gauntlet.completions, target: 1 }),
  },
  // Limited run-history goals (1.2, reserved since road-to-1.0). Schema-free:
  // they read limited.history / bestDraftWins. History is a 20-entry FIFO, so
  // counting goals keep targets well under the cap; unlocks latch permanently
  // in save.achievements.unlocked even after old runs roll off.
  {
    id: 'draft-first-run',
    bucket: 'mastery',
    title: 'Table Sat',
    description: 'Complete a draft run.',
    reward: { gold: 100 },
    progress: (save) => ({
      current: save.limited.history.filter((h) => h.mode === 'draft').length,
      target: 1,
    }),
  },
  {
    id: 'draft-five-runs',
    bucket: 'mastery',
    title: 'Draft Regular',
    description: 'Complete 5 draft runs.',
    reward: { gold: 200 },
    progress: (save) => ({
      current: save.limited.history.filter((h) => h.mode === 'draft').length,
      target: 5,
    }),
  },
  {
    id: 'draft-clean-sweep',
    bucket: 'mastery',
    title: 'Clean Sweep',
    description: 'Win all three matches of a draft run.',
    reward: { gold: 300 },
    progress: (save) => ({ current: save.limited.bestDraftWins, target: LIMITED_MATCHES }),
  },
  {
    id: 'draft-premium-run',
    bucket: 'mastery',
    title: 'Premium Keeps',
    description: 'Complete a Premium Draft run; the picks are yours.',
    reward: { gold: 150 },
    progress: (save) => ({
      current: save.limited.history.filter((h) => h.mode === 'draft' && h.premium === true).length,
      target: 1,
    }),
  },
  {
    id: 'gauntlet-clear-mono',
    bucket: 'theme',
    title: 'One Banner Gauntlet',
    description: 'Clear the Avatar Gauntlet with a mono-color deck.',
    reward: { gold: 500 },
    progress: (save) => ({ current: save.gauntlet.clearStyles.monoColor, target: 1 }),
  },
  {
    id: 'gauntlet-clear-dual',
    bucket: 'theme',
    title: 'Two Banner Gauntlet',
    description: 'Clear the Avatar Gauntlet with a two-color deck.',
    reward: { gold: 500 },
    progress: (save) => ({ current: save.gauntlet.clearStyles.dualColor, target: 1 }),
  },
  // Story endless (owner ruling E4, 2026-10-16): three goals for the deepest
  // loop cleared with any heroine. Hidden until Story Mode is live.
  ...([3, 5, 10] as const).map((loop, i): AchievementDef => ({
    id: `story-endless-loop-${loop}`,
    bucket: 'mastery',
    title: ['Three Loops Deep', 'Five Loops Deep', 'Ten Loops Deep'][i],
    description: `Clear loop ${loop} in Endless.`,
    reward: { gold: [150, 300, 600][i] },
    progress: (save) => ({ current: Math.max(0, ...Object.values(save.story.endless.bestLoop)), target: loop }),
    live: () => FEATURES.storyLive,
  })),
  ...PLAY_GOALS,
  {
    id: 'theme-base-25',
    bucket: 'theme',
    title: 'Base Set Begun',
    description: 'Own 25% of Base Set cards.',
    reward: { gold: 200 },
    progress: themedCollection(isBaseSet, 0.25),
  },
  {
    id: 'theme-base-50',
    bucket: 'theme',
    title: 'Half the Base Set',
    description: 'Own 50% of Base Set cards.',
    reward: { gold: 400 },
    progress: themedCollection(isBaseSet, 0.5),
  },
  {
    id: 'theme-base-complete',
    bucket: 'theme',
    title: 'Base Set Complete',
    description: 'Own every Base Set card.',
    reward: { gold: 2130 },
    progress: themedCollection(isBaseSet),
  },
  ...SET_WIN_GOALS,
  {
    id: 'packs-10',
    bucket: 'economy',
    title: 'Pack Regular',
    description: 'Open 10 packs.',
    reward: { gold: 100 },
    progress: (save) => ({ current: save.stats.packsOpened, target: 10 }),
  },
  {
    id: 'packs-25',
    bucket: 'economy',
    title: 'Booster Habit',
    description: 'Open 25 packs.',
    reward: { gold: 200 },
    progress: (save) => ({ current: save.stats.packsOpened, target: 25 }),
  },
  {
    id: 'packs-100',
    bucket: 'economy',
    title: 'Box Breaker',
    description: 'Open 100 packs.',
    reward: { gold: 500 },
    progress: (save) => ({ current: save.stats.packsOpened, target: 100 }),
  },
  ...PACK_GOALS,
] as const;

const DEFS_BY_ID = new Map(ACHIEVEMENTS.map((def) => [def.id, def]));

function uniqueKnown(ids: readonly string[]): string[] {
  const out: string[] = [];
  for (const id of ids) {
    if (!DEFS_BY_ID.has(id)) continue;
    if (!out.includes(id)) out.push(id);
  }
  return out;
}

export function evaluateAchievements(save: SaveData, db: CardDb): AchievementStatus[] {
  const completion = collectionCompletion(collectibleCards(db), save);
  const unlocked = new Set(save.achievements.unlocked);
  const claimed = new Set(save.achievements.claimed);
  return ACHIEVEMENTS.filter((def) => def.live?.() ?? true).map((def) => {
    const progress = def.progress(save, db, completion);
    const current = Math.max(0, progress.current);
    const target = Math.max(1, progress.target);
    return {
      def,
      current,
      target,
      percent: Math.min(1, current / target),
      unlocked: unlocked.has(def.id) || current >= target,
      claimed: claimed.has(def.id),
    };
  });
}

/**
 * Recompute satisfied achievements from durable save + card-db state. This is
 * called at durable UI mutation checkpoints rather than persisted as
 * incremental counters, so every feature evaluates the same saved state.
 */
export function syncAchievements(save: SaveData, db: CardDb): string[] {
  save.achievements.unlocked = uniqueKnown(save.achievements.unlocked);
  save.achievements.claimed = uniqueKnown(save.achievements.claimed).filter((id) =>
    save.achievements.unlocked.includes(id),
  );

  // A goal claimed before it carried a card back or playmat gives it now.
  for (const id of save.achievements.claimed) grantCosmetics(save, DEFS_BY_ID.get(id)?.reward.cosmeticIds);

  const before = new Set(save.achievements.unlocked);
  const newly: string[] = [];
  for (const status of evaluateAchievements(save, db)) {
    if (!status.unlocked || before.has(status.def.id)) continue;
    save.achievements.unlocked.push(status.def.id);
    before.add(status.def.id);
    newly.push(status.def.id);
  }
  return newly;
}

export function claimAchievement(save: SaveData, id: string): ClaimResult {
  const def = DEFS_BY_ID.get(id);
  if (!def) return { ok: false, gold: 0, reason: 'unknown' };
  return claimAchievementDefinition(save, def);
}

/** Definition-level seam keeps reward plumbing directly testable without
 * adding a synthetic achievement to the shipped catalog. */
export function claimAchievementDefinition(save: SaveData, def: AchievementDef): ClaimResult {
  if (!save.achievements.unlocked.includes(def.id)) return { ok: false, gold: 0, reason: 'locked' };
  if (save.achievements.claimed.includes(def.id)) return { ok: false, gold: 0, reason: 'claimed' };
  save.achievements.claimed.push(def.id);
  save.gold += def.reward.gold;
  grantCosmetics(save, def.reward.cosmeticIds);
  return { ok: true, gold: def.reward.gold };
}

function grantCosmetics(save: SaveData, ids: readonly string[] = []): void {
  for (const id of ids) {
    if (cosmeticById(id) && !save.cosmetics.owned.includes(id)) save.cosmetics.owned.push(id);
  }
}

export function claimAllAchievements(save: SaveData): { ids: string[]; gold: number } {
  const ids: string[] = [];
  let gold = 0;
  for (const def of ACHIEVEMENTS) {
    const result = claimAchievement(save, def.id);
    if (!result.ok) continue;
    ids.push(def.id);
    gold += result.gold;
  }
  return { ids, gold };
}
