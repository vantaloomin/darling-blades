import { createHash } from 'node:crypto';
import { deflateSync, strToU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { CARD_DB } from '../../src/data/catalog';
import { DARLINGS_PRECONS } from '../../src/data/darlingsPrecons';
import { STARTER_DECKS, THEME_DECKS } from '../../src/data/starterDecks';
import { deckHealth } from '../../src/meta/deckRepair';
import { buyThemeDeck, grantDeckCards, ownsEveryDeckCard } from '../../src/meta/Economy';
import { startDraftRun } from '../../src/meta/Limited';
import { decode, encode } from '../../src/meta/SaveCode';
import {
  CURRENT_SAVE_VERSION,
  freshSave,
  HOOVES_AND_FIRE_1_9_1_ADDS,
  SaveManager,
  SHOP_DECK_2_2_ADDS,
  storedPremiumGrant,
  type SaveData,
} from '../../src/meta/SaveManager';
import { STATS_NOTICE_VERSION } from '../../src/meta/statsNotice';
import { parseVariantKey, PLAIN_VARIANT, variantKey } from '../../src/meta/variants';
import {
  CARD_BACKS,
  PLAYMATS,
  cardBackTextureKey,
  resolveDeckCardBackId,
  resolveDeckPlaymatId,
} from '../../src/meta/cosmetics';

const LEGACY_WARCHEST_FORMAT = 'battle' + 'box';

function fakeStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> & { raw: Map<string, string> } {
  const raw = new Map<string, string>();
  return {
    raw,
    getItem: (key) => raw.get(key) ?? null,
    setItem: (key, value) => void raw.set(key, value),
    removeItem: (key) => void raw.delete(key),
  };
}

describe('SaveData v19 migration', () => {
  it('migrates a v18 blob with no weekly allowance to zero entries', () => {
    const storage = fakeStorage();
    const old = freshSave(123);
    const oldLimited = { ...old.limited } as Record<string, unknown>;
    delete oldLimited.premiumWeek;
    storage.raw.set('darlingblades.save.v1', JSON.stringify({ ...old, version: 18, limited: oldLimited }));

    const manager = new SaveManager(storage, 456);
    expect(manager.data.version).toBe(CURRENT_SAVE_VERSION);
    expect(manager.data.limited.premiumWeek).toEqual({ week: 0, entries: 0 });
    expect(manager.data.createdAt).toBe(123);
  });

  it('normalizes a malformed v19 allowance without wiping the rest of the save', () => {
    const storage = fakeStorage();
    const current = freshSave(123);
    current.gold = 777;
    storage.raw.set(
      'darlingblades.save.v1',
      JSON.stringify({ ...current, limited: { ...current.limited, premiumWeek: { week: 'bad', entries: -4 } } }),
    );

    const manager = new SaveManager(storage, 456);
    expect(manager.data.version).toBe(CURRENT_SAVE_VERSION);
    expect(manager.data.gold).toBe(777);
    expect(manager.data.limited.premiumWeek).toEqual({ week: 0, entries: 0 });
  });
});

describe('SaveData v20 migration (deterministic replays)', () => {
  it('migrates a v19 blob to an empty replay reel without touching the rest', () => {
    const storage = fakeStorage();
    const old = freshSave(123) as unknown as Record<string, unknown>;
    delete old.replays;
    old.gold = 555;
    storage.raw.set('darlingblades.save.v1', JSON.stringify({ ...old, version: 19 }));

    const manager = new SaveManager(storage, 456);
    expect(manager.data.version).toBe(CURRENT_SAVE_VERSION);
    expect(manager.data.replays).toEqual([]);
    expect(manager.data.gold).toBe(555);
    expect(manager.data.createdAt).toBe(123);
  });

  it('drops malformed replay entries on load instead of crashing', () => {
    const storage = fakeStorage();
    const current = freshSave(123);
    storage.raw.set(
      'darlingblades.save.v1',
      JSON.stringify({
        ...current,
        replays: [{ v: 99, junk: true }, 'garbage', null],
      }),
    );

    const manager = new SaveManager(storage, 456);
    expect(manager.data.version).toBe(CURRENT_SAVE_VERSION);
    expect(manager.data.replays).toEqual([]);
  });
});

describe('SaveData v21 migration (Full Art variant axis)', () => {
  it('rewrites v20 two-part variant keys as non-full-art without changing counts', () => {
    const storage = fakeStorage();
    const old = freshSave(123);
    old.collection.bear = 3;
    old.collectionVariants.bear = { 'white|none': 2, 'gold|void': 1 };
    storage.raw.set('darlingblades.save.v1', JSON.stringify({ ...old, version: 20 }));

    const manager = new SaveManager(storage, 456);

    expect(manager.data.version).toBe(CURRENT_SAVE_VERSION);
    expect(manager.data.collection.bear).toBe(3);
    expect(manager.data.collectionVariants.bear).toEqual({
      [variantKey(PLAIN_VARIANT)]: 2,
      [variantKey({ frame: 'gold', holo: 'void', fullArt: false })]: 1,
    });
    expect(Object.keys(manager.data.collectionVariants.bear).map(parseVariantKey)).toEqual([
      PLAIN_VARIANT,
      { frame: 'gold', holo: 'void', fullArt: false },
    ]);
  });
});

describe('SaveData v22 migration (tower roster and deck land style)', () => {
  it('preserves an active v21 run with the legacy roster sentinel and defaults saved decks', () => {
    const storage = fakeStorage();
    const old = freshSave(123);
    const oldRun = { rung: 7, startedAt: 111, seed: 222 };
    const oldDecks = [
      { id: 'deck-1', name: 'First', cards: ['bear'], heroCardId: 'bear' },
      { id: 'deck-2', name: 'Second', cards: ['wolf'], heroCardId: null },
    ];
    storage.raw.set(
      'darlingblades.save.v1',
      JSON.stringify({
        ...old,
        version: 21,
        decks: oldDecks,
        gauntlet: { ...old.gauntlet, run: oldRun },
      }),
    );

    const manager = new SaveManager(storage, 456);

    expect(manager.data.version).toBe(CURRENT_SAVE_VERSION);
    expect(manager.data.gauntlet.run).toEqual({ ...oldRun, rosterDay: 0, rosterSeed: 0 });
    expect(manager.data.decks).toEqual(oldDecks.map((deck) => ({
      ...deck,
      landStyle: null,
      cardBack: null,
      cardBackFinish: null,
      playmat: null,
      format: 'constructed',
      darlingId: null,
      landReserve: null,
      variantPins: [null],
    })));
    expect(manager.data.createdAt).toBe(123);
  });

  it('stamps an unstamped active v22 run from the UI staging gap', () => {
    const storage = fakeStorage();
    const current = freshSave(123);
    const run = { rung: 2, startedAt: 111, seed: 222 };
    storage.raw.set(
      'darlingblades.save.v1',
      JSON.stringify({ ...current, gauntlet: { ...current.gauntlet, run } }),
    );

    const manager = new SaveManager(storage, 456);

    expect(manager.data.gauntlet.run).toEqual({ ...run, rosterDay: 0, rosterSeed: 0 });
  });

  it('coerces the interim v22 string land style to the default', () => {
    const storage = fakeStorage();
    const current = freshSave(123);
    storage.raw.set(
      'darlingblades.save.v1',
      JSON.stringify({
        ...current,
        decks: [
          {
            id: 'interim',
            name: 'Interim',
            cards: ['land-forest'],
            heroCardId: null,
            landStyle: 'celtic-fae',
          },
          {
            id: 'mapped',
            name: 'Mapped',
            cards: ['land-plains', 'land-forest'],
            heroCardId: null,
            landStyle: { 'land-plains': 'dark-tales', 'land-forest': 'celtic-fae' },
          },
        ],
      }),
    );

    const manager = new SaveManager(storage, 456);

    expect(manager.data.version).toBe(CURRENT_SAVE_VERSION);
    expect(manager.data.decks[0].landStyle).toBeNull();
    expect(manager.data.decks[1].landStyle).toEqual({
      'land-plains': 'dark-tales',
      'land-forest': 'celtic-fae',
    });
  });

  it('round-trips a dark-tales selection through the current v22 save shape', () => {
    const storage = fakeStorage();
    const current = freshSave(123);
    current.decks = [{
      id: 'dark-tales-deck',
      name: 'Storybook',
      cards: ['land-plains'],
      heroCardId: null,
      landStyle: { 'land-plains': 'dark-tales' },
    }];
    storage.raw.set('darlingblades.save.v1', JSON.stringify(current));

    const manager = new SaveManager(storage, 456);

    expect(manager.data.version).toBe(CURRENT_SAVE_VERSION);
    expect(manager.data.decks[0].landStyle).toEqual({ 'land-plains': 'dark-tales' });
  });
});

describe('SaveData v23 migration (formats, reserves, and positional variant pins)', () => {
  it('adds v23 defaults without reordering cards and normalizes malformed new fields', () => {
    const storage = fakeStorage();
    const old = freshSave(123) as unknown as Record<string, unknown>;
    old.version = 22;
    old.collection = { bear: 3 };
    old.collectionVariants = {
      bear: {
        'blue|none|standard': 2,
        'gold|void|full-art': 1,
      },
    };
    old.decks = [{
      id: 'mixed',
      name: 'Mixed',
      cards: ['bear', 'bear', 'bear', 'wolf'],
      heroCardId: 'wolf',
      landStyle: null,
      format: 'darlings',
      darlingId: 'missing-from-cards',
      landReserve: ['land-plains', 'not-a-card', 'bear', 'land-forest'],
      variantPins: [
        'blue|none|false',
        'blue|none|standard',
        'blue|none|standard',
        'not-a-variant',
        'gold|void|full-art',
      ],
    }];
    storage.raw.set('darlingblades.save.v1', JSON.stringify(old));

    const migrated = new SaveManager(storage, 456).data;

    expect(migrated.version).toBe(CURRENT_SAVE_VERSION);
    expect(migrated.decks[0]).toMatchObject({
      cards: ['bear', 'bear', 'bear', 'wolf'],
      format: 'darlings',
      darlingId: null,
      landReserve: ['land-plains', 'land-forest'],
      variantPins: [
        variantKey({ frame: 'blue', holo: 'none', fullArt: false }),
        variantKey({ frame: 'blue', holo: 'none', fullArt: false }),
        null,
        null,
      ],
    });
    expect(migrated.decks[0].heroCardId).toBe('wolf');
  });

  it('coerces unknown formats, clears non-Darling fields, and pads or trims pins', () => {
    const storage = fakeStorage();
    const current = freshSave(123) as unknown as Record<string, unknown>;
    current.version = CURRENT_SAVE_VERSION;
    current.decks = [{
      id: 'malformed',
      name: 'Malformed',
      cards: ['bear', 'wolf'],
      heroCardId: null,
      landStyle: null,
      format: 'future-format',
      darlingId: 'bear',
      landReserve: ['land-plains'],
      variantPins: ['white|none|standard', 'white|none|standard', 'extra'],
    }];
    storage.raw.set('darlingblades.save.v1', JSON.stringify(current));

    const migrated = new SaveManager(storage, 456).data;

    expect(migrated.decks[0]).toMatchObject({
      format: 'constructed',
      darlingId: null,
      landReserve: null,
      variantPins: [null, null],
    });
  });
});

describe('SaveData v25 migration (Warchest and collection display pins)', () => {
  it('migrates a v24 Warchest deck, keeps its active deck id, and starts collection pins empty', () => {
    const storage = fakeStorage();
    const old = freshSave(123) as unknown as Record<string, unknown>;
    old.version = 24;
    old.activeDeckId = 'legacy-warchest';
    old.decks = [{
      id: 'legacy-warchest',
      name: 'Legacy Warchest',
      cards: ['bear'],
      heroCardId: null,
      landStyle: null,
      format: LEGACY_WARCHEST_FORMAT,
      darlingId: null,
      landReserve: Array.from({ length: 10 }, () => 'land-plains'),
      variantPins: [null],
    }];
    storage.raw.set('darlingblades.save.v1', JSON.stringify(old));

    const migrated = new SaveManager(storage, 456).data;

    expect(migrated.version).toBe(CURRENT_SAVE_VERSION);
    expect(migrated.decks[0].format).toBe('warchest');
    expect(migrated.activeDeckId).toBe('legacy-warchest');
    expect(migrated.pinnedVariants).toEqual({});
  });

  it('drops malformed, unknown, or unowned collection display pins while retaining owned canonical pins', () => {
    const storage = fakeStorage();
    const current = freshSave(123);
    current.collection = { 'land-plains': 1 };
    current.collectionVariants = { 'land-plains': { [variantKey(PLAIN_VARIANT)]: 1 } };
    current.pinnedVariants = {
      'land-plains': 'white|none|standard',
      'land-forest': 'purple|none|standard',
      'land-island': 'white|none|invalid-treatment',
      'land-swamp': 'white|none|standard',
      'not-a-card': 'white|none|standard',
    };
    storage.raw.set('darlingblades.save.v1', JSON.stringify(current));

    const migrated = new SaveManager(storage, 456).data;

    expect(migrated.pinnedVariants).toEqual({
      'land-plains': variantKey(PLAIN_VARIANT),
    });
  });
});

describe('SaveData v26 migration (Darlings command zone tutorial)', () => {
  it('pulls a legacy in-deck Darling and its positional pin into the external identity', () => {
    const storage = fakeStorage();
    const old = freshSave(123) as unknown as Record<string, unknown>;
    old.version = 25;
    old.decks = [{
      id: 'legacy-darlings',
      name: 'Legacy Darlings',
      cards: ['gk-athena', 'land-plains'],
      heroCardId: null,
      landStyle: null,
      format: 'darlings',
      darlingId: 'gk-athena',
      landReserve: Array.from({ length: 10 }, () => 'land-plains'),
      variantPins: ['gold|void|standard', 'white|none|standard'],
    }];
    storage.raw.set('darlingblades.save.v1', JSON.stringify(old));

    const migrated = new SaveManager(storage, 456).data;

    expect(migrated.version).toBe(CURRENT_SAVE_VERSION);
    expect(migrated.darlingsTutorialSeen).toBe(false);
    expect(migrated.darlingsFreeDeckClaimed).toBe(false);
    expect(migrated.decks[0]).toMatchObject({
      cards: ['land-plains'],
      darlingId: 'gk-athena',
      variantPins: [null],
    });
  });

  it('keeps v26 normalization strict about the tutorial flag and external Darling card list', () => {
    const storage = fakeStorage();
    const current = freshSave(123) as unknown as Record<string, unknown>;
    current.darlingsTutorialSeen = 'yes';
    current.darlingsFreeDeckClaimed = 'yes';
    current.decks = [{
      id: 'current-darlings',
      name: 'Current Darlings',
      cards: ['gk-athena', 'land-plains'],
      heroCardId: null,
      landStyle: null,
      format: 'darlings',
      darlingId: 'gk-athena',
      landReserve: Array.from({ length: 10 }, () => 'land-plains'),
      variantPins: [null, null],
    }];
    storage.raw.set('darlingblades.save.v1', JSON.stringify(current));

    const migrated = new SaveManager(storage, 456).data;

    expect(migrated.darlingsTutorialSeen).toBe(false);
    expect(migrated.darlingsFreeDeckClaimed).toBe(false);
    expect(migrated.decks[0].cards).toEqual(['land-plains']);
    expect(migrated.decks[0].variantPins).toEqual([null]);
  });

  it('preserves the Darlings tutorial acknowledgement and Zhou Yu claim on a current save', () => {
    const storage = fakeStorage();
    const current = freshSave(123);
    current.darlingsTutorialSeen = true;
    current.darlingsFreeDeckClaimed = true;
    storage.raw.set('darlingblades.save.v1', JSON.stringify(current));

    const migrated = new SaveManager(storage, 456).data;

    expect(migrated.darlingsTutorialSeen).toBe(true);
    expect(migrated.darlingsFreeDeckClaimed).toBe(true);
  });
});

describe('SaveData v27 migration (deck repair acknowledgement)', () => {
  it('preserves invalid decks and their active id while starting the acknowledgement empty', () => {
    const storage = fakeStorage();
    const old = freshSave(123) as unknown as Record<string, unknown>;
    old.version = 26;
    old.deckRepairNoticeAck = '["should-not-survive"]';
    old.activeDeckId = 'legacy-warchest';
    const cards = [...Array.from({ length: 49 }, () => 'gk-athena'), 'unknown-card-id'];
    const reserve = [
      'gk-athena',
      ...Array.from({ length: 6 }, () => 'ld-misty-palace-terrace'),
      'land-plains',
      'unknown-reserve-id',
      42,
    ];
    old.decks = [{
      id: 'legacy-warchest',
      name: 'Legacy Warchest',
      cards,
      heroCardId: null,
      landStyle: null,
      format: 'warchest',
      darlingId: null,
      landReserve: reserve,
      variantPins: cards.map(() => null),
    }];
    storage.raw.set('darlingblades.save.v1', JSON.stringify(old));

    const migrated = new SaveManager(storage, 456).data;

    expect(migrated.version).toBe(CURRENT_SAVE_VERSION);
    expect(migrated.activeDeckId).toBe('legacy-warchest');
    expect(migrated.decks[0].cards).toEqual(cards);
    expect(migrated.decks[0].landReserve).toEqual([
      'gk-athena',
      ...Array.from({ length: 6 }, () => 'ld-misty-palace-terrace'),
      'land-plains',
    ]);
    expect(migrated.deckRepairNoticeAck).toBe('[]');
  });

  it('retains and canonicalizes a current-version acknowledgement', () => {
    const storage = fakeStorage();
    const current = freshSave(123) as unknown as Record<string, unknown>;
    current.deckRepairNoticeAck = '["deck-z","deck-a","deck-a"]';
    storage.raw.set('darlingblades.save.v1', JSON.stringify(current));

    expect(new SaveManager(storage, 456).data.deckRepairNoticeAck).toBe('["deck-a","deck-z"]');
  });
});

describe('SaveData v28 migration (classic retirement)', () => {
  const starter = STARTER_DECKS[0];
  const theme = THEME_DECKS[0];

  function grantedDeck(source: { id: string; name: string; cards: string[] }, cards = source.cards) {
    return {
      id: source.id,
      name: source.name,
      cards: [...cards],
      heroCardId: null,
      landStyle: null,
      format: 'constructed',
      darlingId: null,
      landReserve: null,
      variantPins: cards.map(() => null),
    };
  }

  function migrateWithDecks(
    decks: unknown[],
    activeDeckId: string,
    base?: Record<string, unknown>,
  ) {
    const storage = fakeStorage();
    const old = base ?? (freshSave(123) as unknown as Record<string, unknown>);
    old.version = 27;
    old.decks = decks;
    old.activeDeckId = activeDeckId;
    storage.raw.set('darlingblades.save.v1', JSON.stringify(old));
    return new SaveManager(storage, 456).data;
  }

  it('converts an untouched granted starter and theme deck to their shipped reserve builds', () => {
    const migrated = migrateWithDecks(
      [grantedDeck(starter), grantedDeck(theme)],
      starter.id,
    );

    expect(migrated.version).toBe(CURRENT_SAVE_VERSION);
    expect(migrated.activeDeckId).toBe(starter.id);
    const [converted, convertedTheme] = migrated.decks;
    expect(converted.format).toBe('warchest');
    expect(converted.cards).toEqual(starter.reserveCards);
    expect(converted.landReserve).toEqual(starter.landReserve);
    // Pins are index-aligned to `cards`, so the resized list must carry a
    // fresh null pin per slot rather than the old 60-slot array.
    expect(converted.variantPins).toHaveLength(starter.reserveCards?.length ?? 0);
    expect(convertedTheme.format).toBe('warchest');
    expect(convertedTheme.cards).toEqual(theme.reserveCards);
  });

  it('leaves an edited granted deck and a player-built deck classic for the fix-it flow', () => {
    const edited = [...starter.cards];
    edited[0] = 'gk-athena';
    const homebrew = {
      ...grantedDeck({ id: 'deck-1', name: 'Homebrew', cards: [...starter.cards] }),
    };

    const migrated = migrateWithDecks([grantedDeck(starter, edited), homebrew], 'deck-1');

    expect(migrated.decks[0].format).toBe('constructed');
    expect(migrated.decks[0].cards).toEqual(edited);
    // Same 60 cards as the shipped starter, but under a player-created id, so
    // there is no shipped source to convert it to.
    expect(migrated.decks[1].format).toBe('constructed');
    expect(migrated.decks[1].cards).toEqual(starter.cards);
    expect(migrated.activeDeckId).toBe('deck-1');
  });

  it.each([STARTER_DECKS[0], STARTER_DECKS[3], THEME_DECKS[0], THEME_DECKS[4]])(
    'leaves $id playable after conversion, not merely converted',
    (source) => {
      // The bug this pins: converting alone is not enough. A pre-retirement
      // player owns the CLASSIC build's cards, and the reserve build needs
      // cards classic never granted - higher counts of the same card, and for
      // theme decks whole cards from other sets. Measured 2026-08-10: without
      // the migration's grant every converted deck came out blocked on
      // ownership, which is the exact repair prompt the auto-convert exists to
      // avoid.
      const fresh = freshSave(123) as unknown as Record<string, unknown>;
      const granted = fresh as unknown as SaveData;
      grantDeckCards(granted, CARD_DB, source.cards);
      const migrated = migrateWithDecks([grantedDeck(source)], source.id, fresh);

      const deck = migrated.decks[0];
      expect(deck.format).toBe('warchest');
      const health = deckHealth(CARD_DB, migrated, deck);
      expect(health.issues.filter((issue) => issue.kind === 'error')).toEqual([]);
      expect(health.blocked).toBe(false);
    },
  );

  it('tops the collection up to the deck requirement without overshooting it', () => {
    const source = STARTER_DECKS[0];
    const fresh = freshSave(123) as unknown as Record<string, unknown>;
    grantDeckCards(fresh as unknown as SaveData, CARD_DB, source.cards);
    const migrated = migrateWithDecks([grantedDeck(source)], source.id, fresh);

    // The grant is a top-up, so no card ends up above what the deck runs.
    const need = new Map<string, number>();
    for (const id of [...migrated.decks[0].cards, ...(migrated.decks[0].landReserve ?? [])]) {
      need.set(id, (need.get(id) ?? 0) + 1);
    }
    for (const [id, count] of need) {
      if (CARD_DB[id].supertypes?.includes('basic')) continue;
      expect(migrated.collection[id]).toBe(count);
    }
  });

  it('is idempotent, so reloading a converted save never re-converts or drifts', () => {
    const first = migrateWithDecks([grantedDeck(starter)], starter.id);

    const storage = fakeStorage();
    storage.raw.set('darlingblades.save.v1', JSON.stringify(first));
    const second = new SaveManager(storage, 789).data;

    expect(second.decks[0]).toEqual(first.decks[0]);
    expect(second.version).toBe(CURRENT_SAVE_VERSION);
  });
});

describe('SaveData v29 migration (Limited Warchest assignments)', () => {
  it('preserves an active Limited run while adding the new optional reserve fields', () => {
    const storage = fakeStorage();
    const now = 123;
    const activeRun = startDraftRun(CARD_DB, 2901, now);
    const old = freshSave(now) as unknown as Record<string, unknown>;
    old.version = 28;
    old.limited = { ...freshSave(now).limited, activeRun };
    storage.raw.set('darlingblades.save.v1', JSON.stringify(old));

    const migrated = new SaveManager(storage, 456).data;

    expect(migrated.version).toBe(CURRENT_SAVE_VERSION);
    expect(migrated.limited.activeRun).toEqual(activeRun);
  });
});

describe('SaveData v30 migration (instant-cast preference)', () => {
  it('defaults instantCast off while preserving the rest of settings', () => {
    const storage = fakeStorage();
    const now = 123;
    const old = freshSave(now) as unknown as Record<string, unknown>;
    old.version = 29;
    old.settings = { ...freshSave(now).settings, autoSkip: true, confirmNoBlock: 'always' };
    delete (old.settings as Record<string, unknown>).instantCast;
    storage.raw.set('darlingblades.save.v1', JSON.stringify(old));

    const migrated = new SaveManager(storage, 456).data;

    expect(migrated.version).toBe(CURRENT_SAVE_VERSION);
    expect(migrated.settings.instantCast).toBe(false);
    expect(migrated.settings.autoSkip).toBe(true);
    expect(migrated.settings.confirmNoBlock).toBe('always');
  });

  it('keeps an explicit instantCast choice on a current-version save', () => {
    const storage = fakeStorage();
    const now = 123;
    const current = freshSave(now);
    current.settings.instantCast = true;
    storage.raw.set('darlingblades.save.v1', JSON.stringify(current));

    expect(new SaveManager(storage, 456).data.settings.instantCast).toBe(true);
  });
});

describe('SaveData v31 migration (Trophy Hall showcase pins)', () => {
  it('adds an empty pinned list while preserving unlocked and claimed', () => {
    const storage = fakeStorage();
    const now = 123;
    const old = freshSave(now) as unknown as Record<string, unknown>;
    old.version = 30;
    old.achievements = { unlocked: ['collection-25'], claimed: ['collection-25'] };
    storage.raw.set('darlingblades.save.v1', JSON.stringify(old));

    const migrated = new SaveManager(storage, 456).data;

    expect(migrated.version).toBe(CURRENT_SAVE_VERSION);
    expect(migrated.achievements.unlocked).toEqual(['collection-25']);
    expect(migrated.achievements.claimed).toEqual(['collection-25']);
    expect(migrated.achievements.pinned).toEqual([]);
  });

  it('keeps explicit pins on a current-version save, capped at three', () => {
    const storage = fakeStorage();
    const now = 123;
    const current = freshSave(now);
    current.achievements.pinned = ['a', 'b', 'c', 'd'];
    storage.raw.set('darlingblades.save.v1', JSON.stringify(current));

    expect(new SaveManager(storage, 456).data.achievements.pinned).toEqual(['a', 'b', 'c']);
  });
});

describe('SaveData v32 migration (account cosmetics)', () => {
  it('old blob gets the default cosmetics and filters junk', () => {
    const storage = fakeStorage();
    const old = freshSave(123) as unknown as Record<string, unknown>;
    old.version = 31;
    old.cosmetics = { cardBack: 'not-a-back', playmat: 'not-a-mat', owned: ['not-real'] };
    storage.raw.set('darlingblades.save.v1', JSON.stringify(old));

    const migrated = new SaveManager(storage, 456).data;

    expect(migrated.version).toBe(CURRENT_SAVE_VERSION);
    // Was `{ cardBack: null, playmat: null, owned: [] }` before v35; the
    // account-level pair is removed, so only what the player has survives.
    expect(migrated.cosmetics).toEqual({ owned: [], finishes: [] });
  });

  it('current blob keeps only what the player has, with the v35-removed fields gone', () => {
    const storage = fakeStorage();
    const current = freshSave(123) as unknown as Record<string, unknown>;
    // A real v34 blob on disk still carries the two dead keys. Before v35 this
    // test asserted they round-tripped as CARD_BACKS[1].id / PLAYMATS[1].id;
    // now the normalizer must drop them rather than pass them through.
    current.cosmetics = {
      cardBack: CARD_BACKS[1].id,
      playmat: PLAYMATS[1].id,
      owned: ['not-real'],
    };
    storage.raw.set('darlingblades.save.v1', JSON.stringify(current));

    const cosmetics = new SaveManager(storage, 456).data.cosmetics;

    expect(cosmetics).toEqual({ owned: [], finishes: [] });
  });
});

/**
 * v33 moved style from the account onto the deck (owner ruling 2026-08-24), so
 * a deck can carry the look it was built with. The migration SEEDS rather than
 * MOVES: nobody's decks may change appearance across the upgrade. The account
 * pair it superseded was unreachable from then on and was removed in v35, so
 * these fixtures keep writing it only to prove the per-deck fields with the
 * IDENTICAL names are a separate, live thing.
 */
describe('SaveData v33 migration (per-deck style)', () => {
  function v32WithDecks(cosmetics: { cardBack: string | null; playmat: string | null }): Record<string, unknown> {
    const old = freshSave(123) as unknown as Record<string, unknown>;
    old.version = 32;
    old.cosmetics = { ...cosmetics, owned: [] };
    old.decks = [
      { id: 'a', name: 'Alpha', cards: ['tk-wei-caocao'], heroCardId: null, landStyle: null },
      { id: 'b', name: 'Beta', cards: ['tk-wei-caocao'], heroCardId: null, landStyle: null },
    ];
    return old;
  }

  it('starts every deck on the catalog default, NOT on the account pick', () => {
    const storage = fakeStorage();
    storage.raw.set(
      'darlingblades.save.v1',
      JSON.stringify(v32WithDecks({ cardBack: CARD_BACKS[1].id, playmat: PLAYMATS[1].id })),
    );

    const migrated = new SaveManager(storage, 456).data;

    expect(migrated.version).toBe(CURRENT_SAVE_VERSION);
    // Owner ruling 2026-08-24: a deck begins on Violet Standard and the house
    // playmat, so the per-deck choice starts from a known baseline rather than
    // inheriting whatever the account happened to be set to.
    for (const deck of migrated.decks) {
      expect(deck.cardBack).toBeNull();
      expect(deck.playmat).toBeNull();
    }
  });

  it('resolves a deck that never chose to the catalog default', () => {
    expect(resolveDeckCardBackId({ cardBack: null })).toBeNull();
    expect(resolveDeckCardBackId(null)).toBeNull();
    expect(cardBackTextureKey(resolveDeckCardBackId(null))).toBe('cardback');
    expect(resolveDeckPlaymatId({ playmat: null })).toBeNull();
    // An explicit choice is answered by the deck alone.
    expect(resolveDeckCardBackId({ cardBack: CARD_BACKS[2].id })).toBe(CARD_BACKS[2].id);
  });

  it('drops an id that is no longer in the catalog rather than persisting it', () => {
    const storage = fakeStorage();
    const blob = v32WithDecks({ cardBack: null, playmat: null });
    (blob.decks as Array<Record<string, unknown>>)[0].cardBack = 'back-retired-long-ago';
    (blob.decks as Array<Record<string, unknown>>)[0].playmat = 'playmat-retired-long-ago';
    storage.raw.set('darlingblades.save.v1', JSON.stringify(blob));

    const migrated = new SaveManager(storage, 456).data;

    expect(migrated.decks[0].cardBack).toBeNull();
    expect(migrated.decks[0].playmat).toBeNull();
  });

  it('is idempotent: reloading a v33 save keeps each deck its own choice', () => {
    const storage = fakeStorage();
    const current = freshSave(123) as SaveData & { cosmetics: Record<string, unknown> };
    // Deliberately writes the two keys v35 removed, as a stale on-disk blob
    // would. They must be dropped without disturbing the per-deck pair below,
    // which shares their names. (Before v35 this was a typed assignment.)
    current.cosmetics = { cardBack: CARD_BACKS[1].id, playmat: PLAYMATS[1].id, owned: [], finishes: [] };
    current.decks = [
      { id: 'a', name: 'Alpha', cards: ['tk-wei-caocao'], heroCardId: null, landStyle: null, cardBack: CARD_BACKS[2].id, playmat: null },
    ] as SaveData['decks'];
    storage.raw.set('darlingblades.save.v1', JSON.stringify(current));

    const migrated = new SaveManager(storage, 456).data;

    // A per-deck choice must survive; it must NOT be overwritten by the account.
    expect(migrated.decks[0].cardBack).toBe(CARD_BACKS[2].id);
    expect(migrated.decks[0].playmat).toBeNull();
  });
});

/**
 * v34 added the land-drop confirmation. A reserve format hides your lands in
 * the Warchest, so an unused land drop is easy to miss on the way out of a turn
 * (player report 2026-08-25). The guard defaults ON, and an explicit opt-out
 * must survive the current-blob rewalk the way instantCast's does.
 */
describe('SaveData v34 migration (land-drop confirmation)', () => {
  it('turns the guard on for a v33 save that has never seen the setting', () => {
    const storage = fakeStorage();
    const old = freshSave(123) as unknown as Record<string, unknown>;
    old.version = 33;
    delete (old.settings as Record<string, unknown>).confirmLandDrop;
    storage.raw.set('darlingblades.save.v1', JSON.stringify(old));

    const migrated = new SaveManager(storage, 456).data;

    expect(migrated.version).toBe(CURRENT_SAVE_VERSION);
    expect(migrated.settings.confirmLandDrop).toBe(true);
    // Nothing else about the save moves.
    expect(migrated.createdAt).toBe(123);
    expect(migrated.settings.instantCast).toBe(false);
    expect(migrated.settings.confirmNoBlock).toBe('lethal');
  });

  it('keeps an explicit opt-out across a reload of a current save', () => {
    const storage = fakeStorage();
    const current = freshSave(123);
    current.settings.confirmLandDrop = false;
    storage.raw.set('darlingblades.save.v1', JSON.stringify(current));

    expect(new SaveManager(storage, 456).data.settings.confirmLandDrop).toBe(false);
  });

  it('walks an ancient blob all the way up to the guard', () => {
    const storage = fakeStorage();
    const old = freshSave(123) as unknown as Record<string, unknown>;
    old.version = 22;
    delete (old.settings as Record<string, unknown>).confirmLandDrop;
    storage.raw.set('darlingblades.save.v1', JSON.stringify(old));

    const migrated = new SaveManager(storage, 456).data;
    expect(migrated.version).toBe(CURRENT_SAVE_VERSION);
    expect(migrated.settings.confirmLandDrop).toBe(true);
  });

  it('is a fresh-save default too', () => {
    expect(freshSave(1).settings.confirmLandDrop).toBe(true);
  });
});

/**
 * v35 adds the anonymous-stats preference and removes the two account-level
 * cosmetics fields v33 left unreachable. Nothing reads either new field yet:
 * no UI, no network. The migration is the whole feature.
 */
describe('SaveData v35 migration (anonymous-stats preference)', () => {
  it('turns sharing on and the notice off for a v34 save, and drops the dead cosmetics', () => {
    const storage = fakeStorage();
    const old = freshSave(123) as unknown as Record<string, unknown>;
    old.version = 34;
    // A real v34 blob has neither new setting and still carries both dead keys.
    delete (old.settings as Record<string, unknown>).shareAnonStats;
    delete (old.settings as Record<string, unknown>).statsNoticeVersion;
    old.cosmetics = { cardBack: 'back-violet-standard', playmat: 'playmat-house', owned: [] };
    storage.raw.set('darlingblades.save.v1', JSON.stringify(old));

    const migrated = new SaveManager(storage, 456).data;

    expect(migrated.version).toBe(CURRENT_SAVE_VERSION);
    expect(migrated.settings.shareAnonStats).toBe(true);
    // An existing player is owed the notice; only a fresh save skips it.
    expect(migrated.settings.statsNoticeVersion).toBe(0);
    expect(migrated.cosmetics).toStrictEqual({ owned: [], finishes: [] });
    // Nothing else about the save moves.
    expect(migrated.createdAt).toBe(123);
    expect(migrated.settings.confirmLandDrop).toBe(true);
  });

  it('is on and NOT yet notified for a fresh save, the same as a migrated one', () => {
    expect(freshSave(1).settings.shareAnonStats).toBe(true);
    expect(freshSave(1).settings.statsNoticeVersion).toBe(0);
    expect(freshSave(1).settings.statsNoticeVersion).toBeLessThan(STATS_NOTICE_VERSION);
    expect(freshSave(1).cosmetics).toEqual({ owned: [], finishes: [] });
  });

  /**
   * Trap (c). The shared block rewinds a current save to v22 and re-walks the
   * whole chain, so the v35 step runs on every load. An opt-out that did not
   * survive a reload would silently re-enable collection.
   */
  it('keeps an opt-out and a seen notice across save and reload', () => {
    const storage = fakeStorage();
    const current = freshSave(123);
    current.settings.shareAnonStats = false;
    current.settings.statsNoticeVersion = STATS_NOTICE_VERSION;
    storage.raw.set('darlingblades.save.v1', JSON.stringify(current));

    const first = new SaveManager(storage, 456);
    expect(first.data.settings.shareAnonStats).toBe(false);
    expect(first.data.settings.statsNoticeVersion).toBe(STATS_NOTICE_VERSION);

    // Write it back out the way the game does, then load it again.
    first.flush();
    const second = new SaveManager(storage, 789).data;
    expect(second.settings.shareAnonStats).toBe(false);
    expect(second.settings.statsNoticeVersion).toBe(STATS_NOTICE_VERSION);
    expect(second.version).toBe(CURRENT_SAVE_VERSION);
  });

  it('coerces garbage in both new fields to the migrated defaults', () => {
    const storage = fakeStorage();
    const current = freshSave(123) as unknown as Record<string, unknown>;
    (current.settings as Record<string, unknown>).shareAnonStats = 'yes';
    (current.settings as Record<string, unknown>).statsNoticeVersion = 'yes';
    storage.raw.set('darlingblades.save.v1', JSON.stringify(current));

    const settings = new SaveManager(storage, 456).data.settings;

    expect(settings.shareAnonStats).toBe(true);
    // Not-yet-notified is the safe reading of a garbage value.
    expect(settings.statsNoticeVersion).toBe(0);
  });

  /**
   * Trap (b). The shared re-walk guard enumerates its versions by hand and the
   * outgoing 34 had to be added to it, or every save sitting at v34 would skip
   * the block entirely. This walks the whole matrix rather than just 34.
   */
  it.each(Array.from({ length: CURRENT_SAVE_VERSION - 1 }, (_, index) => index + 1))(
    'walks a v%i blob all the way to a valid current save',
    (version) => {
      const storage = fakeStorage();
      const old = freshSave(123) as unknown as Record<string, unknown>;
      old.version = version;
      delete (old.settings as Record<string, unknown>).shareAnonStats;
      delete (old.settings as Record<string, unknown>).statsNoticeVersion;
      storage.raw.set('darlingblades.save.v1', JSON.stringify(old));

      const migrated = new SaveManager(storage, 456).data;

      expect(migrated.version).toBe(CURRENT_SAVE_VERSION);
      expect(migrated.settings.shareAnonStats).toBe(true);
      expect(migrated.settings.statsNoticeVersion).toBe(0);
      expect(migrated.cosmetics).toEqual({ owned: [], finishes: [] });
    },
  );

  /**
   * Trap (a). `CosmeticsSave.cardBack` / `.playmat` were removed; the per-deck
   * fields of the same name are the live 1.6.3 Style feature and must come
   * through a v34 upgrade byte for byte.
   */
  it('leaves an upgrading v34 deck its own card back and playmat', () => {
    const storage = fakeStorage();
    const old = freshSave(123) as unknown as Record<string, unknown>;
    old.version = 34;
    old.cosmetics = { cardBack: CARD_BACKS[1].id, playmat: PLAYMATS[1].id, owned: [], finishes: [] };
    old.decks = [
      {
        id: 'styled',
        name: 'Styled',
        cards: ['tk-wei-caocao'],
        heroCardId: null,
        landStyle: null,
        cardBack: CARD_BACKS[2].id,
        playmat: PLAYMATS[2].id,
      },
    ];
    storage.raw.set('darlingblades.save.v1', JSON.stringify(old));

    const migrated = new SaveManager(storage, 456).data;

    expect(migrated.decks[0].cardBack).toBe(CARD_BACKS[2].id);
    expect(migrated.decks[0].playmat).toBe(PLAYMATS[2].id);
    // And the removed account pair really is gone, not moved onto the deck.
    expect(migrated.cosmetics).toEqual({ owned: [], finishes: [] });
  });

  /**
   * The same class of bug as trap (c), one step out: the four older seeding
   * steps used to ask `version === CURRENT`, which is false for a save that is
   * merely one version behind. Every bump therefore reset the fields those
   * steps guard. Measured on this branch before the fix: a v34 blob lost its
   * per-deck style, its collection pins, its deck-repair acknowledgement, and
   * both Darlings flags - including `darlingsFreeDeckClaimed`, which would have
   * handed every existing player a second free Zhou Yu precon.
   */
  it('preserves every earlier one-way flag through a v34 upgrade', () => {
    const storage = fakeStorage();
    const old = freshSave(123) as unknown as Record<string, unknown>;
    old.version = 34;
    old.collection = { 'land-plains': 1 };
    old.collectionVariants = { 'land-plains': { [variantKey(PLAIN_VARIANT)]: 1 } };
    old.pinnedVariants = { 'land-plains': variantKey(PLAIN_VARIANT) };
    old.darlingsTutorialSeen = true;
    old.darlingsFreeDeckClaimed = true;
    old.deckRepairNoticeAck = '["deck-a"]';
    storage.raw.set('darlingblades.save.v1', JSON.stringify(old));

    const migrated = new SaveManager(storage, 456).data;

    expect(migrated.pinnedVariants).toEqual({ 'land-plains': variantKey(PLAIN_VARIANT) });
    expect(migrated.darlingsTutorialSeen).toBe(true);
    expect(migrated.darlingsFreeDeckClaimed).toBe(true);
    expect(migrated.deckRepairNoticeAck).toBe('["deck-a"]');
  });
});

/**
 * A v35 blob as the 1.8.5 build writes it, with every existing setting moved
 * off its default so a step that disturbed one would show. Literal on
 * purpose: it is an old-version migration input, so it must not follow
 * `freshSave` forward when the schema grows.
 */
const GOLDEN_V35_BLOB = {
  version: 35,
  createdAt: 1700000000000,
  gold: 640,
  collection: {},
  collectionVariants: {},
  pinnedVariants: {},
  decks: [],
  activeDeckId: null,
  starterChosen: null,
  heroCardId: null,
  heroPortraitId: null,
  tutorialDone: true,
  darlingsTutorialSeen: true,
  darlingsFreeDeckClaimed: true,
  deckRepairNoticeAck: '[]',
  achievements: { unlocked: [], claimed: [], pinned: [] },
  cosmetics: { owned: [] },
  daily: {
    day: '2023-11-14',
    quests: [
      { id: 'cast-creatures-5', progress: 2, target: 5, rewardGold: 50, claimed: false },
      { id: 'enemy-dies-3', progress: 0, target: 3, rewardGold: 50, claimed: false },
      { id: 'cast-blue-3', progress: 3, target: 3, rewardGold: 50, claimed: true },
    ],
    rerollsUsed: 1,
    streak: { count: 2, lastWinDay: '2023-11-13' },
  },
  limited: { activeRun: null, history: [], bestDraftWins: 2, personaSeen: {}, premiumWeek: { week: 2810, entries: 1 } },
  replays: [],
  stats: {
    wins: 9,
    losses: 4,
    byDifficulty: { easy: { w: 5, l: 1 }, medium: { w: 4, l: 3 }, hard: { w: 0, l: 0 } },
    packsOpened: 12,
    lastWinDay: '2023-11-13',
  },
  gauntlet: { run: null, bestRung: 4, completions: 0, clearStyles: { monoColor: 0, dualColor: 0 } },
  settings: {
    volume: 0.4,
    sfxOn: false,
    musicOn: false,
    animations: 'reduced',
    renderScale: 1.5,
    autoSkip: true,
    confirmDestructive: false,
    keywordReminders: false,
    confirmNoBlock: 'always',
    instantCast: true,
    confirmLandDrop: false,
    shareAnonStats: false,
    statsNoticeVersion: 1,
  },
} as const;

function goldenV35(): Record<string, unknown> {
  return JSON.parse(JSON.stringify(GOLDEN_V35_BLOB)) as Record<string, unknown>;
}

function migrateBlob(blob: Record<string, unknown>): SaveData {
  return new SaveManager(fakeStorage(), 456).migrate(blob, 456);
}

/** The framing SaveCode writes (as tests/meta/saveCode.test.ts builds it), for a raw payload `encode` would normalize first. */
function codeForRawPayload(raw: Record<string, unknown>): string {
  const toBase64Url = (bytes: Uint8Array): string => Buffer.from(bytes).toString('base64url');
  const payload = toBase64Url(deflateSync(strToU8(JSON.stringify(raw))));
  const envelope = {
    magic: 'DBS1',
    codec: 'deflate-json-v1',
    schemaVersion: raw.version,
    checksum: createHash('sha256').update(payload, 'utf8').digest('hex'),
    payload,
  };
  return `DBS1-${toBase64Url(strToU8(JSON.stringify(envelope)))}`;
}

function decodedSave(code: string): SaveData {
  const result = decode(code);
  if (!result.ok) throw new Error(`decode failed: ${result.error.kind}`);
  return result.save;
}

/**
 * v36, the one 1.9 bump: text size and high contrast (accessibility C1), and
 * the stored Premium draft note (lane I, I7). The two traps the plan names
 * are the hand-written version list in the shared block, and that block's
 * every-load re-walk, which turns a step that resets into a step that wipes a
 * player's choice on every launch.
 */
describe('SaveData v36 migration (text size, high contrast, stored Premium note)', () => {
  it('gives a v35 save the defaults and changes nothing else in it', () => {
    const migrated = migrateBlob(goldenV35());

    expect(migrated.version).toBe(CURRENT_SAVE_VERSION);
    expect(migrated.settings.textScale).toBe(1);
    expect(migrated.settings.highContrast).toBe(false);
    expect(migrated.limited.premiumGrant).toBeUndefined();
    // Strict, so a key left behind as `undefined` would count as a change.
    expect(migrated).toStrictEqual({
      ...GOLDEN_V35_BLOB,
      version: CURRENT_SAVE_VERSION,
      // v38's sound style arrives as Classic on any older save.
      // v40's music level starts where the shared one was.
      settings: { ...GOLDEN_V35_BLOB.settings, textScale: 1, highContrast: false, soundStyle: 'classic', musicVolume: GOLDEN_V35_BLOB.settings.volume },
      firstWinPack: 'opened',
      // v38's Story Mode record arrives fresh on any older save.
      story: freshSave(0).story,
      // v39 counts Expert and Master from zero.
      stats: {
        ...GOLDEN_V35_BLOB.stats,
        byDifficulty: { ...GOLDEN_V35_BLOB.stats.byDifficulty, expert: { w: 0, l: 0 }, master: { w: 0, l: 0 } },
      },
      // v41 counts Darling and set wins, and bought finishes, from nothing.
      cosmetics: { owned: [], finishes: [] },
      deckWins: { darlings: {}, sets: {} },
    });
  });

  it('is a fresh-save default too', () => {
    const fresh = freshSave(1);
    expect(fresh.settings.textScale).toBe(1);
    expect(fresh.settings.highContrast).toBe(false);
    expect(fresh.limited.premiumGrant).toBeUndefined();
  });

  /**
   * Trap (a): the shared block lists every version from 22 by hand. A v35
   * save left off that list skips the block and the whole re-walk, so the
   * block's own repairs (here the weekly allowance and the replay reel) never
   * reach it.
   */
  it('walks a v35 save through the shared canonicalizer', () => {
    const blob = goldenV35();
    blob.limited = { ...(blob.limited as object), premiumWeek: { week: 'bad', entries: -4 } };
    blob.replays = [{ v: 99, junk: true }];

    const migrated = migrateBlob(blob);

    expect(migrated.limited.premiumWeek).toEqual({ week: 0, entries: 0 });
    expect(migrated.replays).toEqual([]);
  });

  /**
   * Trap (b): the block rewinds a current save to v22, so the v35 -> v36 step
   * runs on every load. It must keep a stored 1.3 and high contrast.
   */
  it('keeps 130% and high contrast across save, reload, save and reload', () => {
    const storage = fakeStorage();
    const current = freshSave(123);
    current.settings.textScale = 1.3;
    current.settings.highContrast = true;
    storage.raw.set('darlingblades.save.v1', JSON.stringify(current));

    const first = new SaveManager(storage, 456);
    expect(first.data.settings.textScale).toBe(1.3);
    expect(first.data.settings.highContrast).toBe(true);

    first.flush();
    const second = new SaveManager(storage, 789);
    expect(second.data.settings.textScale).toBe(1.3);
    expect(second.data.settings.highContrast).toBe(true);
    expect(second.data.version).toBe(CURRENT_SAVE_VERSION);

    second.flush();
    const third = new SaveManager(storage, 999).data;
    expect(third.settings).toEqual(first.data.settings);
  });

  it('keeps the middle size too, so the step never collapses a choice to the default', () => {
    const current = freshSave(123) as unknown as Record<string, unknown>;
    (current.settings as Record<string, unknown>).textScale = 1.15;
    expect(migrateBlob(current).settings.textScale).toBe(1.15);
  });

  it.each([
    ['a word', 'big', 1],
    ['a numeric string', '1.3', 1],
    ['NaN', Number.NaN, 1],
    ['Infinity', Number.POSITIVE_INFINITY, 1],
    ['null', null, 1],
    ['a boolean', true, 1],
    ['a negative number', -1, 1],
    ['a number above the largest size', 2, 1.3],
    ['1.2, nearest 1.15', 1.2, 1.15],
    ['1.28, nearest 1.3', 1.28, 1.3],
    ['1.05, nearest 1', 1.05, 1],
    ['an exact tie between 1 and 1.15', 1.075, 1],
    ['a tie between 1.15 and 1.3 that binary rounding tips upward', 1.225, 1.15],
  ])('snaps a stored text scale of %s onto the allowed sizes', (_label, stored, expected) => {
    const current = freshSave(123) as unknown as Record<string, unknown>;
    (current.settings as Record<string, unknown>).textScale = stored;
    expect(migrateBlob(current).settings.textScale).toBe(expected);
  });

  it.each([
    ['the string "true"', 'true'],
    ['1', 1],
    ['null', null],
  ])('reads high contrast stored as %s as off', (_label, stored) => {
    const current = freshSave(123) as unknown as Record<string, unknown>;
    (current.settings as Record<string, unknown>).highContrast = stored;
    expect(migrateBlob(current).settings.highContrast).toBe(false);
  });

  it('snaps an out-of-set size and keeps the snapped value on the reload that follows', () => {
    const storage = fakeStorage();
    const current = freshSave(123) as unknown as Record<string, unknown>;
    (current.settings as Record<string, unknown>).textScale = 1.2;
    storage.raw.set('darlingblades.save.v1', JSON.stringify(current));

    const first = new SaveManager(storage, 456);
    first.flush();
    expect(new SaveManager(storage, 789).data.settings.textScale).toBe(1.15);
  });

  describe('through a save code (Q7: the settings travel with the save)', () => {
    it('exports and imports 130% and high contrast unchanged', () => {
      const save = freshSave(1_700_000_000_000);
      save.settings.textScale = 1.3;
      save.settings.highContrast = true;

      const imported = decodedSave(encode(save));

      expect(imported.settings.textScale).toBe(1.3);
      expect(imported.settings.highContrast).toBe(true);
    });

    it('imports a v35 code with the defaults and every other setting intact', () => {
      const imported = decodedSave(codeForRawPayload(goldenV35()));

      expect(imported.version).toBe(CURRENT_SAVE_VERSION);
      expect(imported.settings).toEqual({
        ...GOLDEN_V35_BLOB.settings, textScale: 1, highContrast: false, soundStyle: 'classic', musicVolume: GOLDEN_V35_BLOB.settings.volume,
      });
    });

    it('snaps garbage in an imported v36 code instead of refusing it', () => {
      const raw = freshSave(1_700_000_000_000) as unknown as Record<string, unknown>;
      (raw.settings as Record<string, unknown>).textScale = 'big';
      (raw.settings as Record<string, unknown>).highContrast = 'yes';

      const imported = decodedSave(codeForRawPayload(raw));

      expect(imported.settings.textScale).toBe(1);
      expect(imported.settings.highContrast).toBe(false);

      const offList = freshSave(1_700_000_000_000) as unknown as Record<string, unknown>;
      (offList.settings as Record<string, unknown>).textScale = 1.2;
      expect(decodedSave(codeForRawPayload(offList)).settings.textScale).toBe(1.15);
    });

    it('lets an import replace the device accessibility settings, unlike the stats choice', () => {
      const deviceStorage = fakeStorage();
      const device = new SaveManager(deviceStorage, 100);
      expect(device.data.settings.textScale).toBe(1);

      const exported = freshSave(1_700_000_000_000);
      exported.settings.textScale = 1.3;
      exported.settings.highContrast = true;
      expect(device.replace(decodedSave(encode(exported)))).toBe(true);

      expect(device.data.settings.textScale).toBe(1.3);
      expect(device.data.settings.highContrast).toBe(true);
      // And it is what the device loads from then on.
      const reloaded = new SaveManager(deviceStorage, 200).data;
      expect(reloaded.settings.textScale).toBe(1.3);
      expect(reloaded.settings.highContrast).toBe(true);
    });
  });

  describe('the stored Premium draft note (I7)', () => {
    function premiumRunSave(): SaveData {
      const save = freshSave(123);
      save.limited.activeRun = startDraftRun(CARD_DB, 4242, 123, { premium: true });
      return save;
    }

    it('starts empty for a v35 save that is part way through a Premium run', () => {
      const blob = goldenV35();
      const run = startDraftRun(CARD_DB, 4242, 123, { premium: true });
      blob.limited = { ...(blob.limited as object), activeRun: run };

      const migrated = migrateBlob(blob);

      // The grant's numbers were never stored, and the collection has moved
      // on since, so they cannot be rebuilt: the run carries on without a note.
      expect(migrated.limited.activeRun?.id).toBe(run.id);
      expect(migrated.limited.premiumGrant).toBeUndefined();
    });

    it('keeps a grant for the active Premium run across save and reload', () => {
      const storage = fakeStorage();
      const save = premiumRunSave();
      const grant = { runId: save.limited.activeRun!.id, drafted: 45, added: 41, converted: 4, gold: 120 };
      save.limited.premiumGrant = grant;
      storage.raw.set('darlingblades.save.v1', JSON.stringify(save));

      const first = new SaveManager(storage, 456);
      expect(first.data.limited.premiumGrant).toEqual(grant);
      first.flush();
      expect(new SaveManager(storage, 789).data.limited.premiumGrant).toEqual(grant);
    });

    it('carries the grant through a save code with its run', () => {
      const save = premiumRunSave();
      const grant = { runId: save.limited.activeRun!.id, drafted: 45, added: 45, converted: 0, gold: 0 };
      save.limited.premiumGrant = grant;

      expect(decodedSave(encode(save)).limited.premiumGrant).toEqual(grant);
    });

    it('drops a grant once its run is over, or when the run is not the Premium run it names', () => {
      const ended = freshSave(123);
      ended.limited.premiumGrant = { runId: 'gone', drafted: 45, added: 45, converted: 0, gold: 0 };
      expect(migrateBlob(ended as unknown as Record<string, unknown>).limited.premiumGrant).toBeUndefined();

      const otherRun = premiumRunSave();
      otherRun.limited.premiumGrant = { runId: 'an-earlier-run', drafted: 45, added: 45, converted: 0, gold: 0 };
      expect(migrateBlob(otherRun as unknown as Record<string, unknown>).limited.premiumGrant).toBeUndefined();

      const free = freshSave(123);
      free.limited.activeRun = startDraftRun(CARD_DB, 4242, 123);
      free.limited.premiumGrant = { runId: free.limited.activeRun.id, drafted: 45, added: 45, converted: 0, gold: 0 };
      expect(migrateBlob(free as unknown as Record<string, unknown>).limited.premiumGrant).toBeUndefined();
    });

    it('reads a grant only for the run in progress, even before the next load drops it', () => {
      const save = premiumRunSave();
      const grant = { runId: save.limited.activeRun!.id, drafted: 45, added: 41, converted: 4, gold: 120 };
      save.limited.premiumGrant = grant;
      expect(storedPremiumGrant(save.limited)).toEqual(grant);

      // Retiring the run leaves the field in memory until the next load.
      save.limited.activeRun = null;
      expect(storedPremiumGrant(save.limited)).toBeNull();

      // A new Premium run in the same session must not show the old run's note.
      save.limited.activeRun = startDraftRun(CARD_DB, 5151, 456, { premium: true });
      expect(storedPremiumGrant(save.limited)).toBeNull();
    });

    it.each([
      ['counts that do not add up', { drafted: 45, added: 40, converted: 4, gold: 120 }],
      ['a negative count', { drafted: 45, added: 46, converted: -1, gold: 0 }],
      ['a fractional count', { drafted: 45, added: 44.5, converted: 0.5, gold: 10 }],
      ['a string count', { drafted: '45', added: 45, converted: 0, gold: 0 }],
      ['nothing drafted', { drafted: 0, added: 0, converted: 0, gold: 0 }],
      ['negative gold', { drafted: 45, added: 44, converted: 1, gold: -30 }],
    ])('drops a grant with %s', (_label, counts) => {
      const save = premiumRunSave();
      (save.limited as unknown as Record<string, unknown>).premiumGrant = { runId: save.limited.activeRun!.id, ...counts };
      expect(migrateBlob(save as unknown as Record<string, unknown>).limited.premiumGrant).toBeUndefined();
    });

    it('keeps only the fields of the grant itself', () => {
      const save = premiumRunSave();
      const runId = save.limited.activeRun!.id;
      (save.limited as unknown as Record<string, unknown>).premiumGrant = {
        runId, drafted: 45, added: 43, converted: 2, gold: 60, junk: 'x',
      };
      expect(migrateBlob(save as unknown as Record<string, unknown>).limited.premiumGrant).toEqual({
        runId, drafted: 45, added: 43, converted: 2, gold: 60,
      });
    });
  });

  /**
   * One step out from trap (b): a save sitting at the outgoing version still
   * owns every one-way choice made before it. Upgrading it must not reset the
   * stats opt-out, the seen notice, or the older flags.
   */
  it('preserves every earlier one-way choice through a v35 upgrade', () => {
    const blob = goldenV35();
    blob.collection = { 'land-plains': 1 };
    blob.collectionVariants = { 'land-plains': { [variantKey(PLAIN_VARIANT)]: 1 } };
    blob.pinnedVariants = { 'land-plains': variantKey(PLAIN_VARIANT) };
    blob.deckRepairNoticeAck = '["deck-a"]';

    const migrated = migrateBlob(blob);

    expect(migrated.settings.shareAnonStats).toBe(false);
    expect(migrated.settings.statsNoticeVersion).toBe(1);
    expect(migrated.pinnedVariants).toEqual({ 'land-plains': variantKey(PLAIN_VARIANT) });
    expect(migrated.darlingsTutorialSeen).toBe(true);
    expect(migrated.darlingsFreeDeckClaimed).toBe(true);
    expect(migrated.deckRepairNoticeAck).toBe('["deck-a"]');
  });
});

/**
 * v37, the 1.9.1 bump (owner 2026-10-09): owners of Hooves and Fire from 1.9.0
 * get the three cards the list upgrade added. buyThemeDeck is idempotent by
 * deck id, so a 1.9.0 buyer has no other way to receive them.
 */
describe('SaveData v37 migration (Hooves and Fire 1.9.1 back-grant)', () => {
  const HOOVES_ID = 'theme-first-dawn';
  const plainKey = variantKey(PLAIN_VARIANT);
  // What each 1.9.1 add replaced in the 1.9.0 list (PR #578).
  const REPLACED: Record<string, string> = {
    'fd-ember-crest-tyrant': 'fd-rage-kin-brawler',
    'fd-fern-crown-tyrant': 'fd-blaze-crest',
    'fd-oru-tyrant-queen': 'fd-horn-crest-charger',
  };

  /**
   * A v36 save that bought Hooves and Fire on 1.9.0: the deck is owned, its
   * list carries the 1.9.0 cards in the three upgraded slots, and the
   * collection never received the three 1.9.1 adds.
   */
  function v36HoovesOwner(): Record<string, unknown> {
    const save = freshSave(1);
    save.gold = 10_000;
    const deck = THEME_DECKS.find((d) => d.id === HOOVES_ID);
    if (!deck) throw new Error('Hooves and Fire is missing from THEME_DECKS');
    expect(buyThemeDeck(save, CARD_DB, deck)).toBe(true);
    for (const id of HOOVES_AND_FIRE_1_9_1_ADDS) {
      delete save.collection[id];
      delete save.collectionVariants[id];
    }
    const owned = save.decks.find((d) => d.id === HOOVES_ID)!;
    owned.cards = owned.cards.map((id) => REPLACED[id] ?? id);
    return { ...JSON.parse(JSON.stringify(save)), version: 36 } as Record<string, unknown>;
  }

  function load(blob: Record<string, unknown>): SaveData {
    const storage = fakeStorage();
    storage.raw.set('darlingblades.save.v1', JSON.stringify(blob));
    return new SaveManager(storage, 456).data;
  }

  it('grants a v36 owner one plain copy of each 1.9.1 add and leaves the deck list alone', () => {
    const blob = v36HoovesOwner();
    const before = blob as unknown as SaveData;

    const migrated = load(blob);

    expect(migrated.version).toBe(CURRENT_SAVE_VERSION);
    // The grant matches the shipped 1.9.1 list: each add appears there exactly once.
    const shipped = THEME_DECKS.find((d) => d.id === HOOVES_ID)!.reserveCards ?? [];
    for (const id of HOOVES_AND_FIRE_1_9_1_ADDS) {
      expect(shipped.filter((c) => c === id)).toHaveLength(1);
    }
    for (const id of HOOVES_AND_FIRE_1_9_1_ADDS) {
      expect(migrated.collection[id]).toBe(1);
      expect(migrated.collectionVariants[id]).toEqual({ [plainKey]: 1 });
    }
    // Nothing else in the collection moved, and no gold was spent or melted.
    const rest = { ...migrated.collection };
    for (const id of HOOVES_AND_FIRE_1_9_1_ADDS) delete rest[id];
    expect(rest).toEqual(before.collection);
    expect(migrated.gold).toBe(before.gold);
    // The player's saved list keeps its 1.9.0 cards; the grant is collection-only.
    const deck = migrated.decks.find((d) => d.id === HOOVES_ID)!;
    const savedDeck = before.decks.find((d) => d.id === HOOVES_ID)!;
    expect(deck.cards).toEqual(savedDeck.cards);
    expect(deck.cards).toContain('fd-rage-kin-brawler');
    expect(deck.cards).not.toContain('fd-oru-tyrant-queen');
  });

  it('tops up like a purchase, so a copy already owned from packs is not doubled', () => {
    const blob = v36HoovesOwner();
    blob.collection = { ...(blob.collection as object), 'fd-oru-tyrant-queen': 2 };
    blob.collectionVariants = {
      ...(blob.collectionVariants as object),
      'fd-oru-tyrant-queen': { [plainKey]: 2 },
    };

    const migrated = load(blob);

    expect(migrated.collection['fd-oru-tyrant-queen']).toBe(2);
    expect(migrated.collection['fd-ember-crest-tyrant']).toBe(1);
    expect(migrated.collection['fd-fern-crown-tyrant']).toBe(1);
  });

  it('grants once: a migrated save that later loses a copy is not re-granted on reload', () => {
    const migrated = load(v36HoovesOwner());
    // The shared block re-walks every step on every load; the grant must not.
    delete migrated.collection['fd-oru-tyrant-queen'];
    delete migrated.collectionVariants['fd-oru-tyrant-queen'];

    const reloaded = load(JSON.parse(JSON.stringify(migrated)) as Record<string, unknown>);

    expect(reloaded.version).toBe(CURRENT_SAVE_VERSION);
    expect(reloaded.collection['fd-oru-tyrant-queen']).toBeUndefined();
    expect(reloaded.collection['fd-ember-crest-tyrant']).toBe(1);
  });

  it('grants nothing to a v36 save that does not own Hooves and Fire', () => {
    const save = freshSave(1);
    save.gold = 10_000;
    const other = THEME_DECKS.find((d) => d.id !== HOOVES_ID)!;
    expect(buyThemeDeck(save, CARD_DB, other)).toBe(true);
    const blob = { ...JSON.parse(JSON.stringify(save)), version: 36 } as Record<string, unknown>;

    const migrated = load(blob);

    expect(migrated.version).toBe(CURRENT_SAVE_VERSION);
    expect(migrated.collection).toEqual(save.collection);
    expect(migrated.collectionVariants).toEqual(save.collectionVariants);
    for (const id of HOOVES_AND_FIRE_1_9_1_ADDS) {
      expect(save.collection[id]).toBeUndefined();
      expect(migrated.collection[id]).toBeUndefined();
    }
  });
});

/**
 * v38 adds the optional open-duel mark (unfinished Tower/Limited duels count
 * as a loss on the next launch). A save from before v38 cannot hold a real
 * mark, so the update never charges a loss for a duel it could not see.
 */
describe('SaveData v38 migration (open-duel mark)', () => {
  function load(blob: Record<string, unknown>): SaveData {
    const storage = fakeStorage();
    storage.raw.set('darlingblades.save.v1', JSON.stringify(blob));
    return new SaveManager(storage, 456).data;
  }

  it('brings a v37 save mid-climb forward with its run and no mark', () => {
    const save = freshSave(1);
    save.gauntlet.run = { rung: 12, startedAt: 1, seed: 77, rosterDay: 0, rosterSeed: 0 };
    const blob = { ...JSON.parse(JSON.stringify(save)), version: 37, openDuel: { mode: 'gauntlet', rung: 12, difficulty: 'hard' } };

    const migrated = load(blob);

    expect(migrated.version).toBe(CURRENT_SAVE_VERSION);
    expect(migrated.gauntlet.run?.rung).toBe(12);
    expect(migrated).not.toHaveProperty('openDuel');
  });

  it('keeps a well-formed v38 mark and drops a malformed one', () => {
    const save = freshSave(1);
    const good = { mode: 'limited', runId: 'run-1', matchIndex: 2, difficulty: 'hard', deckStyle: 'mono' };
    expect(load({ ...JSON.parse(JSON.stringify(save)), openDuel: good }).openDuel).toEqual(good);
    expect(load({ ...JSON.parse(JSON.stringify(save)), openDuel: { mode: 'gauntlet', rung: 0, difficulty: 'hard' } }))
      .not.toHaveProperty('openDuel');
  });
});

/**
 * Story Mode shares the v37 -> v38 step (one bump for the 2.0 train, plan-2.0
 * P10). Older saves start with the fresh record; a v38 save keeps its own,
 * normalized, and a v38 dev save from before the field existed gets the fresh
 * record rather than failing to load.
 */
describe('SaveData v38 migration (Story Mode record)', () => {
  function load(blob: Record<string, unknown>): SaveData {
    const storage = fakeStorage();
    storage.raw.set('darlingblades.save.v1', JSON.stringify(blob));
    return new SaveManager(storage, 456).data;
  }

  function v38Blob(): Record<string, unknown> {
    const save = freshSave(1);
    save.gold = 321;
    save.collection = { 'bk-wolfqueen': 2 };
    save.collectionVariants = { 'bk-wolfqueen': { [variantKey(PLAIN_VARIANT)]: 2 } };
    return JSON.parse(JSON.stringify(save)) as Record<string, unknown>;
  }

  it('gives a v37 save the fresh record: only Guan Yu, no counts, no run, and nothing else changes', () => {
    const blob = v38Blob();
    delete blob.story;
    const migrated = load({ ...blob, version: 37 });
    expect(migrated.version).toBe(CURRENT_SAVE_VERSION);
    expect(migrated.story).toEqual(freshSave(0).story);
    expect(migrated.story.unlockedCharacterIds).toEqual(['guan-yu']);
    expect(migrated.gold).toBe(321);
    expect(migrated.collection).toEqual({ 'bk-wolfqueen': 2 });
  });

  it('ignores a story record on a pre-v38 save, since none could have been earned', () => {
    const blob = v38Blob();
    const migrated = load({
      ...blob,
      version: 37,
      story: { ...(blob.story as object), wins: { 'guan-yu': 5 }, claimedRewardKeys: ['x:act1:keep'] },
    });
    expect(migrated.story).toEqual(freshSave(0).story);
  });

  it('walks an ancient save all the way to the fresh record', () => {
    const migrated = load({ version: 1, createdAt: 5, gold: 9, collection: {}, decks: [], stats: {} });
    expect(migrated.version).toBe(CURRENT_SAVE_VERSION);
    expect(migrated.story).toEqual(freshSave(0).story);
  });

  it('normalizes a v38 save with no story record, or a malformed one, to the fresh record', () => {
    const missing = v38Blob();
    delete missing.story;
    expect(load(missing).story).toEqual(freshSave(0).story);
    expect(load({ ...v38Blob(), story: 'corrupt' }).story).toEqual(freshSave(0).story);
    expect(load({ ...v38Blob(), story: { activeRun: { runId: 7 } } }).story).toEqual(freshSave(0).story);
  });

  it('keeps a v38 story record across save and reload, normalized', () => {
    const blob = v38Blob();
    const story = {
      contentVersion: 1,
      activeRun: null,
      unlockedCharacterIds: ['guan-yu', 'persephone', 'persephone', 'not-a-heroine'],
      countedRuns: { 'guan-yu': 3 },
      wins: { 'guan-yu': 1 },
      claimedRewardKeys: ['run-a:act1:keep', 'run-a:act1:keep'],
      seenSceneIds: [],
      endless: { bestLoop: {}, daily: null },
    };
    const storage = fakeStorage();
    storage.raw.set('darlingblades.save.v1', JSON.stringify({ ...blob, story }));
    const first = new SaveManager(storage, 456);
    expect(first.data.story.unlockedCharacterIds).toEqual(['guan-yu', 'persephone']);
    expect(first.data.story.claimedRewardKeys).toEqual(['run-a:act1:keep']);
    expect(first.data.story.countedRuns).toEqual({ 'guan-yu': 3 });
    // A v38 record from before the map key flag reads as unseen: the key opens once.
    expect(first.data.story.seenMapKey).toBe(false);
    first.flush();
    expect(new SaveManager(storage, 789).data.story).toEqual(first.data.story);
  });

  it('keeps the map key seen across save and reload, in the same v38 record', () => {
    const storage = fakeStorage();
    const first = new SaveManager(storage, 456);
    expect(first.data.story.seenMapKey).toBe(false);
    first.data.story.seenMapKey = true;
    first.flush();
    const again = new SaveManager(storage, 789);
    expect(again.data.version).toBe(CURRENT_SAVE_VERSION);
    expect(again.data.story.seenMapKey).toBe(true);
  });

  it('carries the story record through a save code', () => {
    const save = freshSave(1);
    save.story.wins = { 'guan-yu': 2 };
    save.story.unlockedCharacterIds = ['guan-yu', 'persephone'];
    save.story.claimedRewardKeys = ['run-a:act1:keep'];
    const decoded = decode(encode(save));
    if (!decoded.ok) throw new Error(decoded.error.message);
    expect(decoded.save.story).toEqual(save.story);
    expect(decoded.preview.storySummary).toEqual({ charactersUnlocked: 2, actClears: 2, runInProgress: false });
  });
});

/**
 * The Classic / New sound style shares the v37 -> v38 step. Older saves keep
 * the sound they were hearing (Classic); a v38 save keeps its choice, and
 * anything else stored there reads as Classic rather than failing the load.
 */
describe('SaveData v38 migration (sound style)', () => {
  function load(blob: Record<string, unknown>): SaveData {
    const storage = fakeStorage();
    storage.raw.set('darlingblades.save.v1', JSON.stringify(blob));
    return new SaveManager(storage, 456).data;
  }
  function blobWith(version: number, soundStyle: unknown): Record<string, unknown> {
    const raw = JSON.parse(JSON.stringify(freshSave(1))) as Record<string, unknown> & { settings: Record<string, unknown> };
    raw.settings.soundStyle = soundStyle;
    return { ...raw, version };
  }

  it('starts a v37 save on Classic, whatever its blob carries', () => {
    expect(load(blobWith(37, 'new')).settings.soundStyle).toBe('classic');
  });

  it('keeps a v38 choice and reads garbage or a missing field as Classic', () => {
    expect(load(blobWith(38, 'new')).settings.soundStyle).toBe('new');
    expect(load(blobWith(38, 'loud')).settings.soundStyle).toBe('classic');
    expect(load(blobWith(38, undefined)).settings.soundStyle).toBe('classic');
  });

  it('survives a reload', () => {
    const storage = fakeStorage();
    const first = new SaveManager(storage, 456);
    first.data.settings.soundStyle = 'new';
    first.flush();
    expect(new SaveManager(storage, 456).data.settings.soundStyle).toBe('new');
  });
});

/** v39 counts Practice's Expert and Master duels apart from Hard's. */
describe('SaveData v39 migration (Expert and Master records)', () => {
  function load(blob: unknown): SaveData {
    const storage = fakeStorage();
    storage.raw.set('darlingblades.save.v1', JSON.stringify(blob));
    return new SaveManager(storage, 456).data;
  }

  it('keeps a v38 save\'s record, run and mark, and starts the new levels at zero', () => {
    const save = freshSave(1);
    const { easy, medium } = save.stats.byDifficulty;
    const blob = {
      ...save,
      version: 38,
      gold: 4321,
      stats: { ...save.stats, wins: 9, losses: 4, byDifficulty: { easy, medium, hard: { w: 9, l: 4 } } },
      settings: { ...save.settings, soundStyle: 'new' },
      openDuel: { mode: 'gauntlet', rung: 3, difficulty: 'hard' },
    };

    const migrated = load(blob);

    expect(migrated.version).toBe(CURRENT_SAVE_VERSION);
    expect(migrated.stats).toMatchObject({ wins: 9, losses: 4 });
    expect(migrated.stats.byDifficulty).toEqual({
      easy, medium, hard: { w: 9, l: 4 }, expert: { w: 0, l: 0 }, master: { w: 0, l: 0 },
    });
    expect(migrated.gold).toBe(4321);
    expect(migrated.settings.soundStyle).toBe('new');
    expect(migrated.openDuel).toEqual(blob.openDuel);
  });

  it('keeps Expert and Master counts across a reload', () => {
    const save = freshSave(1);
    save.stats.byDifficulty.expert = { w: 3, l: 5 };
    save.stats.byDifficulty.master = { w: 1, l: 7 };
    expect(load(save).stats.byDifficulty).toEqual(save.stats.byDifficulty);
  });
});

/** v40 gives the music its own level and a new player a pack for their first win. */
describe('SaveData v40 migration (music level, first-win pack)', () => {
  function load(blob: unknown): SaveData {
    const storage = fakeStorage();
    storage.raw.set('darlingblades.save.v1', JSON.stringify(blob));
    return new SaveManager(storage, 456).data;
  }
  const v39 = (wins: number): Record<string, unknown> => {
    const save = freshSave(1);
    const old: Record<string, unknown> = {
      ...save, version: 39, gold: 777, stats: { ...save.stats, wins }, settings: { ...save.settings, volume: 0.3, musicVolume: undefined },
    };
    delete old.firstWinPack;
    return old;
  };

  it('starts the music where the shared level was, and leaves the pack to players without a win', () => {
    const fresh = load(v39(0));
    expect(fresh.settings).toMatchObject({ volume: 0.3, musicVolume: 0.3 });
    expect(fresh.firstWinPack).toBe('locked');
    expect(load(v39(5)).firstWinPack).toBe('opened');
    expect(fresh.gold).toBe(777);
  });

  it('keeps both across a reload', () => {
    const save = freshSave(1);
    save.stats.wins = 1;
    save.firstWinPack = 'ready';
    save.settings.musicVolume = 0.1;
    expect(load(save)).toMatchObject({ firstWinPack: 'ready', settings: { volume: 0.8, musicVolume: 0.1 } });
  });
});

describe('SaveData v41 migration (Darling and set wins, card back finishes)', () => {
  function load(blob: unknown): SaveData {
    const storage = fakeStorage();
    storage.raw.set('darlingblades.save.v1', JSON.stringify(blob));
    return new SaveManager(storage, 456).data;
  }
  const BACK = CARD_BACKS[1].id;

  it('starts a v40 save with nothing counted, and keeps its gold, styles and Story wins', () => {
    const save = freshSave(1);
    const old = { ...save, version: 40, gold: 777, cosmetics: { owned: ['back-reward-gauntlet'] } } as Record<string, unknown>;
    delete old.deckWins;
    const story = { ...save.story, wins: { 'guan-yu': 2 } } as Record<string, unknown>;
    delete story.act2Wins;
    old.story = story;

    const migrated = load(old);
    expect(migrated.version).toBe(CURRENT_SAVE_VERSION);
    expect(migrated.gold).toBe(777);
    expect(migrated.deckWins).toEqual({ darlings: {}, sets: {} });
    expect(migrated.cosmetics).toEqual({ owned: ['back-reward-gauntlet'], finishes: [] });
    expect(migrated.story.act2Wins).toEqual({});
  });

  it('keeps wins, bought finishes and a deck\'s finish through a reload and a save code', () => {
    const save = freshSave(1);
    save.deckWins = { darlings: { 'tk-wei-caocao': 3 }, sets: { ragnarok: 4 } };
    save.cosmetics.finishes = [`${BACK}|void`];
    save.decks = [{ id: 'a', name: 'Alpha', cards: ['tk-wei-caocao'], cardBack: BACK, cardBackFinish: 'void' } as unknown as SaveData['decks'][number]];
    for (const kept of [load(save), decodedSave(encode(save))]) {
      expect(kept.deckWins).toEqual(save.deckWins);
      expect(kept.cosmetics.finishes).toEqual(save.cosmetics.finishes);
      expect(kept.decks[0]).toMatchObject({ cardBack: BACK, cardBackFinish: 'void' });
    }
  });

  it('drops counts, finishes and deck finishes it cannot read', () => {
    const save = freshSave(1) as unknown as Record<string, unknown>;
    save.deckWins = { darlings: { 'no-such-card': 2, 'tk-wei-caocao': -1 }, sets: { atlantis: 3, ragnarok: 1.5 } };
    save.cosmetics = { owned: [], finishes: [`${BACK}|gold`, 'no-such-back|void', 7, `${BACK}|void`, `${BACK}|void`] };
    save.decks = [{ id: 'a', name: 'Alpha', cards: ['tk-wei-caocao'], cardBackFinish: 'gold' }];
    const loaded = load(save);
    expect(loaded.deckWins).toEqual({ darlings: {}, sets: {} });
    expect(loaded.cosmetics.finishes).toEqual([`${BACK}|void`]);
    expect(loaded.decks[0].cardBackFinish).toBeNull();
  });
});

/** v42 gives earlier buyers of the four shop decks changed in 2.2 the cards those decks gained. */
describe('SaveData v42 migration (2.2 shop deck gifts)', () => {
  const CHANGED = [...THEME_DECKS, ...DARLINGS_PRECONS].filter((deck) => deck.id in SHOP_DECK_2_2_ADDS);

  function load(blob: unknown): SaveData {
    const storage = fakeStorage();
    storage.raw.set('darlingblades.save.v1', JSON.stringify(blob));
    return new SaveManager(storage, 456).data;
  }

  /** A v41 save that bought the deck before 2.2, so it holds none of the added cards. */
  function earlierBuyer(deck: (typeof CHANGED)[number]): SaveData {
    const save = freshSave(1);
    save.gold = 10_000;
    expect(buyThemeDeck(save, CARD_DB, deck)).toBe(true);
    for (const id of SHOP_DECK_2_2_ADDS[deck.id]) {
      delete save.collection[id];
      delete save.collectionVariants[id];
    }
    const owned = save.decks[0];
    owned.cards = owned.cards.filter((id) => !SHOP_DECK_2_2_ADDS[deck.id].includes(id));
    owned.variantPins = owned.cards.map(() => null);
    return { ...structuredClone(save), version: 41 } as unknown as SaveData;
  }

  it('covers all four changed decks', () => {
    expect(CHANGED).toHaveLength(Object.keys(SHOP_DECK_2_2_ADDS).length);
  });

  it.each(CHANGED.map((deck) => [deck.name, deck] as const))(
    '%s: an earlier buyer can build the new list, and their saved deck and gold are untouched',
    (_name, deck) => {
      const before = earlierBuyer(deck);
      expect(ownsEveryDeckCard(before, CARD_DB, deck)).toBe(false);

      const migrated = load(before);

      expect(migrated.version).toBe(CURRENT_SAVE_VERSION);
      expect(ownsEveryDeckCard(migrated, CARD_DB, deck)).toBe(true);
      expect(migrated.decks[0].cards).toEqual(before.decks[0].cards);
      expect(migrated.gold).toBe(before.gold);
    },
  );

  it('tops up instead of adding, and gifts only once', () => {
    const deck = CHANGED.find((entry) => entry.id === 'theme-ragnarok')!;
    const before = earlierBuyer(deck);
    before.collection['in-doom-bolt'] = 4;
    before.collectionVariants['in-doom-bolt'] = { [variantKey(PLAIN_VARIANT)]: 4 };
    const migrated = load(before);
    expect(migrated.collection['in-doom-bolt']).toBe(4);
    expect(migrated.collection['gk-nyx']).toBe(2);

    delete migrated.collection['gk-nyx'];
    delete migrated.collectionVariants['gk-nyx'];
    expect(load(migrated).collection['gk-nyx']).toBeUndefined();
  });

  it('gives nothing to a player who owns none of the four decks', () => {
    const save = freshSave(1);
    save.gold = 10_000;
    expect(buyThemeDeck(save, CARD_DB, THEME_DECKS.find((deck) => !(deck.id in SHOP_DECK_2_2_ADDS))!)).toBe(true);
    expect(load({ ...structuredClone(save), version: 41 }).collection).toEqual(save.collection);
  });
});
