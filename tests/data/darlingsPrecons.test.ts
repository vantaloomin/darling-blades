import { describe, expect, it } from 'vitest';
import { CARD_DB } from '../../src/data/catalog';
import { FEATURES } from '../../src/config/features';
import { ALL_DARLINGS_PRECONS, DARLINGS_PRECONS } from '../../src/data/darlingsPrecons';
import { isLiveSet } from '../../src/data/liveness';
import { SET_IDS, type SetId } from '../../src/data/setTitles';
import { validateDarlingsDeck } from '../../src/meta/darlings';
import { DARLINGS_DECK_SIZE, isDualLand } from '../../src/meta/warchest';
import { deckTargetSupply, hasNoLegalTargets } from '../../scripts/avatarReserveDecks';
import { buildReserveMatrixFullOwnershipSave } from '../../scripts/reserveMatrixDecks';

const setRank = (id: string): number => SET_IDS.indexOf((CARD_DB[id].set ?? 'base') as SetId);

/** Older than the owner's card rule, and left as they are by the owner's choice (2026-12-29). */
const BEFORE_THE_CARD_RULE = [
  'darlings-zhou-yu', 'darlings-hel', 'darlings-aine', 'darlings-elizabeth', 'darlings-warrior-ballad',
];

/** Sets still being built, whose deck comes with the theme decks. A set can't go live from this list. */
const AWAITING_DECK: readonly SetId[] = [];

describe('Darlings precon slate', () => {
  it('has a deck led by a legend of every set in the game', () => {
    const led = new Set(ALL_DARLINGS_PRECONS.map((deck) => CARD_DB[deck.darlingId].set ?? 'base'));
    expect(SET_IDS.filter((id) => !led.has(id))).toEqual(AWAITING_DECK);
    expect(AWAITING_DECK.filter(isLiveSet)).toEqual([]);
  });

  it("builds each deck from its Darling's own set and the sets before it", () => {
    for (const deck of ALL_DARLINGS_PRECONS) {
      if (BEFORE_THE_CARD_RULE.includes(deck.id)) continue;
      const late = [...deck.cards, ...deck.landReserve].filter((id) => setRank(id) > setRank(deck.darlingId));
      expect(late, `${deck.name} uses cards from a later set`).toEqual([]);
    }
  });

  it.each([['darlings-brass-queen', 'brassCourtLive'], ['darlings-erlang-shen', 'brokenSkyLive']] as const)(
    'sells %s only once her set is live', (id, flag) => {
      expect(DARLINGS_PRECONS.some((deck) => deck.id === id)).toBe(FEATURES[flag]);
    },
  );

  it('keeps every reviewed singleton list legal against a full-ownership save', () => {
    const fullOwnership = buildReserveMatrixFullOwnershipSave(CARD_DB);

    for (const deck of ALL_DARLINGS_PRECONS) {
      expect(deck.cards, deck.name).toHaveLength(DARLINGS_DECK_SIZE);
      expect(new Set(deck.cards), deck.name).toHaveLength(DARLINGS_DECK_SIZE);
      expect(deck.cards, deck.name).not.toContain(deck.darlingId);
      expect(deck.landReserve, deck.name).toHaveLength(10);
      expect(
        deck.landReserve.filter((id) => isDualLand(CARD_DB[id])).length,
        deck.name,
      ).toBeLessThanOrEqual(5);
      expect(
        validateDarlingsDeck(CARD_DB, fullOwnership, deck.cards, deck.darlingId, deck.landReserve),
        deck.name,
      ).toEqual([]);
    }
  });

  /**
   * A narrow-target card (artifact/enchantment removal) must be answerable by
   * the deck's OWN board - types plus token creation - because that is the
   * only supply present in every matchup, mirrors included. Sable Warballad
   * shipped Ram the Gates (destroy target ARTIFACT) over zero artifacts: dead
   * 100% in the precon mirror, near-dead vs Zhou Yu's single artifact. Swapped
   * 2026-08-28 for Paper-Ward Signal (same mv and rarity, artifactOrEnchantment,
   * self-live via the deck's four enchantments) with this gate to hold the line.
   */
  it('no precon ships a narrow-target card its own deck cannot answer', () => {
    for (const deck of ALL_DARLINGS_PRECONS) {
      const list = [...deck.cards, deck.darlingId];
      const supply = deckTargetSupply(list);
      const dead = list.filter((id) => hasNoLegalTargets(CARD_DB[id], supply));
      expect(dead, `${deck.name} carries dead-target cards`).toEqual([]);
    }
  });
});
