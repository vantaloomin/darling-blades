import { describe, expect, it } from 'vitest';
import { ECONOMY } from '../../src/config/rules';
import { ALL_CARDS, CARD_DB } from '../../src/data/catalog';
import { syncAchievements } from '../../src/meta/Achievements';
import { SET_DECK_CARDS, darlingsWonWith, deckSets, recordDarlingWin, recordSetWin } from '../../src/meta/deckWins';
import { freshSave } from '../../src/meta/SaveManager';

const DARLINGS = ALL_CARDS.filter((card) => card.supertypes?.includes('legendary') && card.types.includes('creature')).map((card) => card.id);
const ofSet = (set: string, count: number): string[] =>
  ALL_CARDS.filter((card) => card.set === set && !card.token && !card.supertypes?.includes('basic')).slice(0, count).map((card) => card.id);

describe('wins by Darling', () => {
  it("pays a Darling's first win only, and pays each Darling once", () => {
    const save = freshSave(0);
    const start = save.gold;
    expect(recordDarlingWin(save, DARLINGS[0], 'medium')).toBe(ECONOMY.firstDarlingWinGold);
    expect(recordDarlingWin(save, DARLINGS[0], 'hard')).toBe(0);
    expect(recordDarlingWin(save, DARLINGS[1], 'master')).toBe(ECONOMY.firstDarlingWinGold);
    expect(save.gold - start).toBe(2 * ECONOMY.firstDarlingWinGold);
    expect(save.deckWins.darlings[DARLINGS[0]]).toBe(2);
    expect(darlingsWonWith(save)).toBe(2);
  });

  it('counts and pays nothing on Easy, or for a deck with no Darling', () => {
    const save = freshSave(0);
    const start = save.gold;
    expect(recordDarlingWin(save, DARLINGS[0], 'easy')).toBe(0);
    expect(recordDarlingWin(save, null, 'hard')).toBe(0);
    expect(save.gold).toBe(start);
    expect(darlingsWonWith(save)).toBe(0);
  });

  it('unlocks the Darling goals by how many different ones have won, not by wins', () => {
    const save = freshSave(0);
    for (let i = 0; i < 6; i++) recordDarlingWin(save, DARLINGS[0], 'medium');
    expect(syncAchievements(save, CARD_DB)).not.toContain('darlings-5');
    for (const id of DARLINGS.slice(1, 5)) recordDarlingWin(save, id, 'medium');
    expect(syncAchievements(save, CARD_DB)).toContain('darlings-5');
  });
});

describe('wins by set', () => {
  it(`counts a deck for every set it holds ${SET_DECK_CARDS} cards of, and never for its basic lands`, () => {
    const basics = Array<string>(30).fill('land-forest');
    expect(deckSets([...ofSet('ragnarok', SET_DECK_CARDS), ...ofSet('yokai-nights', SET_DECK_CARDS), ...basics], CARD_DB).sort())
      .toEqual(['ragnarok', 'yokai-nights']);
    expect(deckSets([...ofSet('ragnarok', SET_DECK_CARDS - 1), ...basics], CARD_DB)).toEqual([]);
  });

  it("unlocks a set's goal on the fifth win with its deck", () => {
    const save = freshSave(0);
    const deck = ofSet('ragnarok', SET_DECK_CARDS);
    for (let i = 0; i < 4; i++) recordSetWin(save, deck, CARD_DB);
    expect(syncAchievements(save, CARD_DB)).not.toContain('set-wins-ragnarok');
    recordSetWin(save, deck, CARD_DB);
    expect(syncAchievements(save, CARD_DB)).toContain('set-wins-ragnarok');
  });
});
