import { controlsPearl, isPearl, pearlKindOf } from '../engine/pearls';
import { getEffectiveStats } from '../engine/statics';
import type { AbilityDef, CardDb, CardDef, EffectOp, Keyword, Permanent, PlayerId } from '../engine/types';
import { activatedAbilitiesOf, def, isType } from '../engine/types';

/**
 * How the brains price Pearls (2.1). Everything here reads the public board, in
 * the units of `value.ts`, where drawing a card is 1.25.
 */

/** A Pearl about to be made, before it has a board to be spent on. */
export const PEARL_GAIN = 1.5;
/** A duplicate is sold for one life, at the value layer's rate for life. */
export const PEARL_DUPLICATE_GAIN = 0.35;
/** The least a Pearl must buy to be spent: a scratch on a creature that heals at Sunset does not. */
export const PEARL_SPEND_FLOOR = 1;
/** A Hoard bonus lasts until the Pearl goes, so losing it costs more than its size on this turn's board. */
export const HOARD_HOLD_WEIGHT = 1.5;
/** A Hoard trigger pays again on later turns: losing it costs this many firings. */
export const HOARD_TRIGGER_FIRINGS = 2;
/** A Pearl on the board, as a share of its best use: it still costs mana and a turn's wait. */
export const PEARL_BOARD_SHARE = 0.6;

/** An artifact that does nothing but its Duty, and severs itself to do it: every Pearl, and cards built like one. */
export function isOneUse(card: CardDef): boolean {
  return card.types.length === 1 && isType(card, 'artifact') && !card.abilities?.length && !card.manaAbility &&
    activatedAbilitiesOf(card).some((ability) => ability.ops.some((op) => op.op === 'severSelf'));
}

/** What `player` gains when this op makes Pearls, or undefined when it makes something else. */
export function pearlTokenGain(battlefield: readonly Permanent[], db: CardDb, player: PlayerId, op: EffectOp): number | undefined {
  if (op.op !== 'createToken') return undefined;
  // Read off the database: a hypothetical pool may not carry the token at all.
  const token = db[op.token];
  if (!token || !isPearl(token)) return undefined;
  const held = controlsPearl(battlefield, db, player, pearlKindOf(token));
  return held ? op.count * PEARL_DUPLICATE_GAIN : PEARL_GAIN + (op.count - 1) * PEARL_DUPLICATE_GAIN;
}

/** What Plunder gives this creature's controller when it connects; 0 without Plunder. */
export function plunderValue(battlefield: readonly Permanent[], db: CardDb, perm: Permanent): number {
  let value = 0;
  for (const ability of def(db, perm.cardId).abilities ?? []) {
    if (ability.when !== 'combatDamageToPlayer') continue;
    for (const op of ability.ops ?? []) value += pearlTokenGain(battlefield, db, perm.controller, op) ?? 0;
  }
  return value;
}

function readsPearls(condition: AbilityDef['condition']): boolean {
  return condition === 'hoard' || typeof condition === 'object' && condition.kind === 'controlsPearl';
}

/**
 * What its controller's own cards lose when this Pearl leaves: the stats and
 * keywords its creatures drop, and `triggerValue` for each other ability that
 * stops working. 0 when another Pearl keeps every one of them on.
 */
export function pearlHoldValue(
  battlefield: readonly Permanent[], db: CardDb, pearl: Permanent,
  keywordValue: (keywords: ReadonlySet<Keyword>, attack: number) => number,
  triggerValue: (ability: AbilityDef) => number,
): number {
  const mine = battlefield.filter((perm) => perm.controller === pearl.controller && perm.iid !== pearl.iid);
  const readers = mine.filter((perm) => (def(db, perm.cardId).abilities ?? []).some((ability) =>
    readsPearls(ability.condition ?? ability.static?.condition)));
  if (readers.length === 0) return 0;
  const after = battlefield.filter((perm) => perm.iid !== pearl.iid);
  let lost = 0;
  for (const perm of mine) {
    if (!isType(def(db, perm.cardId), 'creature')) continue;
    const now = getEffectiveStats(battlefield, db, perm.iid);
    const then = getEffectiveStats(after, db, perm.iid);
    lost += (now.attack + now.defense - then.attack - then.defense) / 2 +
      keywordValue(now.keywords, now.attack) - keywordValue(then.keywords, then.attack);
  }
  const on = (board: readonly Permanent[], condition: AbilityDef['condition']): boolean =>
    controlsPearl(board, db, pearl.controller,
      typeof condition === 'object' && condition.kind === 'controlsPearl' ? condition.pearl : undefined);
  for (const perm of readers) {
    for (const ability of def(db, perm.cardId).abilities ?? []) {
      if (ability.when === 'static' || ability.when === 'arrives' || ability.when === 'spell' || !readsPearls(ability.condition)) continue;
      if (on(battlefield, ability.condition) && !on(after, ability.condition)) lost += HOARD_TRIGGER_FIRINGS * triggerValue(ability);
    }
  }
  return lost;
}
