import { CARD_DB } from '../../src/data/catalog';
import type { CardDef, Color } from '../../src/engine/types';
import { manaValue } from '../../src/engine/types';
import { assertCraftedDeckLegal, cardsForPool, type FieldCompositionEntry } from '../personas/craft';
import { buildLandReserve } from '../reserveMatrixDecks';

/** One Warchest deck: 40 spells, and the ten lands beside them. */
export interface QuickDeck {
  name: string;
  colors: Color[];
  cards: string[];
  landReserve: string[];
}

/** What a quick sweep starts from: decks it improves, and decks it only plays against. */
export interface QuickField {
  /** The set being checked. Its cards are offered more often; null offers every card alike. */
  focusSet: string | null;
  decks: QuickDeck[];
  controls: QuickDeck[];
}

interface DeckEntry {
  name: string;
  colors: Color[];
  cards: Record<string, number>;
  /** Ten land ids. Absent: the reserve the balance matrices would build for the colors. */
  landReserve?: string[];
}

export interface FieldFile {
  focusSet: string | null;
  decks: DeckEntry[];
  controls: DeckEntry[];
}

export function copiesOf(deck: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const id of deck) counts.set(id, (counts.get(id) ?? 0) + 1);
  return counts;
}

export const cardCost = (id: string): number => manaValue(CARD_DB[id].cost);

/** The spells a deck of these colors may hold, new sets that are still switched off included. */
export function spellsFor(colors: readonly Color[]): CardDef[] {
  return cardsForPool('dev').filter((card) =>
    !card.types.includes('land') && card.cost !== undefined && card.colors.every((color) => colors.includes(color)));
}

function readDeck(entry: DeckEntry): QuickDeck {
  const cards = Object.entries(entry.cards).flatMap(([id, count]) => Array<string>(count).fill(id));
  const landReserve = entry.landReserve ?? buildLandReserve(entry.colors);
  try {
    assertCraftedDeckLegal(cards, landReserve);
  } catch (error) {
    throw new Error(`Deck ${entry.name}: ${(error as Error).message}`, { cause: error });
  }
  const offColor = cards.find((id) => CARD_DB[id].colors.some((color) => !entry.colors.includes(color)));
  if (offColor) throw new Error(`Deck ${entry.name}: ${offColor} is outside ${entry.colors.join('/')}`);
  return { name: entry.name, colors: [...entry.colors], cards, landReserve };
}

export function readField(file: FieldFile): QuickField {
  const field = { focusSet: file.focusSet, decks: file.decks.map(readDeck), controls: file.controls.map(readDeck) };
  const names = [...field.decks, ...field.controls].map((deck) => deck.name);
  const twice = names.find((name, index) => names.indexOf(name) !== index);
  if (twice) throw new Error(`Two decks are named ${twice}`);
  if (field.focusSet !== null && !cardsForPool('dev').some((card) => card.set === field.focusSet)) {
    throw new Error(`No cards in the pool belong to ${field.focusSet}`);
  }
  return field;
}

/** Everyone but `name`, in the shape the sweep's measurement takes. */
export function opponentsOf(field: QuickField, name: string): FieldCompositionEntry[] {
  return [...field.controls, ...field.decks]
    .filter((deck) => deck.name !== name)
    .map((deck) => ({ kind: 'static', id: deck.name, name: deck.name, deck: [...deck.cards], landReserve: [...deck.landReserve] }));
}

export function deckNamed(decks: readonly QuickDeck[], name: string): QuickDeck {
  const deck = decks.find((candidate) => candidate.name === name);
  if (!deck) throw new Error(`No deck named ${name}. Known: ${decks.map((candidate) => candidate.name).join(', ')}`);
  return deck;
}
