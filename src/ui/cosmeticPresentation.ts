/**
 * What the card back and playmat pickers say, Phaser-free: the goal behind a
 * locked style, the six finish choices for a card back, and the one action the
 * picked style and finish offer.
 */
import type { CardDb } from '../engine/types';
import { ECONOMY } from '../config/rules';
import { ACHIEVEMENTS, evaluateAchievements, type AchievementReward } from '../meta/Achievements';
import {
  CARD_BACK_FINISHES,
  cosmeticById,
  isCosmeticOwned,
  isFinishOwned,
  type CardBackDefinition,
  type CardBackFinish,
  type PlaymatDefinition,
} from '../meta/cosmetics';
import type { SaveData } from '../meta/SaveManager';
import { formatCount, formatGold, goldPrice } from './goldFormat';

export type StyleEntry = CardBackDefinition | PlaymatDefinition;
export function isPlaymat(entry: StyleEntry): entry is PlaymatDefinition {
  return 'colors' in entry;
}

export type StyleSave = Pick<SaveData, 'gold' | 'cosmetics'>;

export const CARD_BACK_FINISH_NAMES: Readonly<Record<CardBackFinish, string>> = {
  shiny: 'Shiny',
  rainbow: 'Rainbow',
  pearlescent: 'Pearlescent',
  fractal: 'Fractal',
  void: 'Void',
};

/** "Silver Grail", or "Silver Grail, Shiny" with a finish on. */
export function cardBackLabel(name: string, finish: CardBackFinish | null): string {
  return finish ? `${name}, ${CARD_BACK_FINISH_NAMES[finish]}` : name;
}

/** The goal that gives a style, with how far along it is; null for a free one. */
export function styleGoalLine(save: SaveData, db: CardDb, entry: StyleEntry): string | null {
  if (entry.unlock === 'default') return null;
  const { achievementId } = entry.unlock;
  const status = evaluateAchievements(save, db).find((candidate) => candidate.def.id === achievementId);
  if (!status) return null;
  if (status.unlocked && !status.claimed) return `Ready to claim in Achievements: ${status.def.title}.`;
  const progress = `${formatCount(Math.min(status.current, status.target))}/${formatCount(status.target)}`;
  return `Reward for ${status.def.title}. ${status.def.description} ${progress}`;
}

export interface FinishChoice {
  /** null is the plain back. */
  readonly finish: CardBackFinish | null;
  readonly name: string;
  /** The price while it is still for sale, then "Owned". The plain back has none. */
  readonly note: string;
}

export function finishChoices(save: StyleSave, backId: string): readonly FinishChoice[] {
  return [
    { finish: null, name: 'Plain', note: 'Free' },
    ...CARD_BACK_FINISHES.map((finish) => ({
      finish,
      name: CARD_BACK_FINISH_NAMES[finish],
      note: isFinishOwned(backId, finish, save.cosmetics.finishes) ? 'Owned' : formatCount(ECONOMY.cardBackFinishGold[finish]),
    })),
  ];
}

export interface StyleAction {
  readonly kind: 'locked' | 'equipped' | 'equip' | 'buy' | 'short';
  readonly label: string;
  readonly enabled: boolean;
}

/** The one gold action for the picked style. `finish` is null for a playmat and for a plain back. */
export function styleAction(
  save: StyleSave,
  picked: { id: string; finish: CardBackFinish | null },
  equipped: { id: string; finish: CardBackFinish | null },
): StyleAction {
  if (!isCosmeticOwned(picked.id, save.cosmetics.owned)) return { kind: 'locked', label: 'Locked', enabled: false };
  if (picked.id === equipped.id && picked.finish === equipped.finish) return { kind: 'equipped', label: 'Equipped', enabled: false };
  if (picked.finish && !isFinishOwned(picked.id, picked.finish, save.cosmetics.finishes)) {
    const price = ECONOMY.cardBackFinishGold[picked.finish];
    return save.gold >= price
      ? { kind: 'buy', label: `Buy ${goldPrice(price)}`, enabled: true }
      : { kind: 'short', label: `Costs ${goldPrice(price)}`, enabled: false };
  }
  return { kind: 'equip', label: 'Equip', enabled: true };
}

/** What a goal pays: "+400 gold", or "+400 gold, card back, playmat". */
export function achievementRewardText(reward: AchievementReward): string {
  const gold = `+${formatGold(reward.gold)}`;
  return [gold, ...rewardStyles(reward).map((style) => (isPlaymat(style) ? 'playmat' : 'card back'))].join(', ');
}

function rewardStyles(reward: AchievementReward | undefined): StyleEntry[] {
  return (reward?.cosmeticIds ?? []).map((id) => cosmeticById(id)).filter((style) => style !== undefined);
}

/** The card backs and playmats a claimed goal just handed over. */
export function claimedStyles(achievementId: string): readonly StyleEntry[] {
  return rewardStyles(ACHIEVEMENTS.find((def) => def.id === achievementId)?.reward);
}
