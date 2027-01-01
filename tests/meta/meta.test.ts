import { describe, expect, it, vi } from 'vitest';
import { ECONOMY, RULES } from '../../src/config/rules';
import { packPriceForSku } from '../../src/meta/boosterSkus';
import { CARD_DB } from '../../src/data/catalog';
import { DARLINGS_PRECONS } from '../../src/data/darlingsPrecons';
import { DRAFT_PERSONAS } from '../../src/data/draftPersonas';
import { STARTER_DECKS, THEME_DECKS } from '../../src/data/starterDecks';
import { createRngState } from '../../src/engine/rng';
import {
  addCard,
  addCards,
  bestOwnedVariant,
  displayVariantFor,
  ownedVariants,
  PLAYSET,
  shardableCount,
  shardExcess,
  shardGold,
} from '../../src/meta/Collection';
import { validateDeck } from '../../src/meta/DeckStorage';
import { deckHealth } from '../../src/meta/deckRepair';
import {
  applyGauntletResult,
  applyMatchResult,
  buyThemeDeck,
  claimFreeStarter,
  cloneShopDeck,
  deckProductCardIds,
  grantDeckCards,
  ownsEveryDeckCard,
  shopDeckOwned,
  grantedDeckBuild,
  previewDeckGrant,
  spendGold,
} from '../../src/meta/Economy';
import { assignDraftPersonas } from '../../src/meta/draftPicker';
import { startDraftRun } from '../../src/meta/Limited';
import { openPack, packPool } from '../../src/meta/PackOpener';
import { CURRENT_SAVE_VERSION, freshSave, SaveManager, UNREADABLE_SAVE_KEY, type SaveData } from '../../src/meta/SaveManager';
import { PLAIN_VARIANT, shardValue, TIER_RANK, variantKey, variantRank } from '../../src/meta/variants';
import { deckOf, TEST_DB } from '../helpers';

function fakeStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> & {
  raw: Map<string, string>;
} {
  const raw = new Map<string, string>();
  return {
    raw,
    getItem: (k) => raw.get(k) ?? null,
    setItem: (k, v) => void raw.set(k, v),
    removeItem: (k) => void raw.delete(k),
  };
}

/** Invariant: per-card variant counts sum to the aggregate collection count. */
function expectVariantSumInvariant(save: SaveData): void {
  for (const [id, total] of Object.entries(save.collection)) {
    const sum = Object.values(save.collectionVariants[id] ?? {}).reduce((s, n) => s + n, 0);
    expect(sum).toBe(total);
  }
  for (const id of Object.keys(save.collectionVariants)) {
    expect(save.collection[id]).toBeGreaterThan(0);
  }
}

describe('SaveManager', () => {
  it('round-trips through storage', () => {
    const storage = fakeStorage();
    const a = new SaveManager(storage);
    a.data.gold = 777;
    a.data.collection['bear'] = 3;
    a.data.collectionVariants['bear'] = {
      [variantKey(PLAIN_VARIANT)]: 2,
      [variantKey({ frame: 'gold', holo: 'void', fullArt: false })]: 1,
    };
    a.flush();

    const b = new SaveManager(storage);
    expect(b.data.gold).toBe(777);
    expect(b.data.collection['bear']).toBe(3);
    expect(b.data.collectionVariants['bear']).toEqual({
      [variantKey(PLAIN_VARIANT)]: 2,
      [variantKey({ frame: 'gold', holo: 'void', fullArt: false })]: 1,
    });
  });

  it('knows a first launch from a returning or damaged save', () => {
    const storage = fakeStorage();
    const first = new SaveManager(storage);
    expect(first.firstLaunch).toBe(true);
    first.flush();
    expect(new SaveManager(storage).firstLaunch).toBe(false);
    const damaged = fakeStorage();
    damaged.raw.set('darlingblades.save.v1', '{not json');
    expect(new SaveManager(damaged).firstLaunch).toBe(false);
  });

  it('recovers from corrupt data, keeping a copy of the unreadable blob', () => {
    const storage = fakeStorage();
    storage.raw.set('darlingblades.save.v1', '{not json');
    const m = new SaveManager(storage);
    expect(m.data.gold).toBe(0);
    expect(m.data.version).toBe(CURRENT_SAVE_VERSION);
    expect(m.loadStatus).toBe('recovered');
    // The first write replaces the slot; the copy is what survives it.
    m.flush();
    expect(storage.raw.get(UNREADABLE_SAVE_KEY)).toBe('{not json');
  });

  it.each(['darlingblades.save.v1', 'waifutcg.save.v1'])(
    'keeps %s intact after a transient read failure until a new load succeeds',
    (slot) => {
      const storage = fakeStorage();
      const original = JSON.stringify({ ...freshSave(0), gold: 1000 });
      storage.raw.set(slot, original);
      const read = vi.spyOn(storage, 'getItem').mockImplementation((key) => {
        if (key === slot) throw new Error('Storage busy');
        return storage.raw.get(key) ?? null;
      });
      const blocked = new SaveManager(storage);
      read.mockRestore();
      expect(blocked.loadStatus).toBe('unavailable');
      expect(blocked.readOnly).toBe(true);
      blocked.touch();
      blocked.flush();
      expect(blocked.replace(freshSave(1))).toBe(false);
      blocked.reset();
      expect(storage.raw).toEqual(new Map([[slot, original]]));
      const retry = new SaveManager(storage);
      expect(retry.readOnly).toBe(false);
      expect(retry.data.gold).toBe(1000);
    },
  );

  it.each(['no room', 'missing copy', 'wrong copy', 'unreadable copy'])(
    'protects the original through a background flush when backup verification fails (%s)',
    (failure) => {
      const storage = fakeStorage();
      const original = '{"version":38,"gold":999';
      storage.raw.set('darlingblades.save.v1', original);
      const blocked = new SaveManager({
        ...storage,
        setItem(key, value) {
          if (key === UNREADABLE_SAVE_KEY) {
            if (failure === 'no room') throw new Error('QuotaExceededError');
            if (failure === 'missing copy') return;
            if (failure === 'wrong copy') value = 'older backup';
          }
          storage.setItem(key, value);
        },
        getItem(key) {
          if (key === UNREADABLE_SAVE_KEY && failure === 'unreadable copy') throw new Error('Storage busy');
          return storage.getItem(key);
        },
      });
      expect(blocked.loadStatus).toBe('backup-failed');
      expect(blocked.unbackedSave).toBe(original);
      expect(blocked.readOnly).toBe(true);
      blocked.flush();
      expect(blocked.replace(freshSave(1))).toBe(false);
      blocked.reset();
      expect(storage.getItem('darlingblades.save.v1')).toBe(original);
      // After freeing space, a reload can finally resume safe writes.
      const retry = new SaveManager(storage);
      expect(retry.loadStatus).toBe('recovered');
      retry.data.gold = 321;
      retry.flush();
      expect(storage.getItem(UNREADABLE_SAVE_KEY)).toBe(original);
      expect(new SaveManager(storage).data.gold).toBe(321);
    },
  );

  it('does not mistake an empty unreadable slot for a first launch', () => {
    const storage = fakeStorage();
    storage.raw.set('darlingblades.save.v1', '');
    const manager = new SaveManager(storage);
    expect(manager.loadStatus).toBe('recovered');
    manager.flush();
    expect(storage.getItem(UNREADABLE_SAVE_KEY)).toBe('');
  });

  it('keeps a copy when the blob has no usable version, or migration throws on it', () => {
    const storage = fakeStorage();
    storage.raw.set('darlingblades.save.v1', '{"gold":5}');
    expect(new SaveManager(storage).loadStatus).toBe('recovered');
    expect(storage.raw.get(UNREADABLE_SAVE_KEY)).toBe('{"gold":5}');

    const blob = JSON.stringify({ ...freshSave(0), gold: 321 });
    storage.raw.set('darlingblades.save.v1', blob);
    const spy = vi.spyOn(SaveManager.prototype, 'migrate').mockImplementation(() => {
      throw new Error('migration bug');
    });
    try {
      const m = new SaveManager(storage);
      expect(m.loadStatus).toBe('recovered');
      expect(m.data.gold).toBe(0);
    } finally {
      spy.mockRestore();
    }
    expect(storage.raw.get(UNREADABLE_SAVE_KEY)).toBe(blob);
  });

  it('never writes over a save from a newer version', () => {
    const storage = fakeStorage();
    const newer = JSON.stringify({ version: CURRENT_SAVE_VERSION + 1, gold: 9000 });
    storage.raw.set('darlingblades.save.v1', newer);
    const m = new SaveManager(storage);
    expect(m.loadStatus).toBe('newer');
    expect(m.readOnly).toBe(true);
    m.data.gold = 1;
    m.touch();
    m.flush();
    expect(m.replace(freshSave(0))).toBe(false);
    m.reset();
    expect(storage.raw.get('darlingblades.save.v1')).toBe(newer);
    expect(storage.raw.has(UNREADABLE_SAVE_KEY)).toBe(false);
  });

  it('reports a failed write once, and keeps playing on the in-memory save', () => {
    const storage = fakeStorage();
    const m = new SaveManager({
      ...storage,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    });
    const onWriteFailure = vi.fn();
    m.onWriteFailure = onWriteFailure;
    m.data.gold = 50;
    m.flush();
    m.flush();
    expect(onWriteFailure).toHaveBeenCalledTimes(1);
    expect(m.data.gold).toBe(50);
  });

  it('starts fresh saves with auto-skip off', () => {
    expect(freshSave(0).settings.autoSkip).toBe(false);
  });

  it('reads a save left under the legacy waifutcg key (rename survival)', () => {
    // A save written before the WaifuTCG                     Darling Blades rename must still load.
    const storage = fakeStorage();
    const a = new SaveManager(storage);
    a.data.gold = 512;
    a.data.collection['bear'] = 2;
    // Simulate a pre-rename blob: move the flushed data to the legacy key.
    a.flush();
    const blob = storage.raw.get('darlingblades.save.v1')!;
    storage.raw.delete('darlingblades.save.v1');
    storage.raw.set('waifutcg.save.v1', blob);
    const b = new SaveManager(storage);
    expect(b.data.version).toBe(CURRENT_SAVE_VERSION);
    expect(b.data.gold).toBe(512);
    expect(b.data.collection['bear']).toBe(2);
    // The new key takes precedence when both exist.
    storage.raw.set('darlingblades.save.v1', blob.replace('"gold":512', '"gold":999'));
    const c = new SaveManager(storage);

    expect(c.data.gold).toBe(999);
  });

  it('reset() wipes storage and the in-memory blob back to a fresh save', () => {
    const storage = fakeStorage();
    const m = new SaveManager(storage);
    m.data.gold = 4200;
    m.data.collection['bear'] = 3;
    m.data.decks.push({ id: 'd1', name: 'Mine', cards: ['bear'], heroCardId: null, landStyle: null });
    m.data.starterChosen = 'so-crimson';
    m.data.stats.wins = 9;
    m.flush();
    // A leftover legacy blob must be cleared too, or a reload would resurrect it.
    storage.raw.set('waifutcg.save.v1', storage.raw.get('darlingblades.save.v1')!);

    m.reset(1234);

    // Storage: both slots gone, so a fresh SaveManager boots clean.
    expect(storage.raw.has('darlingblades.save.v1')).toBe(false);
    expect(storage.raw.has('waifutcg.save.v1')).toBe(false);
    // In-memory (shared reference) is a fresh save.
    expect(m.data.gold).toBe(0);
    expect(m.data.collection).toEqual({});
    expect(m.data.decks).toEqual([]);
    expect(m.data.starterChosen).toBeNull();
    expect(m.data.stats.wins).toBe(0);
    expect(m.data.version).toBe(CURRENT_SAVE_VERSION);
    expect(m.data.createdAt).toBe(1234);
    // A subsequent boot from the same storage is also fresh.
    expect(new SaveManager(storage).data.gold).toBe(0);
  });
});
describe('collection and economy', () => {
  it('a PLAIN 5th copy melts to gold at the tier rate and is not recorded', () => {
    const save = freshSave(0);
    for (let i = 0; i < PLAYSET; i++) {
      expect(addCard(save, TEST_DB, 'bear', PLAIN_VARIANT).dupeGold).toBe(0);
    }
    const fifth = addCard(save, TEST_DB, 'bear'); // variant defaults to PLAIN
    expect(fifth.dupeGold).toBe(ECONOMY.dupeGold.c);
    expect(fifth.isNew).toBe(false);
    expect(fifth.isNewVariant).toBe(false);
    expect(save.collection['bear']).toBe(4);
    expect(save.collectionVariants['bear']).toEqual({ [variantKey(PLAIN_VARIANT)]: 4 });
    expect(save.gold).toBe(ECONOMY.dupeGold.c);
    expectVariantSumInvariant(save);
    expect(addCard(save, TEST_DB, 'dt_rhino')).toMatchObject({ isNew: true, tier: 'sr' });
  });

  it('a SPECIAL 5th copy is always kept and recorded (collector value)', () => {
    const save = freshSave(0);
    for (let i = 0; i < PLAYSET; i++) addCard(save, TEST_DB, 'bear');
    const special = addCard(save, TEST_DB, 'bear', { frame: 'gold', holo: 'none', fullArt: false });
    expect(special.dupeGold).toBe(0);
    expect(special.isNew).toBe(false);
    expect(special.isNewVariant).toBe(true);
    expect(save.collection['bear']).toBe(5); // aggregate grows past the playset
    expect(save.collectionVariants['bear']).toEqual({
      [variantKey(PLAIN_VARIANT)]: 4,
      [variantKey({ frame: 'gold', holo: 'none', fullArt: false })]: 1,
    });
    //                and a repeat of the same special variant is still recorded, not melted
    const again = addCard(save, TEST_DB, 'bear', { frame: 'gold', holo: 'none', fullArt: false });
    expect(again).toMatchObject({ dupeGold: 0, isNewVariant: false });
    expect(save.collection['bear']).toBe(6);
    expect(save.gold).toBe(0);
    expectVariantSumInvariant(save);
  });

  it('a Full Art copy never auto-melts even with a plain frame and no holo', () => {
    const save = freshSave(0);
    const fullArt = { frame: 'white', holo: 'none', fullArt: true } as const;
    for (let i = 0; i < PLAYSET + 1; i++) {
      expect(addCard(save, TEST_DB, 'bear', fullArt).dupeGold).toBe(0);
    }
    expect(save.collection.bear).toBe(PLAYSET + 1);
    expect(save.collectionVariants.bear).toEqual({ [variantKey(fullArt)]: PLAYSET + 1 });
    expect(save.gold).toBe(0);
  });

  it('per-variant playset: a PLAIN copy is kept while you hold < 4 PLAIN (even past 4 total)', () => {
    const save = freshSave(0);
    // Four SPECIAL copies (gold|none)                    aggregate hits the playset               
    for (let i = 0; i < PLAYSET; i++) {
      addCard(save, TEST_DB, 'bear', { frame: 'gold', holo: 'none', fullArt: false });
    }
    expect(save.collection['bear']).toBe(4);
    //                but a PLAIN copy is judged on its own count (0 plain < 4), so it's kept.
    const plain = addCard(save, TEST_DB, 'bear', PLAIN_VARIANT);
    expect(plain.dupeGold).toBe(0);
    expect(plain.isNewVariant).toBe(true);
    expect(save.collection['bear']).toBe(5);
    expect(save.collectionVariants['bear']).toEqual({
      [variantKey({ frame: 'gold', holo: 'none', fullArt: false })]: 4,
      [variantKey(PLAIN_VARIANT)]: 1,
    });
    expectVariantSumInvariant(save);
  });

  it('shardExcess sells copies past the per-variant playset at the variant-scaled rate', () => {

    const save = freshSave(0);
    // 5 blue|none + 6 red|none (specials accumulate, never auto-melt).
    for (let i = 0; i < 5; i++) addCard(save, TEST_DB, 'bear', { frame: 'blue', holo: 'none', fullArt: false });
    for (let i = 0; i < 6; i++) addCard(save, TEST_DB, 'bear', { frame: 'red', holo: 'none', fullArt: false });
    expect(save.collection['bear']).toBe(11);

    const expectGold =
      shardValue('c', { frame: 'blue', holo: 'none', fullArt: false }) * 1 + // 1 over the cap
      shardValue('c', { frame: 'red', holo: 'none', fullArt: false }) * 2; // 2 over the cap
    expect(shardableCount(save, 'bear')).toBe(3);
    expect(shardGold(save, TEST_DB, 'bear')).toBe(expectGold);

    const res = shardExcess(save, TEST_DB, 'bear');
    expect(res).toEqual({ gold: expectGold, copies: 3, clearedDisplayPin: false });
    expect(save.gold).toBe(expectGold);
    // Each over-cap variant is reduced to exactly the playset; plainless card gone.
    expect(save.collectionVariants['bear']).toEqual({
      [variantKey({ frame: 'blue', holo: 'none', fullArt: false })]: 4,
      [variantKey({ frame: 'red', holo: 'none', fullArt: false })]: 4,
    });
    expect(save.collection['bear']).toBe(8);
    expectVariantSumInvariant(save);
    // A second shard is a no-op                    nothing is over the cap now.
    expect(shardExcess(save, TEST_DB, 'bear')).toEqual({ gold: 0, copies: 0, clearedDisplayPin: false });
  });

  it('shardValue: a plain copy shards for exactly dupeGold; specials pay more', () => {
    expect(shardValue('c', PLAIN_VARIANT)).toBe(ECONOMY.dupeGold.c);
    expect(shardValue('ur', PLAIN_VARIANT)).toBe(ECONOMY.dupeGold.ur);
    expect(shardValue('c', { frame: 'gold', holo: 'void', fullArt: false })).toBeGreaterThan(ECONOMY.dupeGold.c);
    // Higher frame/holo                     strictly more gold.
    expect(shardValue('sr', { frame: 'black', holo: 'void', fullArt: false })).toBeGreaterThan(
      shardValue('sr', { frame: 'blue', holo: 'none', fullArt: false }),
    );
    expect(shardValue('ur', { frame: 'white', holo: 'none', fullArt: true })).toBe(12_500);
  });

  it('shardExcess handles a legacy plain-only aggregate (no variant record)', () => {
    const save = freshSave(0);
    save.collection['bear'] = 6; // pre-variant shape: aggregate, no collectionVariants entry
    expect(shardableCount(save, 'bear')).toBe(2);
    const res = shardExcess(save, TEST_DB, 'bear');
    expect(res.copies).toBe(2);
    expect(res.gold).toBe(shardValue('c', PLAIN_VARIANT) * 2);
    expect(save.collection['bear']).toBe(4);
    expect(save.collectionVariants['bear']).toEqual({ [variantKey(PLAIN_VARIANT)]: 4 });
    expectVariantSumInvariant(save);
  });

  it('bestOwnedVariant ranks frame first, then holo; plain/legacy reads as PLAIN', () => {
    const save = freshSave(0);
    expect(bestOwnedVariant(save, 'bear')).toEqual(PLAIN_VARIANT);
    // legacy shape: aggregate count with no variant record                     plain
    save.collection['elf'] = 3;
    expect(ownedVariants(save, 'elf')).toEqual({ [variantKey(PLAIN_VARIANT)]: 3 });
    expect(bestOwnedVariant(save, 'elf')).toEqual(PLAIN_VARIANT);

    addCard(save, TEST_DB, 'bear', { frame: 'white', holo: 'void', fullArt: false });
    addCard(save, TEST_DB, 'bear', { frame: 'blue', holo: 'none', fullArt: false });
    // frame outranks holo: blue|none beats white|void
    expect(bestOwnedVariant(save, 'bear')).toEqual({ frame: 'blue', holo: 'none', fullArt: false });
    addCard(save, TEST_DB, 'bear', { frame: 'blue', holo: 'shiny', fullArt: false });
    expect(bestOwnedVariant(save, 'bear')).toEqual({ frame: 'blue', holo: 'shiny', fullArt: false });
    addCard(save, TEST_DB, 'bear', { frame: 'white', holo: 'none', fullArt: true });
    expect(bestOwnedVariant(save, 'bear')).toEqual({ frame: 'white', holo: 'none', fullArt: true });
    // (no sum-invariant check here: the 'elf' entry above deliberately
    // simulates a legacy aggregate with no variant record)
  });

  it('displayVariantFor honors an owned collection pin, then falls back to bestOwnedVariant', () => {
    const save = freshSave(0);
    const blue = { frame: 'blue', holo: 'none', fullArt: false } as const;
    const red = { frame: 'red', holo: 'none', fullArt: false } as const;
    addCard(save, TEST_DB, 'bear', blue);
    addCard(save, TEST_DB, 'bear', red);
    save.pinnedVariants.bear = variantKey(blue);

    expect(displayVariantFor(save, 'bear')).toEqual(blue);

    delete save.collectionVariants.bear[variantKey(blue)];
    save.collection.bear = 1;
    expect(displayVariantFor(save, 'bear')).toEqual(red);
  });

  it('addCards grants PLAIN copies and seeds collectionVariants (starter grant path)', () => {
    const save = freshSave(0);
    addCards(save, TEST_DB, ['bear', 'bear', 'elf', 'shock', 'shock', 'shock', 'shock']);
    expect(save.collection['bear']).toBe(2);
    expect(save.collectionVariants['bear']).toEqual({ [variantKey(PLAIN_VARIANT)]: 2 });
    expect(save.collectionVariants['shock']).toEqual({ [variantKey(PLAIN_VARIANT)]: 4 });
    expectVariantSumInvariant(save);
  });

  it('match rewards include a first-win-of-day bonus exactly once', () => {
    const save = freshSave(0);
    const first = applyMatchResult(save, 'medium', true, '2026-07-02', 1);
    expect(first).toEqual({ gold: 200, firstWinBonus: true, tooEarly: false }); // 100 + 100 bonus
    const second = applyMatchResult(save, 'medium', true, '2026-07-02', 1);
    expect(second).toEqual({ gold: 100, firstWinBonus: false, tooEarly: false });
    const loss = applyMatchResult(save, 'hard', false, '2026-07-02', ECONOMY.minTurnsForLossGold);
    expect(loss.gold).toBe(20);
    expect(save.stats.wins).toBe(2);
    expect(save.stats.byDifficulty.hard.l).toBe(1);
  });

  it('a loss before minTurnsForLossGold pays nothing (anti concede-farm), at the floor pays normally', () => {
    const save = freshSave(0);
    const startGold = save.gold;
    const early = applyMatchResult(save, 'medium', false, '2026-07-02', ECONOMY.minTurnsForLossGold - 1);
    expect(early).toEqual({ gold: 0, firstWinBonus: false, tooEarly: true });
    expect(save.gold).toBe(startGold);
    expect(save.stats.losses).toBe(1); // the loss still counts in stats
    const atFloor = applyMatchResult(save, 'medium', false, '2026-07-02', ECONOMY.minTurnsForLossGold);
    expect(atFloor).toEqual({ gold: ECONOMY.lossGold, firstWinBonus: false, tooEarly: false });
    // wins pay regardless of turn count

    const quickWin = applyMatchResult(save, 'easy', true, '2026-07-03', 1);
    expect(quickWin.gold).toBeGreaterThan(0);
  });

  it('pays a Master win as Hard but records it under Master only', () => {
    const hard = freshSave(0);
    const master = freshSave(0);
    const hardPay = applyMatchResult(hard, 'hard', true, '2026-07-02', 5);
    const masterPay = applyMatchResult(master, 'hard', true, '2026-07-02', 5, 'master');
    expect(masterPay).toEqual(hardPay);
    expect(master.stats.wins).toBe(1);
    expect(master.stats.byDifficulty.master).toEqual({ w: 1, l: 0 });
    expect(master.stats.byDifficulty.hard).toEqual({ w: 0, l: 0 });
  });

  it('spendGold refuses overdrafts', () => {
    const save = freshSave(0);
    save.gold = 100;
    expect(spendGold(save, 250)).toBe(false);
    expect(spendGold(save, 100)).toBe(true);
    expect(save.gold).toBe(0);
  });
});
describe('PackOpener', () => {
  it('boosters contain boosterPackSize cards ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â no basics, no tokens ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â sorted worstÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢best', () => {
    const save = freshSave(0);
    const rng = createRngState(42);
    const result = openPack(save, TEST_DB, rng);
    expect(result.cards).toHaveLength(ECONOMY.boosterPackSize);
    for (const c of result.cards) {
      expect(TEST_DB[c.cardId].token).toBeFalsy();
      expect(TEST_DB[c.cardId].supertypes ?? []).not.toContain('basic');
      expect(c.tier).toBe(TEST_DB[c.cardId].rarity);
    }
    // reveal order: tier rank never decreases; within a tier, variant rank never decreases
    for (let i = 1; i < result.cards.length; i++) {
      const prev = result.cards[i - 1];
      const cur = result.cards[i];
      expect(TIER_RANK[cur.tier]).toBeGreaterThanOrEqual(TIER_RANK[prev.tier]);
      if (cur.tier === prev.tier) {
        expect(
          variantRank({ frame: cur.frame, holo: cur.holo, fullArt: cur.fullArt }),
        ).toBeGreaterThanOrEqual(
          variantRank({ frame: prev.frame, holo: prev.holo, fullArt: prev.fullArt }),
        );
      }
    }
    expect(save.stats.packsOpened).toBe(1);
    expectVariantSumInvariant(save);
  });

  it('is deterministic per seed, including variants', () => {
    const a = openPack(freshSave(0), TEST_DB, createRngState(7));
    const b = openPack(freshSave(0), TEST_DB, createRngState(7));
    expect(a).toEqual(b); // full PackResult: ids, tiers, frames, holos, flags
    const c = openPack(freshSave(0), TEST_DB, createRngState(8));
    expect(a).not.toEqual(c); // sanity: a different seed actually differs
  });

  it('a set-scoped RagnarÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¶k booster pulls only ragnarok cards, self-sufficient at every tier', () => {
    for (const tier of ['c', 'r', 'sr', 'ssr', 'ur'] as const) {
      const rgPool = packPool(CARD_DB, tier, 'ragnarok');
      expect(rgPool.length, `ragnarok ${tier} pool`).toBeGreaterThan(0);
      for (const id of rgPool) expect(id.startsWith('rg-'), `${id} in ragnarok pool`).toBe(true);
    }
    const result = openPack(freshSave(0), CARD_DB, createRngState(99), 'ragnarok');
    expect(result.cards).toHaveLength(ECONOMY.boosterPackSize);
    for (const c of result.cards) expect(CARD_DB[c.cardId].set).toBe('ragnarok');
  });

  it('a Base Set booster stays inside the base pool at every tier', () => {
    for (const tier of ['c', 'r', 'sr', 'ssr', 'ur'] as const) {
      const basePool = packPool(CARD_DB, tier, 'base');
      expect(basePool.length, `base ${tier} pool`).toBeGreaterThan(0);
      for (const id of basePool) expect(CARD_DB[id].set).toBe('base');
    }
    const result = openPack(freshSave(0), CARD_DB, createRngState(20260729), 'base');
    expect(result.cards).toHaveLength(ECONOMY.boosterPackSize);
    for (const c of result.cards) expect(CARD_DB[c.cardId].set).toBe('base');
  });

  it('a Celtic Fae booster charges its SKU price and pulls only cf- cards', () => {
    const save = freshSave(0);
    save.gold = packPriceForSku('celtic-fae');

    expect(spendGold(save, packPriceForSku('celtic-fae'))).toBe(true);
    const result = openPack(save, CARD_DB, createRngState(20260710), 'celtic-fae');

    expect(save.gold).toBe(0);
    expect(result.cards).toHaveLength(ECONOMY.boosterPackSize);
    for (const card of result.cards) {
      expect(card.cardId.startsWith('cf-'), `${card.cardId} must be Celtic Fae`).toBe(true);
      expect(CARD_DB[card.cardId].set).toBe('celtic-fae');
    }
  });

  it('a Gothic Monsters booster charges its SKU price and pulls only gm- cards', () => {
    const save = freshSave(0);
    save.gold = packPriceForSku('gothic-monsters');

    expect(spendGold(save, packPriceForSku('gothic-monsters'))).toBe(true);
    const result = openPack(save, CARD_DB, createRngState(20260717), 'gothic-monsters');

    expect(save.gold).toBe(0);
    expect(result.cards).toHaveLength(ECONOMY.boosterPackSize);
    for (const card of result.cards) {
      expect(card.cardId.startsWith('gm-'), `${card.cardId} must be Gothic Monsters`).toBe(true);
      expect(CARD_DB[card.cardId].set).toBe('gothic-monsters');
    }
  });

  it('dupe-protects the sr/ssr/ur slots (prefers sub-playset cards)', () => {
    // own a playset of every sr except dt_rhino                     every sr slot must roll it
    const srs = packPool(TEST_DB, 'sr');
    expect(srs.length).toBeGreaterThan(1);
    let srSeen = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const save = freshSave(0);
      for (const id of srs) {
        if (id === 'dt_rhino') continue;
        save.collection[id] = 4;
        save.collectionVariants[id] = { [variantKey(PLAIN_VARIANT)]: 4 };

      }
      const result = openPack(save, TEST_DB, createRngState(seed));
      const srPulls = result.cards.filter((c) => c.tier === 'sr');
      srSeen += srPulls.length;
      // Every sr slot must roll dt_rhino                    unless dt_rhino completed its own
      // playset mid-pack (4 recorded copies), which legitimately lifts the
      // protection for later sr slots in the same pack.
      const others = srPulls.filter((c) => c.cardId !== 'dt_rhino');
      if (others.length > 0) {
        expect(srPulls.length - others.length).toBeGreaterThanOrEqual(4);
      }
    }
    expect(srSeen).toBeGreaterThan(0); // the assertion above actually ran
  });

  it('rolls unowned cards first in the c/r slots', () => {
    // Own one copy of every common but the last: the first common slot must
    // roll it (reveal order is sorted, so check membership), and once owned
    // the whole pool is back for later slots.
    const commons = packPool(TEST_DB, 'c');
    expect(commons.length).toBeGreaterThan(1);
    const missing = commons[commons.length - 1];
    let checked = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const save = freshSave(0);
      for (const id of commons) {
        if (id === missing) continue;
        save.collection[id] = 1;
        save.collectionVariants[id] = { [variantKey(PLAIN_VARIANT)]: 1 };
      }
      const pulled = openPack(save, TEST_DB, createRngState(seed)).cards.filter((c) => c.tier === 'c');
      if (pulled.length === 0) continue;
      expect(pulled.map((c) => c.cardId)).toContain(missing);
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('falls back one tier down when a tier pool is empty', () => {
    // A db with no ssr/ur cards: those rolls must fall back (ssr                   sr, ur                   ssr                   sr),
    // never crash. 30 packs                  450 slots                    ssr/ur (6%) rolls are all but certain.
    const db = Object.fromEntries(
      Object.entries(TEST_DB).filter(([id]) => id !== 'murder' && id !== 'blaze'),
    );
    for (let seed = 1; seed <= 30; seed++) {
      const result = openPack(freshSave(0), db, createRngState(seed));
      expect(result.cards).toHaveLength(ECONOMY.boosterPackSize);
      for (const card of result.cards) {
        expect(['c', 'r', 'sr']).toContain(card.tier);
      }
    }
  });
});

describe('deck validation', () => {
  it('enforces size, copies, ownership; basics are free', () => {
    const save = freshSave(0);
    save.collection['bear'] = 4;
    save.collection['giant'] = 2;

    const deck = deckOf([
      ['forest', 24], // basics: unlimited, unowned is fine
      ['bear', 4],
      ['giant', 2],
      ['elf', 30], // unowned + over max copies
    ]);
    const issues = validateDeck(TEST_DB, save, deck);
    expect(issues.some((i) => i.message.includes('copies'))).toBe(true);
    expect(issues.some((i) => i.message.includes('owned'))).toBe(true);

    const legal = deckOf([
      ['forest', 30],
      ['bear', 4],
      ['giant', 2],
      ['forest', 24],
    ]);
    expect(legal).toHaveLength(60);
    const issues2 = validateDeck(TEST_DB, save, legal);
    expect(issues2.filter((i) => i.kind === 'error')).toHaveLength(0);
  });
});

/** Save migration: every old version walks the whole chain to the current schema. */
describe('save migration old blobs ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ current schema', () => {
  it('walks a v1 blob up the whole chain, preserving everything it had', () => {
    const v1blob = {
      version: 1,
      createdAt: 123,
      gold: 640,
      collection: { 'bk-wolfqueen': 2, 'land-forest': 0 },
      decks: [{ id: 'd1', name: 'Mine', cards: ['land-forest'] }],
      activeDeckId: 'd1',
      starterChosen: 'starter-wild',
      stats: {
        wins: 5,
        losses: 3,
        byDifficulty: { easy: { w: 3, l: 1 }, medium: { w: 2, l: 1 }, hard: { w: 0, l: 1 } },
        packsOpened: 4,
        lastWinDay: '2026-06-30',
      },
      settings: { volume: 0.5, animSpeed: 'fast' },
    };
    const storage = fakeStorage();
    storage.raw.set('darlingblades.save.v1', JSON.stringify(v1blob));
    const m = new SaveManager(storage);

    expect(m.data.version).toBe(CURRENT_SAVE_VERSION);
    expect(m.data.gold).toBe(640);
    expect(m.data.collection['bk-wolfqueen']).toBe(2);
    expect(m.data.decks).toEqual([
      {
        id: 'd1', name: 'Mine', cards: ['land-forest'], heroCardId: null, landStyle: null,
        cardBack: null, cardBackFinish: null, playmat: null,
        format: 'constructed', darlingId: null, landReserve: null, variantPins: [null],
      },
    ]);
    expect(m.data.activeDeckId).toBe('d1');
    expect(m.data.starterChosen).toBe('starter-wild');
    expect(m.data.stats.wins).toBe(5);
    expect(m.data.stats.byDifficulty.medium.w).toBe(2);
    // new fields spread in with defaults
    expect(m.data.gauntlet).toEqual({
      run: null,
      bestRung: 0,
      completions: 0,
      clearStyles: { monoColor: 0, dualColor: 0 },
    });

    expect(m.data.heroCardId).toBe(null); // v6 addition: auto face until chosen
    expect(m.data.heroPortraitId).toBe(null); // v9 addition: no premium hero until chosen
    expect(m.data.tutorialDone).toBe(true); // v10: a veteran (5 wins) skips the tutorial
    expect(m.data.achievements).toEqual({ unlocked: [], claimed: [], pinned: [] }); // v11
    expect(m.data.daily.quests).toHaveLength(ECONOMY.dailyQuestCount); // v13
    expect(m.data.daily.rerollsUsed).toBe(0);
    expect(m.data.limited).toEqual({ activeRun: null, history: [], bestDraftWins: 0, personaSeen: {}, premiumWeek: { week: 0, entries: 0 } }); // v14/v19
    // v4: pre-variant copies become PLAIN; zero-count entries are not seeded
    expect(m.data.collectionVariants['bk-wolfqueen']).toEqual({ [variantKey(PLAIN_VARIANT)]: 2 });
    expect(m.data.collectionVariants['land-forest']).toBeUndefined();
    // settings: volume preserved, new toggles defaulted, animSpeed dropped,
    // and the v4 'auto' renderScale coerced to the v5 hard-coded default.
    expect(m.data.settings).toEqual({
      volume: 0.5,
      sfxOn: true,
      musicOn: true,
      animations: 'full',
      renderScale: 2,
      autoSkip: true,
      confirmDestructive: true, // v7 default
      keywordReminders: true, // v8 default
      confirmNoBlock: 'lethal', // v24 default
      instantCast: false, // v30 default
      confirmLandDrop: true, // v34 default
      // v35 additions. Sharing defaults on everywhere; the notice flag is
      // false here because this is a migrated save, not a fresh one.
      shareAnonStats: true,
      statsNoticeVersion: 0,
      textScale: 1, // v36 default
      highContrast: false, // v36 default
      soundStyle: 'classic', // v38 default
      musicVolume: 0.5, // v40: where the shared level was
    });
    expect('animSpeed' in m.data.settings).toBe(false);
  });

  it('migrates a v2 blob to the current schema, keeping the gauntlet intact', () => {
    const v2blob = {
      version: 2,
      createdAt: 456,
      gold: 320,
      collection: { 'oly-hera': 1 },
      decks: [{ id: 'd2', name: 'Olympus', cards: ['land-plains'] }],
      activeDeckId: 'd2',
      starterChosen: 'starter-olympus',
      stats: {
        wins: 9,
        losses: 2,
        byDifficulty: { easy: { w: 4, l: 0 }, medium: { w: 3, l: 1 }, hard: { w: 2, l: 1 } },
        packsOpened: 7,
        lastWinDay: '2026-07-01',
      },
      gauntlet: { run: { rung: 5, startedAt: 400 }, bestRung: 6, completions: 1 },
      settings: { volume: 0.3, animSpeed: 'normal' },
    };
    const storage = fakeStorage();
    storage.raw.set('darlingblades.save.v1', JSON.stringify(v2blob));
    const m = new SaveManager(storage);

    expect(m.data.version).toBe(CURRENT_SAVE_VERSION);
    expect(m.data.gold).toBe(320);
    // v2 data survives. v6 derives the seed from startedAt; v22 stamps the
    // legacy fixed-roster sentinel.
    expect(m.data.gauntlet).toEqual({
      run: { rung: 5, startedAt: 400, seed: 400, rosterDay: 0, rosterSeed: 0 },
      bestRung: 6,
      completions: 1,
      clearStyles: { monoColor: 0, dualColor: 0 },
    });
    expect(m.data.collectionVariants['oly-hera']).toEqual({ [variantKey(PLAIN_VARIANT)]: 1 });
    expect(m.data.settings.volume).toBe(0.3);
    expect(m.data.settings.musicOn).toBe(true); // the v3 addition, defaulting on
    expect(m.data.settings.renderScale).toBe(2); // v5: coerced from v4's 'auto'
    expect('animSpeed' in m.data.settings).toBe(false);
  });

  it('migrates a v3 blob to the current schema: variants seeded, settings rebuilt, animSpeed gone', () => {
    const v3blob = {
      version: 3,
      createdAt: 789,
      gold: 150,
      collection: { 'bk-wolfqueen': 4, 'oly-hera': 1 },
      decks: [],
      activeDeckId: null,
      starterChosen: 'starter-wild',
      stats: {
        wins: 1,
        losses: 0,
        byDifficulty: { easy: { w: 1, l: 0 }, medium: { w: 0, l: 0 }, hard: { w: 0, l: 0 } },
        packsOpened: 2,
        lastWinDay: null,
      },
      gauntlet: { run: null, bestRung: 2, completions: 0 },
      settings: { volume: 0.6, animSpeed: 'fast', musicOn: false },
    };
    const storage = fakeStorage();
    storage.raw.set('darlingblades.save.v1', JSON.stringify(v3blob));
    const m = new SaveManager(storage);

    expect(m.data.version).toBe(CURRENT_SAVE_VERSION);
    expect(m.data.collection).toEqual({ 'bk-wolfqueen': 4, 'oly-hera': 1 });
    expect(m.data.collectionVariants).toEqual({
      'bk-wolfqueen': { [variantKey(PLAIN_VARIANT)]: 4 },
      'oly-hera': { [variantKey(PLAIN_VARIANT)]: 1 },
    });
    expectVariantSumInvariant(m.data);
    expect(m.data.settings).toEqual({
      volume: 0.6,
      sfxOn: true,
      musicOn: false, // preserved, not defaulted
      animations: 'full',

      renderScale: 2, // v5: coerced from the v4 'auto'
      autoSkip: true,
      confirmDestructive: true, // v7 default
      keywordReminders: true, // v8 default
      confirmNoBlock: 'lethal', // v24 default
      instantCast: false, // v30 default
      confirmLandDrop: true, // v34 default
      // v35 additions; a migrated save has not been shown the notice.
      shareAnonStats: true,
      statsNoticeVersion: 0,
      textScale: 1, // v36 default
      highContrast: false, // v36 default
      soundStyle: 'classic', // v38 default
      musicVolume: 0.6, // v40: where the shared level was
    });
    expect('animSpeed' in m.data.settings).toBe(false);
    expect(m.data.gauntlet.bestRung).toBe(2);
  });

  it('migrates a v4 blob to the current schema: an explicit renderScale is preserved', () => {
    const storage = fakeStorage();
    const base = freshSave(1);
    const v4blob = { ...base, version: 4, settings: { ...base.settings, renderScale: 2 } };
    storage.raw.set('darlingblades.save.v1', JSON.stringify(v4blob));
    const m = new SaveManager(storage);
    expect(m.data.version).toBe(CURRENT_SAVE_VERSION);
    expect(m.data.settings.renderScale).toBe(2); // 1440p choice survives
  });

  it("migrates a v4 blob to the current schema: the removed 'auto' is coerced to the default", () => {
    const storage = fakeStorage();
    const base = freshSave(1);
    const v4blob = {
      ...base,
      version: 4,
      // 'auto' is no longer a valid value in v5                    the migration must coerce it.
      settings: { ...base.settings, renderScale: 'auto' },
    };
    storage.raw.set('darlingblades.save.v1', JSON.stringify(v4blob));
    const m = new SaveManager(storage);
    expect(m.data.version).toBe(CURRENT_SAVE_VERSION);
    expect(m.data.settings.renderScale).toBe(2);
  });

  it('migrates a v5 blob to the current schema: heroCardId defaults null, an in-progress run gets a seed', () => {
    const storage = fakeStorage();
    const base = freshSave(1);
    // A v5 shape: no heroCardId, and a run object without the v6 seed field.
    const v5blob = {
      ...base,
      version: 5,
      gauntlet: { run: { rung: 3, startedAt: 900 }, bestRung: 3, completions: 0 },
    };
    delete (v5blob as { heroCardId?: unknown }).heroCardId;
    storage.raw.set('darlingblades.save.v1', JSON.stringify(v5blob));
    const m = new SaveManager(storage);
    expect(m.data.version).toBe(CURRENT_SAVE_VERSION);
    expect(m.data.heroCardId).toBe(null);
    // v6 derives the seed from startedAt; v22 stamps the legacy fixed-roster sentinel.
    expect(m.data.gauntlet.run).toEqual({ rung: 3, startedAt: 900, seed: 900, rosterDay: 0, rosterSeed: 0 });
    expect(m.data.gauntlet.bestRung).toBe(3);
  });

  it('migrates a v5 blob with no run and preserves an already-set heroCardId', () => {
    const storage = fakeStorage();
    const base = freshSave(1);
    const v5blob = { ...base, version: 5, heroCardId: 'oly-zeus', gauntlet: { run: null, bestRung: 5, completions: 2 } };
    storage.raw.set('darlingblades.save.v1', JSON.stringify(v5blob));
    const m = new SaveManager(storage);
    expect(m.data.version).toBe(CURRENT_SAVE_VERSION);
    expect(m.data.heroCardId).toBe('oly-zeus'); // a pre-set hero survives
    expect(m.data.gauntlet).toEqual({
      run: null,
      bestRung: 5,
      completions: 2,
      clearStyles: { monoColor: 0, dualColor: 0 },
    });
  });

  it('migrates a v6 blob to the current schema: confirmDestructive defaults on, an explicit choice survives', () => {
    const base = freshSave(1);
    // A genuine v6 shape: settings without the v7 confirmDestructive field.
    const v6settings = { ...base.settings } as Record<string, unknown>;
    delete v6settings.confirmDestructive;

    const storage = fakeStorage();
    storage.raw.set('darlingblades.save.v1', JSON.stringify({ ...base, version: 6, settings: v6settings }));
    const m = new SaveManager(storage);
    expect(m.data.version).toBe(CURRENT_SAVE_VERSION);
    expect(m.data.settings.confirmDestructive).toBe(true); // default on
    expect(m.data.settings.renderScale).toBe(base.settings.renderScale); // rest of settings intact

    // A veteran who had already turned the guard off keeps it off (no clobber).
    const s2 = fakeStorage();
    s2.raw.set(
      'darlingblades.save.v1',
      JSON.stringify({ ...base, version: 6, settings: { ...v6settings, confirmDestructive: false } }),
    );
    const m2 = new SaveManager(s2);
    expect(m2.data.version).toBe(CURRENT_SAVE_VERSION);
    expect(m2.data.settings.confirmDestructive).toBe(false);
  });

  it('migrates a v7 blob to the current schema: keywordReminders defaults on, an explicit choice survives', () => {
    const base = freshSave(1);
    // A genuine v7 shape: settings without the v8 keywordReminders field.
    const v7settings = { ...base.settings } as Record<string, unknown>;
    delete v7settings.keywordReminders;

    const storage = fakeStorage();

    storage.raw.set('darlingblades.save.v1', JSON.stringify({ ...base, version: 7, settings: v7settings }));
    const m = new SaveManager(storage);
    expect(m.data.version).toBe(CURRENT_SAVE_VERSION);
    expect(m.data.settings.keywordReminders).toBe(true); // default on
    expect(m.data.settings.confirmDestructive).toBe(base.settings.confirmDestructive); // v7 field intact

    // A veteran who turned reminders off keeps them off across the migration.
    const s2 = fakeStorage();
    s2.raw.set(
      'darlingblades.save.v1',
      JSON.stringify({ ...base, version: 7, settings: { ...v7settings, keywordReminders: false } }),
    );
    const m2 = new SaveManager(s2);
    expect(m2.data.version).toBe(CURRENT_SAVE_VERSION);
    expect(m2.data.settings.keywordReminders).toBe(false);
  });

  it('migrates a v23 blob to the current schema: confirmNoBlock defaults lethal-only and preserves a valid choice', () => {
    const base = freshSave(1);
    const v23settings = { ...base.settings } as Record<string, unknown>;
    delete v23settings.confirmNoBlock;

    const storage = fakeStorage();
    storage.raw.set('darlingblades.save.v1', JSON.stringify({ ...base, version: 23, settings: v23settings }));
    const migrated = new SaveManager(storage);
    expect(migrated.data.version).toBe(CURRENT_SAVE_VERSION);
    expect(migrated.data.settings.confirmNoBlock).toBe('lethal');

    const explicit = fakeStorage();
    explicit.raw.set(
      'darlingblades.save.v1',
      JSON.stringify({ ...base, version: 23, settings: { ...v23settings, confirmNoBlock: 'always' } }),
    );
    expect(new SaveManager(explicit).data.settings.confirmNoBlock).toBe('always');

    const malformed = fakeStorage();
    malformed.raw.set(
      'darlingblades.save.v1',
      JSON.stringify({ ...base, version: 23, settings: { ...v23settings, confirmNoBlock: 'later' } }),
    );
    expect(new SaveManager(malformed).data.settings.confirmNoBlock).toBe('lethal');
  });

  it('migrates a v8 blob to v9: heroPortraitId defaults null, an explicit choice survives', () => {
    const base = freshSave(1);
    // A genuine v8 shape: no heroPortraitId field yet.
    const v8blob = { ...base, version: 8 } as Record<string, unknown>;
    delete v8blob.heroPortraitId;

    const storage = fakeStorage();
    storage.raw.set('darlingblades.save.v1', JSON.stringify(v8blob));
    const m = new SaveManager(storage);
    expect(m.data.version).toBe(CURRENT_SAVE_VERSION);
    expect(m.data.heroPortraitId).toBe(null); // default
    expect(m.data.heroCardId).toBe(base.heroCardId); // the rest is intact

    // A player who had already chosen a premium hero keeps it (no clobber).
    const s2 = fakeStorage();
    s2.raw.set(
      'darlingblades.save.v1',
      JSON.stringify({ ...base, version: 8, heroPortraitId: 'hero-valhalla' }),
    );
    const m2 = new SaveManager(s2);
    expect(m2.data.version).toBe(CURRENT_SAVE_VERSION);
    expect(m2.data.heroPortraitId).toBe('hero-valhalla');
  });

  it('migrates a v9 blob to v10: tutorialDone is coerced from the win/loss record', () => {
    const base = freshSave(1);
    const v9 = (extra: Record<string, unknown>): Record<string, unknown> => {
      const blob = { ...base, version: 9, ...extra } as Record<string, unknown>;
      delete blob.tutorialDone; // a genuine v9 shape has no such field
      return blob;
    };

    // A zero-record player is still a newcomer                     sees the tutorial.
    const fresh = fakeStorage();
    fresh.raw.set('darlingblades.save.v1', JSON.stringify(v9({})));
    const mFresh = new SaveManager(fresh);
    expect(mFresh.data.version).toBe(CURRENT_SAVE_VERSION);
    expect(mFresh.data.tutorialDone).toBe(false);

    // A player with any win/loss record is a veteran                     tutorial already done.
    const vet = fakeStorage();
    vet.raw.set(
      'darlingblades.save.v1',
      JSON.stringify(v9({ stats: { ...base.stats, wins: 2, losses: 1 } })),
    );
    const mVet = new SaveManager(vet);
    expect(mVet.data.tutorialDone).toBe(true);

    // The flag is always derived from the record, so a stray/leaked value can't
    // override it (the v1                   v2 step spreads the fresh-save default into the blob).
    const spurious = fakeStorage();
    spurious.raw.set(
      'darlingblades.save.v1',
      JSON.stringify({ ...base, version: 9, tutorialDone: false, stats: { ...base.stats, wins: 9 } }),
    );
    expect(new SaveManager(spurious).data.tutorialDone).toBe(true);
  });

  it('migrates a v10 blob to v11: achievements default empty', () => {
    const base = freshSave(1);
    const v10blob = { ...base, version: 10 } as Record<string, unknown>;
    delete v10blob.achievements;
    const storage = fakeStorage();
    storage.raw.set('darlingblades.save.v1', JSON.stringify(v10blob));

    const m = new SaveManager(storage);

    expect(m.data.version).toBe(CURRENT_SAVE_VERSION);
    expect(m.data.achievements).toEqual({ unlocked: [], claimed: [], pinned: [] });
    expect(m.data.gauntlet.clearStyles).toEqual({ monoColor: 0, dualColor: 0 });
    expect(m.data.tutorialDone).toBe(base.tutorialDone);
  });

  it('migrates a v11 blob through the chain: gauntlet clear styles and limited default empty', () => {
    const base = freshSave(1);
    const v11blob = { ...base, version: 11, gauntlet: { run: null, bestRung: 10, completions: 3 } } as Record<
      string,
      unknown
    >;
    const storage = fakeStorage();
    storage.raw.set('darlingblades.save.v1', JSON.stringify(v11blob));

    const m = new SaveManager(storage);


    expect(m.data.version).toBe(CURRENT_SAVE_VERSION);
    expect(m.data.gauntlet).toEqual({
      run: null,
      bestRung: 10,
      completions: 3,
      clearStyles: { monoColor: 0, dualColor: 0 },
    });
    expect(m.data.daily.quests).toHaveLength(ECONOMY.dailyQuestCount);
    expect(m.data.limited).toEqual({ activeRun: null, history: [], bestDraftWins: 0, personaSeen: {}, premiumWeek: { week: 0, entries: 0 } });
  });

  it('migrates a v12 blob forward: daily quests, streaks, and limited default', () => {
    const base = freshSave(new Date(2026, 6, 7).getTime());
    const v12blob = { ...base, version: 12 } as Record<string, unknown>;
    delete v12blob.daily;
    const storage = fakeStorage();
    storage.raw.set('darlingblades.save.v1', JSON.stringify(v12blob));

    const m = new SaveManager(storage, new Date(2026, 6, 8).getTime());

    expect(m.data.version).toBe(CURRENT_SAVE_VERSION);
    expect(m.data.daily.day).toBe('2026-07-08');
    expect(m.data.daily.quests).toHaveLength(ECONOMY.dailyQuestCount);
    expect(new Set(m.data.daily.quests.map((q) => q.id)).size).toBe(ECONOMY.dailyQuestCount);
    expect(m.data.daily.rerollsUsed).toBe(0);
    expect(m.data.daily.streak).toEqual({ count: 0, lastWinDay: null });
    expect(m.data.limited).toEqual({ activeRun: null, history: [], bestDraftWins: 0, personaSeen: {}, premiumWeek: { week: 0, entries: 0 } });
  });

  it('migrates a v13 blob forward: limited defaults empty', () => {
    const base = freshSave(new Date(2026, 6, 8).getTime());
    const v13blob = { ...base, version: 13 } as Record<string, unknown>;
    delete v13blob.limited;
    const storage = fakeStorage();
    storage.raw.set('darlingblades.save.v1', JSON.stringify(v13blob));

    const m = new SaveManager(storage, new Date(2026, 6, 8).getTime());

    expect(m.data.version).toBe(CURRENT_SAVE_VERSION);
    expect(m.data.daily.day).toBe('2026-07-08');
    expect(m.data.limited).toEqual({ activeRun: null, history: [], bestDraftWins: 0, personaSeen: {}, premiumWeek: { week: 0, entries: 0 } });
  });

  it('migrates a v14 blob forward: saved decks gain per-deck hero selections', () => {
    const base = freshSave(new Date(2026, 6, 8).getTime());
    const v14blob = {
      ...base,
      version: 14,
      heroCardId: 'hero-card',
      decks: [
        { id: 'with-default', name: 'With Default', cards: ['hero-card', 'other-card'] },
        { id: 'without-default', name: 'Without Default', cards: ['other-card'] },
        { id: 'explicit', name: 'Explicit', cards: ['alpha', 'beta'], heroCardId: 'beta' },
        { id: 'stale', name: 'Stale', cards: ['alpha'], heroCardId: 'missing' },
      ],
    } as Record<string, unknown>;
    const storage = fakeStorage();
    storage.raw.set('darlingblades.save.v1', JSON.stringify(v14blob));

    const m = new SaveManager(storage, new Date(2026, 6, 8).getTime());

    expect(m.data.version).toBe(CURRENT_SAVE_VERSION);
    expect(m.data.decks).toEqual([
      {
        id: 'with-default',
        name: 'With Default',
        cards: ['hero-card', 'other-card'],
        heroCardId: 'hero-card',
        landStyle: null,
        cardBack: null,
        cardBackFinish: null,
        playmat: null,
        format: 'constructed',
        darlingId: null,
        landReserve: null,
        variantPins: [null, null],
      },
      {
        id: 'without-default', name: 'Without Default', cards: ['other-card'], heroCardId: null, landStyle: null,
        cardBack: null, cardBackFinish: null, playmat: null,
        format: 'constructed', darlingId: null, landReserve: null, variantPins: [null],
      },
      {
        id: 'explicit', name: 'Explicit', cards: ['alpha', 'beta'], heroCardId: 'beta', landStyle: null,
        cardBack: null, cardBackFinish: null, playmat: null,
        format: 'constructed', darlingId: null, landReserve: null, variantPins: [null, null],
      },
      {
        id: 'stale', name: 'Stale', cards: ['alpha'], heroCardId: null, landStyle: null,
        cardBack: null, cardBackFinish: null, playmat: null,
        format: 'constructed', darlingId: null, landReserve: null, variantPins: [null],
      },
    ]);
  });

  it('migrates a v15 blob forward: backfills draft personas and safely drops an active sealed run', () => {
    const now = new Date(2026, 6, 8).getTime();
    const seed = 4815;
    const rosterIds = DRAFT_PERSONAS.map((persona) => persona.id);
    const draftRun = startDraftRun(CARD_DB, seed, now);
    const legacyDraft = { ...draftRun.draft } as Record<string, unknown>;
    delete legacyDraft.personaIds;
    const draftStorage = fakeStorage();
    draftStorage.raw.set(
      'darlingblades.save.v1',
      JSON.stringify({
        ...freshSave(now),
        version: 15,
        limited: {
          ...freshSave(now).limited,
          activeRun: { ...draftRun, draft: legacyDraft },
        },
      }),
    );

    const migratedDraft = new SaveManager(draftStorage, now);
    expect(migratedDraft.data.version).toBe(CURRENT_SAVE_VERSION);
    expect(migratedDraft.data.limited.activeRun?.draft?.personaIds).toEqual(assignDraftPersonas(seed, rosterIds));


    const sealedHistory = {
      id: 'limited-sealed-4815-1000',
      mode: 'sealed',
      seed,
      wins: 3,
      losses: 0,
      deckStyle: 'dual',
      completedAt: now,
      rewardGold: 300,
    };
    const sealedRun = {
      ...draftRun,
      id: 'limited-sealed-4815-1000',
      mode: 'sealed',
      status: 'build',
      draft: undefined,
    };
    const sealedStorage = fakeStorage();
    sealedStorage.raw.set(
      'darlingblades.save.v1',
      JSON.stringify({
        ...freshSave(now),
        version: 15,
        limited: {
          ...freshSave(now).limited,
          activeRun: sealedRun,
          history: [sealedHistory],
          bestSealedWins: 3,
        },
      }),
    );

    const migratedSealed = new SaveManager(sealedStorage, now);
    expect(migratedSealed.data.version).toBe(CURRENT_SAVE_VERSION);
    expect(migratedSealed.data.limited.activeRun).toBeNull();
    expect(migratedSealed.data.limited.history).toEqual([sealedHistory]);
    expect(migratedSealed.data.limited.bestSealedWins).toBe(3);
  });

  it('migrates a v16 blob forward: persona familiarity counters default empty, everything else intact', () => {
    const now = new Date(2026, 6, 14).getTime();
    const v16Save = { ...freshSave(now), gold: 321 } as Record<string, unknown>;
    const v16Limited = { ...freshSave(now).limited } as Record<string, unknown>;
    delete v16Limited.personaSeen;
    v16Save.version = 16;
    v16Save.limited = v16Limited;
    const storage = fakeStorage();
    storage.raw.set('darlingblades.save.v1', JSON.stringify(v16Save));

    const m = new SaveManager(storage, now);
    expect(m.data.version).toBe(CURRENT_SAVE_VERSION);
    expect(m.data.limited.personaSeen).toEqual({});
    expect(m.data.gold).toBe(321);
  });

  it('migrates a v17 blob to v19 with every existing field preserved', () => {
    const now = new Date(2026, 6, 14).getTime();
    const activeRun = startDraftRun(CARD_DB, 1718, now);
    const v17Save = {
      ...freshSave(now),
      version: 17,
      gold: 1718,
      limited: { ...freshSave(now).limited, activeRun },
    };
    const storage = fakeStorage();
    storage.raw.set('darlingblades.save.v1', JSON.stringify(v17Save));
    const m = new SaveManager(storage, now);

    expect(m.data.version).toBe(CURRENT_SAVE_VERSION);
    expect(m.data.gold).toBe(1718);
    expect(m.data.limited.activeRun).toEqual(activeRun);
  });

  it('leaves an existing current-version save untouched and round-trips the new settings', () => {
    const storage = fakeStorage();
    const a = new SaveManager(storage);
    a.data.gold = 99;
    a.data.gauntlet.bestRung = 4;
    a.data.settings.musicOn = false;
    a.data.settings.autoSkip = false;
    a.data.settings.animations = 'reduced';
    a.data.settings.renderScale = 1.5;
    a.flush();
    const b = new SaveManager(storage);
    expect(b.data.version).toBe(CURRENT_SAVE_VERSION);
    expect(b.data.gold).toBe(99);
    expect(b.data.gauntlet.bestRung).toBe(4);
    expect(b.data.settings.musicOn).toBe(false);
    expect(b.data.settings.autoSkip).toBe(false);
    expect(b.data.settings.animations).toBe('reduced');
    expect(b.data.settings.renderScale).toBe(1.5);
  });
});

describe('applyGauntletResult', () => {
  it('a win pays the rung gold and advances to the next rung', () => {
    const save = freshSave(0);
    save.gauntlet.run = {

      rung: 1,
      startedAt: 10,
      seed: 777,
      rosterDay: 20260720,
      rosterSeed: 12345,
    };
    const r = applyGauntletResult(save, 1, 'easy', true, '2026-07-02');
    // rung 1 gold 50 + first-win-of-day 100
    expect(r.gold).toBe(ECONOMY.gauntletRungGold[0] + ECONOMY.firstWinOfDayBonus);
    expect(r.firstWinBonus).toBe(true);
    expect(r.completed).toBe(false);
    expect(r.runOver).toBe(false);
    expect(r.nextRung).toBe(2);
    // The run climbs with both duel and roster identity carried forward.
    expect(save.gauntlet.run).toEqual({
      rung: 2,
      startedAt: 10,
      seed: 777,
      rosterDay: 20260720,
      rosterSeed: 12345,
    });
    expect(save.gauntlet.bestRung).toBe(1);
    expect(save.stats.byDifficulty.easy.w).toBe(1);
  });

  it('clearing rung 8 advances the run (does not complete a 10-rung ladder)', () => {
    const save = freshSave(0);
    save.gauntlet.run = { rung: 8, startedAt: 1, seed: 42 };
    const r = applyGauntletResult(save, 8, 'hard', true, '2026-07-02');
    expect(r.completed).toBe(false);
    expect(r.nextRung).toBe(9);
    expect(save.gauntlet.run?.rung).toBe(9);
  });

  it('clearing the final rung pays the completion bonus and ends the run', () => {
    const finalRung = 32;
    const save = freshSave(0);
    save.stats.lastWinDay = '2026-07-02'; // no first-win bonus this time
    save.gauntlet.run = { rung: finalRung, startedAt: 1, seed: 42 };
    const r = applyGauntletResult(save, finalRung, 'hard', true, '2026-07-02');
    expect(r.gold).toBe(920);
    expect(r.completed).toBe(true);
    expect(r.runOver).toBe(true);
    expect(r.nextRung).toBeNull();
    expect(save.gauntlet.run).toBeNull();
    expect(save.gauntlet.completions).toBe(1);
    expect(save.gauntlet.bestRung).toBe(finalRung);
    expect(save.gauntlet.clearStyles).toEqual({ monoColor: 0, dualColor: 0 });
  });

  it('records mono-color and dual-color full clears when provided', () => {
    const finalRung = ECONOMY.gauntletRungGold.length;
    const mono = freshSave(0);
    mono.stats.lastWinDay = '2026-07-02';
    mono.gauntlet.run = { rung: finalRung, startedAt: 1, seed: 42 };
    applyGauntletResult(mono, finalRung, 'hard', true, '2026-07-02', 'monoColor');
    expect(mono.gauntlet.clearStyles).toEqual({ monoColor: 1, dualColor: 0 });

    const dual = freshSave(0);
    dual.stats.lastWinDay = '2026-07-02';
    dual.gauntlet.run = { rung: finalRung, startedAt: 1, seed: 42 };
    applyGauntletResult(dual, finalRung, 'hard', true, '2026-07-02', 'dualColor');
    expect(dual.gauntlet.clearStyles).toEqual({ monoColor: 0, dualColor: 1 });
  });

  it('a full run pays every rung plus the completion and daily bonuses once', () => {
    const save = freshSave(0);
    const startingGold = save.gold;
    save.gauntlet.run = { rung: 1, startedAt: 1, seed: 42 };
    let total = 0;
    for (let rung = 1; rung <= 32; rung++) {
      const diff = rung <= 3 ? 'easy' : rung <= 6 ? 'medium' : 'hard';
      const result = applyGauntletResult(save, rung, diff, true, '2026-07-02');
      total += result.gold;
      if (rung === 31) {
        expect(result.gold).toBe(650);
        expect(result.completed).toBe(false);
        expect(result.nextRung).toBe(32);
        expect(save.gauntlet.run?.rung).toBe(32);
      }
    }
    // 11520 rung gold, 250 completion gold, and one 100-gold daily win bonus.
    expect(total).toBe(11870);
    expect(save.gold - startingGold).toBe(11870);
    expect(save.gauntlet.completions).toBe(1);
    expect(save.gauntlet.bestRung).toBe(32);
    expect(save.gauntlet.run).toBeNull();
  });

  it('a loss pays standard loss gold and resets the run', () => {
    const save = freshSave(0);
    save.gauntlet.run = { rung: 4, startedAt: 1, seed: 42 };
    save.gauntlet.bestRung = 3;
    const r = applyGauntletResult(save, 4, 'medium', false, '2026-07-02');
    expect(r.gold).toBe(ECONOMY.lossGold);
    expect(r.runOver).toBe(true);
    expect(r.nextRung).toBeNull();
    expect(save.gauntlet.run).toBeNull();
    expect(save.gauntlet.bestRung).toBe(3); // unchanged by a loss
    expect(save.stats.byDifficulty.medium.l).toBe(1);
  });
});

describe('buyThemeDeck (RagnarÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¶k precon)', () => {
  const deck = THEME_DECKS[0];

  it('spends preconPrice, grants the cards, and adds the deck without touching starterChosen', () => {
    const save = freshSave(0);
    save.gold = ECONOMY.preconPrice + 50;

    save.starterChosen = 'starter-crimson';
    expect(buyThemeDeck(save, CARD_DB, deck)).toBe(true);
    expect(save.gold).toBe(50);
    expect(save.decks.some((d) => d.id === deck.id)).toBe(true);
    expect(save.starterChosen).toBe('starter-crimson'); // the free-starter flow is untouched
    const aNonBasic = deck.cards.find((id) => !CARD_DB[id].supertypes?.includes('basic'))!;
    expect(save.collection[aNonBasic] ?? 0).toBeGreaterThan(0);
  });

  it('is idempotent ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â a second buy is a no-op that does not spend gold', () => {
    const save = freshSave(0);
    save.gold = ECONOMY.preconPrice * 3;
    expect(buyThemeDeck(save, CARD_DB, deck)).toBe(true);
    const afterFirst = save.gold;
    expect(buyThemeDeck(save, CARD_DB, deck)).toBe(false);
    expect(save.gold).toBe(afterFirst);
    expect(save.decks.filter((d) => d.id === deck.id)).toHaveLength(1);
  });

  it('fails and spends nothing when gold is short', () => {
    const save = freshSave(0);
    save.gold = ECONOMY.preconPrice - 1;
    expect(buyThemeDeck(save, CARD_DB, deck)).toBe(false);
    expect(save.gold).toBe(ECONOMY.preconPrice - 1);
    expect(save.decks.some((d) => d.id === deck.id)).toBe(false);
  });
});

describe('buyThemeDeck First Dawn precon', () => {
  it('charges 500 gold once and grants a playable red-green Warchest deck', () => {
    const deck = THEME_DECKS.find((entry) => entry.id === 'theme-first-dawn')!;
    const save = freshSave(0);
    save.gold = 499;
    expect(buyThemeDeck(save, CARD_DB, deck)).toBe(false);
    expect(save.gold).toBe(499);
    expect(save.decks.some((entry) => entry.id === deck.id)).toBe(false);

    save.gold = 550;
    save.starterChosen = 'starter-crimson';
    expect(buyThemeDeck(save, CARD_DB, deck)).toBe(true);
    expect(save.gold).toBe(50);
    expect(save.starterChosen).toBe('starter-crimson');
    const granted = save.decks.find((entry) => entry.id === deck.id)!;
    expect(granted.format).toBe('warchest');
    expect(granted.cards).toHaveLength(40);
    expect(granted.landReserve).toHaveLength(10);
    expect(granted.cards).toEqual(deck.reserveCards);
    expect(granted.landReserve).toEqual(deck.landReserve);
    expect(deckHealth(CARD_DB, save, granted)).toEqual({ blocked: false, issues: [] });
    for (const id of granted.cards) {
      expect(CARD_DB[id].colors.every((color) => color === 'R' || color === 'G'), id).toBe(true);
    }
    expect(buyThemeDeck(save, CARD_DB, deck)).toBe(false);
    expect(save.gold).toBe(50);
    expect(save.decks.filter((entry) => entry.id === deck.id)).toHaveLength(1);
  });
});

describe('cloneShopDeck (the shop\'s Clone Deck on owned rows)', () => {
  const deck = THEME_DECKS[0];

  function ownedSave(): SaveData {
    const save = freshSave(0);
    save.gold = ECONOMY.preconPrice;
    expect(buyThemeDeck(save, CARD_DB, deck)).toBe(true);
    return save;
  }

  it('restores the factory list even after the original was edited, for free', () => {
    const save = ownedSave();
    const goldBefore = save.gold;
    const collectionBefore = { ...save.collection };
    // The player guts their purchased copy - the clone must not care.
    const original = save.decks.find((d) => d.id === deck.id)!;
    original.cards = original.cards.slice(0, 5);
    original.name = 'my ruined build';

    const id = cloneShopDeck(save, CARD_DB, deck);
    expect(id).toBe('deck-2');
    const clone = save.decks.find((d) => d.id === id)!;
    const factory = grantedDeckBuild(deck);
    expect(clone.cards).toEqual(factory.cards);
    expect(clone.format).toBe(factory.format);
    expect(clone.landReserve).toEqual(factory.landReserve);
    expect(clone.name).toBe(`${deck.name} copy`);
    expect(clone.variantPins).toHaveLength(factory.cards.length);
    // Free: no gold spent, no cards granted, the edited original untouched.
    expect(save.gold).toBe(goldBefore);
    expect(save.collection).toEqual(collectionBefore);
    expect(save.decks.find((d) => d.id === deck.id)!.cards).toHaveLength(5);
  });

  it('repeat clones get unique ids and never collide', () => {
    const save = ownedSave();
    const a = cloneShopDeck(save, CARD_DB, deck);
    const b = cloneShopDeck(save, CARD_DB, deck);
    expect(a).not.toBeNull();
    expect(b).not.toBeNull();
    expect(a).not.toBe(b);
    expect(new Set(save.decks.map((d) => d.id)).size).toBe(save.decks.length);
  });

  it('refuses when the shop deck is gone from the library AND a card is missing (re-buy instead)', () => {
    const save = ownedSave();
    save.decks = save.decks.filter((d) => d.id !== deck.id);
    // Losing one required copy makes the collection incomplete again.
    const required = deckProductCardIds(deck).find((id) => !CARD_DB[id].supertypes?.includes('basic'))!;
    save.collection[required] = (save.collection[required] ?? 1) - 1;
    const before = save.decks.length;
    expect(shopDeckOwned(save, CARD_DB, deck)).toBe(false);
    expect(cloneShopDeck(save, CARD_DB, deck)).toBeNull();
    expect(save.decks).toHaveLength(before);
  });

  it('grants the factory deck, free, when the player already holds every card (owner rule 2026-09-04)', () => {
    const save = freshSave(0);
    save.gold = 0;
    grantDeckCards(save, CARD_DB, deckProductCardIds(deck));
    expect(save.decks.some((d) => d.id === deck.id)).toBe(false);
    expect(ownsEveryDeckCard(save, CARD_DB, deck)).toBe(true);
    expect(shopDeckOwned(save, CARD_DB, deck)).toBe(true);
    const collectionBefore = { ...save.collection };

    // First press lands the deck itself under its shop id and name, as a
    // purchase would have; the collection and gold are untouched.
    expect(cloneShopDeck(save, CARD_DB, deck)).toBe(deck.id);
    const granted = save.decks.find((d) => d.id === deck.id)!;
    const factory = grantedDeckBuild(deck);
    expect(granted.name).toBe(deck.name);
    expect(granted.cards).toEqual(factory.cards);
    expect(granted.format).toBe(factory.format);
    expect(save.gold).toBe(0);
    expect(save.collection).toEqual(collectionBefore);

    // From then on it clones like any owned row.
    const copy = cloneShopDeck(save, CARD_DB, deck);
    expect(copy).not.toBe(deck.id);
    expect(save.decks.find((d) => d.id === copy)!.name).toBe(`${deck.name} copy`);
  });

  it('a complete collection owns a Darlings precon too, Darling and reserve included', () => {
    const save = freshSave(0);
    const precon = DARLINGS_PRECONS[1];
    grantDeckCards(save, CARD_DB, deckProductCardIds(precon));
    expect(shopDeckOwned(save, CARD_DB, precon)).toBe(true);
    expect(cloneShopDeck(save, CARD_DB, precon)).toBe(precon.id);
    expect(save.decks.find((d) => d.id === precon.id)).toMatchObject({ format: 'darlings', darlingId: precon.darlingId });
  });

  it('clones a Darlings precon with its darling and reserve intact', () => {
    const save = freshSave(0);
    const precon = DARLINGS_PRECONS[1];
    save.gold = ECONOMY.preconPrice;
    expect(buyThemeDeck(save, CARD_DB, precon)).toBe(true);
    const id = cloneShopDeck(save, CARD_DB, precon);
    expect(id).not.toBeNull();
    const clone = save.decks.find((d) => d.id === id)!;
    expect(clone.format).toBe('darlings');
    expect(clone.darlingId).toBe(precon.darlingId);
    expect(clone.landReserve).toEqual([...precon.landReserve]);
  });
});

describe('previewDeckGrant (the shop preview\'s "what you get" math)', () => {
  const deck = THEME_DECKS[0];

  it('a buy adds the deck\'s copies on top of owned ones, and the preview predicts the total', () => {
    const save = freshSave(0);
    // Price the build the purchase actually grants, exactly as ShopScene does:
    // after classic retirement that is the reserve build, not `deck.cards`.
    const product = deckProductCardIds(deck);
    const need = (id: string): number => product.filter((other) => other === id).length;
    const aNonBasic = product.find((id) => !CARD_DB[id].supertypes?.includes('basic') && need(id) <= 2)!;
    // One copy bought as a single first, via the real addCard path.
    addCard(save, CARD_DB, aNonBasic, PLAIN_VARIANT);
    const before = { ...save.collection };

    const p = previewDeckGrant(save, CARD_DB, product);
    expect(p.ownedCopies).toBe(1);
    expect(p.grantedCopies).toBe(p.nonBasicCopies);

    save.gold = ECONOMY.preconPrice;
    expect(buyThemeDeck(save, CARD_DB, deck)).toBe(true);
    expect(save.collection[aNonBasic]).toBe(1 + need(aNonBasic));
    const added = Object.entries(save.collection).reduce(
      (sum, [id, n]) => sum + n - (before[id] ?? 0),
      0,
    );
    expect(added).toBe(p.grantedCopies);
    expectVariantSumInvariant(save);
  });

  it('never takes a card past 4 owned, and pays no melt gold for the copies it withholds', () => {
    const save = freshSave(0);
    const product = deckProductCardIds(deck);
    const nonBasics = [...new Set(product.filter((id) => !CARD_DB[id].supertypes?.includes('basic')))];
    const [full, three] = nonBasics;
    for (let i = 0; i < RULES.maxCopies; i++) addCard(save, CARD_DB, full, PLAIN_VARIANT);
    for (let i = 0; i < 3; i++) addCard(save, CARD_DB, three, PLAIN_VARIANT);

    const p = previewDeckGrant(save, CARD_DB, product);
    save.gold = ECONOMY.preconPrice;
    const total = (): number => Object.values(save.collection).reduce((sum, n) => sum + n, 0);
    const before = total();
    expect(buyThemeDeck(save, CARD_DB, deck)).toBe(true);
    expect(save.collection[full]).toBe(RULES.maxCopies);
    expect(save.collection[three]).toBe(RULES.maxCopies);
    expect(total() - before).toBe(p.grantedCopies);
    expect(save.gold).toBe(0);
    expectVariantSumInvariant(save);
  });
});

describe('buyThemeDeck (Glimmer Bargain precon)', () => {
  const deck = THEME_DECKS.find((d) => d.id === 'theme-celtic-fae')!;

  it('spends preconPrice, grants every non-basic card, and adds the deck as granted', () => {
    const save = freshSave(0);
    save.gold = ECONOMY.preconPrice + 50;
    // The build the shop advertises and the build the save receives are one
    // decision (Economy.grantedDeckBuild), so the test reads it rather than
    // restating a format that classic retirement moved.
    const build = grantedDeckBuild(deck);

    expect(buyThemeDeck(save, CARD_DB, deck)).toBe(true);
    expect(save.gold).toBe(50);
    expect(save.decks.find((saved) => saved.id === deck.id)).toMatchObject({
      name: 'Glimmer Bargain',
      cards: build.cards,
      format: build.format,
      darlingId: build.darlingId,
      landReserve: build.landReserve,
      variantPins: new Array(build.cards.length).fill(null),
    });

    const counts = new Map<string, number>();
    for (const id of deckProductCardIds(deck)) counts.set(id, (counts.get(id) ?? 0) + 1);
    for (const [id, count] of counts) {
      if (!CARD_DB[id].supertypes?.includes('basic')) expect(save.collection[id]).toBe(count);
    }
  });

  it('grants the reserve build once classic has retired, and classic while it has not', () => {
    expect(grantedDeckBuild(deck, true)).toMatchObject({
      cards: deck.reserveCards,
      format: 'warchest',
      landReserve: deck.landReserve,
    });
    expect(grantedDeckBuild(deck, false)).toMatchObject({
      cards: deck.cards,
      format: 'constructed',
      landReserve: null,
    });
  });
});

describe('claimFreeStarter v23 deck defaults', () => {
  it('creates the granted build with aligned Auto pins', () => {
    const save = freshSave(0);
    const deck = THEME_DECKS[0];
    const build = grantedDeckBuild(deck);
    expect(claimFreeStarter(save, CARD_DB, deck)).toBe(true);
    expect(save.decks[0]).toMatchObject({
      format: build.format,
      darlingId: build.darlingId,
      landReserve: build.landReserve,
      variantPins: new Array(build.cards.length).fill(null),
    });
  });

  it('grants a free starter the player can actually play after retirement', () => {
    const save = freshSave(0);
    expect(claimFreeStarter(save, CARD_DB, STARTER_DECKS[0])).toBe(true);
    // The whole point of granting the reserve build at the source: a brand new
    // player must not receive a deck the format has already retired.
    expect(deckHealth(CARD_DB, save, save.decks[0]).blocked).toBe(false);
  });
});
