import { describe, expect, it } from 'vitest';
import { CARD_DB } from '../../src/data/catalog';
import { ALL_AVATARS, AVATARS } from '../../src/data/opponents';
import { STARTER_DECKS } from '../../src/data/starterDecks';
import { validateActivatedDef, type CardDb, type CardDef, type EffectOp } from '../../src/engine/types';
import { validateDarlingsDeck, validateWarchestDeck } from '../../src/meta/darlings';
import {
  isBasicLand,
  isDualLand,
  LAND_RESERVE_SIZE,
  MAX_DUAL_LANDS,
  WARCHEST_DECK_SIZE,
  DARLINGS_DECK_SIZE,
} from '../../src/meta/warchest';
import {
  convertAvatarReserveDecks,
  convertAvatarWarchest,
  deckTargetSupply,
  hasNoLegalTargets,
} from '../../scripts/avatarReserveDecks';
import { buildDarlingsDeck } from '../../scripts/darlingsDeckBuilder';
import { buildReserveMatrixFullOwnershipSave } from '../../scripts/reserveMatrixDecks';
import { cardHasHunt } from '../../src/ai/value';
import { runAvatarReserveMatrix } from '../../scripts/balance-matrix';

const save = buildReserveMatrixFullOwnershipSave(CARD_DB);
// Every committed tower list was authored before Core Set II went live in
// 2.0.0, so the converter and builder are pinned to the pool they ran over.
// The 88 Three Kingdoms creatures gained the Human type in 2.3, after these
// lists were built and measured, so here they have only the types they had then.
const FACTIONS = ['Shu', 'Wei', 'Wu', 'Jin'];
const typesThen = (card: CardDef): CardDef => card.subtypes.some((type) => FACTIONS.includes(type))
  ? { ...card, subtypes: card.subtypes.filter((type) => type !== 'Human') } : card;
const PRE_CORE_SET_2_DB: CardDb = Object.fromEntries(
  Object.entries(CARD_DB).filter(([id]) => !id.startsWith('cs2-') && !id.startsWith('pp-') && !id.startsWith('bc-') && !id.startsWith('bs-'))
    .map(([id, card]) => [id, typesThen(card)]),
) as CardDb;
const PRE_STARBORNE_DB: CardDb = Object.fromEntries(
  Object.entries(PRE_CORE_SET_2_DB).filter(([id]) => !id.startsWith('sb-')),
) as CardDb;

describe('Duty target supply', () => {
  const fixture = (id: string, fields: Partial<CardDef> = {}): CardDef => ({
    id,
    name: id,
    types: ['creature'],
    subtypes: [],
    colors: [],
    rarity: 'c',
    ...fields,
  });
  const fixtureDb = (...cards: CardDef[]): CardDb => {
    for (const card of cards) expect(validateActivatedDef(card), card.id).toEqual([]);
    return { ...CARD_DB, ...Object.fromEntries(cards.map((card) => [card.id, card])) };
  };

  it.each(['direct', 'then', 'else'] as const)('counts artifact tokens created by Duty (%s)', (branch) => {
    const token = fixture('synthetic-duty-artifact-token', { types: ['artifact'], token: true });
    const createToken: EffectOp = { op: 'createToken', token: token.id, count: 1 };
    const ops: EffectOp[] = branch === 'direct' ? [createToken] : [{
      op: 'ifTargetMarked',
      then: branch === 'then' ? [createToken] : [],
      else: branch === 'else' ? [createToken] : [],
    }];
    const carrier = fixture('synthetic-duty-token-maker', {
      activated: {
        cost: { tap: true },
        ops,
        targets: branch === 'direct' ? undefined : [{ what: 'creature' }],
      },
    });
    const db = fixtureDb(token, carrier);

    expect([...deckTargetSupply([carrier.id], db)]).toEqual(['artifact', 'artifactOrEnchantment']);
  });

  it('rejects an artifact-targeting Duty until the deck supplies an artifact', () => {
    const carrier = fixture('synthetic-duty-artifact-answer', {
      activated: {
        cost: { tap: true },
        targets: [{ what: 'artifact' }],
        ops: [{ op: 'sever', to: 'target' }],
      },
    });
    const artifact = fixture('synthetic-duty-artifact', { types: ['artifact'] });
    const db = fixtureDb(carrier, artifact);

    expect(hasNoLegalTargets(carrier, deckTargetSupply([carrier.id], db))).toBe(true);
    expect(hasNoLegalTargets(carrier, deckTargetSupply([carrier.id, artifact.id], db))).toBe(false);
  });

  it('rejects a marked-creature Duty until the deck supplies a mark generator', () => {
    const carrier = fixture('synthetic-duty-marked-answer', {
      activated: {
        cost: { tap: true },
        targets: [{ what: 'creature', marked: true }],
        ops: [{ op: 'sever', to: 'target' }],
      },
    });
    const generator = fixture('synthetic-duty-arrival-mark', {
      abilities: [{ when: 'arrives', ops: [{ op: 'addCounters', n: 1, to: 'self' }] }],
    });
    const db = fixtureDb(carrier, generator);

    expect(hasNoLegalTargets(carrier, deckTargetSupply([carrier.id], db))).toBe(true);
    expect(hasNoLegalTargets(carrier, deckTargetSupply([carrier.id, generator.id], db))).toBe(false);
  });

  it.each([
    ['creature', 'direct'],
    ['yourCreature', 'direct'],
    ['creature', 'else'],
    ['yourCreature', 'else'],
  ] as const)('a Duty that marks a %s (%s) supplies another card\'s marked target', (what, branch) => {
    const addCounters: EffectOp = { op: 'addCounters', n: 1, to: 'target' };
    const generator = fixture('synthetic-duty-target-mark', {
      activated: {
        cost: { tap: true },
        targets: [{ what }],
        ops: branch === 'direct' ? [addCounters] : [{ op: 'ifTargetMarked', then: [], else: [addCounters] }],
      },
    });
    const answer = fixture('synthetic-duty-supported-answer', {
      types: ['charm'],
      abilities: [{
        when: 'spell',
        targets: [{ what: 'creature', marked: true }],
        ops: [{ op: 'sever', to: 'target' }],
      }],
    });
    const db = fixtureDb(generator, answer);

    expect(hasNoLegalTargets(answer, deckTargetSupply([answer.id], db))).toBe(true);
    expect(deckTargetSupply([generator.id], db).has('marked')).toBe(true);
    expect(hasNoLegalTargets(answer, deckTargetSupply([answer.id, generator.id], db))).toBe(false);
  });
});

describe('avatar reserve-native deck data (1.6 migration stage 2)', () => {
  for (const avatar of ALL_AVATARS) {
    it(`${avatar.id}: reserveDeck, landReserve, and darlingsDeck are shipping-legal`, () => {
      expect(avatar.reserveDeck).toHaveLength(WARCHEST_DECK_SIZE);
      expect(validateWarchestDeck(CARD_DB, save, avatar.reserveDeck, avatar.landReserve)).toEqual([]);
      expect(avatar.landReserve).toHaveLength(LAND_RESERVE_SIZE);
      const duals = avatar.landReserve.filter((id) => isDualLand(CARD_DB[id]));
      expect(duals.length).toBeLessThanOrEqual(MAX_DUAL_LANDS);
      for (const id of avatar.landReserve) {
        const card = CARD_DB[id];
        expect(isBasicLand(card) || isDualLand(card), `${id} is not a basic or dual`).toBe(true);
      }

      expect(avatar.darlingsDeck).toHaveLength(DARLINGS_DECK_SIZE);
      expect(
        validateDarlingsDeck(CARD_DB, save, avatar.darlingsDeck, avatar.darlingId, avatar.landReserve),
      ).toEqual([]);

      // Portraits cost zero new art: the classic idiom carries over. The
      // portrait card leads the Warchest list (or IS the Darling).
      expect(
        avatar.reserveDeck.includes(avatar.portraitCardId) || avatar.darlingId === avatar.portraitCardId,
        `${avatar.id} portrait ${avatar.portraitCardId} missing from reserveDeck`,
      ).toBe(true);
    });
  }

  /*
   * Avatars whose reserve data has been hand-tuned away from the scripted
   * first cut, with the dated reason. Each entry is a deliberate divergence;
   * the legality tests above still cover them in full.
   *   morgan — 2026-08-08 pass 2, RETAINED 2026-08-09: reshaped a flat mv3
   *   pile (only 2 cards below mv3, four 6-drops) into a real curve, 32% ->
   *   48%. Re-measured against the quality-led builder and kept, 52% to 46%.
   *   hel — 2026-08-09 ARCHETYPE REPAIR. Her first hand-tune was dropped when
   *   the builder beat it 33% to 21%, but the builder cannot fix her: its
   *   curve cap deletes the expensive payoffs a reanimator exists to cheat
   *   into play, so it is archetype-blind here. This build gives the engine
   *   real targets (Siege Juggernaut, Bronze Colossus). See opponents.ts.
   *
   * Hand tuning only earns an exception while it still measures better than
   * the builder; both entries above were re-tested under that rule.
   */
  // 2026-08-22 Dark Tales companion balance touch: only rung 17 kept its
  // hand-tuned adoption. Measured at 40 seeds/cell over 12 columns, the
  // builder baseline vs the hand tune: R17 76% -> 79% (floor 70.5, KEPT);
  // R18 86% -> 61% -> 66% -> 73% over two allowed iterations (floor 77.5,
  // REVERTED); R19 60% -> 55% -> 55% -> 51% (floor 55.5, REVERTED). The
  // exemption rule is unchanged: a hand tune only holds while it still
  // measures better than the builder, and the flip re-tests R17 against the
  // gate-open builder.
  // 2026-08-23 rung-21 tuning pass: anubis-who-holds-the-scale joins on the
  // same archetype-blindness grounds as hel. Her converter build measured 33%
  // on the (now reserve-native) avatar matrix with a 10% worst cell; the hand
  // tune measures 57%, so the exemption is earned under the standing rule.
  // The converter now rejects that same dead-target shape for ANY avatar: it
  // would otherwise retain sd-strike-the-lintel x4 (targets
  // artifactOrEnchantment) into a format whose five starter columns contain
  // zero artifacts and zero enchantments. Full evidence chain in opponents.ts.
  const HAND_TUNED_WARCHEST = new Set([
    'morgan',
    'hel',
    'glass-coffin-queen',
    'anubis-who-holds-the-scale',
    // 2026-09-16 R22 B1+B5: Phase C removed defenders' twinBlades blind spot;
    // the authored reserve tune measures 62.40% -> 73.60% over five 200-seed
    // cells, with 0 draws. Classic/lands/personality/Darlings unchanged.
    'bastet-mistress-of-the-ninth-return',
    'the-bride',
    // 2026-09-17 R10 Brunhild R3: burn for the four Ember Valkyries measured
    // 70% -> 79% mean across five 200-seed cells, 0 draws, after phase C took
    // her twinBlades opponents' blind spot away. Classic/lands/Darlings unchanged.
    'brunhild',
    // 2026-08-30 tuning pass: R23's fire-package surgery diverges from the
    // scripted first cut by measured intent. (R19's lantern swap landed in
    // the classic deck only; her reserve still matches the converter.)
    // 2026-09-19 R19 Queen of the Lanterned Roof: her converter cut had no
    // creature below three mana. Four Lantern Fixers for four Circuit
    // Foretelling measured 58.6% -> 71.7% across five 200-seed cells, 0 draws,
    // and 62.5% -> 74.2% on the 14-deck matrix. Reserve list only;
    // classic/lands/Darlings unchanged.
    'queen-of-the-lanterned-roof',
    // 2026-09-19 R20 Kitsune: the converter had dropped her four authored
    // Redline Queenpins and doubled her Hauntlink package; restoring the
    // authored 4/2/2 measured 81.6% -> 89% across five 200-seed cells, 0 draws.
    // Reserve list only; classic/lands/Darlings unchanged.
    'kitsune-neon-tyrant',
    // 2026-09-19 R23 re-tune: four Ashwood Rangers give her a way to block a
    // flier, 60% -> 72.1% across five 200-seed cells, 0 draws. Reserve list
    // only; classic/lands/Darlings unchanged.
    // 2026-08-30 R18 Songstress tuning: final Doom Bolt/Fishbone redistribution
    // intentionally diverges from the converter's reserve fill; the kept
    // 40-card list is supported by the measured 200-seed boss pass.
    'abyssal-songstress',
    'chrome-broodmother',
    // 2026-09-16 R25 D1+D2+D5: authored reserve surgery measured 35.90% ->
    // 66.40% mean across five 200-seed cells; classic/lands/Darlings unchanged.
    'the-drowned-deacon',
    // 2026-09-27 R26 Marsh-Mother, 1.8.5: the slate's dearer The Price took
    // her converter list from 74.80% to 64.70%; cheap removal for The Price,
    // the five-mana Swarm and the Wight measured 74.00% across five 200-seed
    // cells, 0 draws (73.40% at 400). Reserve list only; classic/lands/Darlings
    // unchanged.
    'the-marsh-mother',
    // 2026-09-18 R14 Artoria: the land-economy conversion made Lowland Fort a
    // legal artifact and the converter's new cut runs four of it. 200 seeds
    // across the 14 player decks: the standing list 68%, the converter's 60%,
    // lower in every column. The standing list is kept by measured intent.
    'artoria',
    // 2026-10-04 R28 The Tyrant Queen (1.9 wave 4): two Hurled Firebrands for
    // two Fire-Pits, then Korru and a second Ember-Crest Tyrant for two
    // Blaze-Horn Charges, measured 63.6% -> 68.5% across five 200-seed cells
    // and 72.4% -> 76.0% on the 15-column matrix, 0 draws. Reserve list only;
    // classic/lands unchanged, Darlings from the themed builder.
    'the-tyrant-queen',
    // 2026-10-04 R11 The Morrigan (1.9 wave 4): four Cut the Wrappings for four
    // Barrow Whisper and three Court Archers for three Crowbone Prophets gave
    // her an answer and a 2-drop, 40.9% -> 64.8% across five 200-seed cells and
    // 37.5% -> 62.3% on the 15-column matrix. Reserve list only; classic/lands
    // unchanged, Darlings as the themed builder last built them.
    'the-morrigan',
  ]);

  // Summit Darlings lists (rungs 23-28) that carry a measured tune on top of
  // the themed builder's output; each entry's evidence is beside its list in
  // src/data/opponents.ts.
  const HAND_TUNED_DARLINGS = new Set<string>([
    // 2026-10-04 R24: the builder's one Signal Drown (a dead Mark rider; she
    // has no Mark source) -> Cold Refusal, 54.8% -> 55.4% over five 200-seed
    // cells, matching the same swap in her reserve list.
    'the-violet-signal-queen',
    // 2026-12-27 R23: The Long Crossing went to {2}{G}, which moves two of the
    // builder's picks. Both lists read 58.6% at 200 seeds, so hers was kept.
    'chrome-broodmother',
  ]);

  /**
   * Retention eligibility asks whether a card's narrow target can exist in the
   * format. That keeps sd-strike-the-lintel out of Anubis against five starter
   * columns holding ZERO artifacts and ZERO enchantments. The same gate also
   * covers marked-target cards when no card in the format can add a mark.
   */
  describe('retention rejects cards whose targets cannot exist in the format', () => {
    // Her source list is her own side, the starter columns her opponents: a
    // Hunt's hunter must be hers and its generic prey theirs.
    const supplyFor = (source: readonly string[]): ReadonlySet<string> =>
      deckTargetSupply(source, CARD_DB, STARTER_DECKS.flatMap((deck) => deck.reserveCards ?? []));

    it('the five starter columns really do supply no artifact or enchantment', () => {
      // The premise the whole defect rests on. If a future set puts an artifact
      // into a starter column - or a creature that token-creates one, which
      // deckTargetSupply now sees - these cards stop being dead and this test
      // says so. Mark generators are a separate supply dimension.
      const columnSupply = deckTargetSupply(STARTER_DECKS.flatMap((deck) => deck.reserveCards ?? []));
      expect([...columnSupply].filter((what) => what !== 'marked')).toEqual([]);
      expect(columnSupply.has('marked')).toBe(true);
    });

    it('no avatar converter build ships a dead-target card', () => {
      for (const avatar of AVATARS) {
        const built = convertAvatarReserveDecks(avatar).reserveDeck;
        const supply = supplyFor(avatar.deck);
        const dead = built.filter((id) => hasNoLegalTargets(CARD_DB[id], supply));
        expect(dead, `${avatar.id} retained dead-target cards`).toEqual([]);
        // The freed slots must refill, not leave a short deck.
        expect(built).toHaveLength(WARCHEST_DECK_SIZE);
      }
    });

    it('drops the exact card that caused the Anubis regression', () => {
      const anubis = AVATARS.find((a) => a.id === 'anubis-who-holds-the-scale')!;
      // Still in her classic source list; the gate is what keeps it out.
      expect(anubis.deck).toContain('sd-strike-the-lintel');
      expect(convertAvatarReserveDecks(anubis).reserveDeck).not.toContain('sd-strike-the-lintel');
    });

    it('keeps a narrow-target card when the format can answer it', () => {
      // Not a blanket ban on artifactOrEnchantment removal: supply one and the
      // card is live again. Otherwise this gate would misfire on a future set.
      const artifactId = Object.values(CARD_DB).find((c) => c.types.includes('artifact'))?.id;
      expect(artifactId, 'pool has no artifact to test with').toBeDefined();
      const lintel = CARD_DB['sd-strike-the-lintel'];
      expect(hasNoLegalTargets(lintel, new Set())).toBe(true);
      expect(hasNoLegalTargets(lintel, new Set(['artifactOrEnchantment']))).toBe(false);
    });

    it('rejects a dead targeted arrival exactly like a dead spell target', () => {
      const spellSide: CardDef = {
        id: 'synthetic-spell-narrow',
        name: 'Synthetic Spell Narrow',
        types: ['charm'],
        subtypes: [],
        colors: ['R'],
        abilities: [{ when: 'spell', targets: [{ what: 'artifact' }], ops: [{ op: 'sever', to: 'target' }] }],
        rarity: 'c',
      };
      const arrival: CardDef = {
        ...spellSide,
        id: 'synthetic-arrival-narrow',
        name: 'Synthetic Arrival Narrow',
        types: ['creature'],
        attack: 1,
        defense: 1,
        abilities: [{ when: 'arrives', targets: [{ what: 'artifact' }], ops: [{ op: 'sever', to: 'target' }] }],
      };

      expect(hasNoLegalTargets(spellSide, new Set())).toBe(true);
      expect(hasNoLegalTargets(arrival, new Set())).toBe(true);
      expect(hasNoLegalTargets(arrival, new Set(['artifact']))).toBe(false);
    });

    it('requires a mark generator for marked targets, but not for tapped targets', () => {
      const markedAnswer: CardDef = {
        id: 'synthetic-marked-answer',
        name: 'Synthetic Marked Answer',
        types: ['charm'],
        subtypes: [],
        colors: ['R'],
        abilities: [{
          when: 'spell',
          targets: [{ what: 'creature', marked: true }],
          ops: [{ op: 'sever', to: 'target' }],
        }],
        rarity: 'c',
      };
      const markGenerator: CardDef = {
        id: 'synthetic-mark-generator',
        name: 'Synthetic Mark Generator',
        types: ['creature'],
        subtypes: [],
        colors: ['R'],
        abilities: [{ when: 'arrives', ops: [{ op: 'addCounters', n: 1, to: 'self' }] }],
        rarity: 'c',
      };
      const nonCreatureMarkGenerator: CardDef = {
        ...markGenerator,
        id: 'synthetic-noncreature-mark-generator',
        name: 'Synthetic Noncreature Mark Generator',
        types: ['artifact'],
      };
      const propagateOnly: CardDef = {
        ...markGenerator,
        id: 'synthetic-propagate-only',
        name: 'Synthetic Propagate Only',
        abilities: [{ when: 'arrives', ops: [{ op: 'propagate' }] }],
      };
      const moveOnly: CardDef = {
        ...markGenerator,
        id: 'synthetic-move-only',
        name: 'Synthetic Move Only',
        abilities: [{ when: 'arrives', ops: [{ op: 'moveMark' }] }],
      };
      const tappedAnswer: CardDef = {
        ...markedAnswer,
        id: 'synthetic-tapped-answer',
        name: 'Synthetic Tapped Answer',
        abilities: [{
          when: 'spell',
          targets: [{ what: 'creature', tapped: true }],
          ops: [{ op: 'sever', to: 'target' }],
        }],
      };
      const db: CardDb = {
        [markedAnswer.id]: markedAnswer,
        [markGenerator.id]: markGenerator,
        [nonCreatureMarkGenerator.id]: nonCreatureMarkGenerator,
        [propagateOnly.id]: propagateOnly,
        [moveOnly.id]: moveOnly,
        [tappedAnswer.id]: tappedAnswer,
      };

      expect(deckTargetSupply([markedAnswer.id], db).has('marked')).toBe(false);
      expect(hasNoLegalTargets(markedAnswer, deckTargetSupply([markedAnswer.id], db))).toBe(true);
      expect(deckTargetSupply([markedAnswer.id, propagateOnly.id, moveOnly.id], db).has('marked')).toBe(false);
      expect(deckTargetSupply([nonCreatureMarkGenerator.id], db).has('marked')).toBe(false);
      expect(deckTargetSupply([markedAnswer.id, markGenerator.id], db).has('marked')).toBe(true);
      expect(hasNoLegalTargets(markedAnswer, deckTargetSupply([markedAnswer.id, markGenerator.id], db))).toBe(false);
      expect(hasNoLegalTargets(tappedAnswer, new Set())).toBe(false);
    });

    it('never rejects a card whose targets are ordinary creatures', () => {
      // 1.8 cost caps, attack floors and exact-pair qualifiers need target supply,
      // and so do 1.9's attacking-only targets and Hunts (a creature that can
      // attack or hunt, on the right side), so none of them is ordinary.
      const creatureRemoval = Object.values(CARD_DB).filter((card) =>
        !cardHasHunt(card) &&
        (card.abilities ?? []).some((a) => (a.targets ?? []).some((t) =>
          t.what === 'creature' && !t.marked && !t.attacking &&
          t.maxCost === undefined && t.minAttack === undefined && t.exactly === undefined)));
      expect(creatureRemoval.length).toBeGreaterThan(0);
      for (const card of creatureRemoval) {
        expect(hasNoLegalTargets(card, new Set()), `${card.id} wrongly flagged`).toBe(false);
      }
    });

    it('requires a creature costing 2 or less in the supply for Bell-Hand', () => {
      const bellHand = CARD_DB['dd-bell-hand'];
      expect(hasNoLegalTargets(bellHand, new Set())).toBe(true);
      expect(hasNoLegalTargets(bellHand, deckTargetSupply([bellHand.id], CARD_DB))).toBe(true);
      expect(hasNoLegalTargets(bellHand, deckTargetSupply([bellHand.id, 'dd-lamp-bearer'], CARD_DB))).toBe(false);
    });

    it('also excludes a dead-target card from catalog refill', () => {
      const narrowId = 'synthetic-refill-narrow';
      const fillerIds = Array.from({ length: 36 }, (_, index) => `synthetic-refill-filler-${index}`);
      const filler = (id: string): CardDef => ({
        id,
        name: id,
        types: ['creature'],
        subtypes: ['Filler'],
        cost: { generic: 1, pips: { R: 1 } },
        colors: ['R'],
        attack: 1,
        defense: 1,
        rarity: 'c',
      });
      const db: CardDb = {
        'synthetic-red-basic': {
          id: 'synthetic-red-basic',
          name: 'Synthetic Mountain',
          types: ['land'],
          subtypes: [],
          supertypes: ['basic'],
          colors: [],
          manaAbility: ['R'],
          rarity: 'c',
        },
        'synthetic-source-body': {
          id: 'synthetic-source-body',
          name: 'Synthetic Source Body',
          types: ['creature'],
          subtypes: ['Source'],
          cost: { generic: 1, pips: { R: 1 } },
          colors: ['R'],
          attack: 1,
          defense: 1,
          rarity: 'c',
        },
        [narrowId]: {
          id: narrowId,
          name: 'Synthetic Narrow Answer',
          types: ['charm'],
          subtypes: [],
          cost: { generic: 0, pips: { R: 1 } },
          colors: ['R'],
          abilities: [{
            when: 'spell',
            targets: [{ what: 'artifactOrEnchantment' }],
            ops: [{ op: 'destroy', to: 'target' }],
          }],
          rarity: 'ur',
        },
        ...Object.fromEntries(fillerIds.map((id) => [id, filler(id)])),
      };
      const avatar = {
        id: 'synthetic-supply-poor',
        name: 'Synthetic Supply Poor',
        deck: [
          ...Array.from({ length: 4 }, () => 'synthetic-source-body'),
          narrowId,
          ...Array.from({ length: 55 }, () => 'synthetic-red-basic'),
        ],
      };

      const built = convertAvatarWarchest(avatar, db);

      expect(built).toHaveLength(WARCHEST_DECK_SIZE);
      expect(built).not.toContain(narrowId);
      expect(built.filter((id) => fillerIds.includes(id))).toHaveLength(fillerIds.length);
    });
  });

  /**
   * The Warchest gate above runs at conversion time; Darlings lists are
   * authored by the themed builder and hand tunes, which have no such gate.
   * The 2026-08-28 scan showed every committed list already self-supplies its
   * narrow targets - the 79-card in-colour singleton fill sweeps in colorless
   * artifact staples, 9-28 artifact/enchantment permanents per deck - so this
   * ratchets that property in: a card is judged against what its OWN deck can
   * put on the board (types plus token creation), the one supply that exists
   * in every matchup including a supply-free mirror.
   */
  it('every committed darlingsDeck self-supplies its narrow-target cards', () => {
    for (const avatar of ALL_AVATARS) {
      const list = [...avatar.darlingsDeck, avatar.darlingId];
      const supply = deckTargetSupply(list);
      const dead = list.filter((id) => hasNoLegalTargets(CARD_DB[id], supply));
      expect(dead, `${avatar.id} darlingsDeck carries dead-target cards`).toEqual([]);
    }
  });

  // Rungs 29-34 (Pearls and Plunder, The Brass Court, The Broken Sky) are not in this loop: all their lists
  // are measured hand tunes, with the readings beside them in opponents.ts.
  it('untuned committed data IS the deterministic converter output', () => {
    // Card-content identity, order-insensitive: the committed literals group
    // duplicates via expand() while the converter emits raw append order, and
    // list order only feeds the seeded shuffle.
    const sorted = (cards: readonly string[]): string[] => [...cards].sort();
    for (const avatar of ALL_AVATARS.filter(({ tier }) => tier <= 28)) {
      // The historical pre-Starborne fixture intentionally excludes sb-*;
      // Starborne, Drowned Deep and First Dawn converter surfaces use the catalog as it stood before Core Set II.
      const isDrownedDeep = avatar.id === 'the-drowned-deacon' || avatar.id === 'the-marsh-mother';
      const isFirstDawn = avatar.id === 'the-shepherdess-of-giants' || avatar.id === 'the-tyrant-queen';
      const sourceDb = isDrownedDeep || isFirstDawn || avatar.id === 'chrome-broodmother' || avatar.id === 'the-violet-signal-queen'
        ? PRE_CORE_SET_2_DB
        : PRE_STARBORNE_DB;
      const first = convertAvatarReserveDecks(avatar, sourceDb);
      const second = convertAvatarReserveDecks(avatar, sourceDb);
      expect(first, `${avatar.id} converter is not deterministic`).toEqual(second);
      expect(sorted(first.landReserve)).toEqual(sorted(avatar.landReserve));
      // 2026-10-04 (1.9 wave 4): the summit's Darlings lists (rungs 23-28) are
      // built by the themed builder over the live catalog, like rungs 1-22's.
      // The converter's colour-and-curve fill had left each about 60 one-mana
      // singletons; at 200 seeds the builder lists measured +16 to +48 points
      // (rungs 23-26 from 10-30 to 55-59) and ended rung 27's turn-limit stall.
      // A list in HAND_TUNED_DARLINGS is a measured tune on top of the builder.
      const expectSummitDarlings = (): void => {
        const built = buildDarlingsDeck(avatar, PRE_CORE_SET_2_DB);
        if (HAND_TUNED_DARLINGS.has(avatar.id)) {
          expect(sorted(built.cards), `${avatar.id} is listed as hand-tuned Darlings but matches the builder`)
            .not.toEqual(sorted(avatar.darlingsDeck));
        } else {
          expect(sorted(built.cards)).toEqual(sorted(avatar.darlingsDeck));
        }
        expect(built.darlingId).toBe(avatar.darlingId);
        expect(first.darlingId).toBe(avatar.darlingId);
      };
      if (isFirstDawn || isDrownedDeep) {
        // Measured reserve tunes are registered in HAND_TUNED_WARCHEST; the
        // rest of these reserve lists stay converter-owned.
        if (HAND_TUNED_WARCHEST.has(avatar.id)) {
          expect(sorted(first.reserveDeck), `${avatar.id} is listed as hand-tuned but matches the first cut`)
            .not.toEqual(sorted(avatar.reserveDeck));
        } else {
          expect(sorted(first.reserveDeck)).toEqual(sorted(avatar.reserveDeck));
        }
        expectSummitDarlings();
        continue;
      }
      if (avatar.id === 'chrome-broodmother' || avatar.id === 'the-violet-signal-queen') {
        // Starborne's classic, reserve, and land lists are locked authored
        // contract fields. Only the Darlings surface is generated here.
        expectSummitDarlings();
        continue;
      }
      if (HAND_TUNED_WARCHEST.has(avatar.id)) {
        // 2026-08-21 live-pool pin: Morgan and Hel retain their hand-tuned
        // reserve literals, including their authored Darlings lists.
        expect(sorted(first.reserveDeck), `${avatar.id} is listed as hand-tuned but matches the first cut`)
          .not.toEqual(sorted(avatar.reserveDeck));
        continue;
      }
      // darlingsDeck is now authored by the themed builder, not the stage-2
      // converter: the converter's colour-and-curve fill left 67-71 of 79
      // cards as generic filler and measured 26-31% against the shop precons.
      expect(sorted(buildDarlingsDeck(avatar, sourceDb).cards)).toEqual(sorted(avatar.darlingsDeck));
      expect(first.darlingId).toEqual(avatar.darlingId);
      expect(sorted(first.reserveDeck)).toEqual(sorted(avatar.reserveDeck));
    }
  });

  it('both reserve avatar matrix modes construct and play a seeded game', () => {
    const only = [AVATARS[0].id];
    const warchest = runAvatarReserveMatrix('warchest', 1, only);
    expect(warchest.rows).toHaveLength(1);
    expect(warchest.table).toContain('reserve starters');
    const darlings = runAvatarReserveMatrix('darlings', 1, only);
    expect(darlings.rows).toHaveLength(1);
    // 2026-09-18: nineteen real games across both modes ran 5.2 s against the
    // default 5 s under full-suite load. An explicit budget, not a behaviour change.
  }, 30_000);
});
