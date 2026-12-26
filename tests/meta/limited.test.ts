import { describe, expect, it } from 'vitest';
import { ECONOMY } from '../../src/config/rules';
import { CARD_DB } from '../../src/data/catalog';
import { DRAFT_PERSONAS } from '../../src/data/draftPersonas';
import type { CardDb, CardDef, Color } from '../../src/engine/types';
import { def, isType } from '../../src/engine/types';
import { isBasic } from '../../src/meta/Collection';
import { LIMITED_DECK_SIZE, validateLimitedDeck } from '../../src/meta/DeckStorage';
import { applyLimitedMatchResult, payPremiumDraftEntry } from '../../src/meta/Economy';
import {
  completeDraftRun,
  buildLimitedDeck,
  currentDraftPack,
  DRAFT_SEATS,
  freshLimitedState,
  grantPremiumDraftPool,
  limitedDraftDuals,
  limitedDuelData,
  limitedBasics,
  limitedLandReserve,
  chosenLimitedBasics,
  personaRevealTier,
  pickDraftCard,
  recordDraftEncounters,
  rollLimitedPack,
  startBotDraft,
  startDraftRun,
  type LimitedRun,
} from '../../src/meta/Limited';
import { DEFAULT_PICKER, scorePick } from '../../src/meta/draftPicker';
import { firstReserveConfigIssue } from '../../src/meta/duelSetup';
import { freshSave, SaveManager, storedPremiumGrant } from '../../src/meta/SaveManager';
import { PLAIN_VARIANT, variantKey, type CardVariant } from '../../src/meta/variants';
import { isDualLand, LAND_RESERVE_SIZE, MAX_DUAL_LANDS } from '../../src/meta/warchest';
import { deckOf, TEST_DB } from '../helpers';

describe('limited pack rolling', () => {
  it('rolls deterministic side-effect-free packs with booster-legal cards', () => {
    const a = rollLimitedPack(CARD_DB, 123);
    const b = rollLimitedPack(CARD_DB, 123);
    const c = rollLimitedPack(CARD_DB, 124);

    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
    expect(a).toHaveLength(ECONOMY.limitedPackSize);
    for (const id of a) {
      const card = def(CARD_DB, id);
      expect(card.token).not.toBe(true);
      expect(isBasic(CARD_DB, id)).toBe(false);
    }
  });
});

describe('limited deck validation and auto-build', () => {
  it('assigns drafted duals into the granted Warchest and tops up with basics', () => {
    const duals = Object.values(CARD_DB).filter(isDualLand).slice(0, 3).map((card) => card.id);
    const spell = Object.values(CARD_DB).find((card) => !isDualLand(card) && !card.types.includes('land') && card.colors.length > 0)!;
    const pool = [duals[0], duals[1], duals[0]];
    const selected = limitedLandReserve(CARD_DB, [spell.id], pool);
    const basicsOnly = limitedLandReserve(CARD_DB, [spell.id], pool, []);

    expect(limitedDraftDuals(CARD_DB, pool)).toEqual(pool);
    expect(selected).toHaveLength(LAND_RESERVE_SIZE);
    expect(selected.slice(0, 2)).toEqual([duals[0], duals[1]]);
    expect(selected.filter((id) => isDualLand(CARD_DB[id]))).toHaveLength(3);
    expect(basicsOnly.filter((id) => isDualLand(CARD_DB[id]))).toHaveLength(0);
    expect(firstReserveConfigIssue(CARD_DB, [selected, basicsOnly])).toBeNull();
    expect(selected.filter((id) => isDualLand(CARD_DB[id])).length).toBeLessThanOrEqual(MAX_DUAL_LANDS);
  });

  it('enforces exact size, pool counts, tokens, and unlimited basics', () => {
    const pool = deckOf([
      ['bear', 2],
      ['giant', 1],
      ['shock', 1],
    ]);
    // Reserve-native Limited (2026-08-09): LIMITED_DECK_SIZE spells, no lands.
    // The pool must therefore supply enough spell copies to fill the deck.
    const bigPool = deckOf([
      ['bear', LIMITED_DECK_SIZE],
      ['giant', 1],
      ['shock', 1],
    ]);
    const legal = deckOf([['bear', LIMITED_DECK_SIZE]]);

    expect(validateLimitedDeck(TEST_DB, bigPool, legal).filter((i) => i.kind === 'error')).toHaveLength(0);
    expect(
      validateLimitedDeck(TEST_DB, bigPool, legal.slice(1)).some((i) =>
        i.message.includes(`${LIMITED_DECK_SIZE - 1} of ${LIMITED_DECK_SIZE}`)),
    ).toBe(true);
    expect(
      validateLimitedDeck(TEST_DB, bigPool, [...legal, 'bear']).some((i) =>
        i.message.includes(`${LIMITED_DECK_SIZE + 1} of ${LIMITED_DECK_SIZE}`)),
    ).toBe(true);
    expect(
      validateLimitedDeck(TEST_DB, bigPool, [...legal.slice(0, LIMITED_DECK_SIZE - 1), 'elf'])
        .some((i) => i.message.includes('pool')),
    ).toBe(true);
    // Lands are illegal in the deck now; the reserve is granted.
    expect(
      validateLimitedDeck(TEST_DB, bigPool, [...legal.slice(0, LIMITED_DECK_SIZE - 1), 'forest'])
        .some((i) => i.message.includes('hold no lands')),
    ).toBe(true);
    expect(validateLimitedDeck(TEST_DB, bigPool, [...legal.slice(0, LIMITED_DECK_SIZE - 1), 'tok_fox']).some((i) => i.message.includes('token'))).toBe(true);
    expect(validateLimitedDeck(TEST_DB, pool, legal).some((i) => i.message.includes('pool'))).toBe(true);
  });
});

describe('bot draft', () => {
  it('passes packs and remains deterministic', () => {
    const a = startBotDraft(CARD_DB, 99);
    const b = startBotDraft(CARD_DB, 99);
    expect(a).toEqual(b);

    const firstPick = currentDraftPack(a)[0];
    const next = pickDraftCard(CARD_DB, a, firstPick);

    expect(next.picks[0]).toEqual([firstPick]);
    expect(next.pickIndex).toBe(1);
    expect(currentDraftPack(next)).toHaveLength(ECONOMY.limitedPackSize - 1);
  });

  it('rolls deterministic premium variants while free drafts carry no premium fields', () => {
    const premiumA = startBotDraft(CARD_DB, 909, { premium: true });
    const premiumB = startBotDraft(CARD_DB, 909, { premium: true });
    const free = startBotDraft(CARD_DB, 909);
    const freeRun = startDraftRun(CARD_DB, 909, 1000);

    expect(premiumA.packVariants).toEqual(premiumB.packVariants);
    expect(premiumA.currentPackVariants).toEqual(premiumB.currentPackVariants);
    expect(premiumA.packVariants).toHaveLength(3);
    expect(premiumA.packVariants?.[0]).toHaveLength(DRAFT_SEATS);
    expect(premiumA.packVariants?.[0][0]).toHaveLength(ECONOMY.limitedPackSize);
    expect(premiumA.packVariants?.flat(2).every((variant) => !variant.fullArt)).toBe(true);
    expect(free).not.toHaveProperty('packVariants');
    expect(free).not.toHaveProperty('currentPackVariants');
    expect(free).not.toHaveProperty('pickVariants');
    expect(freeRun).not.toHaveProperty('premium');
    expect(freeRun.draft).not.toHaveProperty('packVariants');
    const freeNext = pickDraftCard(CARD_DB, free, free.currentPacks[0][0], 0);
    expect(freeNext).not.toHaveProperty('packVariants');
    expect(freeNext).not.toHaveProperty('currentPackVariants');
    expect(freeNext).not.toHaveProperty('pickVariants');
  });

  it('keeps every premium variant aligned with its card through two pack rotations', () => {
    const initial = startBotDraft(CARD_DB, 1919, { premium: true });
    const originalSeatZero = draftPairs(initial.currentPacks[0], initial.currentPackVariants![0]);

    const once = pickDraftCard(CARD_DB, initial, initial.currentPacks[0][0], 0);
    expect(draftPairs(once.currentPacks[1], once.currentPackVariants![1])).toEqual(originalSeatZero.slice(1));
    expect(once.pickVariants).toEqual([initial.currentPackVariants![0][0]]);

    const beforeSecondBotPick = draftPairs(once.currentPacks[1], once.currentPackVariants![1]);
    const twice = pickDraftCard(CARD_DB, once, once.currentPacks[0][0], 0);
    const botChoice = twice.picks[1].at(-1)!;
    const removedIndex = beforeSecondBotPick.findIndex((slot) => slot.cardId === botChoice);
    const expectedAfterSecondPass = beforeSecondBotPick.filter((_, index) => index !== removedIndex);

    expect(removedIndex).toBeGreaterThanOrEqual(0);
    expect(draftPairs(twice.currentPacks[2], twice.currentPackVariants![2])).toEqual(expectedAfterSecondPass);

    let atNextPack = twice;
    while (atNextPack.packIndex === 0) {
      atNextPack = pickDraftCard(CARD_DB, atNextPack, atNextPack.currentPacks[0][0], 0);
    }
    expect(atNextPack.packIndex).toBe(1);
    expect(draftPairs(atNextPack.currentPacks[0], atNextPack.currentPackVariants![0])).toEqual(
      draftPairs(atNextPack.packs[1][0], atNextPack.packVariants![1][0]),
    );
  });

  it('completes a 3-pack bot draft and builds legal opponent decks', () => {
    let run = startDraftRun(CARD_DB, 101, 1000);
    while (run.draft && !run.draft.completed) {
      run = { ...run, draft: pickDraftCard(CARD_DB, run.draft, currentDraftPack(run.draft)[0]) };
    }

    const completed = completeDraftRun(CARD_DB, run);

    expect(completed.status).toBe('build');
    expect(completed.pool).toHaveLength(3 * ECONOMY.limitedPackSize);
    expect(completed.opponentDecks).toHaveLength(3);
    expect(completed.opponentLandReserves).toHaveLength(3);
    expect(completed.landReserve).toHaveLength(LAND_RESERVE_SIZE);
    completed.opponentLandReserves!.forEach((reserve) => {
      expect(firstReserveConfigIssue(CARD_DB, [completed.landReserve!, reserve])).toBeNull();
    });
    const matchRun = {
      ...completed,
      deck: buildLimitedDeck(CARD_DB, completed.pool),
      status: 'matches' as const,
    };
    expect(limitedDuelData(matchRun).landReserveOverride).toEqual([
      completed.landReserve,
      completed.opponentLandReserves![0],
    ]);
    completed.opponentDecks.forEach((deck, i) => {
      expect(deck).toHaveLength(LIMITED_DECK_SIZE);
      expect(validateLimitedDeck(CARD_DB, completed.draft!.picks[i + 1], deck).filter((issue) => issue.kind === 'error')).toHaveLength(0);
      expect(completed.opponentLandReserves![i]).toEqual(limitedLandReserve(CARD_DB, deck, completed.draft!.picks[i + 1]));
    });
  });

  it('does not treat C as a draft color when picking among lands', () => {
    const db: CardDb = {
      'green-pick': {
        id: 'green-pick',
        name: 'Green Pick',
        types: ['creature'],
        subtypes: [],
        cost: { generic: 0, pips: { G: 1 } },
        colors: ['G'],
        attack: 1,
        defense: 1,
        rarity: 'c',
      },
      'c-land': {
        id: 'c-land',
        name: 'Colorless Land',
        types: ['land'],
        subtypes: [],
        colors: [],
        manaAbility: ['C'],
        rarity: 'c',
      },
      'g-land': {
        id: 'g-land',
        name: 'Green Land',
        types: ['land'],
        subtypes: [],
        colors: [],
        manaAbility: ['G'],
        rarity: 'c',
      },
    };
    const picks = Array.from({ length: 5 }, () => 'green-pick');
    const pack = ['c-land', 'g-land'];
    const chosen = [...pack].sort(
      (a, b) => scorePick(db, b, picks, DEFAULT_PICKER, 0) - scorePick(db, a, picks, DEFAULT_PICKER, 0),
    )[0];
    expect(chosen).toBe('g-land');
    expect(scorePick(db, 'g-land', picks, DEFAULT_PICKER, 0) - scorePick(db, 'c-land', picks, DEFAULT_PICKER, 0)).toBe(3);
  });

  it('reproduces persona seats, picks, and opponent decks from the same seed', () => {
    const finish = (seed: number) => {
      let run = startDraftRun(CARD_DB, seed, 1000);
      while (run.draft && !run.draft.completed) {
        run = { ...run, draft: pickDraftCard(CARD_DB, run.draft, currentDraftPack(run.draft)[0]) };
      }
      return completeDraftRun(CARD_DB, run);
    };

    const a = finish(7301);
    const b = finish(7301);
    expect(a.draft?.personaIds).toEqual(b.draft?.personaIds);
    expect(a.draft?.picks).toEqual(b.draft?.picks);
    expect(a.opponentDecks).toEqual(b.opponentDecks);
  });

  it('auto-builds legal persona-drafted decks across 10 seeds, including mono-forcer and chaos seats', () => {
    for (let seed = 41; seed <= 50; seed++) {
      let run = startDraftRun(CARD_DB, seed, 1000);
      run.draft!.personaIds = [
        '',
        'dp-derek',
        'dp-cody',
        'dp-chris',
        'dp-tiffany',
        'dp-kevin',
        'dp-rachel',
        'dp-brandon',
      ];
      while (run.draft && !run.draft.completed) {
        run = { ...run, draft: pickDraftCard(CARD_DB, run.draft, currentDraftPack(run.draft)[0]) };
      }

      const completed = completeDraftRun(CARD_DB, run);
      completed.opponentDecks.forEach((deck, i) => {
        expect(deck, `seed ${seed}, seat ${i + 1}`).toHaveLength(LIMITED_DECK_SIZE);
        expect(
          validateLimitedDeck(CARD_DB, completed.draft!.picks[i + 1], deck).filter((issue) => issue.kind === 'error'),
          `seed ${seed}, seat ${i + 1}`,
        ).toHaveLength(0);
      });
    }
  }, 30_000);

  it('advances persona familiarity per completed draft and clamps the reveal tier at 4', () => {
    const state = freshLimitedState();
    const run = startDraftRun(CARD_DB, 616, 1000);
    const seated = run.draft!.personaIds.filter((id) => id !== '');
    const absent = DRAFT_PERSONAS.map((p) => p.id).find((id) => !seated.includes(id))!;

    // Tier 1 before any completed draft — a first meeting shows name+portrait.
    expect(personaRevealTier(state, seated[0])).toBe(1);

    for (let drafts = 1; drafts <= 5; drafts++) {
      recordDraftEncounters(state, run);
      for (const id of seated) {
        expect(state.personaSeen[id], id).toBe(drafts);
        expect(personaRevealTier(state, id), id).toBe(Math.min(4, drafts + 1));
      }
    }
    // Personas not at the table learn nothing.
    expect(state.personaSeen[absent]).toBeUndefined();
  });

  it('carries the matching draft opponent persona into duel data', () => {
    const draft = startDraftRun(CARD_DB, 808, 1000);
    for (let matchIndex = 0; matchIndex < 3; matchIndex++) {
      draft.matchIndex = matchIndex;
      expect(limitedDuelData(draft).limited.opponentPersonaId).toBe(draft.draft!.personaIds[matchIndex + 1]);
    }
  });
});

describe('limited rewards', () => {
  it('charges the Premium Draft fee only when affordable', () => {
    const save = freshSave(0);
    save.gold = ECONOMY.premiumDraftEntry;
    expect(payPremiumDraftEntry(save, '2026-07-14')).toBe(true);
    expect(save.gold).toBe(0);

    save.gold = ECONOMY.premiumDraftEntry - 1;
    expect(payPremiumDraftEntry(save, '2026-07-14')).toBe(false);
    expect(save.gold).toBe(ECONOMY.premiumDraftEntry - 1);
  });

  it('grants all 45 premium picks with their rolled variants exactly once', () => {
    const run = finishDraft(4242, true);
    const save = freshSave(0);
    const ids = [...run.draft!.picks[0]];
    const variants = run.draft!.pickVariants!.map((variant) => ({ ...variant }));

    const results = grantPremiumDraftPool(save, CARD_DB, run);

    expect(results).toHaveLength(45);
    expect(results.map((result) => result.cardId)).toEqual(ids);
    expect(results.map(({ frame, holo, fullArt }) => ({ frame, holo, fullArt }))).toEqual(variants);
    const expectedVariants: Record<string, Record<string, number>> = {};
    for (const result of results) {
      if (result.dupeGold > 0) continue;
      const perCard = (expectedVariants[result.cardId] ??= {});
      const key = variantKey({ frame: result.frame, holo: result.holo, fullArt: result.fullArt });
      perCard[key] = (perCard[key] ?? 0) + 1;
    }
    expect(save.collectionVariants).toEqual(expectedVariants);
    expect(save.collection).toEqual(
      Object.fromEntries(
        Object.entries(expectedVariants).map(([id, perVariant]) => [
          id,
          Object.values(perVariant).reduce((sum, count) => sum + count, 0),
        ]),
      ),
    );

    const completed = completeDraftRun(CARD_DB, run);
    const collectionAfterFirstGrant = structuredClone(save.collection);
    const variantsAfterFirstGrant = structuredClone(save.collectionVariants);
    const goldAfterFirstGrant = save.gold;
    const noteAfterFirstGrant = structuredClone(save.limited.premiumGrant);
    expect(noteAfterFirstGrant).toBeTruthy();
    expect(grantPremiumDraftPool(save, CARD_DB, completed)).toEqual([]);
    expect(save.collection).toEqual(collectionAfterFirstGrant);
    expect(save.collectionVariants).toEqual(variantsAfterFirstGrant);
    expect(save.gold).toBe(goldAfterFirstGrant);
    // A second payment (LimitedScene.create after the draft scene paid) keeps the note.
    expect(save.limited.premiumGrant).toEqual(noteAfterFirstGrant);
  });

  it('melts plain premium picks past the playset exactly like pack opening', () => {
    const run = finishDraft(5252, true);
    const cardId = run.draft!.picks[0][0];
    run.draft!.picks[0] = Array.from({ length: 45 }, () => cardId);
    run.draft!.pickVariants = Array.from({ length: 45 }, () => ({ ...PLAIN_VARIANT }));
    const save = freshSave(0);

    const results = grantPremiumDraftPool(save, CARD_DB, run);
    const dupeGold = ECONOMY.dupeGold[def(CARD_DB, cardId).rarity];

    expect(results).toHaveLength(45);
    expect(results.filter((result) => result.dupeGold === dupeGold)).toHaveLength(41);
    expect(save.collection[cardId]).toBe(4);
    expect(save.collectionVariants[cardId]).toEqual({ [variantKey(PLAIN_VARIANT)]: 4 });
    expect(save.gold).toBe(41 * dupeGold);
  });

  it('keeps special premium variants past the playset', () => {
    const run = finishDraft(5353, true);
    const cardId = run.draft!.picks[0][0];
    const special: CardVariant = { frame: 'gold', holo: 'shiny', fullArt: false };
    run.draft!.picks[0] = Array.from({ length: 45 }, () => cardId);
    run.draft!.pickVariants = Array.from({ length: 45 }, () => ({ ...special }));
    const save = freshSave(0);

    const results = grantPremiumDraftPool(save, CARD_DB, run);

    expect(results.every((result) => result.dupeGold === 0)).toBe(true);
    expect(save.collection[cardId]).toBe(45);
    expect(save.collectionVariants[cardId]).toEqual({ [variantKey(special)]: 45 });
    expect(save.gold).toBe(0);
  });

  it('grants nothing for free drafts', () => {
    const freeRun = finishDraft(6262, false);
    const save = freshSave(0);

    expect(grantPremiumDraftPool(save, CARD_DB, freeRun)).toEqual([]);
    expect(save.collection).toEqual({});
    expect(save.collectionVariants).toEqual({});
  });

  it('stamps premium draft history with no Premium run-end reward', () => {
    const save = freshSave(0);
    const run = startDraftRun(CARD_DB, 7272, 1000, { premium: true });
    run.status = 'matches';
    save.limited.activeRun = run;

    applyLimitedMatchResult(save, 'easy', false, '2026-07-14', 'dual', 2000);
    applyLimitedMatchResult(save, 'medium', false, '2026-07-14', 'dual', 3000);
    const result = applyLimitedMatchResult(save, 'hard', false, '2026-07-14', 'dual', 4000);

    expect(result.gold).toBe(0);
    expect(save.limited.history[0]).toMatchObject({ mode: 'draft', premium: true, rewardGold: result.gold });

    const freeSave = freshSave(0);
    const freeRun = startDraftRun(CARD_DB, 7273, 1000);
    freeRun.status = 'matches';
    freeSave.limited.activeRun = freeRun;
    applyLimitedMatchResult(freeSave, 'easy', false, '2026-07-14', 'dual', 2000);
    applyLimitedMatchResult(freeSave, 'medium', false, '2026-07-14', 'dual', 3000);
    applyLimitedMatchResult(freeSave, 'hard', false, '2026-07-14', 'dual', 4000);
    expect(freeSave.limited.history[0]).not.toHaveProperty('premium');
  });

  it('records match stats and pays run-end gold without adding cards', () => {
    const save = freshSave(0);
    const run = startDraftRun(CARD_DB, 202, 1000);
    run.status = 'matches';
    save.limited.activeRun = run;

    const r1 = applyLimitedMatchResult(save, 'easy', true, '2026-07-08', 'dual', 2000);
    expect(r1).toMatchObject({ runOver: false, wins: 1, losses: 0, gold: ECONOMY.firstWinOfDayBonus });
    expect(save.gold).toBe(ECONOMY.firstWinOfDayBonus);
    expect(save.collection).toEqual({});

    const r2 = applyLimitedMatchResult(save, 'medium', false, '2026-07-08', 'dual', 3000);
    expect(r2).toMatchObject({ runOver: false, wins: 1, losses: 1, gold: 0 });

    const r3 = applyLimitedMatchResult(save, 'hard', true, '2026-07-08', 'dual', 4000);
    expect(r3).toMatchObject({ runOver: true, wins: 2, losses: 1, gold: ECONOMY.limitedRunGold[2] });
    expect(save.limited.activeRun).toBeNull();
    expect(save.limited.bestDraftWins).toBe(2);
    expect(save.limited.history[0]).toMatchObject({
      mode: 'draft',
      seed: 202,
      wins: 2,
      losses: 1,
      deckStyle: 'dual',
      rewardGold: ECONOMY.limitedRunGold[2],
    });
    expect(save.stats.wins).toBe(2);
    expect(save.stats.losses).toBe(1);
    expect(save.collection).toEqual({});
  });
});

/**
 * The Premium draft note (plan 1.9 I7): the grant's per-card result exists only
 * when the draft completes, so the grant stores its summary with the run and
 * the Deck Builder reads it back on every visit of the run's Build step,
 * reloads included, through `storedPremiumGrant`.
 */
describe('the Premium draft note is stored by the grant', () => {
  function memoryStorage() {
    const raw = new Map<string, string>();
    return {
      getItem: (key: string) => raw.get(key) ?? null,
      setItem: (key: string, value: string) => void raw.set(key, value),
      removeItem: (key: string) => void raw.delete(key),
    };
  }

  /** What the draft screen does on the last pick: grant, complete, one flush. */
  function completeDraft(manager: SaveManager, run: LimitedRun): void {
    grantPremiumDraftPool(manager.data, CARD_DB, run);
    manager.data.limited.activeRun = completeDraftRun(CARD_DB, run);
    manager.flush();
  }

  /** A Premium draft of 45 plain copies of one card: 4 kept, 41 melted. */
  function meltingPremiumDraft(seed: number): { run: LimitedRun; cardId: string } {
    const run = finishDraft(seed, true);
    const cardId = run.draft!.picks[0][0];
    run.draft!.picks[0] = Array.from({ length: 45 }, () => cardId);
    run.draft!.pickVariants = Array.from({ length: 45 }, () => ({ ...PLAIN_VARIANT }));
    return { run, cardId };
  }

  it('stores the counts and run id of a completed Premium draft, and keeps them across a reload in Build', () => {
    const storage = memoryStorage();
    const manager = new SaveManager(storage, 1000);
    const { run, cardId } = meltingPremiumDraft(9191);
    const dupeGold = ECONOMY.dupeGold[def(CARD_DB, cardId).rarity];

    completeDraft(manager, run);

    const expected = { runId: run.id, drafted: 45, added: 4, converted: 41, gold: 41 * dupeGold };
    expect(storedPremiumGrant(manager.data.limited)).toEqual(expected);

    const reloaded = new SaveManager(storage, 2000);
    expect(reloaded.data.limited.activeRun?.status).toBe('build');
    expect(storedPremiumGrant(reloaded.data.limited)).toEqual(expected);
  });

  it('reads as no note once the run is retired or a new run starts', () => {
    const storage = memoryStorage();
    const manager = new SaveManager(storage, 1000);
    completeDraft(manager, finishDraft(9292, true));
    expect(storedPremiumGrant(manager.data.limited)).not.toBeNull();

    manager.data.limited.activeRun = null;
    expect(storedPremiumGrant(manager.data.limited)).toBeNull();
    manager.flush();
    expect(storedPremiumGrant(new SaveManager(storage, 2000).data.limited)).toBeNull();

    const next = new SaveManager(memoryStorage(), 1000);
    completeDraft(next, finishDraft(9393, true));
    expect(storedPremiumGrant(next.data.limited)).not.toBeNull();
    next.data.limited.activeRun = startDraftRun(CARD_DB, 9494, 3000, { premium: true });
    expect(storedPremiumGrant(next.data.limited)).toBeNull();
  });

  it('stores no note for a Free draft', () => {
    const manager = new SaveManager(memoryStorage(), 1000);
    completeDraft(manager, finishDraft(9595, false));

    expect(storedPremiumGrant(manager.data.limited)).toBeNull();
    expect(manager.data.limited).not.toHaveProperty('premiumGrant');
  });

  it('stores no note when no card was drafted', () => {
    const manager = new SaveManager(memoryStorage(), 1000);
    const run = finishDraft(9696, true);
    run.draft!.picks[0] = [];
    run.draft!.pickVariants = [];

    completeDraft(manager, run);

    expect(storedPremiumGrant(manager.data.limited)).toBeNull();
    expect(manager.data.limited).not.toHaveProperty('premiumGrant');
  });
});

function finishDraft(seed: number, premium: boolean) {
  let run = startDraftRun(CARD_DB, seed, 1000, premium ? { premium: true } : {});
  while (run.draft && !run.draft.completed) {
    run = {
      ...run,
      draft: pickDraftCard(CARD_DB, run.draft, currentDraftPack(run.draft)[0], 0),
    };
  }
  return run;
}

function draftPairs(cards: readonly string[], variants: readonly CardVariant[]) {
  return cards.map((cardId, index) => ({ cardId, variant: variants[index] }));
}

/**
 * Limited basics were allocated by strict alternation (`palette[i % n]`), so a
 * deck with twelve red pips and three blue drew five Mountains and five
 * Islands. Ten lands and no way to shuffle out of a bad draw makes Limited the
 * mode where that hurts most.
 */
describe('limited basics follow pip demand, with a floor per colour', () => {
  const countOf = (ids: readonly string[]): Record<string, number> => {
    const out: Record<string, number> = {};
    for (const id of ids) out[id] = (out[id] ?? 0) + 1;
    return out;
  };
  const cardWithPip = (color: Color): CardDef =>
    Object.values(CARD_DB).find((card) =>
      (card.cost?.pips?.[color] ?? 0) > 0 && !isType(card, 'land') && !card.token)!;

  const red = cardWithPip('R');
  const blue = cardWithPip('U');

  it('gives the heavier colour the larger share', () => {
    // Sized in PIPS, not cards, because that is what the allocator reads.
    const deck = [...Array(12).fill(red.id), ...Array(3).fill(blue.id)];
    const counts = countOf(limitedBasics(CARD_DB, deck, 10));
    expect(counts['land-mountain']).toBeGreaterThan(counts['land-island']);
    expect(counts['land-mountain'] + counts['land-island']).toBe(10);
  });

  it('never leaves a splash with zero sources', () => {
    // The floor is the point: pure largest-remainder rounding can hand a
    // one-pip splash nothing, which is worse than the alternation it replaced.
    const deck = [...Array(30).fill(red.id), blue.id];
    const counts = countOf(limitedBasics(CARD_DB, deck, 10));
    expect(counts['land-island']).toBeGreaterThanOrEqual(1);
    expect(counts['land-mountain']).toBe(10 - counts['land-island']);
  });

  it('fills every slot for a mono-colour deck', () => {
    expect(countOf(limitedBasics(CARD_DB, Array(10).fill(red.id), 10)))
      .toEqual({ 'land-mountain': 10 });
  });

  it('always returns exactly the slots asked for', () => {
    for (const slots of [0, 1, 2, 5, 10]) {
      expect(limitedBasics(CARD_DB, [red.id, blue.id], slots)).toHaveLength(slots);
    }
  });

  it('falls back to Plains when the deck has no colours at all', () => {
    expect(countOf(limitedBasics(CARD_DB, [], 10))).toEqual({ 'land-plains': 10 });
  });

  it('ranks by demand when there are fewer slots than colours', () => {
    // Five duals selected leaves few basic slots; something has to give, and
    // the colour the deck actually leans on should be what survives.
    const deck = [...Array(20).fill(red.id), blue.id];
    expect(limitedBasics(CARD_DB, deck, 1)).toEqual(['land-mountain']);
  });

  it('keeps the whole reserve at ten lands through limitedLandReserve', () => {
    const deck = [...Array(12).fill(red.id), ...Array(3).fill(blue.id)];
    expect(limitedLandReserve(CARD_DB, deck, [], [])).toHaveLength(10);
  });

  describe('with basics the player picked', () => {
    const deck = [...Array(12).fill(red.id), ...Array(3).fill(blue.id)];
    const picked = [...Array(5).fill('land-mountain'), ...Array(3).fill('land-island'), ...Array(2).fill('land-swamp')];
    const duals = Object.values(CARD_DB).filter(isDualLand).slice(0, 2).map((card) => card.id);

    it('puts exactly those basics in the Warchest, off-colour ones included', () => {
      const reserve = limitedLandReserve(CARD_DB, deck, [], [], picked);
      expect(countOf(reserve)).toEqual({ 'land-mountain': 5, 'land-island': 3, 'land-swamp': 2 });
      expect(firstReserveConfigIssue(CARD_DB, [reserve, reserve])).toBeNull();
    });

    it('takes room for a dual off the basic there is most of, and keeps ten lands', () => {
      const reserve = limitedLandReserve(CARD_DB, deck, duals, duals, picked);
      expect(reserve).toHaveLength(LAND_RESERVE_SIZE);
      expect(countOf(reserve.filter((id) => !duals.includes(id)))).toEqual({ 'land-mountain': 3, 'land-island': 3, 'land-swamp': 2 });
    });

    it('fills room a dropped dual leaves with the colour the deck is shortest of', () => {
      const reserve = limitedLandReserve(CARD_DB, deck, [], [], picked.slice(1));
      expect(countOf(reserve)).toEqual({ 'land-mountain': 5, 'land-island': 3, 'land-swamp': 2 });
    });

    it('remembers them from the saved run, and reads the game\'s own split as nobody\'s pick', () => {
      const own = limitedLandReserve(CARD_DB, deck, duals, duals, picked);
      const auto = limitedLandReserve(CARD_DB, deck, duals, duals);
      const kept = chosenLimitedBasics(CARD_DB, { deck, landReserve: own });
      expect(limitedLandReserve(CARD_DB, deck, duals, duals, kept)).toEqual(own);
      expect(chosenLimitedBasics(CARD_DB, { deck, landReserve: auto })).toBeNull();
      expect(chosenLimitedBasics(CARD_DB, { deck })).toBeNull();
    });
  });

  it('reads pips rather than card counts', () => {
    // A fixed fixture keeps this gate live even if the catalog's first
    // red/blue cards ever happen to have equal pip counts.
    const db: CardDb = {
      heavy_red: {
        id: 'heavy_red',
        name: 'Heavy Red',
        types: ['creature'],
        subtypes: [],
        cost: { generic: 0, pips: { R: 2 } },
        colors: ['R'],
        attack: 1,
        defense: 1,
        rarity: 'c',
      },
      light_blue: {
        id: 'light_blue',
        name: 'Light Blue',
        types: ['creature'],
        subtypes: [],
        cost: { generic: 0, pips: { U: 1 } },
        colors: ['U'],
        attack: 1,
        defense: 1,
        rarity: 'c',
      },
    };
    const deck = [...Array(6).fill('heavy_red'), ...Array(6).fill('light_blue')];
    const counts = countOf(limitedBasics(db, deck, 10));

    expect(counts).toEqual({ 'land-mountain': 6, 'land-island': 4 });
  });
});
