import type { CardVariant, FrameStyle, HoloFinish } from '../meta/variants';
import type {
  CardDef,
  CardType,
  Color,
  Keyword,
  ManaCost,
  ManaActivatedDef,
  ModalDef,
  PearlKind,
  Rarity,
  StaticDef,
  TargetSpec,
} from '../engine/types';
import { manaValue, validateModalDef } from '../engine/types';
import { MECHANIC_NAMES } from '../data/glossary';
import {
  CARD_FLOOR,
  MANA_STEP,
  PIP_PREMIUM,
  RARITY_BONUS,
  dutiesOf,
  scoreCard,
  type Score,
  type ScorableAbilityDef,
  type ScorableActivated,
  type ScorableCardDef,
  type ScorableCondition,
  type ScorableEffectOp,
  type ScorableTriggerWhen,
} from '../power/scoreCore';
import type { CustomArt } from './customArt';
import { RARITY_LABELS, SET_LABELS } from './vocab';

export const COLOR_ORDER = ['W', 'U', 'B', 'R', 'G'] as const satisfies readonly Color[];

/** Every set the game has. */
export type CardSet = NonNullable<CardDef['set']>;
export type FrameChoice = FrameStyle | 'default';
export type HoloChoice = HoloFinish | 'default';
export type TargetChoice = TargetSpec['what'] | 'none';
/** A spell's one target spec reaching two targets: up to two, or exactly two. */
export type TargetCount = 'upTo' | 'exactly';
/** Mana a source can produce. Derived from `CardDef` so this compiles against
 * both the older `Color[]` engine union and the newer one that adds 'C'. */
export type ManaAbilityColor = NonNullable<CardDef['manaAbility']>[number];
export type ObserverFilter = NonNullable<ScorableAbilityDef['filter']>;
export type BuilderConditionKind = 'none' | 'questActive' | 'swornActive' | 'youHoldMandate' | 'youDontHoldMandate' | 'youGainedLifeThisTurn' | 'controlMarked' | 'markedThreshold' | 'creatureDiedThisTurn' | 'controlsOther' | 'hoard' | 'controlsPearl' | 'fullSteam';
export type MarkedThresholdSubject = NonNullable<
  Extract<ScorableCondition, { kind: 'markedThreshold' }>['subject']
>;

export interface CostState {
  generic: number;
  pips: Record<Color, number>;
}

export interface BuilderAbility {
  when: ScorableTriggerWhen;
  condition: BuilderConditionKind;
  conditionN: number;
  conditionSubject: MarkedThresholdSubject | null;
  /** `controlsOther` only: the subtype another creature you control must have. */
  conditionSubtype?: string;
  /** `controlsPearl` only: the kind of Pearl you must control. */
  conditionPearl?: PearlKind;
  /** allyDies / allyAttacks observer filter (power-formula §4t). */
  filter?: ObserverFilter;
  /** Fires at most once on each player's turn. */
  oncePerTurn?: boolean;
  target: TargetChoice;
  /** Full bindings of a loaded card, including qualifiers and a Hunt's prey. */
  targets?: TargetSpec[];
  /** Spell abilities only: the target spec reaches two targets. Absent = one. */
  targetCount?: TargetCount;
  ops: ScorableEffectOp[];
  static: StaticDef;
}

/** What an activated ability spends besides mana: the tap, or marks (2.0). */
export type DutyPayment = 'tap' | 'marks';

export interface BuilderMechanics {
  empower: { enabled: boolean; cost: CostState; ops: ScorableEffectOp[]; targets?: TargetSpec[] };
  rite: { enabled: boolean; n: number };
  nineLives: { enabled: boolean };
  preserve: { enabled: boolean; cost: CostState };
  skim: { enabled: boolean; cost: CostState };
  retell: { enabled: boolean; cost: CostState; overrideOps: boolean; ops: ScorableEffectOp[]; targets?: TargetSpec[] };
  hauntlink: {
    enabled: boolean;
    cost: CostState;
    p: number;
    t: number;
    keywords: Keyword[];
  };
  awakening: { enabled: boolean; p: number; t: number; keywords: Keyword[] };
  chapters: { enabled: boolean; chapters: ScorableEffectOp[][] };
  manaAbility: { enabled: boolean; colors: ManaAbilityColor[] };
  entersTapped: { enabled: boolean };
  /**
   * Duty (1.8): an activated ability. `cost` is the mana part; `payWith` is
   * the rest: the tap, or (2.0) removing `marks` marks from the creature.
   */
  activated: {
    enabled: boolean;
    cost: CostState;
    payWith: DutyPayment;
    /** Marks removed when `payWith` is 'marks' (kept while it is the tap, so switching back finds it). */
    marks: number;
    target: TargetChoice;
    targets?: TargetSpec[];
    ops: ScorableEffectOp[];
    /** Further Duties of a loaded card, kept as printed (each shares the one tap). */
    extra?: ScorableActivated[];
  };
  /** Mana-only activations retain their cost and self boost, without a Duty tap. */
  manaActivated: { enabled: boolean; abilities: ManaActivatedDef[] };
  /** Whispers (1.8): fresh-graveyard alternative cost. */
  whispers: { enabled: boolean; cost: CostState };
  /**
   * Tithe (1.8): any-number sacrifice, one generic per two Defense. `marks`
   * (2.0): it arrives with a mark for each {1} the Tithe saved, at most this
   * many; 0 prints no marks clause.
   */
  tithe: { enabled: boolean; marks: number };
  /** Salvage (2.2): the Marks it arrives with and passes on. */
  salvage: { enabled: boolean; n: number };
  /** Rig (2.2): what attaching it costs, and what the creature wearing it gets. */
  rig: { enabled: boolean; cost: CostState; p: number; t: number; keywords: Keyword[] };
  /** Promote (2.3): what it costs on top of a creature, and the type that creature must have. */
  promote: { enabled: boolean; cost: CostState; subtype: string };
  /** Downfall (2.3): the life its controller loses when it dies. */
  downfall: { enabled: boolean; n: number };
}

export interface BuilderState {
  /** The catalog card whose art the card shows, and whose id CardView draws it by. */
  artDonorId: string;
  /** Which art the card shows: the donor's, or the player's own image. */
  artSource: 'game' | 'custom';
  /**
   * The player's own image and its framing (docs/forge.md, customArt.ts), or
   * null. Kept while the card shows game art, so switching back finds it; only
   * saved with the card while `artSource` is 'custom'.
   */
  customArt: CustomArt | null;
  name: string;
  cardType: CardType;
  /** Secondary printed types retained for faithful catalog round-trips. */
  additionalTypes: CardType[];
  subtypesText: string;
  rarity: Rarity;
  legendary: boolean;
  set: CardSet;
  cost: CostState;
  /** Null follows the printed mana pips; an array is an explicit identity. */
  colorOverride: Color[] | null;
  isX: boolean;
  attack: number;
  defense: number;
  keywords: Keyword[];
  abilities: BuilderAbility[];
  mechanics: BuilderMechanics;
  /**
   * A loaded modal spell's modes (2.0), kept as printed: the Forge has no
   * modes editor yet, so it carries them through unchanged, the way it keeps
   * a card's further Duties.
   */
  modal: ModalDef | null;
  /** Presentation only (2.0): a legendary card printed without the crown, kept as loaded. */
  crownless: boolean;
  appearance: {
    frame: FrameChoice;
    holo: HoloChoice;
    fullArt: boolean;
  };
}

export type VerdictBand = 'under' | 'accurate' | 'over';

/**
 * `illegal`: the game would refuse the card. `estimate`: a rate that has not
 * been measured in play yet. `note`: context for reading the score.
 */
export type WarningKind = 'illegal' | 'estimate' | 'note';

export interface ForgeWarning {
  /** Which rule raised it: a stable key for code and tests, never shown. */
  id: string;
  kind: WarningKind;
  text: string;
}

export interface Evaluation {
  card: ScorableCardDef;
  score: Score;
  band: VerdictBand;
  warnings: ForgeWarning[];
}

/** The art every fresh card starts with, and the fallback for an unknown donor. */
export const DEFAULT_ART_DONOR = 'gm-manor-thrall';

export function emptyCost(generic = 0): CostState {
  return { generic, pips: { W: 0, U: 0, B: 0, R: 0, G: 0 } };
}

export function createInitialAbility(): BuilderAbility {
  return {
    when: 'arrives',
    condition: 'none',
    conditionN: 3,
    conditionSubject: null,
    target: 'none',
    ops: [{ op: 'foresee', n: 1 }],
    static: { scope: 'self', p: 0, t: 0, grantKeywords: [] },
  };
}

export function createInitialBuilderState(): BuilderState {
  return {
    artDonorId: DEFAULT_ART_DONOR,
    artSource: 'game',
    customArt: null,
    name: 'Untitled Blade',
    cardType: 'creature',
    additionalTypes: [],
    subtypesText: 'Warrior',
    rarity: 'c',
    legendary: false,
    set: 'base',
    cost: { generic: 1, pips: { W: 0, U: 0, B: 0, R: 0, G: 1 } },
    colorOverride: null,
    isX: false,
    attack: 2,
    defense: 2,
    keywords: [],
    abilities: [],
    mechanics: {
      empower: { enabled: false, cost: emptyCost(1), ops: [{ op: 'draw', n: 1 }] },
      rite: { enabled: false, n: 1 },
      nineLives: { enabled: false },
      preserve: { enabled: false, cost: emptyCost(3) },
      skim: { enabled: false, cost: emptyCost(1) },
      retell: { enabled: false, cost: emptyCost(3), overrideOps: false, ops: [{ op: 'draw', n: 1 }] },
      hauntlink: { enabled: false, cost: emptyCost(1), p: 1, t: 0, keywords: [] },
      awakening: { enabled: false, p: 2, t: 2, keywords: [] },
      chapters: {
        enabled: false,
        chapters: [
          [{ op: 'foresee', n: 1 }],
          [{ op: 'gainLife', n: 2 }],
          [{ op: 'awaken', scope: 'allYours' }],
        ],
      },
      manaAbility: { enabled: false, colors: ['G'] },
      entersTapped: { enabled: false },
      activated: { enabled: false, cost: emptyCost(0), payWith: 'tap', marks: 1, target: 'none', ops: [{ op: 'foresee', n: 1 }] },
      manaActivated: { enabled: false, abilities: [] },
      whispers: { enabled: false, cost: emptyCost(1) },
      tithe: { enabled: false, marks: 0 },
      salvage: { enabled: false, n: 1 },
      rig: { enabled: false, cost: emptyCost(2), p: 2, t: 2, keywords: [] },
      promote: { enabled: false, cost: emptyCost(1), subtype: 'Human' },
      downfall: { enabled: false, n: 3 },
    },
    modal: null,
    crownless: false,
    appearance: { frame: 'default', holo: 'default', fullArt: false },
  };
}

export function cloneBuilderState(state: BuilderState): BuilderState {
  return structuredClone(state);
}

export function builderHasType(state: BuilderState, type: CardType): boolean {
  return state.cardType === type || state.additionalTypes.includes(type);
}

export function toManaCost(cost: CostState): ManaCost {
  return {
    generic: Math.max(0, Math.round(cost.generic)),
    pips: Object.fromEntries(
      COLOR_ORDER
        .map((color) => [color, Math.max(0, Math.round(cost.pips[color]))] as const)
        .filter(([, count]) => count > 0),
    ),
  };
}

export function colorsForCost(cost: CostState): Color[] {
  return COLOR_ORDER.filter((color) => cost.pips[color] > 0);
}

function fromManaCost(cost: ManaCost | undefined): CostState {
  return {
    generic: cost?.generic ?? 0,
    pips: Object.fromEntries(
      COLOR_ORDER.map((color) => [color, cost?.pips[color] ?? 0] as const),
    ) as Record<Color, number>,
  };
}

function splitSubtypes(text: string): string[] {
  return text
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
}

function conditionToDef(ability: BuilderAbility): ScorableCondition | undefined {
  if (ability.condition === 'none') return undefined;
  if (ability.condition === 'markedThreshold') {
    return {
      kind: 'markedThreshold',
      n: Math.max(1, Math.round(ability.conditionN)),
      ...(ability.conditionSubject ? { subject: ability.conditionSubject } : {}),
    };
  }
  if (ability.condition === 'controlsOther') return { kind: 'controlsOther', subtype: (ability.conditionSubtype ?? '').trim() };
  if (ability.condition === 'controlsPearl') return { kind: 'controlsPearl', pearl: ability.conditionPearl ?? 'Tide' };
  return ability.condition;
}

function abilityToDef(ability: BuilderAbility): ScorableAbilityDef {
  const condition = conditionToDef(ability);
  if (ability.when === 'static') {
    return {
      when: 'static',
      condition,
      static: {
        ...ability.static,
        condition: condition === 'questActive' || condition === 'swornActive' || condition === 'youHoldMandate' || condition === 'hoard' || condition === 'fullSteam' ||
          (typeof condition === 'object' && condition.kind === 'controlsPearl') ? condition : undefined,
        filter: ability.static.scope === 'filter' ? ability.static.filter : undefined,
        grantKeywords: ability.static.grantKeywords?.length ? ability.static.grantKeywords : undefined,
      },
    };
  }
  const filter = cleanFilter(ability.filter);
  const targets = builderTargets(ability.target, ability.targets);
  if (targets?.[0]) {
    delete targets[0].upTo;
    delete targets[0].exactly;
    Object.assign(targets[0], twoTargets(ability));
  }
  return {
    when: ability.when,
    condition,
    targets,
    ops: ability.ops,
    ...(filter ? { filter } : {}),
    ...(ability.oncePerTurn ? { oncePerTurn: true as const } : {}),
  };
}

/** The first target selector edits its kind; all other binding details survive. */
function builderTargets(target: TargetChoice, specs?: TargetSpec[]): TargetSpec[] | undefined {
  if (target === 'none') return undefined;
  const [first, ...rest] = structuredClone(specs ?? []);
  return [{ ...first, what: target }, ...rest];
}

/** The two-target part of a spell's target spec. The game fans only a spell's
 * targets this way (a trigger always picks one), so any other trigger drops it. */
function twoTargets(ability: BuilderAbility): Pick<TargetSpec, 'upTo' | 'exactly'> {
  if (ability.when !== 'spell' || !ability.targetCount) return {};
  return ability.targetCount === 'upTo' ? { upTo: 2 } : { exactly: 2 };
}

/** Drops unset keys so an untouched filter exports as no filter at all. */
function cleanFilter(filter: ObserverFilter | undefined): ObserverFilter | undefined {
  if (!filter) return undefined;
  const subtype = filter.subtype?.trim();
  const out: ObserverFilter = {
    ...(filter.other ? { other: true as const } : {}),
    ...(subtype ? { subtype } : {}),
    ...(filter.sacrifice ? { sacrifice: true as const } : {}),
  };
  return Object.keys(out).length ? out : undefined;
}

function conditionFromDef(
  condition: ScorableCondition | StaticDef['condition'] | undefined,
): Pick<BuilderAbility, 'condition' | 'conditionN' | 'conditionSubject' | 'conditionSubtype' | 'conditionPearl'> {
  if (typeof condition === 'object' && condition.kind === 'controlsOther') {
    return { condition: 'controlsOther', conditionN: 3, conditionSubject: null, conditionSubtype: condition.subtype };
  }
  if (typeof condition === 'object' && condition.kind === 'controlsPearl') {
    return { condition: 'controlsPearl', conditionN: 3, conditionSubject: null, conditionPearl: condition.pearl };
  }
  if (typeof condition === 'object') {
    return {
      condition: 'markedThreshold',
      conditionN: condition.n,
      conditionSubject: condition.subject ?? null,
    };
  }
  return { condition: condition ?? 'none', conditionN: 3, conditionSubject: null };
}

function abilityFromDef(ability: ScorableAbilityDef): BuilderAbility {
  const condition = conditionFromDef(ability.condition ?? ability.static?.condition);
  return {
    when: ability.when,
    ...condition,
    target: ability.targets?.[0]?.what ?? 'none',
    ...(ability.targets ? { targets: structuredClone(ability.targets) } : {}),
    ...(ability.targets?.[0]?.upTo ? { targetCount: 'upTo' as const } : ability.targets?.[0]?.exactly ? { targetCount: 'exactly' as const } : {}),
    ops: structuredClone(ability.ops ?? []),
    ...(ability.filter ? { filter: structuredClone(ability.filter) } : {}),
    ...(ability.oncePerTurn ? { oncePerTurn: true } : {}),
    static: structuredClone(ability.static ?? {
      scope: 'self',
      p: 0,
      t: 0,
      grantKeywords: [],
    }),
  };
}

/** Reconstructs every scorer-relevant builder field from a catalog card. */
export function fromCardDef(card: ScorableCardDef): BuilderState {
  const state = createInitialBuilderState();
  const cardType = card.types[0] ?? 'creature';

  state.artDonorId = card.id;
  state.name = card.name;
  state.cardType = cardType;
  state.additionalTypes = card.types.slice(1);
  state.subtypesText = card.subtypes.join(', ');
  state.rarity = card.rarity;
  state.legendary = card.supertypes?.includes('legendary') ?? false;
  state.set = card.set ?? 'base';
  // No flavor, even from a game card that still prints some: owner ruling R13
  // (2026-09-25, docs/plan-1.9.md) removes flavor text from the whole game.
  state.cost = fromManaCost(card.cost);
  const costColors = colorsForCost(state.cost);
  state.colorOverride = card.colors.length === costColors.length
    && card.colors.every((color) => costColors.includes(color))
    ? null
    : [...card.colors];
  state.isX = card.x !== undefined;
  state.attack = card.attack ?? 0;
  state.defense = card.defense ?? 0;
  state.keywords = [...(card.keywords ?? [])];
  state.abilities = (card.abilities ?? []).map(abilityFromDef);

  state.mechanics.empower = card.empower
    ? { enabled: true, cost: fromManaCost(card.empower.cost), ops: structuredClone(card.empower.ops), targets: structuredClone(card.empower.targets) }
    : state.mechanics.empower;
  state.mechanics.rite = card.rite
    ? { enabled: true, n: card.rite.n }
    : state.mechanics.rite;
  state.mechanics.nineLives.enabled = card.nineLives === true;
  state.mechanics.preserve = card.preserve
    ? { enabled: true, cost: fromManaCost(card.preserve.cost) }
    : state.mechanics.preserve;
  state.mechanics.skim = card.skim
    ? { enabled: true, cost: fromManaCost(card.skim.cost) }
    : state.mechanics.skim;
  state.mechanics.retell = card.retell
    ? {
        enabled: true,
        cost: fromManaCost(card.retell.cost),
        overrideOps: card.retell.ops !== undefined,
        ops: structuredClone(card.retell.ops ?? []),
        targets: structuredClone(card.retell.targets),
      }
    : state.mechanics.retell;
  state.mechanics.hauntlink = card.hauntlink
    ? {
        enabled: true,
        cost: fromManaCost(card.hauntlink.cost),
        p: card.hauntlink.linked.p ?? 0,
        t: card.hauntlink.linked.t ?? 0,
        keywords: [...(card.hauntlink.linked.grantKeywords ?? [])],
      }
    : state.mechanics.hauntlink;
  state.mechanics.awakening = card.awakening
    ? {
        enabled: true,
        p: card.awakening.p ?? 0,
        t: card.awakening.t ?? 0,
        keywords: [...(card.awakening.keywords ?? [])],
      }
    : state.mechanics.awakening;
  state.mechanics.chapters = card.chapters
    ? { enabled: true, chapters: structuredClone(card.chapters) }
    : state.mechanics.chapters;
  state.mechanics.manaAbility = card.manaAbility
    ? { enabled: true, colors: [...card.manaAbility] }
    : state.mechanics.manaAbility;
  state.mechanics.entersTapped.enabled = card.entersTapped === true;
  // The builder edits ONE Duty. A card printing several loads its first for
  // editing and keeps the rest as printed, so the round trip is exact.
  const duty = dutiesOf(card)[0];
  state.mechanics.activated = duty
    ? {
        enabled: true,
        cost: fromManaCost(duty.cost.mana),
        payWith: 'removeMarks' in duty.cost ? 'marks' : 'tap',
        marks: 'removeMarks' in duty.cost ? duty.cost.removeMarks : 1,
        target: duty.targets?.[0]?.what ?? 'none',
        ...(duty.targets ? { targets: structuredClone(duty.targets) } : {}),
        ops: structuredClone(duty.ops),
        ...(dutiesOf(card).length > 1 ? { extra: structuredClone(dutiesOf(card).slice(1)) } : {}),
      }
    : state.mechanics.activated;
  state.mechanics.manaActivated = card.manaActivated
    ? { enabled: true, abilities: structuredClone(card.manaActivated) }
    : state.mechanics.manaActivated;
  state.mechanics.whispers = card.whispers
    ? { enabled: true, cost: fromManaCost(card.whispers.cost) }
    : state.mechanics.whispers;
  state.mechanics.tithe = { enabled: card.tithe !== undefined, marks: card.tithe?.marks ?? 0 };
  state.mechanics.salvage = card.salvage ? { enabled: true, n: card.salvage } : state.mechanics.salvage;
  state.mechanics.rig = card.rig
    ? {
        enabled: true,
        cost: fromManaCost(card.rig.cost),
        p: card.rig.linked.p ?? 0,
        t: card.rig.linked.t ?? 0,
        keywords: [...(card.rig.linked.grantKeywords ?? [])],
      }
    : state.mechanics.rig;
  state.mechanics.promote = card.promote
    ? { enabled: true, cost: fromManaCost(card.promote.cost), subtype: card.promote.subtype }
    : state.mechanics.promote;
  state.mechanics.downfall = card.downfall ? { enabled: true, n: card.downfall } : state.mechanics.downfall;
  state.modal = card.modal ? structuredClone(card.modal) : null;
  state.crownless = card.crownless === true;

  return state;
}

export function toCardDef(state: BuilderState): ScorableCardDef {
  const types = [state.cardType, ...state.additionalTypes];
  const isLand = builderHasType(state, 'land');
  const isCreature = builderHasType(state, 'creature');
  const mechanics = state.mechanics;
  const manaColors = mechanics.manaAbility.enabled ? mechanics.manaAbility.colors : [];
  // A land's colour identity is the coloured mana it makes; colourless 'C'
  // is not a Color. Route through string[] so the comparison type-checks on
  // trees whose manaAbility union does not include 'C'.
  const landColors = (manaColors as readonly string[]).filter(
    (candidate): candidate is Color => candidate !== 'C',
  );
  const colors = isLand ? landColors : (state.colorOverride ?? colorsForCost(state.cost));
  const card: ScorableCardDef = {
    id: state.artDonorId,
    name: state.name.trim() || 'Untitled Blade',
    types,
    subtypes: splitSubtypes(state.subtypesText),
    supertypes: state.legendary ? ['legendary'] : undefined,
    cost: isLand ? undefined : toManaCost(state.cost),
    colors,
    attack: isCreature ? state.attack : undefined,
    defense: isCreature ? state.defense : undefined,
    keywords: state.keywords.length ? [...state.keywords] : undefined,
    x: state.isX && !isLand ? { min: 0 } : undefined,
    abilities: state.abilities.length ? state.abilities.map(abilityToDef) : undefined,
    empower: mechanics.empower.enabled
      ? { cost: toManaCost(mechanics.empower.cost), ops: mechanics.empower.ops, targets: mechanics.empower.targets }
      : undefined,
    rite: mechanics.rite.enabled ? { n: mechanics.rite.n } : undefined,
    nineLives: mechanics.nineLives.enabled ? true : undefined,
    preserve: mechanics.preserve.enabled ? { cost: toManaCost(mechanics.preserve.cost) } : undefined,
    skim: mechanics.skim.enabled ? { cost: toManaCost(mechanics.skim.cost) } : undefined,
    retell: mechanics.retell.enabled
      ? {
          cost: toManaCost(mechanics.retell.cost),
          ops: mechanics.retell.overrideOps ? mechanics.retell.ops : undefined,
          targets: mechanics.retell.overrideOps ? mechanics.retell.targets : undefined,
        }
      : undefined,
    hauntlink: mechanics.hauntlink.enabled
      ? {
          cost: toManaCost(mechanics.hauntlink.cost),
          linked: {
            p: mechanics.hauntlink.p,
            t: mechanics.hauntlink.t,
            grantKeywords: mechanics.hauntlink.keywords.length
              ? mechanics.hauntlink.keywords
              : undefined,
          },
        }
      : undefined,
    awakening: mechanics.awakening.enabled
      ? {
          p: mechanics.awakening.p,
          t: mechanics.awakening.t,
          keywords: mechanics.awakening.keywords.length
            ? mechanics.awakening.keywords
            : undefined,
        }
      : undefined,
    chapters: mechanics.chapters.enabled ? mechanics.chapters.chapters : undefined,
    manaAbility: mechanics.manaAbility.enabled ? manaColors : undefined,
    entersTapped: mechanics.entersTapped.enabled || undefined,
    activated: mechanics.activated.enabled ? withExtraDuties({
      cost: dutyCost(state),
      ops: mechanics.activated.ops,
      ...(mechanics.activated.target !== 'none'
        ? { targets: builderTargets(mechanics.activated.target, mechanics.activated.targets) }
        : {}),
    }, mechanics.activated.extra) : undefined,
    manaActivated: mechanics.manaActivated.enabled ? structuredClone(mechanics.manaActivated.abilities) : undefined,
    whispers: mechanics.whispers.enabled ? { cost: toManaCost(mechanics.whispers.cost) } : undefined,
    tithe: mechanics.tithe.enabled
      ? { per: 2, ...(mechanics.tithe.marks > 0 ? { marks: mechanics.tithe.marks } : {}) }
      : undefined,
    salvage: mechanics.salvage.enabled ? mechanics.salvage.n : undefined,
    promote: mechanics.promote.enabled
      ? { cost: toManaCost(mechanics.promote.cost), subtype: mechanics.promote.subtype.trim() }
      : undefined,
    downfall: mechanics.downfall.enabled ? mechanics.downfall.n : undefined,
    rig: mechanics.rig.enabled
      ? {
          cost: toManaCost(mechanics.rig.cost),
          linked: {
            p: mechanics.rig.p,
            t: mechanics.rig.t,
            grantKeywords: mechanics.rig.keywords.length ? mechanics.rig.keywords : undefined,
          },
        }
      : undefined,
    modal: state.modal ? structuredClone(state.modal) : undefined,
    crownless: state.crownless || undefined,
    rarity: state.rarity,
    // Never `flavor` (R13): this def is what CardView draws, what Save Image
    // captures, and what export and share links carry.
    set: state.set,
  };
  return card;
}

export function bandForDelta(delta: number): VerdictBand {
  if (delta < -0.75) return 'under';
  if (delta <= 0.75) return 'accurate';
  return 'over';
}

export function printedManaValue(state: BuilderState): number {
  return builderHasType(state, 'land') ? 0 : manaValue(toManaCost(state.cost));
}

function withExtraDuties(first: ScorableActivated, extra: ScorableActivated[] | undefined): ScorableActivated | ScorableActivated[] {
  return extra?.length ? [first, ...extra] : first;
}

/** The edited Duty's cost: the tap or its marks, with the mana part only when there is some. */
function dutyCost(state: BuilderState): ScorableActivated['cost'] {
  const { payWith, marks, cost } = state.mechanics.activated;
  const mana = activatedManaValue(state) > 0 ? { mana: toManaCost(cost) } : {};
  return payWith === 'marks' ? { removeMarks: Math.max(1, Math.round(marks)), ...mana } : { tap: true, ...mana };
}

/**
 * What the builder calls the edited activated ability in its own copy: the
 * glossary's Duty for a tap ability, and plainly an ability for one paid with
 * marks, which never taps.
 */
export function dutyWord(state: BuilderState): string {
  return state.mechanics.activated.payWith === 'marks' ? 'mark-paid ability' : MECHANIC_NAMES.duty;
}

export function activatedManaValue(state: BuilderState): number {
  return manaValue(toManaCost(state.mechanics.activated.cost));
}

export function whispersManaValue(state: BuilderState): number {
  return manaValue(toManaCost(state.mechanics.whispers.cost));
}

/** The printed mana value at which the v3 budget would equal this power:
 * the "fair" cost of the effect, used by the Whispers cost guard. */
export function fairManaValueFor(state: BuilderState, power: number): number {
  const pips = COLOR_ORDER.reduce((sum, color) => sum + state.cost.pips[color], 0);
  return 1 + (power - CARD_FLOOR - PIP_PREMIUM * (pips - 1) - RARITY_BONUS[state.rarity]) / MANA_STEP;
}

export function empowerTotalManaValue(state: BuilderState): number {
  if (!state.mechanics.empower.enabled) return printedManaValue(state);
  return printedManaValue(state) + manaValue(toManaCost(state.mechanics.empower.cost));
}

/**
 * What the Forge wants the designer to know about the card: rule conflicts
 * the game would refuse (`illegal`), provisional rates (`estimate`), and
 * context for reading the score (`note`). Mechanic names come from the game's
 * own glossary, so a rename there flows through here.
 */
export function warningsFor(state: BuilderState, score: Score): ForgeWarning[] {
  const warnings: ForgeWarning[] = [];
  const add = (id: string, kind: WarningKind, text: string): void => { warnings.push({ id, kind, text }); };
  const m = state.mechanics;
  const {
    duty, whispers, tithe, retell, rite, hauntlink, empower, skim, preserve,
  } = MECHANIC_NAMES;

  if (score.isX) add('x-nominal', 'note', 'X is scored as if X were 3. Judge the rate per mana rather than the total.');
  if (score.parts.some((part) => part.label.startsWith('modal'))) {
    add('modal-rate', 'estimate', 'A modal spell has no measured rate yet. The Forge counts its best mode in full and the others at part of their price.');
  }
  for (const unknown of score.unknowns) {
    add(`unknown:${unknown}`, 'note', `The Forge can't price "${plainVocabulary(unknown)}" yet, so it counts as 0.`);
  }
  if (m.empower.enabled) {
    const total = empowerTotalManaValue(state);
    // Above the Warchest's ten lands the Empower can never be paid; ten itself
    // is the acknowledged top of the curve (tests/data/empowerCeiling.test.ts).
    if (total > 9) {
      add(total > 10 ? 'empower-over-cap' : 'empower-at-cap', total > 10 ? 'illegal' : 'note',
        `Cost plus ${empower} comes to ${total}. Real cards stay at 9 or less, and 10 is the hard limit.`);
    }
  }
  if (!builderHasType(state, 'creature') && state.keywords.length > 0) {
    add('keywords-noncreature', 'note', 'Keywords only count on creatures. On this card they print but add nothing.');
  }
  if (builderHasType(state, 'land')) {
    add('land-no-budget', 'note', 'Lands have no mana cost, so there is no Budget to measure them against.');
  }
  if (m.skim.enabled || m.preserve.enabled) {
    const flat = [m.skim.enabled ? skim : '', m.preserve.enabled ? preserve : ''].filter(Boolean);
    add('skim-preserve-flat', 'note', flat.length === 2
      ? `${skim} and ${preserve} costs print on the card, but they count a flat amount whatever the cost.`
      : `The ${flat[0]} cost prints on the card, but it counts a flat amount whatever the cost.`);
  }
  if (m.activated.enabled) {
    // A mark-paid ability never taps, so the builder doesn't call it a Duty.
    const marksPaid = m.activated.payWith === 'marks';
    const word = dutyWord(state);
    const article = /^[aeiou]/i.test(word) ? 'an' : 'a';
    if (builderHasType(state, 'land')) {
      add('duty-on-land', 'illegal', marksPaid ? `Lands can't have ${article} ${word}.` : `Lands can't have a ${duty} (tapping a land is its mana ability).`);
    }
    if (marksPaid && !builderHasType(state, 'creature')) {
      add('duty-marks-noncreature', 'illegal', 'Only a creature can remove its own marks to pay for an ability.');
    }
    if (m.manaAbility.enabled) add('duty-with-mana-ability', 'illegal', `${capitalize(article)} ${word} can't share a card with a mana ability.`);
    if (m.hauntlink.enabled) add('duty-with-hauntlink', 'illegal', `${capitalize(article)} ${word} can't share a card with ${hauntlink}.`);
    if (state.isX) add('duty-with-x', 'illegal', `${capitalize(article)} ${word}'s effects can't use X.`);
    if (m.activated.ops.length === 0) add('duty-no-effects', 'illegal', `This ${word} has no effects. Add one, or the game won't allow the card.`);
    if (m.activated.target === 'none' && m.activated.ops.some((op) => opNeedsTarget(op))) {
      add('duty-needs-target', 'illegal', `One of the ${word}'s effects needs a target. Pick one.`);
    }
    if (m.activated.target === 'spell') add('duty-spell-target', 'illegal', `${capitalize(article)} ${word} can't target a spell.`);
    if (builderHasType(state, 'creature') && !marksPaid) {
      const part = score.parts.find((candidate) => candidate.label.startsWith('duty'));
      if (part && part.label.includes('NEEDS MATH')) add('duty-creature-band', 'estimate', `Strong ${pluralDuty(duty)} on creatures use a provisional rate.`);
      add('duty-creature-attack', 'note', `A ${duty} on a creature is priced against the attack it gives up. Bigger attackers lose more by tapping, and the Forge doesn't count that yet.`);
    }
    if (marksPaid) add('duty-mark-cost', 'estimate', `An ability paid by removing marks shares one lab reading (Nüwa's stones, +0.58 in all), so its rate is provisional.`);
    if (activatedManaValue(state) > 0 && !marksPaid) add('duty-mana-discount', 'estimate', `The discount for mana spent on a ${duty} uses a provisional rate.`);
  }
  const { salvage, rig } = MECHANIC_NAMES;
  const machine = builderHasType(state, 'artifact') && builderHasType(state, 'creature');
  if (m.salvage.enabled) {
    if (!machine) add('salvage-carrier', 'illegal', `${salvage} goes on artifact creatures only.`);
    if (m.nineLives.enabled) add('salvage-with-nine-lives', 'illegal', `${salvage} can't share a card with ${MECHANIC_NAMES.nineLives}.`);
    if (m.rig.enabled) add('salvage-with-rig', 'illegal', `${salvage} can't share a card with ${rig}.`);
  }
  if (m.rig.enabled) {
    if (!machine) add('rig-carrier', 'illegal', `${rig} goes on artifact creatures only.`);
    if (manaValue(toManaCost(m.rig.cost)) < 1) add('rig-free', 'illegal', `${rig} needs a mana cost.`);
    if (!m.rig.p && !m.rig.t && m.rig.keywords.length === 0) add('rig-no-bonus', 'illegal', `${rig} needs a bonus for the creature wearing it.`);
    if (m.rig.p < 0 || m.rig.t < 0) add('rig-smaller', 'illegal', `${rig} can't make the creature wearing it smaller.`);
    if (state.abilities.length > 0 || m.empower.enabled || m.nineLives.enabled || m.preserve.enabled || m.hauntlink.enabled ||
      m.awakening.enabled || m.chapters.enabled || m.manaAbility.enabled || m.activated.enabled || m.manaActivated.enabled) {
      add('rig-with-abilities', 'illegal', `A card with ${rig} can't have other abilities, because they would stop while it is worn.`);
    }
  }
  const { promote, downfall } = MECHANIC_NAMES;
  if (m.promote.enabled) {
    if (!builderHasType(state, 'creature')) add('promote-carrier', 'illegal', `${promote} goes on creatures only.`);
    if (!m.promote.subtype.trim()) add('promote-no-type', 'illegal', `${promote} needs a creature type.`);
    if (state.isX || m.empower.enabled || m.retell.enabled || m.whispers.enabled || m.tithe.enabled || m.rite.enabled || m.hauntlink.enabled) {
      add('promote-with-cost', 'illegal', `${promote} can't share a card with X, ${empower}, ${tithe}, ${rite}, ${retell}, ${whispers} or ${hauntlink}.`);
    }
    if (manaValue(toManaCost(m.promote.cost)) >= printedManaValue(state)) {
      add('promote-not-lower', 'note', `The ${promote} cost isn't lower than the printed cost, so it adds nothing to the score.`);
    }
    add('promote-rate', 'estimate', `${promote} counts 0.15 for each mana it saves. That rate is a first estimate.`);
  }
  if (m.downfall.enabled) {
    if (!builderHasType(state, 'creature')) add('downfall-carrier', 'illegal', `${downfall} goes on creatures only.`);
    add('downfall-rate', 'estimate', `${downfall} counts -0.20 for each life, so 5 life pays for about +1/+1. That rate is a first estimate.`);
  }
  if (m.whispers.enabled) {
    if (m.retell.enabled) add('whispers-with-retell', 'illegal', `${whispers} can't share a card with ${retell}.`);
    if (m.rite.enabled) add('whispers-with-rite', 'illegal', `${whispers} can't share a card with ${rite}.`);
    if (m.hauntlink.enabled) add('whispers-with-hauntlink', 'illegal', `${whispers} can't share a card with ${hauntlink}.`);
    if (state.isX) add('whispers-with-x', 'illegal', `${whispers} can't be used with an X cost.`);
    if (m.empower.enabled) add('whispers-empower', 'note', `${empower} never applies when you cast with ${whispers}, so it's priced as printed.`);
    const wmv = whispersManaValue(state);
    if (wmv >= printedManaValue(state)) add('whispers-not-lower', 'note', `The ${whispers} cost isn't lower than the printed cost, so it adds nothing.`);
    const fair = fairManaValueFor(state, score.power - (score.parts.find((candidate) => candidate.label.startsWith('whispers'))?.v ?? 0));
    if (wmv < fair - 2) {
      add('whispers-far-below-fair', 'note', `${whispers} cost ${wmv} is more than 2 below the fair cost of the effect (about ${fair.toFixed(1)}). Real cards keep it 1 below, never more than 2.`);
    } else if (wmv < fair - 1) {
      add('whispers-below-fair', 'note', `${whispers} cost ${wmv} is more than 1 below the fair cost of the effect (about ${fair.toFixed(1)}). Most real cards sit exactly 1 below.`);
    }
    if (!builderHasType(state, 'charm')) {
      add('whispers-no-value', 'note', `${whispers} on a creature or a sorcery-speed card adds nothing at its printed cost. It's a deckbuilding upside the formula doesn't count.`);
    } else {
      add('whispers-fire-rate', 'estimate', `How often ${whispers} gets cast is still a provisional rate.`);
    }
    if (m.skim.enabled) add('whispers-with-skim', 'estimate', `${skim} and ${whispers} on the same card has no measured rate yet.`);
  }
  if (m.tithe.enabled) {
    if (!builderHasType(state, 'creature')) add('tithe-noncreature', 'illegal', `${tithe} goes on creatures only.`);
    else if (!splitSubtypes(state.subtypesText).includes('Horror') && state.set === 'drowned-deep') {
      add('tithe-drowned-deep-horror', 'note', `In the ${SET_LABELS['drowned-deep']} set, only Horrors have ${tithe}.`);
    }
    if (state.isX) add('tithe-with-x', 'illegal', `${tithe} can't be used with an X cost.`);
    if (m.retell.enabled) add('tithe-with-retell', 'illegal', `${tithe} can't share a card with ${retell}.`);
    if (m.hauntlink.enabled) add('tithe-with-hauntlink', 'illegal', `${tithe} can't share a card with ${hauntlink}.`);
    if (m.whispers.enabled) add('tithe-with-whispers', 'illegal', `${tithe} can't share a card with ${whispers}.`);
    if (m.rite.enabled) add('tithe-with-rite', 'illegal', `${tithe} can't share a card with ${rite} (one sacrifice mechanic per card).`);
    if (state.abilities.some((ability) => ability.ops.some((op) => op.op === 'addCounters'))) {
      add('tithe-mark-gain', 'note', `${tithe} with a mark gain would need an extra rate the Forge doesn't apply yet.`);
    }
    if (m.tithe.marks > 0) add('tithe-marks', 'estimate', `The marks ${tithe} gives for the mana it saved measured at zero in one lab reading (Nüwa's), so they count as 0.`);
    add('tithe-flat', 'estimate', `${tithe} counts a flat +0.50. The value of the discount itself isn't measured yet.`);
  }
  if (state.modal && validateModalDef(toCardDef(state) as unknown as CardDef).length > 0) {
    add('modal-illegal', 'illegal', `The game won't allow these modes on this card. A modal spell is a Ritual or Charm with no spell abilities of its own, and no X, ${empower}, ${retell}, ${whispers}, ${tithe}, ${rite} or ${hauntlink}.`);
  }
  return warnings;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "Duty" to "Duties"; any other name gets a plain "s". */
function pluralDuty(name: string): string {
  return name.endsWith('y') ? `${name.slice(0, -1)}ies` : `${name}s`;
}

/** Scorer vocabulary ids (`op:frob`, `when:someTrigger`) as plain words. */
function plainVocabulary(unknown: string): string {
  return unknown
    .replace(/^[a-zA-Z.]+:/, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .trim();
}

function opNeedsTarget(op: ScorableEffectOp): boolean {
  switch (op.op) {
    case 'damage': return op.to === 'target';
    case 'destroy': case 'sever': case 'recall': case 'tap': case 'removeMarks': case 'moveMark': case 'hunt': case 'ifTargetMarked': case 'ifTargetSurvives': return true;
    case 'boost': return op.scope === 'target';
    case 'addCounters': return op.to === 'target';
    case 'raise': return (op.to ?? 'target') === 'target';
    default: return false;
  }
}

export function evaluateBuilder(state: BuilderState): Evaluation {
  const card = toCardDef(state);
  const score = scoreCard(card);
  return { card, score, band: bandForDelta(score.delta), warnings: warningsFor(state, score) };
}

export function appearanceVariant(state: BuilderState): CardVariant | undefined {
  const frame = state.appearance.frame === 'default' ? 'white' : state.appearance.frame;
  const holo = state.appearance.holo === 'default' ? 'none' : state.appearance.holo;
  if (frame === 'white' && holo === 'none' && !state.appearance.fullArt) return undefined;
  return { frame, holo, fullArt: state.appearance.fullArt };
}

export function manaCostLabel(cost: CostState): string {
  const pieces: string[] = [];
  if (cost.generic > 0) pieces.push(`{${cost.generic}}`);
  for (const color of COLOR_ORDER) {
    for (let index = 0; index < cost.pips[color]; index += 1) pieces.push(`{${color}}`);
  }
  return pieces.join('') || '{0}';
}

/** The Budget as its four terms, in the order the scorer adds them. */
export interface BudgetPart {
  text: string;
  v: number;
}

/**
 * The Budget as breakdown rows, one per term of the formula (floor, mana and
 * coloured pips past the first, rarity), so the score panel can show it the
 * same way as Power.
 */
export function budgetParts(state: BuilderState): BudgetPart[] {
  const mv = printedManaValue(state);
  const pips = COLOR_ORDER.reduce((sum, color) => sum + state.cost.pips[color], 0);
  return [
    { text: 'Base for any card', v: CARD_FLOOR },
    { text: `Costs ${mv} mana`, v: MANA_STEP * (mv - 1) },
    { text: `${pips} colored ${pips === 1 ? 'pip' : 'pips'}`, v: PIP_PREMIUM * (pips - 1) },
    { text: `${RARITY_LABELS[state.rarity]} rarity`, v: RARITY_BONUS[state.rarity] },
  ];
}

/**
 * The builder cannot represent a few catalog fields exactly, so a loaded card
 * can score a little differently in the Forge than in the game. When it does,
 * say so, with one line per metric that moved. `builderCard` is the loaded
 * card as the builder converts it back.
 */
export function fidelityNotes(source: ScorableCardDef, builderCard: ScorableCardDef): ForgeWarning[] {
  const game = scoreCard(source);
  const here = scoreCard(builderCard);
  const moved = ([
    ['Power', game.power, here.power, false],
    ['Budget', game.budget, here.budget, false],
    ['Difference', game.delta, here.delta, true],
  ] as const).filter(([, before, after]) => before !== after);
  if (moved.length === 0) return [];
  const shown = (value: number, signedValue: boolean): string => (
    signedValue ? `${value >= 0 ? '+' : ''}${value.toFixed(2)}` : value.toFixed(2)
  );
  return [
    { id: 'fidelity', kind: 'note', text: `The Forge can't edit everything on ${source.name}, so it scores a little differently here.` },
    ...moved.map(([metric, before, after, signedValue]): ForgeWarning => ({
      id: `fidelity:${metric}`,
      kind: 'note',
      text: `${metric}: ${shown(before, signedValue)} in the game, ${shown(after, signedValue)} here.`,
    })),
  ];
}
