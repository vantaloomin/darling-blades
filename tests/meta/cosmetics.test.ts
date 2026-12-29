import { existsSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { FEATURES } from '../../src/config/features';
import { ECONOMY } from '../../src/config/rules';
import { ACHIEVEMENTS, claimAchievement } from '../../src/meta/Achievements';
import { STORY_ART_DIRS } from '../../src/meta/story/storyContent';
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
  const { brassCourtLive, brokenSkyLive } = FEATURES;
  afterEach(() => {
    Object.assign(FEATURES, { brassCourtLive, brokenSkyLive });
  });

  it.each([['brass-court', 'brassCourtLive'], ['broken-sky', 'brokenSkyLive']] as const)("hides %s's styles from the pickers until the set is live", (id, flag) => {
    const sets = (): (string | undefined)[] => [...liveCardBacks(), ...livePlaymats()].map((entry) => entry.set);
    FEATURES[flag] = false;
    expect(sets()).not.toContain(id);
    FEATURES[flag] = true;
    expect(sets().filter((set) => set === id)).toHaveLength(2);
  });

  it('gives every earned style exactly one goal, and that goal hands over that style', () => {
    const byStyle = new Map<string, string[]>();
    for (const def of ACHIEVEMENTS) {
      for (const id of def.reward.cosmeticIds ?? []) byStyle.set(id, [...(byStyle.get(id) ?? []), def.id]);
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

describe('Story styles', () => {
  it('draws every picture playmat from a Story background that ships at both sizes', () => {
    const pictures = (PLAYMATS as readonly PlaymatDefinition[]).flatMap((entry) => entry.picture ?? []);
    expect(pictures.length).toBeGreaterThan(0);
    for (const id of pictures) {
      for (const dir of STORY_ART_DIRS) expect(existsSync(`${dir}/${id}.webp`), `${dir}/${id}`).toBe(true);
    }
  });

  it('hands over a heroine\'s card back and playmat together when her Act 2 clear is claimed', () => {
    const save = freshSave(0);
    save.achievements.unlocked = ['story-act-2-yutu'];
    expect(claimAchievement(save, 'story-act-2-yutu')).toMatchObject({ ok: true });
    expect(save.cosmetics.owned).toEqual(['back-story-yutu', 'playmat-story-yutu-sea']);
  });
});
