import { describe, expect, it } from 'vitest';
import { ALL_AVATARS, AVATARS, avatarForRung, avatarById } from '../../src/data/opponents';
import { CARD_DB } from '../../src/data/catalog';
import type { Color } from '../../src/engine/types';
import { ECONOMY, RULES } from '../../src/config/rules';

/**
 * SUITE C — Avatar data legality.
 *
 * Every gauntlet deck must be a legal 60-card list built from real ids, and
 * reserve-native termination is covered in tests/ai/rungSmokes.test.ts.
 */

describe('avatar roster shape', () => {
  it('covers every tower rung with a unique avatar and its gold reward', () => {
    expect(AVATARS).toHaveLength(32);
    const tiers = AVATARS.map((a) => a.tier).sort((x, y) => x - y);
    expect(tiers).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32]);
    expect(new Set(AVATARS.map((a) => a.id)).size).toBe(32);
    expect(ECONOMY.gauntletRungGold).toHaveLength(32);
    expect(ECONOMY.gauntletRungGold.slice(14)).toEqual([330, 350, 370, 390, 410, 430, 450, 470, 490, 510, 530, 550, 570, 590, 610, 630, 650, 670]);
  });

  it('assigns difficulty by tier band (1-3 easy, 4-6 medium, the rest hard)', () => {
    for (const a of ALL_AVATARS) {
      const expected = a.tier <= 3 ? 'easy' : a.tier <= 6 ? 'medium' : 'hard';
      expect(a.difficulty).toBe(expected);
    }
  });

  it('avatarForRung / avatarById resolve consistently', () => {
    for (let rung = 1; rung <= 32; rung++) {
      const a = avatarForRung(rung);
      expect(a.tier).toBe(rung);
      expect(avatarById(a.id)).toBe(a);
    }
    expect(avatarForRung(11).id).toBe('the-morrigan');
    expect(avatarForRung(12).id).toBe('titania');
    expect(avatarForRung(13).id).toBe('morgan');
    expect(avatarForRung(14).id).toBe('artoria');
    expect(avatarForRung(15).id).toBe('carmilla');
    expect(avatarForRung(16).id).toBe('the-bride');
    expect(avatarForRung(17).id).toBe('glass-coffin-queen');
    expect(avatarForRung(18).id).toBe('abyssal-songstress');
    expect(avatarForRung(18).name).toContain('Abyssal Songstress');
    expect(avatarForRung(19).id).toBe('queen-of-the-lanterned-roof');
    expect(avatarForRung(20).id).toBe('kitsune-neon-tyrant');
    expect(avatarForRung(21).id).toBe('anubis-who-holds-the-scale');
    expect(avatarForRung(22).id).toBe('bastet-mistress-of-the-ninth-return');
    expect(avatarForRung(23).id).toBe('chrome-broodmother');
    expect(avatarForRung(23).name).toBe('Chrome Broodmother');
    expect(avatarForRung(24).id).toBe('the-violet-signal-queen');
    expect(avatarForRung(24).name).toBe('The Violet Signal Queen');
    expect(avatarForRung(25).id).toBe('the-drowned-deacon');
    expect(avatarForRung(25).name).toBe('The Drowned Deacon');
    expect(avatarForRung(26).id).toBe('the-marsh-mother');
    expect(avatarForRung(26).name).toBe('The Marsh-Mother');
    expect(avatarForRung(27).id).toBe('the-shepherdess-of-giants');
    expect(avatarForRung(28).id).toBe('the-tyrant-queen');
    expect(avatarForRung(29).id).toBe('zheng-yi-sao');
    expect(avatarForRung(30).id).toBe('ao-guang');
    expect(avatarForRung(31).id).toBe('captain-nemo');
    expect(avatarForRung(32).id).toBe('the-brass-queen');
    expect(avatarForRung(33).id).toBe('sima-yue');
    expect(avatarForRung(34).id).toBe('gonggong');
    expect(() => avatarForRung(35)).toThrow();
    expect(() => avatarById('nope')).toThrow();
  });
});

describe('Chrome Broodmother contract shape', () => {
  const avatar = AVATARS.find((entry) => entry.id === 'chrome-broodmother')!;

  it('lands the authored identity, personality, and exact classic counts', () => {
    expect(avatar).toMatchObject({
      id: 'chrome-broodmother',
      name: 'Chrome Broodmother',
      title: 'The Hull Keeps Its Own Crew',
      blurb: 'She seeds the board before you notice, marks her favorite, and lets Propagate do the counting. By the time the swarm turns sideways it is already too wide to block.',
      theme: 'Red-Green Mark Swarm (Propagate, Overrun)',
      tier: 23,
      difficulty: 'hard',
      portraitCardId: 'sb-rootlight-broodmother',
      darlingId: 'sb-orbitroot-matriarch',
      personality: {
        aggression: 1.2,
        holdback: 0.7,
        attackThreshold: 0.3,
        removalBias: 0.5,
        subtypeBias: 0.5,
        preferredSubtypes: ['Matriarch', 'Brood', 'Starship'],
      },
    });
    // 2026-08-30 tuning pass (measured surgery, 44% -> 68% avg; the evidence
    // chain lives in the avatar's dated comment): the v3.1-nerfed grafter
    // curve gave way to the cross-set fire package.
    const expectedCounts = {
      'land-forest': 10,
      'land-mountain': 10,
      'sb-radiant-comet-lane': 4,
      'sb-mycelial-star-gardener': 4,
      'cf-heatherblade-scout': 4,
      'sb-ion-storm-brawler': 4,
      'sb-burning-hull-runner': 2,
      'sb-lance-of-two-suns': 2,
      'sb-chrome-sunbreaker': 4,
      'sb-comet-kick-marauder': 2,
      'sb-orbitroot-matriarch': 2,
      'sb-rootlight-broodmother': 2,
      'sb-emerald-bloom-mother': 2,
      'sb-brood-communion': 2,
      'sb-red-solar-lash': 2,
      'sb-starfall-barrage': 2,
      'sb-redline-supernova': 2,
    };
    const actualCounts = Object.fromEntries(
      [...new Set(avatar.deck)].map((id) => [id, avatar.deck.filter((cardId) => cardId === id).length]),
    );
    expect(actualCounts).toEqual(expectedCounts);
    expect(avatar.reserveDeck).toHaveLength(40);
    expect(avatar.landReserve).toEqual([
      'sb-radiant-comet-lane', 'sb-radiant-comet-lane', 'sb-radiant-comet-lane', 'sb-radiant-comet-lane',
      'land-forest', 'land-forest', 'land-forest', 'land-mountain', 'land-mountain', 'land-mountain',
    ]);
    expect(avatar.darlingsDeck).toHaveLength(79);
  });
});

describe('The Violet Signal Queen contract shape', () => {
  const avatar = AVATARS.find((entry) => entry.id === 'the-violet-signal-queen')!;

  it('lands the amended Darling identity, personality, and exact classic counts', () => {
    expect(avatar).toMatchObject({
      id: 'the-violet-signal-queen',
      name: 'The Violet Signal Queen',
      title: 'Every Answer Arrives Early',
      blurb: 'She reads three turns ahead and files the future under handled. Counters for the spell, severance for the grave, and a court of untouchable threats for everything that survives the paperwork.',
      theme: 'Blue-Black Signal Control (Foresee, Sever, Cancel)',
      tier: 24,
      difficulty: 'hard',
      portraitCardId: 'sb-astral-reef-singer',
      darlingId: 'sd-sitra-ferrywoman-of-two-rivers',
      personality: {
        aggression: 0.7,
        holdback: 1.3,
        attackThreshold: 0.15,
        removalBias: 1.0,
        subtypeBias: 0.4,
        preferredSubtypes: ['Singer', 'Navigator'],
      },
    });
    const expectedCounts = {
      'land-island': 12,
      'land-swamp': 12,
      'sb-star-reader': 4,
      'sb-velvet-void-cartographer': 4,
      'sb-severance-priestess': 2,
      'sb-darkmatter-harvester': 2,
      'sb-void-halo-assassin': 2,
      'sb-violet-maw': 2,
      'sb-voidcurrent-conjurer': 2,
      'dt-poison-mirror-regent': 2,
      'sb-astral-reef-singer': 2,
      'sb-abyssal-iris-regent': 2,
      'sb-signal-drown': 2,
      'sb-collapse-the-lane': 2,
      'sb-marrow-eviction': 2,
      'sb-void-lament': 2,
      'sb-corpse-lantern': 2,
      'sb-deep-space-severance': 2,
    };
    const actualCounts = Object.fromEntries(
      [...new Set(avatar.deck)].map((id) => [id, avatar.deck.filter((cardId) => cardId === id).length]),
    );
    expect(actualCounts).toEqual(expectedCounts);
    expect(avatar.reserveDeck).toHaveLength(40);
    expect(avatar.landReserve).toEqual([
      'land-island', 'land-island', 'land-island', 'land-island', 'land-island',
      'land-swamp', 'land-swamp', 'land-swamp', 'land-swamp', 'land-swamp',
    ]);
    expect(avatar.darlingsDeck).toHaveLength(79);
    expect(avatar.darlingsDeck).not.toContain(avatar.darlingId);
  });
});


describe('The Drowned Deacon contract shape', () => {
  const avatar = AVATARS.find((entry) => entry.id === 'the-drowned-deacon')!;

  it('lands the authored identity, personality, and exact classic counts', () => {
    expect(avatar).toMatchObject({
      id: 'the-drowned-deacon',
      name: 'The Drowned Deacon',
      title: 'The Bell Beneath the Harbour',
      theme: 'Blue-Black Whispers Control (Grind, Cancel, Tithe)',
      tier: 25,
      difficulty: 'hard',
      portraitCardId: 'dd-drowned-deacon',
      darlingId: 'dd-father-dagon',
      personality: {
        aggression: 0.7,
        holdback: 1.3,
        attackThreshold: 0.15,
        removalBias: 1.0,
        subtypeBias: 0.4,
        preferredSubtypes: ['Deep One', 'Horror'],
      },
    });
    const expectedCounts = {
      'land-island': 12,
      'land-swamp': 12,
      'dd-tide-clerk': 3,
      'dd-current-caller': 2,
      'dd-tide-reader': 2,
      'dd-harbour-looter': 2,
      'dd-drowned-bell-choir': 2,
      'dd-drowned-lighthouse-keeper': 2,
      'dd-drowned-deacon': 3,
      'dd-deep-one-hierophant': 2,
      'dd-drowned-bride': 2,
      'dd-father-dagon': 1,
      'dd-cold-current': 2,
      'dd-still-water': 2,
      'dd-the-price': 2,
      'dd-undertow': 2,
      'dd-memory-of-the-drowned': 2,
      'dd-tide-that-turns': 2,
      'dd-drowned-bell': 2,
      'dd-tide-that-remembers': 1,
    };
    const actualCounts = Object.fromEntries(
      [...new Set(avatar.deck)].map((id) => [id, avatar.deck.filter((cardId) => cardId === id).length]),
    );
    expect(actualCounts).toEqual(expectedCounts);
    expect(avatar.reserveDeck).toHaveLength(40);
    expect(avatar.landReserve).toEqual([
      'land-island', 'land-island', 'land-island', 'land-island', 'land-island',
      'land-swamp', 'land-swamp', 'land-swamp', 'land-swamp', 'land-swamp',
    ]);
    expect(avatar.darlingsDeck).toHaveLength(79);
    expect(new Set(avatar.darlingsDeck).size).toBe(79);
    expect(avatar.darlingsDeck).not.toContain(avatar.darlingId);
  });
});

describe('The Marsh-Mother contract shape', () => {
  const avatar = AVATARS.find((entry) => entry.id === 'the-marsh-mother')!;

  it('lands the authored identity, personality, and exact classic counts', () => {
    expect(avatar).toMatchObject({
      id: 'the-marsh-mother',
      name: 'The Marsh-Mother',
      title: 'Everything Planted Here Comes Up',
      blurb: 'She plants Kelp Shades in the spring and Horrors in the autumn, and the Tithe is how she harvests. Two tokens go under for every Horror that comes up, and the last one is bigger than the marsh.',
      theme: 'Black-Green Tithe Garden (Kelp Shade tokens, Tithe, Overrun)',
      tier: 26,
      difficulty: 'hard',
      portraitCardId: 'dd-marsh-mother-horror',
      darlingId: 'dd-marsh-mother-horror',
      personality: {
        aggression: 1.2,
        holdback: 0.8,
        attackThreshold: 0.3,
        removalBias: 0.6,
        subtypeBias: 0.6,
        preferredSubtypes: ['Horror', 'Plant', 'Deep One'],
      },
    });
    const expectedCounts = {
      'land-swamp': 12,
      'land-forest': 12,
      'dd-kelp-shade': 3,
      'dd-kelp-shade-warden': 2,
      'dd-marsh-wight-lesser': 2,
      'dd-horror-in-the-crib': 2,
      'dd-deep-one-bride': 2,
      'dd-something-under-the-wharf': 2,
      'dd-reef-horror': 2,
      'dd-deep-spawn-tender': 1,
      'dd-coral-mother': 1,
      'dd-marsh-mother-horror': 3,
      'dd-salt-marsh-horror': 1,
      'dd-the-reef-that-walks': 1,
      'dd-horror-garden': 2,
      'dd-net-full-of-stars': 2,
      'dd-kelp-shade-swarm': 2,
      'dd-reef-bloom': 2,
      'dd-tithe-to-the-deep': 2,
      'dd-the-price': 2,
      'dd-salt-marsh-bargain': 2,
    };
    const actualCounts = Object.fromEntries(
      [...new Set(avatar.deck)].map((id) => [id, avatar.deck.filter((cardId) => cardId === id).length]),
    );
    expect(actualCounts).toEqual(expectedCounts);
    expect(avatar.reserveDeck).toHaveLength(40);
    expect(avatar.landReserve).toEqual([
      'land-swamp', 'land-swamp', 'land-swamp', 'land-swamp', 'land-swamp',
      'land-forest', 'land-forest', 'land-forest', 'land-forest', 'land-forest',
    ]);
    expect(avatar.darlingsDeck).toHaveLength(79);
    expect(new Set(avatar.darlingsDeck).size).toBe(79);
    expect(avatar.darlingsDeck).not.toContain(avatar.darlingId);
  });
});

describe.each(ALL_AVATARS.map((a) => [a.name, a] as const))('avatar deck legality — %s', (_name, avatar) => {
  const counts = new Map<string, number>();
  for (const id of avatar.deck) counts.set(id, (counts.get(id) ?? 0) + 1);

  it('is exactly 60 cards', () => {
    expect(avatar.deck).toHaveLength(RULES.deckSize);
  });

  it('has ≤4 copies of every non-basic (basics unlimited)', () => {
    for (const [id, n] of counts) {
      const basic = CARD_DB[id]?.supertypes?.includes('basic');
      if (!basic) expect(n, `${id} x${n}`).toBeLessThanOrEqual(RULES.maxCopies);
    }
  });

  it('contains only real, non-token cards', () => {
    for (const id of counts.keys()) {
      const d = CARD_DB[id];
      expect(d, `unknown id ${id}`).toBeDefined();
      expect(d.token, `${id} is a token`).toBeFalsy();
    }
  });

  it('has every colored pip coverable by its lands', () => {
    const landColors = new Set<Color>();
    for (const id of counts.keys()) {
      const d = CARD_DB[id];
      if (d.types.includes('land')) {
        for (const c of d.manaAbility ?? []) if (c !== 'C') landColors.add(c);
      }
    }
    const needed = new Set<Color>();
    for (const id of counts.keys()) {
      const cost = CARD_DB[id]?.cost;
      if (!cost) continue;
      for (const c of Object.keys(cost.pips ?? {}) as Color[]) {
        if ((cost.pips[c] ?? 0) > 0) needed.add(c);
      }
    }
    for (const c of needed) {
      expect(landColors.has(c), `pip ${c} uncoverable (lands: ${[...landColors].join('')})`).toBe(true);
    }
  });

  it('names a creature in the deck as its portrait', () => {
    expect(counts.has(avatar.portraitCardId), `portrait ${avatar.portraitCardId} not in deck`).toBe(true);
    expect(CARD_DB[avatar.portraitCardId]?.types.includes('creature')).toBe(true);
  });
});

describe.each([
  ['the-shepherdess-of-giants', ['G', 'W'], 'fd-tahla-shepherdess', 'first-dawn'],
  ['the-tyrant-queen', ['R', 'G'], 'fd-oru-tyrant-queen', 'first-dawn'],
  ['zheng-yi-sao', ['B', 'R'], 'pp-zheng-yi-sao', 'pearls-and-plunder'],
  ['ao-guang', ['U', 'R'], 'pp-ao-guang', 'pearls-and-plunder'],
  ['captain-nemo', ['U', 'B'], 'bc-captain-nemo', 'brass-court'],
  ['the-brass-queen', ['W', 'R'], 'bc-brass-queen', 'brass-court'],
  ['sima-yue', ['W', 'U'], 'bs-sima-yue', 'broken-sky'],
  ['gonggong', ['G', 'U'], 'bs-gonggong', 'broken-sky'],
] as const)('summit deck identity: %s', (id, colors, portrait, set) => {
  it('keeps its classic spells within its color pair and its legends singleton', () => {
    const avatar = avatarById(id);
    const allowedColors = new Set<Color>(colors);
    const counts = new Map<string, number>();
    for (const cardId of avatar.deck) {
      const card = CARD_DB[cardId];
      expect(card.colors.every((color) => allowedColors.has(color)), cardId).toBe(true);
      if (card.types.includes('land')) {
        expect(card.manaAbility?.every((color) => color !== 'C' && allowedColors.has(color)), cardId).toBe(true);
      } else {
        expect(card.set, cardId).toBe(set);
      }
      counts.set(cardId, (counts.get(cardId) ?? 0) + 1);
    }
    for (const [cardId, count] of counts) {
      if (CARD_DB[cardId].supertypes?.includes('legendary')) {
        expect(count, cardId).toBe(1);
      }
    }
    expect(avatar.portraitCardId).toBe(portrait);
    expect(avatar.deck).toContain(portrait);
  });

  it('keeps both reserve formats and their Darling inside the same color pair', () => {
    const avatar = avatarById(id);
    const allowedColors = new Set<Color>(colors);
    for (const cardId of [...avatar.reserveDeck, ...avatar.darlingsDeck, avatar.darlingId]) {
      expect(CARD_DB[cardId].colors.every((color) => allowedColors.has(color)), cardId).toBe(true);
    }
    for (const subtype of avatar.personality.preferredSubtypes) {
      expect(avatar.deck.some((cardId) => CARD_DB[cardId].subtypes.includes(subtype)), subtype).toBe(true);
    }
  });
});

// Retired classic avatar.deck smoke: tests/ai/rungSmokes.test.ts now covers
// every avatar's shipped reserveDeck and darlingsDeck with its actual brain.
