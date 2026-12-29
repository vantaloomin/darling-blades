/**
 * Phaser-free presentation rules shared by the duel board. Keeping these
 * choices data-only makes the playtest geometry and target semantics easy to
 * pin without importing a scene into UI tests.
 */

import { activatedBlockers, reasonUncastable, type Action } from '../engine/actions';
import { previewCombat } from '../engine/combat/damage';
import { compelledAttackers } from '../engine/combat/legality';
import type { GameEvent } from '../engine/events';
import type { Game } from '../engine/Game';
import type { ActivatedDef, CardDb, CardDef, GameState, PlayerId, TargetRef } from '../engine/types';
import { activatedAbilitiesOf, def, markCostOf, opponentOf } from '../engine/types';
import { BOOST_CHIP_LABEL, cueIn, tileChipLabel, type BoardCueState, type CueContext, type TileChipInput } from './boardCuePresentation';
import { foreseeRank } from './duelCompact';
import { manaActivatedEffectText } from './manaPumpPresentation';
import { SALVAGE_MOVE_TEXT, activatedText, promoteBase, rulesText } from './rulesText';
import { sameTargetRef } from './targetSelection';

export type DuelSide = 'you' | 'opponent';
export type TargetRingTone = 'friendly' | 'hostile';

/** A single presentation decision shared by the live tile and headless fixtures. */
export function duelTilePresentation(input: TileChipInput & {
  context: CueContext; opponent: boolean; legal: boolean; picked: boolean;
  sacrifice: boolean; selectedAttacker: boolean; attacking: boolean; pendingBlocker: boolean;
  actionFlash: boolean;
  /** An attacker the picked blocker can block (absent reads as false). */
  blockable?: boolean;
}): { state: BoardCueState | null; lifted: boolean; chip: ReturnType<typeof tileChipLabel> } {
  const targeting = input.context === 'targeting';
  const state: BoardCueState | null = input.sacrifice ? 'selectedSacrifice'
    : input.picked ? 'pickedTarget'
      : input.legal ? (input.opponent ? 'legalTargetOpponent' : 'legalTarget')
        : targeting ? (input.attacking ? 'attacking' : null)
          : input.selectedAttacker ? 'selectedAttacker'
            : input.attacking ? (input.blockable && input.context === 'assignBlock' ? 'blockableAttacker' : 'attacking')
              : input.assignedBlocker ? 'assignedBlocker'
                : input.pendingBlocker ? 'pendingBlocker'
                  : input.canAttack ? 'eligibleAttacker'
                    : input.canBlock ? 'eligibleBlocker'
                      : input.actionFlash || input.link || input.dutyUsable || input.boostUsable ? 'actionReady' : null;
  // Lift is orthogonal to the ring: picking a declared attacker cannot lower it.
  const lifted = Boolean((input.attacking && cueIn('attacking', input.context)?.lift) ||
    (input.selectedAttacker && cueIn('selectedAttacker', input.context)?.lift) ||
    (input.pendingBlocker && cueIn('pendingBlocker', input.context)?.lift));
  return { state, lifted, chip: targeting ? null : tileChipLabel(input) };
}

/**
 * The target the first press of Space or Enter marks: one on the foe's side
 * (the player, or a card of theirs) when the list holds one, else the first
 * listed. A press never picks a target that was not marked before it.
 */
export function firstMarkedTarget(
  targets: readonly TargetRef[],
  controllerOf: (ref: TargetRef) => PlayerId | undefined,
  you: PlayerId,
): TargetRef | null {
  const foes = targets.find((ref) => {
    const controller = controllerOf(ref);
    return controller !== undefined && controller !== you;
  });
  return foes ?? targets[0] ?? null;
}

/** Small, non-interactive center prompt used while a mandatory arrival target is chosen. */
export const TARGET_PROMPT_LAYOUT = {
  cardX: 463,
  cardY: 298,
  cardScale: 0.28,
  titleX: 530,
  titleY: 240,
  textX: 530,
  textY: 267,
  textWidth: 220,
} as const;

export function targetPromptTitle(cardName: string): string {
  return `Choose a target for ${cardName}`;
}

/** What a Promote cast asks for first: the creature the new one takes the place of. */
export function promoteStepPrompt(card: CardDef): string | null {
  return card.promote ? `Choose ${promoteBase(card)} to promote.` : null;
}

/** The state line of a creature with cards underneath it, for the zoom and the inspect view. */
export function underNote(names: readonly string[]): string | null {
  return names.length === 0 ? null : `Promoted from ${names.join(', then ')}.`;
}

/**
 * Reuse the canonical rules-text renderer while narrowing the card to the
 * queued ability. This keeps abilityIndex meaningful when one source has two
 * arrival triggers, without making rulesText scene-aware.
 */
export function targetAbilityText(card: CardDef, abilityIndex: number): string {
  const ability = card.abilities?.[abilityIndex];
  // Salvage is no printed ability, so its index is past the last one.
  if (!ability) return card.salvage ? SALVAGE_MOVE_TEXT : '';
  return rulesText({
    id: card.id,
    name: card.name,
    types: card.types,
    subtypes: card.subtypes,
    colors: card.colors,
    abilities: [ability],
    rarity: card.rarity,
  });
}

export const TARGET_ARROW_HEAD_LENGTH = 16;

/** Stop the flat shaft at the back of the filled head instead of under its tip. */
export function targetArrowShaftEnd(
  control: { x: number; y: number },
  tip: { x: number; y: number },
  headLength = TARGET_ARROW_HEAD_LENGTH,
): { x: number; y: number } {
  const dx = tip.x - control.x;
  const dy = tip.y - control.y;
  const length = Math.hypot(dx, dy);
  if (length === 0) return { ...tip };
  return {
    x: tip.x - (dx / length) * headLength,
    y: tip.y - (dy / length) * headLength,
  };
}

export interface PresentationRect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * The foe's Warchest pile lives in the narrow right gutter of the opponent
 * plate. These are the scene's audited design-space measurements, kept here
 * so clearance can be proven without importing Phaser into tests.
 */
export const OPPONENT_RESERVE_PILE_LAYOUT = {
  x: 1024,
  y: 132,
  cardScale: 0.12,
  visualHalfWidth: 20,
  visualTop: -28,
  visualBottom: 28,
} as const;

export const OPPONENT_RESERVE_CLEARANCE = {
  plate: { left: 108, right: 1046, top: 16, bottom: 292 },
  manaStrip: { x0: 1006, cy: 56, step: 44, halfHeight: 22 },
  permanentBand: { left: 120, right: 500, cy: 63, halfHeight: 46.75 },
  creatureBand: {
    x: 577,
    cy: 200,
    usable: 860,
    tileWidth: 156,
    tileHeight: 170,
    maxSpacing: 174,
    gutter: 6,
  },
  portrait: { left: 1056, right: 1256, top: 8, bottom: 188 },
  darling: { left: 1126, right: 1186, top: 200, bottom: 284 },
} as const;

export function opponentReservePileBounds(): PresentationRect {
  const pile = OPPONENT_RESERVE_PILE_LAYOUT;
  return {
    left: pile.x - pile.visualHalfWidth,
    right: pile.x + pile.visualHalfWidth,
    top: pile.y + pile.visualTop,
    bottom: pile.y + pile.visualBottom,
  };
}

export function presentationRectsOverlap(a: PresentationRect, b: PresentationRect): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

/**
 * A linked card sits beneath its host with its header exposed above the host.
 * The 64% scale and -56px rise leave the header clear of both creature rows;
 * the shallow sideways nudge reads as a physical paper overlap rather than a
 * centered state badge.
 */
export const HAUNTLINK_OVERLAP = {
  scale: 0.64,
  rise: 56,
  sideNudge: 18,
  stackStepX: 10,
  stackStepY: 6,
} as const;

export function hauntlinkOverlap(side: DuelSide, slot = 0): { x: number; y: number; scale: number } {
  return {
    x: (side === 'you' ? -HAUNTLINK_OVERLAP.sideNudge : HAUNTLINK_OVERLAP.sideNudge) + slot * HAUNTLINK_OVERLAP.stackStepX,
    y: -HAUNTLINK_OVERLAP.rise - slot * HAUNTLINK_OVERLAP.stackStepY,
    scale: HAUNTLINK_OVERLAP.scale,
  };
}

/** The chip of a permanent you can put on a creature now: a Hauntlink's Link or Relink, or a rig. */
export function linkActionLabel(action: Action | undefined, linked: boolean): 'Link' | 'Relink' | 'Rig' | null {
  return action?.type === 'attachRig' ? 'Rig' : hauntlinkActionLabel(action !== undefined, linked);
}

export function hauntlinkActionLabel(hasLegalAction: boolean, linked: boolean): 'Link' | 'Relink' | null {
  if (!hasLegalAction) return null;
  return linked ? 'Relink' : 'Link';
}

export const DUTY_ACTION_LABEL = 'Perform Duty';

/**
 * The confirm label for one activated ability: a Duty is performed; an
 * ability paid by removing marks (2.0, Nüwa's stones) never taps, so its
 * button says what it costs instead.
 */
export function dutyActionLabel(ability: ActivatedDef | undefined): string {
  const marks = ability ? markCostOf(ability) : 0;
  if (marks === 0) return DUTY_ACTION_LABEL;
  return marks === 1 ? 'Remove a mark' : `Remove ${marks} marks`;
}
export const DUTY_CANCEL_LABEL = 'Cancel';
export const DUTY_PLAYER_LABELS = ['You', 'Opponent'] as const;
/** Tile chip for a permanent whose Duty you can perform now, beside Hauntlink's Link/Relink. */
export const DUTY_BADGE_LABEL = 'Duty';

/**
 * The action chip a battlefield tile carries. The shared gold ring means "you
 * can act with this" whether the permanent can attack, move a Hauntlink or
 * perform a Duty; the chip says which of the last two it is (an attacker has
 * no chip). A legal Hauntlink move names itself first. A creature whose
 * repeatable mana ability can be used now says "Boost" (1.9 A2.a), after a
 * Duty, as `TILE_CHIP_PRIORITY` orders them.
 */
export function permanentActionLabel(link: 'Link' | 'Relink' | 'Rig' | null, dutyUsable: boolean, boostUsable = false): string | null {
  return link ?? (dutyUsable ? DUTY_BADGE_LABEL : boostUsable ? BOOST_CHIP_LABEL : null);
}

/**
 * What one Duty does, in the card's own words: the canonical rules line for
 * that ability ("{2}, {T}: Draw a card.") minus its cost. Empty when the
 * card has no such ability.
 */
export function dutyEffectText(card: CardDef, abilityIndex = 0): string {
  const ability = activatedAbilitiesOf(card)[abilityIndex];
  if (!ability) return '';
  const line = activatedText({ ...card, activated: ability }) ?? '';
  // Every Duty cost ends on the tap symbol, and a mark-paid ability's on its
  // marks, so the effect is what follows.
  return line.replace(/^.*?(?:\{T\}|remove (?:a mark|\d+ marks) from this):\s*/i, '').replace(/\s*\n\s*/g, ' ').trim();
}

/**
 * History line, in the Your/Opponent's family of the other permanent lines. The
 * effect is quoted because it is card text: its "you" is the Duty's
 * controller, which for the foe's Duty is not the reader.
 */
export function dutyNarration(cardName: string, controller: DuelSide, effect = '', marksSpent = 0): string {
  // An ability paid by removing marks never taps, so it is not a Duty (2.0, Nüwa).
  const act = marksSpent > 0
    ? `removes ${marksSpent === 1 ? 'a mark' : `${marksSpent} marks`}`
    : 'performs its Duty';
  const line = `${controller === 'you' ? 'Your' : "Opponent's"} ${cardName} ${act}`;
  return effect ? `${line}: “${effect}”` : line;
}

/**
 * A Duty row reads in the card face's order: the rules line prints mana first
 * ("{2}, {T}: Draw a card.", owner ruling in #394) and a free Duty as
 * "{T}: Foresee 2." ManaText has no tap symbol and would print "{T}"
 * literally, so each tap becomes a colourless placeholder pip and `tapPips`
 * names the placeholders (indices into ManaText's pips, which count every
 * token, numerals included) to swap for the tap icon, as CardView does.
 */
export function dutyRowPips(line: string): { raw: string; tapPips: number[] } {
  const tapPips: number[] = [];
  let pip = 0;
  const raw = line.replace(/\{(\d+|[WUBRGCT])\}/g, (token: string, symbol: string) => {
    const index = pip++;
    if (symbol !== 'T') return token;
    tapPips.push(index);
    return '{C}';
  });
  return { raw, tapPips };
}

const DUTY_TIMING_REASON = 'Activated abilities can only be used during your Morning or Afternoon';
const DUTY_STACK_REASON = 'Activated abilities need an empty stack';

/**
 * The engine checks the decision window before the stack, so a response
 * window inside your own Morning or Afternoon reports the phase. There the
 * truer reason is the stack (or trigger) still waiting to resolve.
 */
export function dutyWindowReason(reason: string | null, ownMainPhase: boolean): string | null {
  return reason === DUTY_TIMING_REASON && ownMainPhase ? DUTY_STACK_REASON : reason;
}

const DUTY_BLOCKED_COPY: Readonly<Record<string, string>> = {
  [DUTY_TIMING_REASON]: 'Duty: only in your Morning or Afternoon.',
  [DUTY_STACK_REASON]: 'Duty: wait for the stack to clear.',
  'Activated source is not on the battlefield': 'Duty: this permanent is not on the battlefield.',
  'Activated source is not under your control': 'Duty: you do not control this permanent.',
  'permanent has no activated ability': 'Duty: this permanent has no Duty.',
  'Activated source is tapped': 'Duty: this permanent is tapped.',
  'Activated source cannot tap the turn it arrives unless it has Warcry': 'Duty: it arrived this turn.',
  'cannot pay cost': 'Duty: you cannot pay the cost.',
  'no legal targets for activated ability': 'Duty: no legal target.',
};

/** Translate engine diagnostics without leaking engine terminology into notices. */
export function dutyBlockedCopy(reason: string | null): string | null {
  if (reason === null) return null;
  return Object.hasOwn(DUTY_BLOCKED_COPY, reason)
    ? DUTY_BLOCKED_COPY[reason]
    : 'Duty: you cannot use it right now.';
}

const DUTY_BLOCKED_LABEL: Readonly<Record<string, string>> = {
  [DUTY_STACK_REASON]: 'Wait',
  'Activated source is tapped': 'Tapped',
  'Activated source cannot tap the turn it arrives unless it has Warcry': 'Next turn',
  'cannot pay cost': 'Needs mana',
  'no legal targets for activated ability': 'No target',
};

/** The same reasons in a word or two, for the button that can't be pressed. */
export function dutyBlockedLabel(reason: string | null): string {
  return reason !== null && Object.hasOwn(DUTY_BLOCKED_LABEL, reason) ? DUTY_BLOCKED_LABEL[reason] : 'Not now';
}

export type DutyAction = Extract<Action, { type: 'activate' }>;

/** Lands and ordinary attached Auras have no board tile, so they need a picker. */
export function dutyTargetsNeedPicker(targets: readonly TargetRef[], visibleIids: ReadonlySet<number>): boolean {
  return targets.some((target) => target.kind === 'grave' ||
    (target.kind === 'permanent' && !visibleIids.has(target.iid)));
}

/**
 * Narrow only enumerated legal actions. Ordinary multi-target specs retain
 * their order (notably moveMark's donor and recipient); upTo targets form a
 * set, so either member of the engine's canonical pair can be picked first.
 * `complete` always retains the original engine action, including its plan.
 */
export function dutyTargetStep(
  actions: readonly DutyAction[],
  picked: readonly TargetRef[],
  unordered = false,
): { actions: DutyAction[]; targets: TargetRef[]; complete: DutyAction | null } {
  const duplicate = unordered && picked.some((target, index) =>
    picked.slice(0, index).some((previous) => sameTargetRef(previous, target)),
  );
  const matches = duplicate ? [] : actions.filter((action) => {
    const targets = action.targets ?? [];
    return picked.every((target, index) => unordered
      ? targets.some((candidate) => sameTargetRef(candidate, target))
      : targets[index] !== undefined && sameTargetRef(targets[index], target));
  });
  const targets: TargetRef[] = [];
  for (const action of matches) {
    const remaining = unordered
      ? (action.targets ?? []).filter((target) => !picked.some((chosen) => sameTargetRef(chosen, target)))
      : (action.targets ?? []).slice(picked.length, picked.length + 1);
    for (const target of remaining) {
      if (!targets.some((candidate) => sameTargetRef(candidate, target))) targets.push(target);
    }
  }
  return {
    actions: matches,
    targets,
    complete: matches.find((action) => (action.targets?.length ?? 0) === picked.length) ?? null,
  };
}

/** Controller-side rule for legal target rings, independent of spell intent. */
export function targetRingTone(controller: DuelSide): TargetRingTone {
  return controller === 'opponent' ? 'hostile' : 'friendly';
}

/**
 * Full-motion card travel only. Reduced/off paths deliberately retain their
 * existing compact treatment. These visual tweens never await or extend an
 * action lock.
 */
export const CARD_TRAVEL_MOTION = {
  handExit: { duration: 225, ease: 'Quad.easeIn' },
  drawToHand: { duration: 280, ease: 'Quad.easeOut', destinationPreviewAlpha: 0.42 },
  playToStation: { duration: 420, ease: 'Cubic.easeOut' },
  playerStationHold: 300,
  stationToBattlefield: { duration: 420, ease: 'Cubic.easeInOut' },
  arrivalFade: { duration: 120, ease: 'Quad.easeIn' },
  skimToGraveyard: { duration: 540, ease: 'Cubic.easeInOut' },
  severToPile: { duration: 540, ease: 'Cubic.easeInOut' },
  batch: { maxAnimatedCards: 3, staggerMs: 70 },
} as const;

/** The opponent's turn never leaves the screen still for longer than this unless the player asks (M14). */
export const OPPONENT_STILL_MAX_MS = 1500;

/** A card with no rules text stays up for `baseMs`, and each letter of rules text adds reading time. */
const OPPONENT_CARD_HOLD = { baseMs: 500, msPerLetter: 20, maxMs: OPPONENT_STILL_MAX_MS - 100 } as const;

/**
 * How long a card the opponent plays stays up by itself. One that travels was
 * already in sight on the way; one that appears in place (reduced or no
 * motion) stays up that much longer.
 */
export function opponentCardHoldMs(rules: string, travels: boolean): number {
  const { baseMs, msPerLetter, maxMs } = OPPONENT_CARD_HOLD;
  const inPlace = travels ? 0 : CARD_TRAVEL_MOTION.playToStation.duration;
  return Math.min(maxMs, baseMs + inPlace + rules.length * msPerLetter);
}

/** Hold-to-confirm progress stays inside the action that owns the choice. */
export const SHARD_HOLD_BUTTON_PROGRESS = {
  inset: 3,
  cornerRadius: 4,
  fillAlpha: 0.3,
  ringWidth: 2,
} as const;

/** One physical card in a graveyard, keyed to its engine index. */
export interface GraveyardSlot {
  cardId: string;
  /** Index into the engine's graveyard array, which runs oldest to newest. */
  index: number;
  /** The most-recently-buried card: the one `raise top` returns. */
  top: boolean;
}

/**
 * A graveyard is an ORDERED pile, and the order is load-bearing: `raise top`
 * takes the most-recently-buried creature. The zone modal used to collapse
 * duplicates and sort by type and cost, so the pile's order was unreadable and
 * a card's position said nothing (player report 2026-08-25: a cycled card
 * landed in the middle of the grid). List every card in its own slot, newest
 * first, so the top of the pile is the first tile you read.
 */
export function orderedGraveyardSlots(cardIds: readonly string[]): GraveyardSlot[] {
  const slots: GraveyardSlot[] = [];
  for (let i = cardIds.length - 1; i >= 0; i--) {
    slots.push({ cardId: cardIds[i], index: i, top: i === cardIds.length - 1 });
  }
  return slots;
}

/**
 * The land-drop guard. A reserve format keeps your lands in the Warchest
 * instead of your hand, so nothing on the board says "you still have a land
 * drop" the way a land sitting in hand did, and skipping one by accident is
 * easy (player report 2026-08-25). Ending the turn on an unused drop therefore
 * takes a second press, on the same arm-then-confirm model an empty block uses.
 */
export interface LandDropGuardInput {
  /** A `playLand` action is legal for the human right now. */
  landDropAvailable: boolean;
  /** This press ends the turn: a main2 pass, or the End turn fast-forward. */
  turnEnds: boolean;
  /** `settings.confirmLandDrop`. */
  confirmEnabled: boolean;
  /** A previous press already armed the guard. */
  armed: boolean;
  /** The tutorial and replays pace themselves and are never interrupted. */
  suppressed: boolean;
}

/** Whether the guard has anything to say about this decision at all. */
export function landDropGuardApplies(input: LandDropGuardInput): boolean {
  return input.landDropAvailable && input.turnEnds && input.confirmEnabled && !input.suppressed;
}

/** Whether THIS press should arm rather than commit. */
export function shouldArmLandDrop(input: LandDropGuardInput): boolean {
  return landDropGuardApplies(input) && !input.armed;
}

/**
 * Whether a Space/Enter keydown is a fresh press the smart button may act on.
 * Phaser emits `keydown-SPACE` for the OS's auto-repeat keydowns too (its
 * repeat filter only covers keys registered with `addKey`), so without this a
 * single held press arms a two-press guard (land drop, empty block) and then
 * confirms it by itself about half a second later.
 */
export function isFreshConfirmPress(event: { repeat?: boolean }): boolean {
  return event.repeat !== true;
}

/**
 * Which action chip a graveyard tile carries. A `ZoneContentsEntry` has one
 * action slot, so a card offering both graveyard actions has to pick: Retell
 * wins, because it is the one that puts a spell on the stack, and Preserve
 * stays available on the next visit. No card in the pool carries both today
 * and a catalog test keeps it that way, since the loser would be as invisible
 * as Preserve itself was before 2026-08-25.
 */
export function graveActionChoice(
  hasRetell: boolean,
  hasPreserve: boolean,
): 'retell' | 'preserve' | null {
  if (hasRetell) return 'retell';
  return hasPreserve ? 'preserve' : null;
}

export type SacrificeCastKind = 'cast' | 'empower' | 'sacrifice';

export interface SacrificeCastChoice {
  kind: SacrificeCastKind;
  label: string;
  enabled: boolean;
  /** Button centre in design space; the row is centred however many remain. */
  x: number;
}

export interface SacrificeCastInput {
  /** What the card prints. */
  tithe: boolean;
  empower: boolean;
  /** A Skim of this hand card is legal (it takes its own row under the chooser). */
  skim: boolean;
  /** Which cast variants the engine enumerated. */
  plainCast: boolean;
  empoweredCast: boolean;
  titheCast: boolean;
  /** Creatures you control that could be sacrificed. */
  fodder: number;
}

export const SACRIFICE_CHOOSER_CENTER_X = 640;

/**
 * The payment row of the Tithe and Rite cast chooser. Empower appears only on
 * a card that prints it, and Sacrifice only on a Tithe card, live only when a
 * creature could be sacrificed. `null` means there is nothing to choose (a
 * Rite card with no Empower and no Skim): the fodder picker opens directly.
 */
export function sacrificeCastChoices(input: SacrificeCastInput): SacrificeCastChoice[] | null {
  if (!input.tithe && !input.empower && !input.skim) return null;
  const row: Omit<SacrificeCastChoice, 'x'>[] = [
    { kind: 'cast', label: 'Cast', enabled: input.plainCast },
    ...(input.empower ? [{ kind: 'empower' as const, label: 'Empower', enabled: input.empoweredCast }] : []),
    ...(input.tithe
      ? [{ kind: 'sacrifice' as const, label: 'Sacrifice to cast', enabled: input.titheCast && input.fodder > 0 }]
      : []),
  ];
  // The two-button spacing every other cast chooser uses; three need less.
  const spacing = row.length >= 3 ? 260 : 340;
  return row.map((choice, index) => ({
    ...choice,
    x: SACRIFICE_CHOOSER_CENTER_X + (index - (row.length - 1) / 2) * spacing,
  }));
}

/**
 * The attack declaration the smart button submits: your picks plus every
 * creature Rage compels (`compelledAttackers`, the engine's own list).
 * "Attacks each turn if able" is a requirement, so the engine rejects any
 * declaration that leaves one out; the empty "Skip combat" declaration first
 * of all. Your picks keep their order; compelled creatures you did not pick
 * follow them.
 */
export function attackDeclaration(selected: Iterable<number>, compelled: readonly number[]): number[] {
  const declared = [...new Set(selected)];
  for (const iid of compelled) if (!declared.includes(iid)) declared.push(iid);
  return declared;
}

/** Smart-button label at the attack declaration. Skip combat only when nobody attacks. */
export function attackButtonLabel(declared: readonly number[]): string {
  return declared.length > 0 ? `Attack (${declared.length})` : 'Skip combat';
}

/**
 * The life the defender loses if these attack and nothing blocks. The attack is
 * declared on a copy of the duel, so what triggers on it ("Whenever this
 * attacks") counts, and the strikes are the engine's own preview.
 */
export function unblockedDamage(game: Game, db: CardDb, attackers: readonly number[]): number {
  const trial = game.clone();
  const attacker = trial.state.activePlayer;
  const defender = opponentOf(attacker);
  const before = trial.state.players[defender].life;
  trial.submit(attacker, { type: 'declareAttackers', attackers: [...attackers] });
  const after = trial.state;
  const strikes = after.combat && after.winner === null ? previewCombat(after, db, []).lifeDelta[defender] : 0;
  return Math.max(0, before - after.players[defender].life - strikes);
}

/**
 * A tap on one of your able attackers: in or out of the declaration, except
 * a creature Rage compels, which stays in (`refused`) so the scene can say
 * why instead of letting the engine reject the declaration later.
 */
export function toggleAttacker(
  selected: ReadonlySet<number>,
  iid: number,
  compelled: readonly number[],
): { selected: Set<number>; refused: boolean } {
  const next = new Set(selected);
  if (compelled.includes(iid)) {
    next.add(iid);
    return { selected: next, refused: true };
  }
  if (next.has(iid)) next.delete(iid);
  else next.add(iid);
  return { selected: next, refused: false };
}

/** Why a Rage creature will not leave the declaration, by name, in the glossary's terms. */
export function rageMustAttackNotice(cardName: string): string {
  return `${cardName} has Rage: it attacks whenever it is able to.`;
}

/**
 * Auto-skip line for a forced attack declaration. Forced means either nobody
 * can attack, or everybody who can has Rage; the second is an attack, not a
 * skipped combat.
 */
export function forcedAttackNotice(attackers: number): string {
  if (attackers === 0) return 'Combat skipped (no able attackers)';
  return attackers === 1 ? 'Your Rage creature attacks' : `Your ${attackers} Rage creatures attack`;
}

/** History line for a move the rules refused when no more specific reason applies. */
export const REFUSED_MOVE_LINE = "That move isn't allowed right now. Nothing changed.";

/**
 * The one History line for a move the engine refused. The engine's own
 * message ("Illegal action castSpell by P0: ...") is a diagnostic and never
 * reaches the player. Where the game already has player-facing words for why
 * a move is blocked, use them: the hand explanation for lands, casts from
 * hand and Skims, the Duty notices, and the Rage requirement. Call it on the
 * state the refusal left untouched (the engine validates before it mutates).
 */
export function refusedMoveLine(state: GameState, db: CardDb, player: PlayerId, action: Action): string {
  return refusalReason(state, db, player, action) ?? REFUSED_MOVE_LINE;
}

function refusalReason(state: GameState, db: CardDb, player: PlayerId, action: Action): string | null {
  switch (action.type) {
    case 'playLand':
      // A Warchest play carries no hand card to explain.
      return action.reserveIndex === undefined ? reasonUncastable(state, db, player, action.handIndex) : null;
    case 'skim':
      return reasonUncastable(state, db, player, action.handIndex);
    case 'castSpell':
      // Retell and Whispers cast from the graveyard, which the hand explanation does not read.
      return action.retell || action.whispers ? null : reasonUncastable(state, db, player, action.handIndex);
    case 'activate': {
      const source = state.battlefield.find((perm) => perm.iid === action.iid);
      const ownMainPhase = state.activePlayer === player && (state.step === 'main1' || state.step === 'main2');
      return dutyBlockedCopy(dutyWindowReason(
        activatedBlockers(state, db, player, source, action.abilityIndex ?? 0),
        ownMainPhase,
      ));
    }
    case 'declareAttackers': {
      const missing = compelledAttackers(state, db, player).find((iid) => !action.attackers.includes(iid));
      const perm = state.battlefield.find((candidate) => candidate.iid === missing);
      return perm ? rageMustAttackNotice(def(db, perm.cardId).name) : null;
    }
    default:
      return null;
  }
}

/** Armed smart-button label, in the terse family of "Confirm: no blocks". */
export const LAND_DROP_CONFIRM_LABEL = 'Confirm: skip land';
/** Toast for the End turn path, which has no label of its own to change. */
export const LAND_DROP_NOTICE = 'You can still play a land this turn.';

/** Smart-button label when the game stops for your answer. `stack` counts the spells waiting. */
export function responseButtonLabel(stack: number): string {
  if (stack === 0) return 'Pass';
  return stack === 1 ? 'Let it resolve' : `Let all ${stack} resolve`;
}

/** A spell's place in the order the stack resolves, counted from the top. A lone spell needs none. */
export function stackOrderLabel(fromTop: number, count: number): string {
  if (count <= 1) return '';
  return fromTop === 0 ? 'Resolves first' : foreseeRank(fromTop);
}

/** The two block prompts: pick one of your creatures, then its attacker. `verb` is `pressVerb()`. */
export function blockPrompt(verb: string, blockerPicked: boolean): string {
  return blockerPicked ? `Now ${verb.toLowerCase()} the attacker.` : `${verb} a creature to block with.`;
}

/** Auto-skip line for a main phase with nothing to play in it. */
export function phaseSkippedNotice(step: 'main1' | 'main2'): string {
  return `${step === 'main1' ? 'Morning' : 'Afternoon'} skipped: nothing to play`;
}

/** The keys a Duel answers to, for its menu. */
export const DUEL_KEYS: readonly { readonly keys: string; readonly does: string }[] = [
  { keys: 'Arrows', does: 'Mark a card, a button or a target' },
  { keys: 'Enter', does: 'Press what is marked' },
  { keys: 'I', does: 'Read the marked card' },
  { keys: 'Space', does: 'Press the main button, or pick the marked target' },
  { keys: 'Space', does: "Keep the opponent's card open, while nothing is asked of you" },
  { keys: 'Backspace', does: 'Undo a target' },
  { keys: 'Esc', does: 'Cancel, close or open this menu' },
  { keys: 'Hold Z', does: 'Read the card you point at' },
];

/**
 * An armed Concede stands down after this long unanswered: the window
 * Gauntlet's Abandon and Limited's Retire use (#426).
 */
export const CONCEDE_ARM_MS = 4000;

/** Plain reasons, consequence first, in the terse family of the Duty notices. */
const UNDO_BLOCKED_COPY = {
  drew: 'Undo is off: you drew a card.',
  looked: 'Undo is off: you saw the top of your deck.',
  ownDeck: 'Undo is off: a card left your deck.',
  foe: "Undo is off: that showed one of your opponent's cards.",
} as const;

export interface UndoRevealInput {
  /** Everything the action emitted, the engine's own record of what moved. */
  events: readonly GameEvent[];
  /** The seat whose Undo this is. */
  player: PlayerId;
  /** Cards in that seat's deck just before and just after the action. */
  deckBefore: number;
  deckAfter: number;
  /** The action left that seat looking at its own hidden cards (an open Foresee). */
  lookingAtHiddenCards: boolean;
}

/**
 * Why Undo is unavailable after an action, or null when it may be taken back.
 *
 * Undo replays a decision from the pre-action snapshot, so any action that
 * showed the player a card that was hidden before it would let them decide
 * again knowing that card. What counts:
 * - `drew` for the player: every draw, including Skim's, a draw Duty, looting,
 *   and the draw step reached by passing out of the foe's end step;
 * - an open Foresee: the top of your deck is on screen until you answer it;
 * - a card leaving the player's deck any other way: `milled`, a `severed`
 *   from the deck, or any search the events do not name, caught by the deck
 *   getting smaller;
 * - a card of the foe's that was hidden: their deck (`milled`, `severed` from
 *   it) or their hand (`discarded`, a random discard among them).
 * What does not: `foresaw` (the answer to a look the player already had open,
 * and undoing it reopens the same cards), the player's own discards and Skims
 * (cards already in their hand), and the foe's draws (their identity never
 * reaches the player).
 */
export function undoBlockedReason(input: UndoRevealInput): string | null {
  const { events, player } = input;
  const own = (e: GameEvent): boolean => 'player' in e && e.player === player;
  const fromDeck = (e: GameEvent): boolean => e.e === 'milled' || (e.e === 'severed' && e.from === 'deck');
  if (events.some((e) => e.e === 'drew' && own(e))) return UNDO_BLOCKED_COPY.drew;
  if (input.lookingAtHiddenCards) return UNDO_BLOCKED_COPY.looked;
  if (events.some((e) => fromDeck(e) && own(e)) || input.deckAfter < input.deckBefore) {
    return UNDO_BLOCKED_COPY.ownDeck;
  }
  if (events.some((e) => (fromDeck(e) || e.e === 'discarded') && !own(e))) return UNDO_BLOCKED_COPY.foe;
  return null;
}

// ---------------------------------------------------------------------------
// History lines for the 1.9 events (A2.a)
// ---------------------------------------------------------------------------

/** What a history line needs to name a permanent: its [bracketed] card reference and whose it is. */
export interface EventLinePermanent {
  readonly ref: string;
  readonly side: DuelSide;
}

/**
 * The scene's lookups, so the lines stay pure: `permanent` names a permanent
 * on the battlefield or one that left in the same batch (null when it cannot
 * be named), `cardRef` brackets a card name, `card` finds a definition, and
 * `overchargeLimit` is `RULES.overchargeLimit`.
 */
export interface EventLineLookup {
  permanent(iid: number): EventLinePermanent | null;
  cardRef(cardId: string): string;
  card(cardId: string): CardDef;
  sideOf(player: PlayerId): DuelSide;
  readonly overchargeLimit: number;
}

/**
 * The card a permanent was and whose, when it left the battlefield in this
 * batch (it died, returned to hand, or was severed), so a line about it can
 * still name it; null when the batch holds no such exit.
 */
export function departedInBatch(batch: readonly GameEvent[], iid: number): { cardId: string; player: PlayerId } | null {
  for (const e of batch) {
    if ((e.e === 'died' || e.e === 'recalled') && e.iid === iid) return { cardId: e.cardId, player: e.owner };
    if (e.e === 'severed' && e.iid === iid) return { cardId: e.cardId, player: e.player };
  }
  return null;
}

function whose(side: DuelSide, leading: boolean): string {
  if (side === 'you') return leading ? 'Your' : 'your';
  return leading ? "Opponent's" : "the opponent's";
}

/**
 * The history line for a 1.9 event (player copy for approval, except the
 * Overcharge line, APPROVED 2026-09-29), or null when the event is not one of
 * these or says nothing:
 * - `hunted`: "Your [Raptor] hunts the opponent's [Goblin]: deals 3,
 *   takes 1". Both numbers always print, so a 0-Attack exchange reads as one.
 * - `triggerFired` for a Provoked ability: "Your [Thornback] is provoked".
 *   Every other trigger stays silent here, as before.
 * - `manaActivated`: "Your [Vyra] uses its ability 3 times: “This gets +1/+0
 *   until Sunset.”" ("once" for one use), the effect quoted as a Duty's is.
 * - `overcharged`: the approved Overcharge line.
 * - `tokenRefused`: the approved board-full explanation when no Overcharge is possible.
 * - `pearlSold` (2.1): a duplicate Pearl became life instead of entering.
 * - `promoted`, `underReleased`, `downfallPaid` (2.3): "You promote [Farmer] to
 *   [Captain]", the card underneath leaving with it, and a Downfall's price.
 * - `mandateChanged` (2.0): "You claim the Mandate", or "Your opponent takes the
 *   Mandate in combat" when combat damage took it.
 * - `mandateDraw` (2.0): the holder's extra dawn draw, said once before it.
 */
export function eventHistoryLine(e: GameEvent, lookup: EventLineLookup): string | null {
  switch (e.e) {
    case 'hunted': {
      const hunter = lookup.permanent(e.hunter);
      const prey = lookup.permanent(e.prey);
      if (!hunter || !prey) return null;
      return `${whose(hunter.side, true)} ${hunter.ref} hunts ${whose(prey.side, false)} ${prey.ref}: deals ${Math.max(0, e.hunterDamage)}, takes ${Math.max(0, e.preyDamage)}`;
    }
    case 'triggerFired': {
      if (e.when !== 'provoked') return null;
      const perm = lookup.permanent(e.iid);
      return perm ? `${whose(perm.side, true)} ${perm.ref} is provoked` : null;
    }
    case 'manaActivated': {
      const side = lookup.sideOf(e.player);
      const uses = e.times === 1 ? 'once' : `${e.times} times`;
      const effect = manaActivatedEffectText(lookup.card(e.cardId), e.abilityIndex);
      const line = `${whose(side, true)} ${lookup.cardRef(e.cardId)} uses its ability ${uses}`;
      return effect ? `${line}: “${effect}”` : line;
    }
    case 'overcharged': {
      const side = lookup.sideOf(e.player) === 'you' ? 'your' : "the opponent's";
      return `Board full: ${side} ${lookup.cardRef(e.cardId)} gains an Overcharge in place of a new one (+1/+1, ${e.total} of ${lookup.overchargeLimit})`;
    }
    case 'tokenRefused': {
      const side = lookup.sideOf(e.player) === 'you' ? 'your' : "the opponent's";
      return `Board full: no room for ${side} ${lookup.cardRef(e.tokenCardId)}`;
    }
    case 'pearlSold': {
      const you = lookup.sideOf(e.player) === 'you';
      return `${you ? 'You sell' : 'Your opponent sells'} a second ${lookup.cardRef(e.tokenCardId)} for ${e.life} life`;
    }
    case 'promoted': {
      const you = lookup.sideOf(e.controller) === 'you';
      return `${you ? 'You promote' : 'Opponent promotes'} ${lookup.cardRef(e.fromCardId)} to ${lookup.cardRef(e.cardId)}`;
    }
    case 'underReleased':
      return `${lookup.cardRef(e.cardId)} was underneath and goes to ${whose(lookup.sideOf(e.owner), false)} graveyard`;
    case 'downfallPaid':
      return `Downfall of ${lookup.cardRef(e.cardId)}: ${lookup.sideOf(e.player) === 'you' ? 'you lose' : 'your opponent loses'} ${e.life} life`;
    case 'mandateChanged': {
      const you = lookup.sideOf(e.to) === 'you';
      if (e.reason === 'combat') return you ? 'You take the Mandate in combat' : 'Your opponent takes the Mandate in combat';
      return you ? 'You claim the Mandate' : 'Your opponent claims the Mandate';
    }
    case 'mandateDraw':
      return lookup.sideOf(e.player) === 'you'
        ? 'You hold the Mandate: draw a card'
        : 'Your opponent holds the Mandate: they draw a card';
    default:
      return null;
  }
}
