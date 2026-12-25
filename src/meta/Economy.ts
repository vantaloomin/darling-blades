import { FEATURES } from '../config/features';
import { ECONOMY, RULES } from '../config/rules';
import { FREE_DARLINGS_PRECON_ID, type DarlingsPrecon } from '../data/darlingsPrecons';
import type { DeckList } from '../data/starterDecks';
import type { CardDb } from '../engine/types';
import { def } from '../engine/types';
import { addCard } from './Collection';
import { generateDeckId } from './DeckStorage';
import { recordWin } from './firstWinPack';
import type { OpenDuel, SaveData, SavedDeck } from './SaveManager';
import type { LimitedDeckStyle } from './Limited';
import { applyStoryDuelResult } from './story/StoryProgress';
import { PLAIN_VARIANT } from './variants';

export type Difficulty = 'easy' | 'medium' | 'hard';

export interface MatchReward {
  gold: number;
  firstWinBonus: boolean;
  /** Loss payout zeroed because the match ended before minTurnsForLossGold. */
  tooEarly: boolean;
}

/** Record a match result and pay out gold (+first-win-of-day bonus).
 * `turns` is the engine's per-player turn counter at game end; a loss (concede
 * included) before ECONOMY.minTurnsForLossGold pays nothing — the loss still
 * counts in stats. */
export function applyMatchResult(
  save: SaveData,
  difficulty: Difficulty,
  won: boolean,
  today: string, // YYYY-MM-DD
  turns: number,
  /** The level the record keeps it under: Practice's Expert and Master pay as Hard but count as themselves. */
  recordAs: keyof SaveData['stats']['byDifficulty'] = difficulty,
): MatchReward {
  let gold: number;
  let firstWinBonus = false;
  let tooEarly = false;
  if (won) {
    gold = ECONOMY.winGold[difficulty];
    recordWin(save, recordAs);
    if (save.stats.lastWinDay !== today) {
      save.stats.lastWinDay = today;
      gold += ECONOMY.firstWinOfDayBonus;
      firstWinBonus = true;
    }
  } else {
    tooEarly = turns < ECONOMY.minTurnsForLossGold;
    gold = tooEarly ? 0 : ECONOMY.lossGold;
    save.stats.losses++;
    save.stats.byDifficulty[recordAs].l++;
  }
  save.gold += gold;
  return { gold, firstWinBonus, tooEarly };
}

export interface GauntletReward {
  gold: number;
  firstWinBonus: boolean;
  runOver: boolean; // the run ended (cleared, lost, or completed)
  completed: boolean; // full gauntlet clear
  nextRung: number | null; // rung to fight next, or null if the run is over
}

export interface LimitedMatchReward {
  gold: number;
  firstWinBonus: boolean;
  runOver: boolean;
  wins: number;
  losses: number;
  nextMatch: number | null;
}

export type GauntletClearStyle = 'monoColor' | 'dualColor';

/**
 * Record a gauntlet match and advance/reset the run.
 *
 * The rung's `difficulty` is passed in (not derived from opponents.ts) so the
 * meta layer stays free of data-layer coupling. Win → pay the rung's gold and
 * climb (the final rung pays the completion bonus and ends the run); loss → pay the
 * standard loss gold and reset the run.
 */
export function applyGauntletResult(
  save: SaveData,
  rung: number, // 1-based rung just played
  difficulty: Difficulty,
  won: boolean,
  today: string, // YYYY-MM-DD
  clearStyle?: GauntletClearStyle,
): GauntletReward {
  const g = save.gauntlet;
  delete save.openDuel;
  let gold: number;
  let firstWinBonus = false;
  let completed = false;
  let nextRung: number | null = null;

  if (won) {
    gold = ECONOMY.gauntletRungGold[rung - 1] ?? 0;
    recordWin(save, difficulty);
    if (save.stats.lastWinDay !== today) {
      save.stats.lastWinDay = today;
      gold += ECONOMY.firstWinOfDayBonus;
      firstWinBonus = true;
    }
    g.bestRung = Math.max(g.bestRung, rung);
    if (rung >= ECONOMY.gauntletRungGold.length) {
      gold += ECONOMY.gauntletCompletionBonus;
      g.completions++;
      if (clearStyle) g.clearStyles[clearStyle]++;
      g.run = null;
      completed = true;
    } else {
      nextRung = rung + 1;
      // Carry the run's fixed seed forward — every rung of the run derives its
      // duel seed from it (src/meta/gauntletSeed.ts), so the run stays a single
      // reproducible sequence as it climbs.
      const startedAt = g.run?.startedAt ?? Date.now();
      const seed = g.run?.seed ?? ((startedAt & 0x7fffffff) || 1);
      const rosterDay = g.run?.rosterDay ?? 0;
      const rosterSeed = g.run?.rosterSeed ?? 0;
      g.run = { rung: nextRung, startedAt, seed, rosterDay, rosterSeed };
    }
  } else {
    gold = ECONOMY.lossGold;
    save.stats.losses++;
    save.stats.byDifficulty[difficulty].l++;
    g.run = null;
  }

  save.gold += gold;
  return { gold, firstWinBonus, runOver: nextRung === null, completed, nextRung };
}

/** Record one Limited match; pays first-win immediately and free-run gold after match 3. */
export function applyLimitedMatchResult(
  save: SaveData,
  difficulty: Difficulty,
  won: boolean,
  today: string,
  deckStyle: LimitedDeckStyle,
  now = Date.now(),
): LimitedMatchReward {
  const run = save.limited.activeRun;
  if (!run || run.status !== 'matches') throw new Error('No active Limited match to resolve');
  delete save.openDuel;

  let gold = 0;
  let firstWinBonus = false;
  if (won) {
    run.wins++;
    recordWin(save, difficulty);
    if (save.stats.lastWinDay !== today) {
      save.stats.lastWinDay = today;
      gold += ECONOMY.firstWinOfDayBonus;
      firstWinBonus = true;
    }
  } else {
    run.losses++;
    save.stats.losses++;
    save.stats.byDifficulty[difficulty].l++;
  }

  run.matchIndex++;
  const runOver = run.matchIndex >= 3;
  let nextMatch: number | null = run.matchIndex;
  if (runOver) {
    // Premium's 1,000g entry buys the 45 kept picks. It never also pays the
    // free-run record reward; first-win and streak rewards remain daily-level
    // rewards and are intentionally handled above/by Quests.
    const rewardGold = run.premium ? 0 : ECONOMY.limitedRunGold[run.wins] ?? 0;
    gold += rewardGold;
    save.limited.bestDraftWins = Math.max(save.limited.bestDraftWins, run.wins);
    save.limited.history.unshift({
      id: run.id,
      mode: run.mode,
      seed: run.seed,
      wins: run.wins,
      losses: run.losses,
      deckStyle,
      completedAt: now,
      rewardGold,
      ...(run.premium ? { premium: true } : {}),
    });
    save.limited.history = save.limited.history.slice(0, 20);
    save.limited.activeRun = null;
    nextMatch = null;
  }

  save.gold += gold;
  return { gold, firstWinBonus, runOver, wins: run.wins, losses: run.losses, nextMatch };
}

/**
 * Mark a Tower rung, Limited match or story duel as begun. Call once the deal exists: the
 * record stays until the result is applied (both apply functions clear it),
 * so a duel left by closing the app is still marked on the next launch.
 * (A story result clears it in `applyStoryDuelResult`.)
 */
export function markDuelOpen(save: SaveData, duel: OpenDuel): void {
  save.openDuel = duel;
}

/**
 * Record a marked duel that never reached its result as a loss, exactly as a
 * concede would: a saved duel the player gives up, or on launch one that was
 * marked but has no saved record to resume (`SavedDuelSlot`). Every marked mode
 * deals a fixed seed per rung, match or story node, so without this a player
 * could drop a losing duel and replay the same deal with the opponent's cards
 * known. A record that no longer matches the active run is dropped without
 * effect. Returns the mode that took the loss, or null.
 */
export function settleAbandonedDuel(save: SaveData, today: string): OpenDuel['mode'] | null {
  const open = save.openDuel;
  if (!open) return null;
  delete save.openDuel;
  if (open.mode === 'gauntlet') {
    if (save.gauntlet.run?.rung !== open.rung) return null;
    applyGauntletResult(save, open.rung, open.difficulty, false, today);
    return 'gauntlet';
  }
  if (open.mode === 'story') {
    // recordFight's loss path; refused (nothing changes) when the mark is stale.
    return applyStoryDuelResult(save, open, false, open.difficulty, today).ok ? 'story' : null;
  }
  const run = save.limited.activeRun;
  if (!run || run.id !== open.runId || run.status !== 'matches' || run.matchIndex !== open.matchIndex) return null;
  applyLimitedMatchResult(save, open.difficulty, false, today, open.deckStyle);
  return 'limited';
}

/** Spend gold if affordable. */
export function spendGold(save: SaveData, amount: number): boolean {
  if (save.gold < amount) return false;
  save.gold -= amount;
  return true;
}

const UTC_DAY_MS = 24 * 60 * 60 * 1000;

/** The seven-day Premium grid, anchored to the UTC epoch as specified. */
export function premiumWeekKey(today: string): number {
  const timestamp = Date.parse(`${today}T00:00:00.000Z`);
  if (!Number.isFinite(timestamp)) throw new RangeError(`Invalid day string: ${today}`);
  return Math.floor(timestamp / UTC_DAY_MS / 7);
}

function premiumWeekDay(today: string): number {
  const timestamp = Date.parse(`${today}T00:00:00.000Z`);
  if (!Number.isFinite(timestamp)) throw new RangeError(`Invalid day string: ${today}`);
  return Math.floor(timestamp / UTC_DAY_MS);
}

function premiumWeekEntries(save: SaveData, today: string): { week: number; entries: number } {
  const week = premiumWeekKey(today);
  const state = save.limited.premiumWeek;
  return { week, entries: state?.week === week ? Math.max(0, state.entries) : 0 };
}

export interface PremiumEntryStatus {
  allowed: boolean;
  remaining: number;
  resetsInDays: number;
}

/** Pure Premium Draft allowance read. Gold affordability is checked at payment time. */
export function premiumEntryStatus(save: SaveData, today: string): PremiumEntryStatus {
  const { entries } = premiumWeekEntries(save, today);
  const day = premiumWeekDay(today);
  const remaining = Math.max(0, ECONOMY.premiumWeeklyCap - entries);
  return {
    allowed: remaining > 0,
    remaining,
    resetsInDays: 7 - (day - premiumWeekKey(today) * 7),
  };
}

/**
 * Pay the fixed Premium Draft entry fee and record the weekly entry. The
 * optional cap is simulator-only so experiment runs can loosen/tighten the
 * shipped default; UI callers should pass just `(save, today)`.
 */
export function payPremiumDraftEntry(
  save: SaveData,
  today = todayString(),
  weeklyCap: number = ECONOMY.premiumWeeklyCap,
): boolean {
  if (!Number.isInteger(weeklyCap) || weeklyCap <= 0) throw new RangeError('weeklyCap must be a positive integer');
  const { week, entries } = premiumWeekEntries(save, today);
  if (entries >= weeklyCap) return false;
  if (!spendGold(save, ECONOMY.premiumDraftEntry)) return false;
  save.limited.premiumWeek = { week, entries: entries + 1 };
  return true;
}

export function todayString(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/**
 * Top PLAIN copies of a deck's non-basic cards up to the deck's count (never
 * removing owned copies). Idempotent, so save migrations use it. Shop buys
 * and claims use grantPurchasedDeckCards instead. Basics are free/unlimited.
 */
export function grantDeckCards(save: SaveData, db: CardDb, cards: readonly string[]): void {
  const counts = new Map<string, number>();
  for (const id of cards) counts.set(id, (counts.get(id) ?? 0) + 1);
  for (const [id, n] of counts) {
    if (def(db, id).supertypes?.includes('basic')) continue;
    const have = save.collection[id] ?? 0;
    for (let i = have; i < n; i++) addCard(save, db, id, PLAIN_VARIANT);
  }
}

/**
 * A shop deck's grant: every purchase or claim adds PLAIN copies of each
 * non-basic card the deck runs, on top of what the player already holds, and
 * stops a card at RULES.maxCopies owned (owner ruling 2026-12-01: a card
 * bought as a single and then again inside a deck is two copies, never a
 * silent no-op; never beyond 4). The cap reads the aggregate owned count, so
 * a copy is never granted only to melt. Migrations keep grantDeckCards, the
 * top-up: re-running one must never mint extra copies.
 */
function deckGrantCounts(
  save: SaveData,
  db: CardDb,
  cards: readonly string[],
): { id: string; need: number; have: number; add: number }[] {
  const counts = new Map<string, number>();
  for (const id of cards) counts.set(id, (counts.get(id) ?? 0) + 1);
  const out: { id: string; need: number; have: number; add: number }[] = [];
  for (const [id, need] of counts) {
    if (def(db, id).supertypes?.includes('basic')) continue;
    const have = save.collection[id] ?? 0;
    out.push({ id, need, have, add: Math.min(need, Math.max(0, RULES.maxCopies - have)) });
  }
  return out;
}

/** Plain copies buying a deck that runs `need` of a card adds, given `have` owned. Basics add none. */
export function deckCardGrant(save: SaveData, db: CardDb, cardId: string, need: number): number {
  return deckGrantCounts(save, db, new Array<string>(need).fill(cardId))[0]?.add ?? 0;
}

export function grantPurchasedDeckCards(save: SaveData, db: CardDb, cards: readonly string[]): void {
  for (const { id, add } of deckGrantCounts(save, db, cards)) {
    for (let i = 0; i < add; i++) addCard(save, db, id, PLAIN_VARIANT);
  }
}

export interface DeckGrantPreview {
  /** Copy total of the deck's non-basic cards. */
  nonBasicCopies: number;
  /** Copies of that requirement already in the collection (capped per card at the deck's count). */
  ownedCopies: number;
  /** Plain copies grantPurchasedDeckCards would actually add. */
  grantedCopies: number;
}

/**
 * Read-only mirror of grantPurchasedDeckCards: what WOULD buying this deck add
 * to the collection? The shop shows this before the purchase; both walk
 * deckGrantCounts, so they cannot drift.
 */
export function previewDeckGrant(
  save: SaveData,
  db: CardDb,
  cards: readonly string[],
): DeckGrantPreview {
  let nonBasicCopies = 0;
  let ownedCopies = 0;
  let grantedCopies = 0;
  for (const { need, have, add } of deckGrantCounts(save, db, cards)) {
    nonBasicCopies += need;
    ownedCopies += Math.min(have, need);
    grantedCopies += add;
  }
  return { nonBasicCopies, ownedCopies, grantedCopies };
}

type PurchasableDeck = DeckList | DarlingsPrecon;

function isDarlingsPrecon(deck: PurchasableDeck): deck is DarlingsPrecon {
  return 'darlingId' in deck;
}

export interface GrantedDeckBuild {
  cards: string[];
  format: NonNullable<SavedDeck['format']>;
  darlingId: string | null;
  landReserve: string[] | null;
}

/**
 * The build a granted deck actually hands the player.
 *
 * Classic retirement (1.6): a DeckList that ships a reserve build grants THAT
 * rather than its 60-card classic list, so a player claiming a free starter
 * the day after the migration never receives a deck the format has retired.
 * This is the same decision the save v28 migration applies to decks already
 * granted, applied at the source instead. Darlings precons were always
 * reserve-native and pass through unchanged, and a DeckList with no shipped
 * reserve build still grants classic.
 */
export function grantedDeckBuild(
  deck: PurchasableDeck,
  classicRetired: boolean = FEATURES.classicRetired,
): GrantedDeckBuild {
  if (isDarlingsPrecon(deck)) {
    return {
      cards: [...deck.cards],
      format: 'darlings',
      darlingId: deck.darlingId,
      landReserve: [...deck.landReserve],
    };
  }
  if (classicRetired && deck.reserveCards && deck.landReserve) {
    return {
      cards: [...deck.reserveCards],
      format: 'warchest',
      darlingId: null,
      landReserve: [...deck.landReserve],
    };
  }
  return { cards: [...deck.cards], format: 'constructed', darlingId: null, landReserve: null };
}

/** Every owned card a product requires, including a Darlings command-zone legend and reserve duals. */
export function deckProductCardIds(
  deck: PurchasableDeck,
  classicRetired: boolean = FEATURES.classicRetired,
): string[] {
  const build = grantedDeckBuild(deck, classicRetired);
  return [
    ...build.cards,
    ...(build.darlingId ? [build.darlingId] : []),
    ...(build.landReserve ?? []),
  ];
}

function addPurchasedDeck(save: SaveData, deck: PurchasableDeck): void {
  const build = grantedDeckBuild(deck);
  save.decks.push({
    id: deck.id,
    name: deck.name,
    cards: build.cards,
    heroCardId: null,
    landStyle: null,
    format: build.format,
    darlingId: build.darlingId,
    landReserve: build.landReserve,
    variantPins: new Array(build.cards.length).fill(null),
  });
}

/**
 * Buy a precon/starter deck: spend `price` (defaults to preconPrice for theme
 * decks; the shop passes starterDeckPrice for the buyable starters), grant its
 * cards, add it to the player's decks. Idempotent — a deck already owned (by id)
 * is a no-op that does NOT spend gold, so the one free-chosen starter reads as
 * owned. Never touches starterChosen (the free-starter flow is independent).
 * Returns true only if the purchase actually happened.
 */
export function buyThemeDeck(
  save: SaveData,
  db: CardDb,
  deck: PurchasableDeck,
  price: number = ECONOMY.preconPrice,
): boolean {
  if (save.decks.some((d) => d.id === deck.id)) return false;
  if (!spendGold(save, price)) return false;
  grantPurchasedDeckCards(save, db, deckProductCardIds(deck));
  addPurchasedDeck(save, deck);
  return true;
}

/**
 * Claim the ONE free starter deck (the Shop's onboarding grant that replaced the
 * old first-launch deck picker). Free (no gold), grants the cards, adds the deck,
 * makes it active if the player has none, and stamps `starterChosen` so only one
 * is ever free — every other starter then costs `starterDeckPrice`. No-op (false)
 * once a starter has been claimed or the deck is already owned.
 */
export function claimFreeStarter(save: SaveData, db: CardDb, deck: DeckList): boolean {
  if (save.starterChosen !== null) return false;
  if (save.decks.some((d) => d.id === deck.id)) return false;
  grantPurchasedDeckCards(save, db, deckProductCardIds(deck));
  addPurchasedDeck(save, deck);
  if (save.activeDeckId === null) save.activeDeckId = deck.id;
  save.starterChosen = deck.id;
  return true;
}

/**
 * Claim the one free Zhou Yu Darlings precon. The persisted flag makes it
 * idempotent independently of starterChosen; ownership is a second guard for
 * imported or manually edited saves. Like the starter claim, it activates the
 * deck only when the player has no current deck.
 */
export function claimFreeDarlingsDeck(save: SaveData, db: CardDb, deck: DarlingsPrecon): boolean {
  if (deck.id !== FREE_DARLINGS_PRECON_ID) return false;
  if (save.darlingsFreeDeckClaimed || save.decks.some((d) => d.id === deck.id)) return false;
  grantPurchasedDeckCards(save, db, deckProductCardIds(deck));
  addPurchasedDeck(save, deck);
  if (save.activeDeckId === null) save.activeDeckId = deck.id;
  save.darlingsFreeDeckClaimed = true;
  return true;
}

/**
 * Does the collection already hold every copy a shop deck runs, so the player
 * could build it today? Basics are free and skipped. A Darlings precon counts
 * its Darling and its reserve duals, because the product does.
 */
export function ownsEveryDeckCard(save: SaveData, db: CardDb, deck: PurchasableDeck): boolean {
  const grant = previewDeckGrant(save, db, deckProductCardIds(deck));
  return grant.ownedCopies === grant.nonBasicCopies;
}

/**
 * A shop deck reads as OWNED when it sits in the library under its shop id, or
 * when the player already holds 100% of its cards (owner rule 2026-09-04: a
 * complete collection grants the deck; you never buy a list you could build).
 */
export function shopDeckOwned(save: SaveData, db: CardDb, deck: PurchasableDeck): boolean {
  return save.decks.some((d) => d.id === deck.id) || ownsEveryDeckCard(save, db, deck);
}

/**
 * Clone an owned shop deck: push a fresh copy of the FACTORY build — the exact
 * list the original purchase granted, not the player's possibly-edited deck —
 * into the library under a new id. Free: every card was granted at purchase,
 * so no gold is spent and the collection is untouched. Returns the new deck id.
 *
 * A deck the player owns only by holding every card (not in the library, or
 * deleted from it) is granted first: the factory build lands under the shop
 * deck's own id and name, exactly as a purchase would have added it, and that
 * id is returned. Null only when the deck is neither in the library nor fully
 * collected (the shop then offers a paid Buy instead).
 */
export function cloneShopDeck(save: SaveData, db: CardDb, deck: PurchasableDeck): string | null {
  if (!save.decks.some((d) => d.id === deck.id)) {
    if (!ownsEveryDeckCard(save, db, deck)) return null;
    addPurchasedDeck(save, deck);
    return deck.id;
  }
  const build = grantedDeckBuild(deck);
  const id = generateDeckId(save);
  save.decks.push({
    id,
    name: `${deck.name} copy`,
    cards: build.cards,
    heroCardId: null,
    landStyle: null,
    format: build.format,
    darlingId: build.darlingId,
    landReserve: build.landReserve,
    variantPins: new Array(build.cards.length).fill(null),
  });
  return id;
}
