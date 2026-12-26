import { ACHIEVEMENTS } from '../meta/Achievements';
import { achievementRewardText, claimedStyle, isPlaymat } from './cosmeticPresentation';
import { formatGold } from './goldFormat';
import { queueToast } from './Toast';
import type { ToastSummary } from './toastQueue';

// The toast's intent is "show me the claimable" — land on the list, not the hall.
const ACHIEVEMENTS_ROUTE = { scene: 'Achievements', data: { page: 0, filter: 'ready', view: 'list' } } as const;

/** Queue presentation-only notices. Claiming remains owned by AchievementsScene. */
export function queueAchievementUnlockToasts(ids: readonly string[]): void {
  const defs = ids
    .map((id) => ACHIEVEMENTS.find((achievement) => achievement.id === id))
    .filter((achievement): achievement is (typeof ACHIEVEMENTS)[number] => achievement !== undefined);
  if (defs.length === 0) return;

  const totalGold = defs.reduce((sum, achievement) => sum + achievement.reward.gold, 0);
  const collapseSummary: ToastSummary = {
    title: 'ACHIEVEMENTS UNLOCKED',
    body: `${defs.length} new goals are ready.`,
    detail: `Claim +${formatGold(totalGold)} in Achievements`,
    cue: 'seal',
    action: ACHIEVEMENTS_ROUTE,
  };
  for (const achievement of defs) {
    queueToast({
      title: 'ACHIEVEMENT UNLOCKED',
      body: achievement.title,
      detail: `Claim ${achievementRewardText(achievement.reward)} in Achievements`,
      cue: 'seal',
      action: ACHIEVEMENTS_ROUTE,
      collapseSummary,
    });
  }
}

/** Say which card backs and playmats a claim just gave, and where they are put on. */
export function queueClaimedStyleToasts(ids: readonly string[]): void {
  for (const id of ids) {
    const style = claimedStyle(id);
    if (!style) continue;
    queueToast({
      title: isPlaymat(style) ? 'NEW PLAYMAT' : 'NEW CARD BACK',
      body: style.name,
      detail: 'Equip it in the Deck Builder, under Style.',
      cue: 'seal',
    });
  }
}
