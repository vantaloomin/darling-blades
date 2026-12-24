import { describe, expect, it } from 'vitest';
import { RULES } from '../../src/config/rules';
import { Game } from '../../src/engine/Game';
import {
  bottomingTitle,
  cardsLabel,
  discardTitle,
  dragMoved,
  libraryStackPlates,
  mulliganNote,
  mulliganTitle,
  riffleShuffleMotion,
  stagedDropAccepted,
  stagedSlots,
} from '../../src/ui/mulliganRitualPresentation';
import { smallGreenDeck, TEST_DB } from '../helpers';

describe('copy', () => {
  it('never shows the player a "(s)"', () => {
    expect(cardsLabel(1)).toBe('1 card');
    expect(cardsLabel(2)).toBe('2 cards');
    expect(bottomingTitle(1)).toBe('Put 1 card on the bottom');
    expect(bottomingTitle(3)).toBe('Put 3 cards on the bottom');
    expect(discardTitle(1)).toBe('Discard 1 card');
    expect(discardTitle(2)).toBe('Discard 2 cards');
  });

  it('keeps the cap-aware mulligan title', () => {
    expect(mulliganTitle(2)).toBe('Keep this hand?  ·  2 mulligans left');
    expect(mulliganTitle(1)).toBe('Keep this hand?  ·  1 mulligan left');
    expect(mulliganTitle(0)).toBe('Keep this hand?  ·  no mulligans left');
  });
});

describe('the mulligan note says what the engine will do', () => {
  /** A player who took `taken` mulligans and is choosing again. */
  const after = (taken: number): { game: Game; player: 0 | 1 } => {
    const game = new Game({ decks: [smallGreenDeck(), smallGreenDeck()], seed: 5, db: TEST_DB });
    const player = game.state.startingPlayer;
    for (let i = 0; i < taken; i++) game.submit(player, { type: 'mulligan' });
    return { game, player };
  };
  const bottomedOnKeep = (taken: number): number => {
    const { game, player } = after(taken);
    game.submit(player, { type: 'keepHand' });
    return game.awaiting.kind === 'bottomCards' ? game.awaiting.count : 0;
  };

  it('names the new hand, the cards each choice puts on the bottom, and another mulligan only while one is legal', () => {
    for (let taken = 0; taken <= RULES.maxMulligans; taken++) {
      const { game, player } = after(taken);
      const handSize = game.state.players[player].hand.length;
      const note = mulliganNote(taken, handSize, RULES.maxMulligans);
      const more = game.legalActions(player).some((action) => action.type === 'mulligan');
      expect(/mulligan/i.test(note), note).toBe(more);
      if (taken === 0) expect(note).toContain(`${handSize} new cards`);
      const keeps = bottomedOnKeep(taken);
      if (keeps > 0) expect(note).toContain(`If you keep, ${cardsLabel(keeps)} `);
      else expect(note).not.toContain('If you keep');
      if (more && taken > 0) expect(note).toMatch(new RegExp(`Another mulligan (costs|makes it) ${cardsLabel(bottomedOnKeep(taken + 1))}`));
    }
  });
});

describe('stagedDropAccepted', () => {
  const rect = { x: 1080, y: 380, halfW: 90, halfH: 110 };
  it('accepts inside and on the edge, rejects outside', () => {
    expect(stagedDropAccepted(1080, 380, rect)).toBe(true);
    expect(stagedDropAccepted(1170, 490, rect)).toBe(true);
    expect(stagedDropAccepted(1171, 380, rect)).toBe(false);
    expect(stagedDropAccepted(1080, 491, rect)).toBe(false);
    expect(stagedDropAccepted(600, 360, rect)).toBe(false);
  });
});

describe('libraryStackPlates', () => {
  it('scales plate count with deck size within bounds', () => {
    expect(libraryStackPlates(0)).toHaveLength(2);
    expect(libraryStackPlates(10)).toHaveLength(2);
    expect(libraryStackPlates(24)).toHaveLength(3);
    expect(libraryStackPlates(40)).toHaveLength(5);
    expect(libraryStackPlates(200)).toHaveLength(5);
  });

  it('stacks upward with the top plate last', () => {
    const plates = libraryStackPlates(40);
    for (let i = 1; i < plates.length; i++) {
      expect(plates[i].dy).toBeLessThan(plates[i - 1].dy);
    }
  });
});

describe('riffleShuffleMotion', () => {
  it('riffles on full, abbreviates on reduced, vanishes on off', () => {
    const full = riffleShuffleMotion('full');
    expect(full.cuts).toBe(3);
    expect(full.totalMs).toBe(full.cuts * full.cutMs + full.gatherMs);
    const reduced = riffleShuffleMotion('reduced');
    expect(reduced.cuts).toBe(1);
    expect(reduced.totalMs).toBeLessThan(full.totalMs);
    expect(riffleShuffleMotion('off')).toEqual({ cuts: 0, cutMs: 0, gatherMs: 0, splitDx: 0, totalMs: 0 });
  });
});

describe('stagedSlots', () => {
  it('grows left from the stack at the given pitch', () => {
    expect(stagedSlots(3, 1000, 46)).toEqual([1000, 954, 908]);
    expect(stagedSlots(0, 1000, 46)).toEqual([]);
  });
});

describe('dragMoved', () => {
  it('classifies a press by travel distance', () => {
    expect(dragMoved(100, 100, 103, 103)).toBe(false);
    expect(dragMoved(100, 100, 100, 106)).toBe(true);
    expect(dragMoved(100, 100, 94, 100)).toBe(true);
    expect(dragMoved(100, 100, 104, 104, 6)).toBe(false);
  });
});
