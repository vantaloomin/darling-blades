import { describe, expect, it } from 'vitest';
import {
  activatedAbilitiesOf,
  manaValue,
  validateA16Def,
  validateChaptersDef,
  validateEmpowerDef,
  validateHauntlinkDef,
  validateHuntDef,
  validateManaActivatedDef,
  validateMarkTriggerDef,
  validateNineLivesDef,
  validatePreserveDef,
  validateProvokedDef,
  validateModalDef,
  validateRiteDef,
  validateRigDef,
  validateSalvageDef,
  validatePromoteDef,
  validateDownfallDef,
} from '../../src/engine/types';
import type { CardDef, EffectOp } from '../../src/engine/types';
import { ALL_CARDS, CARD_DB } from '../../src/data/catalog';
import { AXES } from '../../src/data/axes';
import { ARTIFACTS } from '../../src/data/cards/artifacts';
import { ARTHURIAN_COURT } from '../../src/data/cards/arthurian-court';
import { BEASTKIN } from '../../src/data/cards/beastkin';
import { CELTIC_FAE } from '../../src/data/cards/celtic-fae';
import { DUALS } from '../../src/data/cards/duals';
import { ENCHANTMENTS } from '../../src/data/cards/enchantments';
import { GOTHIC_MONSTERS } from '../../src/data/cards/gothic-monsters';
import { DARK_TALES } from '../../src/data/cards/dark-tales';
import { DARK_TALES_COMPANION } from '../../src/data/cards/dark-tales-companion';
import { YOKAI_NIGHTS } from '../../src/data/cards/yokai-nights';
import { GREEK } from '../../src/data/cards/greek';
import { INSTANTS } from '../../src/data/cards/instants';
import { LANDS } from '../../src/data/cards/lands';
import { RAGNAROK } from '../../src/data/cards/ragnarok';
import { SANDS_OF_THE_DUAT } from '../../src/data/cards/sands-of-the-duat';
import { STARBORNE } from '../../src/data/cards/starborne';
import { DROWNED_DEEP } from '../../src/data/cards/drowned-deep';
import { FIRST_DAWN } from '../../src/data/cards/first-dawn';
import { PEARLS } from '../../src/data/cards/pearls';
import { PEARLS_AND_PLUNDER } from '../../src/data/cards/pearls-and-plunder';
import { BRASS_COURT } from '../../src/data/cards/brass-court';
import { BROKEN_SKY } from '../../src/data/cards/broken-sky';
import { CORE_SET_2 } from '../../src/data/cards/core-set-2';
import { SORCERIES } from '../../src/data/cards/sorceries';
import { TK_JIN } from '../../src/data/cards/tk-jin';
import { TK_OTHER } from '../../src/data/cards/tk-other';
import { TK_SHU } from '../../src/data/cards/tk-shu';
import { TK_WEI } from '../../src/data/cards/tk-wei';
import { TK_WU } from '../../src/data/cards/tk-wu';
import { TOKENS } from '../../src/data/cards/tokens';
import { activatedCatalogErrors } from '../activatedFixture';

describe('catalog integrity', () => {
  it('has no invalid Empower, mark-trigger, chapter, Provoked, Hunt, attacking-target or If-it-survived definitions across ALL_CARDS', () => {
    for (const card of ALL_CARDS) {
      const errors = [
        ...validateEmpowerDef(card),
        ...validateMarkTriggerDef(card),
        ...validateChaptersDef(card),
        ...validateProvokedDef(card),
        ...validateHuntDef(card),
        ...validateA16Def(card),
        ...validateSalvageDef(card),
        ...validateRigDef(card),
        ...validatePromoteDef(card),
        ...validateDownfallDef(card),
      ];
      expect(errors, `${card.id} has invalid Starborne definition: ${errors.join('; ')}`).toEqual([]);
    }
  });

  it('rejects mark-event abilities that add marks and chaptered Retell cards', () => {
    const invalidMarkTrigger: CardDef = {
      id: 'invalid-mark-trigger',
      name: 'Invalid Mark Trigger',
      types: ['creature'],
      subtypes: [],
      colors: [],
      rarity: 'c',
      abilities: [{ when: 'gainsMark', ops: [{ op: 'addCounters', n: 1, to: 'self' }] }],
    };
    const invalidChapters: CardDef = {
      id: 'invalid-chapter-retell',
      name: 'Invalid Chapter Retell',
      types: ['ritual'],
      subtypes: [],
      colors: [],
      rarity: 'c',
      chapters: [[]],
      retell: { cost: { generic: 1, pips: {} } },
    };
    expect(validateMarkTriggerDef(invalidMarkTrigger)).toEqual(['gainsMark abilities cannot add marks']);
    expect(validateChaptersDef(invalidChapters)).toEqual(['Cards with chapters cannot carry Retell']);
  });

  it('has no invalid Hauntlink definitions', () => {
    for (const card of Object.values(CARD_DB)) {
      if (!card.hauntlink) continue;
      const errors = validateHauntlinkDef(card);
      expect(errors, `${card.id} has invalid Hauntlink: ${errors.join('; ')}`).toEqual([]);
    }
  });

  it('has no invalid Rite definitions', () => {
    for (const card of Object.values(CARD_DB)) {
      if (!card.rite) continue;
      const errors = validateRiteDef(card);
      expect(errors, `${card.id} has invalid Rite: ${errors.join('; ')}`).toEqual([]);
    }
  });

  it('has no invalid modal spells', () => {
    for (const card of Object.values(CARD_DB)) {
      const errors = validateModalDef(card);
      expect(errors, `${card.id} has an invalid modal: ${errors.join('; ')}`).toEqual([]);
    }
  });

  it('has no invalid Nine Lives, Preserve or activated definitions', () => {
    for (const card of Object.values(CARD_DB)) {
      const nineLivesErrors = validateNineLivesDef(card);
      expect(nineLivesErrors, `${card.id}: ${nineLivesErrors.join('; ')}`).toEqual([]);
      const preserveErrors = validatePreserveDef(card);
      expect(preserveErrors, `${card.id}: ${preserveErrors.join('; ')}`).toEqual([]);
      const activatedErrors = activatedCatalogErrors(card, CARD_DB);
      expect(activatedErrors, `${card.id}: ${activatedErrors.join('; ')}`).toEqual([]);
      // A1.5: the engine silently offers nothing for a card that fails this.
      const pumpErrors = validateManaActivatedDef(card);
      expect(pumpErrors, `${card.id}: ${pumpErrors.join('; ')}`).toEqual([]);
    }
  });

  it('statics only filter on declared tribal Axes', () => {
    // Governance rule from docs/plan-tribal-pass.md: a static's filter.subtype
    // may only name an Axis (src/data/axes.ts).
    for (const card of Object.values(CARD_DB)) {
      for (const ability of card.abilities ?? []) {
        const subtype = ability.static?.filter?.subtype;
        if (subtype === undefined) continue;
        // DC4, 2026-09-15: these three Plant-token anthems do not make Plant an Axis.
        // Keep both predicates: a token-only filter without Plant would buff every token.
        if (subtype === 'Plant' && ability.static?.filter?.token === true &&
          ['dd-kelp-cathedral', 'dd-marsh-road', 'dd-kelp-shade-elder'].includes(card.id)) continue;
        expect(AXES, `${card.id} static filters on non-Axis subtype '${subtype}'`).toContain(
          subtype,
        );
      }
    }
  });

  it('has no duplicate ids', () => {
    const seen = new Set<string>();
    for (const card of ALL_CARDS) {
      expect(seen.has(card.id), `duplicate id: ${card.id}`).toBe(false);
      seen.add(card.id);
    }
  });

  // One printing per set (owner rule, 2026-08-31): two names on one rules box
  // play identically, so inside a set every printing must differ in some rules
  // field. Only presentation may repeat. Ability and keyword order carry no
  // rules meaning, so they are compared as sets.
  it('no set prints the same card twice under two names', () => {
    const PRESENTATION = new Set(['id', 'name', 'rarity', 'artRef', 'displayTypeLine', 'set', 'token']);
    const canon = (value: unknown): unknown => {
      if (Array.isArray(value)) return value.map(canon);
      if (value === null || typeof value !== 'object') return value;
      return Object.fromEntries(Object.keys(value).sort()
        .filter((key) => (value as Record<string, unknown>)[key] !== undefined)
        .map((key) => [key, canon((value as Record<string, unknown>)[key])]));
    };
    const rulesKey = (card: CardDef): string => JSON.stringify(canon(Object.fromEntries(
      Object.entries(card).filter(([key]) => !PRESENTATION.has(key)).map(([key, value]) => [key,
        key === 'abilities' ? (value as unknown[]).map((a) => JSON.stringify(canon(a))).sort()
          : ['types', 'subtypes', 'supertypes', 'keywords'].includes(key) ? [...(value as string[])].sort() : value]),
    )));
    const seen = new Map<string, string>();
    for (const card of ALL_CARDS) {
      if (card.token || card.supertypes?.includes('basic')) continue;
      const key = `${card.set ?? 'base'}|${rulesKey(card)}`;
      expect(seen.get(key), `${card.name} reprints ${seen.get(key)} in ${card.set ?? 'base'}`).toBeUndefined();
      seen.set(key, card.name);
    }
  });

  it('ids follow the per-set prefix conventions', () => {
    const conventions: [readonly { id: string }[], string][] = [
      [TK_WEI, 'tk-wei-'],
      [TK_WU, 'tk-wu-'],
      [TK_SHU, 'tk-shu-'],
      [TK_JIN, 'tk-jin-'],
      [TK_OTHER, 'tk-other-'],
      [GREEK, 'gk-'],
      [BEASTKIN, 'bk-'],
      [RAGNAROK, 'rg-'],
      [CELTIC_FAE, 'cf-'],
      [ARTHURIAN_COURT, 'ac-'],
      [GOTHIC_MONSTERS, 'gm-'],
      [DARK_TALES, 'dt-'],
      [DARK_TALES_COMPANION, 'dt-'],
      [YOKAI_NIGHTS, 'yn-'],
      [SANDS_OF_THE_DUAT, 'sd-'],
      [STARBORNE, 'sb-'],
      [DROWNED_DEEP, 'dd-'],
      [FIRST_DAWN, 'fd'],
      [CORE_SET_2, 'cs2-'],
      [PEARLS_AND_PLUNDER, 'pp-'],
      [BRASS_COURT, 'bc-'],
      [BROKEN_SKY, 'bs-'],
      [PEARLS, 'tok-'],
      [INSTANTS, 'in-'],
      [SORCERIES, 'so-'],
      [ENCHANTMENTS, 'en-'],
      [ARTIFACTS, 'ar-'],
      [DUALS, 'ld-'],
      [LANDS, 'land-'],
      [TOKENS, 'tok-'],
    ];
    for (const [set, prefix] of conventions) {
      for (const card of set) {
        expect(card.id.startsWith(prefix), `${card.id} should start with ${prefix}`).toBe(true);
      }
    }
    // every catalog card belongs to exactly one of the listed sets
    const setSizes = conventions.reduce((n, [set]) => n + set.length, 0);
    expect(ALL_CARDS.length).toBe(setSizes);
  });

  it('every non-land, non-token card has a legal mana value (1-8; UR may break the bound up to 10)', () => {
    // Owner ruling 2026-08-29: UR cards may exceed MV 8, bounded by
    // LAND_RESERVE_SIZE (10) - with ten guaranteed lands an MV 9-10 card is
    // reliably castable off lands alone, and bound-breaking is part of the
    // UR chase identity (both directions). Companion rule: MV-9+ cards may
    // not carry Empower, or the additive ceiling could exceed what the land
    // reserve can ever pay.
    for (const card of ALL_CARDS) {
      if (card.types.includes('land') || card.token) continue;
      expect(card.cost, `${card.id} needs a cost`).toBeDefined();
      const mv = manaValue(card.cost);
      const cap = card.rarity === 'ur' ? 10 : 8;
      expect(mv, `${card.id} mana value ${mv}`).toBeGreaterThanOrEqual(1);
      expect(mv, `${card.id} mana value ${mv} (cap ${cap} for ${card.rarity})`).toBeLessThanOrEqual(cap);
      if (mv > 8) {
        expect(card.empower, `${card.id} is MV ${mv} and may not carry Empower`).toBeUndefined();
      }
    }
  });

  it('creature attack/defense stay within 0-10', () => {
    for (const card of ALL_CARDS) {
      if (!card.types.includes('creature')) continue;
      expect(card.attack, `${card.id} attack`).toBeGreaterThanOrEqual(0);
      expect(card.attack, `${card.id} attack`).toBeLessThanOrEqual(10);
      expect(card.defense, `${card.id} defense`).toBeGreaterThanOrEqual(0);
      expect(card.defense, `${card.id} defense`).toBeLessThanOrEqual(10);
    }
  });

  it('every createToken op references a tokens.ts card with token: true', () => {
    for (const card of ALL_CARDS) {
      for (const ability of card.abilities ?? []) {
        for (const op of ability.ops ?? []) {
          if (op.op !== 'createToken') continue;
          const tokenDef = CARD_DB[op.token];
          expect(tokenDef, `${card.id} references unknown token ${op.token}`).toBeDefined();
          expect(tokenDef.token, `${op.token} must have token: true`).toBe(true);
          expect(tokenDef.id.startsWith('tok-'), `${op.token} must live in tokens.ts`).toBe(true);
        }
      }
    }
  });

  it('basic lands carry the basic supertype', () => {
    for (const card of LANDS) {
      expect(card.supertypes, `${card.id} must be basic`).toEqual(['basic']);
    }
  });

  it('rarity mix (excluding basics and tokens) sits in the target bands', () => {
    const pool = ALL_CARDS.filter(
      (c) => !c.token && !(c.supertypes ?? []).includes('basic'),
    );
    const share = (rarity: string) =>
      pool.filter((c) => c.rarity === rarity).length / pool.length;
    // Measured catalog after Duat Wave D1: 323 c / 198 r / 48 sr / 35 ssr /
    // 27 ur over a 631-card collectible pool (51.2 / 31.4 / 7.6 / 5.5 /
    // 4.3 %). D1 adds 22 c / 23 r / 2 sr / 3 ssr / 2 ur.
    expect(share('c')).toBeGreaterThanOrEqual(0.45);
    expect(share('c')).toBeLessThanOrEqual(0.6);
    expect(share('r')).toBeGreaterThanOrEqual(0.25);
    expect(share('r')).toBeLessThanOrEqual(0.4);
    expect(share('sr')).toBeGreaterThanOrEqual(0.04);
    expect(share('sr')).toBeLessThanOrEqual(0.1);
    expect(share('ssr')).toBeGreaterThanOrEqual(0.03);
    expect(share('ssr')).toBeLessThanOrEqual(0.08);
    expect(share('ur')).toBeGreaterThanOrEqual(0.02);
    expect(share('ur')).toBeLessThanOrEqual(0.06);
  });

  it('every rarity tier has a non-empty booster-eligible pool (ur >= 4)', () => {
    // Same filter as PackOpener.packPool: non-token, non-basic, castable or land.
    const booster = ALL_CARDS.filter(
      (c) =>
        !c.token &&
        !(c.supertypes ?? []).includes('basic') &&
        (c.cost !== undefined || c.types.includes('land')),
    );
    for (const tier of ['c', 'r', 'sr', 'ssr', 'ur'] as const) {
      const n = booster.filter((c) => c.rarity === tier).length;
      expect(n, `booster pool for tier ${tier}`).toBeGreaterThan(0);
    }
    expect(
      booster.filter((c) => c.rarity === 'ur').length,
      'ur booster pool must support dupe-protected picks',
    ).toBeGreaterThanOrEqual(4);
  });

  it('has the W3.5b Base Set sweeper pass in the catalog totals', () => {
    const base = ALL_CARDS.filter(
      (card) => card.set === 'base' && !card.token && !(card.supertypes ?? []).includes('basic'),
    );
    // W5 adds Yang Huiyu (r) and Sable (sr): 207 -> 209; r 66 -> 67; sr 13 -> 14.
    // The 1.6 returning-mechanics sprinkle adds Echo's Refrain (c, Retell),
    // Roadside Shrine (c, Skim), Twin-Willow Sword Dancer (r, twinBlades),
    // and Persephone's Return (r, Quest): 209 -> 213; c 109 -> 111; r 67 -> 69.
    // Battle Fervor's 1.6 demotion moves one base card from rare to common.
    expect(base).toHaveLength(213);
    expect(Object.fromEntries(['c', 'r', 'sr', 'ssr', 'ur'].map((rarity) => [
      rarity,
      base.filter((card) => card.rarity === rarity).length,
    ]))).toEqual({ c: 112, r: 68, sr: 14, ssr: 11, ur: 8 });
  });

  it('stamps every expansion card with its set and every other collectible set:base', () => {
    for (const card of ALL_CARDS) {
      if (card.token) continue; // tokens are non-collectible; set is irrelevant
      if (card.id.startsWith('rg-')) {
        expect(card.set, `${card.id} should be set:ragnarok`).toBe('ragnarok');
      } else if (card.id.startsWith('cf-')) {
        expect(card.set, card.id + ' should be set:celtic-fae').toBe('celtic-fae');
      } else if (card.id.startsWith('ac-')) {
        expect(card.set, card.id + ' should be set:arthurian-court').toBe('arthurian-court');
      } else if (card.id.startsWith('gm-')) {
        expect(card.set, card.id + ' should be set:gothic-monsters').toBe('gothic-monsters');
      } else if (card.id.startsWith('dt-')) {
        expect(card.set, card.id + ' should be set:dark-tales').toBe('dark-tales');
      } else if (card.id.startsWith('yn-')) {
        expect(card.set, card.id + ' should be set:yokai-nights').toBe('yokai-nights');
      } else if (card.id.startsWith('sd-')) {
        expect(card.set, card.id + ' should be set:sands-of-the-duat').toBe('sands-of-the-duat');
      } else if (card.id.startsWith('sb-')) {
        expect(card.set, card.id + ' should be set:starborne').toBe('starborne');
      } else if (card.id.startsWith('dd-')) {
        expect(card.set, card.id + ' should be set:drowned-deep').toBe('drowned-deep');
      } else if (card.id.startsWith('fd')) {
        expect(card.set, card.id + ' should be set:first-dawn').toBe('first-dawn');
      } else if (card.id.startsWith('cs2-')) {
        expect(card.set, card.id + ' should be set:core-set-2').toBe('core-set-2');
      } else if (card.id.startsWith('pp-')) {
        expect(card.set, card.id + ' should be set:pearls-and-plunder').toBe('pearls-and-plunder');
      } else if (card.id.startsWith('bc-')) {
        expect(card.set, card.id + ' should be set:brass-court').toBe('brass-court');
      } else if (card.id.startsWith('bs-')) {
        expect(card.set, card.id + ' should be set:broken-sky').toBe('broken-sky');
      } else {
        expect(card.set ?? 'base', `${card.id} should be set:base`).toBe('base');
      }
    }
  });

  it('registers the 245-card Sands of the Duat Waves A through D3 pool', () => {
    // D1 appends 21 artifacts, 9 multicolor legends, and 22 mono-W cards.
    // The shipped multicolor slice already has SR3 and UR5 against the frame
    // column's SR2 and UR4, so the nine-card append was the non-negative
    // remainder: R8 and SSR1. D3 makes that reconciliation explicit by
    // moving Ra and War-Priestess to SSR before appending the final 58 cards.
    expect(SANDS_OF_THE_DUAT).toHaveLength(245);
    expect(Object.fromEntries(['c', 'r', 'sr', 'ssr', 'ur'].map((rarity) => [
      rarity,
      SANDS_OF_THE_DUAT.filter((card) => card.rarity === rarity).length,
    ]))).toEqual({ c: 122, r: 74, sr: 23, ssr: 16, ur: 10 });

    const count = (predicate: (card: (typeof SANDS_OF_THE_DUAT)[number]) => boolean) =>
      Object.fromEntries(['c', 'r', 'sr', 'ssr', 'ur'].map((rarity) => [
        rarity,
        SANDS_OF_THE_DUAT.filter((card) => predicate(card) && card.rarity === rarity).length,
      ]));
    expect(count((card) => card.types.some((type) => type === 'artifact'))).toEqual({ c: 10, r: 6, sr: 1, ssr: 1, ur: 1 });
    // Multicolour c went 0 -> 1 on 2026-08-29: sd-harvest-after-rain moved to
    // {1}{G}{U} under an owner-granted non-legendary multicolour exception
    // (growth+rain theme), leaving the mono-G column one short.
    expect(count((card) => card.colors.length > 1)).toEqual({ c: 1, r: 8, sr: 2, ssr: 5, ur: 4 });
    const mono = (color: string) => (card: (typeof SANDS_OF_THE_DUAT)[number]) =>
      !card.types.some((type) => type === 'artifact' || type === 'land') &&
      card.colors.length === 1 && card.colors[0] === color;
    for (const color of ['W', 'U', 'B', 'R', 'G']) {
      expect(SANDS_OF_THE_DUAT.filter(mono(color))).toHaveLength(color === 'W' ? 41 : color === 'G' ? 39 : 40);
      expect(count(mono(color))).toEqual(color === 'W'
        ? { c: 22, r: 12, sr: 4, ssr: 2, ur: 1 }
        : color === 'G'
          ? { c: 20, r: 12, sr: 4, ssr: 2, ur: 1 }
          : { c: 21, r: 12, sr: 4, ssr: 2, ur: 1 });
    }
  });

  it('the ragnarok set is a self-sufficient booster pool (ur >= 4, sr/ssr present)', () => {
    const rg = ALL_CARDS.filter((c) => c.set === 'ragnarok' && !c.token);
    const count = (r: string) => rg.filter((c) => c.rarity === r).length;
    expect(count('ur'), 'ragnarok ur pool must support dupe-protected picks').toBeGreaterThanOrEqual(4);
    expect(count('ssr')).toBeGreaterThanOrEqual(1);
    expect(count('sr')).toBeGreaterThanOrEqual(1);
  });

  it('the Gothic Monsters set has its specified 83-card rarity mix', () => {
    const gm = ALL_CARDS.filter(
      (c) => c.set === 'gothic-monsters' && !c.token && !(c.supertypes ?? []).includes('basic'),
    );
    // W5 adds the rare Porcelain Governess: 81 -> 82 and r 24 -> 25; the 1.6
    // sprinkle adds the common Retold by Candlelight (Retell): 82 -> 83.
    expect(gm.length).toBe(83);
    expect(Object.fromEntries(['c', 'r', 'sr', 'ssr', 'ur'].map((r) => [r, gm.filter((c) => c.rarity === r).length]))).toEqual({
      c: 42,
      r: 25,
      sr: 7,
      ssr: 5,
      ur: 4,
    });
  });

  it('every multicolor nonland card is legendary (owner-granted exceptions listed)', () => {
    // Owner rulings 2026-08-29: named non-legendary multicolour exceptions
    // where the dual identity IS the flavour (harvest-after-rain,
    // grave-rose-garden) or the ruled cost shape is multicolour at common
    // (orbital-cleansing {1}{W}{B}). Adding a name here is a ruling.
    const MULTICOLOR_EXCEPTIONS = new Set([
      'sd-harvest-after-rain', 'gm-grave-rose-garden', 'sb-orbital-cleansing',
      // DC3, 2026-09-15: the three Drowned Deep multicolour spells remain non-legendary.
      'dd-lightkeepers-oath', 'dd-watch-and-tide', 'dd-horror-garden',
      // First Dawn locked cut, 2026-09-29: the signposted pairs include
      // non-legendary creatures and two non-legendary Rituals.
      'fd-sky-riders-pact', 'fd-grave-fern-stalker', 'fd-ice-and-tar',
      'fd-fern-and-fire', 'fd-tusk-rage', 'fd-herd-guardian',
      'fd-tar-fossil-seeker', 'fd-sky-herder', 'fdc-scar-proud-initiate',
      'fd-stampede-long-grass', 'fd-blaze-horn-charge',
      // Core Set II's cut, 2026-10-10: the colour pairs carry non-legendary
      // creatures and spells (the overplan's pair signposts).
      ...CORE_SET_2.filter((card) => card.colors.length > 1 && !(card.supertypes ?? []).includes('legendary')).map((card) => card.id),
      // Pearls and Plunder's locked list, 2026-12-24: one signpost card for
      // six of its colour pairs.
      'pp-moon-tide-smuggler', 'pp-storm-chasing-sea-dragon', 'pp-honor-guard-of-the-coral-gate',
      'pp-ghost-orchid-of-ogygia', 'pp-signal-to-attack', 'pp-storm-in-a-glass-jar',
      // The Brass Court's locked list, 2026-12-26: signpost cards for its colour pairs.
      'bc-rag-market-reanimator', 'bc-racing-zeppelin-captain', 'bc-trial-by-exhibition', 'bc-walking-lighthouse',
      'bc-submarine-smuggler', 'bc-scrapyard-hydra', 'bc-dueling-clockmaker', 'bc-steam-plow', 'bc-botanical-balloonist',
      'bc-city-blackout', 'bc-machine-hall-riot', 'bc-feathered-encore', 'bc-parade-of-machines',
      // The Broken Sky's locked list, 2026-12-29: signpost cards for its colour pairs.
      'bs-magpies-over-the-capital', 'bs-lady-restored-to-rank', 'bs-lead-rider-of-the-prince-of-ye', 'bs-crane-rider-of-the-milky-way',
      'bs-peach-harvest',
    ]);
    for (const card of ALL_CARDS) {
      if (card.types.includes('land') || card.colors.length < 2) continue;
      if (MULTICOLOR_EXCEPTIONS.has(card.id)) continue;
      expect(
        (card.supertypes ?? []).includes('legendary'),
        `${card.id} is multicolor and must be legendary`,
      ).toBe(true);
    }
  });
  it('recall spells never target a player seat (a seat recall is a silent no-op)', () => {
    // Sea-Glass Knife class, user-reported 2026-08-01: four Dark Tales
    // recalls used what:'any', so noise-tier AIs could legally cast a bounce
    // at a face and the spell did nothing. Printed text says creature;
    // legality must match. Self-CREATURE bounce stays legal by design.
    for (const card of ALL_CARDS) {
      for (const ab of card.abilities ?? []) {
        if (!(ab.ops ?? []).some((op) => op.op === 'recall' && op.to === 'target')) continue;
        const specs = ab.targets ?? [];
        expect(specs.length, `${card.id} has a targeted recall with no target spec`).toBeGreaterThan(0);
        for (const spec of specs) {
          expect(
            spec.what !== 'any' && spec.what !== 'player',
            `${card.id} recall targets '${spec.what}' - a player seat recall no-ops`,
          ).toBe(true);
        }
      }
    }
  });
  it("prints a full fog only on a Charm, the one seam that can resolve in the opponent's combat", () => {
    // preventCombat sets fogThisTurn, and cleanup clears it at the end of the
    // turn it was set. Ritual bodies and Retell overrides, Duties (own main
    // phase only), quest chapters, own-turn triggers and the arrival of a
    // main-phase permanent all resolve on their controller's own turn, so a
    // fog there can only cancel its controller's own attack. A Charm's body,
    // its Empower rider and its graveyard casts keep Charm speed. The
    // single-creature preventCombatTo is not covered: on your own turn it
    // protects your attacker, a live effect. Widen this only for a seam that
    // can resolve before the opponent's combat damage.
    const fogIn = (ops: readonly EffectOp[] = []): boolean => ops.some((op) => op.op === 'preventCombat' ||
      (op.op === 'ifTargetMarked' && (fogIn(op.then) || fogIn(op.else))));
    const dead: string[] = [];
    for (const card of ALL_CARDS) {
      const charm = card.types.includes('charm');
      for (const ability of card.abilities ?? []) {
        if (fogIn(ability.ops) && !(charm && ability.when === 'spell')) dead.push(`${card.id}: ${ability.when}`);
      }
      activatedAbilitiesOf(card).forEach((duty, i) => {
        if (fogIn(duty.ops)) dead.push(`${card.id}: Duty ${i + 1}`);
      });
      if (!charm && fogIn(card.empower?.ops)) dead.push(`${card.id}: Empower`);
      if (!charm && fogIn(card.retell?.ops)) dead.push(`${card.id}: Retell`);
      (card.chapters ?? []).forEach((ops, i) => {
        if (fogIn(ops)) dead.push(`${card.id}: chapter ${i + 1}`);
      });
    }
    expect(dead, 'a fog in these seams can never protect its controller').toEqual([]);
  });
});
