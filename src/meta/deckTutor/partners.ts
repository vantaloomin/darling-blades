import { isPearl, pearlKindOf } from '../../engine/pearls';
import {
  activatedAbilitiesOf, flatOps, isType,
  type AbilityDef, type CardDb, type CardDef, type EffectOp, type StaticDef, type TargetSpec,
} from '../../engine/types';

/**
 * What a card needs from the rest of its deck, and what it gives the others.
 * A Dinokin payoff in a deck with one other Dinokin plays as a blank (measured
 * for the avatars' Darlings lists, `unsupportedCondition` in
 * scripts/darlingsDeckBuilder.ts), so the suggester marks a card down until
 * the list around it holds enough of what it asks for.
 */
type Tag = `tribe:${string}` | `attack:${number}` | `pearl:${string}` | 'pearl' | 'machine' | 'quest' | 'legend' | 'mandate' | 'mark' | 'hurtsOwn';

/** Each spell and ability of a card as its ops beside the targets they read. */
function effects(card: CardDef): { ops: readonly EffectOp[]; targets: readonly TargetSpec[] }[] {
  return [
    ...(card.abilities ?? []).map((a) => ({ ops: a.ops ?? [], targets: a.targets ?? [] })),
    ...activatedAbilitiesOf(card).map((a) => ({ ops: a.ops, targets: a.targets ?? [] })),
    ...(card.modal?.modes ?? []).map((m) => ({ ops: m.ops, targets: m.targets ?? [] })),
    ...(card.chapters ?? []).map((ops) => ({ ops, targets: [] })),
    ...(card.empower ? [{ ops: card.empower.ops, targets: card.empower.targets ?? [] }] : []),
    ...(card.retell?.ops ? [{ ops: card.retell.ops, targets: card.retell.targets ?? [] }] : []),
  ].map((effect) => ({ ops: flatOps(effect.ops), targets: effect.targets }));
}

/** An artifact that Full Steam counts: a Pearl never does. */
const isMachine = (card: CardDef): boolean => isType(card, 'artifact') && !isPearl(card);

function conditionTags(condition: AbilityDef['condition'] | StaticDef['condition']): Tag[] {
  if (condition === undefined) return [];
  if (typeof condition === 'object') {
    if (condition.kind === 'controlsOther') return [`tribe:${condition.subtype}`];
    if (condition.kind === 'controlsPearl') return [`pearl:${condition.pearl}`];
    return ['mark'];
  }
  switch (condition) {
    case 'questActive': return ['quest'];
    case 'swornActive': return ['legend'];
    case 'youHoldMandate': return ['mandate'];
    case 'controlMarked': return ['mark'];
    case 'hoard': return ['pearl'];
    case 'fullSteam': return ['machine'];
    default: return [];
  }
}

/** What `card` reads off its own side of the table. */
export function wants(card: CardDef): Tag[] {
  const tags = new Set<Tag>();
  for (const ability of card.abilities ?? []) {
    for (const tag of [...conditionTags(ability.condition), ...conditionTags(ability.static?.condition)]) tags.add(tag);
    if (ability.filter?.subtype) tags.add(`tribe:${ability.filter.subtype}`);
    const filter = ability.static?.scope === 'filter' ? ability.static.filter : undefined;
    if (filter?.subtype && filter.who !== 'opponent') tags.add(`tribe:${filter.subtype}`);
    if (filter?.marked && filter.who !== 'opponent') tags.add('mark');
    if (ability.when === 'provoked') tags.add('hurtsOwn');
  }
  // Salvage's Marks need another artifact creature to go to.
  if (card.salvage) tags.add('machine');
  // A Promote card costs full price until a creature of its type is out.
  if (card.promote) tags.add(`tribe:${card.promote.subtype}`);
  for (const { targets } of effects(card)) {
    for (const target of targets) {
      if (target.what === 'yourCreature' && target.minAttack !== undefined) tags.add(`attack:${target.minAttack}`);
    }
  }
  return [...tags];
}

/** Does `card` give a deck what `tag` asks for? */
export function supplies(db: CardDb, card: CardDef, tag: Tag): boolean {
  const does = (test: (op: EffectOp, targets: readonly TargetSpec[]) => boolean): boolean =>
    effects(card).some(({ ops, targets }) => ops.some((op) => test(op, targets)));
  const makes = (test: (token: CardDef) => boolean): boolean =>
    does((op) => op.op === 'createToken' && op.for === undefined && db[op.token] !== undefined && test(db[op.token]));
  const [kind, value] = tag.split(':');
  switch (kind) {
    case 'tribe': return card.subtypes.includes(value) || makes((token) => token.subtypes.includes(value));
    case 'attack': return isType(card, 'creature') && (card.attack ?? 0) >= Number(value);
    case 'pearl': return makes((token) => isPearl(token) && (value === undefined || pearlKindOf(token) === value));
    case 'machine': return isMachine(card) || makes(isMachine);
    case 'quest': return card.chapters !== undefined;
    case 'legend': return isType(card, 'creature') && (card.supertypes?.includes('legendary') ?? false);
    case 'mandate': return does((op) => op.op === 'claimMandate');
    case 'mark': return does((op) => op.op === 'markAll' || (op.op === 'addCounters' && op.n > 0));
    case 'hurtsOwn': return does((op, targets) =>
      (op.op === 'hunt' && op.prey !== undefined) ||
      (op.op === 'damage' && (op.to === 'eachYourCreature' || (op.to === 'target' && targets[op.targetIndex ?? 0]?.what === 'yourCreature'))));
    default: return false;
  }
}

/**
 * The share of a deck that must back a card's condition before the card counts
 * in full: 6 of a Standard deck's 40, the darlingsDeckBuilder floor.
 */
const PARTNER_SHARE = 0.15;

/** How well a list backs `card`, from 0 (nothing it asks for) to 1; 1 for a card that asks for nothing. */
export function partnerSupport(db: CardDb, card: CardDef, list: readonly CardDef[]): number {
  const tags = wants(card);
  if (tags.length === 0) return 1;
  const need = list.length * PARTNER_SHARE;
  return Math.min(...tags.map((tag) => {
    // Other copies back a card too (a second Dinokin is a Dinokin), but it never backs itself.
    const backers = list.filter((other) => supplies(db, other, tag)).length - (supplies(db, card, tag) && list.includes(card) ? 1 : 0);
    return Math.max(0, Math.min(1, backers / need));
  }));
}

const REWARDED = new WeakMap<CardDb, string[]>();

/** The creature types some card in the game rewards (Beastkin, Olympian), so a deck of them is worth building. */
export function rewardedTypes(db: CardDb): readonly string[] {
  let known = REWARDED.get(db);
  if (!known) {
    const tribes = Object.values(db).filter((card) => !card.token).flatMap(wants).filter((tag) => tag.startsWith('tribe:'));
    known = [...new Set(tribes.map((tag) => tag.slice('tribe:'.length)))].sort();
    REWARDED.set(db, known);
  }
  return known;
}

/** Does `card` put a creature of this type on the table: itself, or a token it makes? */
export function isOfType(db: CardDb, card: CardDef, creatureType: string): boolean {
  return supplies(db, card, `tribe:${creatureType}`);
}

/** Does `card` get better with creatures of this type around? */
export function rewardsType(card: CardDef, creatureType: string): boolean {
  return wants(card).includes(`tribe:${creatureType}`);
}

/** True when a card can take a creature off the other side of the table. */
export function removesCreatures(card: CardDef): boolean {
  const theirs = (spec: TargetSpec | undefined): boolean =>
    spec !== undefined && (spec.what === 'creature' || spec.what === 'opponentCreature' || spec.what === 'any');
  return effects(card).some(({ ops, targets }) => ops.some((op) => {
    switch (op.op) {
      case 'destroy':
      case 'sever': return theirs(targets['targetIndex' in op ? op.targetIndex ?? 0 : 0]);
      case 'damage': return op.to === 'eachCreature' || op.to === 'eachOpponentCreature' || (op.to === 'target' && theirs(targets[op.targetIndex ?? 0]));
      case 'massDestroy': return op.filter !== 'allEnchantments';
      case 'sacrifice': return true;
      case 'hunt': return op.prey !== 'yours';
      default: return false;
    }
  }));
}

/** True when a card draws, by an effect or by Skim. */
export function drawsCards(card: CardDef): boolean {
  return card.skim !== undefined || effects(card).some(({ ops }) => ops.some((op) => op.op === 'draw'));
}

/** True when a card brings a creature back from your graveyard, or comes back from it by itself. */
export function returnsCreatures(card: CardDef): boolean {
  if (isType(card, 'creature') && (card.preserve || card.nineLives || card.retell)) return true;
  return effects(card).some(({ ops }) => ops.some((op) => op.op === 'raise' || op.op === 'reclaim' || op.op === 'reclaimSelf'));
}

/** True when a card makes several bodies or makes a whole board bigger. */
export function goesWide(card: CardDef): boolean {
  return effects(card).some(({ ops }) => ops.some((op) =>
    (op.op === 'createToken' && op.for === undefined && op.count >= (isType(card, 'creature') ? 1 : 2)) ||
    (op.op === 'boost' && op.scope === 'allYours' && op.p > 0) || op.op === 'markAll')) ||
    (card.abilities ?? []).some(({ static: st }) => st?.scope === 'filter' && st.filter?.who !== 'opponent' && (st.p ?? 0) > 0);
}
