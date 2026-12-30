import { describe, expect, it } from 'vitest';
import { CARD_DB } from '../../src/data/catalog';
import { FEATURES } from '../../src/config/features';
import type { CardDb, CardDef } from '../../src/engine/types';
import {
  claimAchievement,
  claimAchievementDefinition,
  claimAllAchievements,
  evaluateAchievements,
  syncAchievements,
  type AchievementDef,
} from '../../src/meta/Achievements';
import { addCard, craftCard } from '../../src/meta/Collection';
import { CARD_BACKS } from '../../src/meta/cosmetics';
import { collectiblePool } from '../../src/meta/collectionFilter';
import { cardMechanics } from '../../src/data/glossary';
import { DARLINGS_PRECONS } from '../../src/data/darlingsPrecons';
import { DROWNED_DEEP_SET, DUAT_SET, FIRST_DAWN_SET, isLiveSet, STARBORNE_SET } from '../../src/data/liveness';
import { SET_IDS } from '../../src/data/setTitles';
import { freshSave } from '../../src/meta/SaveManager';
import { variantKey } from '../../src/meta/variants';

function card(id: string, over: Partial<CardDef> = {}): CardDef {
  return {
    id,
    name: id,
    types: ['creature'],
    subtypes: [],
    colors: ['G'],
    rarity: 'c',
    cost: { generic: 1, pips: { G: 1 } },
    attack: 1,
    defense: 1,
    ...over,
  };
}

const DB: CardDb = Object.freeze({
  green_a: card('green_a', { colors: ['G'] }),
  green_b: card('green_b', { colors: ['G'], rarity: 'r' }),
  white_a: card('white_a', { colors: ['W'] }),
  blue_a: card('blue_a', { colors: ['U'] }),
  black_a: card('black_a', { colors: ['B'] }),
  red_a: card('red_a', { colors: ['R'] }),
  multicolor: card('multicolor', { colors: ['W', 'U'], rarity: 'sr' }),
  relic: card('relic', {
    types: ['artifact'],
    colors: [],
    cost: { generic: 2, pips: {} },
    attack: undefined,
    defense: undefined,
  }),
  forest: card('forest', {
    types: ['land'],
    supertypes: ['basic'],
    colors: [],
    cost: undefined,
    attack: undefined,
    defense: undefined,
  }),
  token: card('token', { token: true }),
});

const LEADER_DB: CardDb = Object.freeze({
  ...DB,
  'tk-wei-caocao': card('tk-wei-caocao', { colors: ['B', 'R'], rarity: 'ur' }),
  'tk-shu-liubei': card('tk-shu-liubei', { colors: ['G', 'W'], rarity: 'ur' }),
  'tk-wu-sunquan': card('tk-wu-sunquan', { colors: ['U', 'R'], rarity: 'ur' }),
});

const GREEK_COURT = [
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

const BEAST_COUNCIL = ['bk-packmother', 'bk-kitsune-matriarch', 'bk-wolfqueen'] as const;

const RAGNAROK_COURT = [
  'rg-hel',
  'rg-freya',
  'rg-fenrir',
  'rg-brunhild',
  'rg-norns',
  'rg-angrboda',
  'rg-skadi',
  'rg-idun',
] as const;

const CELTIC_FAE_IDS = Object.values(CARD_DB)
  .filter((entry) => collectiblePool([entry]).length > 0)
  .filter((entry) => entry.set === 'celtic-fae')
  .map((entry) => entry.id);
const CELTIC_FAE_SOVEREIGNS = [
  'cf-morrigan-black-wing',
  'cf-titania-silver-court',
  'cf-aine-sunlit-bargain',
  'cf-nimue-before-the-lake',
] as const;
const CELTIC_FAE_SSR_COURT = [
  'cf-badb-cathas-warning',
  'cf-selkie-tide-queen',
  'cf-balor-evil-eye',
  'cf-wild-hunt-matriarch',
  'cf-cauldron-of-dagda',
] as const;
const CELTIC_FAE_SELKIES = ['cf-selkie-tide-queen', 'cf-moon-pool-selkie', 'cf-selkie-runner'] as const;
const CELTIC_FAE_RAVENS = ['cf-raven-torc-envoy', 'cf-omen-raven'] as const;
const CELTIC_FAE_REDCAPS = ['cf-redcap-blood-host', 'cf-redcap-skirmisher'] as const;

const CELTIC_FAE_GOALS = [
  { id: 'theme-celtic-fae-25', ids: CELTIC_FAE_IDS.slice(0, Math.ceil(CELTIC_FAE_IDS.length * 0.25)) },
  { id: 'theme-celtic-fae-50', ids: CELTIC_FAE_IDS.slice(0, Math.ceil(CELTIC_FAE_IDS.length * 0.5)) },
  { id: 'theme-celtic-fae-complete', ids: CELTIC_FAE_IDS },
  { id: 'theme-celtic-fae-court-sovereigns', ids: CELTIC_FAE_SOVEREIGNS },
  { id: 'theme-celtic-fae-ssr-court', ids: CELTIC_FAE_SSR_COURT },
  { id: 'theme-celtic-fae-selkies', ids: CELTIC_FAE_SELKIES },
  { id: 'theme-celtic-fae-ravens', ids: CELTIC_FAE_RAVENS },
  { id: 'theme-celtic-fae-redcaps', ids: CELTIC_FAE_REDCAPS },
] as const;

const GOTHIC_MONSTERS_IDS = Object.values(CARD_DB)
  .filter((entry) => collectiblePool([entry]).length > 0)
  .filter((entry) => entry.set === 'gothic-monsters')
  .map((entry) => entry.id);
const GOTHIC_MONSTERS_HEADLINERS = [
  'gm-carmilla-crimson-host',
  'gm-bride-storm-crowned',
  'gm-luna-wolf-matriarch',
  'gm-lenore-velvet-saint',
] as const;
const GOTHIC_MONSTERS_DREADED = GOTHIC_MONSTERS_IDS.filter((id) => CARD_DB[id].keywords?.includes('dreaded'));
const GOTHIC_MONSTERS_EMPOWERED = GOTHIC_MONSTERS_IDS.filter((id) => CARD_DB[id].empower !== undefined);
const GOTHIC_MONSTERS_VAMPIRES = GOTHIC_MONSTERS_IDS.filter((id) => CARD_DB[id].subtypes.includes('Vampire'));
const GOTHIC_MONSTERS_GOALS = [
  { id: 'theme-gothic-monsters-25', ids: GOTHIC_MONSTERS_IDS.slice(0, Math.ceil(GOTHIC_MONSTERS_IDS.length * 0.25)) },
  { id: 'theme-gothic-monsters-50', ids: GOTHIC_MONSTERS_IDS.slice(0, Math.ceil(GOTHIC_MONSTERS_IDS.length * 0.5)) },
  { id: 'theme-gothic-monsters-complete', ids: GOTHIC_MONSTERS_IDS },
  { id: 'theme-gothic-monsters-headliners', ids: GOTHIC_MONSTERS_HEADLINERS },
  { id: 'theme-gothic-monsters-dreaded', ids: GOTHIC_MONSTERS_DREADED },
  { id: 'theme-gothic-monsters-empowered', ids: GOTHIC_MONSTERS_EMPOWERED },
  { id: 'theme-gothic-monsters-vampires', ids: GOTHIC_MONSTERS_VAMPIRES },
] as const;
const DARK_TALES_IDS = Object.values(CARD_DB)
  .filter((entry) => collectiblePool([entry]).length > 0)
  .filter((entry) => entry.set === 'dark-tales')
  .map((entry) => entry.id);
// Mirrors src/meta/Achievements.ts; the companion wave's two UR joined when it
// went live (2026-08-22), widening the goal from 5 to 7.
const DARK_TALES_HEADLINERS = [
  'dt-glass-coffin-queen',
  'dt-abyssal-songstress',
  'dt-thorn-palace-heiress',
  'dt-midnight-glass-runner',
  'dt-ice-crown-sovereign',
  'dt-swan-lake-sovereign',
  'dt-sea-witch-of-the-drowned-bargain',
] as const;
const DARK_TALES_GOALS = [
  { id: 'theme-dark-tales-25', ids: DARK_TALES_IDS.slice(0, Math.ceil(DARK_TALES_IDS.length * 0.25)) },
  { id: 'theme-dark-tales-50', ids: DARK_TALES_IDS.slice(0, Math.ceil(DARK_TALES_IDS.length * 0.5)) },
  { id: 'theme-dark-tales-complete', ids: DARK_TALES_IDS },
  { id: 'theme-dark-tales-headliners', ids: DARK_TALES_HEADLINERS },
  { id: 'theme-dark-tales-skim', ids: DARK_TALES_IDS.filter((id) => CARD_DB[id].skim !== undefined) },
  { id: 'theme-dark-tales-retell', ids: DARK_TALES_IDS.filter((id) => CARD_DB[id].retell !== undefined) },
  { id: 'theme-dark-tales-mermaids', ids: DARK_TALES_IDS.filter((id) => CARD_DB[id].subtypes.includes('Mermaid')) },
  { id: 'theme-dark-tales-bloodoath', ids: DARK_TALES_IDS.filter((id) => CARD_DB[id].keywords?.includes('bloodoath')) },
] as const;
// 2026-08-21: live Duat roster pins for the schema-free achievement wave.
const SANDS_OF_THE_DUAT_IDS = Object.values(CARD_DB)
  .filter((entry) => collectiblePool([entry]).length > 0)
  .filter((entry) => entry.set === DUAT_SET)
  .map((entry) => entry.id);
const SANDS_OF_THE_DUAT_UR = SANDS_OF_THE_DUAT_IDS.filter((id) => CARD_DB[id].rarity === 'ur');
const SANDS_OF_THE_DUAT_NINE_LIVES = SANDS_OF_THE_DUAT_IDS.filter((id) => CARD_DB[id].nineLives === true);
const SANDS_OF_THE_DUAT_GOALS = [
  { id: 'theme-sands-of-the-duat-complete', ids: SANDS_OF_THE_DUAT_IDS },
  { id: 'theme-sands-of-the-duat-ur', ids: SANDS_OF_THE_DUAT_UR },
  { id: 'theme-sands-of-the-duat-nine-lives', ids: SANDS_OF_THE_DUAT_NINE_LIVES },
  { id: 'theme-sands-of-the-duat-rite', ids: SANDS_OF_THE_DUAT_IDS.filter((id) => CARD_DB[id].rite !== undefined) },
  { id: 'theme-sands-of-the-duat-preserve', ids: SANDS_OF_THE_DUAT_IDS.filter((id) => CARD_DB[id].preserve !== undefined) },
  { id: 'theme-sands-of-the-duat-bastet', ids: SANDS_OF_THE_DUAT_IDS.filter((id) => CARD_DB[id].subtypes.includes('Bastet')) },
] as const;
// Starborne and Drowned Deep goals (1.8.1). Every list is derived from the live
// card data, the UR lists from rarity, so a hand-typed list in the catalog that
// drifts from the cards fails here.
function liveSetIds(set: string): string[] {
  return Object.values(CARD_DB)
    .filter((entry) => collectiblePool([entry]).length > 0)
    .filter((entry) => entry.set === set)
    .map((entry) => entry.id);
}
const STARBORNE_IDS = liveSetIds(STARBORNE_SET);
const STARBORNE_GOALS = [
  { id: 'theme-starborne-25', ids: STARBORNE_IDS.slice(0, Math.ceil(STARBORNE_IDS.length * 0.25)) },
  { id: 'theme-starborne-50', ids: STARBORNE_IDS.slice(0, Math.ceil(STARBORNE_IDS.length * 0.5)) },
  { id: 'theme-starborne-complete', ids: STARBORNE_IDS },
  { id: 'theme-starborne-ur', ids: STARBORNE_IDS.filter((id) => CARD_DB[id].rarity === 'ur') },
  { id: 'theme-starborne-propagate', ids: STARBORNE_IDS.filter((id) => cardMechanics(CARD_DB[id]).includes('propagate')) },
  { id: 'theme-starborne-marks', ids: STARBORNE_IDS.filter((id) => cardMechanics(CARD_DB[id]).includes('mark')) },
  { id: 'theme-starborne-starships', ids: STARBORNE_IDS.filter((id) => CARD_DB[id].subtypes.includes('Starship')) },
] as const;
const DROWNED_DEEP_IDS = liveSetIds(DROWNED_DEEP_SET);
const DROWNED_DEEP_GOALS = [
  { id: 'theme-drowned-deep-25', ids: DROWNED_DEEP_IDS.slice(0, Math.ceil(DROWNED_DEEP_IDS.length * 0.25)) },
  { id: 'theme-drowned-deep-50', ids: DROWNED_DEEP_IDS.slice(0, Math.ceil(DROWNED_DEEP_IDS.length * 0.5)) },
  { id: 'theme-drowned-deep-complete', ids: DROWNED_DEEP_IDS },
  { id: 'theme-drowned-deep-ur', ids: DROWNED_DEEP_IDS.filter((id) => CARD_DB[id].rarity === 'ur') },
  { id: 'theme-drowned-deep-whispers', ids: DROWNED_DEEP_IDS.filter((id) => CARD_DB[id].whispers !== undefined) },
  { id: 'theme-drowned-deep-tithe', ids: DROWNED_DEEP_IDS.filter((id) => CARD_DB[id].tithe !== undefined) },
  { id: 'theme-drowned-deep-duty', ids: DROWNED_DEEP_IDS.filter((id) => CARD_DB[id].activated !== undefined) },
  { id: 'theme-drowned-deep-wardens', ids: DROWNED_DEEP_IDS.filter((id) => CARD_DB[id].subtypes.includes('Warden')) },
] as const;
const FIRST_DAWN_IDS = liveSetIds(FIRST_DAWN_SET);
const FIRST_DAWN_GOALS = [
  { id: 'theme-first-dawn-25', ids: FIRST_DAWN_IDS.slice(0, Math.ceil(FIRST_DAWN_IDS.length * 0.25)) },
  { id: 'theme-first-dawn-50', ids: FIRST_DAWN_IDS.slice(0, Math.ceil(FIRST_DAWN_IDS.length * 0.5)) },
  { id: 'theme-first-dawn-complete', ids: FIRST_DAWN_IDS },
  { id: 'theme-first-dawn-ur', ids: FIRST_DAWN_IDS.filter((id) => CARD_DB[id].rarity === 'ur') },
  { id: 'theme-first-dawn-hunt', ids: FIRST_DAWN_IDS.filter((id) => cardMechanics(CARD_DB[id]).includes('hunt')) },
  { id: 'theme-first-dawn-provoked', ids: FIRST_DAWN_IDS.filter((id) => cardMechanics(CARD_DB[id]).includes('provoked')) },
] as const;
const RAINBOW_FRAME = variantKey({ frame: 'rainbow', holo: 'none', fullArt: false });

const THEME_DB: CardDb = Object.freeze({
  ...DB,
  ...Object.fromEntries(GREEK_COURT.map((id) => [id, card(id, { subtypes: ['Olympian', 'God'], rarity: 'ur' })])),
  ...Object.fromEntries(BEAST_COUNCIL.map((id) => [id, card(id, { subtypes: ['Beastkin'], rarity: 'ssr' })])),
  'rg-hel': card('rg-hel', { set: 'ragnarok', subtypes: ['Aesir', 'God'], rarity: 'ur' }),
  'rg-freya': card('rg-freya', { set: 'ragnarok', subtypes: ['Vanir', 'God'], rarity: 'ur' }),
  'rg-fenrir': card('rg-fenrir', { set: 'ragnarok', subtypes: ['Wolf', 'Jotun'], rarity: 'ur' }),
  'rg-brunhild': card('rg-brunhild', { set: 'ragnarok', subtypes: ['Valkyrie', 'Shieldmaiden'], rarity: 'ssr' }),
  'rg-norns': card('rg-norns', { set: 'ragnarok', subtypes: ['Norn'], rarity: 'ssr' }),
  'rg-angrboda': card('rg-angrboda', { set: 'ragnarok', subtypes: ['Jotun'], rarity: 'ssr' }),
  'rg-skadi': card('rg-skadi', { set: 'ragnarok', subtypes: ['Jotun', 'Warrior'], rarity: 'ssr' }),
  'rg-idun': card('rg-idun', { set: 'ragnarok', subtypes: ['Vanir'], rarity: 'sr' }),
  'rg-valkyrie-captain': card('rg-valkyrie-captain', { set: 'ragnarok', subtypes: ['Valkyrie'], rarity: 'sr' }),
  'rg-draugr-jarl': card('rg-draugr-jarl', { set: 'ragnarok', subtypes: ['Draugr'], rarity: 'sr' }),
  'rg-hels-handmaiden': card('rg-hels-handmaiden', { set: 'ragnarok', subtypes: ['Draugr'], rarity: 'r' }),
  'rg-jotun-earthshaker': card('rg-jotun-earthshaker', { set: 'ragnarok', subtypes: ['Jotun'], rarity: 'sr' }),
});

function status(id: string, save = freshSave(0), db = DB) {
  return evaluateAchievements(save, db).find((entry) => entry.def.id === id)!;
}

describe('achievements', () => {
  it('syncs newly satisfied collection achievements without duplicating ids', () => {
    const save = freshSave(0);
    save.collection = { green_a: 1, green_b: 1, white_a: 1, blue_a: 1 };

    expect(status('collection-50', save)).toMatchObject({
      current: 4,
      target: 4,
      unlocked: true,
      claimed: false,
    });
    expect(syncAchievements(save, DB)).toContain('collection-50');
    expect(syncAchievements(save, DB)).toEqual([]);
    expect(save.achievements.unlocked.filter((id) => id === 'collection-50')).toHaveLength(1);
  });

  it('tracks color-completion and variant chase achievements from durable collection data', () => {
    const save = freshSave(0);
    save.collection = { green_a: 1, green_b: 1, black_a: 2 };
    save.collectionVariants.black_a = {
      [variantKey({ frame: 'black', holo: 'none', fullArt: false })]: 1,
      [variantKey({ frame: 'white', holo: 'void', fullArt: false })]: 1,
    };

    const newly = syncAchievements(save, DB);

    expect(newly).toEqual(expect.arrayContaining(['complete-green', 'variant-black-frame', 'variant-void-holo']));
    expect(status('complete-green', save)).toMatchObject({ current: 2, target: 2, unlocked: true });
    expect(status('variant-first-special', save)).toMatchObject({ current: 1, target: 1, unlocked: true });
  });

  it('tracks RoTK leader themed tiers including rainbow borders', () => {
    const save = freshSave(0);
    save.collection = {
      'tk-wei-caocao': 1,
      'tk-shu-liubei': 1,
      'tk-wu-sunquan': 1,
    };
    save.collectionVariants = {
      'tk-wei-caocao': { [variantKey({ frame: 'white', holo: 'none', fullArt: false })]: 1 },
      'tk-shu-liubei': { [variantKey({ frame: 'white', holo: 'none', fullArt: false })]: 1 },
      'tk-wu-sunquan': { [variantKey({ frame: 'white', holo: 'none', fullArt: false })]: 1 },
    };

    expect(evaluateAchievements(save, LEADER_DB).find((entry) => entry.def.id === 'theme-rotk-three-lords')).toMatchObject({
      current: 3,
      target: 3,
      unlocked: true,
    });
    expect(evaluateAchievements(save, LEADER_DB).find((entry) => entry.def.id === 'theme-rotk-three-lords-rainbow')).toMatchObject({
      current: 0,
      target: 3,
      unlocked: false,
    });

    save.collectionVariants = {
      'tk-wei-caocao': { [variantKey({ frame: 'rainbow', holo: 'none', fullArt: false })]: 1 },
      'tk-shu-liubei': { [variantKey({ frame: 'rainbow', holo: 'none', fullArt: false })]: 1 },
      'tk-wu-sunquan': { [variantKey({ frame: 'rainbow', holo: 'none', fullArt: false })]: 1 },
    };

    const newly = syncAchievements(save, LEADER_DB);
    expect(newly).toEqual(
      expect.arrayContaining([
        'theme-rotk-three-lords',
        'theme-rotk-three-lords-special',
        'theme-rotk-three-lords-rainbow',
      ]),
    );
  });

  it('tracks Greek and Beastkin archetype tiers including rainbow borders', () => {
    const save = freshSave(0);
    save.collection = Object.fromEntries([...GREEK_COURT, ...BEAST_COUNCIL].map((id) => [id, 1]));
    save.collectionVariants = Object.fromEntries(
      [...GREEK_COURT, ...BEAST_COUNCIL].map((id) => [id, { [variantKey({ frame: 'white', holo: 'none', fullArt: false })]: 1 }]),
    );

    expect(status('theme-greek-olympian-court', save, THEME_DB)).toMatchObject({
      current: GREEK_COURT.length,
      target: GREEK_COURT.length,
      unlocked: true,
    });
    expect(status('theme-beastkin-pack-council', save, THEME_DB)).toMatchObject({
      current: BEAST_COUNCIL.length,
      target: BEAST_COUNCIL.length,
      unlocked: true,
    });
    expect(status('theme-greek-olympian-court-rainbow', save, THEME_DB)).toMatchObject({
      current: 0,
      target: GREEK_COURT.length,
      unlocked: false,
    });

    save.collectionVariants = Object.fromEntries(
      [...GREEK_COURT, ...BEAST_COUNCIL].map((id) => [id, { [variantKey({ frame: 'rainbow', holo: 'none', fullArt: false })]: 1 }]),
    );

    const newly = syncAchievements(save, THEME_DB);
    expect(newly).toEqual(
      expect.arrayContaining([
        'theme-greek-olympian-court-special',
        'theme-greek-olympian-court-rainbow',
        'theme-beastkin-pack-council-special',
        'theme-beastkin-pack-council-rainbow',
      ]),
    );
  });

  it('scales Ragnarök achievements by set size and tracks its sub-archetypes', () => {
    const save = freshSave(0);
    const ragnarokIds = Object.values(THEME_DB)
      .filter((entry) => entry.set === 'ragnarok')
      .map((entry) => entry.id);
    save.collection = Object.fromEntries(ragnarokIds.slice(0, Math.ceil(ragnarokIds.length * 0.5)).map((id) => [id, 1]));

    expect(status('theme-ragnarok-25', save, THEME_DB)).toMatchObject({ target: 3, unlocked: true });
    expect(status('theme-ragnarok-50', save, THEME_DB)).toMatchObject({ target: 6, unlocked: true });
    expect(status('theme-ragnarok-complete', save, THEME_DB)).toMatchObject({ target: 12, unlocked: false });

    save.collection = Object.fromEntries(ragnarokIds.map((id) => [id, 1]));
    const statuses = evaluateAchievements(save, THEME_DB);
    const unlocked = statuses.filter((entry) => entry.unlocked).map((entry) => entry.def.id);

    expect(unlocked).toEqual(
      expect.arrayContaining([
        'theme-ragnarok-complete',
        'theme-ragnarok-twilight-court',
        'theme-ragnarok-valkyries',
        'theme-ragnarok-draugr',
        'theme-ragnarok-jotun-wolves',
      ]),
    );
  });

  it('tracks Ragnarök headline special and rainbow tiers', () => {
    const save = freshSave(0);
    save.collection = Object.fromEntries(RAGNAROK_COURT.map((id) => [id, 1]));
    save.collectionVariants = Object.fromEntries(
      RAGNAROK_COURT.map((id) => [id, { [variantKey({ frame: 'gold', holo: 'none', fullArt: false })]: 1 }]),
    );

    expect(status('theme-ragnarok-twilight-court-special', save, THEME_DB)).toMatchObject({
      current: RAGNAROK_COURT.length,
      target: RAGNAROK_COURT.length,
      unlocked: true,
    });
    expect(status('theme-ragnarok-twilight-court-rainbow', save, THEME_DB)).toMatchObject({
      current: 0,
      target: RAGNAROK_COURT.length,
      unlocked: false,
    });

    save.collectionVariants = Object.fromEntries(
      RAGNAROK_COURT.map((id) => [id, { [variantKey({ frame: 'rainbow', holo: 'none', fullArt: false })]: 1 }]),
    );

    expect(syncAchievements(save, THEME_DB)).toContain('theme-ragnarok-twilight-court-rainbow');
  });

  it('uses the active Celtic Fae pool and its intended court sub-archetype ids', () => {
    expect(CELTIC_FAE_IDS.filter((id) => CARD_DB[id].rarity === 'ssr')).toEqual(CELTIC_FAE_SSR_COURT);
    expect(CELTIC_FAE_IDS.filter((id) => CARD_DB[id].subtypes.includes('Selkie'))).toEqual(CELTIC_FAE_SELKIES);
    expect(CELTIC_FAE_IDS.filter((id) => CARD_DB[id].subtypes.includes('Raven'))).toEqual(CELTIC_FAE_RAVENS);
    expect(CELTIC_FAE_IDS.filter((id) => CARD_DB[id].subtypes.includes('Redcap'))).toEqual(CELTIC_FAE_REDCAPS);
  });

  for (const { id, ids } of CELTIC_FAE_GOALS) {
    it(`unlocks ${id} with exactly its qualifying Celtic Fae collection and locks one card short`, () => {
      const complete = freshSave(0);
      complete.collection = Object.fromEntries(ids.map((cardId) => [cardId, 1]));

      expect(status(id, complete, CARD_DB)).toMatchObject({
        current: ids.length,
        target: ids.length,
        unlocked: true,
      });
      expect(syncAchievements(complete, CARD_DB)).toContain(id);

      const oneShort = freshSave(0);
      oneShort.collection = Object.fromEntries(ids.slice(0, -1).map((cardId) => [cardId, 1]));

      expect(status(id, oneShort, CARD_DB)).toMatchObject({
        current: ids.length - 1,
        target: ids.length,
        unlocked: false,
      });
    });
  }

  it('keeps Celtic Fae achievement claims idempotent', () => {
    const save = freshSave(0);
    save.collection = Object.fromEntries(CELTIC_FAE_SOVEREIGNS.map((id) => [id, 1]));
    syncAchievements(save, CARD_DB);

    expect(claimAchievement(save, 'theme-celtic-fae-court-sovereigns')).toEqual({ ok: true, gold: 600 });
    expect(claimAchievement(save, 'theme-celtic-fae-court-sovereigns')).toEqual({
      ok: false,
      gold: 0,
      reason: 'claimed',
    });
  });

  it('tracks mono-color and dual-color tower clear achievements from gauntlet history', () => {
    const save = freshSave(0);
    save.gauntlet.clearStyles.monoColor = 1;

    expect(syncAchievements(save, DB)).toContain('gauntlet-clear-mono');
    expect(status('gauntlet-clear-mono', save)).toMatchObject({ current: 1, target: 1, unlocked: true });
    expect(status('gauntlet-clear-dual', save)).toMatchObject({ current: 0, target: 1, unlocked: false });
  });

  it('claims rewards once and refuses locked or unknown achievements', () => {
    const save = freshSave(0);
    save.stats.wins = 1;
    syncAchievements(save, DB);

    const first = claimAchievement(save, 'first-win');
    expect(first).toEqual({ ok: true, gold: 75 });
    expect(save.gold).toBe(75);
    expect(claimAchievement(save, 'first-win')).toEqual({ ok: false, gold: 0, reason: 'claimed' });
    expect(claimAchievement(save, 'packs-10')).toEqual({ ok: false, gold: 0, reason: 'locked' });
    expect(claimAchievement(save, 'missing')).toEqual({ ok: false, gold: 0, reason: 'unknown' });
  });

  it('grants a synthetic cosmetic reward once and ignores an unknown id', () => {
    const save = freshSave(0);
    const synthetic: AchievementDef = {
      id: 'synthetic-cosmetic',
      bucket: 'collection',
      title: 'Synthetic reward',
      description: 'Test-only reward plumbing.',
      reward: { gold: 0, cosmeticIds: [CARD_BACKS[1].id] },
      progress: () => ({ current: 1, target: 1 }),
    };
    save.achievements.unlocked = [synthetic.id];

    expect(claimAchievementDefinition(save, synthetic)).toEqual({ ok: true, gold: 0 });
    expect(save.cosmetics.owned).toEqual([CARD_BACKS[1].id]);
    expect(claimAchievementDefinition(save, synthetic)).toEqual({ ok: false, gold: 0, reason: 'claimed' });

    const unknown: AchievementDef = { ...synthetic, id: 'synthetic-unknown', reward: { gold: 0, cosmeticIds: ['not-real'] } };
    save.achievements.unlocked.push(unknown.id);
    expect(claimAchievementDefinition(save, unknown)).toEqual({ ok: true, gold: 0 });
    expect(save.cosmetics.owned).toEqual([CARD_BACKS[1].id]);
  });

  it('gives the card back to a player who claimed the goal before it carried one', () => {
    const save = freshSave(0);
    save.achievements.unlocked = ['gauntlet-clear'];
    save.achievements.claimed = ['gauntlet-clear'];
    const gold = save.gold;
    syncAchievements(save, CARD_DB);
    syncAchievements(save, CARD_DB);
    expect(save.cosmetics.owned).toEqual(['back-reward-gauntlet']);
    expect(save.gold).toBe(gold);
  });

  it('claimAll claims every unclaimed unlocked reward and leaves claimed rewards alone', () => {
    const save = freshSave(0);
    save.stats.wins = 10;
    // A win above Hard earns the Hard win too.
    save.stats.byDifficulty.master.w = 1;
    syncAchievements(save, DB);
    claimAchievement(save, 'first-win');
    const before = save.gold;

    const result = claimAllAchievements(save);

    expect(result.ids).toEqual(expect.arrayContaining(['ten-wins', 'hard-win']));
    expect(result.ids).not.toContain('first-win');
    expect(save.gold).toBe(before + result.gold);
    expect(claimAllAchievements(save)).toEqual({ ids: [], gold: 0 });
  });
});

describe('arthurian court achievements (1.2)', () => {
  it('tracks the Round Table and Crown Jewels named sets against the live catalog', () => {
    const save = freshSave(0);
    expect(status('theme-arthurian-round-table', save, CARD_DB)).toMatchObject({
      current: 0,
      target: 5,
      unlocked: false,
    });
    for (const id of [
      'ac-artoria-once-future',
      'ac-lancelot-moonlit-shame',
      'ac-gawain-noonblade',
      'ac-percival-clear-heart',
      'ac-galahad-silver-oath',
    ]) {
      save.collection[id] = 1;
    }
    expect(status('theme-arthurian-round-table', save, CARD_DB)).toMatchObject({ current: 5, unlocked: true });
    expect(status('theme-arthurian-crown-jewels', save, CARD_DB)).toMatchObject({ current: 1, target: 4 });
  });

  it('scopes the Quest and Champion Awakening cuts to the real set contents', () => {
    const save = freshSave(0);
    // Seven Quests and five awakening carriers ship in the set; the targets
    // derive from the catalog, so a future set change moves them honestly.
    expect(status('theme-arthurian-quests', save, CARD_DB).target).toBe(7);
    expect(status('theme-arthurian-champions', save, CARD_DB).target).toBe(5);
  });
});

describe('gothic monsters achievements (1.3)', () => {
  it('uses the active Gothic Monsters pool and the intended sub-archetypes', () => {
    expect(GOTHIC_MONSTERS_HEADLINERS.every((id) => CARD_DB[id]?.rarity === 'ur')).toBe(true);
  });

  for (const { id, ids } of GOTHIC_MONSTERS_GOALS) {
    it(`unlocks ${id} with exactly its qualifying Gothic Monsters collection and locks one card short`, () => {
      const complete = freshSave(0);
      complete.collection = Object.fromEntries(ids.map((cardId) => [cardId, 1]));

      expect(status(id, complete, CARD_DB)).toMatchObject({
        current: ids.length,
        target: ids.length,
        unlocked: true,
      });
      expect(syncAchievements(complete, CARD_DB)).toContain(id);

      const oneShort = freshSave(0);
      oneShort.collection = Object.fromEntries(ids.slice(0, -1).map((cardId) => [cardId, 1]));

      expect(status(id, oneShort, CARD_DB)).toMatchObject({
        current: ids.length - 1,
        target: ids.length,
        unlocked: false,
      });
    });
  }

  it('tracks special variants for all four Gothic Monsters headliners', () => {
    const save = freshSave(0);
    save.collection = Object.fromEntries(GOTHIC_MONSTERS_HEADLINERS.map((id) => [id, 1]));
    save.collectionVariants = Object.fromEntries(
      GOTHIC_MONSTERS_HEADLINERS.map((id) => [id, { [variantKey({ frame: 'gold', holo: 'none', fullArt: false })]: 1 }]),
    );

    expect(status('theme-gothic-monsters-headliners-special', save, CARD_DB)).toMatchObject({
      current: 4,
      target: 4,
      unlocked: true,
    });
    expect(syncAchievements(save, CARD_DB)).toContain('theme-gothic-monsters-headliners-special');
  });
});

describe('dark tales achievements (1.4)', () => {
  it('registers eight live collection, headliner, and mechanic goals', () => {
    expect(DARK_TALES_GOALS).toHaveLength(8);
  });

  for (const { id, ids } of DARK_TALES_GOALS) {
    it(`unlocks ${id} with exactly its qualifying Dark Tales collection`, () => {
      const complete = freshSave(0);
      complete.collection = Object.fromEntries(ids.map((cardId) => [cardId, 1]));
      expect(status(id, complete, CARD_DB)).toMatchObject({ current: ids.length, target: ids.length, unlocked: true });
      expect(syncAchievements(complete, CARD_DB)).toContain(id);

      const oneShort = freshSave(0);
      oneShort.collection = Object.fromEntries(ids.slice(0, -1).map((cardId) => [cardId, 1]));
      expect(status(id, oneShort, CARD_DB)).toMatchObject({ current: ids.length - 1, target: ids.length, unlocked: false });
    });
  }
});

describe('Sands of the Duat achievements (1.6, eight goals from 1.8.1)', () => {
  for (const { id, ids } of SANDS_OF_THE_DUAT_GOALS) {
    it(`unlocks ${id} with exactly its qualifying Duat collection`, () => {
      const complete = freshSave(0);
      complete.collection = Object.fromEntries(ids.map((cardId) => [cardId, 1]));
      expect(status(id, complete, CARD_DB)).toMatchObject({ current: ids.length, target: ids.length, unlocked: true });
      expect(syncAchievements(complete, CARD_DB)).toContain(id);

      const oneShort = freshSave(0);
      oneShort.collection = Object.fromEntries(ids.slice(0, -1).map((cardId) => [cardId, 1]));
      expect(status(id, oneShort, CARD_DB)).toMatchObject({ current: ids.length - 1, target: ids.length, unlocked: false });
    });
  }

  it('counts special variants of two distinct Duat URs for Grave Goods, and nothing else', () => {
    const [first, second] = SANDS_OF_THE_DUAT_UR;
    const notUr = SANDS_OF_THE_DUAT_IDS.find((id) => CARD_DB[id].rarity !== 'ur')!;
    const save = freshSave(0);
    save.collection = { [first]: 2, [second]: 1, [notUr]: 1 };
    save.collectionVariants = {
      // Two special copies of one UR count once.
      [first]: {
        [variantKey({ frame: 'gold', holo: 'none', fullArt: false })]: 1,
        [variantKey({ frame: 'white', holo: 'shiny', fullArt: false })]: 1,
      },
      // A plain copy of a second UR is not a special variant.
      [second]: { [variantKey({ frame: 'white', holo: 'none', fullArt: false })]: 1 },
      // A special variant of a card below UR is outside the goal.
      [notUr]: { [variantKey({ frame: 'gold', holo: 'none', fullArt: false })]: 1 },
    };
    expect(status('theme-sands-of-the-duat-ur-special', save, CARD_DB)).toMatchObject({
      current: 1,
      target: 2,
      unlocked: false,
    });

    // Full Art alone makes a variant special.
    save.collectionVariants[second] = { [variantKey({ frame: 'white', holo: 'none', fullArt: true })]: 1 };
    expect(status('theme-sands-of-the-duat-ur-special', save, CARD_DB)).toMatchObject({
      current: 2,
      target: 2,
      unlocked: true,
    });
    expect(syncAchievements(save, CARD_DB)).toContain('theme-sands-of-the-duat-ur-special');
  });
});

describe('Starborne, Drowned Deep, and First Dawn achievements', () => {
  for (const { id, ids } of [...STARBORNE_GOALS, ...DROWNED_DEEP_GOALS, ...FIRST_DAWN_GOALS]) {
    it(`unlocks ${id} with exactly its qualifying collection and locks one card short`, () => {
      const complete = freshSave(0);
      complete.collection = Object.fromEntries(ids.map((cardId) => [cardId, 1]));
      expect(status(id, complete, CARD_DB)).toMatchObject({ current: ids.length, target: ids.length, unlocked: true });
      expect(syncAchievements(complete, CARD_DB)).toContain(id);

      const oneShort = freshSave(0);
      oneShort.collection = Object.fromEntries(ids.slice(0, -1).map((cardId) => [cardId, 1]));
      expect(status(id, oneShort, CARD_DB)).toMatchObject({ current: ids.length - 1, target: ids.length, unlocked: false });
    });
  }
});

describe('the achievements of Core Set II and the sets after it', () => {
  // The owner approved each goal with the number of cards it asks for, and the
  // UR goals print theirs, so a card that joins or leaves a group fails here.
  const APPROVED = [
    ['theme-core-set-2-25', 63], ['theme-core-set-2-50', 125], ['theme-core-set-2-complete', 250],
    ['theme-core-set-2-ur', 12], ['theme-core-set-2-mandate', 42], ['theme-core-set-2-sworn', 24],
    ['theme-pearls-and-plunder-25', 38], ['theme-pearls-and-plunder-50', 75], ['theme-pearls-and-plunder-complete', 150],
    ['theme-pearls-and-plunder-ur', 7], ['theme-pearls-and-plunder-pirates', 28], ['theme-pearls-and-plunder-draconic', 15],
    ['theme-brass-court-25', 66], ['theme-brass-court-50', 132], ['theme-brass-court-complete', 264],
    ['theme-brass-court-ur', 13], ['theme-brass-court-full-steam', 30], ['theme-brass-court-salvage', 20],
    ['theme-brass-court-rigs', 12], ['theme-brass-court-around-the-world', 2],
    ['theme-broken-sky-25', 38], ['theme-broken-sky-50', 76], ['theme-broken-sky-complete', 151],
    ['theme-broken-sky-ur', 7], ['theme-broken-sky-promote', 22], ['theme-broken-sky-downfall', 18],
  ] as const;

  it.each([false, true])('lists the approved goals, each switched set only while it is live (%s)', (live) => {
    const { pearlsAndPlunderLive, brassCourtLive, brokenSkyLive } = FEATURES;
    FEATURES.pearlsAndPlunderLive = live;
    FEATURES.brassCourtLive = live;
    FEATURES.brokenSkyLive = live;
    try {
      const listed = evaluateAchievements(freshSave(0), CARD_DB)
        .filter(({ def }) => /^theme-(core-set-2|pearls-and-plunder|brass-court|broken-sky)-/.test(def.id))
        .map(({ def, target }) => [def.id, target]);
      expect(listed).toEqual(APPROVED.filter(([id]) => live || id.startsWith('theme-core')));
    } finally {
      Object.assign(FEATURES, { pearlsAndPlunderLive, brassCourtLive, brokenSkyLive });
    }
  });
});

describe('every Darlings deck in the shop has a goal', () => {
  it.each(DARLINGS_PRECONS.map((deck) => [deck.name, deck] as const))('%s: three wins with its Darling complete one', (_name, deck) => {
    const save = freshSave(0);
    save.deckWins.darlings[deck.darlingId] = 3;
    const goal = evaluateAchievements(save, CARD_DB).find(({ def }) => def.id === `lead-${deck.id}`);
    expect(goal).toMatchObject({ current: 3, target: 3, unlocked: true });
  });
});

describe('every live set has achievements', () => {
  // The Base Set has no theme goals: the collection and color goals cover it. A
  // set joins this list when its switch goes on; The Brass Court and The Broken
  // Sky are checked ahead of that.
  const sets = SET_IDS.filter((id) => id !== 'base' && (isLiveSet(id) || id === 'brass-court' || id === 'broken-sky'));

  it.each(sets)('%s: owning every card of the set completes a goal of its own', (set) => {
    const { brassCourtLive, brokenSkyLive } = FEATURES;
    if (set === 'brass-court') FEATURES.brassCourtLive = true;
    if (set === 'broken-sky') FEATURES.brokenSkyLive = true;
    try {
      const save = freshSave(0);
      const ids = collectiblePool(Object.values(CARD_DB)).filter((card) => card.set === set).map((card) => card.id);
      for (const id of ids) addCard(save, CARD_DB, id);
      const whole = evaluateAchievements(save, CARD_DB)
        .filter(({ def, target, unlocked }) => def.bucket === 'theme' && target === ids.length && unlocked);
      expect(whole.length, `${set} has no "own every card" achievement`).toBeGreaterThan(0);
    } finally {
      Object.assign(FEATURES, { brassCourtLive, brokenSkyLive });
    }
  });
});

describe('achievement progress across collection changes', () => {
  it('counts a pack pull and a craft on the next evaluation of the same save and card database', () => {
    const [pulled, crafted] = STARBORNE_GOALS.find((goal) => goal.id === 'theme-starborne-propagate')!.ids;
    const save = freshSave(0);
    save.gold = 100_000;
    const target = status('theme-starborne-propagate', save, CARD_DB).target;
    expect(status('theme-starborne-propagate', save, CARD_DB).current).toBe(0);
    expect(status('collection-25', save, CARD_DB).current).toBe(0);

    addCard(save, CARD_DB, pulled);
    expect(status('theme-starborne-propagate', save, CARD_DB)).toMatchObject({ current: 1, target });
    expect(status('collection-25', save, CARD_DB).current).toBe(1);

    expect(craftCard(save, CARD_DB, crafted)).toEqual({ ok: true });
    expect(status('theme-starborne-propagate', save, CARD_DB)).toMatchObject({ current: 2, target });
    expect(status('collection-25', save, CARD_DB).current).toBe(2);
  });

  it('sizes set goals from the live pool as a release flag flips, in step with collection goals', () => {
    const previous = FEATURES.duatLive;
    const save = freshSave(0);
    try {
      FEATURES.duatLive = true;
      const live = status('theme-sands-of-the-duat-complete', save, CARD_DB).target;
      const liveTotal = status('collection-100', save, CARD_DB).target;
      expect(live).toBe(SANDS_OF_THE_DUAT_IDS.length);

      FEATURES.duatLive = false;
      expect(status('theme-sands-of-the-duat-complete', save, CARD_DB).target).toBe(1);
      expect(status('collection-100', save, CARD_DB).target).toBe(liveTotal - live);

      FEATURES.duatLive = true;
      expect(status('theme-sands-of-the-duat-complete', save, CARD_DB).target).toBe(live);
      expect(status('collection-100', save, CARD_DB).target).toBe(liveTotal);
    } finally {
      FEATURES.duatLive = previous;
    }
  });

  it('sizes each goal from the card database it is given, not one evaluated earlier', () => {
    const goal = STARBORNE_GOALS.find((entry) => entry.id === 'theme-starborne-propagate')!;
    const save = freshSave(0);
    save.collection = { [goal.ids[0]]: 1 };
    expect(status(goal.id, save, CARD_DB)).toMatchObject({ current: 1, target: goal.ids.length });
    const oneCardDb: CardDb = Object.freeze({ [goal.ids[0]]: CARD_DB[goal.ids[0]] });
    expect(status(goal.id, save, oneCardDb)).toMatchObject({ current: 1, target: 1, unlocked: true });
    expect(status(goal.id, save, CARD_DB)).toMatchObject({ current: 1, target: goal.ids.length, unlocked: false });
  });
});

describe('rainbow-frame set chases (1.8.1)', () => {
  const chases = [
    { id: 'theme-starborne-rainbow', setIds: STARBORNE_IDS, otherSetId: SANDS_OF_THE_DUAT_IDS[0] },
    { id: 'theme-sands-of-the-duat-rainbow', setIds: SANDS_OF_THE_DUAT_IDS, otherSetId: STARBORNE_IDS[0] },
  ];

  for (const { id, setIds, otherSetId } of chases) {
    it(`unlocks ${id} with rainbow frames on three distinct cards of its set`, () => {
      const [a, b, c] = setIds;
      const save = freshSave(0);
      save.collection = { [a]: 1, [b]: 2, [c]: 1, [otherSetId]: 1 };
      save.collectionVariants = {
        [a]: { [RAINBOW_FRAME]: 1 },
        // Two rainbow copies of one card count once.
        [b]: { [RAINBOW_FRAME]: 2 },
        // A rainbow holo on a white frame is not a rainbow frame.
        [c]: { [variantKey({ frame: 'white', holo: 'rainbow', fullArt: false })]: 1 },
        // A rainbow frame from another set does not count toward this one.
        [otherSetId]: { [RAINBOW_FRAME]: 1 },
      };
      expect(status(id, save, CARD_DB)).toMatchObject({ current: 2, target: 3, unlocked: false });

      save.collectionVariants[c] = { [RAINBOW_FRAME]: 1 };
      expect(status(id, save, CARD_DB)).toMatchObject({ current: 3, target: 3, unlocked: true });
      expect(syncAchievements(save, CARD_DB)).toContain(id);
    });
  }
});

describe('limited run-history achievements (1.2)', () => {
  function draftEntry(over: Partial<import('../../src/meta/Limited').LimitedHistoryEntry> = {}) {
    return {
      id: `run-${Math.abs(over.seed ?? 1)}`,
      mode: 'draft' as const,
      seed: over.seed ?? 1,
      wins: 2,
      losses: 1,
      deckStyle: 'dual' as const,
      completedAt: 1000,
      rewardGold: 100,
      ...over,
    };
  }

  it('draft-first-run and draft-five-runs count completed draft runs only', () => {
    const save = freshSave(0);
    expect(status('draft-first-run', save)).toMatchObject({ current: 0, unlocked: false });

    save.limited.history = [
      draftEntry({ seed: 1 }),
      { ...draftEntry({ seed: 2 }), mode: 'sealed' as const },
    ];
    expect(status('draft-first-run', save)).toMatchObject({ current: 1, target: 1, unlocked: true });
    expect(status('draft-five-runs', save)).toMatchObject({ current: 1, target: 5, unlocked: false });

    save.limited.history = [1, 2, 3, 4, 5].map((seed) => draftEntry({ seed }));
    expect(status('draft-five-runs', save)).toMatchObject({ current: 5, unlocked: true });
  });

  it('draft-clean-sweep reads the durable bestDraftWins record (FIFO-immune)', () => {
    const save = freshSave(0);
    save.limited.bestDraftWins = 2;
    expect(status('draft-clean-sweep', save)).toMatchObject({ current: 2, target: 3, unlocked: false });
    save.limited.bestDraftWins = 3;
    expect(status('draft-clean-sweep', save)).toMatchObject({ unlocked: true });
  });

  it('draft-premium-run requires a completed premium entry, and unlocks latch past the FIFO', () => {
    const save = freshSave(0);
    save.limited.history = [draftEntry({ seed: 1 })];
    expect(status('draft-premium-run', save)).toMatchObject({ current: 0, unlocked: false });

    save.limited.history = [draftEntry({ seed: 2, premium: true })];
    expect(status('draft-premium-run', save)).toMatchObject({ current: 1, unlocked: true });
    expect(syncAchievements(save, DB)).toContain('draft-premium-run');

    // The run rolls off the 20-entry FIFO; the latched unlock survives.
    save.limited.history = [];
    expect(status('draft-premium-run', save)).toMatchObject({ current: 0, unlocked: true });
  });
});
