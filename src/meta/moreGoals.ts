/**
 * The goals added in 2.2: Darlings, the modes, sets and fixed card counts.
 * They are ordinary `AchievementDef`s, spread into `ACHIEVEMENTS`; they sit
 * here because each group is a table and Achievements.ts is long already.
 */
import { FEATURES } from '../config/features';
import { DARLINGS_PRECONS } from '../data/darlingsPrecons';
import { isLiveSet } from '../data/liveness';
import { SET_IDS, SET_TITLES, type SetId } from '../data/setTitles';
import { STORY_CHARACTERS } from '../data/story/characters';
import type { AchievementDef } from './Achievements';
import { SET_DECK_CARDS, darlingsWonWith } from './deckWins';
import { LIMITED_MATCHES } from './Limited';

const storyLive = (): boolean => FEATURES.storyLive;
const storyAct2Live = (): boolean => FEATURES.storyLive && FEATURES.storyAct2Live;

/** One goal per step of a rising count. */
function ladder(
  base: Pick<AchievementDef, 'bucket' | 'live'> & { id: string },
  steps: readonly { target: number; title: string; description: string; gold: number; cosmeticId?: string }[],
  current: (...args: Parameters<AchievementDef['progress']>) => number,
): AchievementDef[] {
  return steps.map(({ target, title, description, gold, cosmeticId }) => ({
    ...base,
    id: `${base.id}-${target}`,
    title,
    description,
    reward: { gold, ...(cosmeticId ? { cosmeticId } : {}) },
    progress: (...args) => ({ current: current(...args), target }),
  }));
}

// ── Cards owned: fixed counts, which a new set never moves away ──────────────

export const CARD_COUNT_GOALS: readonly AchievementDef[] = ladder({ id: 'cards', bucket: 'collection' }, [
  { target: 100, title: 'The First Hundred', description: 'Own 100 different cards.', gold: 100 },
  { target: 250, title: 'A Second Binder', description: 'Own 250 different cards.', gold: 250 },
  { target: 500, title: 'Five Hundred Cards', description: 'Own 500 different cards.', gold: 500 },
  { target: 1000, title: 'A Thousand Cards', description: 'Own 1,000 different cards.', gold: 1000 },
  { target: 1500, title: 'Fifteen Hundred Cards', description: 'Own 1,500 different cards.', gold: 1500 },
  { target: 2000, title: 'Two Thousand Cards', description: 'Own 2,000 different cards.', gold: 2000 },
], (_save, _db, completion) => completion.owned);

// ── Darlings ─────────────────────────────────────────────────────────────────

const DARLING_LADDER = ladder({ id: 'darlings', bucket: 'mastery' }, [
  { target: 5, title: 'A Change of Lead', gold: 250 },
  { target: 10, title: 'Ten Who Led', gold: 400 },
  { target: 25, title: 'A Court of Darlings', gold: 750, cosmeticId: 'playmat-reward-darlings' },
  { target: 50, title: 'Fifty Darlings Strong', gold: 1500 },
  { target: 100, title: 'A Hundred Darlings', gold: 3000, cosmeticId: 'back-reward-hundred-darlings' },
].map((step) => ({ ...step, description: `Win with ${step.target} different Darlings in Practice, Medium or harder.` })),
(save) => darlingsWonWith(save));

const SHOP_DARLING_TITLES: Readonly<Record<string, { title: string; name: string }>> = {
  'darlings-zhou-yu': { title: 'Fire on the River', name: 'Zhou Yu' },
  'darlings-hel': { title: 'Queen of Helheim', name: 'Hel' },
  'darlings-aine': { title: 'The Sunlit Bargain', name: 'Aine' },
  'darlings-elizabeth': { title: 'The Blood Mirror', name: 'Elizabeth' },
  'darlings-warrior-ballad': { title: 'The Captain\'s Ballad', name: 'Warrior-Ballad Captain' },
};
const SHOP_DARLING_WINS = 3;

const SHOP_DARLING_GOALS = DARLINGS_PRECONS.flatMap((precon): AchievementDef[] => {
  const copy = SHOP_DARLING_TITLES[precon.id];
  if (!copy) return [];
  return [{
    id: `lead-${precon.id}`,
    bucket: 'mastery',
    title: copy.title,
    description: `Win ${SHOP_DARLING_WINS} Practice duels with ${copy.name}, Medium or harder.`,
    reward: { gold: 200 },
    progress: (save) => ({ current: save.deckWins.darlings[precon.darlingId] ?? 0, target: SHOP_DARLING_WINS }),
  }];
});

// ── Duels, the Gauntlet, Story and Draft ─────────────────────────────────────

const WIN_LADDER = ladder({ id: 'wins', bucket: 'mastery' }, [
  { target: 25, title: 'Veteran Duelist', gold: 200 },
  { target: 50, title: 'Decorated Duelist', gold: 300 },
  { target: 100, title: 'A Hundred Wins', gold: 500 },
  { target: 250, title: 'Famed Duelist', gold: 1000 },
  { target: 500, title: 'Legendary Duelist', gold: 1500 },
].map((step) => ({ ...step, description: `Win ${step.target} duels.` })), (save) => save.stats.wins);

const TOP_LEVEL_GOALS: readonly AchievementDef[] = [
  {
    id: 'expert-win',
    bucket: 'mastery',
    title: 'Expert Beaten',
    description: 'Win a Practice duel on Expert.',
    reward: { gold: 250 },
    progress: (save) => ({ current: save.stats.byDifficulty.expert.w, target: 1 }),
  },
  {
    id: 'master-win',
    bucket: 'mastery',
    title: 'Master Beaten',
    description: 'Win a Practice duel on Master.',
    reward: { gold: 400, cosmeticId: 'playmat-reward-master' },
    progress: (save) => ({ current: save.stats.byDifficulty.master.w, target: 1 }),
  },
];

const RUNG_LADDER = ladder({ id: 'gauntlet-rung', bucket: 'mastery' }, [
  { target: 5, title: 'Five Rungs Up', gold: 100 },
  { target: 10, title: 'Ten Rungs Up', gold: 200 },
  { target: 15, title: 'Fifteen Rungs Up', gold: 300 },
  { target: 20, title: 'Twenty Rungs Up', gold: 400 },
  { target: 25, title: 'Twenty-Five Rungs Up', gold: 500 },
].map((step) => ({ ...step, description: `Clear Gauntlet rung ${step.target}.` })), (save) => save.gauntlet.bestRung);

const shortName = (name: string): string => name.split(',')[0];

/** One goal per heroine for clearing an act, then one for clearing it with all of them. */
function actGoals(input: {
  act: 1 | 2;
  each: { title: (name: string) => string; gold: number };
  all: { title: string; gold: number; cosmeticId: string };
  live: () => boolean;
}): AchievementDef[] {
  const { act, each, all, live } = input;
  const clears = (save: Parameters<AchievementDef['progress']>[0]): Record<string, number> =>
    act === 1 ? save.story.wins : save.story.act2Wins;
  return [
    ...STORY_CHARACTERS.map((character): AchievementDef => ({
      id: `story-act-${act}-${character.id}`,
      bucket: 'mastery',
      title: each.title(shortName(character.name)),
      description: `Clear Story Act ${act} as ${shortName(character.name)}.`,
      reward: { gold: each.gold },
      progress: (save) => ({ current: clears(save)[character.id] ?? 0, target: 1 }),
      live,
    })),
    {
      id: `story-act-${act}-all`,
      bucket: 'mastery',
      title: all.title,
      description: `Clear Story Act ${act} with every heroine.`,
      reward: { gold: all.gold, cosmeticId: all.cosmeticId },
      progress: (save) => ({
        current: STORY_CHARACTERS.filter((character) => (clears(save)[character.id] ?? 0) > 0).length,
        target: STORY_CHARACTERS.length,
      }),
      live,
    },
  ];
}

const DRAFT_GOALS: readonly AchievementDef[] = [
  {
    // Read from the 20-entry history, as the other draft counts are.
    id: 'draft-fifteen-runs',
    bucket: 'mastery',
    title: 'Fifteen Drafts',
    description: 'Complete 15 draft runs.',
    reward: { gold: 400 },
    progress: (save) => ({ current: save.limited.history.filter((run) => run.mode === 'draft').length, target: 15 }),
  },
  {
    id: 'draft-premium-sweep',
    bucket: 'mastery',
    title: 'Premium Sweep',
    description: 'Win all three matches of a Premium Draft run.',
    reward: { gold: 400 },
    progress: (save) => ({
      current: Math.max(0, ...save.limited.history.filter((run) => run.mode === 'draft' && run.premium === true).map((run) => run.wins)),
      target: LIMITED_MATCHES,
    }),
  },
];

export const PLAY_GOALS: readonly AchievementDef[] = [
  ...WIN_LADDER,
  ...TOP_LEVEL_GOALS,
  ...DARLING_LADDER,
  ...SHOP_DARLING_GOALS,
  ...RUNG_LADDER,
  ...actGoals({
    act: 1,
    each: { title: (name) => `${name}'s Road`, gold: 300 },
    all: { title: 'Every Road Walked', gold: 300, cosmeticId: 'playmat-reward-story-act-1' },
    live: storyLive,
  }),
  ...actGoals({
    act: 2,
    each: { title: (name) => `${name}'s Voyage`, gold: 400 },
    all: { title: 'Every Voyage Made', gold: 400, cosmeticId: 'playmat-reward-story-act-2' },
    live: storyAct2Live,
  }),
  ...DRAFT_GOALS,
];

// ── Sets ─────────────────────────────────────────────────────────────────────

const SET_WIN_TARGET = 5;

/** A set's title before a noun: "The Brass Court" gives "Brass Court cards". */
const setNoun = (set: SetId): string => SET_TITLES[set].replace(/^The /, '');

export const SET_WIN_GOALS: readonly AchievementDef[] = SET_IDS.map((set): AchievementDef => ({
  id: `set-wins-${set}`,
  bucket: 'theme',
  title: `${setNoun(set)} Victories`,
  description: `Win ${SET_WIN_TARGET} duels with ${SET_DECK_CARDS} or more ${setNoun(set)} cards in your deck.`,
  reward: { gold: 300 },
  progress: (save) => ({ current: save.deckWins.sets[set] ?? 0, target: SET_WIN_TARGET }),
  live: () => isLiveSet(set),
}));

export const PACK_GOALS: readonly AchievementDef[] = ladder({ id: 'packs', bucket: 'economy' }, [
  { target: 250, title: 'Case Breaker', description: 'Open 250 packs.', gold: 1000 },
  { target: 500, title: 'Five Hundred Packs', description: 'Open 500 packs.', gold: 2000 },
], (save) => save.stats.packsOpened);
