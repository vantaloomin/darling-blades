import { describe, expect, it } from 'vitest';
import { ECONOMY } from '../../src/config/rules';
import { CARD_DB } from '../../src/data/catalog';
import { destroyPermanent, recallPermanent } from '../../src/engine/battlefield';
import type { GameEvent } from '../../src/engine/events';
import type { CardDef, EffectOp } from '../../src/engine/types';
import {
  applyDailyQuestProgress,
  claimDailyQuest,
  DAILY_QUESTS,
  dailyQuestDef,
  dailyQuestStatuses,
  dailyQuestsMovedSince,
  dailyRerollsRemaining,
  dailyStreakStatus,
  ensureDailyState,
  recordDailyWin,
  rerollDailyQuest,
  rollDailyQuestIds,
} from '../../src/meta/Quests';
import { freshSave, type DailyQuestSave } from '../../src/meta/SaveManager';
import { makeTestState, TEST_DB } from '../helpers';
import { runOps } from '../../src/engine/effects/EffectInterpreter';
import { RULES } from '../../src/config/rules';
import { board, card, dbOf } from '../drownedDeepFixture';

function hasOp(card: CardDef, predicate: (op: EffectOp) => boolean): boolean {
  return card.abilities?.some((ability) => ability.ops?.some(predicate)) ?? false;
}

function questState(id: string, progress = 0): DailyQuestSave {
  const def = dailyQuestDef(id);
  if (!def) throw new Error(`Missing daily quest fixture: ${id}`);
  return { id, progress, target: def.target, rewardGold: def.rewardGold, claimed: false };
}

function setDailyQuests(ids: string[]): ReturnType<typeof freshSave> {
  const save = freshSave(0);
  save.daily = {
    day: '2026-07-08',
    quests: ids.map((id) => questState(id)),
    rerollsUsed: 0,
    streak: { count: 0, lastWinDay: null },
  };
  return save;
}

describe('daily quests', () => {
  it('counts a creature that dies, and not one returned to its hand', () => {
    const board = () => makeTestState({
      battlefield: [
        { iid: 1, cardId: 'bear', controller: 1 },
        { iid: 2, cardId: 'bear', controller: 0 },
      ],
    });
    const recalled = board();
    const recallEvents: GameEvent[] = [];
    for (const perm of [...recalled.battlefield]) recallPermanent(recalled, TEST_DB, perm, (event) => recallEvents.push(event));
    const destroyed = board();
    const destroyEvents: GameEvent[] = [];
    for (const perm of [...destroyed.battlefield]) destroyPermanent(destroyed, TEST_DB, perm, (event) => destroyEvents.push(event));

    const afterRecall = setDailyQuests(['enemy-dies-3', 'your-dies-3']);
    applyDailyQuestProgress(afterRecall, TEST_DB, recallEvents, '2026-07-08');
    const progress = (save: typeof afterRecall, id: string) => save.daily.quests.find((quest) => quest.id === id)?.progress;
    expect([progress(afterRecall, 'enemy-dies-3'), progress(afterRecall, 'your-dies-3')]).toEqual([0, 0]);

    const afterDestroy = setDailyQuests(['enemy-dies-3', 'your-dies-3']);
    applyDailyQuestProgress(afterDestroy, TEST_DB, destroyEvents, '2026-07-08');
    expect([progress(afterDestroy, 'enemy-dies-3'), progress(afterDestroy, 'your-dies-3')]).toEqual([1, 1]);
  });

  it('has a 25-objective bank and rolls three deterministic unique quests', () => {
    expect(DAILY_QUESTS).toHaveLength(25);
    expect(new Set(DAILY_QUESTS.map((q) => q.id)).size).toBe(25);

    const a = rollDailyQuestIds('2026-07-08');
    const b = rollDailyQuestIds('2026-07-08');
    expect(a).toEqual(b);
    expect(a).toHaveLength(ECONOMY.dailyQuestCount);
    expect(new Set(a).size).toBe(ECONOMY.dailyQuestCount);
  });

  it('does not include enemy-mill dailies while enemy mill lacks broad released support', () => {
    const broadEnemyMillCards = Object.values(CARD_DB).filter(
      (card) =>
        !card.token &&
        card.set === 'base' &&
        hasOp(card, (op) => op.op === 'grind' && op.who === 'opponent'),
    );

    expect(broadEnemyMillCards).toHaveLength(0);
    expect(DAILY_QUESTS.some((q) => /mill/i.test(`${q.id} ${q.title} ${q.description}`))).toBe(false);
  });

  it('folds public duel events into active quest progress and caps completion', () => {
    const save = setDailyQuests(['cast-creatures-5', 'deal-damage-20', 'win-one']);
    const events: GameEvent[] = [
      { e: 'spellCast', sid: 1, cardId: 'bear', controller: 0, targets: [] },
      { e: 'spellCast', sid: 2, cardId: 'shock', controller: 0, targets: [] },
      { e: 'spellCast', sid: 3, cardId: 'bear', controller: 1, targets: [] },
      { e: 'lifeChanged', player: 1, delta: -8, now: 12 },
      { e: 'gameEnded', winner: 0, reason: 'life' },
    ];

    const first = applyDailyQuestProgress(save, TEST_DB, events, '2026-07-08');
    expect(first.changed).toBe(true);
    expect(save.daily.quests.map((q) => q.progress)).toEqual([1, 8, 1]);
    expect(first.completedQuestIds).toEqual(['win-one']);

    applyDailyQuestProgress(save, TEST_DB, [{ e: 'lifeChanged', player: 1, delta: -50, now: 13 }], '2026-07-08');
    expect(save.daily.quests[1].progress).toBe(20);
  });

  it('counts a token refused at the cap that overcharges its namesake toward the token daily, yours only', () => {
    // Each side is at the creature cap with one Hatchling token; each makes two
    // more Hatchlings, so both are refused and overcharge instead.
    const db = dbOf(card('tok-hatch', { name: 'Hatchling', token: true, attack: 1, defense: 1 }), card('body'));
    const state = board([[], []], [0, 1].flatMap((side) => [
      { iid: 10 * (side + 1), cardId: 'tok-hatch', controller: side as 0 | 1 },
      ...Array.from({ length: RULES.maxCreatures - 1 }, (_, i) => ({ iid: 10 * (side + 1) + 1 + i, cardId: 'body', controller: side as 0 | 1 })),
    ]));
    for (const perm of state.battlefield) if (perm.cardId === 'tok-hatch') perm.isToken = true;
    const events: GameEvent[] = [];
    for (const controller of [0, 1] as const) {
      runOps(state, db, (e) => events.push(e), { controller, sourceCardId: 'body', targets: [] }, [
        { op: 'createToken', token: 'tok-hatch', count: 2 },
      ]);
    }
    expect(events.filter((e) => e.e === 'overcharged')).toHaveLength(4);
    expect(events.some((e) => e.e === 'tokenCreated')).toBe(false);

    const save = setDailyQuests(['tokens-4']);
    applyDailyQuestProgress(save, db, events, '2026-07-08');
    expect(save.daily.quests[0].progress).toBe(2);
  });

  it('counts normal player draws for the draw daily', () => {
    const save = setDailyQuests(['draw-12', 'win-one', 'play-lands-5']);
    const events: GameEvent[] = [
      { e: 'drew', player: 0, cardId: 'bear' },
      { e: 'drew', player: 0, cardId: 'shock' },
      { e: 'drew', player: 1, cardId: 'bear' },
    ];

    const result = applyDailyQuestProgress(save, TEST_DB, events, '2026-07-08');

    expect(result.changed).toBe(true);
    expect(save.daily.quests[0].progress).toBe(2);
  });

  it('claims completed quests once and pays gold through the save', () => {
    const save = setDailyQuests(['win-one', 'play-lands-5', 'cast-red-3']);
    save.daily.quests[0].progress = save.daily.quests[0].target;

    const claim = claimDailyQuest(save, 0, '2026-07-08');
    expect(claim).toEqual({ ok: true, gold: ECONOMY.dailyQuestGold });
    expect(save.gold).toBe(ECONOMY.dailyQuestGold);
    expect(save.daily.quests[0].claimed).toBe(true);

    expect(claimDailyQuest(save, 0, '2026-07-08')).toEqual({
      ok: false,
      gold: 0,
      reason: 'already-claimed',
    });
    expect(save.gold).toBe(ECONOMY.dailyQuestGold);
  });

  it('rerolls individual unclaimed quests up to three total times per day', () => {
    const save = freshSave(0);
    ensureDailyState(save, '2026-07-08');

    for (let i = 0; i < ECONOMY.dailyRerollsPerDay; i++) {
      expect(rerollDailyQuest(save, 0, '2026-07-08')).toEqual({ ok: true });
      expect(new Set(save.daily.quests.map((q) => q.id)).size).toBe(ECONOMY.dailyQuestCount);
    }

    expect(save.daily.rerollsUsed).toBe(ECONOMY.dailyRerollsPerDay);
    expect(dailyRerollsRemaining(save, '2026-07-08')).toBe(0);
    expect(rerollDailyQuest(save, 0, '2026-07-08')).toEqual({ ok: false, reason: 'limit' });
  });

  it('rolls a new day while preserving only an active win streak', () => {
    const save = freshSave(0);
    ensureDailyState(save, '2026-07-08');
    save.daily.quests[0].progress = 2;
    save.daily.rerollsUsed = 2;
    recordDailyWin(save, '2026-07-08');

    expect(ensureDailyState(save, '2026-07-09')).toBe(true);
    expect(save.daily.day).toBe('2026-07-09');
    expect(save.daily.quests).toHaveLength(ECONOMY.dailyQuestCount);
    expect(save.daily.quests.every((q) => q.progress === 0 && !q.claimed)).toBe(true);
    expect(save.daily.rerollsUsed).toBe(0);
    expect(dailyStreakStatus(save, '2026-07-09')).toMatchObject({
      count: 1,
      wonToday: false,
      nextCount: 2,
      nextGold: ECONOMY.dailyStreakGold[1],
    });
  });

  it('lists the quests a duel moved, each with where it stood before', () => {
    const save = setDailyQuests(['finish-two', 'win-one', 'deal-damage-20']);
    const standing = (day: string) => new Map(dailyQuestStatuses(save, day).map((quest) => [quest.id, quest.progress]));
    const lose: GameEvent[] = [{ e: 'gameEnded', winner: 1, reason: 'life' }];

    applyDailyQuestProgress(save, TEST_DB, lose, '2026-07-08');
    const before = standing('2026-07-08');
    applyDailyQuestProgress(save, TEST_DB, lose, '2026-07-08');
    expect(dailyQuestsMovedSince(save, before, '2026-07-08')).toMatchObject([{ id: 'finish-two', before: 1, progress: 2, complete: true }]);
    expect(dailyQuestsMovedSince(save, standing('2026-07-08'), '2026-07-08')).toEqual([]);
  });

  it('counts from nothing when midnight dealt the quests again during the duel', () => {
    const save = setDailyQuests(['finish-two', 'win-one', 'deal-damage-20']);
    save.daily.quests[0].progress = 1;
    const moved = dailyQuestsMovedSince(save, new Map([['finish-two', 2], ['deal-damage-20', 12]]), '2026-07-08');
    expect(moved).toMatchObject([{ id: 'finish-two', before: 0, progress: 1 }]);
  });

  it('advances streaks only on wins, not merely on games played', () => {
    const save = setDailyQuests(['finish-two', 'win-one', 'deal-damage-20']);

    applyDailyQuestProgress(save, TEST_DB, [{ e: 'gameEnded', winner: 1, reason: 'life' }], '2026-07-08');
    expect(dailyQuestStatuses(save, '2026-07-08')[0].progress).toBe(1);
    expect(dailyStreakStatus(save, '2026-07-08')).toMatchObject({
      count: 0,
      wonToday: false,
      nextCount: 1,
    });
    expect(save.gold).toBe(0);

    const firstWin = recordDailyWin(save, '2026-07-08');
    expect(firstWin).toEqual({ advanced: true, count: 1, gold: ECONOMY.dailyStreakGold[0] });
    expect(recordDailyWin(save, '2026-07-08')).toEqual({ advanced: false, count: 1, gold: 0 });

    const secondWin = recordDailyWin(save, '2026-07-09');
    expect(secondWin).toEqual({ advanced: true, count: 2, gold: ECONOMY.dailyStreakGold[1] });

    ensureDailyState(save, '2026-07-11');
    expect(dailyStreakStatus(save, '2026-07-11').count).toBe(0);
    expect(recordDailyWin(save, '2026-07-11')).toMatchObject({ advanced: true, count: 1 });
  });
});
