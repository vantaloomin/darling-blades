import type { AIPlayer } from '../ai/AIPlayer';

/**
 * The optional first-launch tutorial (see docs/plan-road-to-1.0.md Feature 1).
 * A short, on-rails scripted duel — fixed decks both sides + a fixed seed +
 * the `ScriptAI` teaching opponent — over which `DuelScene` lays a coach-mark
 * guide. Everything here is pure/Phaser-free so the line is deterministic and
 * the guide logic is unit-testable.
 *
 * WARCHEST-NATIVE since classic retired (1.6, 2026-08-10). The very first
 * thing a new player learns has to be the mana system the rest of the game
 * uses: lands are NOT in the deck, they wait in the Warchest Reserves and you
 * move one into play each turn. Teaching "play a land from hand" here would
 * teach a format that no longer exists.
 *
 * The decks are mono-White so mana is trivial. `bk-mousekin-pantry-guard` (1/1)
 * is the turn-one creature (teaches casting + summoning sickness) and the human's
 * attacker; `so-muster-militia` (a Ritual = sorcery-speed) makes two Militia
 * token blockers AND teaches Ritual timing; `in-blessed-respite` (a Charm =
 * instant-speed) is cast IN RESPONSE to the opponent's attack to teach Charm
 * timing. All are existing pool cards — no new cards or art are authored.
 */
const PLAINS = 'land-plains';
const MOUSE = 'bk-mousekin-pantry-guard'; // 1/1 W — turn-1 creature + attacker
const RITUAL = 'so-muster-militia'; // ritual (sorcery): create 2 Militia tokens (blockers)
const CHARM = 'in-blessed-respite'; // charm (instant): gain 4 life — the in-response lesson

/**
 * Human's fixed teaching deck: spells only, no lands. Sized so the 5-card
 * Warchest opener plus one draw per turn never decks the player out before the
 * scripted line finishes.
 */
export const TUTORIAL_PLAYER_DECK: readonly string[] = [
  MOUSE, MOUSE, MOUSE, MOUSE, MOUSE,
  RITUAL, RITUAL, RITUAL, RITUAL, RITUAL,
  CHARM, CHARM, CHARM, CHARM, CHARM,
];

/** The teaching opponent's fixed deck — small attackers, no lands. */
export const TUTORIAL_AI_DECK: readonly string[] = [
  MOUSE, MOUSE, MOUSE, MOUSE, MOUSE,
  MOUSE, MOUSE, MOUSE, MOUSE, MOUSE,
];

/**
 * The card whose art fronts the teaching opponent's portrait. Her deck is all
 * Mousekin, so the deck-face rule (`faceCardFor`) would show the Mousekin: the
 * same face as the player's own tutorial deck, on both sides of the board.
 * Any creature card with real art works here, so changing the pick is this one
 * line; it is the owner's taste call (1.9, lane I, I6). Watch-Sergeant Alder:
 * a white officer who "hands out lamps like orders", no Tower avatar or draft
 * persona wears her, and she is not in either tutorial deck.
 */
export const TUTORIAL_OPPONENT_PORTRAIT = 'dd-watch-sergeant';

/**
 * The teaching opponent's name on her portrait plate and turn banner, in place
 * of the unnamed-practice fallback. The owner's ruling (1.9): "use only Alder,
 * as Alder", matching the Watch-Sergeant Alder portrait above.
 */
export const TUTORIAL_OPPONENT_NAME = 'Alder';

/**
 * Both Warchests are ten Plains. The reserve payload is validated like any
 * other duel (`firstReserveConfigIssue`: exactly LAND_RESERVE_SIZE lands, at
 * most MAX_DUAL_LANDS duals), and all-basic keeps the teaching duel free of
 * the enters-tapped dual rule, which is not one of this lesson's beats.
 */
export const TUTORIAL_LAND_RESERVE: readonly string[] = [
  PLAINS, PLAINS, PLAINS, PLAINS, PLAINS,
  PLAINS, PLAINS, PLAINS, PLAINS, PLAINS,
];

/**
 * Fixed seed for the tutorial `Game`. Chosen (pinned by tests/data/tutorial.test.ts)
 * so the human is on the play and the scripted line is reproducible: the 5-card
 * Warchest opener holds the 1-drop, and the Ritual and Charm arrive in time for
 * their lessons.
 */
export const TUTORIAL_SEED = 2;

/** Build the `DuelScene` launch payload for the tutorial (caller supplies the AI). */
export function tutorialLaunchData(ai: AIPlayer): {
  deckOverride: string[];
  oppDeckOverride: string[];
  landReserveOverride: [string[], string[]];
  seedOverride: number;
  aiOverride: AIPlayer;
  tutorial: true;
} {
  return {
    deckOverride: [...TUTORIAL_PLAYER_DECK],
    oppDeckOverride: [...TUTORIAL_AI_DECK],
    landReserveOverride: [[...TUTORIAL_LAND_RESERVE], [...TUTORIAL_LAND_RESERVE]],
    seedOverride: TUTORIAL_SEED,
    aiOverride: ai,
    tutorial: true,
  };
}

// ---------------------------------------------------------------------------
// Coach-mark guide — a pure state→cue mapping. `DuelScene` computes the input
// from engine + selection state each sync, then renders the cue's text and
// spotlights the resolved target. Kept Phaser-free and total so it is unit-
// testable and can never desync from wall-clock timers.
// ---------------------------------------------------------------------------

export type TutorialCueKind =
  | 'goal' // info card: the win condition
  | 'warchestInfo' // info card: lands live in the Warchest, one per turn
  | 'playLand' // spotlight the Warchest Reserves pile (lands are never in hand)
  | 'manaInfo' // info card: what the land just played gives
  | 'playCreature' // spotlight a castable creature in hand
  | 'sickness' // info card: summoning sickness
  | 'inspectInfo' // info card: right-click / long-press inspect + keyword reminders
  | 'healInfo' // info card: marked damage wears off at Sunset
  | 'castRitual' // spotlight a Ritual (sorcery) in hand
  | 'ritualInfo' // info card: Ritual timing (your turn only)
  | 'castCharm' // spotlight a Charm (instant) in a response window
  | 'charmInfo' // info card: Charm timing (any time)
  | 'advance' // spotlight the smart button (pass / to-combat / next / hold)
  | 'selectAttacker' // spotlight an eligible attacker tile
  | 'confirmAttack' // spotlight the smart button to confirm the swing
  | 'attackInfo' // info card: attackers tap, so they can't block next turn
  | 'selectBlocker' // spotlight an eligible blocker tile
  | 'selectAttackerToBlock' // spotlight the incoming attacker tile
  | 'confirmBlock' // spotlight the smart button to confirm the block
  | 'wait' // opponent is acting — hide the coach mark
  | 'done'; // all beats taught — end the tutorial

export interface TutorialCueInput {
  isHumanTurn: boolean;
  awaitingKind: string;
  step: string;
  /**
   * A land drop is legally available right now. Derived from the legal-action
   * list rather than from the hand, so it reads the Warchest Reserves (the
   * `playLand` action carries a reserveIndex in reserve formats) AND the
   * per-turn drop allowance including any extra drops. It is deliberately the
   * only land signal here: a separate "drops remaining" field would let a
   * fixture express a state the engine cannot produce.
   */
  canPlayLand: boolean;
  hasCastableCreature: boolean;
  hasCastableRitual: boolean;
  hasCastableCharm: boolean;
  handHasCharm: boolean;
  myCreatureCount: number;
  eligibleAttackerCount: number;
  attackerSelected: boolean;
  pendingBlocker: boolean;
  hasLegalBlocker: boolean;
  blockAssigned: boolean;
  /** Instruction copy uses "Click" on desktop, "Tap" on touch. */
  isTouch: boolean;
  /** What the main button says right now ("To combat", "Skip combat"): a cue names the button on the screen. */
  buttonLabel: string;
  /** On the phone: the card or the Warchest is open, and the main button finishes the move ("Cast"). */
  moveOpen: boolean;
  goalShown: boolean;
  warchestInfoShown: boolean;
  manaInfoShown: boolean;
  sicknessShown: boolean;
  inspectShown: boolean;
  healInfoShown: boolean;
  attacked: boolean;
  attackInfoShown: boolean;
  blocked: boolean;
  ritualCast: boolean;
  ritualInfoShown: boolean;
  charmCast: boolean;
  charmInfoShown: boolean;
  /** Anti-stall backstop: end the tutorial gracefully if the line runs long. */
  safetyDone: boolean;
}

export interface TutorialCue {
  kind: TutorialCueKind;
  /** One concept per cue, in one or two short sentences (NN/g coach-mark guidance). */
  text: string;
}

export function tutorialCue(i: TutorialCueInput): TutorialCue {
  if ((i.charmCast && i.charmInfoShown) || i.safetyDone) return { kind: 'done', text: '' };
  if (!i.isHumanTurn) return { kind: 'wait', text: '' };
  if (!i.goalShown) return { kind: 'goal', text: 'Win by taking your opponent to 0 life.' };
  // Info cards fire the moment their spell resolves, whatever the phase.
  if (i.ritualCast && !i.ritualInfoShown)
    return { kind: 'ritualInfo', text: 'Rituals cast only on your own turn.' };
  // The attack lesson's follow-up, at the next window after the first attack.
  if (i.attacked && !i.attackInfoShown)
    return { kind: 'attackInfo', text: "Attackers tap. They can't block on your opponent's next turn." };
  // The block lesson's follow-up: marked damage is temporary. Fires at the
  // player's next window after they declare a block (combat has resolved).
  if (i.blocked && !i.healInfoShown)
    return { kind: 'healInfo', text: 'Combat wounds are not permanent. Creatures heal back to full at Sunset.' };
  if (i.charmCast && !i.charmInfoShown)
    return { kind: 'charmInfo', text: "Charm spells can be cast at any time, even on your opponent's turn." };
  const use = i.isTouch ? 'Tap' : 'Click';
  const press = `${use} ${i.buttonLabel}.`;

  switch (i.awaitingKind) {
    case 'main':
      // The Warchest lesson comes first because it is the format's spine: the
      // player has no lands in hand and nothing else makes sense until they
      // know where mana comes from.
      if (i.canPlayLand) {
        if (!i.warchestInfoShown)
          return {
            kind: 'warchestInfo',
            text: 'Your lands are not in your deck. They wait in your Warchest, and you take one every turn.',
          };
        return { kind: 'playLand', text: i.moveOpen ? press : `${use} your Warchest, then Play land.` };
      }
      if (!i.manaInfoShown) return { kind: 'manaInfo', text: 'Each land gives 1 mana every turn.' };
      if (i.myCreatureCount === 0 && i.hasCastableCreature) {
        // How to read the card, said while its face is on the screen: in the
        // desktop hand, or once the phone has opened it.
        const read = 'Bottom left is its mana cost. Bottom right is its Attack and Defense.';
        return {
          kind: 'playCreature',
          text: i.moveOpen ? `${read} ${press}` : i.isTouch ? 'Spend mana to play a creature.' : `${read} ${use} it to play it.`,
        };
      }
      if (i.myCreatureCount >= 1 && !i.sicknessShown)
        return { kind: 'sickness', text: "A new creature can't attack this turn." };
      // With the first creature on the board, teach how to read any card:
      // the inspect overlay is where keyword reminders (and more) live.
      if (i.sicknessShown && !i.inspectShown)
        return {
          kind: 'inspectInfo',
          text: i.isTouch
            ? 'Long-press a card and tap the preview to inspect it. Keywords are explained there.'
            : 'Right-click any card to inspect it. Keywords are explained there.',
        };
      if (!i.ritualCast && i.hasCastableRitual)
        return { kind: 'castRitual', text: i.moveOpen ? press : 'Cast this Ritual spell.' };
      // After the block lesson, keep mana open so the Charm can be cast at the
      // end of this turn (its instant-timing lesson).
      if (i.blocked && !i.charmCast && i.handHasCharm)
        return { kind: 'advance', text: `Save your mana for now. ${press}` };
      return { kind: 'advance', text: press };

    case 'declareAttackers':
      if (i.eligibleAttackerCount === 0) return { kind: 'advance', text: `Nothing can attack. ${press}` };
      if (!i.attackerSelected) return { kind: 'selectAttacker', text: `${use} a creature to attack.` };
      return { kind: 'confirmAttack', text: press };

    case 'declareBlockers':
      if (i.blockAssigned) return { kind: 'confirmBlock', text: press };
      if (!i.hasLegalBlocker) return { kind: 'advance', text: `Nothing can block. ${press}` };
      if (i.pendingBlocker) return { kind: 'selectAttackerToBlock', text: `Now ${use.toLowerCase()} the attacker.` };
      return { kind: 'selectBlocker', text: `${use} your creature to block.` };

    case 'endStepWindow':
      // The Charm lesson: cast it at the END of your own turn (after attacking).
      // The info card then teaches it could also be cast on the foe's turn.
      if (!i.charmCast && i.hasCastableCharm)
        return { kind: 'castCharm', text: i.moveOpen ? press : 'Cast this Charm spell.' };
      return { kind: 'advance', text: press };

    default:
      return { kind: 'advance', text: press };
  }
}
