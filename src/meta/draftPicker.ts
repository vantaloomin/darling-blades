import { isPearl, pearlKindOf } from '../engine/pearls';
import { createRngState, rngShuffle } from '../engine/rng';
import type { AbilityDef, CardDb, CardDef, Color, EffectOp, Keyword, PearlKind, TargetSpec } from '../engine/types';
import { activatedAbilitiesOf, def, flatOps, isTargetBranchOp, isType, manaValue } from '../engine/types';
import { TIER_RANK } from './variants';

const COLOR_ORDER: readonly Color[] = ['W', 'U', 'B', 'R', 'G'];
// Mirrors Limited.ts's DRAFT_SEATS — importing it would create a real cycle
// (Limited imports this module). A cross-module test pins the two in agreement
// (tests/meta/draftPersonas.test.ts, seat-assignment spec).
const DRAFT_SEATS = 8;
const CHAOS_SCORE_SCALE = 100;

/**
 * Tunable draft heuristics. Phase D teaches the shared base scorer mechanics;
 * personas keep their style overrides, and Chris stays exactly at the defaults.
 */
export interface PickerProfile {
  rarityWeight: number;
  colorLoyalty: number;
  commitAfter: number;
  forcedColors?: Color[];
  creatureWeight: number;
  spellWeight: number;
  permanentWeight: number;
  removalWeight: number;
  cardAdvWeight: number;
  curveWeight: number;
  bigStuffBias: number;
  cheapBias: number;
  statBias: number;
  keywordWeight: number;
  mechanicWeight: number;
  buffWeight: number;
  keywordPrefs?: Keyword[];
  subtypeWeight: number;
  subtypePrefs?: string[];
  legendWeight: number;
  tokenWeight: number;
  lifeGainWeight: number;
  graveyardWeight: number;
  chaos: number;
}

export const DEFAULT_PICKER: Readonly<PickerProfile> = Object.freeze({
  rarityWeight: 4,
  colorLoyalty: 1,
  commitAfter: 5,
  creatureWeight: 5,
  spellWeight: 4,
  permanentWeight: 2,
  removalWeight: 5,
  cardAdvWeight: 3,
  curveWeight: 1,
  bigStuffBias: 0,
  cheapBias: 0,
  statBias: 0,
  keywordWeight: 1.5,
  mechanicWeight: 1,
  buffWeight: 0,
  subtypeWeight: 0,
  legendWeight: 0,
  tokenWeight: 0,
  lifeGainWeight: 0,
  graveyardWeight: 0,
  chaos: 0,
});

/** Merge partial draft preferences over the lockstep-neutral profile. */
export function makePicker(overrides: Partial<PickerProfile> = {}): PickerProfile {
  return { ...DEFAULT_PICKER, ...overrides };
}

/** Score one candidate without consuming or sharing RNG state. */
export function scorePick(
  db: CardDb,
  cardId: string,
  picks: readonly string[],
  profile: PickerProfile,
  noise01: number,
): number {
  const d = def(db, cardId);
  let score = scoreBasePick(d, profile) + huntProvokedPickScore(db, d, picks, profile) +
    pearlPickScore(db, d, picks, profile) + machinePickScore(db, d, picks, profile) +
    promotePickScore(db, d, picks, profile) - (d.downfall ?? 0) * DOWNFALL_LIFE;
  const committed = profile.forcedColors?.length ? profile.forcedColors : committedColors(db, picks);

  if (picks.length >= profile.commitAfter && d.colors.length > 0) {
    const overlap = d.colors.filter((color) => committed.includes(color)).length;
    if (overlap === d.colors.length) score += 5 * profile.colorLoyalty;
    else if (overlap > 0) score += profile.colorLoyalty;
    else score -= 7 * profile.colorLoyalty;
  }
  if (isType(d, 'land') && !d.supertypes?.includes('basic')) {
    const mana = d.manaAbility ?? [];
    score += (mana.some((color) => color !== 'C' && committed.includes(color)) ? 4 : 1) * profile.colorLoyalty;
  }

  const chaos = Math.max(0, Math.min(1, profile.chaos));
  // Original scores are roughly 0-40. At chaos=1 the 0-100 noise term fully
  // replaces card evaluation, so deterministic noise can overturn any normal gap.
  return score * (1 - chaos) + clampNoise(noise01) * CHAOS_SCORE_SCALE * chaos;
}

/** Pure stable hash for a seat/card decision, mapped to [0, 1). */
export function pickNoise(seed: number, seat: number, packIndex: number, pickIndex: number, cardId: string): number {
  let h = 0x811c9dc5;
  const mixInt = (value: number): void => {
    h ^= value >>> 0;
    h = Math.imul(h, 0x01000193) >>> 0;
  };
  mixInt(seed);
  mixInt(seat);
  mixInt(packIndex);
  mixInt(pickIndex);
  for (let i = 0; i < cardId.length; i++) mixInt(cardId.charCodeAt(i));
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b) >>> 0;
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Seat the human at 0 and seven distinct seeded personas at seats 1-7. */
export function assignDraftPersonas(seed: number, rosterIds: readonly string[]): string[] {
  const uniqueIds = [...new Set(rosterIds)];
  if (uniqueIds.length < DRAFT_SEATS - 1) throw new Error('Draft persona roster needs at least 7 unique ids');
  const shuffled = rngShuffle(createRngState(seed >>> 0), uniqueIds);
  return ['', ...shuffled.slice(0, DRAFT_SEATS - 1)];
}

/** Base card quality before pick-history color commitment and chaos. */
export function scoreBasePick(d: CardDef, profile: PickerProfile): number {
  let score = TIER_RANK[d.rarity] * profile.rarityWeight;
  const mv = manaValue(d.cost);
  const duties = activatedAbilitiesOf(d);
  const ops: EffectOp[] = [];
  const selfDamage = new Set<number>();
  // Keep target provenance while flattening conditional bodies: damage forced
  // onto your own creature is a cost, not removal. Generic targets remain useful.
  const collect = (effects: readonly EffectOp[], targets: readonly TargetSpec[] = []): void => {
    for (const op of effects) {
      if (isTargetBranchOp(op)) {
        collect(op.then, targets);
        collect(op.else ?? [], targets);
      } else {
        ops.push(op);
        if (op.op === 'damage' && (op.n === 'X' || op.n > 0)) {
          const what = op.to === 'target' ? targets[op.targetIndex ?? 0]?.what : undefined;
          if (op.to === 'controller' || op.to === 'target' && (what === 'yourCreature' || what === 'yourPermanent')) {
            selfDamage.add(ops.length - 1);
          }
        }
      }
    }
  };
  for (const ability of d.abilities ?? []) collect(ability.ops ?? [], ability.targets);
  if (d.empower) collect(d.empower.ops, d.empower.targets);
  if (d.retell) collect(d.retell.ops ?? [], d.retell.targets);
  for (const duty of duties) collect(duty.ops, duty.targets);
  for (const chapter of d.chapters ?? []) collect(chapter);
  // Preserve has no authored ops: its engine effect is one token copy. Linked
  // grants are a static rider; normalize them to the same buff classifier.
  if (d.preserve) ops.push({ op: 'createToken', token: d.id, count: 1 });
  if (d.hauntlink) ops.push({ op: 'boost', scope: 'target',
    p: d.hauntlink.linked.p ?? 0, t: d.hauntlink.linked.t ?? 0,
    keywords: d.hauntlink.linked.grantKeywords });

  if (d.rig) ops.push({ op: 'boost', scope: 'target',
    p: d.rig.linked.p ?? 0, t: d.rig.linked.t ?? 0, keywords: d.rig.linked.grantKeywords });

  const mechanics = [d.empower, d.retell, d.whispers, d.tithe, d.preserve,
    duties.length > 0, d.chapters, d.hauntlink, d.nineLives, d.salvage, d.rig, d.promote].filter(Boolean).length;

  if (isType(d, 'creature')) {
    const attackWeight = 1.2 + profile.statBias * 0.8;
    const defenseWeight = 0.8 - profile.statBias * 0.8;
    score += profile.creatureWeight + (d.attack ?? 0) * attackWeight + (d.defense ?? 0) * defenseWeight;
    const keywords = d.keywords ?? [];
    const preferredKeywords = profile.keywordPrefs?.length
      ? keywords.filter((keyword) => profile.keywordPrefs!.includes(keyword)).length
      : keywords.length;
    const benefits = keywords.filter((keyword) => keyword !== 'bulwark' && keyword !== 'rage').length;
    score += benefits * 1.5 + preferredKeywords * (profile.keywordWeight - 1.5);
  } else if (isType(d, 'charm') || isType(d, 'ritual')) {
    score += profile.spellWeight;
  } else if (isType(d, 'enchantment') || isType(d, 'artifact')) {
    score += profile.permanentWeight;
  }

  if (ops.some((op, index) => op.op === 'destroy' || op.op === 'cancel' ||
    op.op === 'damage' && (op.n === 'X' || op.n > 0) && !selfDamage.has(index))) {
    score += profile.removalWeight;
  }
  if (ops.some((op) => op.op === 'draw' || op.op === 'raise' || op.op === 'reclaim')) {
    score += profile.cardAdvWeight;
  }
  score += ops.reduce((sum, op) => sum + (op.op === 'createToken' ? op.count : 0), 0) * profile.tokenWeight;
  score += ops.filter((op) => op.op === 'gainLife').length * profile.lifeGainWeight;
  score += ops.filter((op) => op.op === 'raise' || op.op === 'grind' || op.op === 'reclaim').length * profile.graveyardWeight;
  score += (mechanics + (d.skim ? 0.5 : 0)) * profile.mechanicWeight;
  score += ops.filter((op) => {
    switch (op.op) {
      case 'addCounters': return op.n > 0;
      case 'markAll':
      case 'propagate':
      case 'moveMark':
      case 'awaken': return true;
      case 'boost': return op.p > 0 || op.t > 0 ||
        (op.keywords?.some((keyword) => keyword !== 'bulwark' && keyword !== 'rage') ?? false);
      case 'createToken': return op.count > 0 && (op.marks ?? 0) > 0;
      case 'raise': return op.to === 'top' && (op.withMarks ?? 0) > 0 ||
        (op.grantKeywords?.some((keyword) => keyword !== 'bulwark' && keyword !== 'rage') ?? false);
      default: return false;
    }
  }).length * profile.buffWeight;
  // Flat, untuned downside per harmful rider. Removing the false removal
  // credit alone would still tie the otherwise identical card without it.
  score -= selfDamage.size;

  const preferredSubtypes = profile.subtypePrefs?.length
    ? d.subtypes.filter((subtype) => profile.subtypePrefs!.includes(subtype)).length
    : d.subtypes.length;
  score += preferredSubtypes * profile.subtypeWeight;
  if (d.supertypes?.includes('legendary')) score += profile.legendWeight;
  if (mv >= 2 && mv <= 4) score += 2 * profile.curveWeight;
  if (mv >= 7) score -= 3 * profile.curveWeight;
  if (!isType(d, 'land')) {
    score += Math.max(0, mv - 5) * profile.bigStuffBias;
    score += Math.max(0, 4 - mv) * profile.cheapBias;
  }
  return score;
}

/**
 * What a card is to First Dawn's two mechanics (1.9, A2.b):
 *   - a Provoked payoff: a creature with a Provoked ability;
 *   - a Provoked source: it damages its controller's own creatures (damage
 *     aimed at a creature you control, damage each creature you control, or
 *     a Hunt that declares `any` or `yours` prey);
 *   - Hunt removal: a Hunt whose prey can be an opponent's creature (not
 *     `yours`), either on a spell that needs a creature of yours to hunt, or
 *     bound to the card itself (it brings its own hunter).
 * A card with none of these (every card shipped before First Dawn) reads
 * nothing here.
 */
interface HuntProvokedRoles { payoff: boolean; source: boolean; huntRemoval?: 'spell' | 'self' }

const ROLES = new WeakMap<CardDef, HuntProvokedRoles>();

function huntProvokedRoles(d: CardDef): HuntProvokedRoles {
  const cached = ROLES.get(d);
  if (cached) return cached;
  const roles: HuntProvokedRoles = {
    payoff: isType(d, 'creature') && (d.abilities ?? []).some((ability) => ability.when === 'provoked'),
    source: false,
  };
  const read = (ops: readonly EffectOp[], targets: readonly TargetSpec[] = []): void => {
    for (const op of flatOps(ops)) {
      if (op.op === 'hunt') {
        if (op.prey !== undefined) roles.source = true;
        if (op.prey !== 'yours') roles.huntRemoval = op.hunter === 'self' || roles.huntRemoval === 'self' ? 'self' : 'spell';
      } else if (op.op === 'damage' && (op.n === 'X' || op.n > 0)) {
        const what = op.to === 'target' ? targets[op.targetIndex ?? 0]?.what : undefined;
        if (op.to === 'eachYourCreature' || what === 'yourCreature') roles.source = true;
      }
    }
  };
  for (const ability of d.abilities ?? []) read(ability.ops ?? [], ability.targets);
  for (const duty of activatedAbilitiesOf(d)) read(duty.ops, duty.targets);
  if (d.empower) read(d.empower.ops, d.empower.targets);
  if (d.retell) read(d.retell.ops ?? [], d.retell.targets);
  for (const chapter of d.chapters ?? []) read(chapter);
  ROLES.set(d, roles);
  return roles;
}

/** Each partner in the pool drafted so far adds this much to a Provoked payoff
 * or source, times `mechanicWeight`, up to `HUNT_PROVOKED_PARTNER_CAP` partners
 * (at most 3 at the shipped weight, below one removal's 5). Untuned. */
const HUNT_PROVOKED_PARTNER_STEP = 0.75;
const HUNT_PROVOKED_PARTNER_CAP = 4;
/** A Hunt spell counts as full removal once the pool holds this many creatures
 * to hunt with, and pro rata below it; with none it is not removal yet. Six is
 * about a third of a Limited deck's creatures. Untuned. */
const HUNT_SPELL_FULL_CREATURES = 6;

/**
 * The pick-history terms for Hunt and Provoked (plan-first-dawn-engine.md,
 * Part 4, A2): a Provoked payoff is weighted by the sources already drafted, a
 * source by the payoffs, and a Hunt as removal by the drafter's creatures (a
 * Hunt spell needs one to hunt with; a Hunt bound to the card itself is full
 * removal, as an arrival damage effect is). 0 for a card with no such role.
 */
function huntProvokedPickScore(db: CardDb, d: CardDef, picks: readonly string[], profile: PickerProfile): number {
  const roles = huntProvokedRoles(d);
  if (!roles.payoff && !roles.source && !roles.huntRemoval) return 0;
  let payoffs = 0;
  let sources = 0;
  let creatures = 0;
  for (const id of picks) {
    const picked = def(db, id);
    const pickedRoles = huntProvokedRoles(picked);
    if (pickedRoles.payoff) payoffs++;
    if (pickedRoles.source) sources++;
    if (isType(picked, 'creature')) creatures++;
  }
  const partners = (n: number): number =>
    Math.min(HUNT_PROVOKED_PARTNER_CAP, n) * HUNT_PROVOKED_PARTNER_STEP * profile.mechanicWeight;
  let score = 0;
  if (roles.payoff) score += partners(sources);
  if (roles.source) score += partners(payoffs);
  if (roles.huntRemoval === 'self') score += profile.removalWeight;
  else if (roles.huntRemoval === 'spell') score += profile.removalWeight * Math.min(1, creatures / HUNT_SPELL_FULL_CREATURES);
  return score;
}

/**
 * What a card is to Pearls (2.1): `made` is what the Pearls it makes are worth
 * to a drafter, and `reads` marks a Hoard card or one that names a kind. A card
 * with neither reads nothing here. Kept per database, because whether a token
 * is a Pearl is read off it.
 */
interface PearlRoles { made: number; reads: boolean }

const PEARL_ROLES = new WeakMap<CardDb, WeakMap<CardDef, PearlRoles>>();

/** One Pearl, in this picker's points: the 2.1 balance lab's win points for the
 * same arrival line (`PEARL_VALUE` in power/scoreCore.ts), at the 2.55 points a
 * +1/+1 body is worth there for each point it scores here. */
const PEARL_PICK_VALUE: Readonly<Record<PearlKind, number>> = { Tide: 1.4, Ember: 2.7, Jade: 2.4, Mist: 1.4, Night: 2.6 };
/** Plunder pays only when the creature connects. Untuned. */
const PLUNDER_PICK_SHARE = 0.5;
/** Each partner already drafted, and how many of them count, as for Provoked. */
const PEARL_PARTNER_STEP = 0.75;
const PEARL_PARTNER_CAP = 4;

function pearlRoles(db: CardDb, d: CardDef): PearlRoles {
  let byCard = PEARL_ROLES.get(db);
  if (!byCard) PEARL_ROLES.set(db, byCard = new WeakMap());
  const cached = byCard.get(d);
  if (cached) return cached;
  const roles: PearlRoles = { made: 0, reads: false };
  const readsPearls = (condition: AbilityDef['condition']): boolean =>
    condition === 'hoard' || typeof condition === 'object' && condition.kind === 'controlsPearl';
  const read = (ops: readonly EffectOp[], share = 1): void => {
    for (const op of flatOps(ops)) {
      if (op.op !== 'createToken') continue;
      const token = db[op.token];
      const kind = token && isPearl(token) ? pearlKindOf(token) : undefined;
      // A second Pearl of the same kind is sold, so only the first counts.
      if (kind) roles.made += PEARL_PICK_VALUE[kind] * share;
    }
  };
  for (const ability of d.abilities ?? []) {
    read(ability.ops ?? [], ability.when === 'combatDamageToPlayer' ? PLUNDER_PICK_SHARE : 1);
    if (readsPearls(ability.condition ?? ability.static?.condition)) roles.reads = true;
  }
  for (const duty of activatedAbilitiesOf(d)) read(duty.ops);
  if (d.empower) read(d.empower.ops);
  if (d.retell) read(d.retell.ops ?? []);
  for (const chapter of d.chapters ?? []) read(chapter);
  byCard.set(d, roles);
  return roles;
}

/**
 * The pick terms for Pearls, Plunder and Hoard: a maker is worth the Pearls it
 * makes, a Hoard card is weighted by the makers already drafted, and a maker by
 * the Hoard cards. 0 for a card with no such role.
 */
export function pearlPickScore(db: CardDb, d: CardDef, picks: readonly string[], profile: PickerProfile): number {
  const roles = pearlRoles(db, d);
  if (!roles.made && !roles.reads) return 0;
  let makers = 0;
  let readers = 0;
  for (const id of picks) {
    const picked = pearlRoles(db, def(db, id));
    if (picked.made) makers++;
    if (picked.reads) readers++;
  }
  const partners = (n: number): number => Math.min(PEARL_PARTNER_CAP, n) * PEARL_PARTNER_STEP;
  return (roles.made + (roles.reads ? partners(makers) : 0) + (roles.made ? partners(readers) : 0)) * profile.mechanicWeight;
}

/** Each artifact, or card that wants artifacts, already drafted, and how many of them count. Untuned. */
const MACHINE_PARTNER_STEP = 0.4;
const MACHINE_PARTNER_CAP = 10;

/** What a card is to Full Steam and Salvage (2.2): an artifact they count, or a card that wants artifacts. */
function machineRoles(db: CardDb, d: CardDef): { machine: boolean; wants: boolean } {
  const counts = (card: CardDef | undefined): boolean => card !== undefined && isType(card, 'artifact') && !isPearl(card);
  return {
    machine: counts(d) || (d.abilities ?? []).some((ability) =>
      flatOps(ability.ops ?? []).some((op) => op.op === 'createToken' && op.for === undefined && counts(db[op.token]))),
    wants: d.salvage !== undefined ||
      (d.abilities ?? []).some((ability) => (ability.condition ?? ability.static?.condition) === 'fullSteam'),
  };
}

/**
 * The pick terms for Full Steam and Salvage: a card that wants artifacts is
 * weighted by the artifacts already drafted, and an artifact by the cards that
 * want them. 0 until a pool holds one of those cards.
 */
export function machinePickScore(db: CardDb, d: CardDef, picks: readonly string[], profile: PickerProfile): number {
  const roles = machineRoles(db, d);
  if (!roles.machine && !roles.wants) return 0;
  let machines = 0;
  let wanting = 0;
  for (const id of picks) {
    const picked = machineRoles(db, def(db, id));
    if (picked.machine) machines++;
    if (picked.wants) wanting++;
  }
  const partners = (n: number): number => Math.min(MACHINE_PARTNER_CAP, n) * MACHINE_PARTNER_STEP;
  return ((roles.wants ? partners(machines) : 0) + (roles.machine ? partners(wanting) : 0)) * profile.mechanicWeight;
}

/** What a life of Downfall takes off a pick: about 5 of them pay for the +1/+1 they come with (2.3 lab). */
const DOWNFALL_LIFE = 0.4;
/** Each creature a Promote card could start from, already drafted, and how many of them count. Untuned. */
const PROMOTE_PARTNER_STEP = 0.25;
const PROMOTE_PARTNER_CAP = 10;

/**
 * The pick term for Promote (2.3): a Promote card is weighted by the drafted
 * creatures of the type it names, and such a creature by the Promote cards
 * waiting for it. 0 until a pool holds a Promote card.
 */
function promotePickScore(db: CardDb, d: CardDef, picks: readonly string[], profile: PickerProfile): number {
  let partners = 0;
  for (const id of picks) {
    const picked = def(db, id);
    if (d.promote && isType(picked, 'creature') && picked.subtypes.includes(d.promote.subtype)) partners++;
    if (picked.promote && isType(d, 'creature') && d.subtypes.includes(picked.promote.subtype)) partners++;
  }
  return Math.min(PROMOTE_PARTNER_CAP, partners) * PROMOTE_PARTNER_STEP * profile.mechanicWeight;
}

function committedColors(db: CardDb, picks: readonly string[]): Color[] {
  if (picks.length === 0) return [];
  const scores = new Map<Color, number>();
  for (const color of COLOR_ORDER) scores.set(color, 0);
  for (const id of picks) {
    const d = def(db, id);
    if (d.token || isType(d, 'land')) continue;
    for (const color of d.colors) scores.set(color, (scores.get(color) ?? 0) + 1 + TIER_RANK[d.rarity]);
  }
  return COLOR_ORDER.filter((color) => (scores.get(color) ?? 0) > 0)
    .sort(
      (a, b) =>
        (scores.get(b) ?? 0) - (scores.get(a) ?? 0) || COLOR_ORDER.indexOf(a) - COLOR_ORDER.indexOf(b),
    )
    .slice(0, 2);
}

function clampNoise(noise01: number): number {
  if (!Number.isFinite(noise01)) return 0;
  return Math.max(0, Math.min(1 - Number.EPSILON, noise01));
}
