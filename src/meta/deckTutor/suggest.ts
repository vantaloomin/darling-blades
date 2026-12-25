import { isType, manaValue, type CardDb, type CardDef, type Color } from '../../engine/types';
import { RULES } from '../../config/rules';
import { CARD_FLOOR, MANA_STEP, scoreCard as scorePower } from '../../power/scoreCore';
import { LAND_RESERVE_SIZE, DARLINGS_DECK_SIZE, WARCHEST_DECK_SIZE, isDualLand } from '../warchest';
import {
  anthemAbilities, anthemBoosts, anthemConditions, drawsCards, goesWide, partnerSupport, removesCreatures, returnsCreatures, supplies, wants,
} from './partners';

/**
 * Suggest a deck (2.1): a legal deck built only from cards the player owns.
 *
 * One greedy pass per pair of colours fills a style's slots and curve with
 * the owned cards that score best, marks down cards the list does not
 * back (partners.ts) and fills again until it settles; the strongest pair
 * wins. It plays no test games: one Medium game takes about 100 ms on a
 * desktop core, and telling two close decks apart takes thousands
 * (docs/plan-suggested-decks.md, "What shipped in 2.1"). What the score is
 * worth was measured the other way round, offline: see `cardValue`.
 */
export type DeckStyleId = 'balanced' | 'fast' | 'swarm' | 'big' | 'control' | 'graveyard';

/** Where a card sits on the curve: up to 2 mana, 3 or 4, and 5 or more. */
type CurveBand = 'early' | 'mid' | 'late';

/** What a slot in a style's list is for. `body` is any creature, `any` the best card left. */
type Job = 'removal' | 'draw' | 'returns' | 'wide' | 'big' | 'body' | 'any';

export interface DeckStyle {
  id: DeckStyleId;
  /** What the player picks, as a Theme (the owner's words: "Aggro", "Weenie"). */
  label: string;
  /** Slots of a 40-card list by job, filled in this order. A longer list scales them. */
  slots: readonly (readonly [Job, number])[];
  /** How many of the 40 fall in each band. */
  curve: Readonly<Record<CurveBand, number>>;
  /** A fast deck keeps to basics: every dual land enters tapped. */
  duals: number;
}

export const DECK_STYLES: readonly DeckStyle[] = [
  { id: 'balanced', label: 'Balanced', duals: 4, curve: { early: 13, mid: 20, late: 7 },
    slots: [['removal', 9], ['draw', 4], ['body', 21], ['any', 6]] },
  { id: 'fast', label: 'Aggro', duals: 0, curve: { early: 23, mid: 15, late: 2 },
    slots: [['removal', 9], ['body', 25], ['any', 6]] },
  { id: 'swarm', label: 'Weenie', duals: 0, curve: { early: 23, mid: 15, late: 2 },
    slots: [['wide', 10], ['removal', 5], ['body', 21], ['any', 4]] },
  { id: 'big', label: 'Big creatures', duals: 4, curve: { early: 11, mid: 17, late: 12 },
    slots: [['big', 13], ['removal', 7], ['body', 14], ['any', 6]] },
  { id: 'control', label: 'Control', duals: 4, curve: { early: 13, mid: 20, late: 7 },
    slots: [['removal', 13], ['draw', 8], ['body', 14], ['any', 5]] },
  { id: 'graveyard', label: 'Graveyard', duals: 4, curve: { early: 13, mid: 18, late: 9 },
    slots: [['returns', 13], ['removal', 7], ['body', 15], ['any', 5]] },
];

export function deckStyle(id: DeckStyleId): DeckStyle {
  return DECK_STYLES.find((style) => style.id === id)!;
}

export interface SuggestRequest {
  format: 'warchest' | 'darlings';
  style: DeckStyleId;
  /** The colours a Standard deck may use; empty lets the suggester pick the best pair. */
  colors: readonly Color[];
  /** The Darling a Darlings deck is built around, whose colours are the deck's; null lets the suggester pick. */
  darlingId: string | null;
  /** A card the player wants the deck built around, from `anthemChoices`; null for none. */
  anthemId: string | null;
  /** 0 is the best list; each step after it is another take on the same request. */
  attempt: number;
}

export interface DeckSuggestion {
  cards: string[];
  landReserve: string[];
  colors: Color[];
  darlingId: string | null;
  /** The anthem the deck is built around, when one was asked for and its colours can use it. */
  anthemId: string | null;
}

export type SuggestResult =
  | { ok: true; deck: DeckSuggestion }
  /** `short`: the player's best choice of cards is `by` cards under the size the format needs. */
  | { ok: false; reason: 'short'; by: number }
  /** A Darlings deck with no owned legendary creature to lead it. */
  | { ok: false; reason: 'noDarling' };

const COLORS: readonly Color[] = ['W', 'U', 'B', 'R', 'G'];
const BASIC: Record<Color, string> = {
  W: 'land-plains', U: 'land-island', B: 'land-swamp', R: 'land-mountain', G: 'land-forest',
};
const BANDS: readonly CurveBand[] = ['late', 'mid', 'early'];

/**
 * What a card is worth beyond its style's slots, in the power scorer's points.
 * Measured 2026-12-25: 2,800 random decks from random collections played 4
 * Medium games each against the shipped starter and theme decks. Deck by
 * deck, the summed power predicted wins (t 9); the metagame harness's
 * `rateCard` did not (r 0.02), so this does not use it. Removal, three-drops
 * and a card's partners being present added wins, and seven-drops cost them.
 */
const VALUE = {
  /** Every point of a card's worth, against the slot and curve terms below. */
  scale: 2,
  removal: 1,
  threeDrop: 1,
  sevenDrop: -6,
  /** Taken off a card none of whose conditions the list backs. */
  unbacked: 2.5,
} as const;
/** A card that does not do a slot's job takes it only when it is worth this much more than any that does. */
const WRONG_JOB = 10;
/** Added to a card its curve band still has room for, and taken from one it does not. At 1 every style of a full collection came out as the same expensive deck. */
const CURVE_FIT = 4;
/** Added to a card the chosen anthem boosts, until half the deck does; and to one that turns it on, until enough do. */
const ANTHEM_FIT = 9;
const ANTHEM_AIM = 0.5;
/** An anthem is on offer when this share of a deck, in the player's own cards, would get its bonus, */
const ANTHEM_SHARE = 0.3;
/** and this share could turn it on, when it waits for something. */
const ANTHEM_CONDITION_SHARE = 0.15;

/** How far another take's noise moves a card. */
const RETAKE_NOISE = 3;

interface CardRead {
  card: CardDef;
  value: number;
  jobs: ReadonlySet<Job>;
  band: CurveBand;
}

const READS = new WeakMap<CardDef, CardRead>();

function cardValue(card: CardDef): number {
  const mv = manaValue(card.cost);
  // Power over what a plain common pays for its mana: rarity's extra power counts in full.
  const surplus = scorePower(card).power - (CARD_FLOOR + MANA_STEP * (Math.max(1, mv) - 1));
  return VALUE.scale * (surplus
    + (removesCreatures(card) ? VALUE.removal : 0)
    + (mv === 3 ? VALUE.threeDrop : 0)
    + (mv >= 7 ? VALUE.sevenDrop : 0));
}

function read(card: CardDef): CardRead {
  let known = READS.get(card);
  if (!known) {
    const mv = manaValue(card.cost);
    known = {
      card, value: cardValue(card), band: mv <= 2 ? 'early' : mv <= 4 ? 'mid' : 'late',
      jobs: new Set<Job>([
        'any',
        ...(isType(card, 'creature') ? ['body' as const] : []),
        ...(isType(card, 'creature') && (card.attack ?? 0) >= 4 ? ['big' as const] : []),
        ...(removesCreatures(card) ? ['removal' as const] : []),
        ...(drawsCards(card) ? ['draw' as const] : []),
        ...(returnsCreatures(card) ? ['returns' as const] : []),
        ...(goesWide(card) ? ['wide' as const] : []),
      ]),
    };
    READS.set(card, known);
  }
  return known;
}

/** Pure stable noise in [-1, 1) for one card on one take. */
function jitter(cardId: string, round: number): number {
  let h = 0x811c9dc5 ^ round;
  for (let i = 0; i < cardId.length; i++) h = Math.imul(h ^ cardId.charCodeAt(i), 0x01000193) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1;
}

interface Pool { card: CardDef; copies: number }

/** The chosen anthem and its copies, the cards it boosts, and the ones it waits for. */
interface AnthemPlan { card: CardDef; copies: number; boosted: ReadonlySet<string>; enablers: ReadonlySet<string> }

/** Copies of an anthem a deck runs: a second legend replaces the first, and a costly one clogs a hand. */
function anthemCopies(card: CardDef, copies: number): number {
  return Math.min(copies, card.supertypes?.includes('legendary') || manaValue(card.cost) >= 5 ? 2 : RULES.maxCopies);
}

interface Built { list: CardDef[]; total: number }

/** Shares of a 40-card style spread over `size` cards, to the card. */
function scaled(counts: readonly number[], size: number): number[] {
  const total = counts.reduce((sum, n) => sum + n, 0);
  let seen = 0;
  return counts.map((n) => {
    const from = Math.round((seen * size) / total);
    seen += n;
    return Math.round((seen * size) / total) - from;
  });
}

function fill(pool: readonly Pool[], style: DeckStyle, size: number, round: number, markdown: ReadonlyMap<string, number>, anthem: AnthemPlan | null): Built | null {
  const slots = scaled(style.slots.map(([, n]) => n), size);
  const curve = scaled(BANDS.map((band) => style.curve[band]), size);
  const candidates = pool.map(({ card, copies }) => {
    const known = read(card);
    return {
      ...known, left: card.id === anthem?.card.id ? 0 : copies, at: BANDS.indexOf(known.band),
      boosted: anthem?.boosted.has(card.id) ?? false, enables: anthem?.enablers.has(card.id) ?? false,
      base: known.value - (markdown.get(card.id) ?? 0) + (round > 0 ? jitter(card.id, round) * RETAKE_NOISE : 0),
    };
  });
  const list: CardDef[] = [];
  let total = 0;
  let boosts = size * ANTHEM_AIM;
  let enablers = size * ANTHEM_CONDITION_SHARE;
  if (anthem) {
    // It takes the last slots, the ones for any card.
    const known = read(anthem.card);
    for (let n = 0; n < anthem.copies; n++) {
      let last = slots.length - 1;
      while (slots[last] === 0) last--;
      slots[last]--;
      curve[BANDS.indexOf(known.band)]--;
      list.push(anthem.card);
      total += known.value;
    }
  }
  for (const [i, [job]] of style.slots.entries()) {
    for (let slot = 0; slot < slots[i]; slot++) {
      let best: (typeof candidates)[number] | null = null;
      let bestScore = -Infinity;
      for (const c of candidates) {
        if (c.left <= 0) continue;
        const score = c.base + (curve[c.at] > 0 ? CURVE_FIT : -CURVE_FIT) - (c.jobs.has(job) ? 0 : WRONG_JOB)
          + (c.boosted && boosts > 0 ? ANTHEM_FIT : 0) + (c.enables && enablers > 0 ? ANTHEM_FIT : 0);
        if (score > bestScore) {
          best = c;
          bestScore = score;
        }
      }
      if (!best) return null;
      best.left--;
      curve[best.at]--;
      if (best.boosted) boosts--;
      if (best.enables) enablers--;
      list.push(best.card);
      total += bestScore;
    }
  }
  return { list, total };
}

function build(db: CardDb, pool: readonly Pool[], style: DeckStyle, size: number, round: number, anthem: AnthemPlan | null): Built | null {
  const markdown = new Map<string, number>();
  let built = fill(pool, style, size, round, markdown, anthem);
  for (let pass = 0; pass < 4 && built; pass++) {
    let changed = false;
    for (const card of new Set(built.list)) {
      if (wants(card).length === 0) continue;
      const lack = VALUE.unbacked * VALUE.scale * (1 - partnerSupport(db, card, built.list));
      // Only ever marked further down, so a card and its partner cannot swap in and out forever.
      if (lack > (markdown.get(card.id) ?? 0) + 0.01) {
        markdown.set(card.id, lack);
        changed = true;
      }
    }
    if (!changed) break;
    built = fill(pool, style, size, round, markdown, anthem);
  }
  return built;
}

/** Ten lands for the list: basics by pips, every colour able to pay its heaviest cost, and owned duals for a two-colour deck that can wait on one. */
export function suggestReserve(db: CardDb, list: readonly CardDef[], owned: (id: string) => number, maxDuals: number): string[] {
  const pips = COLORS.map((color) => ({
    color,
    sum: list.reduce((n, card) => n + (card.cost?.pips[color] ?? 0), 0),
    floor: Math.max(0, ...list.map((card) => card.cost?.pips[color] ?? 0)),
  })).filter((entry) => entry.sum > 0);
  if (pips.length === 0) return Array.from({ length: LAND_RESERVE_SIZE }, () => BASIC.W);
  const reserve: string[] = [];
  if (pips.length === 2 && maxDuals > 0) {
    const duals = Object.values(db).filter((card) => isDualLand(card) && !card.token && owned(card.id) > 0 &&
      (card.manaAbility ?? []).length === 2 && pips.every(({ color }) => card.manaAbility!.includes(color)))
      .sort((a, b) => a.id.localeCompare(b.id));
    for (const dual of duals) {
      for (let i = 0; i < Math.min(RULES.maxCopies, owned(dual.id)) && reserve.length < maxDuals; i++) reserve.push(dual.id);
    }
  }
  const room = LAND_RESERVE_SIZE - reserve.length;
  const total = pips.reduce((sum, entry) => sum + entry.sum, 0);
  const lands = pips.map(({ color, sum, floor }) => ({ color, floor: Math.max(1, floor - reserve.length), n: Math.max(1, Math.floor((room * sum) / total)), want: (room * sum) / total }));
  const count = (): number => lands.reduce((sum, entry) => sum + entry.n, 0);
  while (count() < room) lands.reduce((a, b) => (b.want - b.n > a.want - a.n ? b : a)).n++;
  while (count() > room) lands.reduce((a, b) => (b.n - b.want > a.n - a.want ? b : a)).n--;
  for (const short of lands) {
    while (short.n < short.floor) {
      const spare = lands.filter((entry) => entry.n > entry.floor).sort((a, b) => (b.n - b.floor) - (a.n - a.floor))[0];
      if (!spare) break;
      spare.n--;
      short.n++;
    }
  }
  return [...reserve, ...lands.flatMap(({ color, n }) => Array.from({ length: n }, () => BASIC[color]))];
}

const PAIRS: readonly (readonly Color[])[] = COLORS.flatMap((a, i) => COLORS.slice(i + 1).map((b) => [a, b]));

/** A choice whose cards score this much less apiece than the best one's still makes a fair second take. */
const FAIR_SPREAD = 1.5;
/** How many of the fair choices "Try another" walks through before it varies the cards instead. */
const FAIR_CHOICES = 4;

/** One set of colours to build in, and the Darling who sets it. */
interface Choice { colors: readonly Color[]; darling: CardDef | null }

/** Each owned legendary creature, or the chosen one; one per set of colours, the strongest, so a full collection stays quick. */
function darlingChoices(db: CardDb, owned: (cardId: string) => number, darlingId: string | null): Choice[] {
  if (darlingId !== null) return db[darlingId] ? [{ colors: db[darlingId].colors, darling: db[darlingId] }] : [];
  const best = new Map<string, CardDef>();
  for (const card of Object.values(db)) {
    if (card.token || !isType(card, 'creature') || !card.supertypes?.includes('legendary') || owned(card.id) <= 0) continue;
    const key = COLORS.filter((color) => card.colors.includes(color)).join('');
    const held = best.get(key);
    if (!held || read(card).value > read(held).value) best.set(key, card);
  }
  return [...best.values()].map((darling) => ({ colors: darling.colors, darling }));
}

function ownedPool(db: CardDb, owned: (cardId: string) => number, cap: number): Pool[] {
  return Object.values(db)
    .filter((card) => !card.token && !isType(card, 'land'))
    .map((card) => ({ card, copies: Math.min(cap, owned(card.id)) }))
    .filter(({ copies }) => copies > 0);
}

function inColors(pool: readonly Pool[], colors: readonly Color[], darling: CardDef | null): Pool[] {
  return pool.filter(({ card }) => card.id !== darling?.id && card.colors.every((color) => colors.includes(color)));
}

/** How the anthem would sit in a deck from `pool`, or null when too few cards there would use it. */
function planAnthem(db: CardDb, pool: readonly Pool[], anthemId: string, size: number): AnthemPlan | null {
  const own = pool.find(({ card }) => card.id === anthemId);
  if (!own) return null;
  const others = pool.filter((entry) => entry !== own);
  const count = (test: (card: CardDef) => boolean): number => others.reduce((sum, { card, copies }) => sum + (test(card) ? copies : 0), 0);
  const boosted = (card: CardDef): boolean => anthemBoosts(db, own.card, card);
  const conditions = anthemConditions(own.card);
  if (count(boosted) < size * ANTHEM_SHARE) return null;
  if (conditions.some((tag) => count((card) => supplies(db, card, tag)) < size * ANTHEM_CONDITION_SHARE)) return null;
  const ids = (test: (card: CardDef) => boolean): Set<string> => new Set(others.filter(({ card }) => test(card)).map(({ card }) => card.id));
  return {
    card: own.card, copies: anthemCopies(own.card, own.copies), boosted: ids(boosted),
    enablers: ids((card) => conditions.some((tag) => supplies(db, card, tag))),
  };
}

/** The owned anthems a deck in these colors could use, the ones that boost the most owned cards first. */
export function anthemChoices(
  db: CardDb, owned: (cardId: string) => number, request: Pick<SuggestRequest, 'format' | 'darlingId'>, colors: readonly Color[],
): CardDef[] {
  const darlings = request.format === 'darlings';
  const size = darlings ? DARLINGS_DECK_SIZE : WARCHEST_DECK_SIZE;
  const darling = darlings && request.darlingId !== null ? db[request.darlingId] ?? null : null;
  const pool = inColors(ownedPool(db, owned, darlings ? 1 : RULES.maxCopies), colors, darling);
  return pool.filter(({ card }) => anthemAbilities(card).length > 0)
    .map(({ card }) => ({ card, plan: planAnthem(db, pool, card.id, size) }))
    .filter(({ plan }) => plan !== null)
    .sort((a, b) => b.plan!.boosted.size - a.plan!.boosted.size || a.card.name.localeCompare(b.card.name))
    .map(({ card }) => card);
}

export function suggestDeck(db: CardDb, owned: (cardId: string) => number, request: SuggestRequest): SuggestResult {
  const style = deckStyle(request.style);
  const darlings = request.format === 'darlings';
  const size = darlings ? DARLINGS_DECK_SIZE : WARCHEST_DECK_SIZE;
  const cap = darlings ? 1 : RULES.maxCopies;
  const choices: Choice[] = darlings
    ? darlingChoices(db, owned, request.darlingId)
    : (request.colors.length > 0 ? [request.colors] : PAIRS).map((colors) => ({ colors, darling: null }));
  if (choices.length === 0) return { ok: false, reason: 'noDarling' };
  const all = ownedPool(db, owned, cap);
  let most = 0;
  const buildAll = (from: readonly Choice[]) => from.flatMap(({ colors, darling }) => {
    const pool = inColors(all, colors, darling);
    const count = pool.reduce((sum, { copies }) => sum + copies, 0);
    most = Math.max(most, count);
    const anthem = request.anthemId === null ? null : planAnthem(db, pool, request.anthemId, size);
    const first = count >= size ? build(db, pool, style, size, 0, anthem) : null;
    return first ? [{ pool, darling, anthem, ...first }] : [];
  }).sort((a, b) => b.total - a.total);
  // More colours always hold better cards, but ten lands pay for two; a wider Darling leads only when no narrower one can fill a deck.
  const narrow = buildAll(choices.filter(({ colors }) => colors.length <= 2));
  const every = narrow.length > 0 ? narrow : buildAll(choices.filter(({ colors }) => colors.length > 2));
  // Colours that can use the anthem come first; when none can, the deck is built without it.
  const backed = every.filter(({ anthem }) => anthem !== null);
  const built = backed.length > 0 ? backed : every;
  if (built.length === 0) return { ok: false, reason: 'short', by: size - most };
  const fair = built.filter((entry) => entry.total >= built[0].total - FAIR_SPREAD * size).slice(0, FAIR_CHOICES);
  const pick = fair[request.attempt % fair.length];
  const round = Math.floor(request.attempt / fair.length);
  const { list } = round === 0 ? pick : build(db, pick.pool, style, size, round, pick.anthem)!;
  const cards = [...list].sort((a, b) => manaValue(a.cost) - manaValue(b.cost) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  // Her own cost is paid from the same ten lands.
  const costed = pick.darling ? [...list, pick.darling] : list;
  return {
    ok: true,
    deck: {
      cards: cards.map((card) => card.id),
      landReserve: suggestReserve(db, costed, owned, style.duals),
      colors: COLORS.filter((color) => costed.some((card) => (card.cost?.pips[color] ?? 0) > 0)),
      darlingId: pick.darling?.id ?? null,
      anthemId: pick.anthem?.card.id ?? null,
    },
  };
}

/** What a suggested list holds, for the line that describes it. */
export interface DeckFacts { creatures: number; removal: number; draw: number }

export function deckFacts(db: CardDb, cards: readonly string[]): DeckFacts {
  const count = (test: (card: CardDef) => boolean): number => cards.filter((id) => db[id] && test(db[id])).length;
  return { creatures: count((card) => isType(card, 'creature')), removal: count(removesCreatures), draw: count(drawsCards) };
}
