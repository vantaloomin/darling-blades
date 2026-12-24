/**
 * The free Base Set pack for a new player's first win: a win in any mode unlocks
 * it, it costs nothing, and it opens once, a reload included.
 */
import { describe, expect, it } from 'vitest';
import { ECONOMY } from '../../src/config/rules';
import { CARD_DB } from '../../src/data/catalog';
import { GUAN_YU_ID } from '../../src/data/story/characters';
import { createRngState } from '../../src/engine/rng';
import { startDraftRun } from '../../src/meta/Limited';
import { applyGauntletResult, applyLimitedMatchResult, applyMatchResult } from '../../src/meta/Economy';
import { firstWinPackLine, openFirstWinPack } from '../../src/meta/firstWinPack';
import { freshSave, SaveManager, type SaveData } from '../../src/meta/SaveManager';
import { applyStoryDuelResult, chooseBoon, enterNode, legalNextNodes, startRun, storyBoonOffers } from '../../src/meta/story/StoryProgress';
import { isDuelNode } from '../../src/meta/story/storyMap';

const TODAY = '2026-12-24';
const NOW = 1_700_000_000_000;

function storyDuel(save: SaveData, won: boolean): void {
  const started = startRun(save.story, GUAN_YU_ID, 7, NOW);
  if (!started.ok) throw new Error(started.reason);
  const chosen = chooseBoon(save.story, CARD_DB, storyBoonOffers(started.run.seed).find((id) => id !== 'trim-two')!);
  if (!chosen.ok) throw new Error(chosen.reason);
  const node = legalNextNodes(save.story).filter(isDuelNode)[0];
  const entered = enterNode(save.story, node.id);
  if (!entered.ok) throw new Error(entered.reason);
  const result = applyStoryDuelResult(save, { runId: started.run.runId, nodeId: node.id }, won, 'easy', TODAY);
  if (!result.ok) throw new Error(result.reason);
}

/** One result recorded in each mode that counts in the save's wins. */
const MODES: Record<string, (save: SaveData, won: boolean) => void> = {
  Practice: (save, won) => void applyMatchResult(save, 'easy', won, TODAY, 12),
  Gauntlet: (save, won) => {
    save.gauntlet.run = { rung: 1, startedAt: 10, seed: 777 };
    applyGauntletResult(save, 1, 'easy', won, TODAY);
  },
  Draft: (save, won) => {
    const run = startDraftRun(CARD_DB, 202, 1000);
    run.status = 'matches';
    save.limited.activeRun = run;
    applyLimitedMatchResult(save, 'easy', won, TODAY, 'dual', 2000);
  },
  Story: storyDuel,
};

/** The save as the next launch reads it. */
function reload(save: SaveData): SaveData {
  const raw = new Map<string, string>();
  const storage = {
    getItem: (k: string) => raw.get(k) ?? null,
    setItem: (k: string, v: string) => void raw.set(k, v),
    removeItem: (k: string) => void raw.delete(k),
  };
  const before = new SaveManager(storage, 0);
  Object.assign(before.data, save);
  before.flush();
  return new SaveManager(storage, 0).data;
}

function afterFirstWin(): SaveData {
  const save = freshSave(0);
  MODES.Practice(save, true);
  return save;
}

describe('the first-win pack', () => {
  for (const [mode, play] of Object.entries(MODES)) {
    it(`a first win in ${mode} unlocks it and says so; a loss does neither`, () => {
      const lost = freshSave(0);
      play(lost, false);
      expect(lost.firstWinPack).toBe('locked');
      expect(firstWinPackLine(lost, false)).toBeNull();

      const won = freshSave(0);
      play(won, true);
      expect(won.stats.wins).toBe(1);
      expect(won.firstWinPack).toBe('ready');
      expect(firstWinPackLine(won, true)).toMatch(/Shop/);
    });
  }

  it('is announced on the win that unlocked it only', () => {
    const save = afterFirstWin();
    MODES.Practice(save, false);
    expect(firstWinPackLine(save, false)).toBeNull();
    MODES.Practice(save, true);
    expect(save.firstWinPack).toBe('ready');
    expect(firstWinPackLine(save, true)).toBeNull();
  });

  it('opens as an ordinary Base Set pack and takes no gold', () => {
    const save = afterFirstWin();
    const gold = save.gold;
    const pack = openFirstWinPack(save, CARD_DB, createRngState(5))!;
    expect(pack.cards).toHaveLength(ECONOMY.boosterPackSize);
    expect(pack.cards.every(({ cardId }) => CARD_DB[cardId].set === 'base')).toBe(true);
    expect(pack.cards.every(({ cardId }) => save.collection[cardId] > 0)).toBe(true);
    expect(save.gold).toBe(gold);
    expect(save.stats.packsOpened).toBe(1);
  });

  it('cannot be opened before a win', () => {
    const save = freshSave(0);
    expect(openFirstWinPack(save, CARD_DB, createRngState(5))).toBeNull();
    expect(save.collection).toEqual({});
  });

  it('opens once: not again after a reload, nor after another win', () => {
    const save = afterFirstWin();
    openFirstWinPack(save, CARD_DB, createRngState(5));
    const cards = { ...save.collection };

    const next = reload(save);
    expect(next.collection).toEqual(cards);
    expect(openFirstWinPack(next, CARD_DB, createRngState(6))).toBeNull();
    MODES.Practice(next, true);
    expect(openFirstWinPack(next, CARD_DB, createRngState(6))).toBeNull();
    expect(next.collection).toEqual(cards);
    expect(next.stats.packsOpened).toBe(1);
  });

  it('still waits after a reload when it has not been opened', () => {
    expect(openFirstWinPack(reload(afterFirstWin()), CARD_DB, createRngState(5))).not.toBeNull();
  });
});
