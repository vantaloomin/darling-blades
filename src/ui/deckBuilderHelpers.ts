import type { SuggestRequest, SuggestResult } from '../meta/deckTutor/suggest';
import type { DeckStatusMessage } from './deckPanePresentation';
import type { DeckCodeContents, DeckCodeDeck } from '../meta/DeckCode';
import type { DeckIssue } from '../meta/DeckStorage';
import { CLASSIC_RETIRED_ISSUE, deckRepairNoticeFingerprint } from '../meta/deckRepair';
import { DARLINGS_DECK_SIZE, LAND_RESERVE_SIZE, MAX_DUAL_LANDS, WARCHEST_DECK_SIZE } from '../meta/warchest';
import type { SavedDeck } from '../meta/SaveManager';

export type BuilderFormat = NonNullable<SavedDeck['format']>;

// Standard (the warchest format id) leads every format offer; Darlings is the
// specialty format (owner order, 2026-08-18).
const ALL_BUILDER_FORMATS: readonly BuilderFormat[] = ['constructed', 'warchest', 'darlings'];

/**
 * The format choices the builder may expose for this release.
 *
 * After classic retirement Constructed leaves this list, so no NEW deck can be
 * built classic and no deck can be switched back to it. An existing classic
 * deck keeps its persisted format and stays openable; the two remaining
 * buttons are its conversion affordance.
 */
export function offeredBuilderFormats(
  reserveFormatsEnabled: boolean,
  classicRetired: boolean,
): BuilderFormat[] {
  if (!reserveFormatsEnabled) return ['constructed'];
  return classicRetired
    ? ALL_BUILDER_FORMATS.filter((format) => format !== 'constructed')
    : [...ALL_BUILDER_FORMATS];
}

/**
 * The format a builder with no saved deck drafts in: the first offered format,
 * the same one the New Deck prompt leads with. A deckless builder (every deck
 * deleted) used to fall back to Constructed unconditionally, which after
 * classic retirement drafted a deck that could never be saved, under a red
 * "Classic" label, while the format tabs answered "Save your deck first".
 */
export function newDeckFormat(reserveFormatsEnabled: boolean, classicRetired: boolean): BuilderFormat {
  return offeredBuilderFormats(reserveFormatsEnabled, classicRetired)[0] ?? 'constructed';
}

/**
 * Every offered format is a live conversion tab. The former identity-tab rule
 * (Darlings visible only on Darlings decks, 2026-08-17) made conversion
 * one-way: switching a Darlings deck to Warchest deleted the only way back.
 * Owner reversal 2026-08-18: the Format row offers both directions, and the
 * highlighted tab doubles as the deck's format indicator while editing.
 */
export function visibleBuilderFormatTabs(offered: readonly BuilderFormat[]): BuilderFormat[] {
  return [...offered];
}

// showsSpellListInDeckPanel was deleted 2026-08-18: Warchest's land-only rule
// (owner, 2026-08-17) moved into the pane's Warchest view when the
// Cards / Warchest toggle landed, so every format's Cards view now shows the
// editable spell list and the gate is the pane mode alone.

/** Compact deterministic copy; the picker shows the full land name on tap. */
export function reserveLandChipLabel(slot: number, name: string, maxCharacters = 10): string {
  const prefix = `${slot} `;
  const available = Math.max(1, maxCharacters - prefix.length);
  const compactName = name.length <= available
    ? name
    : available === 1
      ? '…'
      : `${name.slice(0, available - 1).trimEnd()}…`;
  return prefix + compactName;
}

/** Reserve-format metadata is hidden along with its player-facing UI. */
export function isReserveFormat(format: string | null | undefined): format is 'darlings' | 'warchest' {
  return format === 'darlings' || format === 'warchest';
}

export function isSavedDeckVisible(
  deck: Pick<SavedDeck, 'format'>,
  reserveFormatsEnabled: boolean,
): boolean {
  return reserveFormatsEnabled || !isReserveFormat(deck.format);
}

export function visibleSavedDecks(
  decks: readonly SavedDeck[],
  reserveFormatsEnabled: boolean,
): SavedDeck[] {
  return decks.filter((deck) => isSavedDeckVisible(deck, reserveFormatsEnabled));
}

/**
 * Keep a stale reserve-format active id lossless while giving UI consumers a
 * constructed deck, or null when no visible deck exists.
 */
export function activeVisibleSavedDeck(
  decks: readonly SavedDeck[],
  activeDeckId: string | null,
  reserveFormatsEnabled: boolean,
): SavedDeck | null {
  const active = decks.find((deck) => deck.id === activeDeckId) ?? null;
  if (active && isSavedDeckVisible(active, reserveFormatsEnabled)) return active;
  if (active && !reserveFormatsEnabled) {
    return decks.find((deck) => isSavedDeckVisible(deck, false)) ?? null;
  }
  return active;
}

/** Replays keep their persisted shape, but hidden reserve matches leave the UI list. */
export function isReplayVisible(
  replay: { format?: string },
  reserveFormatsEnabled: boolean,
): boolean {
  return reserveFormatsEnabled || !isReserveFormat(replay.format);
}

/** Normalize a saved format for a scene that only receives visible decks. */
export function builderFormatForDeck(
  deck: Pick<SavedDeck, 'format'> | null,
  reserveFormatsEnabled: boolean,
): BuilderFormat {
  return reserveFormatsEnabled && isReserveFormat(deck?.format)
    ? deck.format
    : 'constructed';
}

export const WARCHEST_RULES_COPY =
  'Your deck is 40 spells and you open with 5 cards. Build your Warchest: 10 lands, up to 5 dual lands. Each turn you move one land from your Warchest Reserves into your Active Warchest. Dual lands arrive tapped. If a dual land is destroyed it is gone; destroyed basic lands return to your Reserves.';

export const DARLINGS_RULES_COPY =
  'Choose your Darling. She waits in her own zone, ready when you call. Build a 79-card deck in her colors, one copy of each card, and a Warchest of 10 lands. You open with 5 cards. Each time she falls, her next call costs 2 more.';

/** The Warchest tab's own line: what the ten slots take, and nothing about the deck. */
export const WARCHEST_TAB_COPY = `${LAND_RESERVE_SIZE} lands, up to ${MAX_DUAL_LANDS} dual lands. Dual lands arrive tapped.`;

/**
 * Player-facing format names. The warchest FORMAT reads as "Standard" (owner,
 * 2026-08-18): it is the normal way to build a deck now, and "Warchest" stays
 * the name of the land system every deck carries (Reserves, the builder's
 * Warchest view), so the two words stop competing.
 */
export function formatLabel(format: BuilderFormat): string {
  if (format === 'darlings') return 'Darlings';
  if (format === 'warchest') return 'Standard';
  return 'Constructed';
}

export function formatDeckSize(format: BuilderFormat): number {
  if (format === 'darlings') return DARLINGS_DECK_SIZE;
  if (format === 'warchest') return WARCHEST_DECK_SIZE;
  return 60;
}

export function formatRulesCopy(format: BuilderFormat): string | null {
  if (format === 'darlings') return DARLINGS_RULES_COPY;
  if (format === 'warchest') return WARCHEST_RULES_COPY;
  return null;
}

/**
 * Why a saved deck that cannot be played can't be. Since an unfinished deck
 * can be saved (owner ruling D10), `deckHealth` blocks decks the player is
 * still building as well as decks a rules change broke, and its issues carry
 * only messages. The deck's own counts tell the two apart: a deck off its
 * format's card count, with a Warchest still being filled, or a Darlings deck
 * with no Darling is unfinished. A blocked deck complete by those counts, or a
 * retired Constructed deck, needs repair.
 */
export type DeckBlockKind = 'unfinished' | 'repair';

export function deckBlockKind(
  deck: Pick<SavedDeck, 'format' | 'cards' | 'landReserve' | 'darlingId'>,
  blocked: boolean,
  classicRetired: boolean,
): DeckBlockKind | null {
  if (!blocked) return null;
  const format: BuilderFormat = isReserveFormat(deck.format) ? deck.format : 'constructed';
  if (format === 'constructed' && classicRetired) return 'repair';
  const warchestShort = format !== 'constructed' && (deck.landReserve?.length ?? 0) < LAND_RESERVE_SIZE;
  const unfinished = deck.cards.length !== formatDeckSize(format)
    || warchestShort
    || (format === 'darlings' && !deck.darlingId);
  return unfinished ? 'unfinished' : 'repair';
}

/** The one row label every deck list shows for a deck that cannot be played. */
export function deckBlockLabel(kind: DeckBlockKind): string {
  return kind === 'unfinished' ? 'Not playable yet' : 'Needs repair';
}

/**
 * Which formats the Tower accepts. Before classic retirement the Gauntlet was
 * classic-only and both reserve formats were Practice-only. Retirement makes
 * Warchest the Tower's format (every avatar fields a validated `reserveDeck`);
 * Darlings stays Practice-only, because the curated Darlings rival ladder is
 * explicitly not promised for 1.6 (plan-1.6.md non-goals).
 */
export function formatGauntletUnavailableCopy(
  format: BuilderFormat,
  classicRetired: boolean,
): string | null {
  if (format === 'darlings') return 'Darlings decks are available in Practice only.';
  if (format === 'warchest') return classicRetired ? null : 'Warchest decks are available in Practice only.';
  return null;
}

export interface DeckBuilderWorkingState {
  cards: readonly string[];
  variantPins: readonly (string | null)[];
  landReserve: readonly string[];
  heroCardId: string | null;
  darlingId?: string | null;
  format?: SavedDeck['format'];
}

/**
 * The last-saved state of the deck being edited: everything "Leave without
 * Saving" puts back, format included (a format switch writes the saved record
 * at once, so without it the exit prompt's promise was false). It carries the
 * deck's id so a restore can only ever land on the deck it was taken from.
 */
export type DeckBaseline = Pick<
  SavedDeck,
  'id' | 'format' | 'cards' | 'variantPins' | 'landReserve' | 'heroCardId' | 'darlingId'
>;

export function deckBaseline(deck: SavedDeck | null | undefined): DeckBaseline | null {
  if (!deck) return null;
  return {
    id: deck.id,
    format: deck.format,
    cards: [...deck.cards],
    variantPins: deck.cards.map((_, index) => deck.variantPins?.[index] ?? null),
    landReserve: deck.landReserve ? [...deck.landReserve] : null,
    heroCardId: deck.heroCardId,
    darlingId: deck.darlingId ?? null,
  };
}

/**
 * Put the edited deck back to its baseline. Writes nothing, and returns false,
 * unless the baseline's deck still exists AND is the deck being edited: a
 * baseline left over from a deck deleted in the picker once wrote that deck's
 * cards, Warchest, hero and Darling over the deck the builder fell back to.
 */
export function restoreDeckBaseline(
  decks: readonly SavedDeck[],
  baseline: DeckBaseline | null,
  workingDeckId: string | null,
): boolean {
  if (!baseline || baseline.id !== workingDeckId) return false;
  const deck = decks.find((candidate) => candidate.id === baseline.id);
  if (!deck) return false;
  deck.format = baseline.format;
  deck.cards = [...baseline.cards];
  deck.variantPins = [...(baseline.variantPins ?? [])];
  deck.landReserve = baseline.landReserve ? [...baseline.landReserve] : null;
  deck.heroCardId = baseline.heroCardId;
  deck.darlingId = baseline.darlingId ?? null;
  return true;
}

/** Compare every editable deck slot, and the format, against the last saved deck record. */
export function isDeckBuilderDirty(
  working: DeckBuilderWorkingState,
  saved: Pick<SavedDeck, 'cards' | 'variantPins' | 'landReserve' | 'heroCardId' | 'darlingId' | 'format'> | null,
): boolean {
  if (!saved) return working.cards.length > 0 || working.landReserve.length > 0 || working.heroCardId !== null || working.darlingId != null;
  const savedPins = saved.cards.map((_, index) => saved.variantPins?.[index] ?? null);
  const savedReserve = saved.landReserve ?? [];
  return !sameArray(working.cards, saved.cards)
    || !sameArray(working.variantPins, savedPins)
    || !sameArray(working.landReserve, savedReserve)
    || working.heroCardId !== (saved.heroCardId ?? null)
    || (working.darlingId ?? null) !== (saved.darlingId ?? null)
    || (working.format ?? 'constructed') !== (saved.format ?? 'constructed');
}

/**
 * What the builder's centre CTA offers. Save Deck always works (owner ruling
 * D10, 2026-09-25): an unfinished deck saves as it stands and shows as
 * unplayable wherever decks are picked. So Save is offered whenever there is
 * something to save. Only a saved deck with nothing unsaved and something
 * blocking it swaps Save for the repair list, where Save would have nothing
 * to do.
 */
export type DeckSaveCta = 'save' | 'repair';

export function deckSaveCta(state: { hasSavedRecord: boolean; dirty: boolean; blockingCount: number }): DeckSaveCta {
  return state.hasSavedRecord && !state.dirty && state.blockingCount > 0 ? 'repair' : 'save';
}

/**
 * Every builder path that would drop unsaved work asks first (D10): leaving,
 * the Decks menu, a format switch, the Darling pick, and a deck code import
 * (which replaces the open deck).
 */
export type UnsavedChangesPath = 'leave' | 'decks' | 'format' | 'darling' | 'import';

export interface UnsavedChangesCopy {
  body: string;
  discardLabel: string;
}

/** The unsaved-changes prompt's copy for one path, and for a deck that cannot be played yet. */
export function unsavedChangesCopy(path: UnsavedChangesPath, blocked: boolean): UnsavedChangesCopy {
  const next: Record<UnsavedChangesPath, string | null> = {
    leave: null,
    decks: 'Save or discard them to open your decks.',
    format: 'Save or discard them to switch formats.',
    darling: 'Save or discard them to choose your Darling.',
    import: 'Save or discard them to import a deck code.',
  };
  const lines = [
    'Your deck has unsaved changes.',
    next[path],
    blocked ? "You can save it now, but you can't play it until its issues are fixed." : null,
  ];
  return {
    body: lines.filter((line): line is string => line !== null).join(' '),
    discardLabel: path === 'leave' ? 'Leave without saving' : 'Discard changes',
  };
}

/**
 * Add one deck to the Main Menu's deck-repair acknowledgement. That notice
 * says the rules changed with an update, so it must not fire for a deck the
 * player just saved unfinished in the builder: they know it cannot be played
 * yet. Any other newly flagged deck still gets the notice, and the menu drops
 * this id again as soon as the deck stops being flagged.
 */
export function acknowledgeDeckRepairNotice(rawAcknowledgement: string, deckId: string): string {
  let acknowledged: string[] = [];
  try {
    const parsed: unknown = JSON.parse(rawAcknowledgement);
    if (Array.isArray(parsed)) acknowledged = parsed.filter((id): id is string => typeof id === 'string');
  } catch {
    // A malformed acknowledgement is treated as empty, as the menu treats it.
  }
  return deckRepairNoticeFingerprint([...acknowledged, deckId].map((id) => ({ deckId: id })));
}

/**
 * What a card-list-only deck code (every code before 1.9; planDeckCodeImport
 * judges the rest) leaves wrong with the deck. Such a code carries only a card
 * list, so the import answers only for what that list causes. Anything else
 * (an unfinished Warchest, a Darling not yet chosen) reports the same issue
 * whatever the list holds, so validating an empty list finds exactly those,
 * and they are left out of the import's count. None of these stops the
 * import: the deck arrives unplayable and is repaired in the builder.
 */
export function deckCodeImportBlockers(
  validate: (cards: readonly string[]) => readonly DeckIssue[],
  imported: readonly string[],
): DeckIssue[] {
  // An empty import shares the empty list's deck-size issue, so only a
  // non-empty list can tell card-independent issues apart.
  const unrelated = new Set(imported.length > 0 ? validate([]).map((issue) => issue.message) : []);
  return validate(imported).filter((issue) => issue.kind === 'error' && !unrelated.has(issue.message));
}

/** The deck-level parts an import writes besides the card list. */
export interface DeckCodeImportTarget {
  format: BuilderFormat;
  darlingId: string | null;
  landReserve: readonly string[];
}

/** What an export writes for the open deck: a Standard or Darlings deck carries its Warchest, and a Darlings deck its Darling. */
export function deckCodeDeckFor(deck: DeckCodeImportTarget & { cards: readonly string[] }): DeckCodeDeck {
  if (deck.format === 'constructed') return { cards: deck.cards };
  return {
    cards: deck.cards,
    format: deck.format,
    darlingId: deck.format === 'darlings' ? deck.darlingId : null,
    landReserve: deck.landReserve,
  };
}

export type DeckCodeImportPlan =
  | {
    ok: true;
    cards: string[];
    target: DeckCodeImportTarget;
    /** What the imported deck must fix before it can be played (cards not owned, say). It imports all the same. */
    blocking: DeckIssue[];
  }
  | { ok: false; reason: string };

/** The status line after an import. An unplayable one reads like a save's, with the deck's first issue under it. */
export function deckCodeImportStatus(blocking: readonly DeckIssue[]): DeckStatusMessage {
  if (blocking.length === 0) return { text: 'Deck code imported. Save the deck to keep it.', tone: 'success' };
  return { text: 'Imported. Not playable yet:', tone: 'danger' };
}

/**
 * The builder's working deck after an accepted import: list, Warchest, format
 * and Darling, all of it working state. It takes no saved record, so it cannot
 * write one. The format and the Darling are saved on the deck record, but the
 * whole save is flushed on a tab switch or a land-style change, so an unsaved
 * import on that record would be written half-done (a Darlings format over a
 * Standard list, or a saved Darling lost). Save Deck writes it; restoring the
 * baseline drops it.
 */
export function importedWorkingState(
  plan: { cards: readonly string[]; target: DeckCodeImportTarget },
): Omit<DeckBuilderWorkingState, 'heroCardId'> & { format: BuilderFormat; darlingId: string | null } {
  return {
    cards: [...plan.cards],
    variantPins: plan.cards.map(() => null),
    landReserve: [...plan.target.landReserve],
    format: plan.target.format,
    darlingId: plan.target.darlingId,
  };
}

/**
 * What importing a decoded code does to the open deck.
 *
 * A card-list-only code (every code before 1.9) fills the list and leaves the
 * deck's format, Warchest and Darling as they are.
 *
 * A code that names its format rebuilds the whole deck: format, Darling,
 * Warchest and list. The format and the Darling live on the saved record, so a
 * deck that has none yet can take a code only in its own draft format.
 *
 * A deck the importer cannot play yet still imports (owner request
 * 2026-12-03): cards, a Darling or dual lands they do not own, a short list,
 * too many copies. It lands as an unplayable deck that saves and edits like
 * any other and is kept out of duels until repaired; `blocking` lists what is
 * wrong. Only what the builder cannot hold at all is refused.
 */
export function planDeckCodeImport(
  code: DeckCodeContents,
  open: DeckCodeImportTarget & { hasSavedRecord: boolean },
  rules: { offered: readonly BuilderFormat[]; classicRetired: boolean },
  validate: (target: DeckCodeImportTarget, cards: readonly string[]) => readonly DeckIssue[],
): DeckCodeImportPlan {
  if (code.format === null) {
    // A retired classic deck takes no list until it changes format, and
    // saying so beats judging the list against the 60-card rules.
    if (rules.classicRetired && open.format === 'constructed') return { ok: false, reason: CLASSIC_RETIRED_ISSUE };
    const target: DeckCodeImportTarget = {
      format: open.format,
      darlingId: open.darlingId,
      landReserve: [...open.landReserve],
    };
    const blocking = deckCodeImportBlockers((cards) => validate(target, cards), code.cards);
    return { ok: true, cards: [...code.cards], target, blocking };
  }

  const label = formatLabel(code.format);
  if (!rules.offered.includes(code.format)) return { ok: false, reason: `${label} decks are not available in this build.` };
  if (code.format === 'darlings' && !code.darlingId) return { ok: false, reason: 'That Darlings code names no Darling.' };
  const target: DeckCodeImportTarget = {
    format: code.format,
    darlingId: code.format === 'darlings' ? code.darlingId : null,
    landReserve: [...(code.landReserve ?? [])],
  };
  if (!open.hasSavedRecord && (target.format !== open.format || target.darlingId !== open.darlingId)) {
    return { ok: false, reason: `Save your deck first, then import a ${label} code.` };
  }
  const blocking = validate(target, code.cards).filter((issue) => issue.kind === 'error');
  return { ok: true, cards: [...code.cards], target, blocking };
}

function sameArray(left: readonly unknown[], right: readonly unknown[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

export function formatPageCount(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
}

export function formatPageSlice<T>(items: readonly T[], page: number, pageSize: number): T[] {
  const size = Math.max(1, pageSize);
  return items.slice(Math.max(0, page) * size, (Math.max(0, page) + 1) * size);
}

/** One visible deck-list row, preserving the first slot for one-copy removal. */
export interface CollapsedDeckRow {
  cardId: string;
  quantity: number;
  firstIndex: number;
  /** Legacy positional pins remain visible but never choose a card's display. */
  hasLegacyVariantPin: boolean;
}

/** Collapse positional deck storage into exactly one row per card id. */
export function collapseDeckRows(
  cards: readonly string[],
  variantPins: readonly (string | null)[],
): CollapsedDeckRow[] {
  const rows = new Map<string, CollapsedDeckRow>();
  cards.forEach((cardId, index) => {
    const existing = rows.get(cardId);
    if (existing) {
      existing.quantity++;
      existing.hasLegacyVariantPin ||= variantPins[index] !== null;
      return;
    }
    rows.set(cardId, {
      cardId,
      quantity: 1,
      firstIndex: index,
      hasLegacyVariantPin: variantPins[index] !== null,
    });
  });
  return [...rows.values()];
}

export interface GridPosition {
  x: number;
  y: number;
}

export function gridPosition(
  index: number,
  columns: number,
  originX: number,
  originY: number,
  gapX: number,
  gapY: number,
): GridPosition {
  const safeColumns = Math.max(1, columns);
  const safeIndex = Math.max(0, index);
  return {
    x: originX + (safeIndex % safeColumns) * gapX,
    y: originY + Math.floor(safeIndex / safeColumns) * gapY,
  };
}

/** A suggested deck's name: a Darling's without her title, or the style's, numbered when a deck already has it. */
export function suggestedDeckName(base: string, taken: readonly string[], maxLength: number): string {
  const short = base.split(',')[0].trim();
  for (let n = 1; ; n++) {
    const tail = n === 1 ? '' : ` ${n}`;
    const name = short.slice(0, maxLength - tail.length).trimEnd() + tail;
    if (!taken.includes(name)) return name;
  }
}

/** Why Suggest a deck has nothing to show, and what would change that. */
export function suggestMissingLine(
  result: Extract<SuggestResult, { ok: false }>, request: Pick<SuggestRequest, 'format' | 'colors'>,
): string {
  if (result.reason === 'noDarling') return 'You need a legendary creature to lead a Darlings deck.';
  const cards = `${result.by} more ${request.format === 'darlings' ? 'different ' : ''}card${result.by === 1 ? '' : 's'}`;
  if (request.format === 'darlings') return `You need ${cards} in your Darling's colors.`;
  return request.colors.length > 0 ? `You need ${cards} in these colors.` : `You need ${cards} in two colors.`;
}
