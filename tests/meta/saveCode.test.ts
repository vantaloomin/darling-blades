import { createHash } from 'node:crypto';
import { deflateSync, strToU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { syncAchievements } from '../../src/meta/Achievements';
import { startDraftRun } from '../../src/meta/Limited';
import { decode, encode, MAX_DECODED_SAVE_BYTES, type SaveCodeDecodeResult } from '../../src/meta/SaveCode';
import { CURRENT_SAVE_VERSION, freshSave, SaveManager, UNREADABLE_SAVE_KEY, type SaveData } from '../../src/meta/SaveManager';
import { STATS_NOTICE_VERSION } from '../../src/meta/statsNotice';
import { parseVariantKey, variantKey } from '../../src/meta/variants';
import { GOLDEN_FRESH_SAVE_CODE } from './saveCode.fixtures';
import { CARD_DB } from '../../src/data/catalog';
import { chooseBoon, enterNode, legalNextNodes, startRun, storyBoonOffers } from '../../src/meta/story/StoryProgress';

const NOW = 1_700_000_000_000;

function currentFixture(): SaveData {
  const save = freshSave(NOW);
  save.gold = 777;
  save.collection = { 'bk-wolfqueen': 2, 'land-forest': 4 };
  save.collectionVariants = {
    'bk-wolfqueen': { 'white|none|false': 2 },
    'land-forest': { 'white|none|false': 4 },
  };
  save.decks = [{
    id: 'deck-1',
    name: 'Forest test',
    cards: ['bk-wolfqueen', 'land-forest'],
    heroCardId: null,
    landStyle: { 'land-forest': 'dark-tales' },
    format: 'constructed',
    darlingId: null,
    landReserve: null,
    variantPins: [null, null],
  }];
  save.activeDeckId = 'deck-1';
  save.stats.wins = 8;
  save.stats.losses = 3;
  save.gauntlet.bestRung = 6;
  save.gauntlet.completions = 1;
  save.replays = [replayFixture()];
  return save;
}

function replayFixture(): SaveData['replays'][number] {
  return {
    v: 2,
    dbStamp: '0.00000000',
    seed: 4815,
    decks: [['bk-wolfqueen'], ['land-forest']],
    context: {
      mode: 'practice',
      difficulty: 'easy',
      opponentId: null,
      opponentName: 'Training dummy',
      gauntletRung: null,
    },
    actions: [{ p: 0, a: { type: 'passStep' } }],
    result: 'win',
    endedAt: NOW + 1000,
    turns: 1,
  };
}

function fakeStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  return { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };
}

function migrated(raw: Record<string, unknown>): SaveData {
  return new SaveManager(fakeStorage(), NOW).migrate(raw, NOW);
}

function base64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64url');
}

function codeForPayload(payloadText: string, schemaVersion: number): string {
  const payload = base64Url(deflateSync(strToU8(payloadText)));
  const envelope = {
    magic: 'DBS1',
    codec: 'deflate-json-v1',
    schemaVersion,
    checksum: createHash('sha256').update(payload, 'utf8').digest('hex'),
    payload,
  };
  return `DBS1-${base64Url(strToU8(JSON.stringify(envelope)))}`;
}

function codeForRaw(raw: Record<string, unknown>): string {
  return codeForPayload(JSON.stringify(raw), raw.version as number);
}

function currentVersionFixture(version: number): Record<string, unknown> {
  const save = currentFixture() as unknown as Record<string, unknown>;
  save.version = version;
  if (version < 35) {
    delete (save.settings as Record<string, unknown>).shareAnonStats;
    delete (save.settings as Record<string, unknown>).statsNoticeVersion;
  }
  // v32 added the account-level style pair; v33 superseded it and v35 removed
  // it. A blob from that window still carries both keys on disk.
  if (version >= 32 && version < 35) save.cosmetics = { cardBack: null, playmat: null, owned: [] };
  if (version < 32) delete save.cosmetics;
  if (version < 27) delete save.deckRepairNoticeAck;
  if (version < 24) delete (save.settings as Record<string, unknown>).confirmNoBlock;
  if (version < 23) {
    const decks = save.decks as Array<Record<string, unknown>>;
    for (const deck of decks) {
      delete deck.format;
      delete deck.darlingId;
      delete deck.landReserve;
      delete deck.variantPins;
    }
  }
  if (version < 22) {
    const decks = save.decks as Array<Record<string, unknown>>;
    for (const deck of decks) delete deck.landStyle;
  }
  if (version < 21) {
    const decks = save.decks as Array<Record<string, unknown>>;
    for (const deck of decks) delete deck.landStyle;
  }
  if (version < 20) delete save.replays;
  if (version < 19) delete (save.limited as Record<string, unknown>).premiumWeek;
  if (version < 17) delete (save.limited as Record<string, unknown>).personaSeen;
  if (version < 16) {
    const limited = save.limited as Record<string, unknown>;
    limited.activeRun = null;
  }
  if (version < 15) {
    save.decks = [{ id: 'deck-1', name: 'Forest test', cards: ['bk-wolfqueen', 'land-forest'] }];
  }
  if (version < 14) delete save.limited;
  if (version < 13) delete save.daily;
  if (version < 12) {
    const gauntlet = save.gauntlet as Record<string, unknown>;
    delete gauntlet.clearStyles;
  }
  if (version < 11) delete save.achievements;
  if (version < 10) delete save.tutorialDone;
  if (version < 9) delete save.heroPortraitId;
  if (version < 8) delete (save.settings as Record<string, unknown>).keywordReminders;
  if (version < 7) delete (save.settings as Record<string, unknown>).confirmDestructive;
  if (version < 6) {
    delete save.heroCardId;
    (save.gauntlet as Record<string, unknown>).run = null;
  }
  if (version < 5) (save.settings as Record<string, unknown>).renderScale = 'auto';
  if (version < 4) {
    delete save.collectionVariants;
    save.settings = { volume: 0.5, animSpeed: 'fast' };
  }
  if (version < 3) delete (save.settings as Record<string, unknown>).musicOn;
  if (version < 2) delete save.gauntlet;
  if (version >= 4) {
    save.collectionVariants = { 'bk-wolfqueen': { 'white|none': 2 } };
  }
  return save;
}

function expectOk(result: SaveCodeDecodeResult): Extract<SaveCodeDecodeResult, { ok: true }> {
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(result.error.message);
  return result;
}

describe('SaveCode', () => {
  it('round-trips a normalized current save with deep equality', () => {
    const save = currentFixture();
    expect(save.version).toBe(CURRENT_SAVE_VERSION);
    const decoded = expectOk(decode(encode(save, { includeReplays: true })));
    expect(decoded.save).toEqual(migrated(save as unknown as Record<string, unknown>));
    expect(decoded.preview).toEqual({
      creationDate: NOW,
      collectionCount: 6,
      collectionDistinctCount: 2,
      gold: 777,
      deckCount: 1,
      progressSummary: { wins: 8, losses: 3, bestGauntletRung: 6, gauntletCompletions: 1 },
      storySummary: { charactersUnlocked: 1, actClears: 0, runInProgress: false },
      sourceSchemaVersion: CURRENT_SAVE_VERSION,
      replaysPresent: true,
    });
  });

  it('round-trips a Story Mode run in progress, so a save card carries the whole story record', () => {
    const save = currentFixture();
    const started = startRun(save.story, 'guan-yu', 4242, NOW);
    if (!started.ok) throw new Error(started.reason);
    expect(chooseBoon(save.story, CARD_DB, storyBoonOffers(4242).find((id) => id !== 'trim-two')!).ok).toBe(true);
    expect(enterNode(save.story, legalNextNodes(save.story)[0].id).ok).toBe(true);
    save.story.wins = { 'guan-yu': 1 };
    save.story.unlockedCharacterIds = ['guan-yu', 'persephone'];

    const decoded = expectOk(decode(encode(save)));

    expect(decoded.save.story).toEqual(save.story);
    expect(decoded.save.story.activeRun?.nodeId).toBe(save.story.activeRun?.nodeId);
    expect(decoded.preview.storySummary).toEqual({ charactersUnlocked: 2, actClears: 1, runInProgress: true });
  });

  it('round-trips a rule-invalid deck without pruning its cards or reserve', () => {
    const save = currentFixture();
    const cards = [...Array.from({ length: 49 }, () => 'bk-wolfqueen'), 'unknown-card-id'];
    const reserve = [
      'bk-wolfqueen',
      ...Array.from({ length: 6 }, () => 'ld-misty-palace-terrace'),
      'land-forest',
    ];
    save.decks[0] = {
      ...save.decks[0],
      format: 'warchest',
      cards,
      landReserve: reserve,
      variantPins: cards.map(() => null),
    };

    const decoded = expectOk(decode(encode(save)));

    expect(decoded.save.decks[0].cards).toEqual(cards);
    expect(decoded.save.decks[0].landReserve).toEqual(reserve);
    expect(decoded.save.activeDeckId).toBe('deck-1');
  });

  it('loads, migrates, syncs achievements and re-exports every historical SaveData version', () => {
    for (let version = 1; version <= CURRENT_SAVE_VERSION; version++) {
      const raw = currentVersionFixture(version);
      const decoded = expectOk(decode(codeForRaw(raw)));
      expect(decoded.preview.sourceSchemaVersion).toBe(version);
      expect(decoded.save).toEqual(migrated(raw));
      expect(decoded.save.version).toBe(CURRENT_SAVE_VERSION);
      const local = new SaveManager({
        getItem: () => JSON.stringify(raw),
        setItem: () => { throw new Error('A supported save should not need a recovery copy'); },
        removeItem: () => undefined,
      }, NOW);
      expect(local.loadStatus).toBe('ok');
      expect(local.data).toEqual(decoded.save);
      syncAchievements(local.data, CARD_DB);
      expect(expectOk(decode(encode(local.data, { includeReplays: true }))).save).toEqual(local.data);
    }
  });

  it('round-trips a live premium draft but rejects a missing picks or variants table', () => {
    const save = currentFixture();
    const run = startDraftRun(CARD_DB, 1234, NOW, { premium: true });
    save.limited.activeRun = run;
    expect(expectOk(decode(encode(save))).save.limited.activeRun).toEqual(run);
    for (const missing of ['picks', 'packVariants']) {
      const broken = { ...run, draft: { ...run.draft, [missing]: null } };
      const raw = { ...save, limited: { ...save.limited, activeRun: broken } };
      expect(decode(codeForRaw(raw))).toMatchObject({ ok: false, error: { kind: 'invalid' } });
    }
  });

  it('keeps a literal golden code stable', () => {
    const golden = expectOk(decode(GOLDEN_FRESH_SAVE_CODE));
    const regenerated = expectOk(decode(encode(freshSave(NOW))));
    // The golden code is a v22 blob, so it is a MIGRATED save. A migrated save
    // and a fresh one are identical again: neither has seen the anonymous-stats
    // notice (owner ruling 2026-09-17, every player is told). For one day the
    // first v35 draft made them differ on that field and this test had to
    // assert the asymmetry; it is back to a bare `toEqual`.
    expect(regenerated.save.settings.statsNoticeVersion).toBe(0);
    expect(golden.save.settings.statsNoticeVersion).toBe(0);
    expect(golden.save).toEqual(regenerated.save);
    expect(golden.preview).toEqual({ ...regenerated.preview, sourceSchemaVersion: 22 });
  });

  /**
   * The gate this bump owes: a code exported by the shipped v34 build imports
   * cleanly, arrives carrying the new preference, and leaves the two dead
   * account-level cosmetics fields behind.
   */
  it('decodes a v34 code into a valid v35 save with the preference and without the dead fields', () => {
    const raw = currentVersionFixture(34);
    expect((raw.settings as Record<string, unknown>).shareAnonStats).toBeUndefined();
    expect(raw.cosmetics).toEqual({ cardBack: null, playmat: null, owned: [] });

    const decoded = expectOk(decode(codeForRaw(raw)));

    expect(decoded.preview.sourceSchemaVersion).toBe(34);
    expect(decoded.save.version).toBe(CURRENT_SAVE_VERSION);
    expect(decoded.save.settings.shareAnonStats).toBe(true);
    expect(decoded.save.settings.statsNoticeVersion).toBe(0);
    expect(decoded.save.cosmetics).toEqual({ owned: [] });
    expect(Object.keys(decoded.save.cosmetics)).toEqual(['owned']);
    // The v34 payload's real content is untouched by the bump.
    expect(decoded.save.gold).toBe(777);
    expect(decoded.save.decks[0].landStyle).toEqual({ 'land-forest': 'dark-tales' });
  });

  it('re-exports an imported v34 code without losing the preference', () => {
    const imported = expectOk(decode(codeForRaw(currentVersionFixture(34)))).save;
    imported.settings.shareAnonStats = false;
    imported.settings.statsNoticeVersion = STATS_NOTICE_VERSION;

    const round = expectOk(decode(encode(imported))).save;

    expect(round.settings.shareAnonStats).toBe(false);
    expect(round.settings.statsNoticeVersion).toBe(STATS_NOTICE_VERSION);
  });

  it('rejects a corrupted checksum as a structured checksum error', () => {
    const code = encode(freshSave(NOW));
    const envelope = JSON.parse(Buffer.from(code.slice(5), 'base64url').toString('utf8')) as { checksum: string };
    envelope.checksum = `${envelope.checksum.slice(0, -1)}${envelope.checksum.endsWith('0') ? '1' : '0'}`;
    const corrupted = `DBS1-${Buffer.from(JSON.stringify(envelope), 'utf8').toString('base64url')}`;
    const result = decode(corrupted);
    expect(result).toEqual({
      ok: false,
      error: {
        kind: 'checksum-failed',
        message: 'This save code failed its integrity check. It may have been changed or damaged.',
      },
    });
  });

  it('rejects a truncated code before attempting the payload', () => {
    const result = decode(encode(freshSave(NOW)).slice(0, -1));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('truncated');
  });

  it('enforces the bounded decoded payload limit', () => {
    const raw = freshSave(NOW) as unknown as Record<string, unknown>;
    const collection: Record<string, number> = {};
    for (let i = 0; i < 100_000; i++) collection[`stress-${i}`] = 1;
    raw.collection = collection;
    const result = decode(codeForRaw(raw));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('oversized');
  });

  it('stops a high-ratio payload at the decoded byte limit', () => {
    const payloadText = JSON.stringify({ version: 22, padding: 'x'.repeat(MAX_DECODED_SAVE_BYTES) });
    const code = codeForPayload(payloadText, 22);
    expect(code.length).toBeLessThan(10_000);
    const result = decode(code);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('oversized');
  });

  it('rejects a migrated payload that contains only its version', () => {
    const result = decode(codeForRaw({ version: 22 }));
    expect(result).toEqual({
      ok: false,
      error: {
        kind: 'invalid',
        message: 'This save code does not contain an importable save profile.',
      },
    });
  });

  it('rejects a migrated payload with an incomplete collection profile', () => {
    const result = decode(codeForRaw({ version: 22, collection: {} }));
    expect(result).toEqual({
      ok: false,
      error: {
        kind: 'invalid',
        message: 'This save code does not contain an importable save profile.',
      },
    });
  });

  it.each([
    { stats: { wins: 3, losses: 2 } },
    { stats: { ...freshSave(0).stats, byDifficulty: { ...freshSave(0).stats.byDifficulty, hard: null } } },
    { limited: { ...freshSave(0).limited, history: [null] } },
    { limited: { ...freshSave(0).limited, activeRun: { mode: 'draft' } } },
    { decks: [{ id: 'deck-1', name: 'Forest test' }] },
    { decks: null },
    { gauntlet: { ...freshSave(0).gauntlet, run: { rung: 2, startedAt: 123 } } },
    { gauntlet: { ...freshSave(0).gauntlet, clearStyles: {} } },
    { daily: { ...freshSave(0).daily, streak: null } },
  ])('keeps a damaged profile out of startup and import while retaining its original data (%#)', (damage) => {
    const raw = { ...currentFixture(), ...damage };
    expect(decode(codeForRaw(raw))).toMatchObject({ ok: false, error: { kind: 'invalid' } });

    const original = JSON.stringify(raw);
    const slots = new Map([['darlingblades.save.v1', original]]);
    const manager = new SaveManager({
      getItem: (key) => slots.get(key) ?? null,
      setItem: (key, value) => slots.set(key, value),
      removeItem: (key) => slots.delete(key),
    }, NOW);
    expect(manager.loadStatus).toBe('recovered');
    manager.flush();
    expect(slots.get(UNREADABLE_SAVE_KEY)).toBe(original);
  });

  it('rejects deeply nested payloads without overflowing the stack', () => {
    const depth = 3000;
    const nestedJson = `${'{"child":'.repeat(depth)}{}${'}'.repeat(depth)}`;
    const result = decode(codeForPayload(`{"version":22,"nested":${nestedJson}}`, 22));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('invalid');
  });

  it('rejects mismatched inner and envelope schema metadata', () => {
    const result = decode(codeForPayload(JSON.stringify({ version: 22 }), 21));
    expect(result).toEqual({
      ok: false,
      error: {
        kind: 'invalid',
        message: 'This save code has mismatched schema metadata.',
      },
    });
  });

  it('refuses a future schema before accepting its payload', () => {
    const raw = { ...freshSave(NOW), version: CURRENT_SAVE_VERSION + 1 } as unknown as Record<string, unknown>;
    const result = decode(codeForRaw(raw));
    expect(result).toEqual({
      ok: false,
      error: {
        kind: 'future-version',
        message: 'This save code was created by a newer version of Darling Blades.',
      },
    });
  });

  it('classifies malformed JSON separately from a checksum failure', () => {
    const result = decode(codeForPayload('{"version":22', 22));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('malformed-json');
  });

  it('rejects prototype-pollution-shaped input without touching Object.prototype', () => {
    const raw = JSON.parse(JSON.stringify(freshSave(NOW))) as Record<string, unknown>;
    raw.collection = JSON.parse('{"__proto__":{"polluted":"yes"}}') as Record<string, unknown>;
    const before = (Object.prototype as Record<string, unknown>).polluted;
    const result = decode(codeForRaw(raw));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('prototype-pollution-shaped');
    expect((Object.prototype as Record<string, unknown>).polluted).toBe(before);
    expect(Object.prototype).not.toHaveProperty('polluted');
  });

  it('normalizes noncanonical variant keys through SaveManager migration', () => {
    const raw = currentVersionFixture(20);
    const decoded = expectOk(decode(codeForRaw(raw)));
    const variants = decoded.save.collectionVariants['bk-wolfqueen'];
    expect(variants).toEqual({ [variantKey(parseVariantKey('white|none'))]: 2 });
  });

  it('excludes replays by default and includes them only when requested', () => {
    const save = currentFixture();
    const omitted = expectOk(decode(encode(save)));
    const included = expectOk(decode(encode(save, { includeReplays: true })));
    expect(omitted.save.replays).toEqual([]);
    expect(omitted.preview.replaysPresent).toBe(false);
    expect(included.save.replays).toEqual(save.replays);
    expect(included.preview.replaysPresent).toBe(true);
  });

  it('decodes the same code idempotently', () => {
    const code = encode(currentFixture(), { includeReplays: true });
    expect(decode(code)).toEqual(decode(code));
  });
});
