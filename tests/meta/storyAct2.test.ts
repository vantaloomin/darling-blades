import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FEATURES } from '../../src/config/features';
import { CARD_DB } from '../../src/data/catalog';
import { ACT2, ACT2_HEAD_START_PICKS } from '../../src/data/story/act2';
import { GUAN_YU_ID } from '../../src/data/story/characters';
import { freshSave, type SaveData } from '../../src/meta/SaveManager';
import {
  chooseBoon,
  claimKeep,
  enterEndless,
  enterNextAct,
  enterNode,
  isAct2Dive,
  isActCleared,
  legalNextNodes,
  nextStoryAct,
  recordFight,
  resolveRest,
  resolveShop,
  startRun,
  storyBoonOffers,
  storyDuelSetup,
  takeCardReward,
} from '../../src/meta/story/StoryProgress';
import { checkStoryContent } from '../../src/meta/story/storyContent';
import { resolveStoryEventByRule, storyEventFor } from '../../src/meta/story/storyEvents';
import { storyScreen } from '../../src/meta/story/storyFlow';
import { generateStoryMap, isDuelNode, validateStoryMap, type StoryNode } from '../../src/meta/story/storyMap';
import { normalizeStoryState, type StoryState } from '../../src/meta/story/storyState';

const NOW = 1_700_000_000_000;

/** Win the run forward by its leftmost stop, or the first of `prefer`, until the act's boss is beaten. */
function clearAct(story: StoryState, onNode: (node: StoryNode) => void = () => {}, prefer?: StoryNode['kind']): void {
  while (!isActCleared(story.activeRun)) {
    while (story.activeRun!.pendingCardRewards.length > 0) takeCardReward(story, null);
    const next = legalNextNodes(story);
    const node = next.find((candidate) => candidate.kind === prefer) ?? next[0];
    expect(enterNode(story, node.id).ok).toBe(true);
    onNode(node);
    if (isDuelNode(node)) expect(recordFight(story, 'win').ok).toBe(true);
    else if (node.kind === 'event') expect(resolveStoryEventByRule(story, CARD_DB).ok).toBe(true);
    else if (node.kind === 'shop') resolveShop(story, CARD_DB, []);
    else resolveRest(story, null);
  }
}

function begin(story: StoryState, seed: number, act = 1): void {
  expect(startRun(story, GUAN_YU_ID, seed, NOW, { act })).toMatchObject({ ok: true });
  const boon = storyBoonOffers(seed).find((id) => id !== 'trim-two')!;
  expect(chooseBoon(story, CARD_DB, boon).ok).toBe(true);
}

/** A save whose run has cleared Act 1, its keep not yet claimed. */
function clearedAct1(seed = 7): SaveData {
  const save = freshSave(NOW);
  begin(save.story, seed);
  clearAct(save.story);
  return save;
}

describe('Story Act 2', () => {
  const before = FEATURES.storyAct2Live;
  beforeEach(() => {
    FEATURES.storyAct2Live = true;
  });
  afterEach(() => {
    FEATURES.storyAct2Live = before;
  });

  it('is out of reach while its switch is off: no carry-on, no menu start, no art owed', () => {
    FEATURES.storyAct2Live = false;
    const save = clearedAct1();
    claimKeep(save, CARD_DB, save.story.activeRun!.deck[0]);
    expect(nextStoryAct(save.story.activeRun!)).toBeNull();
    expect(enterNextAct(save.story).ok).toBe(false);
    save.story.activeRun = null;
    expect(startRun(save.story, GUAN_YU_ID, 7, NOW, { act: 2 }).ok).toBe(false);
    expect(checkStoryContent(CARD_DB, { missingArt: (id) => (id === 'bg-dragon-throne' || id === 'pt-teuta-proud' ? ['story'] : []) }).errors).toEqual([]);
  });

  it('owes its pictures once it is on', () => {
    const { errors } = checkStoryContent(CARD_DB, { missingArt: (id) => (id === 'bg-dragon-throne' || id === 'pt-teuta-proud' ? ['story'] : []) });
    expect(errors).toEqual(['art bg-dragon-throne: missing from story', 'art pt-teuta-proud: missing from story']);
  });

  it('carries the deck, gold and fight count on from Act 1, only after the keep', () => {
    const save = clearedAct1();
    const run = save.story.activeRun!;
    expect(enterNextAct(save.story).ok).toBe(false);
    expect(run.act).toBe(1);
    claimKeep(save, CARD_DB, run.deck[0]);
    const { deck, gold, fightsPlayed } = structuredClone(run);
    expect(enterNextAct(save.story).ok).toBe(true);
    expect(run).toMatchObject({ act: 2, phase: 'act', deck, gold, fightsPlayed, nodeId: null, visitedNodeIds: [] });
    expect(storyScreen(save.story).kind).toBe('map');
    expect(legalNextNodes(save.story).every((node) => node.id.startsWith('a2-f1-'))).toBe(true);
  });

  it('keeps a carried-on run through a save and load, at the start and part-way', () => {
    const save = clearedAct1();
    claimKeep(save, CARD_DB, save.story.activeRun!.deck[0]);
    enterNextAct(save.story);
    expect(normalizeStoryState(structuredClone(save.story)).activeRun).toEqual(save.story.activeRun);
    enterNode(save.story, legalNextNodes(save.story)[0].id);
    recordFight(save.story, 'win');
    expect(normalizeStoryState(structuredClone(save.story)).activeRun).toEqual(save.story.activeRun);
  });

  it("clears once with a keep of its own, counts apart from Act 1's wins, and does not lead to endless or a third act", () => {
    const save = clearedAct1();
    const run = save.story.activeRun!;
    claimKeep(save, CARD_DB, run.deck[0]);
    enterNextAct(save.story);
    clearAct(save.story);
    expect(save.story.wins[GUAN_YU_ID]).toBe(1);
    expect(save.story.act2Wins).toEqual({ [GUAN_YU_ID]: 1 });
    expect(storyScreen(save.story).kind).toBe('keep');
    expect(claimKeep(save, CARD_DB, run.deck[0]).ok).toBe(true);
    expect(claimKeep(save, CARD_DB, run.deck[0]).ok).toBe(false);
    expect(storyScreen(save.story).kind).toBe('cleared');
    expect(nextStoryAct(run)).toBeNull();
    expect(enterNextAct(save.story).ok).toBe(false);
    expect(enterEndless(save.story).ok).toBe(false);
  });

  it('starts from the menu only after an Act 1 clear, with the head start waiting', () => {
    const { story } = freshSave(NOW);
    expect(startRun(story, GUAN_YU_ID, 7, NOW, { act: 2 }).ok).toBe(false);
    story.wins[GUAN_YU_ID] = 1;
    begin(story, 9, 2);
    expect(story.activeRun).toMatchObject({ act: 2, phase: 'act' });
    expect(story.activeRun!.pendingCardRewards).toHaveLength(ACT2_HEAD_START_PICKS);
    expect(story.activeRun!.gold).toBeGreaterThanOrEqual(ACT2.economy.startGold);
    expect(normalizeStoryState(structuredClone(story)).activeRun).toEqual(story.activeRun);
  });

  it('gives a valid map, and each event only on its own stretch, never twice in a run (100 seeds)', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 100; seed++) {
      expect(validateStoryMap(generateStoryMap(ACT2, seed), ACT2), `seed ${seed}`).toEqual([]);
      const { story } = freshSave(NOW);
      story.wins[GUAN_YU_ID] = 1;
      begin(story, seed, 2);
      const met: string[] = [];
      clearAct(story, (node) => {
        if (node.kind !== 'event') return;
        const event = storyEventFor(story.activeRun!, node);
        expect(event.id).toMatch(/^ev2-/);
        expect(node.floor).toBeGreaterThanOrEqual(event.floors![0]);
        expect(node.floor).toBeLessThanOrEqual(event.floors![1]);
        met.push(event.id);
      }, 'event');
      expect(new Set(met).size, `seed ${seed}: ${met.join(', ')}`).toBe(met.length);
      met.forEach((id) => seen.add(id));
    }
    expect(seen.size).toBe(9);
  });

  it('dives on floor 8, and Ao Guang starts her duel holding the Mandate while no one before her does', () => {
    const { story } = freshSave(NOW);
    story.wins[GUAN_YU_ID] = 1;
    begin(story, 3, 2);
    clearAct(story, (node) => {
      expect(isAct2Dive(story.activeRun!, node)).toBe(node.floor === 8);
      if (!isDuelNode(node)) return;
      const setup = storyDuelSetup(story, CARD_DB);
      if (!setup.ok) throw new Error(setup.reason);
      const brain = { fight: 'easy', elite: 'medium', boss: 'hard' }[node.kind as 'fight' | 'elite' | 'boss'];
      expect(setup.setup.difficulty).toBe(brain);
      expect(setup.setup.config.startingMandateHolder).toBe(node.kind === 'boss' ? 1 : undefined);
    });
  });
});
