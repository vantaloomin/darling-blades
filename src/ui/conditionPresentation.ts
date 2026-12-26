/**
 * Condition chips on the duel's hand (2.2): a card whose text reads the board
 * says whether that reading holds right now, by a mark and a word, never by
 * colour alone. The verdict is the engine's own `conditionSatisfied`, never
 * recomputed here; a Mark condition shows its count ("3/4 Marked")
 * instead of a yes or no, and so do Full Steam and a card that reads several Pearls.
 *
 * Left out on purpose: Sworn (swornPresentation.ts has its chip), the Mandate
 * (its seal and care rows show who holds it), turn history ("a creature died
 * this turn": the board cannot show it ahead), and target branches ("if it is
 * Marked": no target exists in hand).
 * Phaser-free; DuelScene and DuelPhoneChrome draw the chip.
 */
import { RULES } from '../config/rules';
import { conditionSatisfied } from '../engine/effects/EffectInterpreter';
import { fullSteamCount } from '../engine/fullSteam';
import { controlsPearl } from '../engine/pearls';
import { def, isType, type AbilityDef, type CardDb, type CardDef, type GameState, type PearlKind, type PlayerId } from '../engine/types';

/** What every hand chip carries; SwornChip fits it. */
export interface HandConditionChip {
  active: boolean;
  label: string;
}

type Condition = NonNullable<AbilityDef['condition']>;

const SKIPPED: ReadonlySet<string> = new Set([
  'swornActive', 'youHoldMandate', 'youDontHoldMandate', 'youGainedLifeThisTurn', 'creatureDiedThisTurn',
]);

/** The first board-state condition the card prints that this chip covers. */
export function chipCondition(card: CardDef): Condition | null {
  for (const ab of card.abilities ?? []) {
    for (const c of [ab.condition, ab.static?.condition]) {
      if (c === undefined) continue;
      if (typeof c === 'string' && SKIPPED.has(c)) continue;
      return c;
    }
  }
  return null;
}

function markedCreatures(state: GameState, db: CardDb, controller: PlayerId): number {
  return state.battlefield.filter((p) =>
    p.controller === controller && p.plusOneCounters > 0 && isType(def(db, p.cardId), 'creature')).length;
}

/**
 * The chip for a card in `controller`'s hand, or null when the card prints no
 * condition this covers. In hand there is no source permanent, so "another
 * Dinokin" counts every Dinokin you control: the same answer the arrival line
 * gives once the card itself is on the battlefield and excluded.
 */
export function conditionChip(
  card: CardDef, state: GameState, db: CardDb, controller: PlayerId,
): HandConditionChip | null {
  const c = chipCondition(card);
  if (c === null) return null;
  const active = conditionSatisfied(state, db, controller, c);
  const kinds = pearlKindsRead(card);
  if (kinds.length > 1) {
    const held = kinds.filter((pearl) => controlsPearl(state.battlefield, db, controller, pearl)).length;
    return { active: held === kinds.length, label: `${held}/${kinds.length} Pearls` };
  }
  if (c === 'fullSteam') {
    const held = Math.min(fullSteamCount(state.battlefield, db, controller), RULES.fullSteamArtifacts);
    return { active, label: `${held}/${RULES.fullSteamArtifacts} artifacts` };
  }
  const need = c === 'controlMarked' ? 1 : typeof c === 'object' && c.kind === 'markedThreshold' ? c.n : null;
  if (need !== null) {
    return { active, label: `${Math.min(markedCreatures(state, db, controller), need)}/${need} Marked` };
  }
  const noun = conditionNoun(c);
  return noun === null ? null : { active, label: `${noun} ${active ? 'on' : 'off'}` };
}

/** The kinds of Pearl the card asks for one by one (the Festival Dragon has a line for each of the five). */
function pearlKindsRead(card: CardDef): PearlKind[] {
  const kinds = (card.abilities ?? []).flatMap((ab) => [ab.condition, ab.static?.condition])
    .flatMap((c) => (typeof c === 'object' && c.kind === 'controlsPearl' ? [c.pearl] : []));
  return [...new Set(kinds)];
}

/** What has to be on your side of the board, in the card's own word for it. */
function conditionNoun(c: Condition): string | null {
  if (c === 'questActive') return 'Quest';
  if (c === 'hoard') return 'Hoard';
  if (typeof c !== 'object') return null;
  if (c.kind === 'controlsOther') return c.subtype;
  return c.kind === 'controlsPearl' ? `${c.pearl} Pearl` : null;
}
