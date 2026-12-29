import type {
  AbilityDef,
  CardDef,
  Color,
  EffectOp,
  Keyword,
  ManaCost,
  PearlKind,
  TargetSpec,
} from '../engine/types';
import { activatedAbilitiesOf, markCostOf } from '../engine/types';
import { isPlunder, pearlMadeBy } from '../data/cards/pearls';
import { CARD_DB } from '../data/catalog';
import {
  cardMechanics,
  KEYWORD_NAMES,
  KEYWORD_REMINDER,
  MECHANIC_DEFINITIONS,
  MECHANIC_NAMES,
} from '../data/glossary';

// The rules vocabulary itself lives in `src/data/glossary.ts` so the pure
// layers (Collection search) can read it without importing presentation code.
// It is re-exported here because the card face is still where callers look
// for card copy.
export {
  CARD_TYPE_DEFINITIONS,
  KEYWORD_NAMES,
  KEYWORD_REMINDER,
  MECHANIC_DEFINITIONS,
  MECHANIC_NAMES,
} from '../data/glossary';

// Token and mark counts read as words ("create two 1/1 tokens", "put one
// +1/+1 mark") per the printed-card convention; other numerics (damage,
// draw, life) deliberately keep digits — user-scoped 2026-07-31.
const COUNT_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'] as const;
function countWord(n: number): string {
  return COUNT_WORDS[n] ?? String(n);
}

function targetNoun(spec: TargetSpec | undefined): string {
  const noun = (() => {
    switch (spec?.what) {
      case 'artifact':
        return 'artifact';
      case 'enchantment':
        return 'enchantment';
      case 'artifactOrEnchantment':
        return 'artifact or enchantment';
      case 'yourPermanent':
        return 'permanent you control';
      case 'yourCreature':
        return 'creature you control';
      case 'opponentCreature':
        return 'creature an opponent controls';
      case 'yourGraveCreature':
        return 'creature card';
      case 'spell':
        return 'spell';
      default:
        return 'creature';
    }
  })();
  const qualifiers = [
    spec?.marked ? 'Marked' : undefined,
    spec?.tapped ? 'tapped' : undefined,
    // "target attacking creature" (A1.6); composes with the others.
    spec?.attacking ? 'attacking' : undefined,
    spec?.artifact ? 'artifact' : undefined,
  ].filter((qualifier): qualifier is string => qualifier !== undefined);
  const restrictions = [
    spec?.maxCost !== undefined ? `cost ${spec.maxCost} or less` : undefined,
    spec?.minAttack !== undefined ? `attack ${spec.minAttack} or more` : undefined,
    spec?.maxAttack !== undefined ? `attack ${spec.maxAttack} or less` : undefined,
  ].filter((restriction): restriction is string => restriction !== undefined);
  return `${qualifiers.length > 0 ? `${qualifiers.join(' ')} ` : ''}${noun}${restrictions.length > 0 ? ` with ${restrictions.join(' and ')}` : ''}`;
}

function capitalizeFirst(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

function markVerbText(target: string, n: number): string {
  if (n === 1) return `Mark ${target}`;
  if (n === 2) return `Mark ${target} twice`;
  return `Mark ${target} ${countWord(n)} times`;
}

function markCountText(n: number): string {
  return `${countWord(n)} +1/+1 Mark${n === 1 ? '' : 's'}`;
}

function targetPhrase(spec: TargetSpec | undefined): string {
  if (spec?.exactly === 2 || spec?.upTo === 2) {
    const noun = spec.what === 'yourGraveCreature'
      ? targetNoun(spec).replace('creature card', 'creature cards')
      : targetNoun(spec).replace(/\b(creature|artifact|enchantment|permanent|spell)\b/g, '$1s');
    return `${spec.upTo === 2 ? 'up to two' : 'two'} ${spec.other ? 'other ' : ''}target ${noun}`;
  }
  return `${spec?.other ? 'another target' : 'target'} ${targetNoun(spec)}`;
}

/** Mark observers whose marked creature is bound as "it" (EffectInterpreter). */
const MARK_SUBJECT_WHENS: ReadonlySet<string> = new Set(['gainsMark', 'yourCreatureMarked', 'yourPermanentMarked', 'youAddMark', 'otherCreatureMarked']);

function opTargetIndex(op: EffectOp): number {
  return ('targetIndex' in op ? op.targetIndex : undefined) ?? 0;
}

function referencesAbilityTarget(op: EffectOp): boolean {
  switch (op.op) {
    case 'damage':
      return op.to === 'target';
    case 'destroy':
    case 'sever':
    case 'recall':
    case 'cancel':
    case 'tap':
    case 'preventCombatTo':
      return op.to === 'target';
    case 'destroyArtifactOrSeverEnchantment':
      return op.to === 'target';
    case 'boost':
      return op.scope === 'target';
    case 'addCounters':
      return op.to === 'target';
    case 'moveMark':
    case 'removeMarks':
    case 'ifTargetMarked':
    case 'ifTargetSurvives':
      return true;
    case 'reclaim':
      return true;
    case 'raise':
      return op.to !== 'top';
    case 'hunt':
      // The spell form names its hunter ("Target creature you control
      // Hunts"); the source-bound form names no target on the face.
      return op.hunter === 'target';
    default:
      return false;
  }
}

function opText(
  op: EffectOp,
  target?: TargetSpec,
  targetAlreadyNamed = false,
  excludesSelf = false,
  autoBoundTarget = false,
  targetSpecs?: readonly TargetSpec[],
): string {
  switch (op.op) {
    case 'damage': {
      const n = op.n === 'X' ? 'X' : op.n;
      if (op.to === 'eachCreature' || op.to === 'eachOpponentCreature') {
        const recipient = op.to === 'eachOpponentCreature' ? 'each creature an opponent controls' : 'each creature';
        if (op.severOnDeath) {
          return `deals ${n} damage to ${recipient}; a creature damaged this way that would die this turn is severed instead`;
        }
        return `deal ${n} damage to ${recipient}`;
      }
      // A source that damages its own side (First Dawn, 1.9), approved
      // 2026-09-28: "deal N damage to each [other] creature you control".
      if (op.to === 'eachYourCreature') return `deal ${n} damage to each ${op.other ? 'other ' : ''}creature you control`;
      if (op.to === 'controller') return `this deals ${n} damage to you`;
      if (op.to === 'opponent') return `this deals ${n} damage to your opponent`;
      const isCreatureTarget = target?.what === 'creature' || target?.what === 'yourCreature' || target?.what === 'opponentCreature' ||
        (target?.what === 'any' && (target.marked === true || target.tapped === true || target.maxCost !== undefined || target.minAttack !== undefined || target.maxAttack !== undefined));
      const recipient = isCreatureTarget
        ? targetAlreadyNamed ? target?.exactly === 2 ? 'those creatures' : 'that creature' : autoBoundTarget ? 'it' : targetPhrase(target)
        : 'any target';
      return `deal ${n} damage to ${recipient}`;
    }
    case 'gainLife':
      return `you gain ${op.n} life`;
    case 'loseLife':
      return `your opponent loses ${op.n} life`;
    case 'draw':
      return `draw ${op.n === 1 ? 'a card' : `${op.n} cards`}`;
    case 'discard':
      return `discard ${op.n === 1 ? 'a card' : `${op.n} cards`}`;
    case 'discardRandom':
      return `your opponent discards ${op.n === 1 ? 'a card' : `${op.n} cards`} at random`;
    case 'destroy':
      return autoBoundTarget ? 'destroy it' : `destroy ${targetPhrase(target)}`;
    case 'sever':
      return autoBoundTarget ? 'Sever it' : `Sever ${targetPhrase(target)}`;
    case 'severGrave': {
      const cards = op.n === 1 ? 'the top card' : `the top ${op.n} cards`;
      return op.who === 'self'
        ? `Sever ${cards} of your graveyard`
        : `Sever ${cards} of your opponent's graveyard`;
    }
    case 'severTop':
      return `Sever ${op.n === 1 ? 'the top card' : `the top ${op.n} cards`} of your deck`;
    case 'recall':
      return autoBoundTarget ? "return it to its owner's hand" : `return ${targetPhrase(target)} to its owner's hand`;
    case 'destroyArtifactOrSeverEnchantment':
      return 'destroy target artifact or sever target enchantment';
    case 'cancel':
      return `cancel ${targetPhrase(target ?? { what: 'spell' })}`;
    case 'boost': {
      const sign = (v: number): string => (v >= 0 ? `+${v}` : `${v}`);
      const pluralTarget = op.scope === 'target' && target?.exactly === 2;
      const kw = op.keywords?.length
        ? ` and gain${(op.scope === 'target' && !pluralTarget) || op.scope === 'self' ? 's' : ''} ${op.keywords.map((k) => KEYWORD_NAMES[k]).join(', ')}`
        : '';
      // A keyword-only boost (p and t both 0) reads "gain(s) X", never "+0/+0".
      const keywordOnly = op.p === 0 && op.t === 0 && op.keywords?.length;
      const gain = (plural: boolean): string => `gain${plural ? '' : 's'} ${op.keywords!.map((k) => KEYWORD_NAMES[k]).join(', ')} until Sunset`;
      if (op.scope === 'self') return keywordOnly ? `this ${gain(false)}` : `this gets ${sign(op.p)}/${sign(op.t)}${kw} until Sunset`;
      if (op.scope === 'target') {
        const subject = targetAlreadyNamed ? pluralTarget ? 'those creatures' : 'that creature' : autoBoundTarget ? 'it' : targetPhrase(target);
        return keywordOnly ? `${subject} ${gain(!!pluralTarget)}` : `${subject} get${pluralTarget ? '' : 's'} ${sign(op.p)}/${sign(op.t)}${kw} until Sunset`;
      }
      const subject = op.scope === 'all'
        ? 'all creatures'
        : op.scope === 'yourMarked'
          ? 'your Marked creatures'
          : op.scope === 'theirMarked'
            ? 'Marked creatures your opponent controls'
            : 'creatures you control';
      return keywordOnly ? `${subject} ${gain(true)}` : `${subject} get ${sign(op.p)}/${sign(op.t)}${kw} until Sunset`;
    }
    case 'addCounters': {
      if (op.to === 'self') return markVerbText('this', op.n);
      const markTarget = autoBoundTarget ? 'it' : targetPhrase(target);
      return markVerbText(markTarget, op.n);
    }
    case 'propagate':
      return 'Propagate';
    case 'moveMark':
      return 'move a Mark from a creature you control to another creature you control';
    case 'removeMarks':
      return autoBoundTarget ? 'remove all Marks from it' : `remove all Marks from ${targetPhrase(target)}`;
    case 'markAll':
      return `Mark each ${op.other ? 'other ' : ''}creature you control`;
    case 'loseLifePerTheirMarked':
      return 'your opponent loses 1 life for each Marked creature they control';
    case 'fetchLand':
      return 'put the first land of your Warchest onto the battlefield tapped';
    case 'severSelf':
      return 'sever this';
    case 'ifTargetMarked':
    case 'ifTargetSurvives': {
      const renderBranch = (ops: EffectOp[]): string => joinOpTexts(ops, ops.map((branchOp) => {
        const explicitIndex = 'targetIndex' in branchOp ? branchOp.targetIndex : undefined;
        return opText(
          branchOp,
          explicitIndex === undefined ? target : targetSpecs?.[explicitIndex],
          explicitIndex === undefined ? targetAlreadyNamed : false,
          excludesSelf,
          autoBoundTarget,
          targetSpecs,
        );
      }));
      const thenText = renderBranch(op.then);
      if (op.op === 'ifTargetSurvives') {
        // "If it survived, draw a card." (A1.6). The clause opens its own
        // sentence (joinOpTexts); it names the target already named, or the
        // target itself when nothing named it first.
        const subject = targetAlreadyNamed || autoBoundTarget ? 'it' : targetPhrase(target);
        const gate = `if ${subject} survived, ${thenText}`;
        return !op.else || op.else.length === 0 ? gate : `${gate}; otherwise, ${renderBranch(op.else)}`;
      }
      if (!op.else || op.else.length === 0) return `if it is Marked, ${thenText}`;
      return `${renderBranch(op.else)}; if it is Marked, ${thenText} instead`;
    }
    case 'tap':
      return targetAlreadyNamed ? target?.exactly === 2 ? 'tap those creatures' : 'tap that creature' : autoBoundTarget ? 'tap it' : `tap ${targetPhrase(target)}`;
    case 'tapAll':
      return 'tap all creatures an opponent controls';
    case 'sacrifice':
      return op.who === 'each' ? 'each player sacrifices a creature' : 'opponent sacrifices a creature';
    case 'extraLandDrop': {
      const n = op.n ?? 1;
      return n === 1
        ? 'you may play an additional land this turn'
        : `you may play ${n} additional lands this turn`;
    }
    case 'createToken': {
      // Say WHAT gets created — "create 2 tokens" left players guessing
      // (user-reported 2026-07-12). The full catalog (expansion tokens
      // included) is the lookup, with the old wording as the fallback.
      const tok: CardDef | undefined = CARD_DB[op.token];
      const pearl = pearlMadeBy(op);
      if (pearl) return `${op.for === 'targetController' ? 'its controller creates' : 'create'} ${pearlPhrase(pearl)}`;
      const plural = op.count === 1 ? 'token' : 'tokens';
      const marks = op.marks !== undefined && op.marks > 0
        ? ` and put ${op.marks === 1 ? 'a Mark' : `${countWord(op.marks)} Marks`} on ${op.count === 1 ? 'it' : 'each of them'}`
        : '';
      const creates = op.for === 'targetController' ? 'its controller creates' : 'create';
      if (!tok) return `${creates} ${countWord(op.count)} ${plural}${marks}`;
      const stats = tok.attack !== undefined && tok.defense !== undefined ? `${tok.attack}/${tok.defense} ` : '';
      const kw = tok.keywords?.length
        ? ` with ${tok.keywords.map((k) => KEYWORD_NAMES[k]).join(', ')}`
        : '';
      return `${creates} ${countWord(op.count)} ${stats}${tok.name} ${plural}${kw}${marks}`;
    }
    case 'massDestroy':
      if (op.filter === 'allEnchantments') return 'destroy all enchantments';
      return op.filter === 'allCreatures' ? 'destroy all creatures' : 'destroy all creatures with Skyborne';
    case 'destroyNewestOpponentArtifactOrEnchantment':
      return "destroy your opponent's newest artifact or enchantment";
    case 'preventCombat':
      return 'prevent all combat damage that would be dealt this turn';
    case 'preventCombatTo':
      return `prevent combat damage to ${autoBoundTarget ? 'it' : targetPhrase(target)} this turn`;
    case 'reclaim':
      return `return ${targetPhrase(target ?? { what: 'yourGraveCreature' })} from your graveyard to your hand`;
    case 'reclaimSelf':
      return 'return this to your hand';
    case 'grind': {
      const cards = op.n === 1 ? 'the top card' : `the top ${op.n} cards`;
      return op.who === 'self'
        ? `put ${cards} of your deck into your graveyard`
        : `your opponent puts ${cards} of their deck into their graveyard`;
    }
    case 'foresee':
      return op.who === 'targetOwner' ? `its owner Foresees ${op.n}` : `Foresee ${op.n}`;
    case 'awaken':
      return op.scope === 'self' ? 'Awaken this' : 'Awaken all creatures you control';
    case 'claimMandate':
      return 'claim the Mandate';
    case 'hunt': {
      // Hunt is a bare verb keyword, like Mark (ruled 2026-09-28): a
      // source-bound Hunt prints its opener, then "Hunt." ("When this arrives,
      // Hunt.", "{T}: Hunt.", "Empower {2}: Hunt."); the spell form prints
      // "Target creature you control Hunts.", or ", then it Hunts" after a pump
      // that already named the hunter. The default prey (a creature an
      // opponent controls) lives in the glossary, never on the card; a card
      // that declares its own prey names it (approved 2026-09-29).
      const prey = op.prey === 'any' ? ' any other creature'
        : op.prey === 'yours' ? ' another creature you control' : '';
      if (op.hunter === 'target') return `${targetAlreadyNamed ? 'it' : 'target creature you control'} Hunts${prey}`;
      return `Hunt${prey}`;
    }
    case 'raise': {
      // The graveyard is an ordered pile and `raise top` takes the
      // most-recently-buried creature, so the face must say WHICH card it
      // returns: "another creature card" hid that (player report 2026-08-25).
      // "other" carries the dies-trigger exclusion instead - a raise fired by
      // a dies trigger skips its own source (EffectContext.selfGraveExclusion).
      const grant = op.grantKeywords?.length
        ? `. It has ${op.grantKeywords.map((keyword) => KEYWORD_NAMES[keyword]).join(', ')}`
        : '';
      if (op.to !== 'top') return `return ${targetPhrase(target ?? { what: 'yourGraveCreature' })} from your graveyard to ${grant ? 'the battlefield' : 'play'}${grant}`;
      const card = excludesSelf
        ? 'return the top other creature card of your graveyard'
        : 'return the top creature card of your graveyard';
      return op.withMarks === undefined
        ? `${card} to ${grant ? 'the battlefield' : 'play'}${grant}`
        : `${card} to the battlefield with ${countWord(op.withMarks)} Marks on it${grant}`;
    }
  }
}

/**
 * A clause whose subject is a player other than you ("Each player sacrifices
 * a creature", "your opponent loses 2 life"). A token made right after one
 * says who makes it: "then you create ..." (Ash-Rite, 1.9).
 */
function otherPlayerSubject(op: EffectOp): boolean {
  switch (op.op) {
    case 'sacrifice':
    case 'loseLife':
    case 'loseLifePerTheirMarked':
    case 'discardRandom':
      return true;
    case 'grind':
      return op.who === 'opponent';
    case 'foresee':
      return op.who === 'targetOwner';
    default:
      return false;
  }
}

/** "a Tide Pearl", "an Ember Pearl". */
function pearlPhrase(pearl: Pick<CardDef, 'name'>): string {
  return `${/^[AEIOU]/.test(pearl.name) ? 'an' : 'a'} ${pearl.name}`;
}

/**
 * Join an effect's clauses with ", then ". Three exceptions: "If it survived"
 * opens its own sentence after the effect it reads (A1.6), a token made after
 * another player's clause names you as its maker, and a bonus on a creature
 * just Marked says "It also gets", so it never reads as what the Mark does
 * (owner, 2026-12-29).
 */
function joinOpTexts(ops: readonly EffectOp[], texts: readonly string[]): string {
  return texts.reduce((body, text, index) => {
    if (index === 0) return text;
    const op = ops[index];
    if (op.op === 'ifTargetSurvives') return `${body}. ${capitalizeFirst(text)}`;
    const above = ops[index - 1];
    if (op.op === 'boost' && above.op === 'addCounters' && above.to === 'target' && opTargetIndex(op) === opTargetIndex(above) && text.startsWith('that creature gets ')) {
      return `${body}. ${text.replace('that creature gets', 'It also gets')}`;
    }
    // "Create a Tide Pearl and a Jade Pearl": one verb for a run of Pearls.
    const pearl = pearlMadeBy(op);
    if (pearl && pearlMadeBy(ops[index - 1])) return `${body} and ${pearlPhrase(pearl)}`;
    const clause = op.op === 'createToken' && otherPlayerSubject(ops[index - 1]) ? `you ${text}` : text;
    return `${body}, then ${clause}`;
  }, '');
}

export function manaCostText(cost: ManaCost): string {
  const parts: string[] = [];
  if (cost.generic > 0) parts.push(`{${cost.generic}}`);
  for (const color of ['W', 'U', 'B', 'R', 'G'] as Color[]) {
    for (let i = 0; i < (cost.pips[color] ?? 0); i++) parts.push(`{${color}}`);
  }
  return parts.join('') || '{0}';
}

export function empowerText(d: CardDef): string | undefined {
  if (!d.empower) return undefined;
  const body = joinOpTexts(d.empower.ops, d.empower.ops.map((op) =>
    op.op === 'addCounters' && op.to === 'self'
      ? `Arrives with ${markCountText(op.n)}`
      : opText(op, d.empower?.targets?.[opTargetIndex(op)], false, false, false, d.empower?.targets),
  ));
  const cap = capitalizeFirst(body);
  return `Empower ${manaCostText(d.empower.cost)}: ${cap}.`;
}

export function riteText(d: CardDef): string | undefined {
  if (!d.rite) return undefined;
  return `Rite ${d.rite.n}.`;
}

export function titheText(d: CardDef): string | undefined {
  if (!d.tithe) return undefined;
  if (d.tithe.marks === undefined) return 'Tithe.';
  return `Tithe. This arrives with a Mark for each {1} Tithe saved (at most ${d.tithe.marks}).`;
}

export function nineLivesText(d: CardDef): string | undefined {
  if (!d.nineLives) return undefined;
  return 'Nine Lives.';
}

/** Salvage's second half, for the prompt that asks where the Marks go. */
export const SALVAGE_MOVE_TEXT = 'When this dies, move its Marks to another artifact creature you control.';

export function salvageText(d: CardDef): string | undefined {
  return d.salvage ? `Salvage ${d.salvage}.` : undefined;
}

/** "a Human", "an Olympian": the creature a Promote card is cast on. */
export function promoteBase(d: CardDef): string | undefined {
  return d.promote && `${/^[aeiou]/i.test(d.promote.subtype) ? 'an' : 'a'} ${d.promote.subtype}`;
}

export function promoteText(d: CardDef): string | undefined {
  if (!d.promote) return undefined;
  return `Promote ${manaCostText(d.promote.cost)} from ${promoteBase(d)}.`;
}

export function downfallText(d: CardDef): string | undefined {
  return d.downfall ? `Downfall ${d.downfall}.` : undefined;
}

export function rigText(d: CardDef): string | undefined {
  if (!d.rig) return undefined;
  const { p = 0, t = 0, grantKeywords } = d.rig.linked;
  const gains = [
    p || t ? `gets +${p}/+${t}` : undefined,
    grantKeywords?.length ? `has ${grantKeywords.map((keyword) => KEYWORD_NAMES[keyword]).join(', ')}` : undefined,
  ].filter((part) => part !== undefined);
  return `Rig ${manaCostText(d.rig.cost)}: the creature wearing this ${gains.join(' and ')}.`;
}

export function preserveText(d: CardDef): string | undefined {
  if (!d.preserve) return undefined;
  const cost = manaCostText(d.preserve.cost);
  return `Preserve ${cost}.`;
}

/** A modal spell (2.0): "Choose up to two:", then one bulleted line per mode. */
export function modalText(d: CardDef): string | undefined {
  if (!d.modal) return undefined;
  const { upTo, modes } = d.modal;
  const head = upTo === 1 ? 'Choose one:'
    : upTo === modes.length ? modes.length === 2 ? 'Choose one or both:' : 'Choose one or more:'
    : `Choose up to ${countWord(upTo)}:`;
  return [head, ...modes.map((mode) => `• ${abilityText({ when: 'spell', ops: mode.ops, targets: mode.targets }, d)}`)].join('\n');
}

export function skimText(d: CardDef): string | undefined {
  if (!d.skim) return undefined;
  return `Skim ${manaCostText(d.skim.cost)}`;
}

/** Plain-text consumers retain {T}; CardView replaces it with the tap pip. */
export function activatedText(d: CardDef): string | undefined {
  const abilities = activatedAbilitiesOf(d);
  if (abilities.length === 0) return undefined;
  return abilities.map((ability) => {
    const mana = ability.cost.mana ? manaCostText(ability.cost.mana) : undefined;
    const marks = markCostOf(ability);
    // Mana first, then the tap or the marks: `{2}, {T}:`, the order card players already read.
    const spend = marks === 0 ? '{T}' : marks === 1 ? 'remove a Mark from this' : `remove ${marks} Marks from this`;
    const cost = mana && mana !== '{0}' ? `${mana}, ${spend}` : marks === 0 ? spend : capitalizeFirst(spend);
    const effect = abilityText({ when: 'spell', ops: ability.ops, targets: ability.targets }, d);
    return `${cost}: ${effect}`;
  }).join('\n');
}

/**
 * A1.5's repeatable mana ability ("{R}: This gets +1/+0 until Sunset."): the
 * Duty line's template with the mana cost alone in front, no tap symbol.
 */
export function manaActivatedText(d: CardDef): string | undefined {
  const abilities = d.manaActivated ?? [];
  if (abilities.length === 0) return undefined;
  return abilities.map((ability) =>
    `${manaCostText(ability.cost)}: ${abilityText({ when: 'spell', ops: ability.ops }, d)}`).join('\n');
}

export function retellText(d: CardDef): string | undefined {
  if (!d.retell) return undefined;
  if (d.types.includes('creature') && d.retell.ops !== undefined) {
    return `Retell ${manaCostText(d.retell.cost)}: ${abilityText({ when: 'spell', ops: d.retell.ops, targets: d.retell.targets }, d)}`;
  }
  return `Retell ${manaCostText(d.retell.cost)}: You may cast this from your graveyard, then sever it.`;
}

export function whispersText(d: CardDef): string | undefined {
  if (!d.whispers) return undefined;
  return `Whispers ${manaCostText(d.whispers.cost)}.`;
}

export function hauntlinkText(d: CardDef): string | undefined {
  if (!d.hauntlink) return undefined;
  const rider = d.hauntlink.linked;
  const signed = (value: number | undefined): string => {
    const n = value ?? 0;
    return `${n >= 0 ? '+' : ''}${n}`;
  };
  const stats = rider.p !== undefined || rider.t !== undefined
    ? `${signed(rider.p)}/${signed(rider.t)}`
    : null;
  const keywords = rider.grantKeywords?.map((keyword) => KEYWORD_NAMES[keyword]).join(', ') ?? '';
  const benefit = stats && keywords
    ? `gets ${stats} and gains ${keywords}`
    : stats
      ? `gets ${stats}`
      : `gains ${keywords}`;
  return `Hauntlink ${manaCostText(d.hauntlink.cost)}: At Charm speed, link this to a creature you control or move it to another. Linked: The linked creature ${benefit}. This dies with its host.`;
}

/** Conditions a card prints as one word and a colon; the glossary carries the rule. */
const CONDITION_WORDS: Readonly<Record<string, string>> = { swornActive: 'Sworn', hoard: 'Hoard', fullSteam: 'Full Steam' };

function conditionPhrase(ab: AbilityDef, additionalDawn = false): string | undefined {
  const condition = ab.condition ?? ab.static?.condition;
  if (condition === undefined) return undefined;
  if (condition === 'questActive') return 'While a Quest is active';
  if (condition === 'swornActive' || condition === 'hoard' || condition === 'fullSteam') return CONDITION_WORDS[condition];
  if (condition === 'youHoldMandate') return ab.when === 'static' ? 'While you hold the Mandate' : 'If you hold the Mandate';
  if (condition === 'youDontHoldMandate') return "If you don't hold the Mandate";
  if (condition === 'youGainedLifeThisTurn') return 'If you gained life this turn';
  if (condition === 'creatureDiedThisTurn') return 'If a creature died this turn';
  const also = additionalDawn ? 'also ' : '';
  if (condition === 'controlMarked') {
    return `If you ${also}control a Marked creature`;
  }
  if (condition.kind === 'controlsOther') return `If you ${also}control another ${condition.subtype}`;
  if (condition.kind === 'controlsPearl') return `${ab.when === 'static' ? 'While' : 'If'} you ${also}control ${pearlPhrase({ name: `${condition.pearl} Pearl` })}`;
  return `If you ${also}control ${countWord(condition.n)} or more Marked creatures`;
}

function abilityText(ab: AbilityDef, d: CardDef, additionalDawn = false): string {
  // Sworn and Hoard are condition words, not clauses: "Sworn: this gets +1/+1."
  const word = CONDITION_WORDS[String(ab.condition ?? ab.static?.condition)];
  if (word) {
    const bare = abilityText({
      ...ab,
      condition: undefined,
      ...(ab.static ? { static: { ...ab.static, condition: undefined } } : {}),
    }, d, additionalDawn);
    // A spell has one set of targets, so a later line about the same creature says "it".
    const first = d.abilities?.find((other) => other.when === 'spell');
    const sameTarget = ab.when === 'spell' && first !== ab && ab.targets?.length === 1 && first?.targets?.length === 1;
    const line = sameTarget ? bare.replace(/^Target creature( you control| an opponent controls)? /, 'it also ') : bare;
    return line ? `${word}: ${lowerFirst(line)}` : '';
  }
  const questCondition = (ab.condition ?? ab.static?.condition) === 'questActive';
  const conditionalArrival = questCondition && ab.when === 'arrives';
  const condition = conditionalArrival ? undefined : conditionPhrase(ab, additionalDawn);
  if (ab.when === 'static' && ab.static) {
    const st = ab.static;
    const sign = (v: number | undefined): string => {
      const n = v ?? 0;
      return n >= 0 ? `+${n}` : `${n}`;
    };
    // A static with no `p` and no `t` is a pure keyword grant. Both defaulted
    // to 0 below, so twelve cards printed a literal "+0/+0" clause that Magic
    // never prints (Galahad, Silver Oath among them, live at deck_count 2).
    // Omit the stat clause instead of rendering a no-op modifier.
    // A keyword-only grant may carry explicit zero stats: it reads "gains", never "+0/+0".
    const hasStats = (st.p ?? 0) !== 0 || (st.t ?? 0) !== 0;
    const keywordNames = st.grantKeywords?.length
      ? st.grantKeywords.map((k) => KEYWORD_NAMES[k]).join(', ')
      : '';
    const kw = keywordNames
      ? `${st.scope === 'filter' ? ', and gain' : ', and gains'} ${keywordNames}`
      : '';
    // Neither stats nor keywords is a meaningless static. Emit nothing and let
    // the caller drop the line rather than print a bare "gets ." fragment.
    if (!hasStats && !keywordNames) return '';
    // These clauses are written to stand alone, so they open with a capital.
    // Run one in behind a condition and lower-case only the clause opener.
    const runIn = (clause: string): string =>
      condition ? `${condition}, ${lowerFirst(clause)}` : capitalizeFirst(clause);
    if (st.scope === 'attached') {
      // "Enchanted Creature" stays capitalized even behind a prefix: it is a
      // game term here, fixed by the user-approved copy (Wings of Dawn,
      // 2026-07-24), and stat-only auras must not read differently.
      return hasStats
        ? `${condition ? `${condition}, ` : ''}Enchanted Creature gets ${sign(st.p)}/${sign(st.t)}${kw}.`
        : `${condition ? `${condition}, ` : ''}Enchanted Creature gains ${keywordNames}.`;
    }
    if (st.scope === 'self') {
      return runIn(hasStats
        ? `This gets ${sign(st.p)}/${sign(st.t)}${kw}.`
        : `This gains ${keywordNames}.`);
    }
    const who = st.filter?.subtype
      ? `${st.filter.other ? 'Other ' : ''}${st.filter.marked ? 'Marked ' : ''}${st.filter.subtype} ${st.filter.token ? 'tokens' : 'creatures'} ${st.filter.who === 'opponent' ? "your opponent controls" : 'you control'}`
      : `${st.filter?.other ? 'Other ' : ''}${st.filter?.marked ? 'Marked ' : ''}creature${st.filter?.token ? ' tokens' : 's'} ${st.filter?.who === 'opponent' ? "your opponent controls" : 'you control'}`;
    return runIn(hasStats
      ? `${who} get ${sign(st.p)}/${sign(st.t)}${kw}.`
      : `${who} gain ${keywordNames}.`);
  }

  const namedTargets = new Set<number>();
  const body = joinOpTexts(ab.ops ?? [], (ab.ops ?? []).map((op) => {
    const targetIndex = opTargetIndex(op);
    // A dies trigger excludes the source's own card from a graveyard raise.
    const text = opText(
      op,
      ab.targets?.[targetIndex],
      namedTargets.has(targetIndex),
      ab.when === 'dies',
      ab.when === 'allyCreatureArrives' || (MARK_SUBJECT_WHENS.has(ab.when) && !ab.targets?.length),
      ab.targets,
    );
    if (referencesAbilityTarget(op)) namedTargets.add(targetIndex);
    return text;
  }));
  const cap = capitalizeFirst(body);
  const dawnBody = additionalDawn && (ab.ops ?? []).length === 1 && ab.ops?.[0].op === 'draw' && ab.ops[0].n === 1
    ? 'draw an extra card'
    : body;
  let sentence: string;
  switch (ab.when) {
    case 'spell':
      sentence = `${cap}.`;
      break;
    case 'arrives':
      sentence = `${conditionalArrival ? 'If a Quest is active when this arrives' : 'When this arrives'}, ${body}.`;
      break;
    case 'dies':
      sentence = `When this dies, ${body}.`;
      break;
    case 'allyDies': {
      const subject = `${ab.filter?.other ? 'another' : 'a'} ${ab.filter?.subtype ?? 'creature'}`;
      sentence = ab.filter?.sacrifice
        ? `Whenever you sacrifice ${subject}, ${body}.`
        : `Whenever ${subject} you control dies, ${body}.`;
      break;
    }
    case 'youGainLife':
      sentence = `Whenever you gain life, ${body}.`;
      break;
    case 'youCastCharm':
      sentence = `Whenever you cast a Charm, ${body}.`;
      break;
    case 'youClaimMandate':
      sentence = `Whenever you claim the Mandate, ${body}.`;
      break;
    case 'entersGraveyard':
      sentence = `When this enters your graveyard, ${body}.`;
      break;
    case 'dawn':
      if (condition) {
        return `${additionalDawn ? condition : `During your Dawn: ${condition}`}, ${dawnBody}.`;
      }
      return `During your Dawn, ${dawnBody}.`;
    case 'sunset':
      return `At Sunset, ${condition ? `${lowerFirst(condition)}, ` : ''}${body}.`;
    case 'combatDamageToPlayer':
      sentence = isPlunder(ab)
        ? `${body.replace(/^create/, MECHANIC_NAMES.plunder)}.`
        : `Whenever this deals combat damage to a player, ${body}.`;
      break;
    case 'attacks':
      sentence = `Whenever this attacks, ${body}.`;
      break;
    case 'allyCreatureArrives':
      sentence = `Whenever another ${ab.filter?.subtype ?? 'creature'} arrives under your control, ${body}.`;
      break;
    case 'allyAttacks':
      sentence = `Whenever a creature you control attacks, ${body}.`;
      break;
    case 'markedAllyAttacks':
      sentence = `Whenever a Marked creature you control attacks, ${body}.`;
      break;
    case 'gainsMark':
      sentence = `When this gets a Mark, ${body}.`;
      break;
    case 'yourCreatureMarked':
      sentence = `Whenever a creature you control gets a Mark, ${body}.`;
      break;
    case 'yourPermanentMarked':
      sentence = `Whenever a creature you control becomes Marked, ${body}.`;
      break;
    case 'youAddMark':
      sentence = `Whenever you add a Mark to a creature, ${body}.`;
      break;
    case 'otherCreatureMarked':
      sentence = `Whenever another creature gets a Mark, ${body}.`;
      break;
    case 'propagated':
      sentence = `Whenever you Propagate, ${body}.`;
      break;
    case 'provoked':
      // "Provoked: [effect]." (approved 2026-09-28). The engine claims it once
      // each turn without the `oncePerTurn` flag, so the face never prints
      // "This triggers only once each turn"; the glossary definition says it.
      sentence = `Provoked: ${cap}.`;
      break;
    default:
      sentence = `${cap}.`;
      break;
  }
  return condition ? `${condition}, ${lowerFirst(sentence)}` : capitalizeFirst(sentence);
}

export function romanNumeral(n: number): string {
  const numerals: [number, string][] = [
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let out = '';
  let remaining = n;
  for (const [value, numeral] of numerals) {
    while (remaining >= value) {
      out += numeral;
      remaining -= value;
    }
  }
  return out;
}

function chapterText(ops: EffectOp[], index: number): string {
  const body = joinOpTexts(ops, ops.map((op) => opText(op)));
  if (!body) return `Chapter ${romanNumeral(index + 1)}.`;
  const cap = body.charAt(0).toUpperCase() + body.slice(1);
  return `Chapter ${romanNumeral(index + 1)}: ${cap}.`;
}

function awakeningText(d: CardDef): string {
  const awakening = d.awakening!;
  const sign = (v: number | undefined): string => `${(v ?? 0) >= 0 ? '+' : ''}${v ?? 0}`;
  const keywords = awakening.keywords?.map((k) => KEYWORD_NAMES[k]).join(', ');
  return `Awakening: ${sign(awakening.p)}/${sign(awakening.t)}${keywords ? `, ${keywords}` : ''}`;
}

/** A Hoard line that Marks the hunter before the Hunt below it. */
function marksTheHunter(ab: AbilityDef, next: AbilityDef | undefined): boolean {
  const [mark, ...rest] = ab.ops ?? [];
  return ab.when === 'spell' && ab.condition === 'hoard' && rest.length === 0 &&
    mark?.op === 'addCounters' && mark.to === 'target' && mark.n === 1 &&
    next?.when === 'spell' && next.ops?.[0]?.op === 'hunt' && next.ops[0].hunter === 'target';
}

/** The order a face prints its abilities in: a Mark that comes before a Hunt prints as a note under it. */
function inPrintedOrder(abilities: readonly AbilityDef[]): AbilityDef[] {
  const printed = [...abilities];
  const at = printed.findIndex((ab, index) => marksTheHunter(ab, printed[index + 1]));
  if (at >= 0) printed.splice(at, 2, printed[at + 1], printed[at]);
  return printed;
}

/** Shorter wording for a line that leans on the one above it, or undefined when it stands alone. */
function followOnText(ab: AbilityDef, above: AbilityDef | undefined, d: CardDef): string | undefined {
  if (above === undefined) return undefined;
  if (marksTheHunter(ab, above)) return `${CONDITION_WORDS.hoard}: Mark your creature first.`;
  // A run of one-kind bonuses names the rule once, then only the kind:
  // "While you control a Tide Pearl, this gains Skyborne. / Ember: this gets +2/+0."
  const kind = pearlKindRead(ab);
  if (kind === undefined || pearlKindRead(above) === undefined) return undefined;
  const bare = abilityText({ ...ab, condition: undefined, static: { ...ab.static!, condition: undefined } }, d);
  return `${kind}: ${lowerFirst(bare)}`;
}

function pearlKindRead(ab: AbilityDef): PearlKind | undefined {
  const condition = ab.condition ?? ab.static?.condition;
  return ab.when === 'static' && typeof condition === 'object' && condition.kind === 'controlsPearl' ? condition.pearl : undefined;
}

/**
 * Generated oracle text: keywords line + one line per ability. With
 * `opts.reminders` (the settings.keywordReminders toggle), each keyword expands
 * to its own "Name: reminder" line so new players learn what it does. That is
 * for a panel with room to scroll; the card face never asks for it.
 */
export function rulesText(d: CardDef, opts?: { reminders?: boolean }): string {
  const lines: string[] = [];
  const skim = skimText(d);
  if (skim) lines.push(skim);
  const promote = promoteText(d);
  if (promote) lines.push(promote);
  const activated = activatedText(d);
  if (activated) lines.push(activated);
  const manaActivated = manaActivatedText(d);
  if (manaActivated) lines.push(manaActivated);
  if (d.keywords?.length) {
    if (opts?.reminders) {
      for (const k of d.keywords) lines.push(`${KEYWORD_NAMES[k]}: ${KEYWORD_REMINDER[k]}`);
    } else {
      lines.push(d.keywords.map((k) => KEYWORD_NAMES[k]).join(', '));
    }
  }
  // Every tapped land prints its universal arrival drawback, including mono
  // taplands whose arrival rider is listed below.
  if (d.entersTapped) {
    lines.push('Arrives tapped.');
  }
  if (d.awakening) lines.push(awakeningText(d));
  const hauntlink = hauntlinkText(d);
  if (hauntlink) lines.push(hauntlink);
  const rite = riteText(d);
  if (rite) lines.push(rite);
  const tithe = titheText(d);
  if (tithe) lines.push(tithe);
  const nineLives = nineLivesText(d);
  if (nineLives) lines.push(nineLives);
  for (const [index, chapter] of (d.chapters ?? []).entries()) {
    lines.push(chapterText(chapter, index));
  }
  // Non-land mana abilities are NOT part of the text: CardView composes an
  // icon line ([T]: Add [pip]) at the top of the rules box instead.
  let hasDawnAbility = false;
  // A worn rig's ability is its Rig line (below) at work, so it prints once.
  const abilities = d.rig ? [] : inPrintedOrder(d.abilities ?? []);
  for (const [index, ab] of abilities.entries()) {
    const sentence = followOnText(ab, abilities[index - 1], d) ?? abilityText(ab, d, hasDawnAbility && ab.when === 'dawn');
    const limit = ab.oncePerTurn && ab.when !== 'spell' && ab.when !== 'static'
      ? ' This triggers only once each turn.' : '';
    lines.push(sentence + limit);
    hasDawnAbility ||= ab.when === 'dawn';
  }
  const salvage = salvageText(d);
  if (salvage) lines.push(salvage);
  const downfall = downfallText(d);
  if (downfall) lines.push(downfall);
  const rig = rigText(d);
  if (rig) lines.push(rig);
  const modal = modalText(d);
  if (modal) lines.push(modal);
  const empower = empowerText(d);
  if (empower) lines.push(empower);
  const preserve = preserveText(d);
  if (preserve) lines.push(preserve);
  // Graveyard casts print LAST, below the effect they cast (the printed-card
  // convention for graveyard recast lines; user-reported 2026-07-31 that
  // leading with Retell read backwards).
  const retell = retellText(d);
  if (retell) lines.push(retell);
  const whispers = whispersText(d);
  if (whispers) lines.push(whispers);
  // abilityText returns '' for a static carrying neither stats nor keywords;
  // joining it unfiltered would print a blank line into the rules box.
  return lines.filter((line) => line.length > 0).join('\n');
}

export interface GlossaryEntry {
  name: string;
  reminder: string;
}

/** A Pearl's own Duty as a reminder: "pay 2 mana and tap it: draw a card, then sever it". */
function pearlReminder(pearl: CardDef): string {
  const [duty] = activatedAbilitiesOf(pearl);
  const effect = abilityText({ when: 'spell', ops: duty.ops, targets: duty.targets }, pearl);
  return `pay ${duty.cost.mana?.generic ?? 0} mana and tap it: ${effect.startsWith('Mark ') ? effect : lowerFirst(effect)}`.replace(/this\.$/, 'it');
}

/**
 * Every keyword and named mechanic a card's face references: its own keyword
 * line, keywords granted or named inside its rules text, and its named
 * mechanics. Keywords still come off the generated rulesText so any op that
 * prints a trait surfaces its definition (the inspect Keyword Guide used to
 * miss those — Morrigan showed Skyborne but not Foresee/Sever). The mechanics
 * half reads `cardMechanics`, the same structural detector Collection search
 * uses, so the guide and the search box can never disagree about which
 * mechanics a card has.
 */
export function cardGlossaryEntries(d: CardDef): GlossaryEntry[] {
  const entries: GlossaryEntry[] = [];
  const seen = new Set<string>();
  const push = (name: string, reminder: string): void => {
    if (seen.has(name)) return;
    seen.add(name);
    entries.push({ name, reminder });
  };
  for (const k of d.keywords ?? []) push(KEYWORD_NAMES[k], KEYWORD_REMINDER[k]);
  const text = rulesText(d).toLowerCase();
  for (const k of Object.keys(KEYWORD_NAMES) as Keyword[]) {
    if (new RegExp(`\\b${KEYWORD_NAMES[k].toLowerCase()}\\b`).test(text)) {
      push(KEYWORD_NAMES[k], KEYWORD_REMINDER[k]);
    }
  }
  for (const mechanic of cardMechanics(d)) {
    push(MECHANIC_NAMES[mechanic], MECHANIC_DEFINITIONS[mechanic]);
  }
  // The face names a Pearl but not what it does, so the guide says.
  for (const { ops } of [...(d.abilities ?? []), ...activatedAbilitiesOf(d)]) {
    for (const op of ops ?? []) {
      const pearl = pearlMadeBy(op);
      if (pearl) push(pearl.name, pearlReminder(pearl));
    }
  }
  return entries;
}

/** What the player reads for a supertype. The id stays `legendary`; the printed word is Legend (owner, 2026-12-27). */
export function supertypeLabel(supertype: NonNullable<CardDef['supertypes']>[number]): string {
  return supertype === 'legendary' ? 'Legend' : 'Basic';
}

export function typeLine(d: CardDef): string {
  if (d.displayTypeLine) return d.displayTypeLine;
  // Tokens show their subtypes (user feedback 2026-07-18: Bloomlings counting
  // as hidden Fae confused tribal math; supersedes the 2026-07-13 no-subtypes
  // request that caused it). Format "Creature (Token): Type" per user
  // feedback 2026-07-24 (batch 3 item 6).
  if (d.token) {
    const types = d.types.map((t) => t.charAt(0).toUpperCase() + t.slice(1)).join(' ');
    const subs = d.subtypes.length > 0 ? `: ${d.subtypes.join(' ')}` : '';
    return `${types} (Token)${subs}`;
  }
  const supers = (d.supertypes ?? []).map(supertypeLabel).join(' ');
  const types = d.types.map((t) => t.charAt(0).toUpperCase() + t.slice(1)).join(' ');
  const subs = d.subtypes.length > 0 ? `: ${d.subtypes.join(' ')}` : '';
  return `${supers ? supers + ' ' : ''}${types}${subs}`;
}
