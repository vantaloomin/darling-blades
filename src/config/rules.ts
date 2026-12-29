import { FEATURES } from './features';

/** Every ruleset constant lives here — the engine reads only from this file. */

/** Current observable engine-rules revision for newly constructed games. */
export const CURRENT_RULES_REV = 4 as const;

/** `constructed`/`warchest` are the persisted deck-format spellings. */
export type ReserveFormat = 'warchest' | 'darlings';
export type GameFormat = 'classic' | 'constructed' | ReserveFormat;

export function usesLandReserve(format: GameFormat | undefined): boolean {
  return format === 'warchest' || format === 'darlings';
}

export const LAND_RESERVE_SIZE = 10;
export const MAX_DUAL_LANDS_IN_RESERVE = 5;

/** Darlings' command-zone tax and its deliberately inefficient pay-down valve. */
export const DARLING_TAX_STEP = 2;
export const DARLING_PAYDOWN_COST = 4;
export const DARLING_PAYDOWN_REDUCTION = 2;

export const RULES = {
  // Raised 20 -> 25 at 2.0 (owner, 2026-10-08, plan-2.0 lane D, from the D1
  // life study). Replays recorded before v17 keep 20 (`replayStartingLife`).
  startingLife: 25,
  deckSize: 60,
  maxCopies: 4, // basics unlimited
  startingHandSize: 7,
  maxHandSize: 7,
  // London-mulligan cap: a player may mulligan at most this many times before
  // they must keep (or concede). Bounds the "bottom N cards" pick to N-1 ≤ this,
  // so it can never exceed the 7-card hand — the source of the old soft-lock.
  maxMulligans: 3,
  maxCreatures: 8, // battlefield cap per player
  // Overcharge (1.9 A1.7): a token refused at the creature cap gives one
  // same-name token its controller controls +1/+1 instead. This is the most
  // Overcharges one creature can hold. Measured 2026-09-29 (13,440 games):
  // the go-wide deck's gain plateaus from 2 and 3 keeps all of it, while no
  // limit let one Hatchling reach 24/24; the owner approved 3.
  overchargeLimit: 3,
  maxNoncreaturePermanents: 4, // noncreature-nonland cap per player; Pearls are outside it
  // Pearls (2.1, the owner's rulings of 2026-12-24): a player controls at most
  // one Pearl of each kind. A duplicate is sold for this much life instead.
  pearlSaleLife: 1,
  // Full Steam (2.2, the owner's ruling of 2026-12-26): on while a player
  // controls this many artifacts, Pearls not counted.
  fullSteamArtifacts: 3,
  // Raised 3 -> 4 (user decision 2026-07-31) with the cap now surfaced in the
  // duel UI (DuelScene shows a running count on gang-blocks and a decline
  // notice at the cap — before this it was enforced silently, which read as a
  // bug in playtest). AI-safe: the brains build blocks incrementally against
  // validateBlocks; only the legalActions Dreaded enumeration widens, bounded
  // by the 8-creature battlefield cap.
  maxBlockersPerAttacker: 4,
  maxWindowReopensPerStep: 8,
  turnLimit: 100, // game is a draw at turn 100 (anti-stall)
} as const;

export const ECONOMY = {
  startingGold: 250, // paid when the tutorial is finished or skipped; under one pack, so the first win brings a free one (src/meta/firstWinPack.ts)
  packPrice: 450, // Base and back-catalog boosters
  premiumPackPrice: 525,
  premiumSetCount: 3, // newest live expansions in BOOSTER_SKUS release order
  boosterPackSize: 9, // collection boosters: every slot rolls tier + frame + holo + full art independently (DROPS)
  limitedPackSize: 15, // Draft packs stay MTG-sized for pick and pool depth.
  winGold: { easy: 50, medium: 100, hard: 200 } as const,
  lossGold: 20,
  // Practice loss gold requires a real game: engine turns are per-player
  // (state.turn increments each player-turn), so 6 = each side took 3 turns.
  // Kills the concede-replay 20g farm (user-reported 2026-07-12). Practice
  // only — a gauntlet loss already costs the run.
  minTurnsForLossGold: 6,
  firstWinOfDayBonus: 100,
  dailyQuestCount: 3,
  dailyRerollsPerDay: 3,
  dailyQuestGold: 50,
  // Win-streak bonus paid automatically on the first win of each calendar day.
  // Day 7+ uses the pack-price-sized cap rather than resetting the visible
  // consecutive-day count.
  dailyStreakGold: [25, 40, 55, 70, 85, 100, 125] as const,
  preconPrice: 500,
  // Darlings precons carry ~80 unique cards at singleton density, not a 60-card
  // repeatable theme shell. Keep this distinct from the 500g theme-deck price;
  // the progression re-measure is the follow-up before the reveal is promoted.
  darlingsPreconPrice: 750,
  // The four starter precons you did NOT pick for free are buyable in the shop's
  // Decks tab (the free-chosen one reads "Owned"). Cheaper than a theme deck —
  // they're the intro lists, a soft catch-up sink rather than a chase product.
  starterDeckPrice: 350,
  // Auto-melt value of a PLAIN duplicate past the per-variant playset (a 5th
  // `white|none` copy). At full completion the expected plain-dupe refund is
  // ≈68g per 450g pack (9 · P(plain)=0.30 · E[dupeGold|tier]=25) — bounded
  // below the pack price, so no infinite-gold loop; endgame packs get cheap
  // deliberately. Special variants never auto-melt; the player sells their
  // beyond-4-per-variant excess by hand (Collection `shardExcess`).
  dupeGold: { c: 5, r: 10, sr: 50, ssr: 150, ur: 500 } as const,
  // Manual shard/sell (CollectionScene): a copy past the per-variant playset
  // shards for dupeGold[tier] × shardFrameMult[frame] × shardHoloMult[holo].
  // Plain (white|none) = ×1 (matches the auto-melt refund); specials pay more,
  // scaling with pull-rarity. Only the common blue/red frames realistically
  // stack past 4 — rarer frames/holos effectively never do.
  shardFrameMult: { white: 1, blue: 1.5, red: 2, gold: 4, rainbow: 8, black: 15 } as const,
  shardHoloMult: { none: 1, shiny: 1.5, rainbow: 2, pearlescent: 3, fractal: 6, void: 12 } as const,
  shardFullArtMult: 25,
  /** Paid once per Darling, for her first Practice win on Medium or above (src/meta/deckWins.ts). */
  firstDarlingWinGold: 50,
  /** A holographic finish for one card back (src/meta/cosmetics.ts): something for a full collection to spend on. */
  cardBackFinishGold: { shiny: 3000, rainbow: 7500, pearlescent: 15000, fractal: 30000, void: 75000 } as const,
  // Avatar Gauntlet: gold per rung cleared (index 0 = rung 1), plus a bonus for
  // a full 30-rung clear. Full run = 50+70+...+630 (=10200) + 250 bonus =
  // 10450g before the daily first-win bonus.
  // ~40% over practice-grinding — the price of run-risk (a loss resets the run).
  // Rungs 9-10 (210/230) are the Ragnarök bosses; 11-12 (250/270) are the
  // Celtic Fae bosses (The Morrigan, Titania); 13-14 (290/310) are the
  // Arthurian Court pair (Morgan, Artoria); 15-16 are the Gothic Monsters
  // pair (Carmilla, The Bride); 17-18 are the Dark Tales summit pair
  // (Glass-Coffin Queen, Abyssal Songstress); 19-20 are the Yokai Nights
  // summit pair (Queen of the Lanterned Roof, Kitsune Neon Tyrant); 21-22 are
  // the Sands of the Duat summit pair (Anubis, Who Holds the Scale; Bastet,
  // Mistress of the Ninth Return at 22; the Starborne summit is the next
  // authored rung, with Chrome Broodmother at 23 and The Violet Signal Queen
  // at 24). Rungs 25-26 are the Drowned Deep summit pair: The Drowned
  // Deacon at 25 and The Marsh-Mother at 26. First Dawn adds The Shepherdess
  // of Giants at 27 and The Tyrant Queen as the final rung at 28. Pearls and
  // Plunder adds Zheng Yi Sao at 29 (610) and Ao Guang at 30 (630), and The
  // Brass Court adds Captain Nemo at 31 (650) and the Brass Queen at 32 (670).
  // The Broken Sky adds Sima Yue at 33 (690) and Gonggong at 34 (710).
  gauntletRungGold: [50, 70, 90, 110, 130, 150, 170, 190, 210, 230, 250, 270, 290, 310, 330, 350, 370, 390, 410, 430, 450, 470, 490, 510, 530, 550, 570, 590,
    ...(FEATURES.pearlsAndPlunderLive ? [610, 630] : []), ...(FEATURES.brassCourtLive ? [650, 670] : []),
    ...(FEATURES.brokenSkyLive ? [690, 710] : [])] as readonly number[],
  gauntletCompletionBonus: 250,
  // Free Limited runs are free-entry with ephemeral cards and pay the record
  // payout below. Premium Draft pays to keep its picks; the entry fee already
  // buys the 45 kept cards, so Premium pays no run-end gold.
  premiumDraftEntry: 1000,
  premiumWeeklyCap: 2, // Premium Draft entries per UTC seven-day week.
  limitedRunGold: [40, 100, 180, 300] as const,
  // One plain missing unique costs six times the ordinary dupe refund. This
  // keeps crafting a catch-up sink rather than a craft-then-shard faucet.
  craftCostMult: 6,
} as const;

/*
 * Economy baseline (comments only; constants above are unchanged).
 * Source: balance/econ-baseline-2026-07-15.report.json.
 * Sample: 10 personas x 8 seeds x 60 days, baseline 2026-07-15, pre-tuning.
 * Day-60 aggregate values are seed means; first Premium is the median first
 * day across the eight seed snapshots and is shown only where derivable.
 *
 * Persona              Collection  Packs/day  Premium runs  Quest claim  First Premium
 * New Casual              57.41%       0.56          0          43.33%          -
 * Daily Grinder            80.05%       1.59          0          69.86%          -
 * Gauntlet Climber         77.15%       1.41          0          68.33%          -
 * Limited Fan              96.81%       0.06      35.38          70.07%          3
 * Collector                 71.49%       1.04          0          65.97%          -
 * Theme Deck Buyer          80.27%       0.91          0          60.07%          -
 * Hardcore Optimizer        89.72%       2.41          0          80.83%          -
 * Low Skill Casual          52.47%       0.47          0          40.83%          -
 * High Skill Veteran        85.10%       1.93          0          78.19%          -
 * Completionist             91.44%       2.29          0          88.54%          -
 *
 * Post-tuning baseline 2026-07-16 (same 10 personas x 8 seeds x 60 days,
 * daily snapshots) after the 1.1 tuning pass: premiumWeeklyCap 2, premium
 * run-end gold 0, crafting at craftCostMult 6. The weekly cap binds Limited
 * Fan to 18 premium runs (was 35.38) with collection held by crafting; the
 * craft sink lifts the pack-route completion asymptote (Hardcore Optimizer
 * 89.72% -> 96.63%; finalist sweep at 75d/6 seeds measured completion day 68
 * median). Casuals and packs/day are deliberately untouched.
 *
 * Persona              Collection  Packs/day  Premium runs  Quest claim  Crafted  First Premium
 * New Casual              57.41%       0.56          0          43.33%       0          -
 * Daily Grinder            80.05%       1.59          0          69.86%       0          -
 * Gauntlet Climber         77.15%       1.41          0          68.33%       0          -
 * Limited Fan              97.28%       0.39      18.00          69.93%    37.1          3
 * Collector                 71.49%       1.04          0          65.97%       0          -
 * Theme Deck Buyer          80.27%       0.91          0          60.07%       0          -
 * Hardcore Optimizer        96.63%       1.88          0          80.83%    39.1          -
 * Low Skill Casual          52.47%       0.47          0          40.83%       0          -
 * High Skill Veteran        90.08%       1.87          0          78.19%    19.6          -
 * Completionist             99.43%       1.76          0          88.54%    49.4          -
 *
 * Post-Gothic-Monsters baseline 2026-07-19 (same 10 personas x 8 seeds x
 * 60 days; 4,800 daily snapshots) after the nine-card removal cycle: 518
 * collectible cards, with Celtic Fae, Arthurian Court, and Gothic Monsters
 * at 81 collectible cards each. The 525g gothic-monsters booster SKU, the
 * prior 16-rung gauntlet baseline with a 3,450g full-clear payout, and 8 new
 * gold-paying achievements remain in the day-60 results. Day-60 rows are seed means;
 * first Premium is the median first day across the eight seed snapshots. The
 * overall day-60 medians are 68.1467% collection and 1.2115 packs/day; the
 * verdict remains UNEVEN. Premium allowance remains at 18 runs, and the
 * CI-fast 2-persona x 1-seed x day-7 coarse check stayed green.
 *
 * Persona              Collection  Packs/day  Premium runs  Quest claim  Crafted  Achievements  First Premium
 * New Casual              43.39%       0.53          0          43.26%       0.0         13.3              -
 * Daily Grinder            68.07%       1.58          0          69.86%       0.0         22.5              -
 * Gauntlet Climber         63.10%       1.40          0          68.33%       0.0         22.1              -
 * Limited Fan              86.22%       0.60      18.00          70.42%       6.0         30.6            2.5
 * Collector                 56.13%       1.02          0          66.60%       0.0         18.9              -
 * Theme Deck Buyer          68.22%       0.90          0          60.07%       0.0         22.8              -
 * Hardcore Optimizer        80.31%       2.43          0          80.83%       0.0         28.3              -
 * Low Skill Casual          38.39%       0.45          0          40.83%       0.0         12.5              -
 * High Skill Veteran        72.64%       1.95          0          78.19%       0.0         25.1              -
 * Completionist             84.27%       2.11          0          89.72%      11.9         34.0              -
 *
 * Post-Arthurian-Court baseline 2026-07-16 (same 10 personas x 8 seeds x
 * 60 days; balance/econ-baseline-2026-07-16-post-ac.report.json) after the
 * 1.2 set landed: 429 collectible cards (+80, a 23% larger pool), the
 * 525g arthurian-court booster SKU, rungs 13-14 (full clear 2,770g), and
 * the two AC card-buff rounds. Every persona's 60-day completion drops
 * 5-11pp - the mechanically expected effect of a bigger chase, not an
 * economy change (all four Layer-1 EV gates stay green; verdict label
 * unchanged at 'uneven' on the same quest-claim-spread bullet, which
 * remains its own backlog item). Casuals hold the ~50% target (44.7 /
 * 50.6%). Watch item for a future tuning pass: Hardcore Optimizer 88.3%
 * at day 60 extrapolates full completion slightly past the 50-75-day
 * window that was calibrated against the 349-card pool; whether that
 * window is per-set-era or perpetual is an open design question.
 *
 * Persona              Collection  Packs/day  Premium runs  Quest claim  Crafted
 * New Casual              50.55%       0.56          0          43.33%       0
 * Daily Grinder           73.40%       1.55          0          69.86%       0
 * Gauntlet Climber        70.16%       1.40          0          68.33%       0
 * Limited Fan             92.86%       0.55      18.00          71.74%    29.0
 * Collector               62.41%       1.04          0          65.97%       0
 * Theme Deck Buyer        74.68%       0.92          0          60.07%       0
 * Hardcore Optimizer      88.32%       2.37          0          80.83%    19.1
 * Low Skill Casual        44.67%       0.45          0          40.83%       0
 * High Skill Veteran      79.87%       1.96          0          78.19%       0
 * Completionist           95.19%       2.09          0          89.10%    43.5
 *
 * Post-Dark-Tales baseline 2026-07-25 (same 10 personas x 8 seeds x 60 days;
 * 4,800 daily snapshots; balance/econ-baseline-2026-07-25-post-dt.report.json)
 * after the 1.4 set landed: 638 collectible cards (+120, a 23% larger pool),
 * the 525g dark-tales booster SKU, rungs 17-18 (18-rung full clear 4,210g
 * incl. the 250g completion bonus), the Pillar 1 recosts + Midnight Storybook
 * rebuild, and 8 new Dark Tales achievements. Every persona's 60-day
 * completion drops another 6-14pp - the expected bigger-chase effect, the
 * same shape as the Arthurian Court landing (all coarse EV gates stay green;
 * verdict label unchanged at 'uneven' on the same quest-claim-spread bullet,
 * now 42-90%). Overall day-60 medians: 60.2665% collection, 1.2167 packs/day.
 * WATCH ITEM: craftedUniques fell to 0.0 across ALL personas (was up to 11.9
 * post-GM) - at pool 638 the 6x craft price appears to lose to raw packs for
 * every scripted policy; whether crafting should scale with pool size is a
 * 1.5 tuning question, noted for the Dark Tales power pass.
 *
 * Persona              Collection  Packs/day  Premium runs  Quest claim  Crafted  Achievements  First Premium
 * New Casual              33.82%       0.48          0          42.50%       0.0         13.1              -
 * Daily Grinder            61.38%       1.56          0          73.82%       0.0         24.0              -
 * Gauntlet Climber         56.97%       1.40          0          68.33%       0.0         22.4              -
 * Limited Fan              79.21%       0.64      18.00          73.06%       0.0         32.5            2.5
 * Collector                 50.12%       1.03          0          66.60%       0.0         18.6              -
 * Theme Deck Buyer          59.15%       0.83          0          59.58%       0.0         22.2              -
 * Hardcore Optimizer        69.30%       2.31          0          85.83%       0.0         27.6              -
 * Low Skill Casual          33.91%       0.47          0          41.53%       0.0         13.1              -
 * High Skill Veteran        66.87%       1.99          0          78.26%       0.0         27.9              -
 * Completionist             74.55%       2.13          0          89.79%       0.0         34.0              -
 */

/**
 * Multi-axis booster drop tables. Each of a pack's `ECONOMY.boosterPackSize` slots
 * rolls all four axes independently: rarity tier, frame style, holo finish,
 * and Full Art treatment.
 * Weights are percentages — every table sums to exactly 100 — consumed by the
 * cumulative-weight walks in `src/meta/variants.ts` (`rngFloat(rng) * 100`).
 *
 * God-roll arithmetic (asserted in tests/meta/variants.test.ts):
 * P(ur ∧ black ∧ void) = 0.01 · 0.0045 · 0.0045 ≈ 2.03e-7 ≈ 1 in 4.94M
 * (the "1 in 5,000,000" chase card).
 */
export const DROPS = {
  tier: [
    ['c', 50],
    ['r', 30],
    ['sr', 14],
    ['ssr', 5],
    ['ur', 1],
  ],
  frame: [
    ['white', 50],
    ['blue', 30],
    ['red', 15],
    ['gold', 3.55],
    ['rainbow', 1],
    ['black', 0.45],
  ],
  holo: [
    ['none', 60],
    ['shiny', 20],
    ['rainbow', 10],
    ['pearlescent', 8],
    ['fractal', 1.55],
    ['void', 0.45],
  ],
  fullArt: [
    ['standard', 99.75],
    ['full-art', 0.25],
  ],
} as const;
