import { isFullSteam, fullSteamCount } from '../engine/fullSteam';
import { isPearl } from '../engine/pearls';
import type { AbilityDef, CardDb, CardDef, Keyword, Permanent, PlayerId } from '../engine/types';
import { def, isType } from '../engine/types';
import { RULES } from '../config/rules';

/**
 * How the brains price Full Steam and Salvage (2.2). Everything here reads the
 * public board, in the units of `value.ts`. Rigs are in `rigPolicy.ts`.
 */

/** A Full Steam trigger pays again on later turns: being on is worth this many firings. */
const STEAM_TRIGGER_FIRINGS = 2;
/** What the first or second artifact of three is worth, as a share of the bonus it leads to. */
const STEAM_PROGRESS_SHARE = 0.3;
/** What a Mark is worth to its controller after Salvage has moved it. */
const SALVAGED_MARK_VALUE = 0.8;

interface Pricing {
  keywords: (keywords: readonly Keyword[], attack: number) => number;
  trigger: (ability: AbilityDef) => number;
}

const countsForSteam = (d: CardDef): boolean => isType(d, 'artifact') && !isPearl(d);

function steamLines(d: CardDef): AbilityDef[] {
  return (d.abilities ?? []).filter((ab) => (ab.condition ?? ab.static?.condition) === 'fullSteam');
}

/** What one card's Full Steam lines are worth to `player` while they are on. */
function steamWorth(
  battlefield: readonly Permanent[], db: CardDb, player: PlayerId, d: CardDef, iid: number, price: Pricing,
): number {
  let worth = 0;
  for (const ab of steamLines(d)) {
    const st = ab.static;
    if (!st) {
      if (ab.when !== 'spell' && ab.when !== 'arrives') worth += STEAM_TRIGGER_FIRINGS * price.trigger(ab);
      continue;
    }
    const bonus = (attack: number): number =>
      ((st.p ?? 0) + (st.t ?? 0)) / 2 + price.keywords(st.grantKeywords ?? [], attack + (st.p ?? 0));
    if (st.scope === 'self') worth += bonus(d.attack ?? 0);
    if (st.scope !== 'filter' || st.filter?.who === 'opponent') continue;
    for (const perm of battlefield) {
      const body = def(db, perm.cardId);
      if (perm.controller !== player || !isType(body, 'creature') || st.filter?.other && perm.iid === iid ||
        st.filter?.subtype && !body.subtypes.includes(st.filter.subtype)) continue;
      worth += bonus(body.attack ?? 0);
    }
  }
  return worth;
}

function boardSteamWorth(battlefield: readonly Permanent[], db: CardDb, player: PlayerId, price: Pricing, except?: number): number {
  let worth = 0;
  for (const perm of battlefield) {
    if (perm.controller !== player || perm.iid === except) continue;
    worth += steamWorth(battlefield, db, player, def(db, perm.cardId), perm.iid, price);
  }
  return worth;
}

/**
 * What casting this card does for `player`'s Full Steam: the lines it turns on
 * by being (or making) the artifact that reaches the count, a share of them
 * when it only gets closer, and its own lines when they will be on.
 */
export function steamCastGain(
  battlefield: readonly Permanent[], db: CardDb, player: PlayerId, card: CardDef, price: Pricing,
): number {
  const permanent = isType(card, 'creature') || isType(card, 'artifact') || isType(card, 'enchantment');
  let added = permanent && countsForSteam(card) ? 1 : 0;
  for (const ab of card.abilities ?? []) {
    if (ab.when !== 'arrives' && ab.when !== 'spell') continue;
    for (const op of ab.ops ?? []) {
      if (op.op === 'createToken' && op.for === undefined && db[op.token] && countsForSteam(db[op.token])) added += op.count;
    }
  }
  const own = permanent ? steamWorth(battlefield, db, player, card, -1, price) : 0;
  if (added === 0 && own === 0) return 0;
  const before = fullSteamCount(battlefield, db, player);
  const reached = before + added >= RULES.fullSteamArtifacts;
  let gain = reached ? own : 0;
  if (added > 0 && before < RULES.fullSteamArtifacts) {
    gain += boardSteamWorth(battlefield, db, player, price) *
      (reached ? 1 : STEAM_PROGRESS_SHARE * added / (RULES.fullSteamArtifacts - before));
  }
  return gain;
}

/** What `perm`'s controller loses besides it when it is the artifact keeping Full Steam on. */
export function steamLossOf(battlefield: readonly Permanent[], db: CardDb, perm: Permanent, price: Pricing): number {
  if (!countsForSteam(def(db, perm.cardId)) || !isFullSteam(battlefield, db, perm.controller) ||
    fullSteamCount(battlefield, db, perm.controller) > RULES.fullSteamArtifacts) return 0;
  return boardSteamWorth(battlefield, db, perm.controller, price, perm.iid);
}

/** What Salvage hands on when this creature dies, so killing it takes that much less. 0 with nobody to take the Marks. */
export function salvageKept(battlefield: readonly Permanent[], db: CardDb, perm: Permanent): number {
  if (perm.plusOneCounters <= 0 || !def(db, perm.cardId).salvage) return 0;
  const heir = battlefield.some((other) => {
    if (other.controller !== perm.controller || other.iid === perm.iid) return false;
    const d = def(db, other.cardId);
    return isType(d, 'artifact') && isType(d, 'creature');
  });
  return heir ? SALVAGED_MARK_VALUE * perm.plusOneCounters : 0;
}
