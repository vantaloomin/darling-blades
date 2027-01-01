/**
 * StoryProgress: the only code that changes `SaveData.story`
 * (docs/plan-story-mode.md, "Meta, save, and economy"). Each function checks
 * everything first and then mutates in place, so a refused call changes
 * nothing; persistence is the caller's (`Services.save.touch()`), the same
 * contract as Economy.ts. Pure and headless: no Phaser, no clock (callers pass
 * `now`), no `Math.random` (every choice derives from the run seed).
 *
 * Rulings applied here: R4 + R10 (unlock chain, predecessor-only counts),
 * R5 (opening boon), R6 (one keep per act cleared, exactly once), R9 (a run
 * counts once it has had three fights, however it ends), S4 (an Act 1 clear
 * is a win), the 2.2 ruling Q3 (2026-12-26: a run carries on from Act 1 into
 * Act 2 with the same deck, and Act 2 can start from the menu once any Act 1
 * is cleared), and the endless rulings E1 to E6 (2026-10-16): endless
 * opens after Act 1 or from the menu once any Act 1 is cleared, a menu run
 * gets a head start, claimants climb and hold the Mandate (game setup only,
 * src/data/story/endless.ts), endless pays only records (no keep, no
 * collection card), and the shared daily seed keeps its best loop of the day
 * however many tries it takes.
 */

import { FEATURES } from '../../config/features';
import { ECONOMY } from '../../config/rules';
import { createRngState, rngShuffle } from '../../engine/rng';
import type { CardDb } from '../../engine/types';
import type { GameConfig } from '../../engine/Game';
import { BOON_RUN_GOLD } from '../../data/story/act1';
import { ACT2_DIVE_FLOOR, ACT2_HEAD_START_PICKS } from '../../data/story/act2';
import {
  endlessBrain,
  endlessClaimantHoldsMandate,
  endlessClaimantLifeBonus,
  ENDLESS_HEAD_START_GOLD,
  ENDLESS_HEAD_START_PICKS,
} from '../../data/story/endless';
import { storyCharacterById } from '../../data/story/characters';
import { storyAvatarById } from '../../data/story/opponents';
import type { Avatar } from '../../data/opponents';
import type { StoryAct, StoryBoonId, StoryCharacter } from '../../data/story/types';
import { addCards, type AddResult } from '../Collection';
import { recordWin } from '../firstWinPack';
import { clampSeed, daySeed, localDateKey, rungSeed } from '../gauntletSeed';
import type { SaveData } from '../SaveManager';
import { WARCHEST_HAND_SIZE } from '../warchest';
import { isDuelNode, storyNodeById, type StoryMap, type StoryNode } from './storyMap';
import {
  applyStoryUnlocks,
  RUN_COUNT_FIGHTS,
  runMap,
  runStageAct,
  storyActByNumber,
  storyRewardPool,
  storyBoonOffers,
  type StoryRun,
  type StoryState,
} from './storyState';

export { RUN_COUNT_FIGHTS, storyBoonOffers } from './storyState';

export type StoryResult<T = object> = ({ ok: true } & T) | { ok: false; reason: string };

function refuse(reason: string): { ok: false; reason: string } {
  return { ok: false, reason };
}

const SR_BOON_SALT = 0x5400;
const REWARD_SALT = 0x5500;
const BOON_REWARD_SALT = 0x5600;
const SHOP_SALT = 0x5800;
const HEAD_START_SALT = 0x5a00;
const DAILY_SALT = 0x5b00;

/** The act (or endless loop, dressed as an act) the run is playing. */
function actOf(run: StoryRun): StoryAct {
  return runStageAct(run);
}

function characterOf(run: StoryRun): StoryCharacter {
  const character = storyCharacterById(run.characterId);
  if (!character) throw new Error(`Unknown story character ${run.characterId}`);
  return character;
}

function seededPick(seed: number, pool: readonly string[], count: number): string[] {
  return rngShuffle(createRngState(clampSeed(seed)), [...pool]).slice(0, count);
}

export function isCharacterUnlocked(story: StoryState, characterId: string): boolean {
  return story.unlockedCharacterIds.includes(characterId);
}

/** A run id unique per (character, start time, seed); a stable reward-key prefix. */
export function storyRunId(characterId: string, seed: number, now: number): string {
  return `${characterId}-${Math.max(0, Math.trunc(now)).toString(36)}-${clampSeed(seed).toString(36)}`;
}

/** The exactly-once key for an act's keep (R6). */
export function keepRewardKey(runId: string, act: number): string {
  return `${runId}:act${act}:keep`;
}

/** Whether players can reach an act: Act 1 always, a later one once its switch is on. */
export function isStoryActLive(act: number): boolean {
  if (!storyActByNumber(act)) return false;
  return act === 1 || (act === 2 && FEATURES.storyAct2Live);
}

/** Whether a run may start at an act: Act 1 always, Act 2 once any heroine has cleared Act 1. */
export function isStoryActOpen(story: StoryState, act: number): boolean {
  return isStoryActLive(act) && (act === 1 || hasClearedAct1(story));
}

/**
 * Start a run at Act 1, or at a later open act. Refuses a locked or unknown
 * character, or a second run while one is active. A run that starts past Act 1
 * has the starter deck, that act's start gold and its head-start card picks
 * waiting; the opening boon is still to choose.
 */
export function startRun(
  story: StoryState,
  characterId: string,
  seed: number,
  now: number,
  options: { act?: number } = {},
): StoryResult<{ run: StoryRun }> {
  const character = storyCharacterById(characterId);
  if (!character) return refuse('Unknown character.');
  if (!isCharacterUnlocked(story, characterId)) return refuse('That character is locked.');
  if (story.activeRun) return refuse('A run is already in progress.');
  const runSeed = clampSeed(seed);
  const act = storyActByNumber(options.act ?? 1);
  if (!act || !isStoryActLive(act.act)) return refuse('No act to play.');
  if (!isStoryActOpen(story, act.act)) return refuse('Clear Act 1 first.');
  const run: StoryRun = {
    runId: storyRunId(characterId, runSeed, now),
    seed: runSeed,
    dailyDateKey: null,
    characterId,
    boonId: null,
    phase: 'act',
    act: act.act,
    endlessLoop: 0,
    nodeId: null,
    visitedNodeIds: [],
    nodeResolved: false,
    deck: [...character.starterDeck],
    gold: act.economy.startGold,
    pendingCardRewards: [],
    fightsPlayed: 0,
    counted: false,
  };
  if (act.act === 2) run.pendingCardRewards = headStartOffers(run, ACT2_HEAD_START_PICKS);
  story.activeRun = run;
  return { ok: true, run };
}

/** The SR card the `sr-card` boon adds for this run (seeded, from the character's pool). */
export function srBoonCard(run: Pick<StoryRun, 'seed' | 'characterId'>, db: CardDb): string | null {
  const character = storyCharacterById(run.characterId);
  if (!character) return null;
  const srs = character.rewardPool.filter((id) => db[id]?.rarity === 'sr');
  return seededPick(rungSeed(run.seed, SR_BOON_SALT), srs, 1)[0] ?? null;
}

/**
 * Choose the opening boon (R5), once, before the first node. `trim-two` needs
 * the two cards to remove (`removeCardIds`, two copies taken from the deck).
 */
export function chooseBoon(
  story: StoryState,
  db: CardDb,
  boonId: StoryBoonId,
  options: { removeCardIds?: readonly [string, string] } = {},
): StoryResult {
  const run = story.activeRun;
  if (!run) return refuse('No run in progress.');
  if (run.boonId !== null) return refuse('The boon is already chosen.');
  if (!storyBoonOffers(run.seed).includes(boonId)) return refuse('That boon is not offered this run.');
  const act = actOf(run);
  switch (boonId) {
    case 'run-gold':
      run.gold += BOON_RUN_GOLD;
      break;
    case 'sr-card': {
      const card = srBoonCard(run, db);
      if (!card) return refuse('No SR card to give.');
      run.deck.push(card);
      break;
    }
    case 'trim-two': {
      const remove = options.removeCardIds;
      if (!remove) return refuse('Choose two cards to remove.');
      if (run.deck.length - 2 < act.economy.minDeckSize) return refuse('The deck is too small to trim.');
      const deck = [...run.deck];
      for (const id of remove) {
        const at = deck.indexOf(id);
        if (at < 0) return refuse('That card is not in the deck.');
        deck.splice(at, 1);
      }
      run.deck = deck;
      break;
    }
    case 'first-fight-reward':
      break; // paid out by recordFight after the first won fight
  }
  run.boonId = boonId;
  return { ok: true };
}

export function currentStoryNode(run: StoryRun, map: StoryMap = runMap(run)): StoryNode | null {
  return run.nodeId ? storyNodeById(map, run.nodeId) ?? null : null;
}

/** Nodes the run may enter next (empty while the current node is unfinished or a reward waits). */
export function legalNextNodes(story: StoryState): StoryNode[] {
  const run = story.activeRun;
  if (!run || run.boonId === null || run.pendingCardRewards.length > 0) return [];
  const map = runMap(run);
  if (run.nodeId === null) return [...map.floors[0]];
  if (!run.nodeResolved) return [];
  const current = storyNodeById(map, run.nodeId);
  return current ? current.nextNodeIds.map((id) => storyNodeById(map, id)!) : [];
}

export function enterNode(story: StoryState, nodeId: string): StoryResult<{ node: StoryNode }> {
  const run = story.activeRun;
  if (!run) return refuse('No run in progress.');
  const node = legalNextNodes(story).find((candidate) => candidate.id === nodeId);
  if (!node) return refuse('That node cannot be entered now.');
  run.nodeId = node.id;
  run.visitedNodeIds.push(node.id);
  run.nodeResolved = false;
  return { ok: true, node };
}

/** R9: count the run once it has three fights. Returns true only the one time it counts. */
function countRunIfDue(story: StoryState, run: StoryRun): boolean {
  if (run.counted || run.fightsPlayed < RUN_COUNT_FIGHTS) return false;
  story.countedRuns[run.characterId] = (story.countedRuns[run.characterId] ?? 0) + 1;
  run.counted = true;
  return true;
}

/** S4: clearing Act 1 is a win. Called once, by `recordFight` on the boss win. */
function completeAct1(story: StoryState, run: StoryRun): void {
  story.wins[run.characterId] = (story.wins[run.characterId] ?? 0) + 1;
}

export function cardRewardOptions(run: StoryRun, node: StoryNode, salt = REWARD_SALT): string[] {
  return seededPick(rungSeed(node.seed, salt), storyRewardPool(run), actOf(run).economy.rewardChoices);
}

export interface FightRecord {
  /** True the one time this fight made the run count (R9). */
  countedNow: boolean;
  /** Characters this result unlocked. */
  unlocked: string[];
  /** A loss ends the run. */
  runEnded: boolean;
  /** The act this win cleared (its boss beaten); null otherwise. */
  actCleared: number | null;
  /** The endless loop this win cleared (its claimant beaten); null otherwise. */
  loopCleared: number | null;
}

/**
 * Record the current duel node's result, once. A win pays run gold and offers
 * a card reward (the boss pays the act clear instead); a loss ends the run.
 */
export function recordFight(story: StoryState, result: 'win' | 'loss'): StoryResult<FightRecord> {
  const run = story.activeRun;
  if (!run) return refuse('No run in progress.');
  const map = runMap(run);
  const node = currentStoryNode(run, map);
  if (!node || !isDuelNode(node)) return refuse('The run is not at a duel.');
  if (run.nodeResolved) return refuse('This duel is already recorded.');

  run.fightsPlayed++;
  run.nodeResolved = true;
  const countedNow = countRunIfDue(story, run);
  let actCleared: number | null = null;
  let loopCleared: number | null = null;
  let runEnded = false;
  if (result === 'loss') {
    story.activeRun = null;
    runEnded = true;
  } else if (node.kind === 'boss' && run.phase === 'act') {
    if (run.act === 1) completeAct1(story, run);
    if (run.act === 2) story.act2Wins[run.characterId] = (story.act2Wins[run.characterId] ?? 0) + 1;
    actCleared = run.act;
  } else {
    // An endless claimant pays like an elite and also offers a card, since the
    // run goes on (there is no act keep in endless).
    if (node.kind === 'boss') {
      loopCleared = run.endlessLoop;
      recordEndlessLoop(story, run, loopCleared);
    }
    const economy = actOf(run).economy;
    run.gold += node.kind === 'fight' ? economy.fightGold : economy.eliteGold;
    run.pendingCardRewards.push(cardRewardOptions(run, node));
    if (run.boonId === 'first-fight-reward' && run.fightsPlayed === 1) {
      run.pendingCardRewards.push(cardRewardOptions(run, node, BOON_REWARD_SALT));
    }
  }
  const unlocked = applyStoryUnlocks(story);
  return { ok: true, countedNow, unlocked, runEnded, actCleared, loopCleared };
}

/** Take (a card id) or skip (null) the oldest waiting card reward. */
export function takeCardReward(story: StoryState, cardId: string | null): StoryResult {
  const run = story.activeRun;
  if (!run) return refuse('No run in progress.');
  const offer = run.pendingCardRewards[0];
  if (!offer) return refuse('No card reward is waiting.');
  if (cardId !== null && !offer.includes(cardId)) return refuse('That card is not offered.');
  run.pendingCardRewards.shift();
  if (cardId !== null) run.deck.push(cardId);
  return { ok: true };
}

function unresolvedNode(run: StoryRun | null, kind: StoryNode['kind']): StoryNode | null {
  if (!run || run.nodeResolved) return null;
  const node = currentStoryNode(run);
  return node && node.kind === kind ? node : null;
}

// Events resolve in storyEvents.ts (resolveStoryEvent).

export interface ShopOffer {
  cardId: string;
  price: number;
}

export function shopStock(run: StoryRun, node: StoryNode, db: CardDb): ShopOffer[] {
  const economy = actOf(run).economy;
  return seededPick(rungSeed(node.seed, SHOP_SALT), storyRewardPool(run), economy.shopStock)
    .map((cardId) => ({ cardId, price: economy.shopPrice[db[cardId].rarity] }));
}

/** Buy any of the shop's cards into the run deck (each at most once) and leave. */
export function resolveShop(story: StoryState, db: CardDb, buyCardIds: readonly string[]): StoryResult {
  const run = story.activeRun;
  const node = unresolvedNode(run, 'shop');
  if (!run || !node) return refuse('The run is not at a shop.');
  if (new Set(buyCardIds).size !== buyCardIds.length) return refuse('Each card can be bought once.');
  const stock = shopStock(run, node, db);
  let total = 0;
  for (const id of buyCardIds) {
    const offer = stock.find((entry) => entry.cardId === id);
    if (!offer) return refuse('That card is not for sale here.');
    total += offer.price;
  }
  if (total > run.gold) return refuse('Not enough run gold.');
  run.gold -= total;
  run.deck.push(...buyCardIds);
  run.nodeResolved = true;
  return { ok: true };
}

/** A rest removes one card from the run deck (or none) and moves on. */
export function resolveRest(story: StoryState, removeCardId: string | null): StoryResult {
  const run = story.activeRun;
  const node = unresolvedNode(run, 'rest');
  if (!run || !node) return refuse('The run is not at a rest.');
  if (removeCardId !== null) {
    const at = run.deck.indexOf(removeCardId);
    if (at < 0) return refuse('That card is not in the deck.');
    if (run.deck.length - 1 < actOf(run).economy.minDeckSize) return refuse('The deck is too small to trim.');
    run.deck.splice(at, 1);
  }
  run.nodeResolved = true;
  return { ok: true };
}

/** Whether the run has beaten its act's boss (and has not gone on). */
export function isActCleared(run: StoryRun | null): boolean {
  if (!run || run.phase !== 'act' || !run.nodeResolved || !run.nodeId) return false;
  return run.nodeId === runMap(run).bossId;
}

/** Whether the run has beaten Act 1's boss (and has not gone on). */
export function isAct1Cleared(run: StoryRun | null): boolean {
  return isActCleared(run) && run?.act === 1;
}

/** Whether any heroine has ever cleared Act 1. */
function hasClearedAct1(story: StoryState): boolean {
  return Object.values(story.wins).some((wins) => wins > 0);
}

/** The act a cleared run can carry on into; null when there is none, or it is not live. */
export function nextStoryAct(run: StoryRun): number | null {
  return isActCleared(run) && isStoryActLive(run.act + 1) ? run.act + 1 : null;
}

/** Put a run at the start of its next map: no node entered yet. */
function clearPath(run: StoryRun): void {
  run.nodeId = null;
  run.visitedNodeIds = [];
  run.nodeResolved = false;
}

/**
 * Carry a cleared run on into the next act (Q3, 2026-12-26). Refused until the
 * act's keep is claimed, so the keep can never be skipped. The run deck, gold
 * and fight count carry on.
 */
export function enterNextAct(story: StoryState): StoryResult<{ run: StoryRun }> {
  const run = story.activeRun;
  if (!run) return refuse('No run in progress.');
  if (!isActCleared(run)) return refuse('The act is not cleared.');
  const next = nextStoryAct(run);
  if (next === null) return refuse('There is no next act.');
  if (!story.claimedRewardKeys.includes(keepRewardKey(run.runId, run.act))) return refuse('Keep a card first.');
  run.act = next;
  clearPath(run);
  return { ok: true, run };
}

/** Whether entering this node is the run's arrival at the Dragon Court, where the `dive2` scene plays. */
export function isAct2Dive(run: StoryRun, node: Pick<StoryNode, 'floor'>): boolean {
  return run.phase === 'act' && run.act === 2 && node.floor === ACT2_DIVE_FLOOR;
}

// ------------------------------------------------------------------ endless

/** Endless opens from the menu once any heroine has cleared Act 1 (P9). */
export function isEndlessOpen(story: StoryState): boolean {
  return hasClearedAct1(story);
}

/** The daily's date key (`YYYY-MM-DD`) for a timestamp, on the player's local calendar (as the Tower's daily roster). */
export function endlessDateKey(ts: number): string {
  const key = localDateKey(ts);
  const y = Math.floor(key / 10000);
  const m = Math.floor(key / 100) % 100;
  const d = key % 100;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** The shared daily seed for a local date key (`YYYY-MM-DD`): the same for every player and heroine (E5). */
export function dailyEndlessSeed(dateKey: string): number {
  const digits = Number(dateKey.replace(/-/g, ''));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !Number.isSafeInteger(digits)) throw new Error(`Bad date key ${dateKey}`);
  return clampSeed(rungSeed(daySeed(digits), DAILY_SALT));
}

/** E3: the head-start card picks a menu-started endless run offers before loop 1. */
export function endlessHeadStartOffers(run: Pick<StoryRun, 'seed' | 'characterId'>): string[][] {
  return headStartOffers({ ...run, phase: 'endless', act: 1 }, ENDLESS_HEAD_START_PICKS);
}

/** The card picks a run started past Act 1 takes before its first node. */
function headStartOffers(run: Pick<StoryRun, 'seed' | 'characterId' | 'phase' | 'act'>, picks: number): string[][] {
  const choices = runStageAct({ act: 1, phase: 'act', endlessLoop: 0 }).economy.rewardChoices;
  return Array.from({ length: picks }, (_, i) =>
    seededPick(rungSeed(run.seed, HEAD_START_SALT + i), storyRewardPool(run), choices));
}

/**
 * Start an endless run from the menu (P9, E3): loop 1 with the starter deck,
 * the opening boon still to choose, ENDLESS_HEAD_START_PICKS card picks
 * waiting and ENDLESS_HEAD_START_GOLD run gold. `dailyDateKey` marks the
 * shared daily seed's run (its seed must be that day's). Refused before any
 * Act 1 clear, for a locked character, or while a run is active.
 */
export function startEndlessRun(
  story: StoryState,
  characterId: string,
  seed: number,
  now: number,
  options: { dailyDateKey?: string } = {},
): StoryResult<{ run: StoryRun }> {
  const character = storyCharacterById(characterId);
  if (!character) return refuse('Unknown character.');
  if (!isEndlessOpen(story)) return refuse('Clear Act 1 first.');
  if (!isCharacterUnlocked(story, characterId)) return refuse('That character is locked.');
  if (story.activeRun) return refuse('A run is already in progress.');
  const runSeed = clampSeed(seed);
  const dailyDateKey = options.dailyDateKey ?? null;
  if (dailyDateKey !== null && dailyEndlessSeed(dailyDateKey) !== runSeed) return refuse('That is not the daily seed.');
  const run: StoryRun = {
    runId: storyRunId(characterId, runSeed, now),
    seed: runSeed,
    dailyDateKey,
    characterId,
    boonId: null,
    phase: 'endless',
    act: 1,
    endlessLoop: 1,
    nodeId: null,
    visitedNodeIds: [],
    nodeResolved: false,
    deck: [...character.starterDeck],
    gold: ENDLESS_HEAD_START_GOLD,
    pendingCardRewards: [],
    fightsPlayed: 0,
    counted: false,
  };
  run.pendingCardRewards = endlessHeadStartOffers(run);
  story.activeRun = run;
  return { ok: true, run };
}

/**
 * Go on into endless after Act 1 (P9): only once the act is cleared and its
 * keep is claimed, so the keep can never be skipped. The run deck, gold and
 * fight count carry on into loop 1.
 */
export function enterEndless(story: StoryState): StoryResult<{ run: StoryRun }> {
  const run = story.activeRun;
  if (!run) return refuse('No run in progress.');
  if (!isAct1Cleared(run)) return refuse('The act is not cleared.');
  if (!story.claimedRewardKeys.includes(keepRewardKey(run.runId, run.act))) return refuse('Keep a card first.');
  run.phase = 'endless';
  run.endlessLoop = 1;
  clearPath(run);
  return { ok: true, run };
}

/** Whether the run has beaten its current endless loop's claimant. */
export function isEndlessLoopCleared(run: StoryRun | null): boolean {
  if (!run || run.phase !== 'endless' || !run.nodeResolved || !run.nodeId) return false;
  return run.nodeId === runMap(run).bossId;
}

/** Move on to the next endless loop, once the claimant is beaten and her card reward taken. */
export function nextEndlessLoop(story: StoryState): StoryResult<{ loop: number }> {
  const run = story.activeRun;
  if (!run) return refuse('No run in progress.');
  if (!isEndlessLoopCleared(run)) return refuse('The loop is not cleared.');
  if (run.pendingCardRewards.length > 0) return refuse('Take or skip the card reward first.');
  run.endlessLoop++;
  clearPath(run);
  return { ok: true, loop: run.endlessLoop };
}

/**
 * Keep the endless records (E4, E6): the deepest loop cleared per heroine and,
 * on a daily run, the best loop of that day. Records only rise; a new day's
 * daily replaces the old one.
 */
function recordEndlessLoop(story: StoryState, run: StoryRun, loopCleared: number): void {
  const best = story.endless.bestLoop;
  best[run.characterId] = Math.max(best[run.characterId] ?? 0, loopCleared);
  if (run.dailyDateKey === null) return;
  const daily = story.endless.daily;
  story.endless.daily = daily && daily.dateKey === run.dailyDateKey
    ? { dateKey: daily.dateKey, bestLoop: Math.max(daily.bestLoop, loopCleared) }
    : { dateKey: run.dailyDateKey, bestLoop: loopCleared };
}

/** Today's daily best, or 0 when the stored daily is another day's (or none). */
export function dailyBestLoop(story: StoryState, dateKey: string): number {
  const daily = story.endless.daily;
  return daily && daily.dateKey === dateKey ? daily.bestLoop : 0;
}

/**
 * End the run by choice (an abandon, or leaving after a clear). A run with
 * three fights already counted when its third fight was recorded, so this
 * never counts twice; it only applies R9 for a run that somehow reached three
 * without counting.
 */
export function abandonRun(story: StoryState): StoryResult<{ countedNow: boolean; unlocked: string[] }> {
  const run = story.activeRun;
  if (!run) return refuse('No run in progress.');
  const countedNow = countRunIfDue(story, run);
  story.activeRun = null;
  return { ok: true, countedNow, unlocked: applyStoryUnlocks(story) };
}

/** Cards the act's keep may take: one copy of any card in the run deck. */
export function keepOptions(run: StoryRun): string[] {
  return [...new Set(run.deck)].sort();
}

/**
 * R6: keep one card from the run deck after clearing an act. The reward key is
 * recorded in the same mutation that grants the card through the collection's
 * own grant helper, so a reload, retry or import never grants it twice: a
 * second claim with the same key is refused and changes nothing.
 */
export function claimKeep(save: SaveData, db: CardDb, cardId: string): StoryResult<{ key: string; grant: AddResult }> {
  const story = save.story;
  const run = story.activeRun;
  if (!run) return refuse('No run in progress.');
  if (!isActCleared(run)) return refuse('The act is not cleared.');
  const key = keepRewardKey(run.runId, run.act);
  if (story.claimedRewardKeys.includes(key)) return refuse('This keep is already claimed.');
  if (!keepOptions(run).includes(cardId) || !db[cardId]) return refuse('That card is not in the run deck.');
  const [grant] = addCards(save, db, [cardId]);
  story.claimedRewardKeys.push(key);
  return { ok: true, key, grant };
}

const BRAIN_RANK: Readonly<Record<Avatar['difficulty'], number>> = { easy: 0, medium: 1, hard: 2 };

/** The brain an avatar plays at a kind of node: her own, or the act's cap when that is weaker. */
export function actBrain(act: StoryAct, kind: StoryNode['kind'], own: Avatar['difficulty']): Avatar['difficulty'] {
  const cap = kind === 'fight' || kind === 'elite' ? act.brainCap?.[kind] : undefined;
  return cap !== undefined && BRAIN_RANK[cap] < BRAIN_RANK[own] ? cap : own;
}

/** Everything a duel at a node needs, as an ordinary engine config plus its labels. */
export interface StoryDuelSetup {
  config: GameConfig;
  avatarId: string;
  nodeId: string;
  nodeKind: StoryNode['kind'];
  /** The opponent's brain: the avatar's own, or as its act or endless loop (E2) caps it. */
  difficulty: Avatar['difficulty'];
}

/**
 * Compile the current node's duel to an ordinary Darlings-format GameConfig:
 * the run deck with the character's Darling and reserve against the avatar's
 * own Darlings deck. No engine change: the engine enforces no deck size.
 */
export function storyDuelSetup(story: StoryState, db: CardDb): StoryResult<{ setup: StoryDuelSetup }> {
  const run = story.activeRun;
  if (!run) return refuse('No run in progress.');
  const node = currentStoryNode(run);
  if (!node || !isDuelNode(node) || run.nodeResolved || !node.avatarId) return refuse('The run is not at a duel.');
  const character = characterOf(run);
  const avatar = storyAvatarById(node.avatarId);
  // E2: an endless claimant may start holding the Mandate and with extra life.
  const claimant = node.kind === 'boss' && run.phase === 'endless';
  const lifeBonus = claimant ? endlessClaimantLifeBonus(run.endlessLoop) : 0;
  const holdsMandate = claimant
    ? endlessClaimantHoldsMandate(run.endlessLoop)
    : node.kind === 'boss' && actOf(run).bossHoldsMandate === true;
  return {
    ok: true,
    setup: {
      avatarId: avatar.id,
      nodeId: node.id,
      nodeKind: node.kind,
      difficulty: run.phase === 'endless' ? endlessBrain(run.endlessLoop, avatar.difficulty) : actBrain(actOf(run), node.kind, avatar.difficulty),
      config: {
        decks: [[...run.deck], [...avatar.darlingsDeck]],
        seed: node.seed,
        db,
        format: 'darlings',
        landReserves: [[...character.landReserve], [...avatar.landReserve]],
        darlings: [character.darlingId, avatar.darlingId],
        startingHandSize: WARCHEST_HAND_SIZE,
        ...(lifeBonus > 0 ? { lifeBonus: [0, lifeBonus] as [number, number] } : {}),
        ...(holdsMandate ? { startingMandateHolder: 1 as const } : {}),
      },
    },
  };
}

/** The launch context a story duel carries: which run, which node (DuelScene's `data.story`). */
export interface StoryDuelRef {
  runId: string;
  nodeId: string;
}

/** Whether `ref` names the active run's current duel node and that duel is not yet recorded. */
export function isOpenStoryDuel(story: StoryState, ref: StoryDuelRef): boolean {
  const run = story.activeRun;
  if (!run || run.runId !== ref.runId || run.nodeId !== ref.nodeId || run.nodeResolved) return false;
  const node = currentStoryNode(run);
  return node !== null && isDuelNode(node);
}

/**
 * `storyDuelSetup` for a launch context: refused unless `ref` is the active
 * run's current, unrecorded duel, so a stale launch (another run, a node the
 * run has left) never builds a game.
 */
export function storyDuelSetupFor(
  story: StoryState,
  db: CardDb,
  ref: StoryDuelRef,
): StoryResult<{ setup: StoryDuelSetup }> {
  if (!isOpenStoryDuel(story, ref)) return refuse('That duel is no longer waiting.');
  return storyDuelSetup(story, db);
}

/** Match difficulty, one of the save's stats keys (Economy's `Difficulty`). */
type StatsDifficulty = 'easy' | 'medium' | 'hard';

export interface StoryDuelOutcome extends FightRecord {
  /** Save gold paid: only the first-win-of-day bonus, as Limited pays it. */
  gold: number;
  firstWinBonus: boolean;
}

/**
 * Apply a finished story duel to the save, once: `recordFight` on the run, the
 * match into the account stats (wins, losses, per difficulty, first win of the
 * day) the way a Limited match counts, and the open-duel mark cleared. Refused,
 * changing nothing, unless `ref` is the active run's current unrecorded duel,
 * so a second apply (a retry, a reload, a crash recovery) never records twice.
 * The daily streak and achievements stay with the caller, as for Limited.
 */
export function applyStoryDuelResult(
  save: SaveData,
  ref: StoryDuelRef,
  won: boolean,
  difficulty: StatsDifficulty,
  today: string,
): StoryResult<StoryDuelOutcome> {
  if (!isOpenStoryDuel(save.story, ref)) return refuse('That duel is no longer waiting.');
  const recorded = recordFight(save.story, won ? 'win' : 'loss');
  if (!recorded.ok) return recorded;
  if (save.openDuel?.mode === 'story') delete save.openDuel;
  let gold = 0;
  let firstWinBonus = false;
  if (won) {
    recordWin(save, difficulty);
    if (save.stats.lastWinDay !== today) {
      save.stats.lastWinDay = today;
      gold = ECONOMY.firstWinOfDayBonus;
      firstWinBonus = true;
    }
  } else {
    save.stats.losses++;
    save.stats.byDifficulty[difficulty].l++;
  }
  save.gold += gold;
  return {
    ok: true,
    countedNow: recorded.countedNow,
    unlocked: recorded.unlocked,
    runEnded: recorded.runEnded,
    actCleared: recorded.actCleared,
    loopCleared: recorded.loopCleared,
    gold,
    firstWinBonus,
  };
}


/** Record that a story scene has been shown (it can still be replayed; this only remembers it was seen). */
export function markSceneSeen(story: StoryState, sceneId: string): void {
  if (!story.seenSceneIds.includes(sceneId)) story.seenSceneIds.push(sceneId);
}

/** Whether the map key should open by itself: only the first time a map is ever seen. */
export function mapKeyDue(story: StoryState): boolean {
  return !story.seenMapKey;
}

/** Record that the map key has been shown; it never opens by itself again. */
export function markMapKeySeen(story: StoryState): void {
  story.seenMapKey = true;
}
