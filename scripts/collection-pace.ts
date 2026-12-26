/**
 * How long does it take to collect the cards? Runs a few kinds of player for
 * years of calendar time and reports when each reaches a share of the pool.
 *
 * Usage:
 *   npx tsx scripts/collection-pace.ts
 *   npx tsx scripts/collection-pace.ts --seeds 10 --years 5 --profiles daily,sporadic --json
 *
 * The shop, packs, crafting, quests, streaks, Gauntlet, Draft and achievements
 * are the game's own code. Duel results are not played out: each profile has
 * an assumed win rate, and a result draws a real recorded AI duel of that kind
 * for its quest events and length. That is what makes years affordable; for
 * played-out duels over 60 days use progression-sim.ts.
 *
 * Not modeled: Story Mode (its duels pay only the first win of the day) and
 * wins that improve as the collection grows.
 */
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildAI } from '../src/ai/personality';
import { DROPS, ECONOMY } from '../src/config/rules';
import { CARD_DB } from '../src/data/catalog';
import { DARLINGS_PRECONS, FREE_DARLINGS_PRECON_ID } from '../src/data/darlingsPrecons';
import { isLiveSet } from '../src/data/liveness';
import { avatarForRung } from '../src/data/opponents';
import type { SetId } from '../src/data/setTitles';
import { STARTER_DECKS, THEME_DECKS } from '../src/data/starterDecks';
import type { GameEvent } from '../src/engine/events';
import { Game } from '../src/engine/Game';
import { createRngState, rngFloat, rngInt, type RngState } from '../src/engine/rng';
import type { Rarity } from '../src/engine/types';
import { claimAllAchievements, syncAchievements } from '../src/meta/Achievements';
import { BOOSTER_SKUS, packPriceForSku } from '../src/meta/boosterSkus';
import { craftCard, craftCost, PLAYSET, shardableCount, shardExcess } from '../src/meta/Collection';
import { collectiblePool } from '../src/meta/collectionFilter';
import {
  applyGauntletResult, applyLimitedMatchResult, applyMatchResult, buyThemeDeck, claimFreeDarlingsDeck, claimFreeStarter,
  deckProductCardIds, grantedDeckBuild, payPremiumDraftEntry, premiumEntryStatus, spendGold, type Difficulty,
} from '../src/meta/Economy';
import { openFirstWinPack } from '../src/meta/firstWinPack';
import { currentDraftPack, grantPremiumDraftPool, pickDraftCard, startDraftRun, type LimitedRun } from '../src/meta/Limited';
import { openPack, packPool } from '../src/meta/PackOpener';
import { applyDailyQuestProgress, claimDailyQuest, dailyQuestStatuses, ensureDailyState, recordDailyWin } from '../src/meta/Quests';
import { freshSave, type SaveData } from '../src/meta/SaveManager';
import { WARCHEST_HAND_SIZE } from '../src/meta/warchest';

export const MILESTONES = [0.25, 0.5, 0.75, 0.9, 1] as const;
const START_DAY_MS = Date.UTC(2026, 6, 6); // a Monday
const DAY_MS = 86_400_000;
const MINUTES = { practice: 10, gauntlet: 12, draft: 14, draftSetup: 14 } as const;
const HUMAN = 0;

export interface PaceProfile {
  id: string;
  name: string;
  /** What this player does, in words. */
  plays: string;
  /** Chance of playing on a weekday (0 = Monday) in the first and last five of the week. */
  weekday: number;
  weekend: number;
  practice: { level: Difficulty; duels: readonly [number, number]; winRate: number };
  /** Extra practice duels a day while a daily quest is unfinished. */
  questChase?: number;
  /** Gauntlet duels a day; the win rate falls in a straight line from the first rung to the last. */
  gauntlet?: { duels: number; firstRung: number; lastRung: number };
  draft?: { matches: number; winRate: number; premium: boolean };
  /** `value`: always the purchase that saves the most toward a full collection. `spread`: any pack, half of them from the newest sets. */
  buys: 'value' | 'spread';
  /** For `spread`: the chance that the next purchase is a shop deck. */
  deckShare?: number;
  sellsExtras?: boolean;
}

export const PACE_PROFILES: readonly PaceProfile[] = [
  { id: 'sporadic', name: 'Sporadic', plays: 'About one day in five, two Medium duels', weekday: 0.2, weekend: 0.2,
    practice: { level: 'medium', duels: [2, 2], winRate: 0.5 }, buys: 'spread', deckShare: 0.15 },
  { id: 'weekend', name: 'Weekend', plays: 'Saturday and Sunday, five Medium duels each', weekday: 0, weekend: 1,
    practice: { level: 'medium', duels: [5, 5], winRate: 0.55 }, buys: 'spread', deckShare: 0.15 },
  { id: 'casual', name: 'Casual', plays: 'Every other day, one or two Easy duels', weekday: 0.5, weekend: 0.5,
    practice: { level: 'easy', duels: [1, 2], winRate: 0.65 }, buys: 'spread', deckShare: 0.15 },
  { id: 'daily', name: 'Daily', plays: 'Nearly every day, three Medium duels and up to two more for quests', weekday: 0.95, weekend: 0.95,
    practice: { level: 'medium', duels: [3, 3], winRate: 0.6 }, questChase: 2, buys: 'spread', deckShare: 0.15 },
  { id: 'climber', name: 'Gauntlet climber', plays: 'Nearly every day, four Gauntlet duels and one Medium duel', weekday: 0.95, weekend: 0.95,
    practice: { level: 'medium', duels: [1, 1], winRate: 0.65 }, gauntlet: { duels: 4, firstRung: 0.85, lastRung: 0.65 }, buys: 'spread', deckShare: 0.15 },
  { id: 'drafter', name: 'Drafter', plays: 'Nearly every day, a three-match Draft (Premium when affordable) and one Medium duel', weekday: 0.95, weekend: 0.95,
    practice: { level: 'medium', duels: [1, 1], winRate: 0.6 }, draft: { matches: 3, winRate: 0.55, premium: true }, buys: 'spread', deckShare: 0 },
  { id: 'collector', name: 'Collector', plays: 'Nearly every day, four Medium duels, and always the best buy for new cards', weekday: 0.95, weekend: 0.95,
    practice: { level: 'medium', duels: [4, 4], winRate: 0.6 }, questChase: 2, buys: 'value', sellsExtras: true },
  { id: 'hardcore', name: 'Hardcore', plays: 'Every day, five Hard duels, three Gauntlet duels, and always the best buy', weekday: 1, weekend: 1,
    practice: { level: 'hard', duels: [5, 5], winRate: 0.65 }, questChase: 3, gauntlet: { duels: 3, firstRung: 0.9, lastRung: 0.7 }, buys: 'value', sellsExtras: true },
];

export type IncomeSource = 'practice' | 'gauntlet' | 'draft' | 'dailyWins' | 'quests' | 'achievements' | 'extraGoals' | 'refunds';
export type Income = Record<IncomeSource, number>;

/** What an extra goal can read about a run besides the save. */
export interface PaceState {
  save: SaveData;
  wins: number;
  rng: RngState;
  notes: Record<string, number>;
}
/** A goal the game does not have yet, tried out for its effect on the pace. */
export interface TrialGoal {
  id: string;
  gold: number;
  done: (state: PaceState) => boolean;
}

export interface PaceOptions {
  seeds?: number;
  years?: number;
  profiles?: readonly PaceProfile[];
  sets?: readonly { sku: string }[];
  trialGoals?: readonly TrialGoal[];
  /** Called once per won duel, for trial goals that need a count the save does not keep. */
  onWin?: (state: PaceState) => void;
}

export interface PaceRun {
  /** Day each milestone was reached, or null. */
  days: (number | null)[];
  hours: (number | null)[];
  /** Share of the pool owned at the end of days 30, 90, 180, 365 and so on, by day. */
  shareAt: Record<number, number>;
  incomeAt: Record<number, Income>;
  goalsAt: Record<number, number>;
  hoursAt: Record<number, number>;
}
export interface PaceResult {
  profile: PaceProfile;
  runs: PaceRun[];
}

const CHECK_DAYS = [30, 60, 90, 180, 365, 730, 1095, 1825] as const;

interface RecordedDuel { events: GameEvent[]; turns: number }
type DuelLibrary = Record<Difficulty, { won: RecordedDuel[]; lost: RecordedDuel[] }>;

/** Real AI duels between starter decks, for the quest events and length a result carries. */
export function recordDuels(perLevel = 60): DuelLibrary {
  const library = {} as DuelLibrary;
  for (const level of ['easy', 'medium', 'hard'] as const) {
    const bucket: DuelLibrary[Difficulty] = { won: [], lost: [] };
    for (let i = 0; i < perLevel || Math.min(bucket.won.length, bucket.lost.length) < 5; i++) {
      const seed = 7_001 + i * 97;
      const mine = grantedDeckBuild(STARTER_DECKS[i % STARTER_DECKS.length]);
      const theirs = grantedDeckBuild(STARTER_DECKS[(i + 1 + (i % 3)) % STARTER_DECKS.length]);
      const game = new Game({
        decks: [mine.cards, theirs.cards], seed, db: CARD_DB, format: 'warchest',
        landReserves: [mine.landReserve!, theirs.landReserve!], startingHandSize: WARCHEST_HAND_SIZE,
      });
      const seats = [buildAI('medium', CARD_DB, seed ^ 0x13579), buildAI(level, CARD_DB, seed ^ 0x5eed)];
      const events = [...game.initialEvents];
      for (let awaiting = game.awaiting; awaiting.kind !== 'gameOver'; awaiting = game.awaiting) {
        const action = seats[awaiting.player].chooseAction(game.viewFor(awaiting.player), game.legalActions(awaiting.player));
        events.push(...game.submit(awaiting.player, action));
      }
      (game.state.winner === HUMAN ? bucket.won : bucket.lost).push({ events, turns: game.state.turn });
    }
    library[level] = bucket;
  }
  return library;
}

const SHOP_DECKS = [
  ...STARTER_DECKS.map((deck) => ({ deck, price: ECONOMY.starterDeckPrice as number })),
  ...THEME_DECKS.map((deck) => ({ deck, price: ECONOMY.preconPrice as number })),
  ...DARLINGS_PRECONS.map((deck) => ({ deck, price: ECONOMY.darlingsPreconPrice as number })),
];
type ShopDeck = (typeof SHOP_DECKS)[number];
type Purchase = { kind: 'pack'; set: SetId; price: number } | { kind: 'deck'; item: ShopDeck; price: number } | { kind: 'craft'; id: string; price: number };

class Player {
  readonly save = freshSave(START_DAY_MS);
  readonly income: Income = { practice: 0, gauntlet: 0, draft: 0, dailyWins: 0, quests: 0, achievements: 0, extraGoals: 0, refunds: 0 };
  readonly state: PaceState;
  minutes = 0;
  private saving: Purchase | null = null;
  private readonly trialDone = new Set<string>();
  private readonly rng: RngState;

  constructor(
    private readonly profile: PaceProfile, seed: number,
    private readonly library: DuelLibrary,
    private readonly shop: Shop,
    private readonly options: PaceOptions,
  ) {
    this.rng = createRngState(seed);
    this.state = { save: this.save, wins: 0, rng: this.rng, notes: {} };
    this.save.tutorialDone = true;
    this.save.gold += ECONOMY.startingGold;
    claimFreeStarter(this.save, CARD_DB, STARTER_DECKS[rngInt(this.rng, STARTER_DECKS.length)]);
    claimFreeDarlingsDeck(this.save, CARD_DB, DARLINGS_PRECONS.find((deck) => deck.id === FREE_DARLINGS_PRECON_ID)!);
  }

  owned(): number {
    let n = 0;
    for (const id of this.shop.pool) if (this.save.collection[id] > 0) n++;
    return n;
  }

  playDay(day: number): void {
    const ms = START_DAY_MS + day * DAY_MS;
    const chance = day % 7 >= 5 ? this.profile.weekend : this.profile.weekday;
    if (rngFloat(this.rng) >= chance) return;
    const today = new Date(ms).toISOString().slice(0, 10);
    ensureDailyState(this.save, today);
    const { practice, gauntlet, draft } = this.profile;
    const duels = practice.duels[0] + rngInt(this.rng, practice.duels[1] - practice.duels[0] + 1);
    for (let i = 0; i < duels; i++) this.practice(today);
    for (let i = 0; i < (gauntlet?.duels ?? 0); i++) this.climb(today);
    for (let i = 0; i < (draft?.matches ?? 0); i++) this.draft(today, ms + i);
    for (let i = 0; i < (this.profile.questChase ?? 0) && this.questsLeft(today); i++) this.practice(today);
    this.spend();
    if (this.goals() > 0) this.spend();
  }

  private questsLeft(today: string): boolean {
    return dailyQuestStatuses(this.save, today).some((quest) => !quest.claimed);
  }

  /** The parts every duel shares: quest progress, the streak, and what the reward was made of. */
  private settle(won: boolean, duel: RecordedDuel, today: string, source: IncomeSource, reward: { gold: number; firstWinBonus: boolean }): void {
    const bonus = reward.firstWinBonus ? ECONOMY.firstWinOfDayBonus : 0;
    this.income[source] += reward.gold - bonus;
    this.income.dailyWins += bonus;
    applyDailyQuestProgress(this.save, CARD_DB, duel.events, today);
    if (won) {
      this.income.dailyWins += recordDailyWin(this.save, today).gold;
      this.state.wins++;
      this.options.onWin?.(this.state);
    }
    dailyQuestStatuses(this.save, today).forEach((quest, i) => {
      if (quest.complete && !quest.claimed) this.income.quests += claimDailyQuest(this.save, i, today).gold;
    });
  }

  private result(level: Difficulty, winRate: number): { won: boolean; duel: RecordedDuel } {
    const won = rngFloat(this.rng) < winRate;
    const duels = this.library[level][won ? 'won' : 'lost'];
    return { won, duel: duels[rngInt(this.rng, duels.length)] };
  }

  private practice(today: string): void {
    const { level, winRate } = this.profile.practice;
    const { won, duel } = this.result(level, winRate);
    this.minutes += MINUTES.practice;
    this.settle(won, duel, today, 'practice', applyMatchResult(this.save, level, won, today, duel.turns));
  }

  private climb(today: string): void {
    const { firstRung, lastRung } = this.profile.gauntlet!;
    const rung = this.save.gauntlet.run?.rung ?? 1;
    const level = avatarForRung(rung).difficulty;
    const last = ECONOMY.gauntletRungGold.length;
    const { won, duel } = this.result(level, firstRung + (lastRung - firstRung) * ((rung - 1) / (last - 1)));
    this.minutes += MINUTES.gauntlet;
    this.settle(won, duel, today, 'gauntlet', applyGauntletResult(this.save, rung, level, won, today, 'dualColor'));
  }

  private draft(today: string, now: number): void {
    const plan = this.profile.draft!;
    if (!this.save.limited.activeRun) {
      this.minutes += MINUTES.draftSetup;
      const premium = plan.premium && this.save.gold >= ECONOMY.premiumDraftEntry && premiumEntryStatus(this.save, today).allowed
        && payPremiumDraftEntry(this.save, today);
      this.save.limited.activeRun = premium ? this.premiumDraft(now)
        : { id: `run-${now}`, mode: 'draft', seed: 1, status: 'matches', matchIndex: 0, wins: 0, losses: 0 } as unknown as LimitedRun;
    }
    const { won, duel } = this.result('medium', plan.winRate);
    this.minutes += MINUTES.draft;
    this.settle(won, duel, today, 'draft', applyLimitedMatchResult(this.save, 'medium', won, today, 'dual', now));
  }

  /** Draft real packs, taking the missing card that would cost the most to craft. */
  private premiumDraft(now: number): LimitedRun {
    const run = startDraftRun(CARD_DB, 1 + rngInt(this.rng, 0x7ffffffe), now, { premium: true });
    let draft = run.draft!;
    const taken = new Set<string>();
    const worth = (id: string): number => (this.save.collection[id] > 0 || taken.has(id) ? 0 : craftCost(CARD_DB, id));
    while (!draft.completed) {
      const pick = currentDraftPack(draft).reduce((best, id) => (worth(id) > worth(best) ? id : best));
      taken.add(pick);
      draft = pickDraftCard(CARD_DB, draft, pick);
    }
    this.income.refunds += grantPremiumDraftPool(this.save, CARD_DB, { ...run, draft }).reduce((sum, card) => sum + card.dupeGold, 0);
    return { ...run, draft, status: 'matches' };
  }

  /** Claim every finished goal; the gold it paid. */
  private goals(): number {
    syncAchievements(this.save, CARD_DB);
    let gold = claimAllAchievements(this.save).gold;
    this.income.achievements += gold;
    for (const goal of this.options.trialGoals ?? []) {
      if (this.trialDone.has(goal.id) || !goal.done(this.state)) continue;
      this.trialDone.add(goal.id);
      this.save.gold += goal.gold;
      this.income.extraGoals += goal.gold;
      gold += goal.gold;
    }
    return gold;
  }

  private spend(): void {
    const free = openFirstWinPack(this.save, CARD_DB, this.rng);
    if (free) this.income.refunds += free.cards.reduce((sum, card) => sum + card.dupeGold, 0);
    if (this.profile.sellsExtras) {
      for (const id of Object.keys(this.save.collection)) {
        if (shardableCount(this.save, id) > 0) this.income.refunds += shardExcess(this.save, CARD_DB, id).gold;
      }
    }
    // A drafter keeps the next Premium entry back.
    const reserve = this.profile.draft?.premium ? ECONOMY.premiumDraftEntry : 0;
    for (;;) {
      this.saving ??= this.choose();
      if (!this.saving || this.save.gold - reserve < this.saving.price) return;
      const buy = this.saving;
      this.saving = null;
      if (buy.kind === 'deck') buyThemeDeck(this.save, CARD_DB, buy.item.deck, buy.price);
      else if (buy.kind === 'craft') craftCard(this.save, CARD_DB, buy.id);
      else if (spendGold(this.save, buy.price)) {
        this.income.refunds += openPack(this.save, CARD_DB, this.rng, buy.set).cards.reduce((sum, card) => sum + card.dupeGold, 0);
      }
    }
  }

  /**
   * The next purchase. A pack or deck is worth what its new cards would cost
   * to craft; once nothing beats crafting, craft the cheapest missing card.
   */
  private choose(): Purchase | null {
    const packs = this.shop.packs
      .map((pack) => ({ pack, worth: this.packWorth(pack) / pack.price }))
      .filter(({ worth }) => worth > 1);
    const decks = SHOP_DECKS.filter(({ deck }) => !this.save.decks.some((own) => own.id === deck.id))
      .map((item) => ({ item, worth: this.deckWorth(item) / item.price }))
      .filter(({ worth }) => worth > 1);
    if (this.profile.buys === 'value') {
      const pack = packs.reduce<(typeof packs)[number] | null>((best, x) => (!best || x.worth > best.worth ? x : best), null);
      const deck = decks.reduce<(typeof decks)[number] | null>((best, x) => (!best || x.worth > best.worth ? x : best), null);
      if (deck && deck.worth >= (pack?.worth ?? 0)) return { kind: 'deck', item: deck.item, price: deck.item.price };
      if (pack) return { kind: 'pack', set: pack.pack.set, price: pack.pack.price };
    } else {
      if (decks.length > 0 && rngFloat(this.rng) < (this.profile.deckShare ?? 0)) {
        const { item } = decks[rngInt(this.rng, decks.length)];
        return { kind: 'deck', item, price: item.price };
      }
      if (packs.length > 0) {
        const newest = packs.filter(({ pack }) => pack.price > ECONOMY.packPrice);
        const from = newest.length > 0 && rngFloat(this.rng) < 0.5 ? newest : packs;
        const { pack } = from[rngInt(this.rng, from.length)];
        return { kind: 'pack', set: pack.set, price: pack.price };
      }
    }
    const missing = this.shop.byCost.find((id) => !(this.save.collection[id] > 0));
    return missing ? { kind: 'craft', id: missing, price: craftCost(CARD_DB, missing) } : null;
  }

  private packWorth(pack: ShopPack): number {
    let worth = 0;
    for (const { rarity, weight, ids } of pack.tiers) {
      const missing = ids.filter((id) => !(this.save.collection[id] > 0)).length;
      if (missing === 0) continue;
      const rolls = ECONOMY.boosterPackSize * weight;
      const open = rarity === 'c' || rarity === 'r' ? missing : ids.filter((id) => (this.save.collection[id] ?? 0) < PLAYSET).length;
      worth += Math.min(missing, rolls * (missing / open)) * ECONOMY.craftCostMult * ECONOMY.dupeGold[rarity];
    }
    return worth;
  }

  private deckWorth({ deck }: ShopDeck): number {
    let worth = 0;
    for (const id of new Set(deckProductCardIds(deck))) {
      if (!CARD_DB[id].supertypes?.includes('basic') && !(this.save.collection[id] > 0)) worth += craftCost(CARD_DB, id);
    }
    return worth;
  }
}

interface ShopPack { set: SetId; price: number; tiers: { rarity: Rarity; weight: number; ids: string[] }[] }
interface Shop { pool: string[]; byCost: string[]; packs: ShopPack[] }

function openShop(sets: readonly { sku: string }[]): Shop {
  const pool = collectiblePool(Object.values(CARD_DB)).map((card) => card.id);
  return {
    pool,
    byCost: [...pool].sort((a, b) => craftCost(CARD_DB, a) - craftCost(CARD_DB, b)),
    packs: sets.filter(({ sku }) => isLiveSet(sku)).map(({ sku }) => ({
      set: sku as SetId,
      price: packPriceForSku(sku, sets),
      tiers: DROPS.tier.map(([rarity, weight]) => ({ rarity, weight: weight / 100, ids: packPool(CARD_DB, rarity, sku as SetId) })),
    })),
  };
}

export function runCollectionPace(options: PaceOptions = {}): { pool: number; results: PaceResult[] } {
  const { seeds = 6, years = 5, profiles = PACE_PROFILES, sets = BOOSTER_SKUS } = options;
  const lastDay = Math.round(years * 365);
  const shop = openShop(sets);
  const library = recordDuels();
  const results = profiles.map((profile) => ({
    profile,
    runs: Array.from({ length: seeds }, (_, sample): PaceRun => {
      const player = new Player(profile, 1 + sample * 7919, library, shop, options);
      const run: PaceRun = { days: MILESTONES.map(() => null), hours: MILESTONES.map(() => null), shareAt: {}, incomeAt: {}, goalsAt: {}, hoursAt: {} };
      for (let day = 0; day < lastDay; day++) {
        player.playDay(day);
        const share = player.owned() / shop.pool.length;
        MILESTONES.forEach((milestone, i) => {
          if (run.days[i] !== null || share < milestone) return;
          run.days[i] = day + 1;
          run.hours[i] = player.minutes / 60;
        });
        if ((CHECK_DAYS as readonly number[]).includes(day + 1)) {
          run.shareAt[day + 1] = share;
          run.incomeAt[day + 1] = { ...player.income };
          run.goalsAt[day + 1] = player.save.achievements.claimed.length;
          run.hoursAt[day + 1] = player.minutes / 60;
        }
        if (share >= 1 && day + 1 >= 365) break;
      }
      return run;
    }),
  }));
  return { pool: shop.pool.length, results };
}

/** The middle run, or null when half the runs or more never got there. */
export function medianReached(values: readonly (number | null)[]): number | null {
  const sorted = values.map((value) => value ?? Number.POSITIVE_INFINITY).sort((a, b) => a - b);
  const middle = sorted[Math.floor(sorted.length / 2)];
  return Number.isFinite(middle) ? middle : null;
}

export function formatDays(days: number | null, years: number): string {
  if (days === null) return `over ${years} y`;
  if (days < 60) return `${days} days`;
  return days < 730 ? `${Math.round(days / 30.4)} months` : `${(days / 365).toFixed(1)} years`;
}

function main(argv: readonly string[]): void {
  const value = (name: string): string | undefined => {
    const at = argv.indexOf(`--${name}`);
    return at >= 0 ? argv[at + 1] : undefined;
  };
  const years = Number(value('years') ?? 5);
  const wanted = value('profiles')?.split(',');
  const unknown = wanted?.filter((id) => !PACE_PROFILES.some((profile) => profile.id === id)) ?? [];
  if (unknown.length > 0) throw new Error(`Unknown profile ${unknown.join(', ')}; choose from ${PACE_PROFILES.map((profile) => profile.id).join(', ')}`);
  const report = runCollectionPace({
    seeds: Number(value('seeds') ?? 6), years,
    profiles: PACE_PROFILES.filter((profile) => !wanted || wanted.includes(profile.id)),
  });
  if (argv.includes('--json')) {
    console.log(JSON.stringify(report));
    return;
  }
  console.log(`Time to own a share of the ${report.pool} cards (one copy each, middle run)\n`);
  console.log(['Player'.padEnd(18), ...MILESTONES.map((m) => `${m * 100}%`.padStart(11))].join(''));
  for (const { profile, runs } of report.results) {
    const cells = MILESTONES.map((_, i) => formatDays(medianReached(runs.map((run) => run.days[i])), years).padStart(11));
    console.log([profile.name.padEnd(18), ...cells].join(''));
  }
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]).toLowerCase() : '';
if (invokedPath === fileURLToPath(import.meta.url).toLowerCase()) main(process.argv.slice(2));
