import { afterEach, describe, expect, it } from 'vitest';
import { FEATURES } from '../../src/config/features';
import { ECONOMY } from '../../src/config/rules';
import { ACHIEVEMENTS } from '../../src/meta/Achievements';
import { freshSave } from '../../src/meta/SaveManager';
import { styleAction } from '../../src/ui/cosmeticPresentation';
import {
  CARD_BACKS,
  COSMETIC_CATALOG,
  DEFAULT_CARD_BACK_ID,
  DEFAULT_PLAYMAT_ID,
  PLAYMATS,
  buyCardBackFinish,
  cardBackTextureKey,
  isCosmeticOwned,
  isFinishOwned,
  liveCardBacks,
  livePlaymats,
  playmatForId,
  type CardBackDefinition,
  type PlaymatDefinition,
} from '../../src/meta/cosmetics';

describe('cosmetics catalog', () => {
  const pearlsWasLive = FEATURES.pearlsAndPlunderLive;
  afterEach(() => {
    FEATURES.pearlsAndPlunderLive = pearlsWasLive;
  });

  it("hides a set's styles from the pickers until the set is live", () => {
    const sets = (): (string | undefined)[] => [...liveCardBacks(), ...livePlaymats()].map((entry) => entry.set);
    FEATURES.pearlsAndPlunderLive = false;
    expect(sets()).not.toContain('pearls-and-plunder');
    FEATURES.pearlsAndPlunderLive = true;
    expect(sets().filter((set) => set === 'pearls-and-plunder')).toHaveLength(2);
  });

  it('gives every earned style exactly one goal, and that goal hands over that style', () => {
    const byStyle = new Map<string, string[]>();
    for (const def of ACHIEVEMENTS) {
      if (def.reward.cosmeticId) byStyle.set(def.reward.cosmeticId, [...(byStyle.get(def.reward.cosmeticId) ?? []), def.id]);
    }
    const earned = (COSMETIC_CATALOG as readonly (CardBackDefinition | PlaymatDefinition)[])
      .flatMap((entry) => (entry.unlock === 'default' ? [] : [[entry.id, [entry.unlock.achievementId]] as const]));
    expect(earned.length).toBeGreaterThan(0);
    expect(Object.fromEntries(byStyle)).toEqual(Object.fromEntries(earned));
  });

  it('names every style once, in plain punctuation', () => {
    expect(new Set(COSMETIC_CATALOG.map((entry) => entry.id)).size).toBe(COSMETIC_CATALOG.length);
    expect(COSMETIC_CATALOG.every((entry) => !entry.name.includes('—') && !entry.blurb.includes('—'))).toBe(true);
    expect(COSMETIC_CATALOG.every((entry) => !/isn't just/i.test(`${entry.name} ${entry.blurb}`))).toBe(true);
  });

  it('keeps the default texture and equipment policy canonical', () => {
    expect(cardBackTextureKey(null)).toBe('cardback');
    expect(cardBackTextureKey(DEFAULT_CARD_BACK_ID)).toBe('cardback');
    expect(cardBackTextureKey(CARD_BACKS[1].id)).toBe(`cardback-${CARD_BACKS[1].id}`);
    expect(cardBackTextureKey('junk')).toBe('cardback');
    expect(isCosmeticOwned(DEFAULT_CARD_BACK_ID, [])).toBe(true);
    expect(isCosmeticOwned(PLAYMATS[1].id, [])).toBe(true);
    expect(isCosmeticOwned('junk', [])).toBe(false);
    expect(playmatForId('junk').id).toBe(DEFAULT_PLAYMAT_ID);
  });
});

describe('card back finishes', () => {
  const price = ECONOMY.cardBackFinishGold.shiny;
  const LOCKED = (CARD_BACKS as readonly CardBackDefinition[]).find((entry) => entry.unlock !== 'default')!.id;

  it('sells a finish for one back only, for its whole price, once', () => {
    const save = freshSave(0);
    save.gold = price * 2;
    expect(buyCardBackFinish(save, CARD_BACKS[1].id, 'shiny')).toEqual({ ok: true, gold: price });
    expect(save.gold).toBe(price);
    expect(isFinishOwned(CARD_BACKS[1].id, 'shiny', save.cosmetics.finishes)).toBe(true);
    expect(isFinishOwned(CARD_BACKS[2].id, 'shiny', save.cosmetics.finishes)).toBe(false);
    expect(buyCardBackFinish(save, CARD_BACKS[1].id, 'shiny')).toEqual({ ok: false, reason: 'owned' });
    expect(save.gold).toBe(price);
  });

  it('changes nothing when the gold is short or the back is not earned yet', () => {
    const save = freshSave(0);
    save.gold = price - 1;
    expect(buyCardBackFinish(save, CARD_BACKS[1].id, 'shiny')).toEqual({ ok: false, reason: 'gold' });
    save.gold = price;
    expect(buyCardBackFinish(save, LOCKED, 'shiny')).toEqual({ ok: false, reason: 'locked' });
    expect(save).toMatchObject({ gold: price, cosmetics: { finishes: [] } });
  });

  it('offers Buy, Equip, or neither, by what the player owns and can pay', () => {
    const save = freshSave(0);
    save.gold = price;
    const back = CARD_BACKS[1].id;
    const worn = { id: DEFAULT_CARD_BACK_ID, finish: null };
    expect(styleAction(save, { id: back, finish: null }, worn)).toMatchObject({ kind: 'equip', enabled: true });
    expect(styleAction(save, { id: back, finish: 'shiny' }, worn)).toMatchObject({ kind: 'buy', enabled: true });
    expect(styleAction(save, { id: back, finish: 'void' }, worn)).toMatchObject({ kind: 'short', enabled: false });
    expect(styleAction(save, { id: LOCKED, finish: null }, worn)).toMatchObject({ kind: 'locked', enabled: false });
    expect(styleAction(save, worn, worn)).toMatchObject({ kind: 'equipped', enabled: false });
    buyCardBackFinish(save, back, 'shiny');
    expect(styleAction(save, { id: back, finish: 'shiny' }, worn)).toMatchObject({ kind: 'equip', enabled: true });
  });
});
