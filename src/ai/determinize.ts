import { Game } from '../engine/Game';
import { createRngState, rngShuffle, type RngState } from '../engine/rng';
import type { CardDb, CardDef, GameState, PlayerId, PlayerState } from '../engine/types';
import { cardIdOf, def, isType, opponentOf, printedCardId } from '../engine/types';
import type { PlayerView } from '../engine/view';

/**
 * Public-information opponent model for Hard's simulations.
 *
 * Hidden cards (the opponent's hand and both libraries) are filled with
 * STAND-INS whose mix comes from deck-shape priors (land ratio, interaction
 * density, creature curve) minus what the player has already shown in PUBLIC
 * zones (battlefield + graveyard). Nothing here ever reads real hidden state,
 * and the fill depends only on (view, seed) — same inputs, same simulation.
 *
 * The shipped priors are deliberately CONSERVATIVE: every hidden card is the
 * middling 3-mana 2/2 stand-in (lands/interaction/curve at zero). Richer
 * models were built and measured on the 200-game Hard-vs-Medium gate and all
 * LOST win rate:
 *  - lands + 2/3/4 cost curve (guaranteed development): 49% — the simulated
 *    counterattack outgrows reality and drowns the candidate margins that
 *    drive Hard's attack-holdback edge (deviations 149 → ~20 per 200 games);
 *  - always-held removal/trick ("worst-case hand"): 50% — every line looks
 *    equally doomed (held-back creatures die to end-step removal anyway), so
 *    the search stops deviating from Medium;
 *  - seed-sampled interaction averaged over 3 worlds: 49.5% — sim tricks
 *    fire against MY blocks in the lookahead's counterattack half, taxing
 *    exactly the holdback candidates that win games;
 *  - trick-only, and curve-only variants: 49.5% / 60.5% vs 61.5% baseline.
 *  - (2026-10-16, Duel any Deck ladder, 600 games each) the AI's OWN library
 *    filled from its real deck list (`ownDeck`), with 1 or 3 worlds: 50.8% /
 *    51.2% vs Hard, and 50.0% on top of Expert. The one-turn horizon rarely
 *    draws, so knowing what is left changes almost no decision.
 *  - (same ladder) Master's opponent's hidden hand and library drawn from the
 *    spells they have SHOWN (battlefield, graveyard, Severed), with 1 or 3
 *    worlds: 47.3% / 49.8% vs Expert. The old lesson holds at a two-turn
 *    horizon too: a busier opponent model taxes the lines that win.
 * Hard's edge lives in engine-exact combat math on the PUBLIC battlefield;
 * an inert hidden-card model keeps that signal clean. The category/prior
 * machinery stays as the tuning surface for future pools where real decks
 * punish attacks more often than these gates' Medium does.
 *
 * Accepted Dark Tales negative space (A1): graveyards are copied exactly, so
 * Retell lookahead is sound, but opponent-hand stand-ins never carry Skim.
 * Hard therefore under-models the opponent's hidden hand smoothing. This is a
 * deliberate v1 blind spot until measurements show that it changes outcomes.
 */

// --- stand-in pool ---------------------------------------------------------

const UNKNOWN_LAND_ID = '__unknown_land';
const UNKNOWN_REMOVAL_ID = '__unknown_removal';
const UNKNOWN_TRICK_ID = '__unknown_trick';
const UNKNOWN_C2_ID = '__unknown_c2';
const UNKNOWN_C3_ID = '__unknown_c3';
const UNKNOWN_C4_ID = '__unknown_c4';

/** Stand-ins are colorless with generic costs: payable by any land, so the
 * model never suffers imaginary color screw. */
const STAND_IN_DEFS: readonly CardDef[] = [
  {
    id: UNKNOWN_LAND_ID,
    name: 'Unknown Land',
    types: ['land'],
    subtypes: [],
    colors: [],
    manaAbility: ['W', 'U', 'B', 'R', 'G'],
    rarity: 'c',
  },
  {
    id: UNKNOWN_C2_ID,
    name: 'Unknown 2-Drop',
    types: ['creature'],
    subtypes: [],
    cost: { generic: 2, pips: {} },
    colors: [],
    attack: 2,
    defense: 2,
    rarity: 'c',
  },
  {
    id: UNKNOWN_C3_ID,
    name: 'Unknown 3-Drop',
    types: ['creature'],
    subtypes: [],
    cost: { generic: 3, pips: {} },
    colors: [],
    attack: 2,
    defense: 2,
    rarity: 'c',
  },
  {
    id: UNKNOWN_C4_ID,
    name: 'Unknown 4-Drop',
    types: ['creature'],
    subtypes: [],
    cost: { generic: 4, pips: {} },
    colors: [],
    attack: 4,
    defense: 4,
    rarity: 'c',
  },
  {
    id: UNKNOWN_REMOVAL_ID,
    name: 'Unknown Removal',
    types: ['charm'],
    subtypes: [],
    cost: { generic: 2, pips: {} },
    colors: [],
    abilities: [
      { when: 'spell', targets: [{ what: 'creature' }], ops: [{ op: 'destroy', to: 'target' }] },
    ],
    rarity: 'c',
  },
  {
    id: UNKNOWN_TRICK_ID,
    name: 'Unknown Trick',
    types: ['charm'],
    subtypes: [],
    cost: { generic: 1, pips: {} },
    colors: [],
    abilities: [
      {
        when: 'spell',
        targets: [{ what: 'creature' }],
        ops: [{ op: 'boost', p: 2, t: 2, scope: 'target' }],
      },
    ],
    rarity: 'c',
  },
];

const SIM_DATABASES = new WeakMap<CardDb, CardDb>();

/** db + the stand-ins so the sim can look them up. */
export function simDb(db: CardDb): CardDb {
  const cached = SIM_DATABASES.get(db);
  if (cached) return cached;
  const extra: Record<string, CardDef> = {};
  for (const d of STAND_IN_DEFS) extra[d.id] = d;
  const augmented = { ...db, ...extra };
  SIM_DATABASES.set(db, augmented);
  SIM_DATABASES.set(augmented, augmented);
  return augmented;
}

// --- deck-shape priors -------------------------------------------------------

/**
 * Keep this at zero. In reserve views, Game.restore rejects land cards in
 * hidden hand/deck zones, so a nonzero prior would inject `__unknown_land` and
 * poison the search. This is part of the conservative negative-results
 * convention documented in the module header.
 */
const LAND_FRACTION = 0.0;
/** Fraction assumed to be instants/sorceries — removal + tricks. */
const INTERACTION_FRACTION = 0.0;
/** Creature cost curve weights for [2-drop, 3-drop, 4-drop]. */
const CURVE_WEIGHTS = [0, 1, 0];

/** Categories in a fixed order: [land, removal, trick, c2, c3, c4]. */
const CATEGORY_IDS = [
  UNKNOWN_LAND_ID,
  UNKNOWN_REMOVAL_ID,
  UNKNOWN_TRICK_ID,
  UNKNOWN_C2_ID,
  UNKNOWN_C3_ID,
  UNKNOWN_C4_ID,
] as const;

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

/** Largest-remainder apportionment of `total` items across `weights`. */
function apportion(total: number, weights: readonly number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0 || total <= 0) return weights.map(() => 0);
  const raw = weights.map((w) => (total * w) / sum);
  const out = raw.map(Math.floor);
  let left = total - out.reduce((a, b) => a + b, 0);
  const order = raw
    .map((r, i) => ({ i, frac: r - Math.floor(r) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const { i } of order) {
    if (left <= 0) break;
    out[i]++;
    left--;
  }
  return out;
}

interface SeenCounts {
  lands: number;
  interaction: number;
  total: number;
}

/** Tally the deck cards a player has publicly shown (or, for our own side,
 * that we hold). Tokens never came from a deck and are excluded. */
function countSeen(db: CardDb, cards: readonly string[]): SeenCounts {
  const seen: SeenCounts = { lands: 0, interaction: 0, total: 0 };
  for (const id of cards) {
    const d = def(db, id);
    if (d.token) continue;
    seen.total++;
    if (isType(d, 'land')) seen.lands++;
    else if (isType(d, 'charm') || isType(d, 'ritual')) seen.interaction++;
  }
  return seen;
}

/** How many of each stand-in category the hidden zones should contain:
 * prior deck shape minus what is already public. */
function hiddenCategoryCounts(seen: SeenCounts, hidden: number): number[] {
  const deckSize = seen.total + hidden;
  const lands = clamp(Math.round(LAND_FRACTION * deckSize) - seen.lands, 0, hidden);
  const interaction = clamp(
    Math.round(INTERACTION_FRACTION * deckSize) - seen.interaction,
    0,
    hidden - lands,
  );
  const removal = Math.ceil(interaction / 2);
  const trick = interaction - removal;
  const curve = apportion(hidden - lands - interaction, CURVE_WEIGHTS);
  return [lands, removal, trick, ...curve];
}

/**
 * Deal the hidden pool into hand + deck: one seeded shuffle, hand off the
 * top. Each seed is one PLAUSIBLE WORLD — this hand holds the trick, that
 * one does not — and Hard can average several seeds per decision so a risk
 * that only bites in some worlds is priced proportionally. (At the shipped
 * single-stand-in priors every world is identical and one seed suffices.)
 */
function fillZones(
  counts: readonly number[],
  handCount: number,
  rng: RngState,
): { hand: string[]; deck: string[] } {
  const pool: string[] = [];
  counts.forEach((count, cat) => {
    for (let i = 0; i < count; i++) pool.push(CATEGORY_IDS[cat]);
  });
  rngShuffle(rng, pool);
  return { hand: pool.slice(0, handCount), deck: pool.slice(handCount) };
}

/**
 * My own library from my own deck list (Duel any Deck's Expert and Master):
 * the list minus every card of mine I can see (hand, my permanents, graveyard,
 * Severed), shuffled. A player knows their own list, so this reads nothing
 * hidden; only the ORDER stays unknown, and each seed is one order. Cards
 * that left the list by other routes are absorbed: the pool is cut or padded
 * with the 3-drop stand-in to the real library size.
 */
function ownLibrary(view: PlayerView, db: CardDb, ownDeck: readonly string[], rng: RngState): string[] {
  const left = new Map<string, number>();
  for (const id of ownDeck) left.set(id, (left.get(id) ?? 0) + 1);
  const seen = [
    ...view.battlefield.filter((perm) => perm.owner === view.myId).map((perm) => printedCardId(perm.cardId)),
    ...view.battlefield.flatMap((perm) => perm.under ?? []).filter((card) => card.owner === view.myId).map((card) => card.cardId),
    ...view.you.graveyard,
    ...view.you.hand,
    ...view.you.severed,
  ];
  for (const id of seen) {
    const n = left.get(id);
    if (n) left.set(id, n - 1);
  }
  const pool: string[] = [];
  for (const [id, n] of left) {
    if (def(db, id).token) continue;
    for (let i = 0; i < n; i++) pool.push(id);
  }
  rngShuffle(rng, pool);
  const size = view.you.deckCount;
  while (pool.length < size) pool.push(UNKNOWN_C3_ID);
  return pool.slice(0, size);
}

/** Rehydrate the public pending queue for the one decision Hard is entering. */
function pendingDecisionsForView(
  view: PlayerView,
  db: CardDb,
): GameState['pendingDecisions'] {
  if (view.pendingDecisions !== undefined) return structuredClone(view.pendingDecisions);
  const awaiting = view.awaiting;
  if (awaiting.kind !== 'chooseTarget') return [];
  const source = view.battlefield.find((perm) => perm.iid === awaiting.sourceIid);
  if (!source) return [];
  const ability = def(db, source.cardId).abilities?.[awaiting.abilityIndex];
  const spec = ability?.targets?.[0];
  if (!ability || !spec || !ability.ops) return [];
  return [{
    kind: 'chooseTarget',
    player: awaiting.player,
    sourceIid: awaiting.sourceIid,
    sourceCardId: source.cardId,
    abilityIndex: awaiting.abilityIndex,
    spec,
    ops: [...ability.ops],
  }];
}

/**
 * Build a simulatable Game from a redacted view — the honest substitute for
 * reading hidden state. Own hand is exact; the opponent's hand and both
 * libraries are stand-ins with a composition inferred from public zones plus
 * flat priors (see the module header). Same view + seed → same Game.
 */
export function determinize(view: PlayerView, db: CardDb, seed = 1, ownDeck?: readonly string[]): Game {
  // This awaiting exists only before mulligans, outside every Hard search entry
  // point. Fail loudly if a future caller tries to simulate before it resolves.
  if (view.awaiting.kind === 'choosePlayDraw') {
    throw new Error('determinize cannot run before the play/draw choice resolves');
  }
  const me = view.myId;
  const opp = opponentOf(me);
  const fillRng = createRngState((seed ^ 0x51ab17e5) >>> 0);

  const owned = (p: PlayerId): string[] =>
    [...view.battlefield, ...view.battlefield.flatMap((perm) => perm.under ?? [])]
      .filter((card) => card.owner === p).map((card) => card.cardId);

  // My side: I can see my hand, so only the deck is hidden.
  const mySeen = countSeen(db, [
    ...owned(me),
    ...view.you.graveyard,
    ...view.you.hand,
    ...(view.you.landReserve ?? []),
  ]);
  const myFill = ownDeck
    ? { hand: [], deck: ownLibrary(view, db, ownDeck, createRngState((seed ^ 0x2c1b3c6d) >>> 0)) }
    : fillZones(hiddenCategoryCounts(mySeen, view.you.deckCount), 0, fillRng);

  // Their side: hand + deck are hidden; battlefield + graveyard are public.
  const theirSeen = countSeen(db, [
    ...owned(opp),
    ...view.opp.graveyard,
    ...(view.opp.landReserve ?? []),
  ]);
  const theirHidden = view.opp.handCount + view.opp.deckCount;
  const theirFill = fillZones(
    hiddenCategoryCounts(theirSeen, theirHidden),
    view.opp.handCount,
    fillRng,
  );

  // Reconstruct only public live markers. Physical identities are local to
  // this simulation; non-live entries retain the existing string path.
  let markerId = Math.max(0,
    ...view.battlefield.map((perm) => perm.instanceId ?? 0),
    ...view.stack.map((item) => item.instanceId ?? 0),
    ...(view.you.graveyardInstances ?? []).map((iid) => iid ?? 0),
    ...(view.opp.graveyardInstances ?? []).map((iid) => iid ?? 0)) + 1;
  const graveyard = (cards: string[], live: number[], owner: PlayerId, instances?: (number | null)[]): PlayerState['graveyard'] =>
    cards.map((cardId, index) => live.includes(index) || instances?.[index] != null
      ? { cardId, instanceId: instances?.[index] ?? markerId++, variantKey: null,
          ...(live.includes(index) ? { whispersUntilDawnOf: opponentOf(owner) } : {}) }
      : cardId);

  const mine: PlayerState = {
    life: view.you.life,
    deck: myFill.deck,
    hand: [...view.you.hand],
    graveyard: graveyard(view.you.graveyard, view.you.whispersLive, me, view.you.graveyardInstances),
    severed: [...view.you.severed],
    ...(view.you.landReserve !== undefined ? { landReserve: [...view.you.landReserve] } : {}),
    ...(view.you.darlingZone !== undefined
      ? {
          darlingZone: view.you.darlingZone,
          darlingTax: view.you.darlingTax ?? 0,
          ...(view.you.darlingInstanceId === undefined ? {} : { darlingInstanceId: view.you.darlingInstanceId }),
        }
      : {}),
    landDropsUsed: view.you.landDropsRemaining > 0 ? 0 : 1,
    extraLandDrops: Math.max(0, view.you.landDropsRemaining - 1),
    mulligans: view.you.mulligans,
    keptHand: true,
  };
  const theirs: PlayerState = {
    life: view.opp.life,
    deck: theirFill.deck,
    hand: theirFill.hand,
    graveyard: graveyard(view.opp.graveyard, view.opp.whispersLive, opp, view.opp.graveyardInstances),
    severed: [...view.opp.severed],
    ...(view.opp.landReserve !== undefined ? { landReserve: [...view.opp.landReserve] } : {}),
    ...(view.opp.darlingZone !== undefined
      ? {
          darlingZone: view.opp.darlingZone,
          darlingTax: view.opp.darlingTax ?? 0,
          ...(view.opp.darlingInstanceId === undefined ? {} : { darlingInstanceId: view.opp.darlingInstanceId }),
        }
      : {}),
    landDropsUsed: view.opp.landDropsRemaining > 0 ? 0 : 1,
    extraLandDrops: Math.max(0, view.opp.landDropsRemaining - 1),
    mulligans: view.opp.mulligans,
    keptHand: true,
  };

  const players = (me === 0 ? [mine, theirs] : [theirs, mine]) as [PlayerState, PlayerState];
  const maxIid = Math.max(0, ...view.battlefield.map((p) => p.iid));
  const maxSid = Math.max(0, ...view.stack.map((s) => s.sid));

  const pendingDecisions = pendingDecisionsForView(view, db);
  const awaiting = structuredClone(view.awaiting);
  if (view.pendingDecisions !== undefined && awaiting.kind === 'foresee') {
    const pending = pendingDecisions[0];
    const library = players[awaiting.player].deck;
    const known = awaiting.player === me ? awaiting.cards.map(cardIdOf) : [];
    if (known.length > 0) library.splice(Math.max(0, library.length - known.length), known.length, ...known.reverse());
    const count = pending?.kind === 'foresee' ? Math.min(pending.n, library.length) : awaiting.cards.length;
    awaiting.cards = count > 0 ? library.slice(-count).reverse() : [];
  }

  // The public zones go in as the view holds them: Game.restore deep-copies
  // its whole input (normalizeState) before anything touches it, so the
  // restored game shares no object with the view, and a second copy here only
  // cost time on every simulated line (1.9 lane F).
  const state: GameState = {
    ...((view.rulesRev ?? 1) >= 2
      ? { rulesRev: view.rulesRev, episode: { resolvedSinceOffer: 0, reopensThisStep: 0 } }
      : {}),
    rng: createRngState(seed),
    turn: view.turn,
    startingPlayer: view.startingPlayer,
    activePlayer: view.activePlayer,
    step: view.step,
    players,
    battlefield: view.battlefield,
    stack: view.stack,
    stackClosed: view.stackClosed ?? false,
    combat: view.combat,
    fogThisTurn: view.fogThisTurn,
    awaiting,
    ...(view.creatureDiedThisTurn ? { creatureDiedThisTurn: true } : {}),
    ...(view.gainedLifeThisTurn ? { gainedLifeThisTurn: view.gainedLifeThisTurn.slice() } : {}),
    ...(view.mandateHolder === undefined ? {} : { mandateHolder: view.mandateHolder }),
    ...(view.sunsetPendingWindow ? { sunsetPendingWindow: true } : {}),
    ...(view.decisionResume ? { decisionResume: view.decisionResume } : {}),
    // No fetch can be mid-flight at a Hard entry point, and stand-in lands
    // aren't `basic`, so this stays empty in sims — but it must exist so the
    // engine's pendingDecisions reads never hit undefined.
    // Hard can enter while a public targeted-arrival choice is awaiting. The
    // pending queue is reconstructed from that public source card and ability
    // index; hidden state is still filled only through the redacted view.
    pendingDecisions,
    nextIid: maxIid + 1,
    nextSid: maxSid + 1,
    winner: null,
    winReason: null,
  };
  return Game.restore(state, simDb(db));
}
