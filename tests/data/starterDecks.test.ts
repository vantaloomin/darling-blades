import { describe, expect, it } from 'vitest';
import { ALL_THEME_DECKS, STARTER_DECKS, THEME_DECKS } from '../../src/data/starterDecks';
import { DECK_INFO } from '../../src/data/deckInfo';
import { CARD_DB } from '../../src/data/catalog';
import { MediumAI } from '../../src/ai/MediumAI';
import { Game } from '../../src/engine/Game';
import type { Color } from '../../src/engine/types';
import { RULES } from '../../src/config/rules';
import { validateDeck } from '../../src/meta/DeckStorage';
import { grantDeckCards } from '../../src/meta/Economy';
import { freshSave } from '../../src/meta/SaveManager';

/**
 * SUITE — Starter precon legality + termination smoke (mirrors the avatar
 * idiom in tests/data/opponents.test.ts).
 *
 * Every starter must be a legal 60-card two-color list built from real ids,
 * and each new precon must play a full MediumAI-vs-MediumAI game to
 * completion against Crimson Muster.
 */

const LANDS_PER_DECK = 24;
// 2026-09-17 land-economy conversion (docs/plan-land-economy.md): two authored
// theme lists counted a utility tapland toward their land slot, and those
// taplands are now Duty artifacts. The lists themselves are the owner's
// measured decks and are NOT edited by the conversion wave, so their land
// count drops by the converted copies they carry. No player is affected: a
// claimed deck is built from `reserveCards` + `landReserve`
// (grantedDeckBuild), never from this legacy 60-card column.
const CONVERTED_LAND_COPIES: Record<string, number> = {
  'theme-arthurian-court': 3, // ac-lowland-fort x3, now Lowland Fort Banner
  'theme-dark-tales': 2, // dt-palace-steps x2, now Glass Slipper
};
const ORIGINAL_IDS = ['starter-crimson', 'starter-wild'];

const countCards = (cards: string[]) =>
  Object.fromEntries([...new Set(cards)].map((id) => [id, cards.filter((cardId) => cardId === id).length]));

describe('starter roster shape', () => {
  it('has exactly 5 starters with unique ids, keeping the original two', () => {
    expect(STARTER_DECKS).toHaveLength(5);
    expect(new Set(STARTER_DECKS.map((d) => d.id)).size).toBe(5);
    for (const id of ORIGINAL_IDS) {
      expect(STARTER_DECKS.some((d) => d.id === id), `${id} missing`).toBe(true);
    }
  });

  it('covers all five colors across the roster via land production', () => {
    const produced = new Set<Color>();
    for (const deck of STARTER_DECKS) {
      for (const id of deck.cards) {
        const d = CARD_DB[id];
        if (d?.types.includes('land')) {
          for (const c of d.manaAbility ?? []) if (c !== 'C') produced.add(c);
        }
      }
    }
    expect([...produced].sort()).toEqual(['B', 'G', 'R', 'U', 'W']);
  });
});

describe('theme roster shape', () => {
  it('offers First Dawn alongside the established precons without duplicate product ids', () => {
    expect(new Set(THEME_DECKS.map((deck) => deck.id)).size).toBe(THEME_DECKS.length);
    expect(THEME_DECKS.find((deck) => deck.id === 'theme-starborne')?.name).toBe('Chrome-Violet Broodship');
    expect(THEME_DECKS.some((deck) => deck.id === 'theme-drowned-deep')).toBe(true);
    expect(THEME_DECKS.some((deck) => deck.id === 'theme-first-dawn')).toBe(true);
  });
});

describe.each(STARTER_DECKS.map((d) => [d.name, d] as const))('starter deck legality — %s', (_name, deck) => {
  const counts = new Map<string, number>();
  for (const id of deck.cards) counts.set(id, (counts.get(id) ?? 0) + 1);

  it('is exactly 60 cards', () => {
    expect(deck.cards).toHaveLength(RULES.deckSize);
  });

  it(`has exactly ${LANDS_PER_DECK} lands`, () => {
    const lands = deck.cards.filter((id) => CARD_DB[id]?.types.includes('land'));
    expect(lands).toHaveLength(LANDS_PER_DECK);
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

  it('keeps legendaries at 2-3 copies (legend-rule friendly)', () => {
    for (const [id, n] of counts) {
      if (CARD_DB[id]?.supertypes?.includes('legendary')) {
        expect(n, `${id} x${n}`).toBeGreaterThanOrEqual(2);
        expect(n, `${id} x${n}`).toBeLessThanOrEqual(3);
      }
    }
  });
});

// Theme decks authored with every legend as a one-of (First Dawn; Core Set II's three, 2026-10-25; Red Flag Raiders; The Brass Court's three; Four Times Restored).
const SINGLETON_LEGEND_THEMES = new Set(['theme-first-dawn', 'theme-core-set-2-tk', 'theme-core-set-2-beastkin', 'theme-core-set-2-gods', 'theme-pearls-and-plunder', 'theme-brass-court-queen', 'theme-brass-court-garden', 'theme-brass-court-flying', 'theme-broken-sky']);

describe.each(ALL_THEME_DECKS.map((d) => [d.name, d] as const))('theme deck legality — %s', (_name, deck) => {
  const counts = new Map<string, number>();
  for (const id of deck.cards) counts.set(id, (counts.get(id) ?? 0) + 1);
  const expectedLands = LANDS_PER_DECK - (CONVERTED_LAND_COPIES[deck.id] ?? 0);

  it('is exactly 60 cards', () => {
    expect(deck.cards).toHaveLength(RULES.deckSize);
  });

  it(`has exactly ${LANDS_PER_DECK} land slots, ${expectedLands} of them still lands`, () => {
    const lands = deck.cards.filter((id) => CARD_DB[id]?.types.includes('land'));
    expect(lands).toHaveLength(expectedLands);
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

  it('keeps the authored singleton legends and other theme legends at 2-3 copies', () => {
    for (const [id, n] of counts) {
      if (CARD_DB[id]?.supertypes?.includes('legendary')) {
        if (SINGLETON_LEGEND_THEMES.has(deck.id) || (deck.id === 'theme-drowned-deep' && id === 'dd-mother-hydra')) {
          expect(n, `${id} x${n}`).toBe(1);
          continue;
        }
        expect(n, `${id} x${n}`).toBeGreaterThanOrEqual(2);
        expect(n, `${id} x${n}`).toBeLessThanOrEqual(3);
      }
    }
  });
});

describe.each([
  ['theme-first-dawn', ['R', 'G'], ['land-mountain', 'land-forest'], 'first-dawn'],
  ['theme-pearls-and-plunder', ['B', 'R'], ['land-swamp', 'land-mountain'], 'pearls-and-plunder'],
  ['theme-brass-court-queen', ['W', 'R'], ['land-plains', 'land-mountain'], 'brass-court'],
  ['theme-brass-court-garden', ['B', 'G'], ['land-swamp', 'land-forest'], 'brass-court'],
  ['theme-brass-court-flying', ['W', 'U', 'R'], ['land-plains', 'land-island', 'land-mountain'], 'brass-court'],
  ['theme-broken-sky', ['W', 'B'], ['land-plains', 'land-swamp'], 'broken-sky'],
] as const)('theme deck identity: %s', (deckId, colors, lands, set) => {
  it('offers a legal list of its own set and colors and features cards the deck contains', () => {
    const deck = ALL_THEME_DECKS.find((entry) => entry.id === deckId)!;
    const allowedColors = new Set<Color>(colors);
    for (const id of deck.cards) {
      const card = CARD_DB[id];
      expect(card.colors.every((color) => allowedColors.has(color)), id).toBe(true);
      if (card.supertypes?.includes('basic')) {
        expect(lands).toContain(id);
      } else {
        expect(card.set, id).toBe(set);
      }
    }
    for (const id of DECK_INFO[deck.id].featured) expect(deck.cards).toContain(id);
    for (const id of [...deck.reserveCards!, ...deck.landReserve!]) {
      expect(CARD_DB[id].colors.every((color) => allowedColors.has(color)), id).toBe(true);
      if (CARD_DB[id].types.includes('land')) {
        expect(CARD_DB[id].manaAbility?.every((color) => color !== 'C' && allowedColors.has(color)), id).toBe(true);
      }
    }
    const save = freshSave(0);
    grantDeckCards(save, CARD_DB, deck.cards);
    expect(validateDeck(CARD_DB, save, deck.cards).filter((issue) => issue.kind === 'error')).toEqual([]);
  });
});

describe('Glimmer Bargain composition', () => {
  const deck = THEME_DECKS.find((d) => d.id === 'theme-celtic-fae')!;
  const allowedColors = new Set<Color>(['U', 'B', 'G']);

  it('is a legal 60-card U/B/G Celtic Fae list plus matching basics', () => {
    expect(deck).toMatchObject({ id: 'theme-celtic-fae', name: 'Glimmer Bargain' });
    expect(deck.cards).toHaveLength(RULES.deckSize);

    for (const id of deck.cards) {
      const card = CARD_DB[id];
      expect(card, `${id} must exist`).toBeDefined();
      if (card.supertypes?.includes('basic')) {
        expect(['land-island', 'land-swamp', 'land-forest']).toContain(id);
      } else {
        expect(id.startsWith('cf-'), `${id} must be a Celtic Fae card`).toBe(true);
        expect(card.set, `${id} must be Celtic Fae`).toBe('celtic-fae');
        expect(card.colors.every((color) => allowedColors.has(color)), `${id} color identity`).toBe(true);
      }
    }

    const save = freshSave(0);
    grantDeckCards(save, CARD_DB, deck.cards);
    expect(validateDeck(CARD_DB, save, deck.cards).filter((issue) => issue.kind === 'error')).toHaveLength(0);
  });
});

describe('Bloodmoon Masquerade composition', () => {
  const deck = THEME_DECKS.find((d) => d.id === 'theme-gothic-monsters')!;
  // W3 answer-density pass permits the two Base Set Ember Squalls in the
  // otherwise exact Gothic Monsters list.
  const w3AnswerIds = new Set(['so-ember-squall']);
  const expectedCounts = {
    'land-swamp': 14,
    'land-mountain': 10,
    'gm-carmilla-crimson-host': 2,
    'gm-elizabeth-blood-mirror': 2,
    'gm-blood-drop-initiate': 4,
    'gm-black-veil-matron': 3,
    'gm-stormglass-golem': 4,
    'gm-blood-opera-soloist': 3,
    'gm-manor-thrall': 4,
    'gm-stitched-hound': 2,
    'gm-tattered-invitation': 2,
    'gm-red-curtain-cut': 1,
    'gm-dracula-ball-invite': 3,
    'gm-black-lace-pact': 2,
    'gm-funeral-bell': 2,
    'so-ember-squall': 2,
  };

  it('uses exactly the approved B/R Gothic Monsters pool plus its W3 answers', () => {
    const actualCounts = Object.fromEntries(
      [...new Set(deck.cards)].map((id) => [id, deck.cards.filter((cardId) => cardId === id).length]),
    );
    expect(deck.cards).toHaveLength(RULES.deckSize);
    expect(actualCounts).toEqual(expectedCounts);

    for (const id of deck.cards) {
      const card = CARD_DB[id];
      expect(card, `${id} must exist`).toBeDefined();
      if (card.supertypes?.includes('basic')) {
        expect(['land-swamp', 'land-mountain']).toContain(id);
      } else if (w3AnswerIds.has(id)) {
        expect(card.set, `${id} must be Base Set`).toBe('base');
        expect(card.colors, `${id} color identity`).toEqual(['R']);
      } else {
        expect(id.startsWith('gm-'), `${id} must be a Gothic Monsters card`).toBe(true);
        expect(card.set, `${id} must be Gothic Monsters`).toBe('gothic-monsters');
        expect(card.colors.every((color) => color === 'B' || color === 'R'), `${id} color identity`).toBe(true);
      }
    }
  });
});

describe('measured owner-ruling starter compositions', () => {
  it('pins the final Shadow Mandate surgery list', () => {
    const deck = STARTER_DECKS.find((entry) => entry.id === 'starter-mandate')!;
    // The classic list is the surgery-29 shell; reserve surgery 35 then
    // removed four Doom Bolts for Thorn Fairy to clear the noisy R19 gate.
    // The stronger 39.5% surgery-26 body package broke R16/R19.
    expect(countCards(deck.cards)).toEqual({
      'land-island': 10,
      'land-swamp': 10,
      'ld-moonlit-marsh': 4,
      'tk-jin-simayi': 3,
      'tk-jin-wangyuanji': 3,
      'tk-jin-zhangchunhua': 3,
      'tk-jin-simashi': 3,
      'tk-jin-zhonghui': 3,
      'tk-wei-dianwei': 4,
      'tk-wei-yujin': 4,
      'in-doom-bolt': 4,
      'in-read-the-ruse': 3,
      'so-night-extortion': 2,
      'dt-apple-of-endless-sleep': 4,
    });
    expect(deck.cards).toHaveLength(RULES.deckSize);
    expect(deck.reserveCards).toHaveLength(40);
    expect(countCards(deck.reserveCards!)).toEqual({
      'tk-jin-simayi': 3,
      'tk-jin-wangyuanji': 3,
      'tk-jin-zhangchunhua': 3,
      'tk-jin-simashi': 1,
      'tk-wei-dianwei': 4,
      'tk-wei-yujin': 4,
      'dt-thorn-fairy-uninvited': 4,
      'in-read-the-ruse': 4,
      'so-night-extortion': 4,
      'dt-apple-of-endless-sleep': 4,
      'so-creeping-malaise': 4,
      'yn-oni-underboss-of-rain': 1,
      'sd-two-for-the-ferrywoman': 1,
    });
  });

  it('pins the final Midnight Storybook surgery list', () => {
    const deck = THEME_DECKS.find((entry) => entry.id === 'theme-dark-tales')!;
    // Surgery 20 consolidated Tower-Window Seer into a fourth
    // Sugar-Cottage Witch: the measured body count cleared the 40% field
    // target without changing the U/B/W value-control identity.
    expect(countCards(deck.cards)).toEqual({
      'land-island': 8,
      'land-swamp': 7,
      'land-plains': 5,
      'dt-tide-cavern': 2,
      'dt-palace-steps': 2,
      'yn-neon-gate-warden': 4,
      'dt-foam-silk-siren': 4,
      'dt-poison-mirror-regent': 2,
      'dt-rose-petal-knight': 2,
      'dt-page-torn-free': 2,
      'bk-kitsune-illusionist': 4,
      'tk-shu-zhaoyun': 2,
      'dt-sugar-cottage-witch': 4,
      'tk-wei-guojia': 2,
      'gk-hades': 2,
      'in-doom-bolt': 4,
      'in-undertow': 2,
      'so-creeping-malaise': 2,
    });
    expect(deck.cards).toHaveLength(RULES.deckSize);
    expect(deck.reserveCards).toHaveLength(40);
  });
});

describe('Chrome-Violet Broodship composition', () => {
  const deck = THEME_DECKS.find((entry) => entry.id === 'theme-starborne')!;

  it('uses the exact approved G/U/R Starborne list and 40-card reserve', () => {
    const expectedCounts = {
      'land-forest': 8,
      'land-island': 6,
      'land-mountain': 6,
      'sb-aurora-reefway': 2,
      'sb-radiant-comet-lane': 2,
      'sb-mycelial-star-gardener': 4,
      'sb-ion-bloom-scout': 2,
      'sb-cometroot-grafter': 3,
      'sb-starfire-lancer': 4,
      'sb-living-hull-seedling': 4,
      'sb-aurora-beastcaller': 2,
      'sb-comet-kick-marauder': 2,
      'sb-rootlight-broodmother': 2,
      'sb-the-long-crossing': 1,
      'sb-brood-communion': 2,
      'sb-root-of-light': 2,
      'sb-echo-burst': 4,
      'sb-overcharge-the-hull': 4,
    };
    const actualCounts = Object.fromEntries(
      [...new Set(deck.cards)].map((id) => [id, deck.cards.filter((cardId) => cardId === id).length]),
    );
    expect(deck).toMatchObject({ id: 'theme-starborne', name: 'Chrome-Violet Broodship' });
    expect(actualCounts).toEqual(expectedCounts);
    expect(deck.cards).toHaveLength(RULES.deckSize);
    expect(deck.reserveCards).toHaveLength(40);
    expect(deck.landReserve).toHaveLength(10);
  });
});

describe('Lanterns Below composition', () => {
  const deck = THEME_DECKS.find((entry) => entry.id === 'theme-drowned-deep')!;
  // 2026-09-16 measured L1+L3+L4: 14.60% -> 31.30% reserve row.
  // Fog Bank/Salt/Memory/Bell: 2 each -> 0; Warrior/Horror/Black Water:
  // 0 each -> 2; Hierophant: 1 -> 3. Shared classic/reserve swaps match.
  const expectedCounts = {
    'land-island': 12,
    'land-swamp': 12,
    'dd-tide-clerk': 3,
    'dd-drowned-child': 2,
    'dd-deep-one-cultist': 2,
    'dd-low-street-witch': 2,
    'dd-low-street-looter': 2,
    'dd-harbour-mermaid': 2,
    'dd-deep-one-scout': 2,
    'dd-cold-water-diver': 2,
    'dd-deep-one-bride': 2,
    'dd-tithe-collector': 1,
    'dd-deep-one-hierophant': 3,
    'dd-mother-hydra': 1,
    'dd-deep-one-warrior': 2,
    'dd-drowned-horror': 2,
    'dd-the-price': 2,
    'dd-tide-that-turns': 2,
    'dd-tithe-to-the-deep': 1,
    'dd-black-water': 2,
    'dd-low-tide-grave': 1,
  };

  it('uses the exact approved U/B Drowned Deep list and 40-card reserve', () => {
    const expectedCards = Object.entries(expectedCounts).flatMap(([id, count]) => Array<string>(count).fill(id));
    const expectedReserveCounts = {
      // 2.2 took the Looter and the Scout out of the reserve list only.
      ...Object.fromEntries(Object.entries(expectedCounts).filter(([id]) =>
        id.startsWith('dd-') && id !== 'dd-low-street-looter' && id !== 'dd-deep-one-scout')),
      'dd-wharf-rat': 4,
      'dd-drowned-lighthouse-keeper': 2,
      'dd-drowned-fisherman': 2,
    };
    const expectedReserve = Object.entries(expectedReserveCounts).flatMap(([id, count]) => Array<string>(count).fill(id));

    expect(deck).toMatchObject({ id: 'theme-drowned-deep', name: 'Lanterns Below' });
    expect(countCards(deck.cards)).toEqual(expectedCounts);
    expect(deck.cards).toEqual(expectedCards);
    expect(deck.cards).toHaveLength(RULES.deckSize);
    expect(countCards(deck.reserveCards!)).toEqual(expectedReserveCounts);
    expect(deck.reserveCards).toEqual(expectedReserve);
    expect(deck.reserveCards).toHaveLength(40);
    expect(deck.landReserve).toEqual([
      ...Array<string>(5).fill('land-island'),
      ...Array<string>(5).fill('land-swamp'),
    ]);
    expect(deck.landReserve).toHaveLength(10);

    for (const id of deck.reserveCards!) {
      const card = CARD_DB[id];
      expect(card, `${id} must exist`).toBeDefined();
      expect(card.set, `${id} must be Drowned Deep`).toBe('drowned-deep');
      expect(card.token, `${id} must be collectible`).toBeFalsy();
      expect(card.types, `${id} must not be a land`).not.toContain('land');
      expect(card.colors.every((color) => color === 'U' || color === 'B'), `${id} color identity`).toBe(true);
    }
  });

  it('uses the verbatim approved shop identity and featured cards', () => {
    expect(DECK_INFO['theme-drowned-deep']).toEqual({
      colors: 'U/B',
      archetype: 'Drowned Deep tide-and-whisper control',
      plays:
        'Cheap bodies hold the ground while the divers and the mermaids seed the graveyard. The Low Street Witches turn dead draws into tagged Whispers, the Whispers Charms and Rituals are the value engine, Black Water resets a board that gets ahead, and a curve of Deep Ones and Horrors closes with Tithe as the tempo lever, the Hierophants draining on arrival.',
      // Owner-ruling L3 featured card: dd-drowned-bell -> dd-black-water.
      featured: ['dd-mother-hydra', 'dd-the-price', 'dd-black-water'],
    });
  });
});

describe('theme deck termination smoke (3 seeds each, vs Crimson Muster)', () => {
  const crimson = STARTER_DECKS.find((d) => d.id === 'starter-crimson')!;
  for (const deck of ALL_THEME_DECKS) {
    it.each([11, 23, 47])(`${deck.name} plays a game to completion (seed %i)`, (seed) => {
      const started = performance.now();
      const decks: [string[], string[]] = [deck.cards, crimson.cards];
      const game = new Game({ decks, seed, db: CARD_DB });
      const ais = [new MediumAI(CARD_DB), new MediumAI(CARD_DB)];
      let terminated = false;
      for (let i = 0; i < 40000; i++) {
        const a = game.awaiting;
        if (a.kind === 'gameOver') {
          terminated = true;
          break;
        }
        const p = a.player;
        let action: ReturnType<MediumAI['chooseAction']> | undefined;
        try {
          action = ais[p].chooseAction(game.viewFor(p), game.legalActions(p));
          game.submit(p, action);
        } catch (error) {
          throw new Error(`${deck.name}; seed ${seed}; P${p}; turn ${game.state.turn}; ` +
            `awaiting ${JSON.stringify(a)}; action ${JSON.stringify(action)}; ${String(error)}`, { cause: error });
        }
      }
      expect(terminated, `${deck.name} seed ${seed} did not terminate`).toBe(true);
      expect([0, 1, 'draw']).toContain(game.state.winner);
      console.log(JSON.stringify({ smoke: `Theme ${deck.name}`, brain: 'medium', seed,
        winner: game.state.winner, turns: game.state.turn, wallMs: Math.round(performance.now() - started) }));
    }, 60_000);
  }
});

describe('new starter termination smoke (1 seed each, vs Crimson Muster)', () => {
  const crimson = STARTER_DECKS.find((d) => d.id === 'starter-crimson')!;
  const newDecks = STARTER_DECKS.filter((d) => !ORIGINAL_IDS.includes(d.id));

  for (const deck of newDecks) {
    it(`${deck.name} plays a game to completion`, () => {
      const seed = 11;
      const decks: [string[], string[]] = [deck.cards, crimson.cards];
      const game = new Game({ decks, seed, db: CARD_DB });
      const ais = [new MediumAI(CARD_DB), new MediumAI(CARD_DB)];
      let terminated = false;
      for (let i = 0; i < 40000; i++) {
        const a = game.awaiting;
        if (a.kind === 'gameOver') {
          terminated = true;
          break;
        }
        const p = a.player;
        game.submit(p, ais[p].chooseAction(game.viewFor(p), game.legalActions(p)));
      }
      expect(terminated, `${deck.name} seed ${seed} did not terminate`).toBe(true);
      // turn cap is a legal draw outcome, but flag persistent stalling
      expect(game.state.winner === 0 || game.state.winner === 1 || game.state.winner === 'draw').toBe(true);
    }, 60_000);
  }
});
