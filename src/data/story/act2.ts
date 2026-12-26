import type { StoryAct } from './types';

/**
 * Act 2, the sea voyage (docs/plan-story-mode.md, "Act 2"): the harbor on
 * floors 1 to 3, the drifting islands on 4 to 7, the Dragon Court on 8 and 9.
 * The same nine floors and about as many duels as Act 1, except that floor 8
 * can also be an event, since the script sets two events at the palace.
 *
 * The brains climb as in Act 1 (`brainCap`): Easy fights, Medium elites, a Hard
 * boss. Fights are Tower avatars; the Songstress stands where Zhurong first did,
 * who beat Persephone and Yutu in one fight of five (measured 2026-12-26). The elites are the three captains the script
 * introduces: Zheng Yi Sao from the Tower, and Teuta and Circe, Story Mode's
 * own. Ao Guang starts her duel holding the Mandate, as the script has it.
 */
export const ACT2: StoryAct = {
  id: 'act2',
  act: 2,
  mapTemplate: {
    id: 'act2-map',
    floors: [
      { floor: 1, kinds: ['fight'] },
      { floor: 2, kinds: ['fight', 'event'] },
      { floor: 3, kinds: ['fight', 'event'] },
      { floor: 4, kinds: ['shop', 'event'] },
      { floor: 5, kinds: ['elite', 'fight'] },
      { floor: 6, kinds: ['event', 'rest'] },
      { floor: 7, kinds: ['fight', 'elite'] },
      { floor: 8, kinds: ['rest', 'shop', 'event'] },
      { floor: 9, kinds: ['boss'] },
    ],
    minWidth: 2,
    maxWidth: 3,
  },
  fightAvatarIds: ['hera', 'abyssal-songstress', 'yohime'],
  eliteAvatarIds: ['zheng-yi-sao', 'teuta', 'circe'],
  bossAvatarId: 'ao-guang',
  brainCap: { fight: 'easy', elite: 'medium' },
  bossHoldsMandate: true,
  economy: {
    startGold: 150,
    fightGold: 20,
    eliteGold: 40,
    eventGold: 30,
    shopPrice: { c: 30, r: 50, sr: 80, ssr: 120, ur: 150 },
    shopStock: 3,
    rewardChoices: 3,
    minDeckSize: 28,
  },
};

/** Card picks a run started at Act 2 takes first, in place of the ones Act 1 would have given it. */
export const ACT2_HEAD_START_PICKS = 5;

/** The floor whose first stop plays the `dive2` scene: the ship reaches the Dragon Court. */
export const ACT2_DIVE_FLOOR = 8;
