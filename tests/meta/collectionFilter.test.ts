import { describe, expect, it } from 'vitest';
import type { CardDef } from '../../src/engine/types';
import {
  applyFilters,
  clampPage,
  collectionCompletion,
  collectiblePool,
  COST_CAP,
  costChoiceLabel,
  costChoices,
  defaultFilterState,
  matchesSearch,
  nextSortMode,
  ownedVariantEntries,
  pageCount,
  pageSlice,
  specialVariantCount,
  toggleChoice,
  variantLabel,
  type CollectionFilterState,
} from '../../src/meta/collectionFilter';
import { freshSave, type SaveData } from '../../src/meta/SaveManager';
import { PLAIN_VARIANT, variantKey } from '../../src/meta/variants';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function card(id: string, over: Partial<CardDef> = {}): CardDef {
  return {
    id,
    name: id,
    types: ['creature'],
    subtypes: [],
    colors: ['G'],
    rarity: 'c',
    cost: { generic: 1, pips: { G: 1 } },
    attack: 1,
    defense: 1,
    ...over,
  };
}

const POOL: CardDef[] = [
  card('g_bear', { name: 'Bear' }), // G creature, c, mv2
  card('g_giant', { name: 'Giant', cost: { generic: 3, pips: { G: 1 } }, rarity: 'r' }), // mv4
  card('w_knight', { name: 'Knight', colors: ['W'], cost: { generic: 1, pips: { W: 1 } } }),
  card('u_bolt', { name: 'Bolt', types: ['charm'], colors: ['U'], cost: { generic: 0, pips: { U: 1 } }, attack: undefined, defense: undefined, rarity: 'sr' }), // mv1
  card('b_rite', { name: 'Rite', types: ['ritual'], colors: ['B'], cost: { generic: 2, pips: { B: 1 } }, attack: undefined, defense: undefined, rarity: 'ur' }), // mv3
  card('gw_aura', { name: 'Aura', types: ['enchantment'], colors: ['G', 'W'], cost: { generic: 0, pips: { G: 1, W: 1 } }, attack: undefined, defense: undefined, rarity: 'ssr' }), // mv2
  card('dual_land', {
    name: 'Grove',
    types: ['land'],
    colors: [],
    cost: undefined,
    attack: undefined,
    defense: undefined,
    manaAbility: ['G', 'W'],
    rarity: 'r',
  }), // mv0
];

function saveWith(collection: Record<string, number>): SaveData {
  const save = freshSave(0);
  save.collection = { ...collection };
  return save;
}

// ---------------------------------------------------------------------------

describe('collectiblePool', () => {
  it('excludes tokens and basic lands', () => {
    const all = [
      ...POOL,
      card('tok', { token: true }),
      card('forest', { types: ['land'], supertypes: ['basic'], cost: undefined }),
    ];
    expect(collectiblePool(all).map((d) => d.id)).toEqual(POOL.map((d) => d.id));
  });
});

describe('applyFilters facets', () => {
  const save = saveWith({ g_bear: 2, u_bolt: 1 });
  const state = (over: Partial<CollectionFilterState>): CollectionFilterState => ({
    ...defaultFilterState(),
    ...over,
  });

  it('default state returns the whole pool (rarity-sorted)', () => {
    expect(applyFilters(POOL, defaultFilterState(), save)).toHaveLength(POOL.length);
  });

  it('one ticked color matches every card that has it, multicolor included', () => {
    const w = applyFilters(POOL, state({ colors: ['W'] }), save).map((d) => d.id);
    expect(w.sort()).toEqual(['gw_aura', 'w_knight']);
  });

  it('several ticked colors, including: a card needs only one of them', () => {
    const ids = applyFilters(POOL, state({ colors: ['W', 'U'] }), save).map((d) => d.id);
    expect(ids.sort()).toEqual(['gw_aura', 'u_bolt', 'w_knight']);
  });

  it('several ticked colors, only these: a card with an unticked color is left out', () => {
    const only = (colors: CollectionFilterState['colors']): string[] =>
      applyFilters(POOL, state({ colors, colorMode: 'only' }), save).map((d) => d.id).sort();
    // The green-white Aura has green, which is not ticked.
    expect(only(['W', 'U'])).toEqual(['u_bolt', 'w_knight']);
    // With both of its colors ticked it comes back, beside the one-color cards.
    expect(only(['G', 'W'])).toEqual(['g_bear', 'g_giant', 'gw_aura', 'w_knight']);
  });

  it('Colorless is its own choice: colorless cards show only when it is ticked', () => {
    const relic = card('relic', { name: 'Relic', types: ['artifact'], colors: [], cost: { generic: 2, pips: {} }, attack: undefined, defense: undefined });
    const pool = [...POOL, relic];
    const ids = (over: Partial<CollectionFilterState>): string[] =>
      applyFilters(pool, state(over), save).map((d) => d.id).sort();
    expect(ids({ colors: ['C'] })).toEqual(['dual_land', 'relic']);
    expect(ids({ colors: ['U'], colorMode: 'only' })).toEqual(['u_bolt']);
    expect(ids({ colors: ['U', 'C'], colorMode: 'only' })).toEqual(['dual_land', 'relic', 'u_bolt']);
    expect(ids({ colors: ['U', 'C'] })).toEqual(['dual_land', 'relic', 'u_bolt']);
  });

  it('the color facet goes by the card color, not the pips in its cost', () => {
    const egg = card('egg', { name: 'Egg', types: ['artifact'], colors: ['G'], cost: { generic: 1, pips: {} } });
    expect(applyFilters([egg], state({ colors: ['G'], colorMode: 'only' }), save)).toEqual([egg]);
    expect(applyFilters([egg], state({ colors: ['C'] }), save)).toEqual([]);
  });

  it('type facet: one tick, or several for any of them', () => {
    expect(applyFilters(POOL, state({ types: ['charm'] }), save).map((d) => d.id)).toEqual([
      'u_bolt',
    ]);
    expect(applyFilters(POOL, state({ types: ['land'] }), save).map((d) => d.id)).toEqual([
      'dual_land',
    ]);
    const two = applyFilters(POOL, state({ types: ['charm', 'ritual'] }), save).map((d) => d.id);
    expect(two.sort()).toEqual(['b_rite', 'u_bolt']);
  });

  it('rarity facet: one tick, or several for any of them', () => {
    const r = applyFilters(POOL, state({ rarities: ['r'] }), save).map((d) => d.id);
    expect(r.sort()).toEqual(['dual_land', 'g_giant']);
    const two = applyFilters(POOL, state({ rarities: ['sr', 'ur'] }), save).map((d) => d.id);
    expect(two.sort()).toEqual(['b_rite', 'u_bolt']);
  });

  it('cost facet matches the mana value, and several ticks match any of them', () => {
    const ids = (costs: number[]): string[] => applyFilters(POOL, state({ costs }), save).map((d) => d.id).sort();
    expect(ids([2])).toEqual(['g_bear', 'gw_aura', 'w_knight']);
    expect(ids([1, 4])).toEqual(['g_giant', 'u_bolt']);
  });

  it('a land has no cost, so any ticked cost leaves it out', () => {
    for (const cost of costChoices(POOL)) {
      expect(applyFilters(POOL, state({ costs: [cost] }), save).map((d) => d.id)).not.toContain('dual_land');
    }
  });

  it('the top cost tick takes that cost and everything above it', () => {
    const seven = card('seven', { cost: { generic: 6, pips: { G: 1 } } });
    const ten = card('ten', { cost: { generic: 8, pips: { G: 2 } } });
    const six = card('six', { cost: { generic: 5, pips: { G: 1 } } });
    const ids = applyFilters([six, seven, ten], state({ costs: [COST_CAP] }), save).map((d) => d.id);
    expect(ids.sort()).toEqual(['seven', 'ten']);
    expect(costChoiceLabel(COST_CAP)).toBe('7+');
  });

  it('every costed card falls under exactly one cost choice', () => {
    const free = card('free', { cost: { generic: 0, pips: {} } });
    const pool = [...POOL, free, card('ten', { cost: { generic: 8, pips: { G: 2 } } })];
    const choices = costChoices(pool);
    for (const d of pool.filter((c) => c.cost !== undefined)) {
      const hits = choices.filter((cost) => applyFilters([d], state({ costs: [cost] }), save).length === 1);
      expect(hits, d.id).toHaveLength(1);
    }
    // A zero only shows while some card costs nothing.
    expect(costChoices(POOL)[0]).toBe(1);
    expect(choices[0]).toBe(0);
  });

  it('toggleChoice ticks a choice and unticks it again', () => {
    const picked: number[] = [];
    toggleChoice(picked, 2);
    toggleChoice(picked, 3);
    expect(picked).toEqual([2, 3]);
    toggleChoice(picked, 2);
    expect(picked).toEqual([3]);
  });

  it('owned facet', () => {
    const owned = applyFilters(POOL, state({ ownedOnly: true }), save).map((d) => d.id);
    expect(owned.sort()).toEqual(['g_bear', 'u_bolt']);
  });

  it('facets combine with AND', () => {
    expect(
      applyFilters(POOL, state({ colors: ['G'], types: ['creature'], costs: [2], ownedOnly: true }), save).map(
        (d) => d.id,
      ),
    ).toEqual(['g_bear']);
  });

  it('a facet combination can be empty', () => {
    expect(applyFilters(POOL, state({ colors: ['U'], types: ['land'] }), save)).toEqual([]);
    expect(applyFilters(POOL, state({ rarities: ['ur'], ownedOnly: true }), save)).toEqual([]);
  });

  it('does not mutate the input array', () => {
    const before = POOL.map((d) => d.id);
    applyFilters(POOL, state({ sort: 'name' }), save);
    expect(POOL.map((d) => d.id)).toEqual(before);
  });
});

describe('search facet (F8)', () => {
  const save = freshSave(0);
  const pool: CardDef[] = [
    card('bear', { name: 'Wildwood Bear', subtypes: ['Beastkin'] }),
    card('drake', { name: 'Storm Drake', subtypes: ['Dragon'], keywords: ['skyborne'] }),
    card('bolt', { name: 'Lightning Bolt', types: ['charm'], subtypes: [] }),
  ];
  const st = (search: string): CollectionFilterState => ({ ...defaultFilterState(), search });

  it("an empty (or whitespace) query matches everything", () => {
    expect(applyFilters(pool, st(''), save)).toHaveLength(3);
    expect(matchesSearch(pool[0], '   ')).toBe(true);
  });

  it('matches the card name, case-insensitively', () => {
    expect(applyFilters(pool, st('storm'), save).map((d) => d.id)).toEqual(['drake']);
    expect(applyFilters(pool, st('BOLT'), save).map((d) => d.id)).toEqual(['bolt']);
  });

  it('matches card type and subtype', () => {
    expect(applyFilters(pool, st('charm'), save).map((d) => d.id)).toEqual(['bolt']);
    expect(applyFilters(pool, st('beast'), save).map((d) => d.id)).toEqual(['bear']);
  });

  it('matches keyword enum values (sky → skyborne)', () => {
    expect(applyFilters(pool, st('sky'), save).map((d) => d.id)).toEqual(['drake']);
  });

  /**
   * Regression, user report 2026-08-24: multi-word terms were unfindable
   * because search only ever saw the camelCase enum key. "Twin Blades" missed
   * `twinBlades` on the space, and mechanics that are not keywords at all
   * (Nine Lives, Preserve, Retell, Hauntlink, Rite) had nothing to match.
   */
  it('matches the printed spelling of multi-word keywords', () => {
    const twin = card('duelist', { name: 'Paired Duelist', keywords: ['twinBlades'] });
    expect(matchesSearch(twin, 'Twin Blades')).toBe(true);
    expect(matchesSearch(twin, 'twin blades')).toBe(true);
    expect(matchesSearch(twin, 'Warding Gaze')).toBe(false);
  });

  it('matches named mechanics that are not keywords', () => {
    const cat = card('cat', { name: 'Alley Cat', nineLives: true });
    expect(matchesSearch(cat, 'Nine Lives')).toBe(true);
    expect(matchesSearch(cat, 'nine lives')).toBe(true);
    // Nine Lives returns the creature with a +1/+1 mark, so Mark finds it too.
    expect(matchesSearch(cat, 'Mark')).toBe(true);

    const relic = card('relic', { name: 'Bound Relic', hauntlink: { cost: { generic: 2, pips: {} }, linked: { p: 1 } } });
    expect(matchesSearch(relic, 'Hauntlink')).toBe(true);
    expect(matchesSearch(relic, 'Nine Lives')).toBe(false);
  });

  it('finds a card that only reads Marks by Mark, and a Propagate payoff by Propagate', () => {
    const anthem = card('anthem', {
      name: 'Star Matriarch',
      abilities: [{ when: 'static', static: { scope: 'filter', filter: { other: true, marked: true }, p: 1, t: 1 } }],
    });
    const payoff = card('payoff', {
      name: 'Void Comet',
      abilities: [{ when: 'propagated', ops: [{ op: 'draw', n: 1 }] }],
    });
    expect(matchesSearch(anthem, 'Mark')).toBe(true);
    expect(matchesSearch(payoff, 'Propagate')).toBe(true);
    expect(matchesSearch(anthem, 'Propagate')).toBe(false);
  });

  it('matches keywords a card only grants', () => {
    const anthem = card('anthem', {
      name: 'Sky Standard',
      keywords: [],
      abilities: [{ when: 'static', static: { scope: 'filter', grantKeywords: ['skyborne'] } }],
    });
    expect(matchesSearch(anthem, 'Skyborne')).toBe(true);
  });

  it('combines with other facets (AND) and can be empty', () => {
    expect(applyFilters(pool, { ...defaultFilterState(), search: 'dragon', colors: ['G'] }, save).map((d) => d.id)).toEqual([
      'drake',
    ]);
    expect(applyFilters(pool, st('nonexistentquery'), save)).toEqual([]);
  });
});

describe('set facet', () => {
  const save = freshSave(0);
  const pool: CardDef[] = [
    card('base_a'), // no set field → treated as base
    card('base_b', { set: 'base' }),
    card('rg_a', { set: 'ragnarok' }),
    card('rg_b', { set: 'ragnarok' }),
    card('gm_a', { set: 'gothic-monsters' }),
  ];
  const st = (set: CollectionFilterState['set']): CollectionFilterState => ({
    ...defaultFilterState(),
    set,
  });

  it("default 'all' returns every set", () => {
    expect(defaultFilterState().set).toBe('all');
    expect(applyFilters(pool, st('all'), save)).toHaveLength(5);
  });

  it("'ragnarok' returns only expansion cards", () => {
    expect(applyFilters(pool, st('ragnarok'), save).map((d) => d.id).sort()).toEqual([
      'rg_a',
      'rg_b',
    ]);
  });

  it("'base' excludes ragnarok and treats an absent set as base", () => {
    expect(applyFilters(pool, st('base'), save).map((d) => d.id).sort()).toEqual([
      'base_a',
      'base_b',
    ]);
  });

  it("'gothic-monsters' returns only Gothic Monsters cards", () => {
    expect(applyFilters(pool, st('gothic-monsters'), save).map((d) => d.id)).toEqual(['gm_a']);
  });
});

describe('sorting', () => {
  const save = freshSave(0);

  it('rarity sort: tier desc, then mana value, then name', () => {
    const ids = applyFilters(POOL, { ...defaultFilterState(), sort: 'rarity' }, save).map(
      (d) => d.id,
    );
    expect(ids).toEqual([
      'b_rite', // ur
      'gw_aura', // ssr
      'u_bolt', // sr
      'dual_land', // r, mv0
      'g_giant', // r, mv4
      'g_bear', // c, mv2 'Bear'
      'w_knight', // c, mv2 'Knight'
    ]);
  });

  it('mana sort: lands (no cost) lead at mv 0, names break ties', () => {
    const ids = applyFilters(POOL, { ...defaultFilterState(), sort: 'mana' }, save).map(
      (d) => d.id,
    );
    expect(ids).toEqual([
      'dual_land', // 0
      'u_bolt', // 1
      'gw_aura', // 2 'Aura'
      'g_bear', // 2 'Bear'
      'w_knight', // 2 'Knight'
      'b_rite', // 3
      'g_giant', // 4
    ]);
  });

  it('name sort is alphabetical with a deterministic id tiebreak', () => {
    const twins = [card('b_twin', { name: 'Twin' }), card('a_twin', { name: 'Twin' })];
    const ids = applyFilters(twins, { ...defaultFilterState(), sort: 'name' }, save).map(
      (d) => d.id,
    );
    expect(ids).toEqual(['a_twin', 'b_twin']);
  });

  it('sort mode cycles rarity → mana → name → rarity', () => {
    expect(nextSortMode('rarity')).toBe('mana');
    expect(nextSortMode('mana')).toBe('name');
    expect(nextSortMode('name')).toBe('rarity');
  });
});

describe('paging', () => {
  it('pageCount never reports zero pages', () => {
    expect(pageCount(0, 12)).toBe(1);
    expect(pageCount(1, 12)).toBe(1);
    expect(pageCount(12, 12)).toBe(1);
    expect(pageCount(13, 12)).toBe(2);
    expect(pageCount(200, 12)).toBe(17);
  });

  it('clampPage keeps the index in range as the pool shrinks', () => {
    expect(clampPage(5, 200, 12)).toBe(5);
    expect(clampPage(16, 200, 12)).toBe(16);
    expect(clampPage(17, 200, 12)).toBe(16);
    expect(clampPage(5, 3, 12)).toBe(0);
    expect(clampPage(-1, 200, 12)).toBe(0);
    expect(clampPage(3, 0, 12)).toBe(0);
  });

  it('pageSlice returns full and trailing partial pages', () => {
    const items = Array.from({ length: 15 }, (_, i) => i);
    expect(pageSlice(items, 0, 12)).toEqual(items.slice(0, 12));
    expect(pageSlice(items, 1, 12)).toEqual([12, 13, 14]);
    expect(pageSlice(items, 2, 12)).toEqual([]);
  });
});

describe('variant summaries', () => {
  it('specialVariantCount ignores plain and legacy copies', () => {
    const save = saveWith({ a: 3 }); // legacy aggregate, no variant record → plain
    expect(specialVariantCount(save, 'a')).toBe(0);

    save.collectionVariants.a = {
      [variantKey(PLAIN_VARIANT)]: 2,
      [variantKey({ frame: 'gold', holo: 'none', fullArt: false })]: 1,
      [variantKey({ frame: 'white', holo: 'shiny', fullArt: false })]: 2,
    };
    expect(specialVariantCount(save, 'a')).toBe(3);
    expect(specialVariantCount(save, 'missing')).toBe(0);
  });

  it('ownedVariantEntries sorts most-special first and synthesizes plain for legacy saves', () => {
    const save = saveWith({ a: 4, b: 2 });
    save.collectionVariants.a = {
      [variantKey(PLAIN_VARIANT)]: 2,
      [variantKey({ frame: 'black', holo: 'void', fullArt: false })]: 1,
      [variantKey({ frame: 'white', holo: 'shiny', fullArt: false })]: 1,
    };
    const entries = ownedVariantEntries(save, 'a');
    expect(entries.map((e) => variantKey(e.variant))).toEqual([
      'black|void|standard',
      'white|shiny|standard',
      'white|none|standard',
    ]);
    expect(entries.map((e) => e.count)).toEqual([1, 1, 2]);

    // card b has no variant record → one synthetic plain entry with the aggregate
    expect(ownedVariantEntries(save, 'b')).toEqual([{ variant: PLAIN_VARIANT, count: 2 }]);
    // unowned card → nothing
    expect(ownedVariantEntries(save, 'zzz')).toEqual([]);
  });

  it('variantLabel names both axes, either alone, and plain as Standard', () => {
    expect(variantLabel(PLAIN_VARIANT)).toBe('Standard');
    expect(variantLabel({ frame: 'gold', holo: 'void', fullArt: false })).toBe('Gold Frame · Void');
    expect(variantLabel({ frame: 'black', holo: 'none', fullArt: false })).toBe('Black Frame');
    expect(variantLabel({ frame: 'white', holo: 'pearlescent', fullArt: false })).toBe('Pearlescent');
    expect(variantLabel({ frame: 'white', holo: 'none', fullArt: true })).toBe('Full Art');
  });
});

describe('collectionCompletion', () => {
  it('summarizes owned cards by total, color, rarity, and variant chase counts', () => {
    const save = saveWith({ g_bear: 1, w_knight: 1, gw_aura: 2, dual_land: 1 });
    save.collectionVariants.g_bear = {
      [variantKey(PLAIN_VARIANT)]: 1,
      [variantKey({ frame: 'black', holo: 'none', fullArt: false })]: 1,
    };
    save.collectionVariants.gw_aura = {
      [variantKey({ frame: 'gold', holo: 'void', fullArt: false })]: 2,
    };

    const summary = collectionCompletion(POOL, save);

    expect(summary.total).toBe(POOL.length);
    expect(summary.owned).toBe(4);
    expect(summary.percent).toBeCloseTo(4 / POOL.length, 10);
    expect(summary.byColor.find((row) => row.key === 'G')).toMatchObject({
      owned: 2, // g_bear + gw_aura
      total: 3,
    });
    expect(summary.byColor.find((row) => row.key === 'W')).toMatchObject({
      owned: 2, // w_knight + gw_aura
      total: 2,
    });
    expect(summary.byRarity.find((row) => row.key === 'ssr')).toMatchObject({
      owned: 1,
      total: 1,
    });
    expect(summary.variants).toEqual({
      specialCards: 2,
      specialCopies: 3,
      specialVariants: 2,
      blackFrameCards: 1,
      voidHoloCards: 1,
    });
  });

  it('ignores tokens and basics in the denominator', () => {
    const all = [
      ...POOL,
      card('tok', { token: true }),
      card('forest', { types: ['land'], supertypes: ['basic'], cost: undefined }),
    ];
    const summary = collectionCompletion(all, freshSave(0));
    expect(summary.total).toBe(POOL.length);
  });
});
