import type { CardDef, CardType, Rarity } from '../engine/types';
import {
  COLOR_CHOICES,
  COST_CAP,
  costChoiceLabel,
  costChoices,
  toggleChoice,
  type CollectionFilterState,
  type ColorChoice,
  type ColorMode,
} from '../meta/collectionFilter';

/**
 * The card filters' several-tick facets (Color, Type, Rarity, Cost) as the
 * Collection and the Deck Builder both show them: what a facet's plate says
 * for the current ticks, and the choices its picker lists. Phaser-free; the
 * drawing is src/ui/facetPicker.ts.
 */

export const COLOR_CHOICE_LABEL: Record<ColorChoice, string> = {
  W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green', C: 'Colorless',
};

export const CARD_TYPE_ORDER: readonly CardType[] = ['creature', 'charm', 'ritual', 'enchantment', 'artifact', 'land'];

export const CARD_TYPE_LABEL: Record<CardType, string> = {
  creature: 'Creature', charm: 'Charm', ritual: 'Ritual', enchantment: 'Enchantment', artifact: 'Artifact', land: 'Land',
};

export const RARITY_CHOICES: readonly Rarity[] = ['c', 'r', 'sr', 'ssr', 'ur'];

/** One choice in a picker: its words, whether it is chosen, and how to choose (or, for a tick, unchoose) it. */
export interface FacetChoice {
  label: string;
  /** `one` only: a quieter line under the label. */
  detail?: string;
  /** A color choice's mana pip, drawn over its word on the chip. */
  pip?: ColorChoice;
  selected: boolean;
  apply: () => void;
}

export interface FacetPickerModel {
  /** `one`: exactly one choice is chosen. `many`: each choice is a tick, and `clear` unticks them all. */
  kind: 'one' | 'many';
  choices: FacetChoice[];
  /** Choices per row. */
  columns: number;
  /** `many` only: untick everything (the picker's Clear button), or null while nothing is ticked. */
  clear?: (() => void) | null;
  /** Color only: how several ticks read, as a two-way switch. `idle` while no color is ticked, when it changes nothing. */
  mode?: { options: FacetChoice[]; idle: boolean };
  /** One line under the choices saying what the ticks do that a player would not guess. */
  note?: string;
}

/** Ticks in their list order, however the player tapped them. */
function inOrder<T>(order: readonly T[], picked: readonly T[]): T[] {
  return order.filter((value) => picked.includes(value));
}

/**
 * A several-tick facet's plate: "All" for none, the name for one, and a
 * count past that ("3 types"), so a half-width plate on a phone keeps its
 * words.
 */
export function ticksSummary(labels: readonly string[], plural: string): string {
  if (labels.length === 0) return 'All';
  return labels.length === 1 ? labels[0] : `${labels.length} ${plural}`;
}

/** The Color plate; it says "only" while the switch is on Only these ("Only Blue", "3 only"). */
export function colorSummary(state: Pick<CollectionFilterState, 'colors' | 'colorMode'>): string {
  const names = inOrder(COLOR_CHOICES, state.colors).map((c) => COLOR_CHOICE_LABEL[c]);
  if (names.length === 0 || state.colorMode !== 'only') return ticksSummary(names, 'colors');
  return names.length === 1 ? `Only ${names[0]}` : `${names.length} only`;
}

/** The most ticked colors a plate shows as pips; past it the plate counts them. */
export const PLATE_PIPS_MAX = 4;

/**
 * The Color plate with pips: two to `PLATE_PIPS_MAX` ticked colors show as
 * their mana pips, in color order, and "(only)" joins the plate's caption
 * while the switch is on Only these. Any other number of ticks keeps the
 * words of `colorSummary`, and `pips` is null.
 */
export function colorPlate(state: Pick<CollectionFilterState, 'colors' | 'colorMode'>): { caption: string; pips: ColorChoice[] | null } {
  const picked = inOrder(COLOR_CHOICES, state.colors);
  if (picked.length < 2 || picked.length > PLATE_PIPS_MAX) return { caption: 'Color', pips: null };
  return { caption: state.colorMode === 'only' ? 'Color (only)' : 'Color', pips: picked };
}

export function typeSummary(state: Pick<CollectionFilterState, 'types'>): string {
  return ticksSummary(inOrder(CARD_TYPE_ORDER, state.types).map((t) => CARD_TYPE_LABEL[t]), 'types');
}

/** The Rarity plate: one tick by its full name, two by their short tier marks ("SR, UR"), more as a count. */
export function raritySummary(
  state: Pick<CollectionFilterState, 'rarities'>,
  names: Record<Rarity, string>,
  marks: Record<Rarity, string>,
): string {
  const picked = inOrder(RARITY_CHOICES, state.rarities);
  if (picked.length === 0) return 'All';
  if (picked.length === 1) return names[picked[0]];
  return picked.length === 2 ? picked.map((r) => marks[r]).join(', ') : `${picked.length} rarities`;
}

/** The Cost plate: ticked costs with runs folded ("1-3, 6"), a count when that runs past three parts, or "Any". */
export function costSummary(state: Pick<CollectionFilterState, 'costs'>): string {
  const costs = [...new Set(state.costs)].sort((a, b) => a - b);
  if (costs.length === 0) return 'Any';
  const parts: string[] = [];
  for (let i = 0; i < costs.length;) {
    let j = i;
    while (j + 1 < costs.length && costs[j + 1] === costs[j] + 1) j++;
    // Two neighbours read better apart ("2, 3") than as a run.
    if (j - i >= 2) parts.push(`${costChoiceLabel(costs[i])}-${costChoiceLabel(costs[j])}`);
    else for (let k = i; k <= j; k++) parts.push(costChoiceLabel(costs[k]));
    i = j + 1;
  }
  // Every cost ticked still hides lands, so it is not "Any".
  if (Array.from({ length: COST_CAP }, (_, k) => k + 1).every((cost) => costs.includes(cost))) return 'All costs';
  return parts.length <= 3 ? parts.join(', ') : `${costs.length} costs`;
}

function ticks<T>(order: readonly T[], picked: T[], label: (value: T) => string): FacetChoice[] {
  return order.map((value) => ({
    label: label(value),
    selected: picked.includes(value),
    apply: () => toggleChoice(picked, value),
  }));
}

function clearOf(picked: unknown[]): (() => void) | null {
  return picked.length === 0 ? null : () => { picked.length = 0; };
}

const COLOR_MODE_LABEL: Record<ColorMode, string> = { including: 'Including these', only: 'Only these' };

/** What the switch's chosen side does, in the picker's own line under it. */
export function colorModeNote(mode: ColorMode): string {
  return mode === 'only'
    ? 'Hides cards outside these colors.'
    : 'Shows cards with any of these colors.';
}

export function colorPicker(state: CollectionFilterState): FacetPickerModel {
  return {
    kind: 'many',
    columns: 3,
    clear: clearOf(state.colors),
    choices: ticks(COLOR_CHOICES, state.colors, (c) => COLOR_CHOICE_LABEL[c]).map((choice, i) => ({ ...choice, pip: COLOR_CHOICES[i] })),
    mode: {
      options: (['including', 'only'] as const).map((mode) => ({
        label: COLOR_MODE_LABEL[mode],
        selected: state.colorMode === mode,
        apply: () => { state.colorMode = mode; },
      })),
      idle: state.colors.length === 0,
    },
    note: state.colors.length === 0 ? undefined : colorModeNote(state.colorMode),
  };
}

/** `land: false` leaves Land out (a reserve-format pool holds no lands). */
export function typePicker(state: CollectionFilterState, opts: { land?: boolean } = {}): FacetPickerModel {
  const order = CARD_TYPE_ORDER.filter((t) => t !== 'land' || opts.land !== false);
  return { kind: 'many', columns: 2, clear: clearOf(state.types), choices: ticks(order, state.types, (t) => CARD_TYPE_LABEL[t]) };
}

export function rarityPicker(state: CollectionFilterState, labels: Record<Rarity, string>): FacetPickerModel {
  return { kind: 'many', columns: 2, clear: clearOf(state.rarities), choices: ticks(RARITY_CHOICES, state.rarities, (r) => labels[r]) };
}

export function costPicker(state: CollectionFilterState, cards: readonly CardDef[]): FacetPickerModel {
  return {
    kind: 'many', columns: 4, clear: clearOf(state.costs), choices: ticks(costChoices(cards), state.costs, costChoiceLabel),
    note: state.costs.length === 0 ? undefined : 'Lands have no cost, so they are hidden.',
  };
}

/** A single-choice facet (Set, Sort) in the same picker. */
export function onePicker(choices: FacetChoice[]): FacetPickerModel {
  return { kind: 'one', columns: 1, choices };
}
