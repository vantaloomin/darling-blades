import { FEATURES } from '../config/features';
import { DROPS, ECONOMY, RULES } from '../config/rules';
import type { StoryNodeKind } from './story/types';
import type {
  AbilityDef,
  CardDef,
  CardType,
  Color,
  EffectOp,
  Keyword,
  Rarity,
  TargetSpec,
  TriggerWhen,
} from '../engine/types';
import { isPearl } from '../engine/pearls';
import { activatedAbilitiesOf, isTargetBranchOp, markCostOf } from '../engine/types';
import { isPlunder, pearlMadeBy } from './cards/pearls';

/**
 * The rules vocabulary, as pure data. This lives in `src/data` — not in the
 * Phaser layer — because three consumers need it and only one of them renders:
 * the Glossary scene, the card-face rules text (`src/ui/rulesText.ts`), and
 * Collection / Deck Builder search (`src/meta/collectionFilter.ts`, which the
 * layer-purity lint forbids from importing anything under `src/ui`).
 *
 * Adding a term is an edit to exactly one table in this file. Every table is
 * keyed by a closed union, so a new keyword or mechanic fails the typecheck
 * until its name, its reminder, and its glossary section all exist.
 */

export const KEYWORD_NAMES: Record<Keyword, string> = {
  skyborne: 'Skyborne',
  wardingGaze: 'Warding Gaze',
  firstBlade: 'First Blade',
  twinBlades: 'Twin Blades',
  warcry: 'Warcry',
  overrun: 'Overrun',
  sentinel: 'Sentinel',
  bulwark: 'Bulwark',
  deathblade: 'Deathblade',
  bloodoath: 'Blood Oath',
  untouchable: 'Untouchable',
  dreaded: 'Dreaded',
  rage: 'Rage',
};

/** One-line, player-facing reminder for each evergreen keyword. */
export const KEYWORD_REMINDER: Record<Keyword, string> = {
  skyborne: 'can only be blocked by creatures with Skyborne or Warding Gaze',
  wardingGaze: 'can block creatures with Skyborne',
  firstBlade: 'deals combat damage before creatures without First Blade',
  twinBlades: 'deals combat damage both before and alongside other creatures',
  warcry: 'can attack and tap the turn it arrives',
  overrun: 'excess combat damage past its blockers is dealt to the player',
  sentinel: 'attacking does not cause it to tap',
  bulwark: 'cannot attack',
  deathblade: 'any amount of damage it deals to a creature is lethal',
  bloodoath: 'damage it deals also gains you that much life',
  untouchable: 'cannot be targeted by spells or abilities your opponents control',
  dreaded: 'cannot be blocked except by two or more creatures',
  rage: 'attacks every turn if it is able to',
};

/** Named mechanics that are not creature keywords. */
export type MechanicId =
  | 'sever'
  | 'foresee'
  | 'mark'
  | 'propagate'
  | 'hunt'
  | 'provoked'
  | 'quest'
  | 'championAwakening'
  | 'empower'
  | 'skim'
  | 'retell'
  | 'whispers'
  | 'hauntlink'
  | 'rite'
  | 'tithe'
  | 'nineLives'
  | 'preserve'
  | 'duty'
  | 'mandate'
  | 'sworn'
  | 'pearl'
  | 'plunder'
  | 'hoard'
  | 'fullSteam'
  | 'salvage'
  | 'rig'
  | 'promote'
  | 'downfall';

export const MECHANIC_NAMES: Record<MechanicId, string> = {
  sever: 'Sever',
  foresee: 'Foresee',
  mark: 'Mark',
  propagate: 'Propagate',
  hunt: 'Hunt',
  provoked: 'Provoked',
  quest: 'Quest',
  championAwakening: 'Champion Awakening',
  empower: 'Empower',
  skim: 'Skim',
  retell: 'Retell',
  whispers: 'Whispers',
  hauntlink: 'Hauntlink',
  rite: 'Rite',
  tithe: 'Tithe',
  nineLives: 'Nine Lives',
  preserve: 'Preserve',
  duty: 'Duty',
  mandate: 'The Mandate',
  sworn: 'Sworn',
  pearl: 'Pearls',
  plunder: 'Plunder',
  hoard: 'Hoard',
  fullSteam: 'Full Steam',
  salvage: 'Salvage',
  rig: 'Rig',
  promote: 'Promote',
  downfall: 'Downfall',
};

/**
 * One-line, player-facing definitions for non-keyword mechanics. House style,
 * shared with KEYWORD_REMINDER: a lowercase fragment, clauses joined by
 * semicolons, no closing period (the Keyword Guide and the glossary print them
 * after the term's name, each on its own line).
 *
 * The one exception is Hunt, which the owner ruled as full sentences
 * (2026-09-28): its prey rule and its cast rule do not fit one fragment.
 * FULL_SENTENCE_DEFINITIONS names it, and the glossary test holds it to the
 * sentence style instead.
 */
export const MECHANIC_DEFINITIONS: Record<MechanicId, string> = {
  sever: 'severed from the game; severed cards never return',
  foresee: 'look at the top cards of your deck; put any of them on the bottom',
  mark: 'a lasting +1/+1 increase to a creature\'s Attack and Defense',
  propagate: 'put another Mark on each Marked creature you control; it never starts a Mark',
  hunt: "Your creature and its prey each deal damage equal to their Attack to the other, at the same time. First Blade and Twin Blades don't apply to a Hunt. The prey is a creature an opponent controls, unless the card says otherwise. A creature with Bulwark cannot hunt. A creature that hunts when it arrives can't be cast unless it has prey.",
  provoked: 'when this creature is dealt damage and survives, it does the listed effect; this triggers only once each turn',
  quest: 'advances a chapter at each of your dawns; leaves after the last',
  championAwakening: 'a one-way upgrade granting the listed stats and keywords',
  empower: 'pay the extra cost as you cast this for the listed bonus effect',
  skim: 'pay the listed cost, discard this card, then draw a card',
  retell: 'cast this from your graveyard for the listed cost, then sever it',
  whispers: 'if this card is put into your graveyard from your hand or your deck, you may cast it from there for its Whispers cost until your opponent\'s next Dawn',
  hauntlink: 'pay Hauntlink at Charm speed to link this permanent to one of your creatures',
  rite: 'as an additional cost to cast this, sacrifice the listed number of creatures',
  tithe: 'you may sacrifice any number of creatures you control as you cast this; it costs one less for every two points of their combined Defense, rounded down; colored mana is still paid',
  nineLives: 'when this dies with no +1/+1 marks on it, it returns to the battlefield with a +1/+1 mark on it',
  preserve: 'pay the listed cost and Sever this card from your graveyard to create a token copy of it; only during Morning or Afternoon',
  duty: 'tap this permanent, and pay any listed cost, during your Morning or Afternoon to perform its Duty; a permanent cannot tap the turn it arrives unless it has Warcry',
  mandate: 'a seal no one holds until a card claims it; at your Dawn, if you hold it, draw a card; when your creatures deal combat damage to the player who holds it, you claim it',
  sworn: 'active while you control a legend creature; a Sworn ability works only while it is active',
  pearl: `artifact tokens with one use each; you control at most one of each kind, and a second one is sold for ${RULES.pearlSaleLife} life`,
  plunder: 'when this deals combat damage to a player, create the named Pearl',
  hoard: 'active while you control a Pearl of any kind; a Hoard ability works only while it is active',
  fullSteam: `active while you control ${RULES.fullSteamArtifacts} or more artifacts; Pearls don't count; a Full Steam ability works only while it is active`,
  salvage: 'arrives with this many Marks; when it dies, its Marks move to another artifact creature you control',
  rig: 'pay the listed cost during your Morning or Afternoon to attach this to another creature you control; that creature gets the listed bonus; if it leaves, this stays behind as a creature',
  promote: "cast this for the listed cost on top of a creature you control of the named type; everything on that creature stays, including damage; this can attack this turn if that creature could; when this leaves, each card underneath goes to its owner's graveyard",
  downfall: 'when this dies, you lose the listed amount of life',
};

/** Mechanic definitions the owner ruled as full sentences rather than the fragment house style. */
export const FULL_SENTENCE_DEFINITIONS: ReadonlySet<MechanicId> = new Set<MechanicId>(['hunt']);

/** Player-facing rarity tier names, shared by the glossary, the Profile, and pack inspect. */
export const RARITY_NAMES: Record<Rarity, string> = {
  c: 'Common',
  r: 'Rare',
  sr: 'Super Rare',
  ssr: 'Super Special Rare',
  ur: 'Ultra Rare',
};

/** A tier's share of booster slots, in percent, from the drop table. */
function tierSlotPercent(tier: Rarity): number {
  return DROPS.tier.find(([key]) => key === tier)?.[1] ?? 0;
}

/** One-line player-facing definitions for the card types. */
export const CARD_TYPE_DEFINITIONS: Record<CardType, string> = {
  creature: 'A permanent fighter that can attack and block.',
  charm: 'Cast whenever you can act, even on your opponent\'s turn.',
  ritual: 'Cast only during your own Morning or Afternoon.',
  enchantment: 'A lasting spell that changes a creature or the battlefield.',
  artifact: 'A lasting relic with abilities or ongoing effects.',
  land: 'Play one each turn to tap for mana.',
};

/** One-line player-facing definitions for the day-cycle phase names. */
export const PHASE_DEFINITIONS = {
  dawn: 'The start of your turn, when Dawn abilities happen.',
  morning: 'The first action phase, when you can play a land and cast spells.',
  combat: 'The part of your turn when creatures attack and block.',
  afternoon: 'The second action phase after Combat, when you can play a land and cast spells.',
  sunset: 'The close of your turn, when temporary effects expire and cleanup begins.',
} as const;

// ---------------------------------------------------------------------------
// Structural mechanic detection
// ---------------------------------------------------------------------------

function opImpliesSever(op: EffectOp): boolean {
  return (
    op.op === 'sever' ||
    op.op === 'severGrave' ||
    op.op === 'severTop' ||
    op.op === 'severSelf' ||
    op.op === 'destroyArtifactOrSeverEnchantment' ||
    // "a creature damaged this way that would die this turn is severed instead"
    (op.op === 'damage' && 'severOnDeath' in op && op.severOnDeath === true)
  );
}

function cardOps(d: CardDef): EffectOp[] {
  const flatten = (ops: readonly EffectOp[]): EffectOp[] => ops.flatMap((op) =>
    isTargetBranchOp(op)
      ? [op, ...flatten(op.then), ...flatten(op.else ?? [])]
      : [op],
  );
  return [
    ...(d.abilities ?? []).flatMap((ab) => flatten(ab.ops ?? [])),
    ...(d.chapters ?? []).flatMap((chapter) => flatten(chapter)),
    ...flatten(d.empower?.ops ?? []),
    ...flatten(d.retell?.ops ?? []),
    ...activatedAbilitiesOf(d).flatMap((ability) => flatten(ability.ops)),
    ...(d.modal?.modes ?? []).flatMap((mode) => flatten(mode.ops)),
  ];
}

/** Every target a card's face can name: abilities, Duties, Empower, Retell. */
function cardTargetSpecs(d: CardDef): TargetSpec[] {
  return [
    ...(d.abilities ?? []).flatMap((ab) => ab.targets ?? []),
    ...activatedAbilitiesOf(d).flatMap((ability) => ability.targets ?? []),
    ...(d.empower?.targets ?? []),
    ...(d.retell?.targets ?? []),
    ...(d.modal?.modes ?? []).flatMap((mode) => mode.targets ?? []),
  ];
}

/**
 * The mechanic a trigger's printed opener names ("When this gets a Mark",
 * "Whenever you Propagate"). Total over TriggerWhen on purpose: Starborne's
 * mark-event triggers shipped without teaching Mark because nothing forced the
 * question, so a new trigger now fails the typecheck until it is answered.
 */
const TRIGGER_MECHANIC: Record<TriggerWhen, 'mark' | 'propagate' | 'provoked' | 'mandate' | null> = {
  spell: null,
  provoked: 'provoked',
  arrives: null,
  dies: null,
  entersGraveyard: null,
  dawn: null,
  combatDamageToPlayer: null,
  attacks: null,
  allyCreatureArrives: null,
  gainsMark: 'mark',
  yourCreatureMarked: 'mark',
  yourPermanentMarked: 'mark',
  youAddMark: 'mark',
  otherCreatureMarked: 'mark',
  propagated: 'propagate',
  markedAllyAttacks: 'mark',
  allyDies: null,
  youGainLife: null,
  youCastCharm: null,
  youClaimMandate: 'mandate',
  allyAttacks: null,
  sunset: null,
  static: null,
};

/** An op whose printed wording puts, moves, removes, counts or tests for a Mark. */
function opNamesMark(op: EffectOp): boolean {
  switch (op.op) {
    case 'addCounters':
    case 'propagate':
    case 'moveMark':
    case 'removeMarks':
    case 'markAll':
    case 'loseLifePerTheirMarked':
    case 'ifTargetMarked':
      return true;
    case 'boost':
      return op.scope === 'yourMarked' || op.scope === 'theirMarked';
    case 'createToken':
      return (op.marks ?? 0) > 0;
    case 'raise':
      return op.to === 'top' && op.withMarks !== undefined;
    default:
      return false;
  }
}

/** An ability whose trigger, condition or static filter reads Marks. */
function abilityNamesMark(ab: AbilityDef): boolean {
  const condition = ab.condition;
  return (
    TRIGGER_MECHANIC[ab.when] === 'mark' ||
    condition === 'controlMarked' ||
    (typeof condition === 'object' && condition.kind === 'markedThreshold') ||
    ab.static?.filter?.marked === true
  );
}

/**
 * Which named mechanics a card actually uses, read from its structured fields
 * and effect ops rather than from generated prose. `src/ui/rulesText.ts` layers
 * the printed-text view on top of this; search and the glossary read it
 * directly, so a mechanic can never be present on a card yet unfindable.
 *
 * The order is fixed and deliberate: it is the order the card-inspect Keyword
 * Guide lists mechanics in, so it must stay stable even though the Mechanics
 * glossary tab orders its own rows separately (MECHANIC_ORDER below).
 */
export function cardMechanics(d: CardDef): MechanicId[] {
  const ops = cardOps(d);
  const present: MechanicId[] = [];
  if (ops.some((op) => op.op === 'foresee')) present.push('foresee');
  // Retell and Preserve both sever the card as part of their cost, so they
  // teach Sever even when no op on the face says so.
  if (ops.some(opImpliesSever) || d.retell !== undefined || d.preserve !== undefined) present.push('sever');
  // A card teaches Mark when its face puts, moves, removes or counts Marks, or
  // only reads them: a Marked target, a Marked-creature static, a Marked
  // condition, or a trigger on a creature getting one ("Other Marked creatures
  // you control get +1/+1" prints no Mark op but still names the word). A card
  // can likewise name Propagate as a trigger without performing it.
  // Nine Lives returns the creature WITH a +1/+1 mark, so it teaches Mark too.
  // Propagate is defined entirely in terms of marks, so it teaches Mark as well
  // as itself: a Propagate card that taught only Propagate would leave the
  // player looking up a word its own definition depends on.
  const abilities = d.abilities ?? [];
  const teachesPropagate =
    ops.some((op) => op.op === 'propagate') ||
    abilities.some((ab) => TRIGGER_MECHANIC[ab.when] === 'propagate');
  if (
    teachesPropagate ||
    d.nineLives ||
    d.salvage !== undefined ||
    ops.some(opNamesMark) ||
    activatedAbilitiesOf(d).some((ability) => markCostOf(ability) > 0) ||
    (d.tithe?.marks ?? 0) > 0 ||
    cardTargetSpecs(d).some((spec) => spec.marked === true) ||
    abilities.some(abilityNamesMark)
  ) {
    present.push('mark');
  }
  if (teachesPropagate) present.push('propagate');
  // Hunt is a verb keyword on any carrier (a spell, an arrival, an attack, a
  // Dawn, a Duty, an Empower rider), so it is read off the op, never off a
  // name: ten shipped names contain the letters and four the whole word.
  if (ops.some((op) => op.op === 'hunt')) present.push('hunt');
  // Provoked is a trigger opener ("Provoked: [effect].").
  if (abilities.some((ab) => TRIGGER_MECHANIC[ab.when] === 'provoked')) present.push('provoked');
  // A Quest payoff ("While a Quest is active") names the word as surely as a
  // Quest's own chapters do.
  if (d.chapters || abilities.some((ab) => (ab.condition ?? ab.static?.condition) === 'questActive')) {
    present.push('quest');
  }
  if (d.awakening || ops.some((op) => op.op === 'awaken')) present.push('championAwakening');
  if (d.empower) present.push('empower');
  if (d.skim) present.push('skim');
  if (d.retell) present.push('retell');
  if (d.whispers) present.push('whispers');
  if (d.hauntlink) present.push('hauntlink');
  if (d.rite) present.push('rite');
  if (d.tithe) present.push('tithe');
  if (d.nineLives) present.push('nineLives');
  if (d.preserve) present.push('preserve');
  // A Duty taps; an ability paid by removing marks never does, so it teaches
  // Mark (above) and not Duty.
  if (activatedAbilitiesOf(d).some((ability) => markCostOf(ability) === 0)) present.push('duty');
  // The Mandate is named by a claim, a "whenever you claim" opener, or a
  // hold/don't-hold condition; Sworn by its condition word.
  const conditions = abilities.map((ab) => ab.condition ?? ab.static?.condition);
  if (
    ops.some((op) => op.op === 'claimMandate') ||
    abilities.some((ab) => TRIGGER_MECHANIC[ab.when] === 'mandate') ||
    conditions.some((c) => c === 'youHoldMandate' || c === 'youDontHoldMandate')
  ) {
    present.push('mandate');
  }
  if (conditions.includes('swornActive')) present.push('sworn');
  // A Pearl is named by the token itself, an op that makes one, or a condition
  // that reads one kind; Plunder is the combat trigger that makes one.
  if (
    isPearl(d) || ops.some((op) => pearlMadeBy(op) !== undefined) ||
    conditions.some((c) => typeof c === 'object' && c.kind === 'controlsPearl')
  ) {
    present.push('pearl');
  }
  if (abilities.some(isPlunder)) present.push('plunder');
  if (conditions.includes('hoard')) {
    // Hoard reads Pearls, so a Hoard card teaches both words.
    if (!present.includes('pearl')) present.push('pearl');
    present.push('hoard');
  }
  if (conditions.includes('fullSteam')) present.push('fullSteam');
  if (d.salvage) present.push('salvage');
  if (d.rig) present.push('rig');
  if (d.promote) present.push('promote');
  if (d.downfall) present.push('downfall');
  return present;
}

/**
 * Every rules term a card teaches, in player-facing spelling: its printed
 * keywords, keywords it grants, and its named mechanics. This is the vocabulary
 * Collection and Deck Builder search match against, so "Nine Lives" and "Twin
 * Blades" find cards the same way "Skyborne" always did.
 */
export function cardTermNames(d: CardDef): string[] {
  const names = new Set<string>();
  for (const k of d.keywords ?? []) names.add(KEYWORD_NAMES[k]);
  for (const op of cardOps(d)) {
    if (op.op === 'boost') for (const k of op.keywords ?? []) names.add(KEYWORD_NAMES[k]);
    // A raise that grants a keyword prints it ("... to the battlefield. It has Dreaded").
    if (op.op === 'raise') for (const k of op.grantKeywords ?? []) names.add(KEYWORD_NAMES[k]);
  }
  for (const ab of d.abilities ?? []) {
    for (const k of ab.static?.grantKeywords ?? []) names.add(KEYWORD_NAMES[k]);
  }
  for (const k of d.awakening?.keywords ?? []) names.add(KEYWORD_NAMES[k]);
  for (const k of d.hauntlink?.linked.grantKeywords ?? []) names.add(KEYWORD_NAMES[k]);
  for (const m of cardMechanics(d)) names.add(MECHANIC_NAMES[m]);
  return [...names];
}

// ---------------------------------------------------------------------------
// Glossary sections
// ---------------------------------------------------------------------------

export type GlossarySectionId = 'basics' | 'combat' | 'mechanics' | 'phases' | 'types' | 'mana' | 'rarity' | 'storyMap';

/**
 * Everything the icon bake draws a mechanic chip for: the named mechanics plus
 * the two zone terms and the Overcharge rule, which have no card field behind
 * them but still need a glyph so the Mechanics tab has no ragged gutter (the
 * duel tile's Overcharge badge draws the same glyph).
 */
export type MechanicIconId = MechanicId | 'warchest' | 'darlings' | 'overcharge';

/** The Basics rows' glyphs, by their names in the shared UI icon set (`src/ui/uiIcons.ts`). */
export type BasicsIconId =
  | 'trophy' | 'hourglass' | 'flag' | 'deck' | 'turn' | 'sword' | 'shield' | 'swords' | 'target' | 'cards' | 'copy' | 'lock';

/** One shared day-cycle glyph for the phase glossary rows. */
export type PhaseIconId = 'dayCycle';

export type GlossaryIcon =
  | { kind: 'keyword'; key: Keyword }
  | { kind: 'mechanic'; key: MechanicIconId }
  | { kind: 'basics'; key: BasicsIconId }
  | { kind: 'phase'; key: PhaseIconId }
  | { kind: 'type'; key: CardType }
  | { kind: 'mana'; key: Color }
  | { kind: 'rarity'; key: Rarity }
  | { kind: 'storyStop'; key: StoryNodeKind }
  | { kind: 'none' };

export interface GlossaryTerm {
  name: string;
  description: string;
  /** Trailing badge for the compact reference rows (mana letter, rarity code). */
  shortLabel?: string;
  icon: GlossaryIcon;
}

export interface GlossarySection {
  id: GlossarySectionId;
  title: string;
  /** One line under the section title, when the section needs framing. */
  note?: string;
  /** Compact sections (mana, rarity) render as icon + name + badge rows. */
  compact?: boolean;
  terms: GlossaryTerm[];
}

const KEYWORD_ORDER = Object.keys(KEYWORD_NAMES) as Keyword[];

/**
 * Story Mode's map stops: each kind's name and what it offers, in one line.
 * The one source for the map's side panel, the map key and the Glossary's
 * Story Map tab (house copy rules in src/ui/storyPresentation.ts).
 */
export const STORY_STOP_NAMES: Readonly<Record<StoryNodeKind, string>> = {
  fight: 'Fight',
  elite: 'Elite',
  event: 'Event',
  shop: 'Shop',
  rest: 'Rest',
  boss: 'Boss',
};

export const STORY_STOP_SUMMARY: Readonly<Record<StoryNodeKind, string>> = {
  fight: 'Win for run gold and a card reward.',
  elite: 'A harder duel. Win for more run gold and a card reward.',
  event: 'A stop on the road, and a choice to make.',
  shop: 'Buy cards for this run with run gold.',
  rest: 'Rest, and remove a card from your run deck if you like.',
  boss: 'The last duel. Win it to clear the act.',
};

/** The map key's and the Glossary's reading order. */
export const STORY_STOP_ORDER: readonly StoryNodeKind[] = ['fight', 'elite', 'event', 'shop', 'rest', 'boss'];

/**
 * Zone and format vocabulary that has no card field behind it. These are looked
 * up by name from the Deck Builder's "Read more" links, so their names are
 * load-bearing (`scene.start('Glossary', { focus: 'Darlings' })`).
 */
const ZONE_TERMS: GlossaryTerm[] = [
  {
    name: 'Warchest',
    description:
      'Warchest Reserves hold lands not yet in play. Active Warchest holds your deployed lands. Your Darling waits in her own zone, and each return adds 2 to her next call.',
    icon: { kind: 'mechanic', key: 'warchest' },
  },
  {
    name: 'Darlings',
    description: 'Your Darling waits in her own zone; each time she falls, her next call costs 2 more.',
    icon: { kind: 'mechanic', key: 'darlings' },
  },
];

/**
 * Game rules every card lives under, with no card field behind them. Overcharge
 * (1.9 A1.7) is where the creature cap is taught: a refused token powers up its
 * namesake. The numbers are read from `RULES`, so a retune updates the copy.
 */
const RULE_TERMS: GlossaryTerm[] = [
  {
    name: 'Overcharge',
    description:
      `If a token would be created while you control ${RULES.maxCreatures} creatures, it isn't. ` +
      `Instead, a token you control with the same name gets an Overcharge: +1/+1, up to ${RULES.overchargeLimit} on one creature. ` +
      "With no such token, nothing happens. Overcharge isn't a Mark.",
    icon: { kind: 'mechanic', key: 'overcharge' },
  },
];

const basics = (name: string, key: BasicsIconId, description: string): GlossaryTerm =>
  ({ name, description, icon: { kind: 'basics', key } });

/**
 * The rules every duel runs on and no card spells out, roughly in the order a
 * new player meets them. Every number is read from `RULES`.
 */
const BASICS_TERMS: GlossaryTerm[] = [
  basics('Winning', 'trophy',
    `Each player starts at ${RULES.startingLife} life. You lose at 0 life, or if you must draw from an empty deck.`),
  basics('Turns', 'hourglass',
    "End turn skips everything left in your turn, including Combat. The turn number counts both players' turns."),
  basics('Going first', 'flag',
    'A coin flip decides who chooses. The player who goes first draws no card on their first turn.'),
  basics('Mulligan', 'deck',
    `Swap your opening hand for a new one, up to ${RULES.maxMulligans} times. The first is free. Each one after it costs 1 card.`),
  {
    name: 'Mana',
    description: 'Each land gives 1 mana a turn. A color symbol in a cost needs mana of that color; a number takes any color.',
    icon: { kind: 'type', key: 'land' },
  },
  basics('Tapping', 'turn',
    'A tapped card is used up until your next turn starts. Lands tap for mana, and creatures tap to attack.'),
  basics('Attacking', 'sword',
    "A creature cannot attack on the turn it arrives. Attackers tap, so they cannot block on your opponent's next turn. Some traits change this."),
  basics('Blocking', 'shield',
    `Each of your untapped creatures can block one attacker, and up to ${RULES.maxBlockersPerAttacker} can block the same one. Unblocked attackers damage you.`),
  basics('Attack and Defense', 'swords',
    'The two numbers on a creature, such as 3/2. Attack is the damage it deals. Damage equal to its Defense in one turn destroys it.'),
  basics('Targets', 'target',
    "You choose a spell's target as you cast it. If the target is gone before the spell takes effect, nothing happens."),
  basics('The stack', 'cards',
    'Spells wait on the stack before they take effect, so a player can answer with a Charm. The newest takes effect first.'),
  basics('Tokens', 'copy',
    'Creatures made by other cards. They play like any creature, but are gone for good once they leave the battlefield.'),
  basics('Limits', 'lock',
    `You can control up to ${RULES.maxCreatures} creatures, and ${RULES.maxNoncreaturePermanents} artifacts and enchantments not attached to a creature. ` +
    `You discard down to ${RULES.maxHandSize} cards at the end of your turn.`),
];

/** Reading order for the Mechanics tab: shared vocabulary first, then riders. */
const MECHANIC_ORDER: MechanicId[] = [
  'sever',
  'foresee',
  'mark',
  'propagate',
  'hunt',
  'provoked',
  'quest',
  'championAwakening',
  'empower',
  'skim',
  'retell',
  'whispers',
  'hauntlink',
  'rite',
  'tithe',
  'nineLives',
  'preserve',
  'duty',
  'mandate',
  'sworn',
  'pearl',
  'plunder',
  'hoard',
  'fullSteam',
  'salvage',
  'rig',
  'promote',
  'downfall',
];

/** Taught by Pearls and Plunder alone, so hidden until the set is live. */
const PEARL_TERMS: ReadonlySet<string> = new Set([MECHANIC_NAMES.pearl, MECHANIC_NAMES.plunder, MECHANIC_NAMES.hoard]);
/** Taught by The Brass Court alone, so hidden until the set is live. */
const BRASS_COURT_TERMS: ReadonlySet<string> = new Set([MECHANIC_NAMES.fullSteam, MECHANIC_NAMES.salvage, MECHANIC_NAMES.rig]);
/** Taught by The Broken Sky alone, so hidden until the set is live. */
const BROKEN_SKY_TERMS: ReadonlySet<string> = new Set([MECHANIC_NAMES.promote, MECHANIC_NAMES.downfall]);

export const GLOSSARY_SECTIONS: readonly GlossarySection[] = [
  {
    id: 'basics',
    title: 'Basics',
    note: 'The rules every duel follows.',
    terms: BASICS_TERMS,
  },
  {
    id: 'combat',
    title: 'Combat Traits',
    note: 'Traits appear in a creature’s rules text.',
    terms: KEYWORD_ORDER.map((keyword) => ({
      name: KEYWORD_NAMES[keyword],
      description: KEYWORD_REMINDER[keyword],
      icon: { kind: 'keyword', key: keyword } as GlossaryIcon,
    })),
  },
  {
    id: 'mechanics',
    title: 'Mechanics',
    note: 'Named rules a card spells out on its face.',
    terms: [
      ...MECHANIC_ORDER.map((mechanic) => ({
        name: MECHANIC_NAMES[mechanic],
        description: MECHANIC_DEFINITIONS[mechanic],
        icon: { kind: 'mechanic', key: mechanic } as GlossaryIcon,
      })),
      ...ZONE_TERMS,
      ...RULE_TERMS,
    ],
  },
  {
    id: 'phases',
    title: 'Turn Phases',
    note: 'The day cycle of every turn.',
    terms: [
      { name: 'Dawn', description: PHASE_DEFINITIONS.dawn, icon: { kind: 'phase', key: 'dayCycle' } },
      { name: 'Morning', description: PHASE_DEFINITIONS.morning, icon: { kind: 'phase', key: 'dayCycle' } },
      { name: 'Combat', description: PHASE_DEFINITIONS.combat, icon: { kind: 'phase', key: 'dayCycle' } },
      { name: 'Afternoon', description: PHASE_DEFINITIONS.afternoon, icon: { kind: 'phase', key: 'dayCycle' } },
      { name: 'Sunset', description: PHASE_DEFINITIONS.sunset, icon: { kind: 'phase', key: 'dayCycle' } },
    ],
  },
  {
    id: 'types',
    title: 'Card Types',
    terms: (['creature', 'charm', 'ritual', 'enchantment', 'artifact', 'land'] as CardType[]).map((type) => ({
      name: type.charAt(0).toUpperCase() + type.slice(1),
      description: CARD_TYPE_DEFINITIONS[type],
      icon: { kind: 'type', key: type } as GlossaryIcon,
    })),
  },
  {
    id: 'mana',
    title: 'Mana Colors',
    compact: true,
    terms: [
      { name: 'White', description: 'White mana.', shortLabel: 'W', icon: { kind: 'mana', key: 'W' } },
      { name: 'Blue', description: 'Blue mana.', shortLabel: 'U', icon: { kind: 'mana', key: 'U' } },
      { name: 'Black', description: 'Black mana.', shortLabel: 'B', icon: { kind: 'mana', key: 'B' } },
      { name: 'Red', description: 'Red mana.', shortLabel: 'R', icon: { kind: 'mana', key: 'R' } },
      { name: 'Green', description: 'Green mana.', shortLabel: 'G', icon: { kind: 'mana', key: 'G' } },
    ],
  },
  {
    id: 'rarity',
    title: 'Rarity Tiers',
    // Nothing is guaranteed: every booster slot rolls its tier on its own
    // (PackOpener), so the tier rows state each tier's share of slots, read
    // straight from the drop table rather than restated by hand.
    note: `Each of a booster’s ${ECONOMY.boosterPackSize} slots rolls its own tier.`,
    compact: true,
    terms: ([
      ['c', 'C'],
      ['r', 'R'],
      ['sr', 'SR'],
      ['ssr', 'SSR'],
      ['ur', 'UR'],
    ] as [Rarity, string][]).map(([key, shortLabel]) => ({
      name: RARITY_NAMES[key],
      description: `Appears in ${tierSlotPercent(key)}% of booster slots.`,
      shortLabel,
      icon: { kind: 'rarity', key } as GlossaryIcon,
    })),
  },
  {
    // Shown only while Story Mode is live (`glossarySections`).
    id: 'storyMap',
    title: 'Story Map',
    note: 'The stops on a Story run’s map.',
    terms: STORY_STOP_ORDER.map((kind) => ({
      name: STORY_STOP_NAMES[kind],
      description: STORY_STOP_SUMMARY[kind],
      icon: { kind: 'storyStop', key: kind } as GlossaryIcon,
    })),
  },
];

/**
 * The sections the Glossary shows: the Story Map tab only while Story Mode is
 * live, and the rows a set brings only while that set is (read per call: dev boot
 * flips the switches).
 */
export function glossarySections(): readonly GlossarySection[] {
  return GLOSSARY_SECTIONS
    .filter((section) => section.id !== 'storyMap' || FEATURES.storyLive)
    .map((section) => section.id !== 'mechanics'
      ? section
      : { ...section, terms: section.terms.filter((term) =>
        (FEATURES.pearlsAndPlunderLive || !PEARL_TERMS.has(term.name)) &&
        (FEATURES.brassCourtLive || !BRASS_COURT_TERMS.has(term.name)) &&
        (FEATURES.brokenSkyLive || !BROKEN_SKY_TERMS.has(term.name))) });
}

export function glossarySection(id: GlossarySectionId): GlossarySection {
  const found = GLOSSARY_SECTIONS.find((candidate) => candidate.id === id);
  if (!found) throw new Error(`Missing glossary section: ${id}`);
  return found;
}

/** Case-insensitive match of a query against one glossary term. */
export function termMatchesQuery(term: GlossaryTerm, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (q === '') return true;
  return term.name.toLowerCase().includes(q) || term.description.toLowerCase().includes(q);
}

/** The section a term name lives in, for the Deck Builder's focus deep links. */
export function sectionOfTerm(name: string): GlossarySectionId | null {
  for (const section of glossarySections()) {
    if (section.terms.some((term) => term.name === name)) return section.id;
  }
  return null;
}
