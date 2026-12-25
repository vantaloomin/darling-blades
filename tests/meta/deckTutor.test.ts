import { describe, expect, it } from 'vitest';
import { ALL_CARDS, CARD_DB } from '../../src/data/catalog';
import { isLiveCollectible } from '../../src/data/liveness';
import { STARTER_DECKS } from '../../src/data/starterDecks';
import { createRngState } from '../../src/engine/rng';
import { isType, manaValue, type Color } from '../../src/engine/types';
import { addCards } from '../../src/meta/Collection';
import { validateDarlingsDeck, validateWarchestDeck } from '../../src/meta/darlings';
import {
  anthemChoices, DECK_STYLES, deckFacts, suggestDeck, type DeckStyleId, type DeckSuggestion, type SuggestRequest,
} from '../../src/meta/deckTutor/suggest';
import { anthemBoosts } from '../../src/meta/deckTutor/partners';
import { openPacks } from '../../src/meta/PackOpener';
import { freshSave, type SaveData } from '../../src/meta/SaveManager';

/** A starter deck and some opened packs, as a real player would have. */
function saveWith(packs: number, seed = 1): SaveData {
  const save = freshSave(0);
  save.collection = {};
  save.collectionVariants = {};
  addCards(save, CARD_DB, STARTER_DECKS[seed % STARTER_DECKS.length].reserveCards!);
  openPacks(save, CARD_DB, createRngState(seed), packs);
  return save;
}

function everything(): SaveData {
  const save = freshSave(0);
  for (const card of ALL_CARDS) if (isLiveCollectible(card)) save.collection[card.id] = 4;
  return save;
}

const ask = (save: SaveData, over: Partial<SuggestRequest> = {}) =>
  suggestDeck(CARD_DB, (id) => save.collection[id] ?? 0, {
    format: 'warchest', style: 'balanced', colors: [], darlingId: null, anthemId: null, attempt: 0, ...over,
  });

function deckOf(save: SaveData, over: Partial<SuggestRequest> = {}): DeckSuggestion {
  const result = ask(save, over);
  if (!result.ok) throw new Error(`no deck: ${JSON.stringify(result)}`);
  return result.deck;
}

const averageCost = (deck: DeckSuggestion): number =>
  deck.cards.reduce((sum, id) => sum + manaValue(CARD_DB[id].cost), 0) / deck.cards.length;

const STYLES: DeckStyleId[] = DECK_STYLES.map((style) => style.id);

describe('suggested Standard decks', () => {
  it.each([1, 2, 3, 4, 5])('are playable from a starter and six packs, in every style and take (seed %i)', (seed) => {
    const save = saveWith(6, seed);
    for (const style of STYLES) {
      for (const attempt of [0, 1, 6]) {
        const deck = deckOf(save, { style, attempt });
        expect(validateWarchestDeck(CARD_DB, save, deck.cards, deck.landReserve), `${style} ${attempt}`).toEqual([]);
      }
    }
  });

  it('stay inside the colours the player picks', () => {
    const save = everything();
    for (const colors of [['G'], ['W', 'B'], ['U', 'R', 'G']] as Color[][]) {
      const deck = deckOf(save, { colors });
      expect(validateWarchestDeck(CARD_DB, save, deck.cards, deck.landReserve)).toEqual([]);
      expect(deck.cards.flatMap((id) => CARD_DB[id].colors).filter((color) => !colors.includes(color))).toEqual([]);
    }
  });

  it('play the way their style says, whatever the collection holds', () => {
    for (const save of [saveWith(50), everything()]) {
      const by = Object.fromEntries(STYLES.map((style) => [style, deckOf(save, { style })]));
      const facts = Object.fromEntries(STYLES.map((style) => [style, deckFacts(CARD_DB, by[style].cards)]));
      expect(averageCost(by.fast)).toBeLessThan(averageCost(by.balanced));
      expect(averageCost(by.big)).toBeGreaterThan(averageCost(by.balanced));
      expect(facts.control.removal).toBeGreaterThanOrEqual(13);
      expect(facts.control.draw).toBeGreaterThan(facts.balanced.draw);
    }
  });

  it('repeat for the same request and change on another take', () => {
    const save = saveWith(6);
    expect(deckOf(save, { attempt: 3 })).toEqual(deckOf(save, { attempt: 3 }));
    // One colour pair, so a later take can only change the cards themselves.
    const colors = deckOf(save).colors;
    const takes = [0, 1, 2, 3].map((attempt) => deckOf(everything(), { colors, attempt }).cards.join());
    expect(new Set(takes).size).toBe(takes.length);
  });

  it('say how many cards are missing when the collection is too small', () => {
    const save = freshSave(0);
    save.collection = {};
    const greens = ALL_CARDS.filter((card) => isLiveCollectible(card) && !isType(card, 'land') && card.colors.join() === 'G').slice(0, 8);
    for (const card of greens) save.collection[card.id] = 9; // only four of each count
    expect(ask(save)).toEqual({ ok: false, reason: 'short', by: 40 - 32 });
    expect(ask(save, { colors: ['R'] })).toEqual({ ok: false, reason: 'short', by: 40 });
  });
});

describe('an anthem', () => {
  const offered = (save: SaveData, format: 'warchest' | 'darlings', colors: readonly Color[], darlingId: string | null = null): string[] =>
    anthemChoices(CARD_DB, (id) => save.collection[id] ?? 0, { format, darlingId }, colors).map((card) => card.id);

  it('is on offer only with enough owned cards that would use it', () => {
    const lion = ALL_CARDS.find((card) => card.name === 'Lion Standard')!; // Knights get +1/+1
    const save = saveWith(0, 1);
    save.collection[lion.id] = 4;
    expect(offered(save, 'warchest', ['W', 'G'])).not.toContain(lion.id);
    const knights = ALL_CARDS.filter((card) => isLiveCollectible(card) && card.subtypes.includes('Knight') && card.colors.join() === 'W');
    for (const card of knights) save.collection[card.id] = 4;
    expect(offered(save, 'warchest', ['W', 'G'])).toContain(lion.id);
    expect(offered(save, 'warchest', ['U', 'G'])).not.toContain(lion.id);
  });

  it('is in the deck with cards it boosts, and the deck stays playable', () => {
    const save = everything();
    for (const anthemId of offered(save, 'warchest', ['W', 'R'])) {
      const deck = deckOf(save, { style: 'swarm', colors: ['W', 'R'], anthemId });
      const boosted = (list: string[]): number => list.filter((id) => anthemBoosts(CARD_DB, CARD_DB[anthemId], CARD_DB[id])).length;
      expect(deck.anthemId).toBe(anthemId);
      expect(deck.cards).toContain(anthemId);
      expect(boosted(deck.cards), CARD_DB[anthemId].name).toBeGreaterThanOrEqual(10);
      expect(validateWarchestDeck(CARD_DB, save, deck.cards, deck.landReserve)).toEqual([]);
    }
  });

  it('works in a Darlings deck, and is left out when the colors cannot use it', () => {
    const save = everything();
    const [anthemId] = offered(save, 'darlings', CARD_DB['tk-wu-zhouyu'].colors, 'tk-wu-zhouyu');
    const deck = deckOf(save, { format: 'darlings', darlingId: 'tk-wu-zhouyu', anthemId });
    expect(deck.cards.filter((id) => id === anthemId)).toHaveLength(1);
    expect(validateDarlingsDeck(CARD_DB, save, deck.cards, deck.darlingId, deck.landReserve)).toEqual([]);
    const white = ALL_CARDS.find((card) => card.name === 'Lion Standard')!.id;
    expect(deckOf(save, { colors: ['U', 'R'], anthemId: white }).anthemId).toBeNull();
  });
});

describe('suggested Darlings decks', () => {
  it('are playable around the chosen Darling, who stays out of her own list', () => {
    const save = everything();
    for (const darlingId of ['tk-wu-zhouyu', 'gk-ares']) {
      const deck = deckOf(save, { format: 'darlings', darlingId });
      expect(deck.darlingId).toBe(darlingId);
      expect(deck.cards).not.toContain(darlingId);
      expect(validateDarlingsDeck(CARD_DB, save, deck.cards, darlingId, deck.landReserve)).toEqual([]);
    }
  });

  it('pick a Darling who can fill a deck when the player has not chosen one', () => {
    const save = saveWith(250);
    const picked = [0, 1, 2].map((attempt) => {
      const deck = deckOf(save, { format: 'darlings', attempt });
      expect(validateDarlingsDeck(CARD_DB, save, deck.cards, deck.darlingId, deck.landReserve)).toEqual([]);
      return deck.darlingId;
    });
    expect(new Set(picked).size).toBeGreaterThan(1);
    // Ten lands cannot pay for all five colours, however strong the cards.
    expect(CARD_DB[deckOf(everything(), { format: 'darlings' }).darlingId!].colors.length).toBeLessThanOrEqual(2);
  });

  it('need a legendary creature, and 79 different cards in her colours', () => {
    const save = freshSave(0);
    save.collection = {};
    expect(ask(save, { format: 'darlings' })).toEqual({ ok: false, reason: 'noDarling' });
    save.collection['gk-ares'] = 4;
    expect(ask(save, { format: 'darlings' })).toEqual({ ok: false, reason: 'short', by: 79 });
  });
});

describe('the ten lands', () => {
  it('can pay every card, and use only dual lands the player owns', () => {
    const save = saveWith(50);
    const duals = ALL_CARDS.filter((card) => isType(card, 'land') && card.manaAbility?.length === 2);
    for (const card of duals) save.collection[card.id] = 1;
    for (const style of STYLES) {
      const deck = deckOf(save, { style, colors: ['B', 'R'] });
      for (const color of ['B', 'R'] as const) {
        const sources = deck.landReserve.filter((id) => (CARD_DB[id].manaAbility ?? []).includes(color)).length;
        const heaviest = Math.max(...deck.cards.map((id) => CARD_DB[id].cost?.pips[color] ?? 0));
        expect(sources, `${style} ${color}`).toBeGreaterThanOrEqual(heaviest);
      }
      const played = deck.landReserve.filter((id) => duals.some((card) => card.id === id));
      expect(played.every((id) => played.filter((other) => other === id).length <= 1)).toBe(true);
    }
    expect(deckOf(save, { colors: ['B', 'R'] }).landReserve.some((id) => duals.some((card) => card.id === id))).toBe(true);
  });
});
