import type { GameEvent } from './events';
import { DARLING_TAX_STEP } from '../config/rules';
import type { CardDb, CardEntry, CardInstance, GameState, Keyword, Permanent, PlayerId } from './types';
import { cardIdOf, def, isCardInstance, isType, isWornRigId, printedCardId, variantKeyOf } from './types';

export type Emit = (e: GameEvent) => void;
export type GraveyardEntry = (card: CardEntry, owner: PlayerId) => void;

/**
 * Zone-change primitives, deliberately trigger-free: callers (resolve, sba,
 * the effect interpreter) fire arrives/dies triggers themselves so this module
 * sits at the bottom of the import graph.
 *
 * Darlings replace only battlefield exits. A matching physical Darling returns
 * to its public zone after a destroy or sever and gains one tax step; destroy
 * still reports `died`, so its dies triggers fire normally. Battlefield recall
 * also returns it to the zone but adds no tax and is not a death. Moves from
 * non-battlefield zones (countered spells, discard, mill, graveyard sever, and
 * reclaim) use their ordinary destination and never pull a matching card back.
 */

export function enterBattlefield(
  state: GameState,
  db: CardDb,
  card: CardEntry,
  controller: PlayerId,
  emit: Emit,
  opts: {
    asToken?: boolean;
    attachedTo?: number;
    tapped?: boolean;
    plusOneCounters?: number;
    grantKeywords?: Keyword[];
    variantKey?: string | null;
  } = {},
): Permanent {
  const cardId = cardIdOf(card);
  const d = def(db, card);
  const iid = state.nextIid++;
  const instanceId = isCardInstance(card)
    ? card.instanceId
    : state.nextInstanceId !== undefined
      ? state.nextInstanceId++
      : iid;
  const isToken = opts.asToken === true || d.token === true;
  const perm: Permanent = {
    iid,
    instanceId,
    cardId,
    variantKey: opts.variantKey === undefined ? variantKeyOf(card) : opts.variantKey,
    ...(isToken ? { isToken: true } : {}),
    owner: controller,
    controller,
    tapped: opts.tapped ?? d.entersTapped ?? false,
    enteredThisTurn: true,
    damage: 0,
    deathtouched: false,
    severBranded: false,
    attachments: [],
    attachedTo: opts.attachedTo,
    // Salvage Marks are how the creature arrives, like Tithe's: nothing marks it.
    plusOneCounters: isType(d, 'creature') ? (opts.plusOneCounters ?? 0) + (d.salvage ?? 0) : 0,
    untilEotMods: [],
    ...(opts.grantKeywords?.length ? { grantedKeywords: [...opts.grantKeywords] } : {}),
  };
  state.battlefield.push(perm);
  if (opts.attachedTo !== undefined) {
    const host = state.battlefield.find((p) => p.iid === opts.attachedTo);
    if (!host) throw new Error(`enterBattlefield: missing attachment host ${opts.attachedTo}`);
    host.attachments.push(perm.iid);
  }
  emit(
    isToken
      ? { e: 'tokenCreated', perm: structuredClone(perm) }
      : { e: 'permanentEntered', perm: structuredClone(perm) },
  );
  return perm;
}

function detachFromHost(state: GameState, perm: Permanent): void {
  if (perm.attachedTo === undefined) return;
  const host = state.battlefield.find((p) => p.iid === perm.attachedTo);
  if (host) host.attachments = host.attachments.filter((iid) => iid !== perm.iid);
}

/** Remove a permanent's attachment pointer while keeping it on the battlefield. */
export function unlinkPermanent(state: GameState, perm: Permanent): number | undefined {
  const previousHost = perm.attachedTo;
  if (previousHost === undefined) return undefined;
  detachFromHost(state, perm);
  delete perm.attachedTo;
  return previousHost;
}

/** Move a live attachment to a live host. Validation remains the caller's job. */
export function attachPermanent(state: GameState, perm: Permanent, host: Permanent): number | undefined {
  const previousHost = unlinkPermanent(state, perm);
  perm.attachedTo = host.iid;
  if (!host.attachments.includes(perm.iid)) host.attachments.push(perm.iid);
  return previousHost;
}

/** Is this permanent a rig another creature is wearing (2.2, src/engine/rigs.ts)? */
export function isWornRig(perm: Permanent): boolean {
  return isWornRigId(perm.cardId);
}

/**
 * The rigs `wearer` had on stay on the battlefield as creatures again. Called
 * as the wearer leaves, before anything triggers, and when it is itself put on
 * another creature.
 */
export function releaseRigsFrom(state: GameState, wearer: Permanent, emit: Emit): void {
  for (const rig of state.battlefield) {
    if (rig.attachedTo !== wearer.iid || !isWornRig(rig)) continue;
    unlinkPermanent(state, rig);
    rig.cardId = printedCardId(rig.cardId);
    emit({ e: 'rigReleased', rigIid: rig.iid, hostIid: wearer.iid, cardId: rig.cardId, controller: rig.controller });
  }
}

function basicReturnsToReserve(state: GameState, db: CardDb, perm: Permanent): boolean {
  const d = def(db, perm.cardId);
  return (
    state.players[perm.owner].landReserve !== undefined &&
    d.types.includes('land') &&
    (d.supertypes?.includes('basic') ?? false)
  );
}

function isDarlingPermanent(state: GameState, perm: Permanent): boolean {
  const owner = state.players[perm.owner];
  return owner.darlingZone !== undefined && owner.darlingInstanceId === perm.instanceId;
}

/** Runtime token identity, with a definition fallback for legacy hand-built snapshots. */
export function isTokenPermanent(db: CardDb, perm: Permanent): boolean {
  return perm.isToken === true || (perm.isToken === undefined && def(db, perm.cardId).token === true);
}

function returnDarlingToZone(
  state: GameState,
  perm: Permanent,
  emit: Emit,
  reason: 'died' | 'severed' | 'recalled',
): void {
  pushMovedCard(state, perm, 'darlingZone');
  const owner = state.players[perm.owner];
  if (reason !== 'recalled') owner.darlingTax = (owner.darlingTax ?? 0) + DARLING_TAX_STEP;
  emit({ e: 'darlingReturned', player: perm.owner, cardId: printedCardId(perm.cardId), tax: owner.darlingTax ?? 0, reason });
}

/** Whether a destroy exit is a real death for triggers and accounting. */
export function firesDiesForDestroy(state: GameState, db: CardDb, perm: Permanent): boolean {
  return !perm.severBranded && !basicReturnsToReserve(state, db, perm);
}

const deathHistoryByDb = new WeakMap<CardDb, boolean>();

/** Keep legacy snapshots unchanged when the card pool never reads death history. */
function tracksCreatureDeaths(db: CardDb): boolean {
  const cached = deathHistoryByDb.get(db);
  if (cached !== undefined) return cached;
  const enabled = Object.values(db).some((card) => card.abilities?.some(
    (ability) => ability.condition === 'creatureDiedThisTurn',
  ));
  deathHistoryByDb.set(db, enabled);
  return enabled;
}

/** Battlefield → owner's graveyard (tokens evaporate). Returns true if it died. */
export function destroyPermanent(
  state: GameState,
  db: CardDb,
  perm: Permanent,
  emit: Emit,
  onGraveyardEntry?: GraveyardEntry,
): boolean {
  const idx = state.battlefield.findIndex((p) => p.iid === perm.iid);
  if (idx < 0) return false;
  if (perm.severBranded) return severPermanent(state, db, perm, emit, onGraveyardEntry);
  if (firesDiesForDestroy(state, db, perm) && isType(def(db, perm.cardId), 'creature') && tracksCreatureDeaths(db)) {
    state.creatureDiedThisTurn = true;
  }
  state.battlefield.splice(idx, 1);
  detachFromHost(state, perm);
  releaseRigsFrom(state, perm, emit);
  const isToken = isTokenPermanent(db, perm);
  if (!isToken && isDarlingPermanent(state, perm)) returnDarlingToZone(state, perm, emit, 'died');
  else if (!isToken) {
    const zone = basicReturnsToReserve(state, db, perm) ? 'landReserve' : 'graveyard';
    const card = pushMovedCard(state, perm, zone);
    if (zone === 'graveyard') onGraveyardEntry?.(card, perm.owner);
  }
  releaseUnder(state, perm, emit, onGraveyardEntry);
  if (firesDiesForDestroy(state, db, perm)) {
    emit({ e: 'died', iid: perm.iid, cardId: perm.cardId, owner: perm.owner });
  }
  return true;
}

/** Battlefield → owner's severed zone (tokens evaporate). This is not a death. */
export function severPermanent(
  state: GameState,
  db: CardDb,
  perm: Permanent,
  emit: Emit,
  onGraveyardEntry?: GraveyardEntry,
): boolean {
  const idx = state.battlefield.findIndex((p) => p.iid === perm.iid);
  if (idx < 0) return false;
  state.battlefield.splice(idx, 1);
  detachFromHost(state, perm);
  releaseRigsFrom(state, perm, emit);
  const isToken = isTokenPermanent(db, perm);
  if (!isToken && isDarlingPermanent(state, perm)) returnDarlingToZone(state, perm, emit, 'severed');
  else if (!isToken) pushMovedCard(state, perm, 'severed');
  releaseUnder(state, perm, emit, onGraveyardEntry);
  emit({
    e: 'severed',
    player: perm.owner,
    cardId: perm.cardId,
    from: 'battlefield',
    iid: perm.iid,
  });
  return true;
}

/** Battlefield → owner's hand (tokens evaporate). This is a recall, not a death trigger. */
export function recallPermanent(
  state: GameState,
  db: CardDb,
  perm: Permanent,
  emit: Emit,
  onGraveyardEntry?: GraveyardEntry,
): boolean {
  const idx = state.battlefield.findIndex((p) => p.iid === perm.iid);
  if (idx < 0) return false;
  state.battlefield.splice(idx, 1);
  detachFromHost(state, perm);
  releaseRigsFrom(state, perm, emit);
  const d = def(db, perm.cardId);
  const isToken = isTokenPermanent(db, perm);
  const basicToReserve = basicReturnsToReserve(state, db, perm);
  const darlingToZone = isDarlingPermanent(state, perm);
  if (!isToken && darlingToZone) {
    returnDarlingToZone(state, perm, emit, 'recalled');
    emit({ e: 'cardsBottomed', player: perm.owner, count: 0 }); // no dedicated event; UI resyncs
  } else if (!isToken) {
    const toReserve = state.players[perm.owner].landReserve !== undefined && d.types.includes('land');
    pushMovedCard(state, perm, toReserve ? 'landReserve' : 'hand');
    emit({ e: 'cardsBottomed', player: perm.owner, count: 0 }); // no dedicated event; UI resyncs
  }
  releaseUnder(state, perm, emit, onGraveyardEntry);
  if (!basicToReserve && !darlingToZone) {
    emit({ e: 'recalled', iid: perm.iid, cardId: perm.cardId, owner: perm.owner, ...(isToken ? { token: true as const } : {}) });
  }
  return true;
}

/**
 * Promote (2.3): `next` takes `base`'s place on the battlefield. Everything on
 * the creature stays on it: Marks, damage, attachments, effects until Sunset
 * and whether it is ready. The base is neither dead nor severed, so nothing
 * triggers for it. Its card goes underneath `next`; a token leaves none.
 */
export function promotePermanent(
  state: GameState,
  db: CardDb,
  base: Permanent,
  next: Permanent,
  emit: Emit,
): void {
  next.plusOneCounters += base.plusOneCounters;
  next.tapped = base.tapped;
  next.enteredThisTurn = base.enteredThisTurn;
  next.damage = base.damage;
  next.deathtouched = base.deathtouched;
  next.severBranded = base.severBranded;
  next.untilEotMods = base.untilEotMods;
  if (base.grantedKeywords) next.grantedKeywords = [...new Set([...base.grantedKeywords, ...(next.grantedKeywords ?? [])])];
  if (base.combatDamagePrevented) next.combatDamagePrevented = true;
  for (const worn of state.battlefield.filter((perm) => perm.attachedTo === base.iid)) attachPermanent(state, worn, next);
  // The same spot on the board too, not the newest one.
  state.battlefield.splice(state.battlefield.indexOf(next), 1);
  state.battlefield.splice(state.battlefield.indexOf(base), 1, next);
  const under = [...(base.under ?? []), ...(isTokenPermanent(db, base) ? [] : [{
    ...(base.instanceId === undefined ? {} : { instanceId: base.instanceId }),
    cardId: printedCardId(base.cardId), variantKey: base.variantKey ?? null, owner: base.owner,
  }])];
  if (under.length > 0) next.under = under;
  emit({ e: 'promoted', iid: next.iid, cardId: next.cardId, fromIid: base.iid, fromCardId: base.cardId, controller: next.controller });
}

/**
 * The cards under a Promoted creature leave with it, whichever way it goes:
 * each to its owner's graveyard, without having died. A Darling returns to its
 * zone instead, with no tax, as on a recall.
 */
function releaseUnder(state: GameState, perm: Permanent, emit: Emit, onGraveyardEntry?: GraveyardEntry): void {
  for (const card of perm.under ?? []) {
    const owner = state.players[card.owner];
    const moved: Permanent = { ...perm, ...card, iid: card.instanceId ?? perm.iid };
    if (owner.darlingZone !== undefined && owner.darlingInstanceId === card.instanceId) {
      returnDarlingToZone(state, moved, emit, 'recalled');
    } else {
      const entry = pushMovedCard(state, moved, 'graveyard');
      emit({ e: 'underReleased', iid: perm.iid, cardId: card.cardId, owner: card.owner });
      onGraveyardEntry?.(entry, card.owner);
    }
  }
}

/** Preserve legacy string fixtures while keeping every Game-created move physical. */
function pushMovedCard(
  state: GameState,
  perm: Permanent,
  zone: 'hand' | 'graveyard' | 'severed' | 'landReserve' | 'darlingZone',
): CardEntry {
  // A worn rig leaves as the card it is printed as.
  const cardId = printedCardId(perm.cardId);
  const card: CardEntry =
    state.nextInstanceId === undefined
      ? cardId
      : ({
          instanceId: perm.instanceId ?? perm.iid,
          cardId,
          variantKey: perm.variantKey ?? null,
        } satisfies CardInstance);
  if (zone === 'landReserve') {
    (state.players[perm.owner].landReserve ??= []).push(card);
  } else if (zone === 'darlingZone') {
    state.players[perm.owner].darlingZone = card;
  } else {
    // Battlefield -> selected zone; a graveyard entry here never enables
    // Whispers. Reconstruct identity without any prior graveyard marker.
    state.players[perm.owner][zone].push(card);
  }
  return card;
}
