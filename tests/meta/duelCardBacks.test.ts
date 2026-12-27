import { describe, expect, it } from 'vitest';
import { CARD_DB } from '../../src/data/catalog';
import { AVATARS } from '../../src/data/opponents';
import { STARTER_DECKS } from '../../src/data/starterDecks';
import { STORY_CHARACTERS } from '../../src/data/story/characters';
import { CARD_BACK_FINISHES, CARD_BACKS, type CardBackDefinition } from '../../src/meta/cosmetics';
import { savedDeckDuelCode } from '../../src/meta/deckCodeDuel';
import { gauntletCardBackFinish, opponentCardBack, ownDeckCardBack } from '../../src/meta/duelCardBacks';
import type { SavedDeck } from '../../src/meta/SaveManager';

describe('card backs in a Duel', () => {
  it('puts every set\'s card back on the opponents from that set', () => {
    for (const back of CARD_BACKS as readonly CardBackDefinition[]) {
      if (!back.set) continue;
      const from = Object.values(CARD_DB).filter((card) => card.set === back.set).map((card) => opponentCardBack(card.id, CARD_DB).id);
      expect(from, back.name).toContain(back.id);
    }
  });

  it('gives each heroine and act boss the back with their picture on it', () => {
    const portrait = (id: string) => AVATARS.find((avatar) => avatar.id === id)!.portraitCardId;
    const people = [...STORY_CHARACTERS.map((heroine) => heroine.darlingId), portrait('simayi'), portrait('ao-guang')];
    expect(people.map((id) => opponentCardBack(id, CARD_DB).id).sort())
      .toEqual(CARD_BACKS.map((back) => back.id).filter((id) => id.startsWith('back-story-')).sort());
  });

  it('climbs the Gauntlet from plain to Void, with each finish on about as many rungs', () => {
    for (const rungs of [28, 30, 32]) {
      const climb = Array.from({ length: rungs }, (_, i) => gauntletCardBackFinish(i + 1, rungs));
      const steps = [null, ...CARD_BACK_FINISHES];
      expect(climb.filter((finish, i) => finish !== climb[i - 1])).toEqual(steps);
      const shares = steps.map((step) => climb.filter((finish) => finish === step).length);
      expect(Math.max(...shares) - Math.min(...shares)).toBeLessThanOrEqual(1);
    }
  });

  it('shows your own deck\'s back when you duel it, and nobody else\'s', () => {
    const deck = (index: number, extra: Partial<SavedDeck>): SavedDeck => ({
      id: `deck-${index}`, name: `Deck ${index}`, cards: [...STARTER_DECKS[index].cards], heroCardId: null, landStyle: null, format: 'warchest', ...extra,
    });
    const mine = deck(0, { cardBack: 'back-yokai-neon', cardBackFinish: 'void' });
    const other = deck(1, {});
    expect(ownDeckCardBack(savedDeckDuelCode(mine)!, [other, mine])).toEqual({ id: 'back-yokai-neon', finish: 'void' });
    expect(ownDeckCardBack(savedDeckDuelCode(other)!, [mine])).toBeNull();
  });
});
